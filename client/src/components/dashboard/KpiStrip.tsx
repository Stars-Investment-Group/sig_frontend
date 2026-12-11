import { Sparkline } from "@/components/dashboard/Sparkline";
import { useI18n } from "@/lib/i18n";
import type { IndicatorKpi } from "@/data/mockDashboard";
import { nombreFr } from "@/lib/libelles";
import { cn } from "@/lib/utils";

/**
 * Bande des 4 KPI mondiaux — planche P1.
 *
 * La maquette ne montre pas quatre cartes distinctes mais **une seule carte
 * decoupee en quatre colonnes** par des filets verticaux. C'est ce qui donne a
 * la rangee sa lecture d'ensemble : les quatre chiffres se comparent, ils ne
 * sont pas quatre blocs independants.
 *
 * Refonte du 2026-12-11 : la bande ne porte plus sa propre carte, la page
 * l'enveloppe avec la Vue SIG. Au telephone elle passe en deux colonnes au
 * lieu de quatre cases empilees pleine largeur (840 px de haut pour quatre
 * chiffres). Tout s'ecrit a la francaise, **a l'affichage seulement** : la
 * fixture est aussi la source du seed, et l'API fusionne dessus en derivant sa
 * precision de la chaine « 3.1 » ; la reecrire casserait les deux.
 */

const LABEL_KEY: Record<IndicatorKpi["icon"], string> = {
  growth: "kpi.growth",
  inflation: "kpi.inflation",
  rate: "kpi.rate",
  risk: "kpi.risk",
};

/** Couleur de la sparkline, alignee sur le sens de lecture de l'indicateur. */
const SPARK_COLOR: Record<IndicatorKpi["icon"], string> = {
  growth: "#16A34A",
  inflation: "#EA580C",
  rate: "#2563EB",
  risk: "#DC2626",
};

const MOIS: Record<string, string> = {
  Jan: "janv.", Feb: "févr.", Mar: "mars", Apr: "avr.", May: "mai", Jun: "juin",
  Jul: "juil.", Aug: "août", Sep: "sept.", Oct: "oct.", Nov: "nov.", Dec: "déc.",
};

/** « Apr 2025 » -> « avr. 2025 ». Une forme inconnue passe telle quelle. */
function dateFr(texte = "Apr 2025"): string {
  const [mois, annee] = texte.split(" ");
  return MOIS[mois] && annee ? `${MOIS[mois]} ${annee}` : texte;
}

/** « 2026F » -> « 2026 (prév.) » ; « Weighted Avg. » -> « moyenne pondérée ». */
function qualificatif(q?: string): string {
  if (!q) return "";
  const annee = /^(\d{4})F$/.exec(q);
  if (annee) return ` ${annee[1]} (prév.)`;
  if (q === "Weighted Avg.") return " (moyenne pondérée)";
  return ` (${q})`;
}

const SUFFIXE: Record<string, string> = { YoY: "sur un an" };

/**
 * La variation, dans l'unite que lit un non-specialiste.
 *
 * La fixture du taux directeur ecrit `-0.25` sous l'etiquette « bps » : c'est
 * la baisse de 4,50 % a 4,25 %, donc 0,25 point, que « −0,25 bps » aurait
 * divisee par cent. Une valeur d'au moins 1 en « bps » est lue comme de vrais
 * points de base, ce que l'API pourrait renvoyer un jour.
 */
function variation(kpi: IndicatorKpi): string {
  let valeur = kpi.delta;
  let unite = kpi.deltaUnit ?? "pp";
  if (unite === "bps") {
    if (Math.abs(valeur) >= 1) valeur = valeur / 100;
    unite = "pp";
  }
  const decimales = Math.min(2, (String(Math.abs(valeur)).split(".")[1] ?? "").length);
  const mot = unite === "pp" ? "pt" : unite === "pts" ? (Math.abs(valeur) >= 2 ? "pts" : "pt") : unite;
  return `${nombreFr(valeur, decimales, true)}\u00a0${mot}`;
}

/** Une hausse est favorable pour la croissance, defavorable ailleurs. */
function isFavorable(kpi: IndicatorKpi): boolean {
  return kpi.icon === "inflation" || kpi.icon === "risk" ? kpi.delta <= 0 : kpi.delta >= 0;
}

export function KpiStrip({ kpis }: { kpis: IndicatorKpi[] }) {
  const { t } = useI18n();

  return (
    <div className="grid grid-cols-2 gap-px bg-border lg:grid-cols-4 [&>*]:bg-card">
      {kpis.map((kpi) => {
        const favorable = isFavorable(kpi);
        const nul = Math.abs(kpi.delta) < 0.001;
        const label = t(LABEL_KEY[kpi.icon]);
        const pourcent = kpi.unit === "%";
        return (
          <div key={kpi.id} className="flex flex-col px-4 py-3">
            <p className="text-xs leading-snug text-muted-foreground">
              {label === LABEL_KEY[kpi.icon] ? kpi.label : label}
              {qualificatif(kpi.qualifier)}
            </p>

            <p className="mt-1 flex flex-wrap items-baseline gap-x-1">
              <span className="text-xl font-semibold tabular-nums text-foreground">
                {kpi.value.replace(".", ",").replace("-", "\u2212")}
                {pourcent ? "\u00a0%" : <span className="text-xs font-normal text-muted-foreground">{kpi.unit}</span>}
              </span>
              {kpi.valueSuffix && (
                <span className="text-xs text-muted-foreground">
                  {SUFFIXE[kpi.valueSuffix] ?? kpi.valueSuffix}
                </span>
              )}
            </p>

            <p className="mt-0.5 text-xs">
              <span
                className={cn(
                  "font-medium tabular-nums",
                  nul
                    ? "text-muted-foreground"
                    : favorable
                      ? "text-green-600 dark:text-green-400"
                      : "text-red-600 dark:text-red-400"
                )}
              >
                {nul ? "Inchangé" : variation(kpi)}
              </span>{" "}
              <span className="text-muted-foreground">depuis {dateFr(kpi.comparisonDate)}</span>
            </p>

            <div className="mt-auto pt-2">
              <Sparkline
                data={kpi.spark}
                color={SPARK_COLOR[kpi.icon]}
                width={180}
                height={28}
                className="w-full"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
