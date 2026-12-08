import { useMemo, useState } from "react";
import { Flag } from "@/components/Flag";
import {
  Bell, AlertTriangle, TrendingUp, Info, CheckCheck, BellRing, ChevronRight,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Link } from "wouter";
import {
  markAlertRead,
  markAllAlertsRead,
  useAlerts,
  type AlertCategory,
  type Severity,
} from "@/data/alerts";
import { useIsPro } from "@/auth/AuthContext";
import { PlafondPro } from "@/auth/Gate";
import { quotaOf } from "@/auth/access";
import { BandeauMaquette } from "@/components/common/BandeauMaquette";
import { cn } from "@/lib/utils";

/* =========================================================================
 * Alerts — Centre de signaux & alertes économiques.
 * Données statiques illustratives (frontend), en attente du backend gouverné.
 *
 * Mise en page « boîte de réception » (2026-12-08) : une seule carte, une
 * alerte par ligne, comme les centres de notifications des grands outils.
 * Avant, chaque alerte était une carte portant deux badges (catégorie et
 * sévérité) qui répétaient l'icône et la couleur ; les quatre grandes cartes
 * du haut servaient de filtre sans en avoir l'air. La sévérité devient des
 * onglets avec compteur, la catégorie et la sévérité une ligne discrète.
 * ========================================================================= */

/* `texte` : la couleur du libellé. Les teintes vives (vert, ambre) sont trop
   pâles pour du petit texte sur fond blanc ; on fonce en mode clair. */
const SEVERITY_META: Record<Severity, { label: string; color: string; texte: string; icon: typeof Bell }> = {
  critical: { label: "Critique", color: "#EF4444", texte: "text-red-600 dark:text-red-400", icon: AlertTriangle },
  warning: { label: "Avertissement", color: "#F59E0B", texte: "text-amber-700 dark:text-amber-400", icon: AlertTriangle },
  info: { label: "Information", color: "#3B82F6", texte: "text-blue-600 dark:text-blue-400", icon: Info },
  positive: { label: "Positif", color: "#22C55E", texte: "text-green-700 dark:text-green-400", icon: TrendingUp },
};

/* Libellés français des catégories : les pastilles affichaient les clés
   anglaises des données (« Regime », « Rating »…). */
const CATEGORY_LABEL: Record<AlertCategory, string> = {
  Regime: "Régime",
  Rating: "Notation",
  Market: "Marché",
  Policy: "Politique",
  Data: "Données",
};

const ONGLETS: (Severity | "all")[] = ["all", "critical", "warning", "info", "positive"];

export function AlertsPage() {
  const { t } = useI18n();
  const [sevFilter, setSevFilter] = useState<Severity | "all">("all");
  const [catFilter, setCatFilter] = useState<AlertCategory | "all">("all");
  const [onlyUnread, setOnlyUnread] = useState(false);
  const alerts = useAlerts();

  const filtered = useMemo(
    () =>
      alerts
        .filter((a) => (sevFilter === "all" ? true : a.severity === sevFilter))
        .filter((a) => (catFilter === "all" ? true : a.category === catFilter))
        .filter((a) => (onlyUnread ? !a.read : true)),
    [alerts, sevFilter, catFilter, onlyUnread]
  );

  /* ----------------------------------------------------------------------
   * Le plafond de l'offre gratuite : trois alertes avec un compte, toutes
   * avec l'offre Pro (decision du 2026-11-23).
   *
   * Il s'applique **apres** les filtres, pas avant : plafonner d'abord
   * donnerait trois alertes puis un filtre qui en retire, et l'ecran
   * afficherait une liste vide alors que des alertes correspondent. Ici, le
   * filtre choisit, et le plafond coupe ce qui depasse.
   *
   * Les compteurs du haut restent sur le total, volontairement : ils disent
   * ce qui **existe**, ce qui est a la fois vrai et l'argument de l'offre.
   * --------------------------------------------------------------------- */
  const pro = useIsPro();
  const plafond = pro ? undefined : quotaOf("/alerts");

  const visibles = useMemo(
    () => (plafond === undefined ? filtered : filtered.slice(0, plafond)),
    [filtered, plafond]
  );
  const retenues = filtered.length - visibles.length;

  const counts = useMemo(
    () => ({
      all: alerts.length,
      critical: alerts.filter((a) => a.severity === "critical").length,
      warning: alerts.filter((a) => a.severity === "warning").length,
      info: alerts.filter((a) => a.severity === "info").length,
      positive: alerts.filter((a) => a.severity === "positive").length,
      unread: alerts.filter((a) => !a.read).length,
    }),
    [alerts]
  );

  return (
    <div className="space-y-5">
      {/* ===== En-tête ===== */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
              <Bell className="h-6 w-6 text-primary" /> {t("page.alerts.title")}
            </h1>
            {counts.unread > 0 && (
              <span className="rounded-full bg-red-500/10 px-2 py-0.5 text-xs font-semibold text-red-600 dark:text-red-400">
                {counts.unread} non lue{counts.unread > 1 ? "s" : ""}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{t("page.alerts.subtitle")}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setOnlyUnread((v) => !v)}
            aria-pressed={onlyUnread}
            className={cn(
              "flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors",
              onlyUnread ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-foreground hover:bg-accent"
            )}
          >
            <BellRing className="h-3.5 w-3.5" /> Non lues seulement
          </button>
          <button
            onClick={markAllAlertsRead}
            disabled={counts.unread === 0}
            className="flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-40"
          >
            <CheckCheck className="h-3.5 w-3.5" /> Tout marquer lu
          </button>
        </div>
      </div>

      {/* ===== Sévérité : onglets avec compteur (défilent sur téléphone) ===== */}
      {/* `overflow-y-hidden` : le soulignement actif descend d'un pixel sur le
          filet, ce qui faisait apparaître une barre de défilement verticale. */}
      <div className="-mx-1 overflow-x-auto overflow-y-hidden border-b border-border px-1 [scrollbar-width:none]">
        <div className="flex min-w-max gap-5">
          {ONGLETS.map((s) => {
            const actif = sevFilter === s;
            const meta = s === "all" ? null : SEVERITY_META[s];
            return (
              <button
                key={s}
                onClick={() => setSevFilter(s)}
                aria-pressed={actif}
                className={cn(
                  "-mb-px flex items-center gap-2 border-b-2 px-0.5 py-2.5 text-sm transition-colors",
                  actif
                    ? "border-primary font-semibold text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                {meta && <span className="h-2 w-2 rounded-full" style={{ background: meta.color }} />}
                {meta ? meta.label : "Toutes"}
                <span className="rounded-full bg-muted px-1.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                  {counts[s]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ===== Catégories ===== */}
      <div className="flex flex-wrap gap-1.5">
        <ChipButton active={catFilter === "all"} onClick={() => setCatFilter("all")}>Toutes catégories</ChipButton>
        {(Object.keys(CATEGORY_LABEL) as AlertCategory[]).map((c) => (
          <ChipButton key={c} active={catFilter === c} onClick={() => setCatFilter(catFilter === c ? "all" : c)}>
            {CATEGORY_LABEL[c]}
          </ChipButton>
        ))}
      </div>

      {/* ===== Liste : une seule carte, une alerte par ligne ===== */}
      <section className="card-surface overflow-hidden" aria-label={`Alertes : ${visibles.length} sur ${alerts.length}`}>
        <ul className="divide-y divide-border">
          {visibles.map((a) => {
            const m = SEVERITY_META[a.severity];
            return (
              <li key={a.id}>
                <Link
                  href={`/countries/${a.flag}`}
                  onClick={() => markAlertRead(a.id)}
                  className="group flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-accent/40 sm:gap-4"
                >
                  {/* Point « non lue » : la colonne existe toujours, pour que
                      les icônes restent alignées d'une ligne à l'autre. */}
                  <span className="mt-3.5 hidden w-2 shrink-0 sm:block">
                    {!a.read && <span className="block h-2 w-2 rounded-full bg-primary" />}
                  </span>
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md"
                    style={{ background: `${m.color}1a`, color: m.color }}
                  >
                    <m.icon className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <p className={cn("text-sm", a.read ? "font-medium text-muted-foreground" : "font-semibold text-foreground")}>
                        {!a.read && (
                          <span className="mr-1.5 inline-block h-1.5 w-1.5 -translate-y-0.5 rounded-full bg-primary sm:hidden" />
                        )}
                        {!a.read && <span className="sr-only">Non lue : </span>}
                        {a.title}
                      </p>
                      <span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-xs text-muted-foreground">
                        {a.time}
                        <ChevronRight className="hidden h-4 w-4 transition-transform group-hover:translate-x-0.5 sm:block" />
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{a.description}</p>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
                      <Flag code={a.flag} size={13} /> {a.country}
                      <span aria-hidden="true">·</span>
                      {CATEGORY_LABEL[a.category]}
                      <span aria-hidden="true">·</span>
                      <span className={cn("font-medium", m.texte)}>{m.label}</span>
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
        {filtered.length === 0 && (
          <p className="py-12 text-center text-sm text-muted-foreground">Aucune alerte ne correspond aux filtres.</p>
        )}
      </section>
      <PlafondPro retenues={retenues} quoi="alerte" />

      <BandeauMaquette />
    </div>
  );
}

function ChipButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        active ? "border-primary bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}
