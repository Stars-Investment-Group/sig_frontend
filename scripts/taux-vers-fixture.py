"""Produit le repli statique des taux directeurs et du marche monetaire.

    python -I scripts/taux-vers-fixture.py <taux-umoa.json> <sortie.ts> [semaines]

Le repli n'est pas une alternative a l'API, c'est son plancher : la carte
doit montrer quelque chose pendant le chargement, hors ligne, et quand la
route repond mal. Il est donc **genere** depuis les memes observations que
l'API servira — recopier des chiffres mesures a la main en ferait une
fixture de maquette de plus, fausse des la premiere coquille.

Deux traitements, parce que les deux natures de serie ne se resument pas
pareil :

  - un **taux administre** se decrit par ses paliers. On les garde tous :
    sept niveaux pour la Fed sur trois ans, c'est deja tout l'historique.
  - un **taux de marche** bouge chaque semaine. On garde les dernieres,
    assez pour une courbe, pas l'archive.
"""

import io
import json
import os
import sys


def fr(x):
    """Un nombre tel qu'on l'ecrit en TypeScript, sans zero inutile."""
    return f"{x:g}"


def main(entree, sortie, semaines):
    d = json.load(io.open(entree, encoding="utf-8"))
    meta = {s["seriesCode"]: s for s in d["series"]}

    par = {}
    for o in d["observations"]:
        par.setdefault(o["seriesCode"], []).append((o["period"], o["value"]))
    for v in par.values():
        v.sort()

    # Les taux directeurs qu'une page affiche, dans cet ordre.
    DIRECTEURS = [
        ("ZZZSF3218J0GP", "Fed", "USA"),
        ("ZZZSF3215J0GP", "BCE — facilité de dépôt", "EMU"),
        ("ZZZSF3216J0GP", "Banque du Japon — escompte", "JPN"),
        # La BEAC est la banque d'une zone, pas d'un pays : pas de drapeau.
        ("ZZZSF3211J0GP", "BEAC — appels d'offres", None),
        ("ZZZSF3207H0AP", "BCEAO — guichet de prêt marginal", "CIV"),
    ]
    # Le marche monetaire de l'Union.
    MARCHE = [
        ("ZZZSF3202H0AP", "Interbancaire 1 jour"),
        ("ZZZSF3203H0AP", "Interbancaire 1 semaine"),
        ("ZZZSF3204H0AP", "Interbancaire 1 mois"),
        ("ZZZSF3209H0AP", "Interbancaire 3 mois"),
        ("ZZZSF3208H0AP", "Adjudications, moyenne pondérée"),
    ]

    manquants = [c for c, *_ in DIRECTEURS + MARCHE if c not in par]
    if manquants:
        print(f"séries absentes du fichier : {', '.join(manquants)}")
        return 1

    lignes_d = []
    for code, nom, drapeau in DIRECTEURS:
        pts = par[code]
        paliers = [p for i, p in enumerate(pts) if i == 0 or pts[i - 1][1] != p[1]]
        suite = ", ".join(
            f'{{ periode: "{p}", valeur: {fr(v)} }}' for p, v in paliers
        )
        # `null` plutot qu'une chaine vide : la BEAC n'a pas de drapeau
        # manquant, elle n'en a pas, et le type le dit.
        d_ts = '"' + drapeau + '"' if drapeau else "null"
        lignes_d.append(
            f'  {{ code: "{code}", nom: "{nom}", drapeau: {d_ts},\n'
            f"    paliers: [{suite}] }},"
        )

    lignes_m = []
    for code, nom in MARCHE:
        pts = par[code][-semaines:]
        serie = ", ".join(fr(v) for _, v in pts)
        lignes_m.append(
            f'  {{ code: "{code}", nom: "{nom}", debut: "{pts[0][0]}",\n'
            f"    serie: [{serie}] }},"
        )

    arrete_m = max(par[c][-1][0] for c, _ in MARCHE)
    arrete_d = max(par[c][-1][0] for c, *_ in DIRECTEURS)

    texte = f'''/* =========================================================================
 * Taux directeurs et marche monetaire de l'UMOA — DONNEES MESUREES.
 *
 * **Genere**, pas saisi : `python -I scripts/taux-vers-fixture.py`, depuis
 * les exports « marches de capitaux » du portail EDEN de la BCEAO. Ne pas
 * editer a la main.
 *
 * Deux natures de serie, deux formes
 * ----------------------------------
 * Un **taux directeur** est decide : sa serie est en paliers, plate entre
 * deux reunions, et la date de chaque palier est celle de la decision. Il
 * est donc decrit par ses paliers, sans perte — garder les 1 016 valeurs
 * quotidiennes de la Fed pour sept niveaux n'ajouterait rien.
 *
 * Un **taux de marche** bouge chaque semaine ; on garde les {semaines}
 * dernieres, assez pour une courbe.
 *
 * Ce que cette source ne contient pas
 * -----------------------------------
 * **Le taux directeur annonce de la BCEAO n'y est pas.** Les exports portent
 * le marche monetaire de l'Union, pas la decision du Comite de politique
 * monetaire. Le seul taux decide qu'on en tire est le plafond du corridor,
 * le guichet de pret marginal : les banques ne peuvent pas soumissionner
 * au-dela, donc le taux maximum de soumission **est** ce guichet.
 *
 * Le piege, pour qui reprendra ce fichier : `SF3205H0AP`, « taux minimum de
 * soumission », vaut exactement 3,500 en semaine 1 de 2024 — le taux
 * directeur de la BCEAO a cette date. La coincidence est tentante et
 * fausse : la serie change 44 fois en 137 semaines et prend des valeurs
 * comme 3,808. C'est le minimum *observe* des offres des banques.
 * ========================================================================= */

export interface Palier {{
  /** ISO : « 2026-09-16 » au jour, « 2026-W11 » a la semaine. */
  periode: string;
  valeur: number;
}}

export interface TauxDirecteur {{
  code: string;
  nom: string;
  /** Alpha-3 pour le drapeau, `null` pour une zone qui n'en a pas. */
  drapeau: string | null;
  /** Du plus ancien au plus recent. La derniere valeur court toujours. */
  paliers: Palier[];
}}

export interface TauxMarche {{
  code: string;
  nom: string;
  /** Periode du premier point de `serie`. */
  debut: string;
  /** Du plus ancien au plus recent, en pourcentage. */
  serie: number[];
}}

/** Derniere periode couverte par les taux directeurs. */
export const TAUX_ARRETE_DIRECTEURS = "{arrete_d}";

/** Derniere semaine couverte par le marche monetaire. */
export const TAUX_ARRETE_MARCHE = "{arrete_m}";

/** Nombre de semaines du marche monetaire dans ce repli. */
export const TAUX_SEMAINES = {semaines};

export const TAUX_DIRECTEURS: readonly TauxDirecteur[] = [
{chr(10).join(lignes_d)}
];

export const TAUX_MARCHE_UMOA: readonly TauxMarche[] = [
{chr(10).join(lignes_m)}
];
'''

    with io.open(sortie, "w", encoding="utf-8", newline="\n") as f:
        f.write(texte)
    print(f"taux directeurs : {len(lignes_d)} (arrêtés au {arrete_d})")
    print(f"marché monétaire: {len(lignes_m)} séries × {semaines} semaines "
          f"(arrêté à {arrete_m})")
    print(f"écrit           : {sortie} ({os.path.getsize(sortie) / 1024:.1f} Ko)")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(sys.argv[1], sys.argv[2],
                  int(sys.argv[3]) if len(sys.argv) > 3 else 26))
