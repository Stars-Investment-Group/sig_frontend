/* =========================================================================
 * Decomposition de l'inflation, UEMOA — DONNEES MESUREES.
 *
 * **Genere**, pas saisi : `python -I scripts/prix-vers-fixture.py`, depuis
 * les sous-indices de prix du portail EDEN de la BCEAO. Ne pas editer a la
 * main.
 *
 * 9 entites, arretees a 2026-08.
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

export interface PrixPays {
  /** Code ISO alpha-3, ou « UMOA » pour l'agregat de l'Union. */
  code: string;
  nom: string;
  /** Hors produits frais et energie, glissement annuel, en %. */
  sousJacente: number | null;
  /** Fonction alimentation, glissement annuel, en %. */
  alimentation: number | null;
  /** Prix de l'energie, glissement annuel, en %. */
  energie: number | null;
}

/** Mois du dernier point, au format ISO. */
export const PRIX_ARRETE = "2026-08";

export const PRIX_UEMOA: readonly PrixPays[] = [
  { code: "BEN", nom: "Bénin", sousJacente: 0.34, alimentation: -3, energie: 9.18 },
  { code: "BFA", nom: "Burkina Faso", sousJacente: 3.03, alimentation: 4.2, energie: 3.66 },
  { code: "CIV", nom: "Côte d'Ivoire", sousJacente: 1.03, alimentation: 1.2, energie: -0.21 },
  { code: "GNB", nom: "Guinée-Bissau", sousJacente: 0.65, alimentation: -2.9, energie: 0.14 },
  { code: "MLI", nom: "Mali", sousJacente: 1.34, alimentation: 5.7, energie: 6.36 },
  { code: "NER", nom: "Niger", sousJacente: 0.1, alimentation: -2.9, energie: -0.73 },
  { code: "SEN", nom: "Sénégal", sousJacente: 1.23, alimentation: 1.4, energie: -2.2 },
  { code: "TGO", nom: "Togo", sousJacente: 0.28, alimentation: -1.1, energie: 8.69 },
  { code: "UMOA", nom: "UMOA (ensemble)", sousJacente: 1.14, alimentation: 1.1, energie: 2.6 },
];
