import { useMemo, useState } from "react";
import { Link } from "wouter";
import { Flag } from "@/components/Flag";
import { Sparkline } from "@/components/dashboard/Sparkline";
import { Search, Minus, ArrowDownRight, ArrowUpRight } from "lucide-react";
import {
  INDICATOR_BLOCKS,
  INDICATOR_POLARITY,
  STATIC_COUNTRIES,
  indicatorsByBlock,
  type CatalogueEntry,
  type IndicatorBlock,
} from "@/data/mockData";
import { useIndicatorSeries, type SeriesLookup } from "@/api/indicatorSeries";
import { regimeIndex, useRegimes } from "@/api/regimes";
import { sourceAttr } from "@/api/useApiData";
import { getRegime } from "@/data/mockData";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { libelleBloc, libelleRegime, nombreFr, nomRegion } from "@/lib/libelles";
import { InflationUemoaCard } from "@/components/dashboard/InflationUemoaCard";
import { FinancesUemoaCard } from "@/components/dashboard/FinancesUemoaCard";
import { PrixUemoaCard } from "@/components/dashboard/PrixUemoaCard";

/**
 * Indicators — vue multi-pays du catalogue du module 2.
 *
 * La page n'exposait que quatre series — inflation, chomage, taux directeur,
 * croissance — alors que le catalogue en compte vingt-quatre. Elle s'organise
 * desormais par **bloc** : les sept familles de la matrice multi-horizons, et
 * sous chacune ses indicateurs.
 *
 * Trois defauts reparés au passage :
 *  - `REGIME_FR` et `REGIME_CLS` etaient indexes en minuscules (« recovery »)
 *    alors que la donnee est capitalisee (« Recovery ») : tous les libelles
 *    restaient en anglais et toutes les pastilles sortaient bleues, quel que
 *    soit le regime ;
 *  - une troisieme table de regions, ecrite ici a la main, rangeait l'Afrique
 *    du Sud en APAC et versait tout le reste dans EMEA. `Country.region` fait
 *    foi ;
 *  - l'unite etait « % » en dur, ce qui est faux pour un indice ou un nombre
 *    de mois d'importations.
 */

/** Couleur du point de regime, au telephone comme dans le tableau : un point
 *  et un mot, comme sur les autres pages (refonte du 2026-12-12 — la
 *  pastille coloree du tableau est partie). */
const REGIME_POINT: Record<string, string> = {
  Expansion: "bg-blue-500",
  Recovery: "bg-green-500",
  Transition: "bg-amber-500",
  Recession: "bg-red-500",
};

/** Intitule francais de chaque bloc, dans l'ordre de la planche P5. */
/** Une couleur par bloc, pour la bande de resume et les courbes. */
const BLOCK_COLOR: Record<IndicatorBlock, string> = {
  Growth: "#22C55E",
  Inflation: "#EF4444",
  External: "#14B8A6",
  Fiscal: "#8B5CF6",
  "Financial Conditions": "#3B82F6",
  "Policy & Liquidity": "#6366F1",
  Sentiment: "#F59E0B",
};

const RISK_LABEL = {
  all: "Tous les risques",
  low: "Risque faible",
  medium: "Risque moyen",
  high: "Risque élevé",
} as const;

type RiskFilter = keyof typeof RISK_LABEL;

interface Cell {
  value: number | null;
  /** Variation sur un mois, dans l'unite de l'indicateur. */
  delta: number;
  /** Sens **oriente** : « up » signifie favorable, pas « en hausse ». */
  tone: "up" | "down" | "flat";
}

/** Derniere valeur et variation mensuelle, orientees par la polarite. */
function cellOf(
  series: SeriesLookup,
  countryCode: string,
  indicator: CatalogueEntry
): Cell {
  const history = series(countryCode, indicator.code);
  if (history.length === 0) return { value: null, delta: 0, tone: "flat" };
  const last = history[history.length - 1].value;
  const previous = history[history.length - 2]?.value ?? last;
  const change = last - previous;
  const favorable =
    INDICATOR_POLARITY[indicator.code] === "lowerBetter" ? -change : change;
  return {
    value: last,
    delta: change,
    tone: favorable > 0.05 ? "up" : favorable < -0.05 ? "down" : "flat",
  };
}

/** Une valeur a la francaise : virgule, vrai signe moins, espace insecable
 *  avant « % ». Le tableau l'utilise aussi depuis le 2026-12-12 : il
 *  ecrivait « 6.0% » a cote de pages qui ecrivent « 6,0 % ». */
const formatFr = (value: number | null, unit: string) => {
  if (value === null) return "—";
  const nombre = nombreFr(value, 1);
  return unit === "%" ? `${nombre}\u00a0%` : `${nombre}${unit}`;
};

export function IndicatorsPage() {
  const { t } = useI18n();
  const [block, setBlock] = useState<IndicatorBlock>("Growth");
  const [activeCode, setActiveCode] = useState<string>("real_gdp_growth");
  const [query, setQuery] = useState("");
  const [riskFilter, setRiskFilter] = useState<RiskFilter>("all");
  const [regionFilter, setRegionFilter] = useState<string>("all");

  const indicators = useMemo(() => indicatorsByBlock(block), [block]);

  // Une requete par indicateur du bloc ouvert, pas une par pays : la route
  // `?indicator=` rend les vingt-quatre pays d'un coup.
  const codes = useMemo(() => indicators.map((i) => i.code), [indicators]);
  const series = useIndicatorSeries(codes);
  const regimes = useRegimes();
  const parCode = useMemo(() => regimeIndex(regimes.data), [regimes.data]);
  const active =
    indicators.find((i) => i.code === activeCode) ?? indicators[0] ?? null;

  /** Les regions reelles du contrat, pas une table inventee sur place. */
  const regions = useMemo(
    () => Array.from(new Set(STATIC_COUNTRIES.map((c) => c.region))).sort(),
    []
  );

  const rows = useMemo(() => {
    return STATIC_COUNTRIES.map((country) => {
      // `getRegime` leve sur un pays sans regime : c'est voulu, mais ici la
      // liste vient de `STATIC_COUNTRIES`, donc le repli est toujours defini.
      const regime = parCode.get(country.code) ?? getRegime(country.code);
      const cells = new Map<string, Cell>();
      for (const indicator of indicators) {
        cells.set(indicator.code, cellOf(series.data, country.code, indicator));
      }
      return {
        code: country.code,
        name: country.name,
        region: country.region,
        regime: regime.regime,
        risk: regime.riskLevel,
        cells,
      };
    })
      .filter((r) => r.name.toLowerCase().includes(query.toLowerCase()))
      .filter((r) => (riskFilter === "all" ? true : r.risk === riskFilter))
      .filter((r) => (regionFilter === "all" ? true : r.region === regionFilter))
      .sort((a, b) => {
        if (!active) return a.name.localeCompare(b.name);
        return (b.cells.get(active.code)?.value ?? 0) - (a.cells.get(active.code)?.value ?? 0);
      });
  }, [indicators, active, query, riskFilter, regionFilter, series.data, parCode]);

  // Statistiques de la bande de resume, sur l'indicateur selectionne. Le
  // plus haut et le plus bas disent desormais a quel pays ils appartiennent :
  // un maximum sans nom obligeait a le chercher dans le tableau.
  const mesures = active
    ? rows
        .map((r) => ({ nom: r.name, v: r.cells.get(active.code)?.value }))
        .filter((m): m is { nom: string; v: number } => m.v !== null && m.v !== undefined)
    : [];
  const avg = mesures.length ? mesures.reduce((a, m) => a + m.v, 0) / mesures.length : null;
  const plusHaut = mesures.reduce<(typeof mesures)[number] | null>((a, m) => (!a || m.v > a.v ? m : a), null);
  const plusBas = mesures.reduce<(typeof mesures)[number] | null>((a, m) => (!a || m.v < a.v ? m : a), null);
  const up = active ? rows.filter((r) => r.cells.get(active.code)?.tone === "up").length : 0;
  const down = active ? rows.filter((r) => r.cells.get(active.code)?.tone === "down").length : 0;

  const color = BLOCK_COLOR[block];
  // Au-dela de cinq colonnes d'indicateurs, la table deborderait.
  const showTrajectory = indicators.length <= 5;

  const selectBlock = (next: IndicatorBlock) => {
    setBlock(next);
    // L'indicateur actif doit appartenir au bloc affiche.
    setActiveCode(indicatorsByBlock(next)[0]?.code ?? "");
  };

  return (
    <div className="space-y-6" {...sourceAttr(series.fromApi)}>
      {/* ===== En-tête ===== */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t("page.indicators.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("page.indicators.subtitle")}</p>
      </div>

      {/* ===== L'inflation reelle de l'UEMOA, en tete de page.
           Elle vient avant la matrice, et c'est voulu : tout ce qui suit
           est une fixture de maquette, elle seule est mesuree. La mettre
           plus bas aurait laisse croire que les chiffres du dessus le
           sont aussi. ===== */}
      <InflationUemoaCard />
      <PrixUemoaCard />
      <FinancesUemoaCard />

      {/* ===== Blocs ===== */}
      <nav className="flex flex-wrap gap-1.5" aria-label="Familles d'indicateurs">
        {INDICATOR_BLOCKS.map((b) => {
          const isActive = b === block;
          return (
            <button
              key={b}
              onClick={() => selectBlock(b)}
              aria-pressed={isActive}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                isActive
                  ? "border-transparent bg-primary/10 text-primary"
                  : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
            >
              {libelleBloc(b)}
              <span className="ml-1.5 font-normal opacity-70">
                {indicatorsByBlock(b).length}
              </span>
            </button>
          );
        })}
      </nav>

      {/* ===== Résumé de l'indicateur sélectionné ===== */}
      {/* ===== Sélecteur d'indicateur dans le bloc =====
           Une rangée de pastilles, qui défile du doigt au téléphone et passe
           à la ligne ailleurs. Les sept grandes cartes qu'elle remplace
           prenaient deux rangées pour ne dire qu'un nom. */}
      <div
        role="group"
        aria-label="Indicateur affiché"
        className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
      >
        {indicators.map((indicator) => {
          const isActive = active?.code === indicator.code;
          return (
            <button
              key={indicator.code}
              onClick={() => setActiveCode(indicator.code)}
              aria-pressed={isActive}
              className={cn(
                "shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                isActive
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
            >
              {indicator.shortName}
            </button>
          );
        })}
      </div>

      {/* ===== Bande de chiffres de l'indicateur choisi ===== */}
      {active && (
        <section
          aria-label={`Résumé · ${active.shortName}`}
          className="card-surface grid grid-cols-2 gap-px overflow-hidden bg-border md:grid-cols-4 [&>*]:bg-card"
        >
          <div className="px-4 py-3">
            <p className="text-xs text-muted-foreground">
              Moyenne · {mesures.length} pays
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
              {formatFr(avg, active.unit)}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {active.family === "leading"
                ? "Avancé"
                : active.family === "coincident"
                  ? "Coïncident"
                  : "Retardé"}{" "}
              · {active.frequency === "Monthly" ? "mensuel" : "trimestriel"}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-xs text-muted-foreground">Plus haut</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
              {formatFr(plusHaut?.v ?? null, active.unit)}
            </p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{plusHaut?.nom ?? "—"}</p>
          </div>
          <div className="px-4 py-3">
            <p className="text-xs text-muted-foreground">Plus bas</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
              {formatFr(plusBas?.v ?? null, active.unit)}
            </p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{plusBas?.nom ?? "—"}</p>
          </div>
          <div className="px-4 py-3">
            {/* Oriente : « amélioration » et non « hausse ». Une inflation qui
                monte n'est pas une bonne nouvelle. */}
            <p className="text-xs text-muted-foreground">Sur un mois</p>
            <p className="mt-2 flex items-center gap-2 text-sm text-foreground">
              <span className="h-2 w-2 shrink-0 rounded-full bg-green-500" />
              {up} en amélioration
            </p>
            <p className="mt-1 flex items-center gap-2 text-sm text-foreground">
              <span className="h-2 w-2 shrink-0 rounded-full bg-red-500" />
              {down} en dégradation
            </p>
          </div>
        </section>
      )}

      {/* ===== Filtres ===== */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 sm:flex-none">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un pays…"
            className="w-full rounded-md border border-border bg-card py-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <select
          value={riskFilter}
          onChange={(e) => setRiskFilter(e.target.value as RiskFilter)}
          className="rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground focus:outline-none"
        >
          {(Object.keys(RISK_LABEL) as RiskFilter[]).map((key) => (
            <option key={key} value={key}>
              {RISK_LABEL[key]}
            </option>
          ))}
        </select>
        <select
          value={regionFilter}
          onChange={(e) => setRegionFilter(e.target.value)}
          className="rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground focus:outline-none"
        >
          <option value="all">Toutes les régions</option>
          {regions.map((region) => (
            <option key={region} value={region}>
              {nomRegion(region)}
            </option>
          ))}
        </select>
        <p className="ml-auto text-xs text-muted-foreground">
          {rows.length} pays · {indicators.length} indicateur
          {indicators.length > 1 ? "s" : ""} du bloc {libelleBloc(block).toLowerCase()}
        </p>
      </div>

      {/* ===== Téléphone : une liste, l'indicateur choisi seulement =====
           Le tableau faisait près de trois fois la largeur de l'écran. Ici
           chaque pays tient sur deux lignes ; changer d'indicateur (pastilles
           ci-dessus) change le chiffre et le tri. */}
      <section className="card-surface overflow-hidden md:hidden">
        <div className="flex items-baseline justify-between gap-3 px-4 py-2.5 text-xs text-muted-foreground">
          <span className="font-medium">Pays</span>
          <span className="truncate">{active?.shortName}</span>
        </div>
        {rows.length === 0 ? (
          <p className="border-t border-border px-4 py-8 text-center text-sm text-muted-foreground">
            Aucun pays ne correspond aux filtres.
          </p>
        ) : (
          <ul className="divide-y divide-border border-t border-border">
            {rows.map((r) => {
              const cell = active ? r.cells.get(active.code) : undefined;
              return (
                <li key={r.code}>
                  <Link
                    href={`/countries/${r.code}`}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-accent/40"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <Flag code={r.code} size={18} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-foreground">{r.name}</span>
                        <span className="flex items-center gap-1.5 truncate text-[11px] text-muted-foreground">
                          <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", REGIME_POINT[r.regime] ?? "bg-muted-foreground")} />
                          {libelleRegime(r.regime)} · {nomRegion(r.region)}
                        </span>
                      </span>
                    </span>
                    {active && (
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="text-sm font-semibold tabular-nums text-foreground">
                          {formatFr(cell?.value ?? null, active.unit)}
                        </span>
                        <span
                          className={cn(
                            "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums",
                            cell?.tone === "up"
                              ? "bg-green-500/10 text-green-700 dark:text-green-400"
                              : cell?.tone === "down"
                                ? "bg-red-500/10 text-red-700 dark:text-red-400"
                                : "bg-muted text-muted-foreground"
                          )}
                        >
                          {cell?.tone === "up" ? (
                            <ArrowUpRight className="h-3 w-3" />
                          ) : cell?.tone === "down" ? (
                            <ArrowDownRight className="h-3 w-3" />
                          ) : (
                            <Minus className="h-3 w-3" />
                          )}
                          {nombreFr(Math.abs(cell?.delta ?? 0), 1)}
                        </span>
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* ===== Tableau (à partir de la tablette) ===== */}
      <div className="hidden overflow-hidden rounded-lg border border-border md:block">
        <div className="tableau-long">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="th-collant px-4 py-3 font-medium">Pays</th>
                <th className="th-collant px-4 py-3 font-medium">Régime</th>
                {indicators.map((indicator) => (
                  <th key={indicator.code} className="th-collant px-3 py-3 text-right font-medium">
                    <button
                      onClick={() => setActiveCode(indicator.code)}
                      className={cn(
                        "hover:text-foreground",
                        indicator.code === active?.code && "text-foreground"
                      )}
                      title={indicator.name}
                    >
                      {indicator.shortName}
                    </button>
                  </th>
                ))}
                {showTrajectory && (
                  <th className="th-collant px-4 py-3 text-right font-medium">Trajectoire</th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.code} className="border-b border-border/60 last:border-0 hover:bg-accent/40">
                  <td className="px-4 py-2.5">
                    <Link
                      href={`/countries/${r.code}`}
                      className="flex items-center gap-2.5 hover:underline"
                    >
                      <Flag code={r.code} size={18} />
                      <span>
                        <span className="block whitespace-nowrap font-medium text-foreground">{r.name}</span>
                        <span className="block text-[11px] text-muted-foreground">{nomRegion(r.region)}</span>
                      </span>
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <span className="flex items-center gap-2 text-sm text-foreground">
                      <span className={cn("h-2 w-2 shrink-0 rounded-full", REGIME_POINT[r.regime] ?? "bg-muted-foreground")} />
                      {libelleRegime(r.regime)}
                    </span>
                  </td>
                  {indicators.map((indicator) => {
                    const cell = r.cells.get(indicator.code);
                    const strong = indicator.code === active?.code;
                    return (
                      <td
                        key={indicator.code}
                        className={cn(
                          "whitespace-nowrap px-3 py-2.5 text-right tabular-nums",
                          strong ? "font-bold text-foreground" : "text-foreground"
                        )}
                      >
                        {formatFr(cell?.value ?? null, indicator.unit)}
                        <span
                          className={cn(
                            "ml-1.5 inline-flex items-center gap-0.5 text-xs",
                            cell?.tone === "up"
                              ? "text-green-600 dark:text-green-400"
                              : cell?.tone === "down"
                                ? "text-red-600 dark:text-red-400"
                                : "text-muted-foreground"
                          )}
                        >
                          {cell?.tone === "up" ? (
                            <ArrowUpRight className="h-3 w-3" />
                          ) : cell?.tone === "down" ? (
                            <ArrowDownRight className="h-3 w-3" />
                          ) : (
                            <Minus className="h-3 w-3" />
                          )}
                          {nombreFr(Math.abs(cell?.delta ?? 0), 1)}
                        </span>
                      </td>
                    );
                  })}
                  {showTrajectory && (
                    <td className="px-4 py-2">
                      <div className="flex justify-end">
                        {active && (
                          <Sparkline
                            data={series.data(r.code, active.code).map((h) => h.value)}
                            color={r.cells.get(active.code)?.tone === "down" ? "#EF4444" : color}
                            width={84}
                            height={28}
                          />
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td
                    colSpan={indicators.length + (showTrajectory ? 3 : 2)}
                    className="px-4 py-10 text-center text-sm text-muted-foreground"
                  >
                    Aucun pays ne correspond aux filtres.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        La flèche indique le sens <strong className="font-medium">favorable</strong>, pas le sens
        de la variation : une inflation qui recule monte en vert.
      </p>
    </div>
  );
}
