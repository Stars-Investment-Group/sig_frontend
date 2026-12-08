import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { Search, Star, ArrowUpRight, ArrowDownRight, ChevronRight } from "lucide-react";
import { Flag } from "@/components/Flag";
import { Sparkline } from "@/components/dashboard/Sparkline";
import { useI18n } from "@/lib/i18n";
import { getCountryProfile, STATIC_SOURCES } from "@/data/countryProfile";
import { useUniverseSources } from "@/api/universeSources";
import { sourceAttr } from "@/api/useApiData";
import type { ProfileSources } from "@/data/countryProfile";
import { getStaticHistory, getRating } from "@/data/mockData";
import { WATCHED_COUNTRIES } from "@/data/watchlist";
import { BandeauMaquette } from "@/components/common/BandeauMaquette";
import { cn } from "@/lib/utils";

/* =========================================================================
 * Watchlist — Pays & indicateurs placés sous surveillance.
 * Données statiques illustratives (frontend), en attente du backend gouverné.
 *
 * Mise en page (2026-12-08) : les quatre cartes à carré d'icône deviennent
 * un bandeau de chiffres ; recherche et tri passent dans l'en-tête du
 * tableau (le tri devient un sélecteur segmenté) ; régime et risque sont des
 * points suivis du mot au lieu de badges ; la poignée de glisser-déposer,
 * qui ne faisait rien, disparaît. Les forces et freins des pays épinglés
 * forment une seule liste au lieu de cartes séparées.
 * ========================================================================= */

interface WatchItem {
  code: string;
  name: string;
  region: string;
  score: number;
  delta: number;
  status: "Improving" | "Deteriorating" | "Stable";
  regime: string;
  risk: "low" | "medium" | "high";
  growth: number;
  inflation: number;
  spark: number[];
  pinned: boolean;
}

/** Trois paliers de risque, comme le screener. */
function riskBand(score: number): WatchItem["risk"] {
  if (score < 35) return "low";
  if (score < 60) return "medium";
  return "high";
}

function buildWatchlist(src: ProfileSources): WatchItem[] {
  return WATCHED_COUNTRIES.map(({ code, pinned }) => {
    const profile = getCountryProfile(code, src);
    const history = getStaticHistory(code, "real_gdp_growth").slice(-7);
    // La variation hebdomadaire affichee est celle de la notation, en points
    // de score : `changeSincePrior` est en /10, la colonne en /100.
    const delta = Math.round(profile.rating.changeSincePrior * 10);
    return {
      code,
      name: profile.country.name,
      region: profile.country.region,
      score: Math.round(profile.rating.compositeScore * 10),
      delta,
      status:
        profile.regime.momentum === "Improving"
          ? "Improving"
          : profile.regime.momentum === "Deteriorating"
            ? "Deteriorating"
            : "Stable",
      regime: profile.regime.regime,
      risk: riskBand(profile.metrics.riskScore),
      growth: profile.metrics.growth,
      inflation: profile.metrics.inflation,
      spark: history.map((o) => o.value),
      pinned,
    };
  });
}

/** Couleur du point : vert = favorable, ambre = à surveiller, rouge = défavorable. */
const POINT = { vert: "bg-green-500", ambre: "bg-amber-500", rouge: "bg-red-500", neutre: "bg-muted-foreground" } as const;

const REGIME_META: Record<string, { label: string; point: string }> = {
  Expansion: { label: "Expansion", point: POINT.vert },
  Recovery: { label: "Récupération", point: POINT.vert },
  Transition: { label: "Transition", point: POINT.ambre },
  Recession: { label: "Récession", point: POINT.rouge },
};

const RISK_META: Record<WatchItem["risk"], { label: string; point: string }> = {
  low: { label: "Faible", point: POINT.vert },
  medium: { label: "Moyen", point: POINT.ambre },
  high: { label: "Élevé", point: POINT.rouge },
};

const STATUS_LABEL: Record<WatchItem["status"], string> = {
  Improving: "en amélioration",
  Deteriorating: "en détérioration",
  Stable: "stable",
};

const TRIS = [
  { value: "score", label: "Score" },
  { value: "delta", label: "Variation" },
  { value: "name", label: "Nom" },
] as const;
type Tri = (typeof TRIS)[number]["value"];

/* Colonnes (écran large) : étoile, pays, régime, risque, score, variation,
   PIB, inflation, tendance. En dessous, chaque pays tient sur deux lignes. */
const COLONNES =
  "lg:grid lg:grid-cols-[1.25rem_minmax(0,1.6fr)_7.5rem_5.5rem_4.5rem_4rem_4.5rem_4.5rem_5rem] lg:items-center lg:gap-4";

/** 6.4 -> « 6,4 % » (espace insécable avant le signe). */
function pourcent(n: number) {
  return `${n.toFixed(1).replace(".", ",")} %`;
}

/** Signe typographique : vrai signe moins, et « + » devant une hausse. */
function signe(n: number, decimales = 0) {
  const txt = Math.abs(n).toFixed(decimales).replace(".", ",");
  return n > 0 ? `+${txt}` : n < 0 ? `−${txt}` : txt;
}

const regimeOf = (regime: string) => REGIME_META[regime] ?? { label: regime, point: POINT.neutre };

export function WatchlistPage() {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<Tri>("score");
  const sources = useUniverseSources();
  const [items, setItems] = useState(() => buildWatchlist(STATIC_SOURCES));

  // L'etat sert a l'epinglage ; il faut donc le reconstruire quand les
  // sources arrivent, en conservant ce que l'utilisateur a epingle. Sans
  // cela la table resterait sur le repli du premier rendu.
  useEffect(() => {
    setItems((prev) => {
      const epingles = new Map(prev.map((w) => [w.code, w.pinned]));
      return buildWatchlist(sources.data).map((w) => ({
        ...w,
        pinned: epingles.get(w.code) ?? w.pinned,
      }));
    });
  }, [sources.data]);

  const filtered = useMemo(() => {
    return items
      .filter((w) => w.name.toLowerCase().includes(query.toLowerCase()))
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        if (sortBy === "score") return b.score - a.score;
        if (sortBy === "delta") return b.delta - a.delta;
        return a.name.localeCompare(b.name);
      });
  }, [items, query, sortBy]);

  const pinnedCount = items.filter((w) => w.pinned).length;
  const avgScore = Math.round(items.reduce((s, w) => s + w.score, 0) / items.length);
  const improving = items.filter((w) => w.status === "Improving").length;
  const epingles = filtered.filter((w) => w.pinned);

  const togglePin = (code: string) =>
    setItems((prev) => prev.map((w) => (w.code === code ? { ...w, pinned: !w.pinned } : w)));

  return (
    <div className="space-y-5" {...sourceAttr(sources.fromApi)}>
      {/* ===== En-tête ===== */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t("page.watchlist.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("page.watchlist.subtitle")}</p>
      </div>

      {/* ===== Bandeau de chiffres ===== */}
      <div className="card-surface grid grid-cols-2 gap-px overflow-hidden bg-border lg:grid-cols-4 [&>*]:bg-card">
        <Chiffre label="Pays suivis" valeur={String(items.length)} />
        <Chiffre label="Épinglés" valeur={String(pinnedCount)} />
        <Chiffre label="Score moyen" valeur={String(avgScore)} suffixe="/100" />
        <Chiffre label="En amélioration" valeur={String(improving)} />
      </div>

      {/* ===== Pays surveillés ===== */}
      <section className="card-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-baseline gap-2">
            <h2 className="text-base font-semibold text-foreground">Pays surveillés</h2>
            <span className="text-xs text-muted-foreground">
              {filtered.length} pays · épinglés en tête
            </span>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full sm:w-auto">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher un pays"
                aria-label="Rechercher un pays"
                className="h-8 w-full rounded-md border border-border bg-background pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring sm:w-48"
              />
            </div>
            <div role="radiogroup" aria-label="Trier par" className="flex items-center rounded-md bg-muted p-0.5">
              {TRIS.map((o) => (
                <button
                  key={o.value}
                  role="radio"
                  aria-checked={sortBy === o.value}
                  onClick={() => setSortBy(o.value)}
                  className={cn(
                    "whitespace-nowrap rounded-sm px-2.5 py-1 text-xs font-medium transition-colors",
                    sortBy === o.value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className={cn("hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground", COLONNES)}>
          <span />
          <span>Pays</span>
          <span>Régime</span>
          <span>Risque</span>
          <span className="text-right">Score SIG</span>
          <span className="text-right">Semaine</span>
          <span className="text-right">PIB</span>
          <span className="text-right">Inflation</span>
          <span className="text-center">Tendance</span>
        </div>

        {filtered.length === 0 ? (
          <p className="border-t border-border px-4 py-8 text-center text-sm text-muted-foreground">
            Aucun pays ne correspond à « {query} ».
          </p>
        ) : (
          <ul className="divide-y divide-border border-t border-border lg:border-t-0">
            {filtered.map((w) => {
              const regime = regimeOf(w.regime);
              const risque = RISK_META[w.risk];
              const etoile = (
                <BoutonEpingle pinned={w.pinned} name={w.name} onClick={() => togglePin(w.code)} />
              );
              return (
                <li key={w.code} className="px-4 py-2.5 transition-colors hover:bg-accent/30">
                  {/* Écran large : une ligne de tableau */}
                  <div className={cn("hidden", COLONNES)}>
                    {etoile}
                    <NomPays w={w} />
                    <Point point={regime.point} label={regime.label} />
                    <Point point={risque.point} label={risque.label} />
                    <Score value={w.score} className="justify-end" />
                    <span className="flex justify-end"><Variation w={w} /></span>
                    <span className="text-right text-sm tabular-nums text-foreground">{pourcent(w.growth)}</span>
                    <span className="text-right text-sm tabular-nums text-foreground">{pourcent(w.inflation)}</span>
                    <span className="flex justify-center">
                      <Sparkline data={w.spark} color={w.delta >= 0 ? "#22C55E" : "#EF4444"} width={72} height={24} />
                    </span>
                  </div>

                  {/* Téléphone et tablette : deux lignes */}
                  <div className="lg:hidden">
                    <div className="flex items-center gap-3">
                      {etoile}
                      <NomPays w={w} />
                      <span className="ml-auto flex shrink-0 items-center gap-2">
                        <Score value={w.score} />
                        <Variation w={w} />
                      </span>
                    </div>
                    <div className="mt-1 space-y-0.5 pl-8 text-xs text-muted-foreground">
                      <p className="flex flex-wrap items-center gap-x-3">
                        <span className="flex items-center gap-1.5">
                          <span className={cn("h-2 w-2 rounded-full", regime.point)} />
                          {regime.label}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className={cn("h-2 w-2 rounded-full", risque.point)} />
                          Risque {risque.label.toLowerCase()}
                        </span>
                      </p>
                      <p className="tabular-nums">
                        PIB {pourcent(w.growth)} · Inflation {pourcent(w.inflation)}
                      </p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* ===== Ce qui porte et ce qui freine chaque pays epingle ===== */}
      {epingles.length > 0 && (
        <section className="card-surface overflow-hidden">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
            <h2 className="text-base font-semibold text-foreground">Ce qui porte, ce qui freine</h2>
            <p className="text-xs text-muted-foreground">Écart au pilier moyen du pays, en points sur 10</p>
          </div>
          <ul className="divide-y divide-border border-t border-border">
            {epingles.map((w) => {
              const rating = getRating(w.code);
              const driver = rating.positiveDrivers[0];
              const drag = rating.negativeDrivers[0];
              return (
                <li
                  key={w.code}
                  className="space-y-1.5 px-4 py-3 md:grid md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_minmax(0,1fr)] md:items-center md:gap-4 md:space-y-0"
                >
                  <Link
                    href={`/countries/${w.code}`}
                    className="group flex min-w-0 items-center gap-2"
                  >
                    <Flag code={w.code} size={18} />
                    <span className="truncate text-sm font-medium text-foreground group-hover:underline">{w.name}</span>
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </Link>
                  <Facteur sens="porte" label={driver.label} impact={driver.impact} />
                  <Facteur sens="freine" label={drag.label} impact={drag.impact} />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <BandeauMaquette />
    </div>
  );
}

function Chiffre({ label, valeur, suffixe }: { label: string; valeur: string; suffixe?: string }) {
  return (
    <div className="px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-xl font-semibold tabular-nums text-foreground">
        {valeur}
        {suffixe && <span className="ml-0.5 text-xs font-normal text-muted-foreground">{suffixe}</span>}
      </p>
    </div>
  );
}

function BoutonEpingle({ pinned, name, onClick }: { pinned: boolean; name: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={pinned}
      aria-label={pinned ? `Désépingler ${name}` : `Épingler ${name}`}
      title={pinned ? "Désépingler" : "Épingler"}
      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Star
        className={cn(
          "h-4 w-4 transition-colors",
          pinned ? "fill-amber-400 text-amber-400" : "text-muted-foreground/60 hover:text-foreground"
        )}
      />
    </button>
  );
}

function NomPays({ w }: { w: WatchItem }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Flag code={w.code} size={18} />
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium text-foreground">{w.name}</span>
        <span className="block truncate text-xs text-muted-foreground">{w.region}</span>
      </span>
    </span>
  );
}

function Point({ point, label }: { point: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap text-sm text-foreground">
      <span className={cn("h-2 w-2 shrink-0 rounded-full", point)} />
      {label}
    </span>
  );
}

function Score({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("flex items-baseline", className)}>
      <span className="text-sm font-semibold tabular-nums text-foreground">{value}</span>
      <span className="text-[11px] text-muted-foreground">/100</span>
    </span>
  );
}

/** Variation de la semaine en points de score : pastille verte, rouge ou neutre. */
function Variation({ w }: { w: WatchItem }) {
  const ton =
    w.delta > 0
      ? "bg-green-500/10 text-green-700 dark:text-green-400"
      : w.delta < 0
        ? "bg-red-500/10 text-red-700 dark:text-red-400"
        : "bg-muted text-muted-foreground";
  return (
    <span
      className={cn("inline-flex min-w-[2.25rem] justify-center rounded-full px-2 py-0.5 text-xs font-medium tabular-nums", ton)}
      title={`Variation de la semaine : ${signe(w.delta)} points · ${STATUS_LABEL[w.status]}`}
    >
      {signe(w.delta)}
    </span>
  );
}

function Facteur({ sens, label, impact }: { sens: "porte" | "freine"; label: string; impact: number }) {
  const Icone = sens === "porte" ? ArrowUpRight : ArrowDownRight;
  return (
    <p className="flex min-w-0 items-center gap-1.5 text-sm text-foreground">
      <Icone
        className={cn(
          "h-3.5 w-3.5 shrink-0",
          sens === "porte" ? "text-green-600 dark:text-green-500" : "text-red-600 dark:text-red-400"
        )}
        aria-hidden
      />
      <span className="sr-only">{sens === "porte" ? "Ce qui porte :" : "Ce qui freine :"}</span>
      <span className="truncate">{label}</span>
      <span className="shrink-0 tabular-nums text-muted-foreground">{signe(impact, 2)}</span>
    </p>
  );
}
