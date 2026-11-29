"""Mesure ce que les sources mesurees peuvent remplir du catalogue.

    python -I scripts/couverture-uemoa.py <eden.json> <bulletins.json> <taux.json> [dossier EDEN]

Pourquoi ce script existe
-------------------------
Le produit affiche 24 indicateurs pour 24 pays, et presque tout vient de
`macro_data`, rempli de ~15 000 observations fabriquees (`source =
'SIG-MOCK'`). Les donnees mesurees, elles, sont dans **une autre table**,
`economic_indicators` : 13 824 observations reelles que les pages ne lisent
pas. Avant de decider quoi que ce soit sur ce decalage, il faut savoir ce
qu'on pourrait reellement remplir — pas l'estimer.

Ce que ce script ne fait pas : ecrire. Il compte.

Trois sortes de correspondance, et elles ne valent pas la meme chose
-------------------------------------------------------------------
  - **directe** : la source publie exactement la grandeur du catalogue, dans
    la meme unite. L'inflation en glissement annuel contre `cpi_inflation`.
  - **derivee** : la source publie un niveau, le catalogue veut un taux de
    croissance ou une part du PIB. La derivation est explicite et son cout
    est une annee perdue au debut de la serie.
  - **absente** : aucune source. Le dire est le resultat le plus utile de ce
    script : un PMI composite ou une confiance des menages n'existent pas
    pour l'UEMOA, et aucun travail de plomberie ne les fera apparaitre.

Le piege que ce compte doit eviter
----------------------------------
Une correspondance plausible n'est pas une correspondance. « Actifs
exterieurs nets » n'est **pas** `fx_reserves`, qui se mesure en mois
d'importations : ce sont deux grandeurs differentes dans deux unites
differentes, et les confondre afficherait des milliards de FCFA sous un
libelle en mois. Elles sont donc marquees `absente`, avec la raison.
"""

import csv
import io
import json
import re
import sys
import unicodedata
from pathlib import Path

PAYS = ["BEN", "BFA", "CIV", "GNB", "MLI", "NER", "SEN", "TGO"]

PREFIXE = {"CIV": "AAA", "BEN": "BBB", "BFA": "CCC", "MLI": "DDD",
           "NER": "HHH", "SEN": "KKK", "GNB": "SSS", "TGO": "TTT",
           "UMOA": "ZZZ"}

# ---------------------------------------------------------------------------
# La correspondance, declaree explicitement. `nature` vaut :
#   "directe"  — meme grandeur, meme unite
#   "derivee"  — il faut calculer, et `derivation` dit quoi
#   "absente"  — pas de source, et `raison` dit pourquoi
# ---------------------------------------------------------------------------
CORRESPONDANCE = {
    "real_gdp_growth": ("directe", "eden", "SR1041A0BP",
                        "Taux de croissance du PIB réel", None),
    "industrial_production": ("directe", "bulletins", "production_industrielle",
                              "Glissement annuel, mensuel et trimestriel", None),
    "retail_sales": ("derivee", "csv", "SR2246M0AP",
                     "Indice BCEAO du chiffre d'affaires dans le commerce de détail",
                     "glissement annuel de l'indice — mais c'est un chiffre "
                     "d'affaires, pas un volume : en période d'inflation il "
                     "surestime la croissance réelle. Le libellé doit le dire"),
    "building_permits": ("absente", None, None, None,
                         "Aucune série de permis de construire"),
    "cpi_inflation": ("directe", "eden", "SR3072M0BP",
                      "Taux d'inflation, glissement annuel mensuel", None),
    "core_inflation": ("directe", "csv", "SR3145M0BP",
                       "Évolution annuelle de l'indice des prix hors produits "
                       "frais et énergie — c'est la définition de la sous-jacente",
                       None),
    "food_prices": ("directe", "csv", "SR3060M0BP",
                    "Taux d'inflation en glissement annuel de la fonction "
                    "alimentation", None),
    "energy_prices": ("directe", "csv", "SR3144M0BP",
                      "Évolution annuelle de l'indice des prix de l'Énergie", None),
    "unemployment_rate": ("absente", None, None, None,
                          "Cherché dans tous les exports : aucune série de "
                          "chômage ni d'emploi. Les enquêtes emploi de l'UEMOA "
                          "ne passent pas par EDEN"),
    "employment_growth": ("absente", None, None, None,
                          "Pas de série d'emploi à fréquence utile"),
    "capacity_utilisation": ("absente", None, None, None,
                             "Cherché dans SR2 Production : aucun taux "
                             "d'utilisation des capacités"),
    "current_account": ("directe", "eden", "SE1488A0AP",
                        "Transactions courantes, % du PIB", None),
    "export_growth": ("derivee", "eden", "SR1023A0BP",
                      "Exportations de biens et services, niveau",
                      "glissement annuel du niveau"),
    "export_orders": ("absente", None, None, None,
                      "Indice de carnets de commandes : pas d'enquête"),
    "fx_reserves": ("absente", "eden", "SF1413A0AP", None,
                    "« Actifs extérieurs nets » est un encours en FCFA ; "
                    "`fx_reserves` se mesure en mois d'importations. "
                    "Deux grandeurs, deux unités — ne pas confondre"),
    "terms_of_trade": ("absente", None, None, None,
                       "Pas d'indice des termes de l'échange"),
    "fiscal_balance": ("directe", "bulletins", "solde_budgetaire_pct_pib",
                       "Solde budgétaire global, % du PIB", None),
    "public_debt": ("derivee", "eden", "FP3001A0FA",
                    "Encours de la dette, niveau",
                    "divisé par le PIB nominal SR1015A0BP"),
    "policy_rate": ("partielle", "taux", "SF3207H0AP",
                    "Guichet de prêt marginal de l'UMOA",
                    "un seul taux pour les huit États — l'Union a une "
                    "politique monétaire unique, donc c'est correct"),
    "credit_growth": ("derivee", "eden", "SF1420M0AP",
                      "Créances intérieures, niveau",
                      "glissement annuel du niveau"),
    "money_supply": ("directe", "bulletins", "masse_monetaire",
                     "Masse monétaire M2, glissement annuel", None),
    "npl_ratio": ("absente", None, None, None,
                  "Cherché dans SF2 Activité des banques : aucune série de "
                  "créances douteuses, impayées ou en souffrance"),
    "pmi_composite": ("substitut", "csv", "SR3152M0BP",
                      "Indice global du climat des affaires",
                      "Ce n'est PAS un PMI : construction et échelle "
                      "différentes, pas centré sur 50. Même famille — un "
                      "indice de sentiment — donc utilisable, mais seulement "
                      "si l'étiquette change. L'afficher sous « PMI "
                      "composite » serait faux"),
    "consumer_confidence": ("absente", None, None, None,
                            "Aucune enquête de confiance des ménages"),
}


def sa(s):
    t = unicodedata.normalize("NFD", s or "")
    return "".join(c for c in t if unicodedata.category(c) != "Mn").lower()


def charge(eden_p, bulletins_p, taux_p):
    """Rend {("source", serie, pays): [(periode, valeur)]}."""
    index = {}

    eden = json.load(io.open(eden_p, encoding="utf-8"))["observations"]
    for o in eden:
        code = o["seriesCode"]
        pref, suf = code[:3], code[3:]
        pays = next((p for p, x in PREFIXE.items() if x == pref), None)
        if pays is None:
            continue
        index.setdefault(("eden", suf, pays), []).append((o["period"], o["value"]))

    bul = json.load(io.open(bulletins_p, encoding="utf-8"))["macro"]
    # Reduction au bulletin le plus recent, comme l'injecteur.
    par = {}
    for o in bul:
        cle = ("bulletins", o["indicateur"], o["pays"], o["periode"])
        if cle not in par or o["bulletin"] > par[cle]["bulletin"]:
            par[cle] = o
    for (src, ind, pays, per), o in par.items():
        index.setdefault((src, ind, pays), []).append((per, o["valeur"]))

    taux = json.load(io.open(taux_p, encoding="utf-8"))["observations"]
    for o in taux:
        code = o["seriesCode"]
        pays = next((p for p, x in PREFIXE.items() if x == code[:3]), None)
        if pays is None:
            continue
        index.setdefault(("taux", code[3:], pays), []).append((o["period"], o["value"]))

    for v in index.values():
        v.sort()
    return index


# Les en-tetes des exports bruts sont en francais abrege : « JAN2019 ».
# Les laisser tels quels n'empeche pas de compter, mais fait trier « AUG2019 »
# avant « JAN2019 » — et la periode affichee devient un ordre alphabetique
# presente comme une chronologie. On normalise en ISO.
MOIS_EDEN = {"JAN": 1, "FEV": 2, "MAR": 3, "AVR": 4, "MAI": 5, "JUN": 6,
             "JUI": 7, "JUL": 7, "AOU": 8, "AUG": 8, "SEP": 9, "OCT": 10,
             "NOV": 11, "DEC": 12}


def periode_iso(entete):
    """« JAN2019 » -> « 2019-01 » ; « 2024 » reste « 2024 »."""
    e = (entete or "").strip().upper()
    m = re.fullmatch(r"([A-Z]{3})(\d{4})", e)
    if m and m.group(1) in MOIS_EDEN:
        return f"{m.group(2)}-{MOIS_EDEN[m.group(1)]:02d}"
    if re.fullmatch(r"\d{4}", e):
        return e
    m = re.fullmatch(r"TRIM([1-4])-?(\d{4})", e)
    if m:
        return f"{m.group(2)}-Q{m.group(1)}"
    return None


def charge_csv(dossier, suffixes):
    """Indexe quelques series directement dans les exports bruts.

    Ces series sont **hors cadrage** : `lire-eden.py` ne les retient pas,
    donc elles n'existent dans aucun JSON. Elles sont pourtant la moitie de
    ce qui comble les trous du catalogue — l'inflation sous-jacente, les prix
    de l'energie et de l'alimentation, le commerce de detail. Les lire ici
    evite d'elargir le cadrage avant de savoir si on s'en servira.
    """
    index = {}
    voulus = set(suffixes)
    for f in sorted(Path(dossier).glob("*.csv")):
        entete = None
        with io.open(f, encoding="utf-8", errors="replace", newline="") as fh:
            for ligne in csv.reader(fh, delimiter=";"):
                if not ligne:
                    continue
                c0 = (ligne[0] or "").strip()
                if c0.upper() == "CODE":
                    entete = ligne[2:]
                    continue
                if entete is None or not re.fullmatch(r"[A-Z]{3}[A-Z0-9]{7,12}", c0):
                    continue
                suf = c0[3:]
                if suf not in voulus:
                    continue
                pays = next((p for p, x in PREFIXE.items() if x == c0[:3]), None)
                if pays is None:
                    continue
                for i, brut in enumerate(ligne[2:]):
                    if i >= len(entete):
                        continue
                    per = periode_iso(entete[i])
                    v = (brut or "").strip()
                    if not per or v in ("", "-"):
                        continue
                    try:
                        val = float(v.replace(" ", "").replace(" ", "")
                                    .replace(",", "."))
                    except ValueError:
                        continue
                    index.setdefault(("csv", suf, pays), []).append((per, val))
    for v in index.values():
        v.sort()
    return index


def cherche_csv(dossier, motif):
    """Les séries dont le libellé contient `motif`, avec leur couverture."""
    trouve = {}
    for f in sorted(Path(dossier).glob("*.csv")):
        entete = None
        with io.open(f, encoding="utf-8", errors="replace", newline="") as fh:
            for ligne in csv.reader(fh, delimiter=";"):
                if not ligne:
                    continue
                c0 = (ligne[0] or "").strip()
                if c0.upper() == "CODE":
                    entete = ligne[2:]
                    continue
                if entete is None or not re.fullmatch(r"[A-Z]{3}[A-Z0-9]{7,12}", c0):
                    continue
                lib = (ligne[1] or "")
                if motif not in sa(lib):
                    continue
                n = sum(1 for v in ligne[2:] if (v or "").strip() not in ("", "-"))
                if n == 0:
                    continue
                e = trouve.setdefault(c0[3:], {"libelle": lib.strip(),
                                               "pays": set(), "valeurs": 0})
                pays = next((p for p, x in PREFIXE.items() if x == c0[:3]), None)
                if pays:
                    e["pays"].add(pays)
                e["valeurs"] += n
    return trouve


def main(eden_p, bulletins_p, taux_p, dossier):
    index = charge(eden_p, bulletins_p, taux_p)

    # Les series hors cadrage, lues dans les exports bruts.
    if dossier:
        besoins = [serie for nature, src, serie, _, _ in CORRESPONDANCE.values()
                   if src == "csv" and serie and serie.startswith(("SR", "SF", "FP", "SE"))]
        index.update(charge_csv(dossier, besoins))

    comptes = {"directe": 0, "derivee": 0, "partielle": 0, "candidat": 0, "absente": 0}
    lignes = []

    for code, (nature, src, serie, libelle, note) in CORRESPONDANCE.items():
        if nature in ("directe", "derivee", "partielle", "substitut"):
            couverts = [p for p in PAYS if (src, serie, p) in index]
            if not couverts and (src, serie, "UMOA") in index:
                # Un taux unique pour l'Union couvre les huit Etats.
                couverts = PAYS if nature == "partielle" else []
            tous = [(src, serie, p) for p in PAYS if (src, serie, p) in index]
            pts = sum(len(index[k]) for k in tous)
            if tous:
                debut = min(index[k][0][0] for k in tous)
                fin = max(index[k][-1][0] for k in tous)
            elif (src, serie, "UMOA") in index:
                s = index[(src, serie, "UMOA")]
                debut, fin, pts = s[0][0], s[-1][0], len(s)
            else:
                debut = fin = "—"
            if not couverts and not pts:
                nature = "absente"
                note = f"série {serie} déclarée mais introuvable dans {src}"
            lignes.append((code, nature, src, serie, len(couverts), pts,
                           debut, fin, note))
        else:
            lignes.append((code, nature, src, serie, 0, 0, "—", "—", note))
        comptes[nature] = comptes.get(nature, 0) + 1

    print(f"{'indicateur':24s} {'nature':10s} {'source':10s} {'pays':5s} "
          f"{'points':>7s}  période")
    print("-" * 92)
    for code, nature, src, serie, npays, pts, debut, fin, note in lignes:
        periode = f"{debut} → {fin}" if debut != "—" else "—"
        print(f"{code:24s} {nature:10s} {(src or '—'):10s} {npays:>4d}/8 "
              f"{pts:>7d}  {periode}")
        if note:
            print(f"{'':24s} ↳ {note}")

    print()
    print("Récapitulatif sur les 24 indicateurs du catalogue :")
    for k in ("directe", "derivee", "partielle", "substitut", "candidat", "absente"):
        print(f"   {k:10s} {comptes.get(k, 0):2d}")
    utilisables = comptes.get("directe", 0) + comptes.get("derivee", 0) + comptes.get("partielle", 0)
    print(f"   → {utilisables} indicateurs sur 24 remplissables aujourd'hui pour les 8 États")

    # Les candidats : chercher pour de vrai plutot que de supposer.
    if dossier:
        print()
        print("Candidats, cherchés dans les exports bruts :")
        for code, (nature, src, motif, _, _) in CORRESPONDANCE.items():
            if nature != "candidat":
                continue
            trouve = cherche_csv(dossier, motif)
            if not trouve:
                print(f"   {code:24s} aucune série dont le libellé contienne « {motif} »")
                continue
            print(f"   {code:24s} {len(trouve)} série(s) :")
            for suf, e in sorted(trouve.items(), key=lambda x: -x[1]["valeurs"])[:4]:
                print(f"      {suf:13s} {len(e['pays'])}/8 pays, {e['valeurs']:5d} val.  "
                      f"{e['libelle'][:48]}")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if len(sys.argv) < 4:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(sys.argv[1], sys.argv[2], sys.argv[3],
                  sys.argv[4] if len(sys.argv) > 4 else None))
