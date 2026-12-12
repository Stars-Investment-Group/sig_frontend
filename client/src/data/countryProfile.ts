import type {
  Country,
  CountryRating,
  MacroObservation,
  MacroRegime,
} from "@shared/schema";
import {
  DYNAMIQUE,
  libellePilier,
  libellePolitique,
  libelleRegime,
  pourcentFr,
} from "@/lib/libelles";
import {
  DATA_AS_OF,
  STATIC_COUNTRIES,
  getRating,
  getRegime,
  getStaticHistory,
} from "@/data/mockData";

/**
 * Profil pays consolidé.
 *
 * La fiche pays affichait jusqu'ici les chiffres de la Côte d'Ivoire quel que
 * soit le pays sélectionné : le sélecteur changeait le drapeau et le titre,
 * pas les données. Ce module reconstruit un profil **cohérent pour chacun des
 * 16 pays** à partir des seules sources typées (modules 1, 3, 4 et 5), afin
 * que les six onglets réagissent réellement au changement de pays.
 *
 * Tout ce qui est dérivé ici est destiné à disparaître : le backend fournira
 * ces agrégats. La forme des objets rendus est donc ce qui compte.
 */

/* =========================================================================
 * Les sources du profil — le raccord que l'API remplace
 * =========================================================================
 *
 * Tout ce que ce module lit passe par ces trois fonctions. En brancher une
 * version servie par le backend suffit donc a faire basculer les six onglets
 * de la fiche pays, sans toucher a une seule derivation.
 *
 * Pourquoi un parametre et non un magasin de module : `getCountryProfile` est
 * appelee **dans des boucles** par le screener, la liste de suivi, les themes
 * et les parametres. Un magasin que seule la fiche pays alimenterait
 * laisserait ces pages lire autre chose qu'elle, et c'est exactement la
 * contradiction entre pages que ce depot s'emploie a supprimer. Passer les
 * sources rend visible, a chaque appel, ce qui est lu.
 */

export interface ProfileSources {
  /** Le regime courant. Doit lever plutot que rendre celui d'un autre pays. */
  regime(countryCode: string): MacroRegime;
  /** La notation courante. Meme regle. */
  rating(countryCode: string): CountryRating;
  /** La serie complete d'un indicateur, millesime final, par ordre de periode. */
  history(countryCode: string, indicatorCode: string): MacroObservation[];
}

/** Les sources statiques : le comportement par defaut, hors ligne. */
export const STATIC_SOURCES: ProfileSources = {
  regime: getRegime,
  rating: getRating,
  history: getStaticHistory,
};

/* =========================================================================
 * Utilitaires
 * ========================================================================= */

/** Hachage déterministe : un même pays doit produire la même série à chaque rendu. */
function hash01(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const pct = (n: number) => `${round1(n).toFixed(1)}%`;

/** Dernière valeur observée d'un indicateur du catalogue. */
function latest(src: ProfileSources, countryCode: string, indicatorCode: string): number | null {
  const history = src.history(countryCode, indicatorCode);
  return history.length ? history[history.length - 1].value : null;
}

/** Série complète d'un indicateur, pour les sparklines. */
function series(src: ProfileSources, countryCode: string, indicatorCode: string): number[] {
  return src.history(countryCode, indicatorCode).map((o) => o.value);
}

/** Variation de la dernière observation par rapport à la précédente. */
function lastChange(src: ProfileSources, countryCode: string, indicatorCode: string): number {
  const history = src.history(countryCode, indicatorCode);
  if (history.length < 2) return 0;
  return round1(history[history.length - 1].value - history[history.length - 2].value);
}

/* =========================================================================
 * Types
 * ========================================================================= */

export interface ProfileKpi {
  id: string;
  label: string;
  value: string;
  /** Variation par rapport à la période précédente, en points. */
  delta: number;
  deltaLabel: string;
  previous: string;
  spark: number[];
  polarity: "higherBetter" | "lowerBetter";
  /** `true` quand la valeur est dérivée faute d'indicateur au catalogue. */
  derived?: boolean;
}

export interface ProfileLine {
  label: string;
  value: string;
}

export interface ProfileYear {
  year: string;
  actual: number | null;
  forecast: number | null;
}

export interface ProfileForecastRow {
  indicator: string;
  a2023: number;
  a2024: number;
  f2025: number;
  f2026: number;
  f2027: number;
  spark: number[];
  polarity: "higherBetter" | "lowerBetter";
}

export interface ProfilePeer {
  code: string;
  name: string;
  growth: number;
  inflation: number;
  fiscal: number;
  score: number;
}

export interface CountryProfile {
  country: Country;
  regime: MacroRegime;
  rating: CountryRating;
  /** Repères macro, tous exprimés en % ou en points de PIB. */
  metrics: {
    growth: number;
    inflation: number;
    policyRate: number;
    unemployment: number;
    fiscalBalance: number;
    currentAccount: number;
    riskScore: number;
  };
  kpis: ProfileKpi[];
  regimeLines: ProfileLine[];
  gdpPath: ProfileYear[];
  forecastRows: ProfileForecastRow[];
  peers: ProfilePeer[];
  /** Libelle du groupe de pairs reellement constitue. */
  peerGroup: string;
  houseView: { stance: CountryRating["outlook"]; bullets: string[] };
  lastUpdated: Date;
}

/* =========================================================================
 * Dérivations
 * ========================================================================= */

/**
 * Le solde budgétaire et le compte courant sont **au catalogue** depuis
 * l'extension du module 2 : ils se lisent comme les autres séries plutôt que
 * de se déduire du score de risque. La marque « dérivé » disparaît avec eux.
 */

function growthRegimeLabel(regime: MacroRegime): string {
  switch (regime.gdpGrowthLevel) {
    case "strong":
      return "Above Potential";
    case "stable":
      return "At Potential";
    case "slow":
      return "Below Potential";
    default:
      return "Contracting";
  }
}

function inflationRegimeLabel(regime: MacroRegime, trend: number): string {
  const level =
    regime.inflationLevel === "high"
      ? "Elevated"
      : regime.inflationLevel === "moderate"
        ? "Moderate"
        : "Subdued";
  const direction = trend < -0.05 ? "easing" : trend > 0.05 ? "rising" : "stable";
  return `${level} & ${direction}`;
}

function pillarLabel(rating: CountryRating, key: string, scale: [string, string, string]): string {
  const score = rating.pillars.find((p) => p.key === key)?.score ?? 5;
  if (score >= 6.5) return scale[0];
  if (score >= 4.5) return scale[1];
  return scale[2];
}

/** Position dans le cycle, lue depuis le régime du module 4. */
function cyclePosition(regime: MacroRegime): string {
  switch (regime.regime) {
    case "Expansion":
    case "Boom":
      return "Mid-to-late expansion";
    case "Recovery":
      return "Early expansion";
    case "Goldilocks":
      return "Mid expansion";
    case "Transition":
      return "Late cycle / inflection";
    case "Stagflation":
      return "Late cycle under stress";
    default:
      return "Contraction";
  }
}

function buildHouseView(
  country: Country,
  regime: MacroRegime,
  rating: CountryRating,
  metrics: CountryProfile["metrics"]
): CountryProfile["houseView"] {
  const bullets = [
    // Phrases affichées telles quelles : les valeurs anglaises du régime, de
    // la dynamique et des piliers sont traduites ici, à l'écriture du texte,
    // et restent anglaises dans les données (2026-12-12).
    `Régime ${libelleRegime(regime.regime).toLowerCase()}, dynamique ${(DYNAMIQUE[regime.momentum]?.mot ?? regime.momentum).toLowerCase()}, croissance à ${pourcentFr(metrics.growth)}.`,
    `Inflation ${regime.inflationLevel === "high" ? "encore élevée" : regime.inflationLevel === "moderate" ? "modérée" : "contenue"} à ${pourcentFr(metrics.inflation)}, politique monétaire ${libellePolitique(regime.policyStance).toLowerCase()}.`,
    `${rating.positiveDrivers[0] ? libellePilier(rating.positiveDrivers[0].label) : "Fondamentaux"} : ${rating.positiveDrivers[0]?.rationale ?? "principal soutien de la notation."}`,
    `Point de vigilance, ${rating.negativeDrivers[0] ? libellePilier(rating.negativeDrivers[0].label).toLowerCase() : "profil de risque"} : ${rating.negativeDrivers[0]?.rationale ?? "à surveiller."}`,
  ];
  if (country.isAggregate) {
    bullets.push("Agrégat de zone : les dispersions internes ne sont pas reflétées par ces scores.");
  }
  return { stance: rating.outlook, bullets };
}

/**
 * Trajectoire annuelle de croissance, 2021 à 2027F.
 *
 * La série statique est mensuelle sur 12 mois : elle ne suffit pas à tracer un
 * historique annuel. L'ancrage se fait sur la dernière valeur connue, avec un
 * profil déterministe autour — remplacé dès que le module 3 servira des
 * périodes annuelles et le drapeau `isForecast`.
 */
function buildGdpPath(countryCode: string, growth: number): ProfileYear[] {
  const years = ["2021", "2022", "2023", "2024", "2025F", "2026F", "2027F"];
  const drift = (hash01(`${countryCode}:gdp`) - 0.5) * 1.6;
  return years.map((year, i) => {
    const isForecast = year.endsWith("F");
    const offset = (hash01(`${countryCode}:gdp:${year}`) - 0.5) * 1.4;
    const trendToNow = (i - 3) * 0.18;
    const value = round1(growth + offset + trendToNow + (isForecast ? drift * 0.5 : 0));
    return {
      year,
      actual: isForecast ? null : value,
      forecast: isForecast ? value : null,
    };
  });
}

function buildForecastRows(
  countryCode: string,
  metrics: CountryProfile["metrics"]
): ProfileForecastRow[] {
  const definitions: {
    indicator: string;
    now: number;
    polarity: "higherBetter" | "lowerBetter";
  }[] = [
    { indicator: "Croissance du PIB réel (%)", now: metrics.growth, polarity: "higherBetter" },
    { indicator: "Inflation, avg (%)", now: metrics.inflation, polarity: "lowerBetter" },
    { indicator: "Solde budgétaire (% GDP)", now: metrics.fiscalBalance, polarity: "higherBetter" },
    { indicator: "Solde courant (% du PIB)", now: metrics.currentAccount, polarity: "higherBetter" },
    { indicator: "Taux directeur (%)", now: metrics.policyRate, polarity: "lowerBetter" },
    { indicator: "Chômage (%)", now: metrics.unemployment, polarity: "lowerBetter" },
  ];

  return definitions.map((d) => {
    const step = (key: string, weight: number) =>
      round1(d.now + (hash01(`${countryCode}:${d.indicator}:${key}`) - 0.5) * 1.1 * weight);
    const a2023 = step("2023", 1.4);
    const a2024 = step("2024", 1.0);
    const f2025 = round1(d.now);
    const f2026 = step("2026", 0.8);
    const f2027 = step("2027", 1.0);
    return {
      ...d,
      a2023,
      a2024,
      f2025,
      f2026,
      f2027,
      spark: [a2023, a2024, f2025, f2026, f2027],
    };
  });
}

/**
 * Pairs du meme bloc regional, a defaut de la meme tranche de revenu.
 *
 * Le repli est frequent : l'UEMOA ne compte que deux pays dans le jeu statique.
 * La fonction renvoie donc **le libelle du groupe reellement constitue**.
 * Sans cela, le selecteur affichait « UEMOA » au-dessus d'une liste contenant
 * l'Inde — le lecteur aurait cru a une erreur de donnees.
 */
function buildPeers(
  src: ProfileSources,
  country: Country
): { peers: ProfilePeer[]; group: string } {
  const sameRegion = STATIC_COUNTRIES.filter(
    (c) => c.region === country.region && c.code !== country.code
  );
  const useRegion = sameRegion.length >= 2;
  const group = useRegion
    ? country.region
    : `Revenu ${country.incomeLevel ?? "comparable"}`;
  const pool = (
    useRegion
      ? sameRegion
      : STATIC_COUNTRIES.filter(
          (c) => c.incomeLevel === country.incomeLevel && c.code !== country.code
        )
  ).slice(0, 5);

  const peers = [country, ...pool].map((c) => {
    const rating = src.rating(c.code);
    return {
      code: c.code,
      name: c.name,
      growth: latest(src, c.code, "real_gdp_growth") ?? 0,
      inflation: latest(src, c.code, "cpi_inflation") ?? 0,
      fiscal: latest(src, c.code, "fiscal_balance") ?? 0,
      score: rating.compositeScore,
    };
  });

  return { peers, group };
}

/* =========================================================================
 * Point d'entrée
 * ========================================================================= */

export function getCountryProfile(
  countryCode: string,
  src: ProfileSources = STATIC_SOURCES
): CountryProfile {
  const country = STATIC_COUNTRIES.find((c) => c.code === countryCode);
  // Pas de `?? STATIC_COUNTRIES[0]` : ce repli rendait la fiche du premier
  // pays sous le drapeau du pays demande, sans rien signaler. `CountriesPage`
  // ramene deja toute URL inconnue vers le pays par defaut et reecrit
  // l'adresse ; un code qui arrive ici est donc une erreur d'appel, pas une
  // saisie utilisateur. Une page blanche vaut mieux qu'un chiffre emprunte.
  if (!country) {
    throw new Error(
      `getCountryProfile : code pays inconnu « ${countryCode} »`
    );
  }
  const regime = src.regime(country.code);
  const rating = src.rating(country.code);

  const metrics = {
    growth: latest(src, country.code, "real_gdp_growth") ?? 0,
    inflation: latest(src, country.code, "cpi_inflation") ?? 0,
    policyRate: latest(src, country.code, "policy_rate") ?? 0,
    unemployment: latest(src, country.code, "unemployment_rate") ?? 0,
    fiscalBalance: latest(src, country.code, "fiscal_balance") ?? 0,
    currentAccount: latest(src, country.code, "current_account") ?? 0,
    riskScore: regime.riskScore,
  };

  const inflationTrend = lastChange(src, country.code, "cpi_inflation");
  const peerGroup = buildPeers(src, country);

  const kpis: ProfileKpi[] = [
    {
      id: "growth",
      label: "Croissance du PIB réel",
      value: pct(metrics.growth),
      delta: lastChange(src, country.code, "real_gdp_growth"),
      deltaLabel: "vs période précédente",
      previous: pct(metrics.growth - lastChange(src, country.code, "real_gdp_growth")),
      spark: series(src, country.code, "real_gdp_growth"),
      polarity: "higherBetter",
    },
    {
      id: "inflation",
      label: "Inflation (CPI)",
      value: pct(metrics.inflation),
      delta: inflationTrend,
      deltaLabel: "vs période précédente",
      previous: pct(metrics.inflation - inflationTrend),
      spark: series(src, country.code, "cpi_inflation"),
      polarity: "lowerBetter",
    },
    {
      id: "fiscal",
      label: "Solde budgétaire (% GDP)",
      value: pct(metrics.fiscalBalance),
      delta: lastChange(src, country.code, "fiscal_balance"),
      deltaLabel: "vs période précédente",
      previous: pct(metrics.fiscalBalance - lastChange(src, country.code, "fiscal_balance")),
      spark: series(src, country.code, "fiscal_balance"),
      polarity: "higherBetter",
    },
    {
      id: "current",
      label: "Solde courant (% du PIB)",
      value: pct(metrics.currentAccount),
      delta: lastChange(src, country.code, "current_account"),
      deltaLabel: "vs période précédente",
      previous: pct(metrics.currentAccount - lastChange(src, country.code, "current_account")),
      spark: series(src, country.code, "current_account"),
      polarity: "higherBetter",
    },
    {
      id: "rate",
      label: "Taux directeur",
      value: pct(metrics.policyRate),
      delta: lastChange(src, country.code, "policy_rate"),
      deltaLabel: "vs période précédente",
      previous: pct(metrics.policyRate - lastChange(src, country.code, "policy_rate")),
      spark: series(src, country.code, "policy_rate"),
      polarity: "lowerBetter",
    },
    {
      id: "risk",
      label: "Overall Risk",
      value: `${metrics.riskScore}/100`,
      delta: -round1(rating.changeSincePrior * 8),
      deltaLabel: "vs revue précédente",
      previous: `${Math.round(metrics.riskScore + rating.changeSincePrior * 8)}/100`,
      spark: series(src, country.code, "cpi_inflation").map((v) =>
        round1(metrics.riskScore + (v - metrics.inflation) * 2)
      ),
      polarity: "lowerBetter",
      derived: true,
    },
  ];

  const regimeLines: ProfileLine[] = [
    { label: "Regime", value: `${regime.regime} / ${regime.momentum}` },
    { label: "Régime de croissance", value: growthRegimeLabel(regime) },
    { label: "Inflation Regime", value: inflationRegimeLabel(regime, inflationTrend) },
    {
      label: "External Position",
      value: pillarLabel(rating, "externalResilience", ["Comfortable", "Adequate", "Stretched"]),
    },
    {
      label: "Fiscal Stance",
      value: pillarLabel(rating, "fiscalCapacity", ["Ample space", "Limited space", "Constrained"]),
    },
    { label: "Policy Stance", value: regime.policyStance },
    { label: "Cycle Position", value: cyclePosition(regime) },
  ];

  return {
    country,
    regime,
    rating,
    metrics,
    kpis,
    regimeLines,
    gdpPath: buildGdpPath(country.code, metrics.growth),
    forecastRows: buildForecastRows(country.code, metrics),
    peers: peerGroup.peers,
    peerGroup: peerGroup.group,
    houseView: buildHouseView(country, regime, rating, metrics),
    lastUpdated: country.lastUpdated ?? DATA_AS_OF,
  };
}
