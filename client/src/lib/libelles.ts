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

/* =========================================================================
 * Regions, revenus, regimes, perspectives et importance (2026-12-11).
 *
 * Meme regle que plus haut : la valeur reste anglaise, parce qu'on filtre
 * dessus et que le backend la renvoie telle quelle (`region: "Africa"`),
 * et l'ecran lit sa traduction. Le filtre regional de l'accueil compare
 * toujours `"Africa"` ; seule l'option affichee dit « Afrique ».
 *
 * `Recovery` se traduit « Récupération » et non « Reprise » : c'est le mot
 * deja employe par Régimes, Screener et Liste de suivi. Deux mots pour un
 * meme regime, a deux pages d'ecart, se liraient comme deux regimes.
 * ========================================================================= */

const REGIONS: Record<string, string> = {
  Africa: "Afrique",
  Americas: "Amériques",
  Asia: "Asie",
  Europe: "Europe",
  UEMOA: "UEMOA",
  "Middle East": "Moyen-Orient",
  Oceania: "Océanie",
  "West Africa": "Afrique de l'Ouest",
  "Northern Africa": "Afrique du Nord",
  "Southern Africa": "Afrique australe",
  "Northern America": "Amérique du Nord",
  "South America": "Amérique du Sud",
  "Eastern Asia": "Asie de l'Est",
  "Southern Asia": "Asie du Sud",
  "Euro Area": "Zone euro",
  "Northern Europe": "Europe du Nord",
  "Southern Europe": "Europe du Sud",
  "Western Europe": "Europe de l'Ouest",
};

/** Le nom d'une region ou sous-region, en francais. */
export function nomRegion(v: string): string {
  return REGIONS[v] ?? v;
}

const REVENUS: Record<string, string> = {
  High: "Élevé",
  "Upper-Middle": "Intermédiaire supérieur",
  "Lower-Middle": "Intermédiaire inférieur",
  Low: "Faible",
};

/** Le niveau de revenu de la Banque mondiale, en francais. */
export function libelleRevenu(v: string): string {
  return REVENUS[v] ?? v;
}

const REGIMES: Record<string, string> = {
  Expansion: "Expansion",
  Recovery: "Récupération",
  Transition: "Transition",
  Recession: "Récession",
  Stagflation: "Stagflation",
  Goldilocks: "Goldilocks",
  Boom: "Boom",
};

/** Le regime macroeconomique, en francais. */
export function libelleRegime(v: string): string {
  return REGIMES[v] ?? v;
}

/** Perspective de notation et dynamique : le mot et la couleur du point. */
export const PERSPECTIVE: Record<string, { mot: string; point: string }> = {
  Positive: { mot: "Positive", point: "bg-green-500" },
  Stable: { mot: "Stable", point: "bg-blue-500" },
  Negative: { mot: "Négative", point: "bg-red-500" },
};

export const DYNAMIQUE: Record<string, { mot: string; point: string }> = {
  Improving: { mot: "En amélioration", point: "bg-green-500" },
  Stable: { mot: "Stable", point: "bg-blue-500" },
  Deteriorating: { mot: "En dégradation", point: "bg-red-500" },
};

/** Orientation de politique monétaire — mêmes mots que la page Régimes. */
const POLITIQUE: Record<string, string> = {
  Accommodative: "Accommodante",
  Neutral: "Neutre",
  Tight: "Restrictive",
};

export function libellePolitique(stance: string): string {
  return POLITIQUE[stance] ?? stance;
}

/**
 * Les sept piliers de la notation. Les moteurs et freins de la notation ne
 * portent que le libellé anglais du pilier (« Macro Strength »), d'où la
 * double entrée : par clé et par libellé.
 */
const PILIERS: Record<string, string> = {
  macroStrength: "Solidité macroéconomique",
  macroResilience: "Résilience macroéconomique",
  fiscalCapacity: "Capacité budgétaire",
  externalResilience: "Résilience extérieure",
  politicalInstitutionalQuality: "Qualité politique et institutionnelle",
  structuralOpportunity: "Potentiel structurel",
  marketAttractiveness: "Attractivité des marchés",
  "Macro Strength": "Solidité macroéconomique",
  "Macro Resilience": "Résilience macroéconomique",
  "Fiscal Capacity": "Capacité budgétaire",
  "External Resilience": "Résilience extérieure",
  "Political & Institutional Quality": "Qualité politique et institutionnelle",
  "Structural Opportunity": "Potentiel structurel",
  "Market Attractiveness": "Attractivité des marchés",
};

export function libellePilier(cleOuLibelle: string): string {
  return PILIERS[cleOuLibelle] ?? cleOuLibelle;
}

/** Importance d'un evenement du calendrier. */
export const IMPORTANCE: Record<string, { mot: string; point: string }> = {
  High: { mot: "Élevée", point: "bg-red-500" },
  Medium: { mot: "Moyenne", point: "bg-amber-500" },
  Low: { mot: "Faible", point: "bg-muted-foreground" },
};

/* =========================================================================
 * Nombres et dates a la francaise.
 * ========================================================================= */

/** Virgule decimale, vrai signe moins. `signe` ajoute le « + » d'une hausse. */
export function nombreFr(v: number, decimales = 1, signe = false): string {
  const texte = Math.abs(v).toFixed(decimales).replace(".", ",");
  if (v < 0 && Number(texte.replace(",", ".")) !== 0) return `\u2212${texte}`;
  return signe && v > 0 ? `+${texte}` : texte;
}

/** Un pourcentage : « 3,1 % », avec l'espace insecable de rigueur. */
export function pourcentFr(v: number, decimales = 1, signe = false): string {
  return `${nombreFr(v, decimales, signe)}\u00a0%`;
}

/** « 2026-08-03 » -> « 3 août ». L'annee est omise : le bloc dit deja « 30 jours ». */
export function jourCourt(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}
