import { Link } from "wouter";
import { ChevronRight } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { nomRegion } from "@/lib/libelles";
import { type RegionSnapshot as Region } from "@/data/mockDashboard";
import { useRegionSnapshots } from "@/api/regions";
import { sourceAttr } from "@/api/useApiData";
import { DATA_AS_OF } from "@/data/mockData";

/**
 * Region Snapshot — planche P1.
 *
 * La maquette montre trois colonnes et aucune ligne d'en-tete : region, etat,
 * score. Surtout, elle emploie le **vocabulaire de la legende de la carte**
 * et non un second jeu de termes : deux echelles differentes pour la meme
 * notion, a deux blocs d'ecart, se contrediraient a l'oeil. Les deux sont en
 * francais depuis le 2026-12-11, avec les memes mots.
 */

/** Correspondance vers les etats de la carte des regimes. */
const STATE: Record<Region["status"], { label: string; dot: string }> = {
  Positive: { label: "Favorable", dot: "#4ADE80" },
  Stable: { label: "Neutre", dot: "#3B82F6" },
  Watch: { label: "En dégradation", dot: "#F59E0B" },
  Negative: { label: "Sous tension", dot: "#EF4444" },
};

export function RegionSnapshotTable({ activeRegion = "all" }: { activeRegion?: string }) {
  const { t } = useI18n();

  const regions = useRegionSnapshots();
  const rows =
    activeRegion === "all"
      ? regions.data
      : regions.data.filter((r) => r.region === activeRegion);

  return (
    <section className="card-surface flex flex-col overflow-hidden lg:col-span-2" {...sourceAttr(regions.fromApi)}>
      <div className="flex items-baseline justify-between gap-2 px-4 py-3">
        <h2 className="text-base font-semibold text-foreground">{t("region.title")}</h2>
        <span className="shrink-0 text-xs text-muted-foreground">
          {DATA_AS_OF.toLocaleDateString("fr-FR", { month: "short", year: "numeric" })}
        </span>
      </div>

      <ul className="divide-y divide-border border-t border-border">
        {rows.map((r) => {
          const state = STATE[r.status];
          return (
            <li key={r.region} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <span className="min-w-0 flex-1 truncate font-medium text-foreground">{nomRegion(r.region)}</span>
              <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: state.dot }} />
                {state.label}
              </span>
              <span className="w-14 shrink-0 text-right font-semibold tabular-nums text-foreground">
                {r.riskScore}
                <span className="text-xs font-normal text-muted-foreground">/100</span>
              </span>
            </li>
          );
        })}
        {rows.length === 0 && (
          <li className="px-4 py-6 text-center text-xs text-muted-foreground">
            Aucune région ne correspond au filtre.
          </li>
        )}
      </ul>

      <Link
        href="/regions"
        className="mt-auto inline-flex items-center justify-center gap-1 border-t border-border px-4 py-2.5 text-xs font-medium text-muted-foreground hover:text-primary"
      >
        Voir toutes les régions
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </section>
  );
}
