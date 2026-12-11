import { Link } from "wouter";
import { ArrowRight } from "lucide-react";
import { Flag } from "@/components/Flag";
import { useCalendarEvents } from "@/api/calendar";
import { sourceAttr } from "@/api/useApiData";
import { useI18n } from "@/lib/i18n";
import { IMPORTANCE, jourCourt } from "@/lib/libelles";
import { cn } from "@/lib/utils";

/**
 * Range 5 (droite) — Upcoming Events & Policy Calendar (spec §01B).
 * Les six prochaines echeances ; la page Calendrier montre les douze.
 *
 * Refonte du 2026-12-11 : une ligne par evenement plutot qu'un tableau a
 * quatre colonnes — le bloc n'occupe que les deux cinquiemes de la largeur, et
 * au telephone le tableau defilait de cote. La date se lit « 3 août » et non
 * « 2026-08-03 », l'importance « Élevée » et non « High ».
 */
export function UpcomingEvents() {
  const { t } = useI18n();
  const evenements = useCalendarEvents();
  const prochains = evenements.data.slice(0, 6);

  return (
    <section className="card-surface flex flex-col overflow-hidden lg:col-span-2" {...sourceAttr(evenements.fromApi)}>
      <div className="flex items-start justify-between gap-3 px-4 py-3">
        <div>
          <h2 className="text-base font-semibold text-foreground">{t("events.title")}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{t("events.subtitle")}</p>
        </div>
        <Link
          href="/calendar"
          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          Calendrier complet
          <ArrowRight className="h-3.5 w-3.5 rtl:-scale-x-100" aria-hidden="true" />
        </Link>
      </div>

      <ul className="divide-y divide-border border-t border-border">
        {prochains.map((e) => {
          const importance = IMPORTANCE[e.importance] ?? { mot: e.importance, point: "bg-muted-foreground" };
          return (
            <li key={`${e.date}-${e.title}`} className="flex items-start gap-3 px-4 py-2.5">
              <span className="w-12 shrink-0 pt-0.5 text-xs tabular-nums text-muted-foreground">
                {jourCourt(e.date)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-foreground">{e.title}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                  <Flag code={e.flag} size={14} />
                  {e.country}
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", importance.point)} />
                    Importance {importance.mot.toLowerCase()}
                  </span>
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
