import { Flag } from "@/components/Flag";
import { useI18n } from "@/lib/i18n";
import { nombreFr } from "@/lib/libelles";
import { whatChanged, type ChangeLog } from "@/data/mockDashboard";
import { cn } from "@/lib/utils";

/**
 * What Changed (vs Previous Update) — planche P1.
 *
 * La maquette donne, pour chaque revision : le pays, l'indicateur, l'ancienne
 * et la nouvelle valeur, la variation, l'impact et une note. Refonte du
 * 2026-12-11 : une liste a colonnes sur grand ecran, des blocs de trois
 * lignes au telephone, ou le tableau a sept colonnes defilait de cote
 * (560 px dans 302).
 *
 * L'impact est un jugement analyste, deja porte par la donnee : la couleur de
 * la variation suit l'impact plutot que le signe. Une balance externe qui
 * baisse est defavorable, un score de risque qui monte aussi.
 */

const IMPACT: Record<ChangeLog["impact"], { mot: string; point: string; pastille: string }> = {
  Positive: {
    mot: "Favorable",
    point: "bg-green-500",
    pastille: "bg-green-500/10 text-green-700 dark:text-green-400",
  },
  Neutral: { mot: "Neutre", point: "bg-blue-500", pastille: "bg-muted text-muted-foreground" },
  Negative: {
    mot: "Défavorable",
    point: "bg-red-500",
    pastille: "bg-red-500/10 text-red-700 dark:text-red-400",
  },
};

const COLONNES =
  "md:grid md:grid-cols-[9rem_minmax(0,1fr)_9.5rem_5.5rem_7rem] md:items-center md:gap-4";

/** « +0,4 pt », « +4 pts ». */
function variation(row: ChangeLog): string | null {
  if (row.change === null) return null;
  const points = row.changeUnit === "pts";
  const mot = points ? (Math.abs(row.change) >= 2 ? "pts" : "pt") : "pt";
  return `${nombreFr(row.change, points ? 0 : 1, true)}\u00a0${mot}`;
}

export function WhatChanged() {
  const { t } = useI18n();

  return (
    <section className="card-surface overflow-hidden">
      <div className="px-4 py-3">
        <h2 className="text-base font-semibold text-foreground">{t("whatChanged.title")}</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">Révisions des 7 derniers jours</p>
      </div>

      <div
        className={cn(
          "hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground",
          COLONNES
        )}
      >
        <span>Pays ou zone</span>
        <span>Indicateur</span>
        <span className="text-right">Avant → après</span>
        <span className="text-right">Variation</span>
        <span>Impact</span>
      </div>

      <ul className="divide-y divide-border border-t border-border md:border-t-0">
        {whatChanged.map((row) => {
          const impact = IMPACT[row.impact];
          const ecart = variation(row);
          return (
            <li key={`${row.entity}-${row.indicator}`} className={cn("px-4 py-3 text-sm", COLONNES)}>
              <span className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2">
                  {row.code ? (
                    <Flag code={row.code} size={16} />
                  ) : (
                    <span className="inline-block h-3 w-4 shrink-0 rounded-[2px] bg-muted" aria-hidden="true" />
                  )}
                  <span className="truncate font-medium text-foreground">{row.entity}</span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground md:hidden">
                  <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", impact.point)} />
                  {impact.mot}
                </span>
              </span>

              <span className="mt-1 block min-w-0 md:mt-0">
                <span className="block text-foreground">{row.indicator}</span>
                <span className="block text-xs text-muted-foreground">{row.note}</span>
              </span>

              {/* Telephone : valeurs et variation sur une ligne ; grand ecran : deux colonnes. */}
              <span className="mt-1.5 flex items-center gap-2 md:contents">
                <span className="whitespace-nowrap text-xs tabular-nums md:text-right">
                  <span className="text-muted-foreground">{row.prevValue}</span>
                  <span className="mx-1 text-muted-foreground" aria-label="devient">→</span>
                  <span className="font-semibold text-foreground">{row.newValue}</span>
                </span>
                <span className="md:text-right">
                  {ecart && (
                    <span
                      className={cn(
                        "inline-block whitespace-nowrap rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums",
                        impact.pastille
                      )}
                    >
                      {ecart}
                    </span>
                  )}
                </span>
              </span>

              <span className="hidden items-center gap-1.5 text-xs text-foreground md:flex">
                <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", impact.point)} />
                {impact.mot}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
