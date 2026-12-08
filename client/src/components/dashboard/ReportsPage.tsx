import { useMemo, useState } from "react";
import { Search, Download, ChevronRight, Bookmark } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useToast } from "@/hooks/use-toast";
import { type ReportType } from "@/data/reports";
import { useReports } from "@/api/reports";
import { sourceAttr } from "@/api/useApiData";
import { BandeauMaquette } from "@/components/common/BandeauMaquette";
import { cn } from "@/lib/utils";

/* =========================================================================
 * Reports — Bibliothèque de recherche & publications SIG.
 *
 * Les fixtures vivent dans `@/data/reports` : l'injecteur les ecrit en base et
 * la page les sert en repli. Ne pas les recopier ici.
 *
 * Mise en page (2026-12-08) : les rapports à la une perdent leur fond teinté,
 * leur bandeau d'angle et leur carré d'icône ; les cinq couleurs de catégorie
 * disparaissent, la catégorie s'écrit en toutes lettres. La grille de cartes
 * devient une liste, une ligne par rapport, avec filtres et recherche en tête.
 * ========================================================================= */

const TYPES: ReportType[] = ["House View", "Macro", "Markets", "Policy", "Sector"];

/* Colonnes (écran large) : date, rapport, catégorie, lecture, actions. */
const COLONNES =
  "lg:grid lg:grid-cols-[6rem_minmax(0,1fr)_10rem_7rem_3.5rem] lg:items-center lg:gap-4";

export function ReportsPage() {
  const { t } = useI18n();
  // La route de liste repond 400 en toutes circonstances (voir `api/reports`) :
  // la page sert donc son repli aujourd'hui, et s'allumera seule au correctif.
  const rapports = useReports();
  const REPORTS = rapports.data;
  const { toast } = useToast();
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<ReportType | "all">("all");
  const [saved, setSaved] = useState<string[]>([]);
  const [savedOnly, setSavedOnly] = useState(false);

  /** Il n'y a pas encore de service documentaire : autant le dire. */
  const notifyNoReader = (title: string) =>
    toast({
      title: "Document non disponible",
      description: `« ${title} » sera servi par le module documentaire, pas encore connecté.`,
    });

  const toggleSaved = (id: string) =>
    setSaved((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const filtered = useMemo(
    () =>
      REPORTS.filter((r) => (savedOnly ? saved.includes(r.id) : true))
        .filter((r) => (typeFilter === "all" ? true : r.type === typeFilter))
        .filter(
        (r) =>
          r.title.toLowerCase().includes(query.toLowerCase()) ||
          r.summary.toLowerCase().includes(query.toLowerCase())
      ),
    // `REPORTS` vient desormais d'un hook : sans lui dans les dependances, la
    // liste resterait figee sur le repli apres l'arrivee de la reponse.
    [REPORTS, query, typeFilter, savedOnly, saved]
  );

  const featured = REPORTS.filter((r) => r.featured);

  return (
    <div className="space-y-5" {...sourceAttr(rapports.fromApi)}>
      {/* ===== En-tête ===== */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t("page.reports.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("page.reports.subtitle")}</p>
      </div>

      {/* ===== À la une ===== */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {featured.map((r) => (
          <article key={r.id} className="card-surface flex flex-col p-5">
            <p className="text-xs text-muted-foreground">
              <span className="font-medium text-foreground">À la une</span> · {r.type} · {r.frequency}
            </p>
            <h2 className="mt-2 text-lg font-semibold text-foreground">{r.title}</h2>
            <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted-foreground">{r.summary}</p>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                {r.date} · {r.readTime} · {r.pages} pages
              </p>
              <button
                onClick={() => notifyNoReader(r.title)}
                className="flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
              >
                <Download className="h-3.5 w-3.5" /> PDF
              </button>
            </div>
          </article>
        ))}
      </div>

      {/* ===== Bibliothèque ===== */}
      <section className="card-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer par catégorie">
            <Pastille active={typeFilter === "all"} onClick={() => setTypeFilter("all")}>Tous</Pastille>
            {TYPES.map((ty) => (
              <Pastille key={ty} active={typeFilter === ty} onClick={() => setTypeFilter(ty)}>
                {ty}
              </Pastille>
            ))}
            <Pastille active={savedOnly} onClick={() => setSavedOnly((v) => !v)}>
              <Bookmark className="h-3 w-3" />
              Enregistrés{saved.length > 0 ? ` (${saved.length})` : ""}
            </Pastille>
          </div>
          <div className="relative w-full sm:w-auto">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un rapport"
              aria-label="Rechercher un rapport"
              className="h-8 w-full rounded-md border border-border bg-background pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring sm:w-56"
            />
          </div>
        </div>

        <div className={cn("hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground", COLONNES)}>
          <span>Date</span>
          <span>Rapport</span>
          <span>Catégorie</span>
          <span>Lecture</span>
          <span />
        </div>

        {filtered.length === 0 ? (
          <p className="border-t border-border px-4 py-10 text-center text-sm text-muted-foreground">
            Aucun rapport ne correspond à la recherche.
          </p>
        ) : (
          <ul className="divide-y divide-border border-t border-border lg:border-t-0">
            {filtered.map((r) => {
              const estEnregistre = saved.includes(r.id);
              const actions = (
                <span className="flex shrink-0 items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => toggleSaved(r.id)}
                    aria-pressed={estEnregistre}
                    aria-label={estEnregistre ? `Retirer ${r.title}` : `Enregistrer ${r.title}`}
                    className="rounded-sm p-1 transition-colors hover:bg-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Bookmark
                      className={cn(
                        "h-4 w-4",
                        estEnregistre ? "fill-primary text-primary" : "text-muted-foreground/60 hover:text-foreground"
                      )}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => notifyNoReader(r.title)}
                    aria-label={`Lire ${r.title}`}
                    className="rounded-sm p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </span>
              );
              return (
                <li key={r.id} className={cn("px-4 py-3 transition-colors hover:bg-accent/30", COLONNES)}>
                  {/* Écran large : date en première colonne */}
                  <span className="hidden whitespace-nowrap text-xs tabular-nums text-muted-foreground lg:block">{r.date}</span>
                  <div className="flex min-w-0 items-start gap-3 lg:block">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-medium text-foreground">{r.title}</h3>
                      <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground lg:line-clamp-1">{r.summary}</p>
                      {/* Téléphone et tablette : les infos sur une ligne */}
                      <p className="mt-1.5 text-xs text-muted-foreground lg:hidden">
                        {r.date} · {r.type} · {r.readTime} · {r.pages} p.
                      </p>
                    </div>
                    <span className="lg:hidden">{actions}</span>
                  </div>
                  <span className="hidden text-xs text-muted-foreground lg:block">
                    {r.type} · {r.frequency}
                  </span>
                  <span className="hidden whitespace-nowrap text-xs tabular-nums text-muted-foreground lg:block">
                    {r.readTime} · {r.pages} p.
                  </span>
                  <span className="hidden lg:block">{actions}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <BandeauMaquette />
    </div>
  );
}

function Pastille({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        active
          ? "border-primary bg-primary/10 text-primary"
          : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}
