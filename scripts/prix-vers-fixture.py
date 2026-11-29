"""Produit le repli statique de la decomposition de l'inflation.

    python -I scripts/prix-vers-fixture.py <prix-uemoa.json> <sortie.ts>

Le repli est le plancher de la carte, pas une alternative : elle doit montrer
quelque chose pendant le chargement, hors ligne, et quand la route repond
mal. Il est donc genere depuis le meme fichier que l'injecteur.

Seul le **dernier mois** entre, et c'est tout ce que la carte affiche. Les 92
mois restent en base, ou l'API sait les lire. La carte d'inflation juste
au-dessus porte deja les courbes ; repeter l'historique ici n'ajouterait
qu'un poids de bundle.

L'inflation d'ensemble n'est **pas** dans ce fichier : elle vient de
`inflationUemoa.ts`, genere depuis le meme export EDEN. La dupliquer ferait
deux sources pour une seule grandeur, et un jour elles differeraient.
"""

import io
import json
import os
import sys

SUFFIXES = {
    "SR3145M0BP": "sousJacente",
    "SR3060M0BP": "alimentation",
    "SR3144M0BP": "energie",
}

NOMS = {
    "BEN": "Bénin", "BFA": "Burkina Faso", "CIV": "Côte d'Ivoire",
    "GNB": "Guinée-Bissau", "MLI": "Mali", "NER": "Niger",
    "SEN": "Sénégal", "TGO": "Togo", "UMOA": "UMOA (ensemble)",
}

ORDRE = ["BEN", "BFA", "CIV", "GNB", "MLI", "NER", "SEN", "TGO", "UMOA"]

PREFIXE = {"AAA": "CIV", "BBB": "BEN", "CCC": "BFA", "DDD": "MLI",
           "HHH": "NER", "KKK": "SEN", "SSS": "GNB", "TTT": "TGO",
           "ZZZ": "UMOA"}


def main(entree, sortie):
    d = json.load(io.open(entree, encoding="utf-8"))

    # (pays, cle) -> {periode: valeur}
    par = {}
    for o in d["observations"]:
        code = o["seriesCode"]
        pays = PREFIXE.get(code[:3])
        cle = SUFFIXES.get(code[3:])
        if pays is None or cle is None:
            continue
        par.setdefault((pays, cle), {})[o["period"]] = o["value"]

    if not par:
        print("aucune série reconnue")
        return 1

    arrete = max(p for v in par.values() for p in v)

    lignes, presents = [], []
    for pays in ORDRE:
        vals = {}
        for cle in SUFFIXES.values():
            points = par.get((pays, cle))
            if not points:
                continue
            # Le dernier mois **disponible pour cette serie**, pas l'arrete
            # global : une serie peut s'arreter un mois plus tot, et prendre
            # alors `null` plutot que la valeur du mois precedent evite de
            # presenter un chiffre ancien comme le dernier connu.
            dernier = max(points)
            vals[cle] = points[dernier] if dernier == arrete else None
        if not any(v is not None for v in vals.values()):
            continue
        presents.append(pays)
        f = lambda c: ("null" if vals.get(c) is None else f"{vals[c]:g}")
        lignes.append(
            f'  {{ code: "{pays}", nom: "{NOMS[pays]}", '
            f'sousJacente: {f("sousJacente")}, '
            f'alimentation: {f("alimentation")}, energie: {f("energie")} }},'
        )

    texte = f'''/* =========================================================================
 * Decomposition de l'inflation, UEMOA — DONNEES MESUREES.
 *
 * **Genere**, pas saisi : `python -I scripts/prix-vers-fixture.py`, depuis
 * les sous-indices de prix du portail EDEN de la BCEAO. Ne pas editer a la
 * main.
 *
 * {len(presents)} entites, arretees a {arrete}.
 *
 * A quoi sert le decoupage
 * ------------------------
 * L'ecart entre l'inflation d'ensemble et la sous-jacente dit **d'ou vient
 * la hausse des prix**. Un ensemble a 3,3 % avec une sous-jacente a 1,3 % —
 * le Mali en aout 2026 — est un choc alimentaire et energetique : il
 * passera. Un ensemble et une sous-jacente tous deux a 3,0 % — le Burkina —
 * est une inflation installee, qui ne passera pas seule. Les deux appellent
 * des decisions opposees, et l'ensemble seul ne permet pas de les
 * distinguer.
 *
 * `SR3145M0BP` est « evolution annuelle de l'indice des prix hors produits
 * frais et energie » : c'est la definition de la sous-jacente. Cette serie a
 * ete declaree absente du depot pendant une semaine, parce qu'elle est hors
 * du cadrage des 22 codes que `lire-eden.py` retient.
 *
 * Ce fichier ne porte **pas** l'inflation d'ensemble : elle vient de
 * `inflationUemoa.ts`, genere depuis le meme export. Deux sources pour une
 * seule grandeur finiraient par differer.
 * ========================================================================= */

export interface PrixPays {{
  /** Code ISO alpha-3, ou « UMOA » pour l'agregat de l'Union. */
  code: string;
  nom: string;
  /** Hors produits frais et energie, glissement annuel, en %. */
  sousJacente: number | null;
  /** Fonction alimentation, glissement annuel, en %. */
  alimentation: number | null;
  /** Prix de l'energie, glissement annuel, en %. */
  energie: number | null;
}}

/** Mois du dernier point, au format ISO. */
export const PRIX_ARRETE = "{arrete}";

export const PRIX_UEMOA: readonly PrixPays[] = [
{chr(10).join(lignes)}
];
'''

    with io.open(sortie, "w", encoding="utf-8", newline="\n") as f:
        f.write(texte)
    print(f"entités : {len(presents)} — {', '.join(presents)}")
    print(f"arrêté  : {arrete}")
    print(f"écrit   : {sortie} ({os.path.getsize(sortie) / 1024:.1f} Ko)")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(sys.argv[1], sys.argv[2]))
