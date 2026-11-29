/* =========================================================================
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
 * Un **taux de marche** bouge chaque semaine ; on garde les 26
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

export interface Palier {
  /** ISO : « 2026-09-16 » au jour, « 2026-W11 » a la semaine. */
  periode: string;
  valeur: number;
}

export interface TauxDirecteur {
  code: string;
  nom: string;
  /** Alpha-3 pour le drapeau, `null` pour une zone qui n'en a pas. */
  drapeau: string | null;
  /** Du plus ancien au plus recent. La derniere valeur court toujours. */
  paliers: Palier[];
}

export interface TauxMarche {
  code: string;
  nom: string;
  /** Periode du premier point de `serie`. */
  debut: string;
  /** Du plus ancien au plus recent, en pourcentage. */
  serie: number[];
}

/** Derniere periode couverte par les taux directeurs. */
export const TAUX_ARRETE_DIRECTEURS = "2026-W34";

/** Derniere semaine couverte par le marche monetaire. */
export const TAUX_ARRETE_MARCHE = "2026-W34";

/** Nombre de semaines du marche monetaire dans ce repli. */
export const TAUX_SEMAINES = 26;

export const TAUX_DIRECTEURS: readonly TauxDirecteur[] = [
  { code: "ZZZSF3218J0GP", nom: "Fed", drapeau: "USA",
    paliers: [{ periode: "2024-01-01", valeur: 5.5 }, { periode: "2024-09-18", valeur: 4.75 }, { periode: "2024-12-18", valeur: 4.5 }, { periode: "2025-09-17", valeur: 4.25 }, { periode: "2025-10-29", valeur: 4 }, { periode: "2025-12-10", valeur: 3.75 }, { periode: "2026-09-16", valeur: 4 }] },
  { code: "ZZZSF3215J0GP", nom: "BCE — facilité de dépôt", drapeau: "EMU",
    paliers: [{ periode: "2024-01-01", valeur: 4 }, { periode: "2024-06-12", valeur: 3.75 }, { periode: "2024-09-18", valeur: 3.5 }, { periode: "2024-10-23", valeur: 3.25 }, { periode: "2024-12-12", valeur: 3 }, { periode: "2025-01-31", valeur: 2.75 }, { periode: "2025-03-12", valeur: 2.5 }, { periode: "2025-04-23", valeur: 2.25 }, { periode: "2025-06-11", valeur: 2 }, { periode: "2026-06-17", valeur: 2.25 }, { periode: "2026-09-16", valeur: 2.5 }] },
  { code: "ZZZSF3216J0GP", nom: "Banque du Japon — escompte", drapeau: "JPN",
    paliers: [{ periode: "2024-01-01", valeur: -0.1 }, { periode: "2024-04-26", valeur: 0.1 }, { periode: "2024-07-31", valeur: 0.25 }, { periode: "2025-01-24", valeur: 0.5 }, { periode: "2025-12-19", valeur: 0.75 }, { periode: "2026-06-16", valeur: 1 }, { periode: "2026-09-18", valeur: 1.25 }] },
  { code: "ZZZSF3211J0GP", nom: "BEAC — appels d'offres", drapeau: null,
    paliers: [{ periode: "2024-01-01", valeur: 4.5 }, { periode: "2025-12-15", valeur: 4.75 }, { periode: "2026-06-29", valeur: 4.5 }] },
  { code: "ZZZSF3207H0AP", nom: "BCEAO — guichet de prêt marginal", drapeau: "CIV",
    paliers: [{ periode: "2024-W01", valeur: 5.5 }, { periode: "2025-W23", valeur: 5.25 }, { periode: "2026-W11", valeur: 5 }] },
];

export const TAUX_MARCHE_UMOA: readonly TauxMarche[] = [
  { code: "ZZZSF3202H0AP", nom: "Interbancaire 1 jour", debut: "2026-W09",
    serie: [4.12, 4.1, 4.06, 3.64, 4.52, 3.83, 4, 4.7, 4.52, 4.04, 4.21, 3.51, 3.66, 3.49, 2.99, 4.31, 3.44, 3.45, 4.21, 4.65, 3.83, 3.36, 3.52, 3.65, 4.15, 3.34] },
  { code: "ZZZSF3203H0AP", nom: "Interbancaire 1 semaine", debut: "2026-W09",
    serie: [4.05, 4.14, 3.78, 3.86, 3.68, 3.77, 3.93, 3.68, 3.62, 3.52, 3.57, 3.46, 3.42, 3.64, 3.56, 3.65, 3.8, 3.81, 3.94, 3.78, 3.79, 3.59, 3.75, 3.68, 3.59, 3.64] },
  { code: "ZZZSF3204H0AP", nom: "Interbancaire 1 mois", debut: "2026-W09",
    serie: [5.26, 5.61, 5.52, 5.64, 4.15, 4.48, 5.31, 5.05, 4.12, 5.65, 5.23, 5.14, 4.33, 5.13, 5.21, 5.17, 5, 4.71, 5.12, 5.17, 4.92, 4.8, 5.02, 5.06, 5.12, 5.4] },
  { code: "ZZZSF3209H0AP", nom: "Interbancaire 3 mois", debut: "2026-W09",
    serie: [5.5, 5.3, 5.16, 4.8, 5.75, 5.13, 5.75, 4.09, 5.04, 5.54, 5.78, 5.13, 3.29, 5.44, 5.75, 5.15, 5.44, 4.36, 5.03, 5.5, 3.63, 5.06, 5.37, 5.96, 5.8, 3.88] },
  { code: "ZZZSF3208H0AP", nom: "Adjudications, moyenne pondérée", debut: "2026-W09",
    serie: [3.76, 3.69, 3.53, 3.466, 3.43, 3.416, 3.387, 3.361, 3.34, 3.34, 3.34, 3.33, 3.33, 3.32, 3.32, 3.35, 3.33, 3.33, 3.33, 3.32, 3.32, 3.32, 3.32, 3.32, 3.31, 3.3] },
];
