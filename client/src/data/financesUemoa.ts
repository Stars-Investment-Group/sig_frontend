/* =========================================================================
 * Finances publiques de l'UEMOA — DONNEES MESUREES.
 *
 * **Genere**, pas saisi : `python -I scripts/finances-vers-fixture.py`,
 * depuis les 11 annees des bulletins trimestriels d'UMOA-Titres.
 * Ne pas editer a la main.
 *
 * 9 entites, 2014 a 2024.
 *
 * Pourquoi ces chiffres sont les mieux verifies du depot
 * -----------------------------------------------------
 * Trois controles independants, tous passes :
 *   · `recettes - depenses = solde` : 111 cas sur 111.
 *   · `solde / PIB nominal = solde en % du PIB`, le PIB venant d'EDEN donc
 *     d'une autre source : 63 cas sur 63.
 *   · le solde contre la serie EDEN `FP1043A0AP` : sans ecart depuis 2021.
 *
 * Les annees 2025 et au-dela sont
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

export interface FinancesPays {
  /** Code ISO alpha-3, ou « UMOA » pour l'agregat de l'Union. */
  code: string;
  nom: string;
  /** Derniere annee mesuree, en milliards de FCFA. */
  recettes: number | null;
  depenses: number | null;
  solde: number | null;
  /** Solde en % du PIB, du plus ancien au plus recent. */
  soldePctPib: number[];
}

/** Les annees couvertes, dans l'ordre. */
export const FINANCES_ANNEES: readonly string[] = ["2014", "2015", "2016", "2017", "2018", "2019", "2020", "2021", "2022", "2023", "2024"];

/** Plafond du pacte de convergence de l'UEMOA, en % du PIB. */
export const SEUIL_CONVERGENCE = 3;

export const FINANCES_UEMOA: readonly FinancesPays[] = [
  { code: "BEN", nom: "Bénin",
    recettes: 1952.4, depenses: 2344.8, solde: -392.4,
    soldePctPib: [-1.9, -5.85, -4.37, -4.3, -2.9, -0.5, -4.7, -5.7, -5.5, -4.1, -3] },
  { code: "BFA", nom: "Burkina Faso",
    recettes: 3083.4, depenses: 3899.8, solde: -816.4,
    soldePctPib: [-1.9, -1.76, -2.97, -6.9, -4.3, -2.7, -5.5, -5.9, -11, -6.8, -5.8] },
  { code: "CIV", nom: "Côte d'Ivoire",
    recettes: 8663.5, depenses: 10757.2, solde: -2093.7,
    soldePctPib: [-2.2, -2.82, -2.95, -3.3, -2.9, -2.2, -6, -4.9, -6.7, -5.1, -4] },
  { code: "GNB", nom: "Guinée-Bissau",
    recettes: 173, depenses: 282.7, solde: -109.7,
    soldePctPib: [-3.1, -3.45, -5.43, -1.4, -4.4, -3.4, -8.8, -7.1, -6.3, -8.6, -8.2] },
  { code: "MLI", nom: "Mali",
    recettes: 3055.9, depenses: 3412.4, solde: -356.5,
    soldePctPib: [-2.9, -2.37, -3.9, -2.9, -4.7, -1.7, -4.6, -4.1, -4.1, -3.3, -2.2] },
  { code: "NER", nom: "Niger",
    recettes: 1102.7, depenses: 1617, solde: -514.3,
    soldePctPib: [-5.9, -6.76, -4.44, -3.7, -3, -3.6, -5.3, -6.1, -6.7, -5.3, -4.3] },
  { code: "SEN", nom: "Sénégal",
    recettes: 4005.2, depenses: 6674.1, solde: -2668.9,
    soldePctPib: [-3.9, -3.67, -4.85, -3.7, -3.7, -3.9, -10.5, -11.5, -16.1, -14.8, -13.7] },
  { code: "TGO", nom: "Togo",
    recettes: 1342, depenses: 1678.3, solde: -336.3,
    soldePctPib: [-3.3, -6.16, -6.09, -0.2, -0.6, 1.7, -7.2, -4.6, -7.8, -6.2, -5.2] },
  { code: "UMOA", nom: "UMOA (ensemble)",
    recettes: 23378.2, depenses: 30666.3, solde: -7288.1,
    soldePctPib: [-3, -3.64, -3.79, -3.5, -3.3, -2.3, -6.3, -6, -8.2, -6.5, -5.4] },
];
