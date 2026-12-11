import { useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowRight, ChevronLeft, ChevronRight, Download, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Flag } from "@/components/Flag";
import { Sparkline } from "@/components/dashboard/Sparkline";
import { useI18n } from "@/lib/i18n";
import {
  DYNAMIQUE,
  PERSPECTIVE,
  libelleRegime,
  libelleRevenu,
  nomPays,
  nomRegion,
  pourcentFr,
} from "@/lib/libelles";
import { buildScreenerRows, type ScreenerRow } from "@/data/screener";
import { exportCsv } from "@/utils/exportCsv";
import { cn } from "@/lib/utils";

/**
 * Country Screener — planche P1.
 *
 * Filtres (region, revenu, regime, recherche), rang, region, revenu, score de
 * risque, perspective et pagination : le perimetre de la beta est de 208 pays,
 * une table sans pagination y serait inutilisable. Les lignes sont derivees
 * des profils pays, pas d'une liste ecrite a la main : le screener ne peut pas
 * contredire la fiche pays qu'il pointe.
 *
 * Refonte du 2026-12-11 :
 *  - **huit pays par page** au lieu de treize : l'accueil donne un apercu,
 *    la pagination garde les 24 accessibles, et la page Screener fait le reste ;
 *  - une liste a colonnes sur grand ecran, des blocs de trois lignes au
 *    telephone (le tableau de onze colonnes y defilait sur 767 px) ;
 *  - tout en francais, **a l'affichage** : les filtres comparent toujours les
 *    valeurs du contrat (`"Lower-Middle"`, `"Recession"`) ;
 *  - l'etoile « Suivi » est retiree. Elle ne gardait rien : un clic colorait
 *    l'etoile, la liste de suivi ne changeait pas, et tout s'effacait au
 *    rechargement. Un bouton qui semble agir sans agir est pire qu'aucun.
 */

const PAGE_SIZE = 8;

const SPARK: Record<ScreenerRow["trend"], string> = {
  Improving: "#22C55E",
  Stable: "#3B82F6",
  Deteriorating: "#EF4444",
};

const RISK_TONE = (score: number) =>
  score <= 40
    ? "bg-green-500/10 text-green-700 dark:text-green-400"
    : score <= 60
      ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
      : "bg-red-500/10 text-red-700 dark:text-red-400";

const COLONNES =
  "lg:grid lg:grid-cols-[1.5rem_minmax(0,1.5fr)_minmax(0,1fr)_5rem_4.5rem_5rem_3.5rem_6rem_3.5rem] lg:items-center lg:gap-4";

function Risque({ score }: { score: number }) {
  return (
    <span
      className={cn("inline-block rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums", RISK_TONE(score))}
      title="Score de risque sur 100 : plus bas, c'est mieux"
    >
      {score}
    </span>
  );
}

function Perspective({ outlook }: { outlook: ScreenerRow["outlook"] }) {
  const p = PERSPECTIVE[outlook] ?? { mot: outlook, point: "bg-muted-foreground" };
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", p.point)} />
      {p.mot}
    </span>
  );
}

export function CountryScreener({ activeRegion = "all" }: { activeRegion?: string }) {
  const { t } = useI18n();
  const allRows = useMemo(() => buildScreenerRows(), []);

  const [income, setIncome] = useState("all");
  const [regime, setRegime] = useState("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);

  const incomes = useMemo(
    () => Array.from(new Set(allRows.map((r) => r.income))).sort(),
    [allRows]
  );
  const regimes = useMemo(
    () => Array.from(new Set(allRows.map((r) => r.regime))).sort(),
    [allRows]
  );

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return allRows.filter(
      (r) =>
        (activeRegion === "all" || r.region === activeRegion) &&
        (income === "all" || r.income === income) &&
        (regime === "all" || r.regime === regime) &&
        (!needle || nomPays(r.code, r.country).toLowerCase().includes(needle))
    );
  }, [allRows, activeRegion, income, regime, query]);

  // Un filtre qui raccourcit la liste ne doit pas laisser une page vide affichee.
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pageCount - 1);
  const visible = rows.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE);

  const resetPage = <T,>(setter: (v: T) => void) => (value: T) => {
    setter(value);
    setPage(0);
  };

  const handleExport = () =>
    exportCsv(
      rows.map((r) => ({
        Rang: r.rank,
        Pays: nomPays(r.code, r.country),
        Code: r.code,
        Region: nomRegion(r.region),
        Revenu: libelleRevenu(r.income),
        "Croissance 2026 prév. (%)": r.growth,
        "Inflation 2026 prév. (%)": r.inflation,
        "Balance externe (% PIB)": r.external,
        "Score de risque (/100)": r.riskScore,
        Perspective: PERSPECTIVE[r.outlook]?.mot ?? r.outlook,
        Tendance: DYNAMIQUE[r.trend]?.mot ?? r.trend,
      })),
      "sig-screener"
    );

  const selectClass =
    "h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

  return (
    <section className="card-surface overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <h2 className="text-base font-semibold text-foreground">{t("screener.title")}</h2>
        <div className="flex items-center gap-3">
          <Link
            href="/screener"
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            Screener complet
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <Button variant="outline" size="sm" className="h-8 gap-1.5" onClick={handleExport}>
            <Download className="h-3.5 w-3.5" /> CSV
          </Button>
        </div>
      </div>

      {/* Filtres de la maquette. Le filtre regional vit dans l'en-tete de page. */}
      <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
        <select
          value={income}
          onChange={(e) => resetPage(setIncome)(e.target.value)}
          aria-label="Filtrer par niveau de revenu"
          className={selectClass}
        >
          <option value="all">Tous les revenus</option>
          {incomes.map((i) => (
            <option key={i} value={i}>
              Revenu {libelleRevenu(i).toLowerCase()}
            </option>
          ))}
        </select>

        <select
          value={regime}
          onChange={(e) => resetPage(setRegime)(e.target.value)}
          aria-label="Filtrer par régime"
          className={selectClass}
        >
          <option value="all">Tous les régimes</option>
          {regimes.map((r) => (
            <option key={r} value={r}>
              {libelleRegime(r)}
            </option>
          ))}
        </select>

        <div className="relative w-full sm:w-auto">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(e) => resetPage(setQuery)(e.target.value)}
            placeholder="Rechercher un pays"
            aria-label="Rechercher un pays"
            className="h-8 w-full rounded-md border border-border bg-background pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring sm:w-48"
          />
        </div>
      </div>

      <div
        className={cn(
          "hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground",
          COLONNES
        )}
      >
        <span>#</span>
        <span>Pays</span>
        <span>Revenu</span>
        <span className="text-right">Croissance</span>
        <span className="text-right">Inflation</span>
        <span className="text-right">Bal. ext.</span>
        <span className="text-right">Risque</span>
        <span>Perspective</span>
        <span>Tendance</span>
      </div>

      <ul className="divide-y divide-border border-t border-border lg:border-t-0">
        {visible.map((r) => {
          const nom = nomPays(r.code, r.country);
          return (
            <li key={r.code} className={cn("px-4 py-2.5 text-sm", COLONNES)}>
              <span className="hidden text-xs tabular-nums text-muted-foreground lg:block">{r.rank}</span>

              <span className="flex min-w-0 items-center gap-2">
                <span className="w-5 shrink-0 text-xs tabular-nums text-muted-foreground lg:hidden">{r.rank}</span>
                <Flag code={r.code} size={16} />
                <span className="min-w-0 flex-1">
                  <Link
                    href={`/countries/${r.code}/summary`}
                    className="block truncate font-medium text-foreground hover:underline"
                  >
                    {nom}
                  </Link>
                  <span className="block truncate text-xs text-muted-foreground">
                    {nomRegion(r.region)}
                    <span className="lg:hidden"> · revenu {libelleRevenu(r.income).toLowerCase()}</span>
                  </span>
                </span>
                <span className="shrink-0 lg:hidden">
                  <Risque score={r.riskScore} />
                </span>
              </span>

              {/* Telephone : les chiffres sur une ligne, sous le nom. */}
              <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-7 text-xs text-muted-foreground lg:hidden">
                <span>
                  Croissance{" "}
                  <span className="font-medium tabular-nums text-foreground">{pourcentFr(r.growth, 1, true)}</span>
                </span>
                <span>
                  Inflation <span className="font-medium tabular-nums text-foreground">{pourcentFr(r.inflation)}</span>
                </span>
                <Perspective outlook={r.outlook} />
              </span>

              <span className="hidden truncate text-xs text-muted-foreground lg:block">{libelleRevenu(r.income)}</span>
              <span className="hidden text-right font-medium tabular-nums text-foreground lg:block">
                {pourcentFr(r.growth, 1, true)}
              </span>
              <span className="hidden text-right tabular-nums text-muted-foreground lg:block">
                {pourcentFr(r.inflation)}
              </span>
              <span className="hidden text-right tabular-nums text-muted-foreground lg:block">
                {pourcentFr(r.external, 1, true)}
              </span>
              <span className="hidden text-right lg:block">
                <Risque score={r.riskScore} />
              </span>
              <span className="hidden text-xs text-foreground lg:block">
                <Perspective outlook={r.outlook} />
              </span>
              <span className="hidden lg:block" title={DYNAMIQUE[r.trend]?.mot}>
                <Sparkline data={r.spark} color={SPARK[r.trend]} width={52} height={18} fill={false} />
                <span className="sr-only">{DYNAMIQUE[r.trend]?.mot ?? r.trend}</span>
              </span>
            </li>
          );
        })}
        {visible.length === 0 && (
          <li className="px-4 py-8 text-center text-xs text-muted-foreground">
            Aucun pays ne correspond aux filtres.
          </li>
        )}
      </ul>

      {/* Pagination : indispensable des que l'univers passe a 208 pays. */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-2.5">
        <p className="text-xs text-muted-foreground">
          {rows.length === 0
            ? "Aucun pays"
            : `${current * PAGE_SIZE + 1} à ${current * PAGE_SIZE + visible.length} sur ${rows.length} pays`}
        </p>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={current === 0}
            aria-label="Page précédente"
            className="rounded-md border border-border p-1 text-muted-foreground transition-colors hover:bg-accent disabled:opacity-30"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>

          {Array.from({ length: pageCount }, (_, i) => i).map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => setPage(i)}
              aria-label={`Page ${i + 1}`}
              aria-current={i === current ? "page" : undefined}
              className={cn(
                "min-w-[26px] rounded-md border px-1.5 py-0.5 text-xs transition-colors",
                i === current
                  ? "border-primary bg-primary/10 font-medium text-primary"
                  : "border-border text-muted-foreground hover:bg-accent"
              )}
            >
              {i + 1}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
            disabled={current >= pageCount - 1}
            aria-label="Page suivante"
            className="rounded-md border border-border p-1 text-muted-foreground transition-colors hover:bg-accent disabled:opacity-30"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
}
