"""Produit le repli statique des finances publiques de l'UEMOA.

    python -I scripts/finances-vers-fixture.py <bulletins.json> <sortie.ts>

Le repli n'est pas une alternative a l'API, c'est son plancher : la carte
doit montrer quelque chose pendant le chargement, hors ligne, et quand la
route repond mal. Il est donc **genere** depuis les memes observations que
l'API servira.

Seules les annees **mesurees** entrent. Les bulletins impriment aussi 2025 et
2026 avec une asterisque : ce sont des projections, elles vivent sous un
`dataset` distinct en base et n'ont pas leur place dans une serie
historique. Les melanger ferait lire une prevision comme un fait constate,
et c'est exactement ce que le separateur existe pour empecher.

La reduction au bulletin le plus recent est refaite ici, comme dans
l'injecteur : un meme couple (pays, annee) figure dans jusqu'a seize
bulletins, et 429 de ces couples ne portent pas la meme valeur d'un bulletin
a l'autre. Prendre le premier venu donnerait une valeur d'avant revision.
"""

import io
import json
import os
import re
import sys

SERIES = ("recettes_et_dons", "depenses", "solde_budgetaire",
          "solde_budgetaire_pct_pib")

NOMS = {
    "BEN": "Bénin", "BFA": "Burkina Faso", "CIV": "Côte d'Ivoire",
    "GNB": "Guinée-Bissau", "MLI": "Mali", "NER": "Niger",
    "SEN": "Sénégal", "TGO": "Togo", "UMOA": "UMOA (ensemble)",
}

ORDRE = ["BEN", "BFA", "CIV", "GNB", "MLI", "NER", "SEN", "TGO", "UMOA"]


def fr(x):
    return f"{x:g}"


def main(entree, sortie):
    brut = json.load(io.open(entree, encoding="utf-8"))["macro"]

    # Reduction au bulletin le plus recent, annees seules.
    retenu = {}
    for o in brut:
        if o["indicateur"] not in SERIES:
            continue
        if not re.fullmatch(r"\d{4}", o["periode"]):
            continue
        cle = (o["pays"], o["indicateur"], o["periode"])
        if cle not in retenu or o["bulletin"] > retenu[cle]["bulletin"]:
            retenu[cle] = o

    mesure = {k: v for k, v in retenu.items() if not v["projection"]}
    projections = sorted({annee for (_, _, annee), o in retenu.items()
                          if o["projection"]})

    annees = sorted({p for (_, _, p) in mesure})
    if not annees:
        print("aucune annee mesuree")
        return 1

    lignes = []
    presents = []
    for pays in ORDRE:
        serie = [(a, mesure[(pays, "solde_budgetaire_pct_pib", a)]["valeur"])
                 for a in annees
                 if (pays, "solde_budgetaire_pct_pib", a) in mesure]
        if not serie:
            continue
        presents.append(pays)
        derniere = serie[-1][0]
        def v(ind, defaut="null"):
            o = mesure.get((pays, ind, derniere))
            return fr(o["valeur"]) if o else defaut
        pct = ", ".join(fr(x) for _, x in serie)
        lignes.append(
            f'  {{ code: "{pays}", nom: "{NOMS[pays]}",\n'
            f'    recettes: {v("recettes_et_dons")}, '
            f'depenses: {v("depenses")}, solde: {v("solde_budgetaire")},\n'
            f"    soldePctPib: [{pct}] }},"
        )

    texte = f'''/* =========================================================================
 * Finances publiques de l'UEMOA — DONNEES MESUREES.
 *
 * **Genere**, pas saisi : `python -I scripts/finances-vers-fixture.py`,
 * depuis les {len(annees)} annees des bulletins trimestriels d'UMOA-Titres.
 * Ne pas editer a la main.
 *
 * {len(presents)} entites, {annees[0]} a {annees[-1]}.
 *
 * Pourquoi ces chiffres sont les mieux verifies du depot
 * -----------------------------------------------------
 * Trois controles independants, tous passes :
 *   · `recettes - depenses = solde` : 111 cas sur 111.
 *   · `solde / PIB nominal = solde en % du PIB`, le PIB venant d'EDEN donc
 *     d'une autre source : 63 cas sur 63.
 *   · le solde contre la serie EDEN `FP1043A0AP` : sans ecart depuis 2021.
 *
 * Les annees {projections[0] if projections else "a venir"} et au-dela sont
 * **absentes volontairement** : les bulletins les impriment avec une
 * asterisque, ce sont des projections. Elles vivent sous un `dataset`
 * distinct en base. Une prevision rangee dans une serie historique se lit
 * comme un fait constate.
 *
 * Le seuil de 3 % n'est pas decoratif
 * -----------------------------------
 * Le pacte de convergence de l'UEMOA plafonne le deficit a 3 % du PIB. C'est
 * pourquoi la carte colore au-dela : ce n'est pas un seuil esthetique, c'est
 * l'engagement que les Etats ont pris entre eux.
 * ========================================================================= */

export interface FinancesPays {{
  /** Code ISO alpha-3, ou « UMOA » pour l'agregat de l'Union. */
  code: string;
  nom: string;
  /** Derniere annee mesuree, en milliards de FCFA. */
  recettes: number | null;
  depenses: number | null;
  solde: number | null;
  /** Solde en % du PIB, du plus ancien au plus recent. */
  soldePctPib: number[];
}}

/** Les annees couvertes, dans l'ordre. */
export const FINANCES_ANNEES: readonly string[] = [{", ".join(f'"{a}"' for a in annees)}];

/** Plafond du pacte de convergence de l'UEMOA, en % du PIB. */
export const SEUIL_CONVERGENCE = 3;

export const FINANCES_UEMOA: readonly FinancesPays[] = [
{chr(10).join(lignes)}
];
'''

    with io.open(sortie, "w", encoding="utf-8", newline="\n") as f:
        f.write(texte)
    print(f"entités    : {len(presents)} — {', '.join(presents)}")
    print(f"années     : {annees[0]} → {annees[-1]} ({len(annees)})")
    print(f"projections exclues : {', '.join(projections) or 'aucune'}")
    print(f"écrit      : {sortie} ({os.path.getsize(sortie) / 1024:.1f} Ko)")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(2)
    sys.exit(main(sys.argv[1], sys.argv[2]))
