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

/* =========================================================================
 * Les noms de pays, en francais.
 *
 * Pourquoi une fonction et pas une simple correction des fixtures
 * ---------------------------------------------------------------
 * Parce que le nom arrive aussi **du backend** : `types.ts` declare
 * `country: { code, name }` et les adaptateurs lisent `countryName`.
 * Corriger la fixture seule aurait donne un produit francais hors ligne
 * et anglais des que `VITE_USE_API` est pose — le genre de regression qui
 * ne se voit qu'en demonstration, devant quelqu'un.
 *
 * La cle est le code ISO alpha-3, qui ne change jamais. Le nom, lui,
 * n'est qu'un libelle, et c'est deja la regle du depot : `worldGeo.ts`
 * rappelle de ne jamais apparier sur un nom de pays.
 *
 * Le repli garde le nom recu plutot que de rendre le code : un pays
 * ajoute au catalogue par l'equipe backend s'affichera sous son nom
 * anglais — visible, donc corrigeable — au lieu d'un « ZWE » que
 * personne ne reconnait.
 * ========================================================================= */

const NOMS_PAYS: Record<string, string> = {
  USA: "États-Unis",
  GBR: "Royaume-Uni",
  EMU: "Zone euro",
  JPN: "Japon",
  CAN: "Canada",
  FRA: "France",
  DEU: "Allemagne",
  ITA: "Italie",
  ESP: "Espagne",
  BRA: "Brésil",
  IND: "Inde",
  CHN: "Chine",
  ZAF: "Afrique du Sud",
  CIV: "Côte d'Ivoire",
  SEN: "Sénégal",
  NGA: "Nigeria",
  GHA: "Ghana",
  MAR: "Maroc",
  BEN: "Bénin",
  BFA: "Burkina Faso",
  MLI: "Mali",
  NER: "Niger",
  TGO: "Togo",
  GNB: "Guinée-Bissau",
};

/**
 * Le nom francais d'un pays, a partir de son code ISO alpha-3.
 *
 * `repli` est le nom tel que la source l'a donne — fixture ou API. Il sert
 * quand le code est inconnu du tableau ci-dessus.
 */
export function nomPays(code: string | null | undefined, repli?: string): string {
  if (!code) return repli ?? "—";
  return NOMS_PAYS[code.toUpperCase()] ?? repli ?? code;
}
