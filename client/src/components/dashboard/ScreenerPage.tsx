import { useMemo, useState } from "react";
import { Flag } from "@/components/Flag";
import { Sparkline } from "@/components/dashboard/Sparkline";
import {
  SlidersHorizontal, Search, RotateCcw, ArrowUp, ArrowDown, ArrowUpDown, Download,
  GitCompare, X, SearchX,
} from "lucide-react";
import { exportCsv } from "@/utils/exportCsv";
import { useI18n } from "@/lib/i18n";
import { Link } from "wouter";
import { buildScreenerRows } from "@/data/screener";
import { getCountryProfile } from "@/data/countryProfile";
import { useUniverseSources } from "@/api/universeSources";
import { sourceAttr } from "@/api/useApiData";
import type { ProfileSources } from "@/data/countryProfile";
import { BandeauMaquette } from "@/components/common/BandeauMaquette";
import { CurseurPlage } from "@/components/common/CurseurPlage";
import { cn } from "@/lib/utils";

/* =========================================================================
 * Screener — Filtre avancé multi-critères sur les pays.
 * Données statiques illustratives (frontend), en attente du backend gouverné.
 *
 * Mise en page (2026-12-08) : les filtres passent en barre au-dessus d'un
 * tableau pleine largeur. La colonne de gauche prenait un quart de l'écran,
 * si bien que le tableau tronquait la colonne « Score SIG » et coupait les
 * noms de pays en deux lignes ; sur téléphone, il fallait faire défiler tous
 * les filtres avant de voir un seul résultat. Les critères chiffrés se
 * déplient à la demande, chacun avec un curseur à deux poignées.
 * ========================================================================= */

/**
 * Les lignes viennent de `buildScreenerRows`, comme le widget de l'accueil.
 *
 * Cette page tenait dix lignes ecrites a la main : avec les memes pays et les
 * memes intitules que l'accueil, elle en donnait d'autres chiffres, et elle
 * annoncait « 10 pays » sur un univers qui en compte vingt-quatre. Deux
 * screeners qui se contredisent valent moins qu'un seul.
 *
 * Le regime et le palier de risque, que la table affiche en pastilles, se
 * deduisent du profil : ils ne sont pas portes par `ScreenerRow`.
 */
interface ScreenRow {
  code: string;
  name: string;
  region: string;
  regime: string;
  risk: "low" | "medium" | "high";
  score: number;
  growth: number;
  inflation: number;
  fiscal: number;
  external: number;
  trend: "Improving" | "Deteriorating" | "Stable";
  spark: number[];
}

/** Trois paliers, comme les filtres de la colonne de gauche. */
function riskBand(score: number): ScreenRow["risk"] {
  if (score < 35) return "low";
  if (score < 60) return "medium";
  return "high";
}

function buildRows(src: ProfileSources): ScreenRow[] {
  return buildScreenerRows().map((row) => {
    const profile = getCountryProfile(row.code, src);
    return {
      code: row.code,
      name: row.country,
      region: row.region,
      regime: row.regime,
      risk: riskBand(row.riskScore),
      score: Math.round(profile.rating.compositeScore * 10),
      growth: row.growth,
      inflation: row.inflation,
      fiscal: profile.metrics.fiscalBalance,
      external: row.external,
      trend: row.trend,
      spark: row.spark,
    };
  });
}

const REGIME_META: Record<string, { label: string; dot: string }> = {
  Expansion: { label: "Expansion", dot: "bg-blue-500" },
  Recovery: { label: "Récupération", dot: "bg-green-500" },
  Transition: { label: "Transition", dot: "bg-amber-500" },
  Recession: { label: "Récession", dot: "bg-red-500" },
};
const RISK_META: Record<ScreenRow["risk"], { label: string; dot: string }> = {
  low: { label: "Faible", dot: "bg-green-500" },
  medium: { label: "Moyen", dot: "bg-amber-500" },
  high: { label: "Élevé", dot: "bg-red-500" },
};
const TREND_COLOR: Record<ScreenRow["trend"], string> = {
  Improving: "#22C55E",
  Deteriorating: "#EF4444",
  Stable: "#64748B",
};

/** La planche P3 compare de deux à huit pays. */
const MAX_COMPARE = 8;

type NumericKey = "growth" | "inflation" | "fiscal" | "external" | "score";

const CRITERIA_LABELS: { key: NumericKey; label: string; court: string; unit: string; step: number }[] = [
  { key: "growth", label: "Croissance PIB", court: "Croiss.", unit: "%", step: 1 },
  { key: "inflation", label: "Inflation", court: "Infl.", unit: "%", step: 1 },
  { key: "score", label: "Score SIG", court: "Score", unit: "", step: 5 },
  { key: "fiscal", label: "Solde budgétaire", court: "Solde budg.", unit: "% PIB", step: 1 },
  { key: "external", label: "Solde courant", court: "Solde cour.", unit: "% PIB", step: 1 },
];

/** Ordre des colonnes chiffrées : le score d'abord, c'est le tri par défaut. */
const ORDRE_COLONNES: NumericKey[] = ["score", "growth", "inflation", "fiscal", "external"];

/** Bornes arrondies vers l'exterieur, calculees sur les lignes affichees. */
function buildCriteria(rows: ScreenRow[]) {
  return CRITERIA_LABELS.map((c) => {
    const values = rows.map((r) => r[c.key]);
    const min = Math.floor(Math.min(...values) / c.step) * c.step;
    const max = Math.ceil(Math.max(...values) / c.step) * c.step;
    // Une plage nulle rendrait le curseur inutilisable.
    return { ...c, min, max: max > min ? max : min + c.step };
  });
}

/** « -3.2 » -> « −3,2 % » : virgule décimale et vrai signe moins. */
function pct(v: number) {
  return `${v.toFixed(1).replace(".", ",").replace("-", "−")} %`;
}
function borne(v: number) {
  return String(v).replace("-", "−");
}

export function ScreenerPage() {
  const { t } = useI18n();
  // Les lignes viennent de `getCountryProfile`, pas de `/country-screener` :
  // cette route fait ~145 requetes en serie et met 21 a 39 secondes. On
  // contourne le N+1 au lieu de l'attendre.
  const sources = useUniverseSources();
  const rows = useMemo(() => buildRows(sources.data), [sources.data]);
  const criteria = useMemo(() => buildCriteria(rows), [rows]);
  // Un filtre qui propose un régime absent des données ne mène qu'à une
  // table vide : on n'offre que ceux qui sont réellement présents.
  const regimes = useMemo(
    () => Array.from(new Set(rows.map((r) => r.regime))).sort(),
    [rows]
  );
  const [query, setQuery] = useState("");
  const [regimeFilter, setRegimeFilter] = useState<string>("all");
  const [riskFilter, setRiskFilter] = useState<string>("all");
  const [ranges, setRanges] = useState<Record<NumericKey, [number, number]>>(() => {
    const init = {} as Record<NumericKey, [number, number]>;
    for (const c of criteria) init[c.key] = [c.min, c.max];
    return init;
  });
  const [criteresOuverts, setCriteresOuverts] = useState(false);
  // La comparaison accepte de deux à huit pays : on plafonne ici plutôt que
  // de laisser /compare en ignorer silencieusement une partie.
  const [selected, setSelected] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState<NumericKey>("score");
  const [sortDesc, setSortDesc] = useState(true);

  const toggleSelected = (code: string) =>
    setSelected((prev) =>
      prev.includes(code)
        ? prev.filter((c) => c !== code)
        : prev.length >= MAX_COMPARE
          ? prev
          : [...prev, code]
    );

  const resetPlage = (key: NumericKey) => {
    const c = criteria.find((x) => x.key === key);
    if (c) setRanges((p) => ({ ...p, [key]: [c.min, c.max] }));
  };

  const reset = () => {
    setSelected([]);
    setQuery("");
    setRegimeFilter("all");
    setRiskFilter("all");
    const init = {} as Record<NumericKey, [number, number]>;
    for (const c of criteria) init[c.key] = [c.min, c.max];
    setRanges(init);
  };

  const filtered = useMemo(() => {
    return rows.filter((r) => r.name.toLowerCase().includes(query.toLowerCase()))
      .filter((r) => (regimeFilter === "all" ? true : r.regime === regimeFilter))
      .filter((r) => (riskFilter === "all" ? true : r.risk === riskFilter))
      .filter((r) =>
        criteria.every((c) => {
          const v = r[c.key] as number;
          const [lo, hi] = ranges[c.key];
          return v >= lo && v <= hi;
        })
      )
      .sort((a, b) => {
        const d = (a[sortKey] as number) - (b[sortKey] as number);
        return sortDesc ? -d : d;
      });
  }, [rows, query, regimeFilter, riskFilter, ranges, sortKey, sortDesc]);

  const handleExport = () => {
    exportCsv(
      filtered.map(({ spark, ...row }) => row),
      `sig-screener-${new Date().toISOString().slice(0, 10)}`
    );
  };

  const plagesActives = criteria.filter(
    (c) => ranges[c.key][0] !== c.min || ranges[c.key][1] !== c.max
  );
  const activeFilters =
    (query ? 1 : 0) +
    (regimeFilter !== "all" ? 1 : 0) +
    (riskFilter !== "all" ? 1 : 0) +
    plagesActives.length;

  const toggleSort = (key: NumericKey) => {
    if (sortKey === key) setSortDesc((d) => !d);
    else {
      setSortKey(key);
      setSortDesc(true);
    }
  };

  // « Score SIG » -> « score SIG » : seule l'initiale passe en minuscule.
  const labelTri = CRITERIA_LABELS.find((c) => c.key === sortKey)?.label ?? "";
  const libelleTri = labelTri.charAt(0).toLowerCase() + labelTri.slice(1);

  /* Régime et risque : dans la barre sur grand écran, dans le panneau
     dépliable sur téléphone. Un seul rendu, placé deux fois. */
  const filtresRegimeRisque = (
    <>
      <label className="sr-only" htmlFor="screener-regime">Régime</label>
      <select
        id="screener-regime"
        value={regimeFilter}
        onChange={(e) => setRegimeFilter(e.target.value)}
        className={cn(
          "h-8 rounded-md border bg-card px-2.5 text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          regimeFilter === "all" ? "border-border text-foreground" : "border-primary text-primary"
        )}
      >
        <option value="all">Tous les régimes</option>
        {regimes.map((r) => (
          <option key={r} value={r}>{REGIME_META[r]?.label ?? r}</option>
        ))}
      </select>
      <div role="radiogroup" aria-label="Niveau de risque" className="flex items-center rounded-md bg-muted p-0.5">
        {(["all", "low", "medium", "high"] as const).map((r) => (
          <button
            key={r}
            role="radio"
            aria-checked={riskFilter === r}
            onClick={() => setRiskFilter(r)}
            className={cn(
              "rounded-sm px-2.5 py-1 text-xs font-medium transition-colors",
              riskFilter === r ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            {r === "all" ? "Tous risques" : RISK_META[r].label}
          </button>
        ))}
      </div>
    </>
  );

  return (
    <div className={cn("space-y-4", selected.length > 0 && "pb-20")} {...sourceAttr(sources.fromApi)}>
      {/* ===== En-tête ===== */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
            <SlidersHorizontal className="h-6 w-6 text-primary" /> {t("page.screener.title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("page.screener.subtitle")}</p>
        </div>
        <button
          onClick={handleExport}
          disabled={!filtered.length}
          className="flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" /> Exporter
        </button>
      </div>

      {/* ===== Barre de filtres ===== */}
      <div className="card-surface p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:max-w-[14rem]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nom du pays"
              aria-label="Rechercher un pays"
              className="h-8 w-full rounded-md border border-border bg-card pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <div className="hidden items-center gap-2 md:flex">{filtresRegimeRisque}</div>
          <button
            onClick={() => setCriteresOuverts((v) => !v)}
            aria-expanded={criteresOuverts}
            aria-controls="screener-criteres"
            className={cn(
              "flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
              criteresOuverts || plagesActives.length
                ? "border-primary bg-primary/10 text-primary"
                : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Critères chiffrés</span>
            <span className="md:hidden">Filtres</span>
            {/* Sur téléphone le bouton porte tous les filtres, sur grand
                écran seulement les plages. */}
            <span className="md:hidden">{activeFilters - (query ? 1 : 0) > 0 && ` · ${activeFilters - (query ? 1 : 0)}`}</span>
            <span className="hidden md:inline">{plagesActives.length > 0 && ` · ${plagesActives.length}`}</span>
          </button>
          {activeFilters > 0 && (
            <button
              onClick={reset}
              className="ml-auto flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <RotateCcw className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Réinitialiser</span>
            </button>
          )}
        </div>

        {criteresOuverts && (
          <div id="screener-criteres" className="mt-2.5 border-t border-border px-1.5 pt-3">
            <div className="mb-4 flex flex-wrap items-center gap-2 md:hidden">{filtresRegimeRisque}</div>
            <div className="grid grid-cols-1 gap-x-6 gap-y-4 pb-1 sm:grid-cols-2 lg:grid-cols-5">
              {criteria.map((c) => {
                const [lo, hi] = ranges[c.key];
                return (
                  <div key={c.key}>
                    <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-muted-foreground" title={c.label}>{c.label}</span>
                      <span className="whitespace-nowrap font-mono tabular-nums text-foreground">
                        {borne(lo)} – {borne(hi)}{c.unit && ` ${c.unit}`}
                      </span>
                    </div>
                    <CurseurPlage
                      min={c.min}
                      max={c.max}
                      valeur={[lo, hi]}
                      onChange={(v) => setRanges((p) => ({ ...p, [c.key]: v }))}
                      label={c.label}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ===== Résultat et filtres actifs ===== */}
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span>
          <span className="font-semibold text-foreground">{filtered.length} pays</span> sur {rows.length} · tri par {libelleTri}
        </span>
        {regimeFilter !== "all" && (
          <PastilleActive onRetirer={() => setRegimeFilter("all")}>
            {REGIME_META[regimeFilter]?.label ?? regimeFilter}
          </PastilleActive>
        )}
        {riskFilter !== "all" && (
          <PastilleActive onRetirer={() => setRiskFilter("all")}>
            Risque {RISK_META[riskFilter as ScreenRow["risk"]].label.toLowerCase()}
          </PastilleActive>
        )}
        {plagesActives.map((c) => (
          <PastilleActive key={c.key} onRetirer={() => resetPlage(c.key)}>
            {c.label} {borne(ranges[c.key][0])} – {borne(ranges[c.key][1])}{c.unit && ` ${c.unit}`}
          </PastilleActive>
        ))}
      </div>

      {/* ===== Tableau (grand écran) ===== */}
      <section className="card-surface hidden overflow-hidden lg:block">
        <div className="tableau-long">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="th-collant w-10 px-3 py-2.5" aria-label="Sélection" />
                <th className="th-collant px-3 py-2.5 font-medium">Pays</th>
                <th className="th-collant px-3 py-2.5 font-medium">Régime</th>
                <th className="th-collant px-3 py-2.5 font-medium">Risque</th>
                {ORDRE_COLONNES.map((key) => {
                  const c = CRITERIA_LABELS.find((x) => x.key === key)!;
                  const actif = sortKey === key;
                  const Icone = actif ? (sortDesc ? ArrowDown : ArrowUp) : ArrowUpDown;
                  return (
                    <th
                      key={key}
                      className="th-collant px-3 py-2.5 text-right font-medium"
                      aria-sort={actif ? (sortDesc ? "descending" : "ascending") : "none"}
                    >
                      <button
                        onClick={() => toggleSort(key)}
                        title={c.label}
                        className={cn("inline-flex items-center gap-1 whitespace-nowrap hover:text-foreground", actif && "text-foreground")}
                      >
                        {c.court}
                        <Icone className={cn("h-3 w-3", actif ? "text-primary" : "opacity-50")} />
                      </button>
                    </th>
                  );
                })}
                <th className="th-collant px-3 py-2.5 font-medium">Tendance</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const coche = selected.includes(r.code);
                return (
                  <tr
                    key={r.code}
                    className={cn("border-b border-border/60 last:border-0", coche ? "bg-primary/5" : "hover:bg-accent/30")}
                  >
                    <td className="px-3 py-2.5">
                      <CaseComparer code={r.code} nom={r.name} coche={coche} plein={selected.length >= MAX_COMPARE} basculer={toggleSelected} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <Link href={`/countries/${r.code}`} className="group flex items-center gap-2.5">
                        <Flag code={r.code} size={18} />
                        <span className="font-medium text-foreground group-hover:underline">{r.name}</span>
                        <span className="hidden shrink-0 text-xs text-muted-foreground xl:inline">{r.region}</span>
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5"><Point dot={REGIME_META[r.regime]?.dot} label={REGIME_META[r.regime]?.label ?? r.regime} /></td>
                    <td className="whitespace-nowrap px-3 py-2.5"><Point dot={RISK_META[r.risk].dot} label={RISK_META[r.risk].label} /></td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-foreground">{r.score}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-xs tabular-nums text-foreground">{pct(r.growth)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-xs tabular-nums text-foreground">{pct(r.inflation)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-xs tabular-nums text-muted-foreground">{pct(r.fiscal)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-xs tabular-nums text-muted-foreground">{pct(r.external)}</td>
                    <td className="px-3 py-2.5">
                      <Sparkline data={r.spark} color={TREND_COLOR[r.trend]} width={64} height={22} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && <AucunResultat onReset={reset} />}
      </section>

      {/* ===== Liste (téléphone et tablette) ===== */}
      <section className="card-surface overflow-hidden lg:hidden">
        <ul className="divide-y divide-border">
          {filtered.map((r) => {
            const coche = selected.includes(r.code);
            return (
              <li key={r.code} className={cn("flex items-center gap-3 px-3 py-3", coche && "bg-primary/5")}>
                <CaseComparer code={r.code} nom={r.name} coche={coche} plein={selected.length >= MAX_COMPARE} basculer={toggleSelected} />
                <Link href={`/countries/${r.code}`} className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2">
                      <Flag code={r.code} size={16} />
                      <span className="truncate text-sm font-semibold text-foreground">{r.name}</span>
                    </span>
                    <span className="font-mono text-sm font-semibold tabular-nums text-foreground">{r.score}</span>
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                    <span className={cn("h-1.5 w-1.5 rounded-full", REGIME_META[r.regime]?.dot)} />
                    {REGIME_META[r.regime]?.label ?? r.regime}
                    <span aria-hidden="true">·</span>
                    risque {RISK_META[r.risk].label.toLowerCase()}
                    <span aria-hidden="true">·</span>
                    PIB {pct(r.growth)}
                    <span aria-hidden="true">·</span>
                    infl. {pct(r.inflation)}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
        {filtered.length === 0 && <AucunResultat onReset={reset} />}
      </section>

      <BandeauMaquette />

      {/* ===== Barre de comparaison flottante =====
           Elle apparaît dès le premier pays coché ; le bouton ne s'active
           qu'à partir de deux, la comparaison n'ayant pas de sens à un. */}
      {selected.length > 0 && (
        <div className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4" role="region" aria-label="Comparaison">
          <div className="flex items-center gap-3 rounded-full border border-border bg-popover py-1.5 pl-4 pr-1.5 text-sm text-foreground shadow-lg">
            <span className="whitespace-nowrap">
              {selected.length} pays sélectionné{selected.length > 1 ? "s" : ""}
              {selected.length >= MAX_COMPARE && <span className="text-muted-foreground"> · maximum</span>}
            </span>
            <button onClick={() => setSelected([])} className="text-xs text-muted-foreground hover:text-foreground">
              Effacer
            </button>
            {selected.length >= 2 ? (
              <Link
                href={`/compare?codes=${selected.join(",")}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
              >
                <GitCompare className="h-3.5 w-3.5" /> Comparer
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3.5 py-1.5 text-xs font-medium text-muted-foreground">
                Encore 1 pays
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Helpers ---------- */

function CaseComparer({
  code, nom, coche, plein, basculer,
}: { code: string; nom: string; coche: boolean; plein: boolean; basculer: (code: string) => void }) {
  return (
    <input
      type="checkbox"
      checked={coche}
      onChange={() => basculer(code)}
      disabled={!coche && plein}
      className="h-4 w-4 shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-30"
      aria-label={`Comparer ${nom}`}
    />
  );
}

function Point({ dot, label }: { dot?: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5 text-sm text-foreground">
      <span className={cn("h-2 w-2 shrink-0 rounded-full", dot ?? "bg-muted-foreground")} />
      {label}
    </span>
  );
}

function PastilleActive({ children, onRetirer }: { children: React.ReactNode; onRetirer: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-card py-0.5 pl-2.5 pr-1 text-xs text-foreground">
      {children}
      <button
        onClick={onRetirer}
        aria-label={`Retirer le filtre ${typeof children === "string" ? children : ""}`.trim()}
        className="rounded-full p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

function AucunResultat({ onReset }: { onReset: () => void }) {
  return (
    <div className="px-4 py-12 text-center text-sm text-muted-foreground">
      <SearchX className="mx-auto mb-2 h-6 w-6 opacity-50" />
      Aucun pays ne correspond aux critères sélectionnés.
      <button onClick={onReset} className="mt-2 block w-full text-xs font-medium text-primary hover:underline">
        Réinitialiser les filtres
      </button>
    </div>
  );
}
