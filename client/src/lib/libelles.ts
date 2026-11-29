import type { Frequency, IndicatorCategory } from "@shared/schema";
import type { IndicatorBlock, IndicatorFamily } from "@/data/mockData";

/* =========================================================================
 * Les libelles francais des valeurs typees.
 *
 * Pourquoi traduire ici et pas a la source
 * ----------------------------------------
 * `IndicatorCategory`, `Frequency` et `IndicatorBlock` ne sont pas des
 * textes : ce sont des **valeurs du contrat**, declarees dans
 * `shared/schema.ts` et renvoyees telles quelles par le backend. On
 * compare dessus, on filtre dessus, on les envoie en parametre de route.
 * Les traduire dans les donnees casserait tout cela en silence.
 *
 * Le 2026-11-29, une traduction posee directement sur une de ces valeurs
 * a change `frequency === "Monthly"` en `=== "Mensuelle"` : la comparaison
 * ne pouvait plus etre vraie, et la fiche affichait « Trimestrielle » pour
 * une serie mensuelle. Le typecheck l'a rattrapee parce que le type est
 * une union fermee — sans lui, l'erreur serait passee a l'ecran.
 *
 * D'ou ce fichier : la valeur reste anglaise et comparable, l'ecran lit sa
 * traduction. Les deux ne peuvent plus se confondre.
 *
 * Le repli, et pourquoi il rend la valeur brute
 * ---------------------------------------------
 * Une valeur sans traduction s'affiche telle quelle plutot que vide. Un
 * mot anglais qui depasse se remarque et se corrige ; une case vide se
 * prend pour une donnee manquante et envoie chercher le defaut dans le
 * pipeline. Le defaut le plus utile est celui qui se designe lui-meme.
 * ========================================================================= */

const CATEGORIES: Record<IndicatorCategory, string> = {
  Growth: "Croissance",
  Inflation: "Inflation",
  Fiscal: "Finances publiques",
  External: "Extérieur",
  Markets: "Marchés",
  Labour: "Emploi",
};

const FREQUENCES: Record<Frequency, string> = {
  Annual: "Annuelle",
  Quarterly: "Trimestrielle",
  Monthly: "Mensuelle",
};

/**
 * Les blocs reprennent **mot pour mot** les libelles qui etaient jusqu'ici
 * dans `IndicatorsPage` — formes courtes, taillees pour des pastilles.
 * Les reformuler au passage aurait change des textes deja a l'ecran sans
 * qu'on l'ait demande ; deplacer un dictionnaire et le reecrire sont deux
 * changements distincts, et les melanger rend le second invisible.
 *
 * Ils different volontairement des categories ci-dessus, plus completes :
 * une categorie s'affiche dans une colonne de tableau, qui a la place.
 */
const BLOCS: Record<IndicatorBlock, string> = {
  Growth: "Croissance",
  Inflation: "Inflation",
  External: "Extérieur",
  Fiscal: "Budget",
  "Financial Conditions": "Conditions financières",
  "Policy & Liquidity": "Politique & liquidité",
  Sentiment: "Climat",
};

const FAMILLES: Record<IndicatorFamily, string> = {
  leading: "Avancé",
  coincident: "Coïncident",
  lagging: "Retardé",
};

/** La categorie d'un indicateur, en francais. */
export function libelleCategorie(v: IndicatorCategory | string): string {
  return CATEGORIES[v as IndicatorCategory] ?? v;
}

/** La periodicite d'une serie, en francais. */
export function libelleFrequence(v: Frequency | string): string {
  return FREQUENCES[v as Frequency] ?? v;
}

/** Le bloc de la matrice multi-horizons, en francais. */
export function libelleBloc(v: IndicatorBlock | string): string {
  return BLOCS[v as IndicatorBlock] ?? v;
}

/** La famille d'un indicateur — avance, coincident, retarde. */
export function libelleFamille(v: IndicatorFamily | string): string {
  return FAMILLES[v as IndicatorFamily] ?? v;
}
