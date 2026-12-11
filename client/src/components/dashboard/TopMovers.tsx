import { Link } from "wouter";
import { Sparkline } from "@/components/dashboard/Sparkline";
import { Flag } from "@/components/Flag";
import { useI18n } from "@/lib/i18n";
import { DYNAMIQUE, nomPays, nomRegion } from "@/lib/libelles";
import { type CountryMover } from "@/data/mockDashboard";
import { useTopMovers } from "@/api/overview";
import { sourceAttr } from "@/api/useApiData";
import { cn } from "@/lib/utils";

/**
 * Top Movers / Watchlist — planche P1.
 *
 * La maquette en faisait un carrousel horizontal a fleches. Refonte du
 * 2026-12-11 : une grille de lignes (une colonne au telephone, trois sur
 * grand ecran). Le carrousel cachait cinq pays sur six au telephone et
 * obligeait a faire defiler de cote ; la grille montre tout, et reste basse
 * puisque `/global-kpi/movers` plafonne a dix pays.
 */

const SPARK: Record<CountryMover["status"], string> = {
  Improving: "#22C55E",
  Deteriorating: "#EF4444",
  Stable: "#3B82F6",
};

export function TopMovers() {
  const { t } = useI18n();
  const movers = useTopMovers();

  return (
    <section className="card-surface overflow-hidden" {...sourceAttr(movers.fromApi)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-4 py-3">
        <h2 className="text-base font-semibold text-foreground">{t("topMovers.title")}</h2>
        <Link href="/watchlist" className="text-xs font-medium text-primary hover:underline">
          {t("topMovers.manage")}
        </Link>
      </div>

      <ul className="grid gap-px border-t border-border bg-border sm:grid-cols-2 lg:grid-cols-3 [&>*]:bg-card">
        {movers.data.map((country) => (
          <li key={country.code}>
            <MoverRow country={country} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function MoverRow({ country: c }: { country: CountryMover }) {
  const dynamique = DYNAMIQUE[c.status] ?? { mot: c.status, point: "bg-muted-foreground" };
  const nul = c.delta === 0;

  return (
    <Link
      href={`/countries/${c.code}/summary`}
      className="flex h-full items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/40"
    >
      <Flag code={c.code} size={20} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-foreground">{nomPays(c.code, c.name)}</span>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", dynamique.point)} />
          <span className="truncate">
            {dynamique.mot} · {nomRegion(c.region)}
          </span>
        </span>
      </span>
      <span className="hidden sm:block">
        <Sparkline data={c.spark} color={SPARK[c.status] ?? "#64748B"} width={56} height={22} fill={false} />
      </span>
      <span className="w-16 shrink-0 text-right">
        <span
          className={cn(
            "inline-block rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums",
            nul
              ? "bg-muted text-muted-foreground"
              : c.delta > 0
                ? "bg-green-500/10 text-green-700 dark:text-green-400"
                : "bg-red-500/10 text-red-700 dark:text-red-400"
          )}
        >
          {c.delta > 0 ? "+" : c.delta < 0 ? "\u2212" : ""}
          {Math.abs(c.delta)}
        </span>
        <span className="mt-0.5 block text-[11px] tabular-nums text-muted-foreground">vers {c.score}/100</span>
      </span>
    </Link>
  );
}
