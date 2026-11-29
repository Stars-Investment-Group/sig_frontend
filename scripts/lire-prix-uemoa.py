"""Lecteur des sous-indices de prix d'EDEN — sous-jacente, alimentation, energie.

    python -I scripts/lire-prix-uemoa.py <dossier EDEN> [sortie.json]

Pourquoi un lecteur de plus
---------------------------
`lire-eden.py` filtre sur les 22 codes du cadrage, et ces trois series n'y
sont pas. Elles etaient donc ecartees — et `CLAUDE.md` a declare
`core_inflation` « absente » pendant une semaine, alors que `SR3145M0BP` est
litteralement « evolution annuelle de l'indice des prix hors produits frais
et energie », soit la definition de l'inflation sous-jacente.

Le recensement du secteur des prix (102 series mensuelles) a aussi rendu
`food_prices` et `energy_prices`. Trois trous du catalogue combles par un
fichier qu'on avait sur le disque depuis le debut.

Ce que le decoupage apporte, et pourquoi il n'est pas cosmetique
---------------------------------------------------------------
L'ecart entre l'inflation d'ensemble et la sous-jacente dit **d'ou vient la
hausse des prix**. Un ensemble a 5 % avec une sous-jacente a 1 % est un choc
alimentaire ou energetique : il passera. Un ensemble a 3 % avec une
sous-jacente a 3 % est une inflation installee, et elle ne passera pas toute
seule. Les deux demandent des decisions opposees, et un tracker qui ne
montre que l'ensemble ne permet pas de les distinguer.

Ce que ce lecteur n'ecrit pas
-----------------------------
**`SR3072M0BP`, l'inflation d'ensemble.** Elle est deja en base sous
`dataset = "EDEN"`, lue par `api/bceao.ts`. L'ecrire une seconde fois sous un
autre dataset donnerait **deux reponses pour la meme serie au meme mois**,
et l'ecran en choisirait une au hasard — le piege exact que le recoupement
DBnomics/EDEN a mis au jour. La carte reutilise le hook existant, que React
Query garde en cache : le decoupage ne coute donc aucune requete de plus
pour l'ensemble.
"""

import csv
import io
import json
import os
import re
import sys
from pathlib import Path

# Suffixe -> (libelle, cle courte). Declare, pas devine : chaque libelle a
# ete releve dans le recensement du secteur SR3.
SERIES = {
    "SR3145M0BP": ("Inflation sous-jacente — hors produits frais et énergie",
                   "sousJacente"),
    "SR3060M0BP": ("Inflation de la fonction alimentation", "alimentation"),
    "SR3144M0BP": ("Inflation des prix de l'énergie", "energie"),
}

PREFIXE = {"AAA": "CIV", "BBB": "BEN", "CCC": "BFA", "DDD": "MLI",
           "HHH": "NER", "KKK": "SEN", "SSS": "GNB", "TTT": "TGO",
           "ZZZ": "UMOA"}

ALPHA2 = {"BEN": "BJ", "BFA": "BF", "CIV": "CI", "GNB": "GW", "MLI": "ML",
          "NER": "NE", "SEN": "SN", "TGO": "TG", "UMOA": None}

# Les en-tetes des exports bruts sont en francais abrege, « JAN2019 », pas en
# ISO. Les garder trierait « AOU2019 » avant « JAN2019 », et toute periode
# affichee deviendrait un ordre alphabetique presente comme une chronologie.
MOIS = {"JAN": 1, "FEV": 2, "MAR": 3, "AVR": 4, "MAI": 5, "JUN": 6,
        "JUI": 7, "JUL": 7, "AOU": 8, "AUG": 8, "SEP": 9, "OCT": 10,
        "NOV": 11, "DEC": 12}


def periode_iso(entete):
    e = (entete or "").strip().upper()
    m = re.fullmatch(r"([A-Z]{3})(\d{4})", e)
    if m and m.group(1) in MOIS:
        return f"{m.group(2)}-{MOIS[m.group(1)]:02d}"
    return None


def nombre(v):
    v = (v or "").strip()
    if v in ("", "-", "ND", "NA", "n.d."):
        return None
    try:
        return float(v.replace(" ", "").replace(" ", "").replace(",", "."))
    except ValueError:
        return None


def main(dossier, sortie):
    fichiers = sorted(Path(dossier).glob("*_SR3_*_M_*.csv"))
    if not fichiers:
        print(f"aucun export SR3 mensuel dans {dossier}")
        return 2

    # (suffixe, pays) -> {periode: valeur}
    collecte = {}
    non_numeriques = 0

    for f in fichiers:
        entete = None
        with io.open(f, encoding="utf-8", errors="replace", newline="") as fh:
            for ligne in csv.reader(fh, delimiter=";"):
                if not ligne:
                    continue
                c0 = (ligne[0] or "").strip()
                if c0.upper() == "CODE":
                    # Un export empile un bloc par localite, chacun avec sa
                    # propre ligne d'en-tete. On suit la derniere vue.
                    entete = [periode_iso(c) for c in ligne[2:]]
                    continue
                if entete is None or not re.fullmatch(r"[A-Z]{3}[A-Z0-9]{7,12}", c0):
                    continue
                suf = c0[3:]
                if suf not in SERIES:
                    continue
                pays = PREFIXE.get(c0[:3])
                if pays is None:
                    continue
                cible = collecte.setdefault((suf, pays), {})
                for i, brut in enumerate(ligne[2:]):
                    if i >= len(entete) or entete[i] is None:
                        continue
                    v = nombre(brut)
                    if v is None:
                        if (brut or "").strip() not in ("", "-"):
                            non_numeriques += 1
                        continue
                    cible[entete[i]] = v

    manquantes = [(s, p) for s in SERIES for p in PREFIXE.values()
                  if (s, p) not in collecte]
    if manquantes:
        print(f"⚠ {len(manquantes)} couple(s) (série, entité) absent(s) :")
        for s, p in manquantes[:8]:
            print(f"   {s} / {p}")

    series, observations = [], []
    for (suf, pays), points in sorted(collecte.items()):
        libelle, cle = SERIES[suf]
        tries = sorted(points.items())
        series.append({
            "seriesCode": f"{[k for k, v in PREFIXE.items() if v == pays][0]}{suf}",
            "suffixe": suf, "pays": pays, "countryAlpha2": ALPHA2[pays],
            "libelle": libelle, "cle": cle,
            "debut": tries[0][0], "fin": tries[-1][0], "points": len(tries),
        })
        for per, val in tries:
            observations.append({
                "seriesCode": f"{[k for k, v in PREFIXE.items() if v == pays][0]}{suf}",
                # L'alpha-2 est porte par l'observation et pas seulement par
                # la serie : c'est la forme qu'attend `injecte-eden.mjs`, et
                # reutiliser cet injecteur evite un troisieme script presque
                # identique.
                "countryAlpha2": ALPHA2[pays],
                "period": per, "value": val,
            })

    print(f"séries       : {len(series)}")
    print(f"observations : {len(observations)}")
    if non_numeriques:
        print(f"cellules non numériques ignorées : {non_numeriques}")
    print()
    for suf, (libelle, _) in SERIES.items():
        concernees = [s for s in series if s["suffixe"] == suf]
        if not concernees:
            print(f"   {suf}  ABSENTE")
            continue
        debut = min(s["debut"] for s in concernees)
        fin = max(s["fin"] for s in concernees)
        print(f"   {suf}  {len(concernees)} entités, {debut} → {fin}  {libelle}")

    with io.open(sortie, "w", encoding="utf-8", newline="\n") as fh:
        json.dump({"source": "BCEAO EDEN — sous-indices de prix",
                   "series": series, "observations": observations},
                  fh, ensure_ascii=False)
    print()
    print(f"écrit : {sortie} ({os.path.getsize(sortie) / 1024:.0f} Ko)")
    print("Rien n'est injecté : l'écriture en base reste séparée.")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(sys.argv[1],
                  sys.argv[2] if len(sys.argv) > 2 else "prix-uemoa.json"))
