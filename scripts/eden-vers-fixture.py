"""Produit le repli statique de l'inflation UEMOA depuis la sortie EDEN.

    python -I scripts/eden-vers-fixture.py <eden.json> <sortie.ts> [mois]

Le repli n'est pas une alternative a l'API, c'est son plancher : la page
doit montrer quelque chose pendant le chargement, hors ligne, et quand la
route repond mal. Il est donc **genere** depuis les memes observations que
l'API servira — recopier des chiffres mesures a la main en ferait une
fixture de maquette de plus, fausse des la premiere coquille.

Seuls les derniers mois entrent : la serie complete fait 92 mois sur 9
entites, soit cinq fois ce qu'une carte affiche. L'historique reste en
base, ou l'API sait le lire.
"""

import io
import json
import os
import sys

SUFFIXE = "SR3072M0BP"  # Taux d'inflation en glissement annuel, mensuel.

PREFIXE = {
    "AAA": ("CIV", "Côte d'Ivoire"), "BBB": ("BEN", "Bénin"),
    "CCC": ("BFA", "Burkina Faso"), "DDD": ("MLI", "Mali"),
    "HHH": ("NER", "Niger"), "KKK": ("SEN", "Sénégal"),
    "SSS": ("GNB", "Guinée-Bissau"), "TTT": ("TGO", "Togo"),
    "ZZZ": ("UMOA", "UMOA (ensemble)"),
}

ORDRE = ["BEN", "BFA", "CIV", "GNB", "MLI", "NER", "SEN", "TGO", "UMOA"]


def main(entree, sortie, mois):
    d = json.load(io.open(entree, encoding="utf-8"))
    par_entite = {}
    for o in d["observations"]:
        code = o["seriesCode"]
        if code[3:] != SUFFIXE:
            continue
        pref = code[:3]
        if pref not in PREFIXE:
            continue
        iso, nom = PREFIXE[pref]
        par_entite.setdefault(iso, {"nom": nom, "points": []})
        par_entite[iso]["points"].append((o["period"], o["value"]))

    if not par_entite:
        print(f"aucune série {SUFFIXE} dans {entree}")
        return 1

    for e in par_entite.values():
        e["points"].sort()
        e["points"] = e["points"][-mois:]

    presents = [c for c in ORDRE if c in par_entite]
    fin = max(p for e in par_entite.values() for p, _ in e["points"])
    debut = min(p for e in par_entite.values() for p, _ in e["points"])

    lignes = []
    for c in presents:
        e = par_entite[c]
        serie = ", ".join(f"{v:g}" for _, v in e["points"])
        lignes.append(
            f'  {{ code: {chr(34)+c+chr(34)+",":8s} nom: {chr(34)+e["nom"]+chr(34)+",":22s} '
            f"serie: [{serie}] }},"
        )

    texte = f'''/* =========================================================================
 * Inflation en glissement annuel, UEMOA — DONNEES MESUREES.
 *
 * **Genere**, pas saisi : `python -I scripts/eden-vers-fixture.py`, depuis
 * les exports EDEN de la BCEAO. Ne pas editer a la main.
 *
 * {len(presents)} entites, {mois} mois, de {debut} a {fin}.
 * Serie `{SUFFIXE}` — « Taux d'inflation en glissement annuel ».
 *
 * A quoi sert ce fichier, et a quoi il ne sert pas
 * -----------------------------------------------
 * C'est le **plancher** de la carte, pas une alternative a l'API : il
 * s'affiche pendant le chargement, hors ligne, et si la route repond mal.
 * L'API sert les memes chiffres, plus l'historique complet — 92 mois en
 * base contre {mois} ici.
 *
 * Le libelle de la serie tranche une question restee ouverte dans
 * `docs/CORRESPONDANCE_BCEAO_EDEN.md` : a frequence mensuelle, EDEN publie
 * le **glissement annuel**, pas la moyenne annuelle. Les deux repondent a
 * des questions differentes et ne se comparent pas.
 * ========================================================================= */

export interface SerieInflation {{
  /** Code ISO alpha-3, ou « UMOA » pour l'agregat de l'Union. */
  code: string;
  nom: string;
  /** Du plus ancien au plus recent, en pourcentage. */
  serie: number[];
}}

/** Mois du dernier point, au format ISO. */
export const INFLATION_ARRETE = "{fin}";

/** Nombre de mois couverts par le repli. */
export const INFLATION_MOIS = {mois};

export const INFLATION_UEMOA: readonly SerieInflation[] = [
{chr(10).join(lignes)}
];
'''

    with io.open(sortie, "w", encoding="utf-8", newline="\n") as f:
        f.write(texte)
    print(f"entités : {len(presents)} — {', '.join(presents)}")
    print(f"période : {debut} → {fin} ({mois} mois)")
    print(f"écrit   : {sortie} ({os.path.getsize(sortie) / 1024:.1f} Ko)")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(sys.argv[1], sys.argv[2],
                  int(sys.argv[3]) if len(sys.argv) > 3 else 24))
