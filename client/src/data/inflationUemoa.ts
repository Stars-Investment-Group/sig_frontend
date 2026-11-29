/* =========================================================================
 * Inflation en glissement annuel, UEMOA — DONNEES MESUREES.
 *
 * **Genere**, pas saisi : `python -I scripts/eden-vers-fixture.py`, depuis
 * les exports EDEN de la BCEAO. Ne pas editer a la main.
 *
 * 9 entites, 24 mois, de 2024-09 a 2026-08.
 * Serie `SR3072M0BP` — « Taux d'inflation en glissement annuel ».
 *
 * A quoi sert ce fichier, et a quoi il ne sert pas
 * -----------------------------------------------
 * C'est le **plancher** de la carte, pas une alternative a l'API : il
 * s'affiche pendant le chargement, hors ligne, et si la route repond mal.
 * L'API sert les memes chiffres, plus l'historique complet — 92 mois en
 * base contre 24 ici.
 *
 * Le libelle de la serie tranche une question restee ouverte dans
 * `docs/CORRESPONDANCE_BCEAO_EDEN.md` : a frequence mensuelle, EDEN publie
 * le **glissement annuel**, pas la moyenne annuelle. Les deux repondent a
 * des questions differentes et ne se comparent pas.
 * ========================================================================= */

export interface SerieInflation {
  /** Code ISO alpha-3, ou « UMOA » pour l'agregat de l'Union. */
  code: string;
  nom: string;
  /** Du plus ancien au plus recent, en pourcentage. */
  serie: number[];
}

/** Mois du dernier point, au format ISO. */
export const INFLATION_ARRETE = "2026-08";

/** Nombre de mois couverts par le repli. */
export const INFLATION_MOIS = 24;

export const INFLATION_UEMOA: readonly SerieInflation[] = [
  { code: "BEN",   nom: "Bénin",               serie: [2.6, 2.1, 0.6, -0.4, 0.6, 0.1, 0.7, 0.8, 0.6, 1.8, 1, 1.3, 2.3, 1.8, 1.1, 1.4, 0.9, -0.1, -0.4, -0.6, -0.6, -0.4, 0, 0.1] },
  { code: "BFA",   nom: "Burkina Faso",        serie: [6.2, 6.3, 3.6, 4.9, 1.5, 2.3, 2.3, 1.8, 1.6, 1.1, -1.1, -3.2, -3.9, -4.1, -2, -2.2, 0.2, 0.8, 0.4, -0.4, 0.1, 1.9, 2.3, 3] },
  { code: "CIV",   nom: "Côte d'Ivoire",       serie: [2.8, 2.6, 2.5, 2.1, 1.7, 0.7, 0.5, 0.8, -0.1, -0.6, -0.8, -0.8, -0.21, 0.3, 0, 0.1, 1.4, 1.9, 2, 1.4, 1.6, 1.8, 1.9, 1.2] },
  { code: "GNB",   nom: "Guinée-Bissau",       serie: [5, 4.9, 5.3, 5.7, 5.4, 5.8, 7.1, 3.8, 0.7, -0.3, -1.9, -1.6, -1.8, -1.5, -1.8, -2.8, -3, -3.5, -4.3, -2.2, -1.2, -1, -0.3, -0.5] },
  { code: "MLI",   nom: "Mali",                serie: [5.5, 6.6, 4.9, 4.9, 6.4, 6.5, 6.7, 6.2, 5.6, 3.2, 2.3, 0.2, -1, -1.2, 0.6, 0.4, -0.8, 0.6, 0.7, 1, 1.3, 2, 2.8, 3.3] },
  { code: "NER",   nom: "Niger",               serie: [7.6, 5.2, 3.8, 4.7, 4.2, 3.6, 3.1, 0.7, -3.8, -7.7, -9.1, -9, -10.1, -8.2, -7.3, -9.4, -10.2, -10.1, -9.8, -7.5, -4.8, -2.9, -2, -0.9] },
  { code: "SEN",   nom: "Sénégal",             serie: [-0.6, -0.2, -0.2, 0.3, 1.8, 0.6, -0.2, -0.2, 0.3, 0.8, 1.8, 2.2, 2.6, 1.9, 2.9, 2.8, 0.4, 0.8, 1.4, 1.4, 1.3, 0.4, 0.3, 1.2] },
  { code: "TGO",   nom: "Togo",                serie: [3.2, 1.7, 1.3, 1.2, 2.2, 2.1, 1.8, 0.8, 0, 0.4, -1.1, -0.3, -0.6, -0.4, 0.2, 0, 0, 0.4, 1.6, 0.7, 0.4, 0.1, 1.6, 0.7] },
  { code: "UMOA",  nom: "UMOA (ensemble)",     serie: [3.6, 3.4, 2.5, 2.6, 2.5, 2.1, 2, 1.5, 0.6, -0.2, -1.1, -1.4, -1.4, -1.1, -0.5, -0.8, -0.5, -0.1, 0.1, 0, 0.4, 0.8, 1.2, 1.3] },
];
