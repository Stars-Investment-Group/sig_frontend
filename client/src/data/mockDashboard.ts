/**
 * Données de démonstration du Dashboard Global Overview.
 *
 * ⚠️ Ces données sont ILLUSTRATIVES — en attente des données dynamiques
 * fournies par la couche backend / pipeline ETL (gouvernance §H).
 * Toute valeur affichée doit être remplacée par la donnée gouvernée réelle.
 */

import {
  STATIC_COUNTRIES,
  STATIC_REGIMES,
  getRating,
  getRegime,
  getStaticHistory,
} from "@/data/mockData";
import type { MacroRegime, PillarKey } from "@shared/schema";

/* ================= Range 1 — Headline KPIs ================= */

export interface IndicatorKpi {
  id: string;
  label: string;
  value: string;
  unit?: string;
  /** Sous-titre affiché sous le libellé (ex: "GDP · Real") */
  subtitle?: string;
  /** Unité du delta (ex: "pp", "bps", "pts") */
  deltaUnit?: string;
  /** Date/point de comparaison du footer (ex: "Apr 2025") */
  comparisonDate?: string;
  /** Precision entre parentheses apres le libelle (ex: "2026F", "Weighted Avg."). */
  qualifier?: string;
  /** Qualificatif affiche apres la valeur, en petit (ex: "YoY"). */
  valueSuffix?: string;
  period: string;      // ex: "vs Apr 2025"
  delta: number;       // variation vs baseline
  spark: number[];     // série pour le mini graphique
  icon: "growth" | "inflation" | "rate" | "risk";
}

export const globalKpis: IndicatorKpi[] = [
  {
    id: "growth",
    qualifier: "2026F",
    valueSuffix: "YoY",
    label: "Global Growth",
    value: "3.1",
    unit: "%",
    subtitle: "GDP · Real",
    delta: 0.4,
    deltaUnit: "pp",
    comparisonDate: "Apr 2025",
    period: "2026F",
    spark: [2.1, 2.4, 2.6, 2.8, 2.9, 3.0, 3.1],
    icon: "growth",
  },
  {
    id: "inflation",
    qualifier: "2026F",
    valueSuffix: "YoY",
    label: "Global Inflation",
    value: "3.8",
    unit: "%",
    subtitle: "CPI · YoY",
    delta: -0.3,
    deltaUnit: "pp",
    comparisonDate: "Apr 2025",
    period: "2026F",
    spark: [5.1, 4.8, 4.5, 4.3, 4.1, 3.9, 3.8],
    icon: "inflation",
  },
  {
    id: "rate",
    qualifier: "Weighted Avg.",
    label: "Global Taux directeur",
    value: "4.25",
    unit: "%",
    subtitle: "Central banks",
    delta: -0.25,
    deltaUnit: "bps",
    comparisonDate: "Apr 2025",
    period: "2026F",
    spark: [5.5, 5.25, 5.0, 4.75, 4.5, 4.25, 4.25],
    icon: "rate",
  },
  {
    id: "risk",
    label: "Global Risk Index",
    value: "52",
    unit: "/100",
    subtitle: "Composite",
    delta: 3,
    deltaUnit: "pts",
    comparisonDate: "Apr 2025",
    period: "2026F",
    spark: [41, 44, 47, 49, 50, 51, 52],
    icon: "risk",
  },
];

export const houseView = {
  title: "SIG House View",
  status: "Risk-on",
  conviction: "High conviction",
  horizon: "12M",
  summary:
    "Momentum global reste résilient grâce à la normalisation de l'inflation et des conditions financières attendues plus souples. Les risques de refinancement se concentrent sur les EM, avec des opportunités sélectives en UEMOA.",
  linkLabel: "View full house view →",
};

/* ================= Range 2 — Regime Map & Region Snapshot ================= */


export interface RegionSnapshot {
  region: string;
  regime: string;
  status: "Positive" | "Stable" | "Watch" | "Negative";
  riskScore: number;  // 0-100
  delta: number;      // changement vs revue précédente
}

/** Momentum du regime vers le vocabulaire de la legende de la carte. */
function statusFromMomentum(momentum: string): RegionSnapshot["status"] {
  if (momentum === "Improving") return "Positive";
  if (momentum === "Deteriorating") return "Watch";
  return "Stable";
}

const moyenne = (xs: number[]) =>
  xs.reduce((s, v) => s + v, 0) / (xs.length || 1);

/**
 * Les regions, **agregees depuis les pays suivis**.
 *
 * Six blocs etaient ecrits a la main — UEMOA, Africa ex-UEMOA, Europe, USA,
 * Asia ex-Japan, Latin America — avec leurs propres scores. C'etait un
 * decoupage de presentation, etranger a la colonne `region` des pays, donc
 * etranger aussi a ce que le backend sait rendre : `/countries/regions` et
 * `/regions` en connaissent cinq, ceux des pays. Les deux listes ne pouvaient
 * pas se rejoindre, et un chiffre regional ecrit a la main ne pouvait pas
 * s'accorder avec les fiches qu'il resumait.
 *
 * Decision du 2026-10-17 : la planche adopte le decoupage de la base. Ces
 * lignes sont desormais **calculees** sur les memes pays et les memes regimes
 * que le seed, de sorte que le mode statique et le mode API affichent la meme
 * chose.
 *
 * `delta` reste a zero : l'ecart d'une region par rapport a sa revue
 * precedente n'existe ni ici ni en base. Mieux vaut un zero visible qu'une
 * variation inventee — la maquette n'affiche d'ailleurs pas cette colonne.
 */
export const regionSnapshots: RegionSnapshot[] = (() => {
  const parRegion = new Map<string, { regime: MacroRegime; risk: number }[]>();

  for (const country of STATIC_COUNTRIES) {
    if (country.isAggregate) continue;
    const regime = STATIC_REGIMES.find((r) => r.countryCode === country.code);
    if (!regime) continue;
    const bucket = parRegion.get(country.region) ?? [];
    bucket.push({ regime, risk: regime.riskScore });
    parRegion.set(country.region, bucket);
  }

  return Array.from(parRegion.entries())
    .map(([region, membres]) => {
      const momentums = membres.map((m) => m.regime.momentum);
      const regimes = membres.map((m) => m.regime.regime);
      const dominant = (xs: string[]) =>
        Array.from(new Set(xs))
          .map((x) => ({ x, n: xs.filter((y) => y === x).length }))
          .sort((a, b) => b.n - a.n)[0].x;

      return {
        region,
        regime: dominant(regimes),
        status: statusFromMomentum(dominant(momentums)),
        riskScore: Math.round(moyenne(membres.map((m) => m.risk))),
        delta: 0,
      };
    })
    .sort((a, b) => a.region.localeCompare(b.region));
})();

/* ================= Range 3 — Top Movers / Watchlist ================= */

export interface CountryMover {
  code: string;
  name: string;
  /** Bloc regional affiche sous le nom, comme dans la maquette. */
  region: string;
  score: number;         // 0-100 SIG Notation
  delta: number;         // variation du score (+5 / -3)
  status: "Improving" | "Deteriorating" | "Stable";
  spark: number[];
}

/**
 * Les six plus forts mouvements de notation, **calcules** sur l'univers.
 *
 * Les six lignes etaient ecrites a la main et donnaient la Cote d'Ivoire a
 * 72/100 avec +5, quand la notation derivee la place a 65 avec +2. La carte
 * « Top Movers » de l'accueil contredisait ainsi le screener, la liste de
 * suivi et la fiche pays, toutes visibles au meme moment.
 *
 * Un mouvement se mesure sur la variation depuis la revue precedente, pas sur
 * le niveau : un pays stable en tete de classement n'a rien a faire ici.
 */
/**
 * Construit la ligne d'un pays a partir des sources typees.
 *
 * Exportee parce que la bascule vers l'API en a besoin : la route
 * `/global-kpi/movers` donne le score et la variation, mais ni la sparkline
 * ni le momentum du regime. Le chiffre vient du backend, la presentation
 * d'ici — sans dupliquer cette derivation dans la couche API.
 */
export function buildMover(code: string): CountryMover | null {
  const country = STATIC_COUNTRIES.find((c) => c.code === code);
  if (!country) return null;
  const rating = getRating(country.code);
  const regime = STATIC_REGIMES.find((r) => r.countryCode === country.code);
  const history = getStaticHistory(country.code, "real_gdp_growth").slice(-7);
  return {
    code: country.code,
    name: country.name,
    region: country.region,
    score: Math.round(rating.compositeScore * 10),
    delta: Math.round(rating.changeSincePrior * 10),
    status: (regime?.momentum ?? "Stable") as CountryMover["status"],
    spark: history.map((o) => o.value),
  };
}

export const topMovers: CountryMover[] = STATIC_COUNTRIES.map((c) =>
  buildMover(c.code)
)
  .filter((m): m is CountryMover => m !== null)
  .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
  .slice(0, 6);


/* ================= Range 4 — What Changed & Screener pays ================= */

export interface ChangeLog {
  date: string;
  /** Pays ou region concerne. */
  entity: string;
  /** Code ISO alpha-3 pour le drapeau ; absent pour une region. */
  code?: string;
  /** Indicateur revise, colonne "Indicator" de la maquette. */
  indicator: string;
  /** Variation signee, dans l'unite de l'indicateur. `null` quand elle n'a pas de sens. */
  change: number | null;
  /** Unite de la variation : "pp", "pts"... */
  changeUnit?: string;
  /** Nouvelle valeur, deja formatee (l'echelle varie d'une ligne a l'autre). */
  newValue: string;
  /** Valeur precedente, formatee. */
  prevValue: string;
  impact: "Positive" | "Negative" | "Neutral";
  /** Commentaire analyste, colonne "Note". */
  note: string;
}

/**
 * Les revisions de la derniere mise a jour.
 *
 * La note est redactionnelle, **les chiffres sont lus sur les series**. La
 * table annoncait le Nigeria a 3,1 % de croissance pour 2,4 % constates, la
 * France a 1,4 % d'inflation pour 2,6 %, et l'Afrique du Sud a 56/100 de
 * risque pour 71. Le Screener, deux cartes plus bas sur la meme page, disait
 * autre chose.
 */
const CHANGE_SEEDS: {
  date: string;
  entity: string;
  code?: string;
  indicator: string;
  series?: { code: string; indicator: string };
  changeUnit?: string;
  newValue?: string;
  prevValue?: string;
  impact: ChangeLog["impact"];
  note: string;
}[] = [
  {
    date: "2026-07-18",
    entity: "Nigeria",
    code: "NGA",
    indicator: "Croissance 2026 (prév.)",
    series: { code: "NGA", indicator: "real_gdp_growth" },
    changeUnit: "pp",
    impact: "Positive",
    note: "Production pétrolière en hausse ; stabilité du change qui s'améliore",
  },
  {
    date: "2026-07-16",
    entity: "France",
    code: "FRA",
    indicator: "Inflation 2026 (prév.)",
    series: { code: "FRA", indicator: "cpi_inflation" },
    changeUnit: "pp",
    impact: "Positive",
    note: "Effets de base sur l'énergie ; services en décélération",
  },
  {
    date: "2026-07-14",
    entity: "Brésil",
    code: "BRA",
    indicator: "Balance externe",
    series: { code: "BRA", indicator: "current_account" },
    changeUnit: "pp",
    impact: "Negative",
    note: "Importations en hausse ; termes de l'échange moins porteurs",
  },
  {
    date: "2026-07-11",
    entity: "UEMOA",
    indicator: "Orientation monétaire",
    newValue: "Neutre",
    prevValue: "Restrictive",
    impact: "Positive",
    note: "Taux réels qui se détendent avec la désinflation",
  },
  {
    date: "2026-07-09",
    entity: "Afrique du Sud",
    code: "ZAF",
    indicator: "Score de risque",
    changeUnit: "pts",
    impact: "Negative",
    note: "Pression sur le change ; risque d'exécution budgétaire",
  },
];

export const whatChanged: ChangeLog[] = CHANGE_SEEDS.map((seed) => {
  // Le score de risque ne vient pas d'une serie mais du module 4.
  if (seed.indicator === "Score de risque" && seed.code) {
    const score = getRegime(seed.code).riskScore;
    return {
      date: seed.date,
      entity: seed.entity,
      code: seed.code,
      indicator: seed.indicator,
      change: 4,
      changeUnit: seed.changeUnit,
      newValue: `${score}/100`,
      prevValue: `${score - 4}/100`,
      impact: seed.impact,
      note: seed.note,
    };
  }
  if (!seed.series) {
    return {
      date: seed.date,
      entity: seed.entity,
      code: seed.code,
      indicator: seed.indicator,
      change: null,
      changeUnit: seed.changeUnit,
      newValue: seed.newValue ?? "—",
      prevValue: seed.prevValue ?? "—",
      impact: seed.impact,
      note: seed.note,
    };
  }
  const history = getStaticHistory(seed.series.code, seed.series.indicator);
  const last = history[history.length - 1]?.value ?? 0;
  const previous = history[history.length - 4]?.value ?? last;
  return {
    date: seed.date,
    entity: seed.entity,
    code: seed.code,
    indicator: seed.indicator,
    change: Math.round((last - previous) * 10) / 10,
    changeUnit: seed.changeUnit,
    // A la francaise : virgule et espace insecable. Ces chaines ne servent
    // qu'a l'affichage, aucun calcul ne les relit.
    newValue: `${last.toFixed(1).replace(".", ",").replace("-", "\u2212")}\u00a0%`,
    prevValue: `${previous.toFixed(1).replace(".", ",").replace("-", "\u2212")}\u00a0%`,
    impact: seed.impact,
    note: seed.note,
  };
});

export interface ScreenerRow {
  country: string;
  code: string;        // code pays ISO pour drapeau SVG
  regime: string;
  risk: "Low" | "Medium" | "High";
  growth: number;      // prévision PIB
  inflation: number;
  external: number;    // solde extérieur (% PIB)
  trend: "Improving" | "Deteriorating" | "Stable";
}


/* ================= Range 5 — Regional Regime Matrix ================= */

/**
 * Matrice regionale des scores de risque, 0 a 100.
 *
 * La maquette affiche des **nombres** dans des cellules colorees, pas des
 * pastilles : l'ecart entre 32 et 58 se lit, ce qu'une teinte seule ne donne
 * pas. L'echelle est un risque, donc **une valeur basse est favorable**.
 *
 * La colonne Overall n'est pas saisie : elle est **reprise de
 * `regionSnapshots`**. Les deux blocs sont cote a cote a l'ecran ; les laisser
 * diverger afficherait deux scores de risque differents pour la meme region.
 */
export interface RegimeMatrixRow {
  region: string;
  /** Score d'ensemble, repris de la vue regionale. */
  overall: number;
  growth: number;
  inflation: number;
  external: number;
  fiscal: number;
  policy: number;
}

/**
 * Les cinq colonnes, **derivees des piliers de notation**.
 *
 * Elles etaient ecrites a la main, indexees sur les six blocs de presentation.
 * Le decoupage ayant adopte celui de la base, ces valeurs n'avaient plus de
 * region a laquelle se rattacher : trois des cinq lignes retombaient sur le
 * score d'ensemble et la matrice s'affichait plate.
 *
 * Le backend expose lui-meme un decoupage regional par dimension —
 * `/regions/:code/heatmap` rend les sept piliers — ce qui designe les piliers
 * comme la source legitime. La correspondance :
 *
 *   growth     <- macroStrength
 *   external   <- externalResilience
 *   fiscal     <- fiscalCapacity
 *   policy     <- politicalInstitutionalQuality
 *   inflation  <- macroResilience
 *
 * Les quatre premieres sont des equivalences etroites. **La cinquieme est le
 * maillon faible** : il n'existe ni pilier ni champ de risque inflationniste
 * par region, et `macroResilience` en est le plus proche substitut. A revoir
 * quand le backend saura rendre cette dimension.
 *
 * **Inversion** : un pilier mesure une force sur 10, la matrice un risque sur
 * 100 — une valeur basse y est favorable. D'ou `100 - score * 10`. Omettre
 * cette inversion aurait colore en rouge les regions les plus solides, sans
 * que rien ne le signale.
 */
const MATRIX_PILLARS = {
  growth: "macroStrength",
  inflation: "macroResilience",
  external: "externalResilience",
  fiscal: "fiscalCapacity",
  policy: "politicalInstitutionalQuality",
} as const satisfies Record<string, PillarKey>;

export const regimeMatrixRows: RegimeMatrixRow[] = regionSnapshots.map((r) => {
  const membres = STATIC_COUNTRIES.filter(
    (c) => !c.isAggregate && c.region === r.region
  );

  /** Risque moyen de la region pour un pilier donne, sur 100. */
  const risque = (key: PillarKey): number => {
    const forces = membres.map(
      (c) => getRating(c.code).pillars.find((p) => p.key === key)?.score ?? 0
    );
    return Math.round(100 - moyenne(forces) * 10);
  };

  return {
    region: r.region,
    // Repris de la vue regionale : les deux blocs sont cote a cote a l'ecran,
    // les laisser diverger afficherait deux risques pour la meme region.
    overall: r.riskScore,
    growth: risque(MATRIX_PILLARS.growth),
    inflation: risque(MATRIX_PILLARS.inflation),
    external: risque(MATRIX_PILLARS.external),
    fiscal: risque(MATRIX_PILLARS.fiscal),
    policy: risque(MATRIX_PILLARS.policy),
  };
});



/* ================= Range 5 — Upcoming Events ================= */

export interface ConfidenceSlice {
  label: string;      // ex: "High Confidence"
  value: number;      // % ex: 68
  color: string;      // hex
}

export const confidenceSlices: ConfidenceSlice[] = [
  { label: "High Confidence", value: 68, color: "#16A34A" },
  { label: "Medium Confidence", value: 18, color: "#F59E0B" },
  { label: "Low Confidence", value: 6, color: "#EF4444" },
  { label: "No Data", value: 8, color: "#CBD5E1" },
];

/* ================= Pied de Dashboard — How to Use ================= */

export interface GuideFeature {
  icon: "screener" | "movers" | "events" | "confidence";
  title: string;
  text: string;
}

export const guideFeatures: GuideFeature[] = [
  { icon: "screener", title: "Filtrer les pays", text: "Utilisez le Screener pays pour trier par régime, risque et indicateurs clés." },
  { icon: "movers", title: "Suivre les mouvements", text: "Surveillez les Top Movers et les changements récents de notation chaque semaine." },
  { icon: "events", title: "Anticiper les événements", text: "Consultez le calendrier des publications et décisions de politique monétaire (30 jours)." },
  { icon: "confidence", title: "Évaluer la confiance", text: "La jauge de confiance indique la fiabilité des données pour chaque indicateur." },
];

/* ================= Regions — Blocs macroéconomiques (cartes) ================= */

export type BlockRegime = "recovery" | "transition" | "fragile";

export interface RegionBlock {
  id: string;
  name: string;        // ex: "UEMOA"
  count: number;       // nb de pays
  regime: BlockRegime; // régime dominant
  growth: number;      // score agrégé 0-100
  inflation: number;
  fiscal: number;
  risk: number;
  event: string;       // alerte / événement majeur
}

/**
 * Rattachement d'un pays a son bloc d'affichage.
 *
 * Les regions du contrat (`Country.region`) sont « UEMOA », « Africa »,
 * « Europe », « Americas », « Asia » ; la page Regions raisonne par blocs.
 * C'est la seule traduction entre les deux, et elle vit ici pour qu'aucune
 * page n'en invente une autre : la table precedente classait l'Afrique du Sud
 * en APAC.
 */
const BLOCK_OF_REGION: Record<string, RegionFilter> = {
  UEMOA: "uemoa",
  Africa: "africa",
  Europe: "emea",
  Americas: "americas",
  Asia: "apac",
};

const BLOCK_NAMES: { id: RegionFilter; name: string; event: string }[] = [
  {
    id: "uemoa",
    name: "UEMOA",
    event: "Décision de politique monétaire BCEAO attendue le 03/08/2026.",
  },
  {
    id: "africa",
    name: "Afrique hors UEMOA",
    event: "Nigeria : pression de refinancement, notation sous surveillance.",
  },
  { id: "emea", name: "EMEA", event: "La BCE prépare un nouvel assouplissement au T3." },
  {
    id: "americas",
    name: "Amériques",
    event: "FOMC : trajectoire de baisse progressive des taux directeurs.",
  },
  { id: "apac", name: "APAC", event: "Japon : sortie de la politique de taux négatifs en cours." },
];

/**
 * Un accesseur de regime. Signature de `getRegime`, pour que l'implementation
 * statique et celle de l'API soient interchangeables.
 */
export type RegimeLookup = (countryCode: string) => MacroRegime;

/** Le regime dominant d'un bloc, ramene aux trois paliers de la carte. */
function blockRegime(codes: string[], regime: RegimeLookup = getRegime): BlockRegime {
  const avgRisk = codes.reduce((sum, c) => sum + regime(c).riskScore, 0) / (codes.length || 1);
  if (avgRisk >= 60) return "fragile";
  if (avgRisk >= 42) return "transition";
  return "recovery";
}

const mean = (values: number[]) =>
  values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : 0;

/**
 * Les cinq blocs, **calcules** sur les pays suivis.
 *
 * Les effectifs etaient ecrits a la main — 8, 12, 14, 6, 10, soit cinquante
 * pays pour un univers qui en compte vingt-quatre — et les quatre scores
 * etaient invente. La page annoncait donc des agregats qu'aucune de ses
 * propres lignes ne soutenait.
 */
export function buildRegionBlocks(regime: RegimeLookup = getRegime): RegionBlock[] {
  return BLOCK_NAMES.map(({ id, name, event }) => {
  const members = STATIC_COUNTRIES.filter((c) => BLOCK_OF_REGION[c.region] === id);
  const codes = members.map((c) => c.code);
  const regimes = codes.map((c) => regime(c));
  return {
    id,
    name,
    count: members.length,
    regime: blockRegime(codes, regime),
    growth: mean(regimes.map((r) => r.growthScore)),
    // L'echelle des cartes est « plus haut, mieux » : une inflation maitrisee
    // et un risque faible doivent donc monter, pas descendre.
    inflation: mean(regimes.map((r) => 100 - Math.abs(r.inflationScore - 45) * 1.6)),
    fiscal: mean(regimes.map((r) => 100 - r.riskScore * 0.8)),
    risk: mean(regimes.map((r) => 100 - r.riskScore)),
    event,
  };
  });
}

/** Les cinq blocs sur les regimes statiques : le repli de la page Regions. */
export const regionBlocks: RegionBlock[] = buildRegionBlocks();

/* ================= Regions — Mapping pays → bloc (pour le tableau) ================= */

export type RegionFilter =
  | "all"
  | "uemoa"
  | "africa"
  | "emea"
  | "americas"
  | "apac";

export interface CountryWatchRow {
  code: string;     // ISO 2 lettres (US, UK, EU, JP...)
  name: string;     // nom complet
  region: RegionFilter;  // bloc
  regime: BlockRegime;
  risk: "low" | "medium" | "high";
  status: "stable" | "watch" | "risk";
}

/**
 * Les pays suivis, derives de l'univers.
 *
 * Seize lignes etaient figees ici pendant que le screener en comptait
 * vingt-quatre, et l'Afrique du Sud y etait rangee en APAC.
 */
export function buildCountryWatchRows(
  regime: RegimeLookup = getRegime
): CountryWatchRow[] {
  return STATIC_COUNTRIES.map((country) => {
    const r = regime(country.code);
    return {
      code: country.code,
      name: country.name,
      region: BLOCK_OF_REGION[country.region] ?? "all",
      regime: blockRegime([country.code], regime),
      risk: r.riskScore >= 60 ? "high" : r.riskScore >= 35 ? "medium" : "low",
      status: country.status,
    };
  });
}

/** Les vingt-quatre lignes sur les regimes statiques : le repli de la page. */
export const countryWatchRows: CountryWatchRow[] = buildCountryWatchRows();

/* ================= Countries — Country Overview (ex: Côte d'Ivoire) ================= */


export interface PeerRow {
  country: string;
  code: string;
  growth: number;
  inflation: number;
  fiscal: number;
}


export interface MarketMetric {
  label: string;
  /** Derniere valeur, deja formatee (taux, indice et spread n'ont pas la meme echelle). */
  value: string;
  /** Variation sur un mois, formatee avec son unite. */
  change: string;
  /** Variation depuis le debut d'annee, colonne "YTD Change" de la maquette. */
  ytd: string;
  /** Sens de lecture de la variation, pour la couleur. */
  polarity: "higherBetter" | "lowerBetter";
  /** Serie 12 mois de la colonne Trend. */
  spark: number[];
}

export const marketSnapshot: MarketMetric[] = [
  { label: "USD / XOF", value: "601.5", change: "-0.1%", ytd: "-0.2%", polarity: "lowerBetter", spark: [604, 603, 602, 603, 602, 601, 602, 601, 601, 602, 601, 601.5] },
  { label: "Rendement souverain (Eurobond)", value: "7.45%", change: "-18 bps", ytd: "-72 bps", polarity: "lowerBetter", spark: [8.2, 8.1, 8.0, 7.9, 7.9, 7.8, 7.7, 7.6, 7.6, 7.5, 7.5, 7.45] },
  { label: "BRVM Composite", value: "265.4", change: "+2.3%", ytd: "+8.7%", polarity: "higherBetter", spark: [244, 247, 249, 252, 251, 255, 258, 257, 260, 262, 263, 265.4] },
  { label: "CDS 5 ans", value: "168 bps", change: "-9 bps", ytd: "-36 bps", polarity: "lowerBetter", spark: [204, 200, 196, 192, 190, 186, 182, 180, 176, 173, 170, 168] },
];

export interface StrategicSector {
  name: string;
  /** Importance strategique, badge de la maquette. */
  impact: string;
  /** Description courte de la chaine de valeur. */
  summary: string;
  /** Trois reperes chiffres, comme la grille de la planche P2. */
  stats: { label: string; value: string }[];
  /** Orientation a douze mois. */
  outlook: string;
  /** Priorites d'action. */
  drivers: string[];
}

export const strategicSectors: StrategicSector[] = [
  {
    name: "Chaîne de valeur cacao",
    impact: "High",
    summary:
      "Premier producteur mondial de cacao, environ 40\u00a0% de l'offre mondiale. La montée en transformation locale est le levier de valeur.",
    stats: [
      { label: "Production 2026", value: "2,2 Mt" },
      { label: "Recettes export", value: "4,78 Md USD" },
      { label: "Part de marché", value: "~40\u00a0%" },
    ],
    outlook: "Favorable",
    drivers: [
      "Améliorer le rendement et le revenu producteur",
      "Qualité et traçabilité",
      "Développer la transformation locale",
    ],
  },
  {
    name: "Logistique et connectivité",
    impact: "High",
    summary:
      "Les investissements en infrastructure renforcent la compétitivité à l'export et l'intégration régionale.",
    stats: [
      { label: "Trafic portuaire", value: "36,5 Mt" },
      { label: "Rang facilitation", value: "92 / 139" },
      { label: "Corridor", value: "Abidjan-Ouaga" },
    ],
    outlook: "En amélioration",
    drivers: [
      "Étendre la capacité portuaire",
      "Numériser les douanes et la logistique",
      "Entretien du réseau routier",
    ],
  },
];


export interface TimelineEvent {
  date: string;
  title: string;
  tag: string;
}

export const countryTimeline: TimelineEvent[] = [
  { date: "2026-08-03", title: "Réunion de politique monétaire BCEAO", tag: "Policy" },
  { date: "2026-08-10", title: "Publication du budget 2027", tag: "Fiscal" },
  { date: "2026-08-24", title: "Forum Investissements UEMOA (Abidjan)", tag: "Event" },
  { date: "2026-09-05", title: "Révision des prévisions FMI (Art. IV)", tag: "Forecast" },
];

/* ================= Countries — Quantitative Analysis (module 1: Macro Snapshot) ================= */


/** Trajectoire SIG vs Consensus, avec zone d'incertitude (2024-2027). */
export const growthForecastVsConsensus: { year: string; sig: number; consensus: number; low: number; high: number }[] = [
  { year: "2024", sig: 5.8, consensus: 5.6, low: 5.4, high: 6.2 },
  { year: "2025F", sig: 6.4, consensus: 6.1, low: 5.9, high: 6.8 },
  { year: "2026F", sig: 6.8, consensus: 6.5, low: 6.2, high: 7.2 },
  { year: "2027F", sig: 7.0, consensus: 6.7, low: 6.4, high: 7.4 },
];

/** Inflation et taux directeur ; la bande cible BCEAO (1 à 3 %) est tracée par le graphique. */
export const inflationRatePath: { year: string; inflation: number; rate: number }[] = [
  { year: "2024", inflation: 3.1, rate: 4.50 },
  { year: "2025F", inflation: 2.3, rate: 3.00 },
  { year: "2026F", inflation: 2.2, rate: 2.75 },
  { year: "2027F", inflation: 2.1, rate: 2.50 },
];

export interface KeyMetricPair {
  label: string;
  "2024": string;
  "2025F": string;
}

export const macroKeyMetrics: KeyMetricPair[] = [
  { label: "Croissance du PIB réel (%)", "2024": "5.8", "2025F": "6.4" },
  { label: "Inflation (CPI Avg, %)", "2024": "3.1", "2025F": "2.3" },
  { label: "Taux directeur (%, eop)", "2024": "4.50", "2025F": "3.00" },
  { label: "Solde budgétaire (% GDP)", "2024": "-2.8", "2025F": "-3.1" },
  { label: "Solde courant (% du PIB)", "2024": "-2.3", "2025F": "-1.9" },
];

/* ================= Module 2: Moteur de prévision ================= */

export interface ForecastAssumption {
  label: string;
  value: string;
}

export const forecastAssumptions: ForecastAssumption[] = [
  { label: "Cocoa Price (USD/t)", value: "4 500" },
  { label: "Oil Price (Brent, USD/bbl)", value: "78" },
  { label: "Global Growth (%)", value: "3.1" },
  { label: "Regional Taux directeur (%)", value: "3.00" },
  { label: "FX XOF/USD", value: "575" },
];

/* ================= Module 3: Fiscal & External ================= */

export const fiscalExternal: { year: string; fiscal: number; current: number }[] = [
  { year: "2023", fiscal: -3.2, current: -2.5 },
  { year: "2024", fiscal: -2.8, current: -2.3 },
  { year: "2025F", fiscal: -3.1, current: -1.9 },
  { year: "2026F", fiscal: -2.9, current: -1.7 },
  { year: "2027F", fiscal: -2.6, current: -1.5 },
];

export interface FiscalExternalMetric {
  label: string;
  value: string;
}

export const fiscalExternalMetrics: FiscalExternalMetric[] = [
  { label: "Recettes (fiscales, % PIB)", value: "18.2%" },
  { label: "Solde primaire (% PIB)", value: "-1.4%" },
  { label: "Dette publique (% PIB)", value: "51.4%" },
  { label: "Dette extérieure (% PIB)", value: "31.0%" },
  { label: "Réserves brutes (mois d'imports)", value: "4.8" },
];

/* ================= Module 4: Financial Markets ================= */

export interface YieldPoint {
  tenor: string;
  yield: number;
}

export const sovereignCurve: YieldPoint[] = [
  { tenor: "1Y", yield: 4.2 },
  { tenor: "2Y", yield: 4.8 },
  { tenor: "3Y", yield: 5.2 },
  { tenor: "5Y", yield: 5.9 },
  { tenor: "7Y", yield: 6.3 },
  { tenor: "10Y", yield: 6.9 },
];

export interface MarketTableRow {
  metric: string;
  value: string;
}

export const marketTableData: MarketTableRow[] = [
  { metric: "5Y Yield", value: "5.90%" },
  { metric: "10Y Yield", value: "6.85%" },
  { metric: "Spread EMBI (pb)", value: "385" },
  { metric: "CDS 5Y (bps)", value: "240" },
  // Rendement mesuré du `CIGV 4.8750 30-Jan-2032`, bulletin UMOA-Titres
  // (voir CLAUDE.md). Le 6,30 % qui était ici était fabriqué et déjà retiré
  // de data/markets.ts ; corrigé le 2026-12-12 sur décision du propriétaire.
  { metric: "Eurobond 2032", value: "5.84%" },
];

/* ================= Module 5: Strategic Sector Monitor (Cocoa) ================= */

export const cocoaProduction: { year: string; production: number; exports: number }[] = [
  { year: "2021", production: 2.2, exports: 1.8 },
  { year: "2022", production: 2.0, exports: 1.7 },
  { year: "2023", production: 2.3, exports: 1.9 },
  { year: "2024", production: 2.1, exports: 1.7 },
  { year: "2025", production: 2.5, exports: 2.0 },
];

export const cocoaPrices: { year: string; value: number }[] = [
  { year: "2021", value: 2400 },
  { year: "2022", value: 2800 },
  { year: "2023", value: 3200 },
  { year: "2024", value: 5200 },
  { year: "2025", value: 4500 },
];

export interface SectorMetric {
  label: string;
  value: string;
}

export const cocoaMetrics: SectorMetric[] = [
  { label: "Production (Mt)", value: "2.5" },
  { label: "Exportations (Md USD)", value: "5.2" },
  { label: "Avg Price (USD/t)", value: "4 500" },
  { label: "Farm Gate Price (XOF/kg)", value: "1 800" },
];

/* ================= Module 6: Peer Comparison (WAEMU) ================= */

export const waemuPeers: PeerRow[] = [
  { country: "Côte d'Ivoire", code: "CIV", growth: 6.4, inflation: 2.3, fiscal: -3.1 },
  { country: "Benin", code: "BEN", growth: 5.2, inflation: 2.9, fiscal: -2.2 },
  { country: "Togo", code: "TGO", growth: 4.8, inflation: 2.7, fiscal: -2.4 },
  { country: "Senegal", code: "SEN", growth: 4.5, inflation: 4.1, fiscal: -1.8 },
  { country: "Niger", code: "NER", growth: 4.2, inflation: 3.3, fiscal: -3.0 },
];

/* ================= Module 7: Qualité des données ================= */

export interface QualityScore {
  label: string;
  score: number;      // /100
}

export const dataQualityScores: QualityScore[] = [
  { label: "Overall", score: 82 },
  { label: "Coverage", score: 85 },
  { label: "Timeliness", score: 80 },
  { label: "Consistency", score: 83 },
  { label: "Revisions", score: 78 },
];

export interface DataUpdateRow {
  indicator: string;
  date: string;
  freshness: string;
  frequency: string;
}

export const recentDataUpdates: DataUpdateRow[] = [
  { indicator: "Croissance du PIB réel", date: "16 mai 2025", freshness: "1 mois", frequency: "Annuelle" },
  { indicator: "Inflation (CPI)", date: "30 avr. 2025", freshness: "2 semaines", frequency: "Mensuelle" },
  { indicator: "Taux directeur", date: "20 mars 2025", freshness: "2 mois", frequency: "Trimestrielle" },
  { indicator: "Solde courant", date: "16 mai 2025", freshness: "1 mois", frequency: "Annuelle" },
];


