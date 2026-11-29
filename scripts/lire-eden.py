"""Lecteur des exports EDEN de la BCEAO.

    python -I scripts/lire-eden.py <dossier> [sortie.json] [--tout]

Par defaut, seules les **15 series du cadrage** sont retenues. `--tout`
garde les 470 000 valeurs du dossier, ce qui sert a explorer mais n'a rien
a faire en base : le catalogue du produit en compte quinze, pas quinze
mille.

Ce que le format impose
-----------------------
Un export EDEN est un CSV a point-virgule, encode en cp1252, organise en
blocs pays :

    COTE D'IVOIRE;
    CODE;LIBELLE;JAN2024;FEV2024;...
    AAASR3017M0BP;Indice des prix a la consommation;101,000;101,800;...

Trois pieges, tous verifies sur les 26 fichiers du 2026-11-29 :

1. **Une colonne declaree n'est pas une donnee.** EDEN emet toujours les
   colonnes jusqu'a l'annee de fin demandee, meme vides. Ce projet a failli
   annoncer une couverture jusqu'en 2026 sur cette seule foi ; la verite
   est dans la derniere cellule **remplie**, que ce lecteur calcule.

2. **Le pays se lit dans le code, pas dans l'en-tete de bloc.** Le prefixe
   est une lettre **triplee** — `AAA` pour la Cote d'Ivoire, `KKK` pour le
   Senegal — et non un code ISO. Les deux documents de cadrage annoncaient
   `CIV` et `SEN`, qui n'existent pas.

3. **Tout n'est pas un nombre.** Neuf cellules de `SR2232M0AP` contiennent
   le mot « recuperation ». Elles sont ecartees **et comptees** : une
   valeur illisible silencieusement ignoree est une valeur perdue sans
   trace.
"""

import io
import json
import os
import re
import sys
from collections import defaultdict
from pathlib import Path

# Le prefixe est la lettre du pays, repetee trois fois.
PAYS = {
    "AAA": ("CIV", "CI", "Côte d'Ivoire"),
    "BBB": ("BEN", "BJ", "Bénin"),
    "CCC": ("BFA", "BF", "Burkina Faso"),
    "DDD": ("MLI", "ML", "Mali"),
    "HHH": ("NER", "NE", "Niger"),
    "KKK": ("SEN", "SN", "Sénégal"),
    "SSS": ("GNB", "GW", "Guinée-Bissau"),
    "TTT": ("TGO", "TG", "Togo"),
    # L'agregat de l'Union n'est pas un pays : en base, sa colonne `country`
    # est nulle, et le filtrer par `?country=` ne le trouve donc jamais.
    "ZZZ": (None, None, "UMOA (ensemble)"),
}

MOIS = {"JAN": 1, "FEV": 2, "MAR": 3, "AVR": 4, "MAI": 5, "JUN": 6,
        "JUL": 7, "AUG": 8, "AOU": 8, "SEP": 9, "OCT": 10, "NOV": 11, "DEC": 12}
TRIMESTRE = {"T1": 3, "T2": 6, "T3": 9, "T4": 12}

# Les quinze du cadrage, par leur suffixe (le code sans le prefixe pays).
# Annuel et mensuel sont listes ensemble : c'est la meme grandeur, a deux
# frequences, et le numero de variable change parfois de l'une a l'autre.
CIBLES = {
    "SF1412A0AP": "Masse monétaire (M2)",
    "SF1412M0AP": "Masse monétaire (M2)",
    "SF1413A0AP": "Actifs extérieurs nets",
    "SF1413M0AP": "Actifs extérieurs nets",
    "SF1420A0AP": "Créances intérieures",
    "SF1420M0AP": "Créances intérieures",
    "SF3100A0GP": "Cours du dollar US",
    "SF3102M0GP": "Cours du dollar US",
    "SF3109A0GP": "Cours de la livre sterling",
    "SF3111M0GP": "Cours de la livre sterling",
    "SR3017A0BP": "Indice des prix à la consommation",
    "SR3017M0BP": "Indice des prix à la consommation",
    "SR3072A0BP": "Taux d'inflation",
    "SR3072M0BP": "Taux d'inflation",
    "SR1015A0BP": "PIB nominal",
    "SR1041A0BP": "Taux de croissance du PIB réel",
    "SR1023A0BP": "Exportations de biens et services",
    "SR1024A0BP": "Importations de biens et services",
    "FP1043A0AP": "Solde budgétaire global, dons compris",
    "FP3001A0FA": "Encours de la dette",
    "SE1400A0AP": "Transactions courantes",
    "SE1488A0AP": "Transactions courantes (% du PIB)",
}

CODE = re.compile(r"^([A-Z]{3})([A-Z0-9]{6,})$")
VIDES = {"", "-", "NA", "ND", "...", "."}


def periode(entete):
    """Rend (annee, mois, texte ISO) depuis un en-tete de colonne."""
    e = entete.strip().upper()
    m = re.fullmatch(r"([A-Z]{3})\s*(\d{4})", e)
    if m and m.group(1) in MOIS:
        a, mo = int(m.group(2)), MOIS[m.group(1)]
        return (a, mo, f"{a}-{mo:02d}")
    m = re.fullmatch(r"(T[1-4])\s*(\d{4})", e)
    if m:
        a, mo = int(m.group(2)), TRIMESTRE[m.group(1)]
        return (a, mo, f"{a}-{mo:02d}")
    m = re.fullmatch(r"(\d{4})", e)
    if m:
        a = int(m.group(1))
        # La periode annuelle reste l'annee nue : c'est ainsi qu'elle est
        # deja stockee pour les 4 991 observations venues de DBnomics.
        return (a, 12, str(a))
    return None


def nombre(brut):
    """« 5158,400 » -> 5158.4. Rend None si ce n'est pas un nombre.

    Le separateur decimal est la virgule et il n'y a **aucun** separateur
    de milliers : verifie sur les 470 457 valeurs du dossier, toutes de la
    meme forme. Remplacer aveuglement le point aurait donc ete inutile, et
    dangereux le jour ou le format change.
    """
    v = brut.strip()
    if v in VIDES:
        return None
    if not re.fullmatch(r"-?\d+(,\d+)?", v):
        return None
    return float(v.replace(",", "."))


def lire_fichier(chemin: Path):
    texte = None
    for enc in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            texte = io.open(chemin, encoding=enc).read()
            break
        except UnicodeDecodeError:
            continue
    if texte is None:
        return None, "illisible"
    if re.search(r"<html|<!DOCTYPE", texte[:2000], re.I):
        return None, "page HTML, pas un export"
    return texte, None


def main(dossier, sortie, tout):
    d = Path(dossier)
    fichiers = sorted(d.glob("*.csv"))
    if not fichiers:
        print(f"aucun CSV dans {d}")
        return 2

    observations = []
    series = {}
    refusees = defaultdict(int)
    prefixes_inconnus = defaultdict(int)
    illisibles = []
    vues_par_fichier = {}

    for f in fichiers:
        texte, err = lire_fichier(f)
        if err:
            illisibles.append((f.name, err))
            continue

        colonnes = []
        retenues_ici = 0
        for ligne in texte.splitlines():
            cases = ligne.split(";")
            tete = cases[0].strip()

            if tete.upper() == "CODE":
                colonnes = []
                for i, c in enumerate(cases):
                    p = periode(c)
                    if p:
                        colonnes.append((i, p))
                continue

            m = CODE.fullmatch(tete)
            if not m or not colonnes:
                continue

            prefixe, suffixe = m.group(1), m.group(2)
            if prefixe not in PAYS:
                prefixes_inconnus[prefixe] += 1
                continue
            if not tout and suffixe not in CIBLES:
                continue

            alpha3, alpha2, nom_pays = PAYS[prefixe]
            libelle = cases[1].strip() if len(cases) > 1 else ""
            # La frequence est le 7e caractere du suffixe : J H M T S A.
            freq = suffixe[6] if len(suffixe) > 6 else "?"

            series.setdefault(tete, {
                "seriesCode": tete,
                "suffixe": suffixe,
                "countryCode": alpha3,
                "countryAlpha2": alpha2,
                "pays": nom_pays,
                "libelle": libelle,
                "libelleCadrage": CIBLES.get(suffixe),
                "frequence": freq,
                "fichier": f.name,
                "n": 0,
                "premiere": None,
                "derniere": None,
            })
            s = series[tete]

            for i, (an, mo, iso) in colonnes:
                if i >= len(cases):
                    continue
                v = nombre(cases[i])
                if v is None:
                    if cases[i].strip() not in VIDES:
                        refusees[cases[i].strip()[:24]] += 1
                    continue
                observations.append({
                    "seriesCode": tete,
                    "countryCode": alpha3,
                    "countryAlpha2": alpha2,
                    "period": iso,
                    "value": v,
                })
                s["n"] += 1
                retenues_ici += 1
                if s["premiere"] is None or iso < s["premiere"]:
                    s["premiere"] = iso
                if s["derniere"] is None or iso > s["derniere"]:
                    s["derniere"] = iso
        vues_par_fichier[f.name] = retenues_ici

    # ------------------------------------------- doublons entre fichiers
    # Deux exports peuvent porter la meme serie : `IPC_CIV_mensuel` et
    # `SR3_Prix_M` contiennent tous deux l'IHPC ivoirien, d'ou 32 periodes
    # en double au premier essai. La table `economic_indicators` n'ayant
    # **aucune contrainte d'unicite**, injecter tel quel empilerait les
    # lignes sans rien signaler.
    #
    # On garde une observation par (serie, periode), et l'on compte a part
    # celles ou les deux fichiers **ne disent pas la meme chose** : un
    # desaccord entre deux exports de la meme grandeur n'est pas un
    # doublon, c'est une alerte.
    uniques = {}
    doublons = 0
    desaccords = []
    for o in observations:
        cle = (o["seriesCode"], o["period"])
        if cle in uniques:
            doublons += 1
            if abs(uniques[cle]["value"] - o["value"]) > 1e-9:
                desaccords.append((cle, uniques[cle]["value"], o["value"]))
            continue
        uniques[cle] = o
    observations = list(uniques.values())
    for s in series.values():
        s["n"] = sum(1 for o in observations if o["seriesCode"] == s["seriesCode"])

    # ------------------------------------------------------- le rapport
    print(f"{len(fichiers)} fichiers lus"
          + (f", {len(illisibles)} illisibles" if illisibles else ""))
    for n, r in illisibles:
        print(f"   {n} — {r}")
    print(f"mode               : {'TOUT' if tout else 'les 15 séries du cadrage'}")
    print(f"séries retenues    : {len(series)}")
    print(f"observations       : {len(observations)}")
    if doublons:
        print(f"doublons écartés   : {doublons} "
              "(une même série présente dans deux exports)")
    if desaccords:
        print()
        print(f"⚠ {len(desaccords)} DÉSACCORD(S) entre deux exports de la même "
              "série — à trancher avant toute injection :")
        for (code, per), a, b in desaccords[:6]:
            print(f"   {code} {per} : {a} ≠ {b}")
    print()

    # Regroupe par grandeur pour que le tableau se lise.
    par_suffixe = defaultdict(list)
    for s in series.values():
        par_suffixe[s["suffixe"]].append(s)

    print("%-12s %-34s %-4s %5s %-9s %-9s" %
          ("code", "grandeur", "fréq", "pays", "début", "fin"))
    for suf in sorted(par_suffixe, key=lambda x: (CIBLES.get(x) or "", x)):
        g = par_suffixe[suf]
        deb = min(s["premiere"] for s in g if s["premiere"])
        fin = max(s["derniere"] for s in g if s["derniere"])
        nom = (g[0]["libelleCadrage"] or g[0]["libelle"])[:34]
        print("%-12s %-34s %-4s %5d %-9s %-9s" %
              (suf, nom, g[0]["frequence"], len(g), deb, fin))

    if not tout:
        attendus = set(CIBLES)
        absents = sorted(attendus - {s["suffixe"] for s in series.values()})
        if absents:
            print()
            print(f"{len(absents)} série(s) du cadrage ABSENTE(S) des exports :")
            for a in absents:
                print(f"   {a}  {CIBLES[a]}")

    if refusees:
        print()
        total = sum(refusees.values())
        print(f"{total} cellule(s) non numérique(s), écartées :")
        for v, n in sorted(refusees.items(), key=lambda x: -x[1])[:6]:
            print(f"   {n:5d} × « {v} »")

    if prefixes_inconnus:
        print()
        print("préfixes pays inconnus :",
              ", ".join(f"{p} ({n})" for p, n in prefixes_inconnus.items()))

    if sortie:
        charge = {
            "source": "BCEAO — EDEN (edenpub.bceao.int)",
            "mode": "tout" if tout else "cadrage",
            "series": sorted(series.values(), key=lambda s: s["seriesCode"]),
            "observations": observations,
        }
        with io.open(sortie, "w", encoding="utf-8", newline="\n") as f:
            json.dump(charge, f, ensure_ascii=False)
        print()
        print(f"écrit : {sortie} ({os.path.getsize(sortie) / 1e6:.1f} Mo)")
        print()
        print("Ce fichier n'est pas injecté : l'écriture en base reste une")
        print("étape séparée et explicite, comme pour les courbes.")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(args[0],
                  args[1] if len(args) > 1 else None,
                  "--tout" in sys.argv))
