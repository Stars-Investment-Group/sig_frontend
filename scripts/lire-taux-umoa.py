"""Lecteur des taux du marche monetaire et des taux directeurs, depuis EDEN.

    python -I scripts/lire-taux-umoa.py <dossier EDEN> [sortie.json]

Deux exports qui dormaient dans le dossier
------------------------------------------
`lire-eden.py` filtre sur les 22 codes du cadrage, et ces deux fichiers n'en
portent aucun : leur contenu etait donc ecarte, ce qui a ete lu comme une
absence. `CLAUDE.md` les a declares vides pendant une semaine. Le quotidien
fait 1,1 Mo.

  - `EDEN_SF3_Marches_capitaux_H_*.csv` — le **marche monetaire de l'UMOA**,
    hebdomadaire : taux interbancaires de 1 jour a 3 mois, adjudications
    d'injection de liquidite, prises en pension. 137 semaines.
  - `EDEN_SF3_Marches_capitaux_J_*.csv` — les **taux directeurs etrangers**,
    quotidiens : Fed, BCE (trois taux), Japon, BEAC (deux taux). Un millier
    de jours chacun.

Administre ou de marche : la distinction est le coeur de ce lecteur
------------------------------------------------------------------
Un taux directeur est **decide** : sa serie est en paliers, plate entre deux
reunions. Un taux de marche bouge en continu. Confondre les deux fait
afficher « taux directeur de la BCEAO : 3,808 % », ce qu'aucune banque
centrale n'annonce.

L'erreur a ete commise ici avant d'etre corrigee. `SF3205H0AP`, « taux
minimum de soumissions a l'adjudication », vaut exactement 3,500 en semaine 1
de 2024 — le taux directeur de la BCEAO a cette date. La coincidence est
tentante, et fausse : la serie change 44 fois en 137 semaines et prend des
valeurs comme 3,808. C'est le **minimum observe** des offres des banques, pas
un taux annonce : il touche le plancher quand la liquidite est abondante, et
s'en ecarte sinon.

Conclusion a enoncer plutot qu'a masquer : **le taux directeur annonce de la
BCEAO n'est pas dans ces fichiers.** Ce qu'on en tire, c'est le marche
monetaire de l'Union, et le plafond du corridor — `SF3207H0AP`, « taux
maximum de soumissions », qui lui est bien en paliers : 5,50 jusqu'en
semaine 22 de 2025, puis 5,25, puis 5,00 depuis la semaine 11 de 2026.
Les banques ne peuvent pas offrir au-dela du guichet de pret marginal, donc
ce maximum **est** ce guichet.

Les taux etrangers, eux, sont administres et verifiables
--------------------------------------------------------
Leurs paliers tombent aux vraies dates de decision : la Fed le 18/09/2024
(-50 pb) et le 18/12/2024, la BCE le 12/06/2024 puis le 18/09/2024. Rien ici
n'est derive ni lisse — ce sont les taux tels qu'annonces.

L'accent est perdu a l'export
-----------------------------
Les libelles du fichier portent U+FFFD la ou devrait etre un accent : les
octets sont deja abimes dans le CSV, et aucun encodage ne les recupere. On
ecrit donc nos propres libelles, et le libelle brut ne sert qu'a verifier
qu'on parle bien de la meme serie.
"""

import csv
import io
import json
import os
import re
import sys
from pathlib import Path

# ---------------------------------------------------------------------------
# Les series retenues, avec notre libelle et ce qu'on attend de leur forme.
#
# `administre` est une **attente**, pas une lecture : le script mesure la
# forme reelle et signale tout desaccord. C'est ce qui aurait attrape
# l'erreur sur SF3205 du premier coup.
# ---------------------------------------------------------------------------
SERIES = {
    # --- marche monetaire de l'UMOA, hebdomadaire ---
    "SF3201H0AP": ("Taux des prises en pension de l'UMOA", "UMOA", False),
    "SF3202H0AP": ("Taux interbancaire à 1 jour", "UMOA", False),
    "SF3203H0AP": ("Taux interbancaire à 1 semaine", "UMOA", False),
    "SF3204H0AP": ("Taux interbancaire à 1 mois", "UMOA", False),
    "SF3209H0AP": ("Taux interbancaire à 3 mois", "UMOA", False),
    "SF3205H0AP": ("Taux minimum de soumission aux adjudications", "UMOA", False),
    "SF3207H0AP": ("Taux maximum de soumission — guichet de prêt marginal",
                   "UMOA", True),
    "SF3208H0AP": ("Taux moyen pondéré des adjudications d'injection", "UMOA", False),
    "SF3210H0AP": ("Taux moyen pondéré des opérations interbancaires", "UMOA", False),
    # --- taux directeurs, quotidiens ---
    "SF3218J0GP": ("Taux objectif des Federal Funds", "USA", True),
    "SF3212J0GP": ("Taux des opérations principales de refinancement (BCE)",
                   "EMU", True),
    "SF3214J0GP": ("Taux du prêt marginal (BCE)", "EMU", True),
    "SF3215J0GP": ("Taux de la facilité de dépôt (BCE)", "EMU", True),
    "SF3216J0GP": ("Taux d'escompte de la Banque du Japon", "JPN", True),
    "SF3211J0GP": ("Taux des appels d'offres (BEAC)", "CEMAC", True),
    "SF3210J0GP": ("Taux des prises en pension (BEAC)", "CEMAC", True),
}

# Au-dela de cette part de changements, la serie bouge trop pour etre decidee.
SEUIL_ADMINISTRE = 0.15


def periode(entete):
    """« Hebd34-2026 » -> « 2026-W34 » ; « 01/01/2024 » -> « 2024-01-01 »."""
    e = (entete or "").strip()
    m = re.fullmatch(r"Hebd(\d{1,2})-(\d{4})", e, re.I)
    if m:
        return f"{m.group(2)}-W{int(m.group(1)):02d}"
    m = re.fullmatch(r"(\d{2})/(\d{2})/(\d{4})", e)
    if m:
        return f"{m.group(3)}-{m.group(2)}-{m.group(1)}"
    return None


def nombre(v):
    v = (v or "").strip()
    if v in ("", "-", "ND", "NA", "n.d."):
        return None
    try:
        return float(v.replace(" ", "").replace(" ", "").replace(",", "."))
    except ValueError:
        return None


def lis_fichier(chemin):
    """Rend {code_complet: [(periode, valeur)]} pour un export EDEN.

    Un export empile plusieurs blocs — un par localite — et **chaque bloc a
    sa propre ligne d'en-tete**. Prendre la premiere et s'y tenir marcherait
    par chance ici, et casserait le jour ou les blocs ne couvrent pas les
    memes dates. On suit donc le dernier en-tete rencontre.
    """
    with io.open(chemin, encoding="utf-8", errors="replace", newline="") as fh:
        lignes = list(csv.reader(fh, delimiter=";"))

    sorties = {}
    entete = None
    for ligne in lignes:
        if not ligne:
            continue
        c0 = (ligne[0] or "").strip()
        if c0.upper() == "CODE":
            entete = [periode(c) for c in ligne[2:]]
            continue
        if entete is None or not re.fullmatch(r"[A-Z]{3}[A-Z0-9]{7,12}", c0):
            continue
        if c0[3:] not in SERIES:
            continue
        points = []
        for i, brut in enumerate(ligne[2:]):
            if i >= len(entete) or entete[i] is None:
                continue
            v = nombre(brut)
            if v is None:
                continue
            points.append((entete[i], v))
        if points:
            # Un code peut revenir dans deux blocs : on cumule, periode unique.
            deja = dict(sorties.get(c0, []))
            deja.update(dict(points))
            sorties[c0] = sorted(deja.items())
    return sorties


def forme(points):
    """Part des periodes ou la valeur change : la signature d'un taux decide."""
    if len(points) < 2:
        return 0.0, 1
    changements = sum(1 for i in range(1, len(points))
                      if points[i][1] != points[i - 1][1])
    return changements / (len(points) - 1), changements + 1


def main(dossier, sortie):
    d = Path(dossier)
    fichiers = sorted(d.glob("*_SF3_*_H_*.csv")) + sorted(d.glob("*_SF3_*_J_*.csv"))
    if not fichiers:
        print(f"aucun export SF3 hebdomadaire ou quotidien dans {d}")
        return 2

    brut = {}
    for f in fichiers:
        trouve = lis_fichier(f)
        print(f"{f.name} : {len(trouve)} série(s) retenue(s)")
        brut.update(trouve)

    manquantes = [c for c in SERIES if not any(k[3:] == c for k in brut)]
    if manquantes:
        print()
        print(f"⚠ {len(manquantes)} série(s) attendue(s) et absente(s) :")
        for c in manquantes:
            print(f"   {c}  {SERIES[c][0]}")

    series, observations = [], []
    desaccords = []

    print()
    print(f"{'code':15s} {'part chgts':>10s} {'forme':>12s}  {'période':>24s}  libellé")
    for code in sorted(brut, key=lambda k: (SERIES[k[3:]][1], k)):
        points = brut[code]
        libelle, zone, attendu_administre = SERIES[code[3:]]
        part, paliers = forme(points)
        administre = part <= SEUIL_ADMINISTRE
        if administre != attendu_administre:
            desaccords.append(
                f"{code} {libelle} : attendu "
                f"{'administré' if attendu_administre else 'de marché'}, "
                f"mesuré {'administré' if administre else 'de marché'} "
                f"({part:.0%} de changements)"
            )
        etiquette = "administré" if administre else "de marché"
        print(f"{code:15s} {part:9.0%} {etiquette:>12s}  "
              f"{points[0][0]} → {points[-1][0]}  {libelle}")

        series.append({
            "seriesCode": code,
            "libelle": libelle,
            "zone": zone,
            "frequence": "H" if code[9] == "H" else "J",
            "administre": administre,
            "partChangements": round(part, 4),
            "paliers": paliers,
            "debut": points[0][0],
            "fin": points[-1][0],
            "dernier": points[-1][1],
        })
        for per, val in points:
            observations.append({"seriesCode": code, "period": per, "value": val})

    print()
    if desaccords:
        print("⚠ La forme mesurée ne correspond pas à l'attente :")
        for x in desaccords:
            print(f"   {x}")
        print()
        print("   Une série qu'on croyait décidée et qui bouge sans cesse n'est")
        print("   pas un taux directeur. Corriger SERIES avant d'afficher.")
    else:
        print("Chaque série a la forme attendue — administrée ou de marché.")

    print()
    print(f"séries       : {len(series)}")
    print(f"observations : {len(observations)}")

    # Les paliers des taux administres : c'est ce qu'une page affichera.
    print()
    print("Taux administrés — derniers paliers :")
    for s in series:
        if not s["administre"]:
            continue
        points = brut[s["seriesCode"]]
        paliers = [p for i, p in enumerate(points)
                   if i == 0 or points[i - 1][1] != p[1]]
        suite = ", ".join(f"{v} % ({p})" for p, v in paliers[-3:])
        print(f"   {s['zone']:6s} {s['libelle'][:44]:44s} {suite}")

    with io.open(sortie, "w", encoding="utf-8", newline="\n") as fh:
        json.dump({"source": "BCEAO EDEN — marchés de capitaux",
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
                  sys.argv[2] if len(sys.argv) > 2 else "taux-umoa.json"))
