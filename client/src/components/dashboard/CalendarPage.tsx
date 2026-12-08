import { useMemo, useState } from "react";
import { Flag } from "@/components/Flag";
import {
  Calendar as CalendarIcon, ChevronLeft, ChevronRight, Download, List, LayoutGrid,
} from "lucide-react";
import { exportCsv } from "@/utils/exportCsv";
import { useI18n } from "@/lib/i18n";
import {
  type CalendarEvent,
  type EventCategory,
  type EventImportance,
} from "@/data/calendar";
import { useCalendarEvents } from "@/api/calendar";
import { sourceAttr } from "@/api/useApiData";
import { BandeauMaquette } from "@/components/common/BandeauMaquette";
import { cn } from "@/lib/utils";

/* =========================================================================
 * Calendar — Calendrier des publications & événements macroéconomiques.
 * Données statiques illustratives (frontend), en attente du backend gouverné.
 *
 * Mise en page « agenda » (2026-12-08) : un seul tableau à colonnes fixes,
 * regroupé par jour, comme les agendas économiques des sites financiers.
 * Avant, chaque jour était une carte et chaque événement une ligne libre :
 * les valeurs « Préc. / Prév. » ne tombaient jamais dans la même colonne et
 * le badge d'importance passait sous la ligne sur téléphone. L'importance est
 * désormais une jauge à trois barres, de largeur fixe, qui ne se replie pas.
 * ========================================================================= */

type Importance = EventImportance;
type Category = EventCategory;
type EcoEvent = CalendarEvent;

const CATEGORY_META: Record<Category, { label: string; color: string }> = {
  Monetary: { label: "Monétaire", color: "#3B82F6" },
  Inflation: { label: "Inflation", color: "#EF4444" },
  Growth: { label: "Croissance", color: "#22C55E" },
  Employment: { label: "Emploi", color: "#8B5CF6" },
  Fiscal: { label: "Fiscal", color: "#F59E0B" },
  Trade: { label: "Commerce", color: "#14B8A6" },
};

const IMPORTANCE_LABEL: Record<Importance, string> = { High: "Élevée", Medium: "Moyenne", Low: "Faible" };
/** Nombre de barres pleines de la jauge, et leur couleur. */
const IMPORTANCE_JAUGE: Record<Importance, { pleines: number; couleur: string }> = {
  High: { pleines: 3, couleur: "bg-red-500" },
  Medium: { pleines: 2, couleur: "bg-amber-500" },
  Low: { pleines: 1, couleur: "bg-muted-foreground" },
};

const DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

/* Colonnes du tableau (écran large) : heure, catégorie, événement,
   précédent, prévision, impact. Partagées par l'en-tête et les lignes. */
const COLONNES = "md:grid md:grid-cols-[3.5rem_7.5rem_minmax(0,1fr)_6rem_8rem_3rem] md:items-center md:gap-4";

/** « lundi 3 août » -> « Lundi 3 août » : seule la première lettre, pas le mois. */
function majuscule(texte: string) {
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

function startOfMonth(year: number, month: number) {
  return new Date(year, month, 1);
}
function daysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate();
}

export function CalendarPage() {
  const { t } = useI18n();
  const [view, setView] = useState<"list" | "month">("list");
  const [catFilter, setCatFilter] = useState<Category | "all">("all");
  const [impFilter, setImpFilter] = useState<Importance | "all">("all");

  const [cursor, setCursor] = useState<Date>(new Date(2026, 7, 1)); // Août 2026

  const evenements = useCalendarEvents();

  const filtered = useMemo(
    () =>
      evenements.data
        .filter((e) => (catFilter === "all" ? true : e.category === catFilter))
        .filter((e) => (impFilter === "all" ? true : e.importance === impFilter))
        .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)),
    [catFilter, impFilter, evenements.data]
  );

  const highCount = filtered.filter((e) => e.importance === "High").length;
  const monetaryCount = filtered.filter((e) => e.category === "Monetary").length;
  const prochain = filtered[0];

  const parJour = useMemo(() => {
    const groupes: [string, EcoEvent[]][] = [];
    for (const e of filtered) {
      const dernier = groupes[groupes.length - 1];
      if (dernier && dernier[0] === e.date) dernier[1].push(e);
      else groupes.push([e.date, [e]]);
    }
    return groupes;
  }, [filtered]);

  const handleExport = () => {
    exportCsv(
      filtered.map(({ flag, ...event }) => event),
      `sig-calendrier-${new Date().toISOString().slice(0, 10)}`
    );
  };

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDay = (startOfMonth(year, month).getDay() + 6) % 7; // lundi=0
  const total = daysInMonth(year, month);
  const monthLabel = cursor.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

  const eventsByDay = useMemo(() => {
    const map: Record<number, EcoEvent[]> = {};
    for (const e of filtered) {
      const d = new Date(e.date);
      if (d.getFullYear() === year && d.getMonth() === month) {
        (map[d.getDate()] ??= []).push(e);
      }
    }
    return map;
  }, [filtered, year, month]);

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= total; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <div className="space-y-5" {...sourceAttr(evenements.fromApi)}>
      {/* ===== En-tête ===== */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
            <CalendarIcon className="h-6 w-6 text-primary" /> {t("page.calendar.title")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("page.calendar.subtitle")}</p>
        </div>
        <div className="flex items-center gap-2">
          <div role="radiogroup" aria-label="Affichage" className="flex items-center rounded-md bg-muted p-0.5">
            {([
              ["list", "Agenda", List],
              ["month", "Mois", LayoutGrid],
            ] as const).map(([v, label, Icone]) => (
              <button
                key={v}
                role="radio"
                aria-checked={view === v}
                onClick={() => setView(v)}
                className={cn(
                  "flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium transition-colors",
                  view === v ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icone className="h-3.5 w-3.5" /> {label}
              </button>
            ))}
          </div>
          <button
            onClick={handleExport}
            disabled={!filtered.length}
            className="flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" /> Exporter
          </button>
        </div>
      </div>

      {/* ===== Chiffres clés : une seule bande, séparée par des filets ===== */}
      {/* L'espace d'un pixel laisse voir le fond `bg-border` : des filets
          entre les cases, sur deux colonnes comme sur quatre. */}
      <div className="card-surface grid grid-cols-2 gap-px overflow-hidden bg-border lg:grid-cols-4 [&>*]:bg-card">
        <Chiffre label="À venir" valeur={String(filtered.length)} />
        <Chiffre label="Importance élevée" valeur={String(highCount)} />
        <Chiffre label="Décisions monétaires" valeur={String(monetaryCount)} />
        <div className="px-4 py-3">
          <p className="text-xs text-muted-foreground">Prochain</p>
          <p className="mt-1 truncate text-sm font-semibold text-foreground">
            {prochain
              ? `${new Date(prochain.date).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })} · ${prochain.time}`
              : "—"}
          </p>
        </div>
      </div>

      {/* ===== Filtres : pastilles ===== */}
      <div className="flex flex-wrap items-center gap-1.5">
        <Pastille active={catFilter === "all"} onClick={() => setCatFilter("all")}>Toutes</Pastille>
        {(Object.keys(CATEGORY_META) as Category[]).map((c) => (
          <Pastille key={c} active={catFilter === c} onClick={() => setCatFilter(catFilter === c ? "all" : c)}>
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: CATEGORY_META[c].color }} />
            {CATEGORY_META[c].label}
          </Pastille>
        ))}
        <span className="mx-1.5 h-5 w-px bg-border" aria-hidden="true" />
        {(["High", "Medium", "Low"] as Importance[]).map((imp) => (
          <Pastille key={imp} active={impFilter === imp} onClick={() => setImpFilter(impFilter === imp ? "all" : imp)}>
            <Jauge importance={imp} />
            {IMPORTANCE_LABEL[imp]}
          </Pastille>
        ))}
      </div>

      {/* ===== Vue Mois ===== */}
      {view === "month" && (
        <section className="card-surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-base font-semibold capitalize text-foreground">{monthLabel}</h2>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setCursor(new Date(year, month - 1, 1))}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                aria-label="Mois précédent"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                onClick={() => setCursor(new Date(2026, 7, 1))}
                className="rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                Aujourd'hui
              </button>
              <button
                onClick={() => setCursor(new Date(year, month + 1, 1))}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                aria-label="Mois suivant"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-7 border-b border-border bg-muted/40">
            {DAYS.map((d) => (
              <div key={d} className="px-2 py-2 text-center text-xs font-medium text-muted-foreground">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {cells.map((day, i) => {
              const dayEvents = day ? eventsByDay[day] ?? [] : [];
              return (
                <div
                  key={i}
                  className={cn(
                    "min-h-[72px] border-b border-r border-border/60 p-1.5 sm:min-h-[96px] sm:p-2",
                    day ? "hover:bg-accent/30" : "bg-muted/20"
                  )}
                >
                  {day && (
                    <>
                      <span
                        className={cn(
                          "mb-1 inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs tabular-nums",
                          dayEvents.length ? "bg-primary/10 font-semibold text-primary" : "text-foreground"
                        )}
                      >
                        {day}
                      </span>
                      <div className="space-y-1">
                        {dayEvents.slice(0, 3).map((e, j) => (
                          <div
                            key={j}
                            className="flex items-center gap-1.5 truncate rounded-sm bg-muted/60 px-1.5 py-0.5 text-[10px] text-foreground"
                            title={`${e.time} · ${e.title}`}
                          >
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: CATEGORY_META[e.category].color }} />
                            <span className="hidden truncate sm:inline">{e.title}</span>
                          </div>
                        ))}
                        {dayEvents.length > 3 && (
                          <p className="text-[10px] text-muted-foreground">+{dayEvents.length - 3}</p>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ===== Vue Agenda ===== */}
      {view === "list" && (
        <section className="card-surface overflow-hidden">
          <div className={cn("hidden border-b border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground", COLONNES)}>
            <span>Heure</span>
            <span>Catégorie</span>
            <span>Événement</span>
            <span className="text-right">Préc.</span>
            <span className="text-right">Prév.</span>
            <span className="text-center">Impact</span>
          </div>

          {parJour.map(([date, items]) => (
            <div key={date}>
              <div className="flex items-baseline gap-2 border-b border-border bg-muted/20 px-4 py-2">
                <span className="text-sm font-semibold text-foreground">
                  {majuscule(new Date(date).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }))}
                </span>
                <span className="text-xs text-muted-foreground">
                  · {items.length} événement{items.length > 1 ? "s" : ""}
                </span>
              </div>
              <ul className="divide-y divide-border/60 border-b border-border last:border-b-0">
                {items.map((e, i) => (
                  <LigneEvenement key={i} e={e} />
                ))}
              </ul>
            </div>
          ))}

          {filtered.length === 0 && (
            <p className="py-12 text-center text-sm text-muted-foreground">
              Aucun événement ne correspond aux filtres sélectionnés.
            </p>
          )}
        </section>
      )}

      <BandeauMaquette />
    </div>
  );
}

/** Une ligne d'agenda : tableau sur écran large, fiche compacte sur téléphone. */
function LigneEvenement({ e }: { e: EcoEvent }) {
  const cat = CATEGORY_META[e.category];
  return (
    <li className={cn("px-4 py-3 transition-colors hover:bg-accent/30", COLONNES)}>
      {/* Téléphone : heure et catégorie, jauge à droite, sur une même ligne */}
      <div className="flex items-center justify-between gap-3 md:contents">
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="font-mono tabular-nums md:text-sm">{e.time}</span>
          <span className="flex items-center gap-1.5 md:hidden">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: cat.color }} />
            {cat.label}
          </span>
        </span>
        <span className="hidden items-center gap-2 text-sm text-muted-foreground md:flex">
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: cat.color }} />
          {cat.label}
        </span>
        <span className="md:hidden">
          <Jauge importance={e.importance} />
        </span>
      </div>

      <div className="mt-1 min-w-0 md:mt-0">
        <p className="text-sm font-medium text-foreground">{e.title}</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Flag code={e.flag} size={13} /> {e.country}
        </p>
      </div>

      {/* Téléphone : valeurs sur une ligne ; écran large : deux colonnes alignées */}
      <div className="mt-1.5 flex gap-4 text-xs text-muted-foreground md:hidden">
        {e.previous && <span>Préc. <span className="font-semibold text-foreground">{e.previous}</span></span>}
        {e.forecast && <span>Prév. <span className="font-semibold text-primary">{e.forecast}</span></span>}
      </div>
      <span className="hidden text-right text-sm font-semibold tabular-nums text-foreground md:block">
        {e.previous ?? <span className="font-normal text-muted-foreground">—</span>}
      </span>
      <span className="hidden text-right text-sm font-semibold tabular-nums text-primary md:block">
        {e.forecast ?? <span className="font-normal text-muted-foreground">—</span>}
      </span>
      <span className="hidden justify-center md:flex">
        <Jauge importance={e.importance} />
      </span>
    </li>
  );
}

/** Jauge d'importance à trois barres : largeur fixe, ne passe jamais à la ligne. */
function Jauge({ importance }: { importance: Importance }) {
  const { pleines, couleur } = IMPORTANCE_JAUGE[importance];
  const label = `Importance ${IMPORTANCE_LABEL[importance].toLowerCase()}`;
  return (
    <span role="img" aria-label={label} title={label} className="inline-flex h-3.5 shrink-0 items-end gap-0.5">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className={cn("w-1 rounded-[1px]", i < pleines ? couleur : "bg-border")}
          style={{ height: `${6 + i * 4}px` }}
        />
      ))}
    </span>
  );
}

function Chiffre({ label, valeur }: { label: string; valeur: string }) {
  return (
    <div className="px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-bold tabular-nums text-foreground">{valeur}</p>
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
