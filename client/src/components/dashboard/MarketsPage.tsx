import { useMemo, useState } from "react";
import { Sparkline } from "@/components/dashboard/Sparkline";
import { Flag } from "@/components/Flag";
import { useI18n } from "@/lib/i18n";
import {
  useMarketConditions,
  useMarketIndices,
  useSovereignYields,
} from "@/api/markets";
import { sourceAttr } from "@/api/useApiData";
import { variationDe, type ConditionTone } from "@/data/markets";
import { CourbeTauxCard } from "@/components/dashboard/CourbeTauxCard";
import { BandeauMaquette } from "@/components/common/BandeauMaquette";
import { cn } from "@/lib/utils";

/* =========================================================================
 * Markets — Synthèse des conditions de marché & liquidité.
 * Données statiques illustratives (frontend), en attente du backend gouverné.
 *
 * Mise en page (2026-12-08) : le climat de marché et les quatre matières
 * premières forment un seul bandeau de chiffres (plus de carrés d'icône) ;
 * le choix Actions / Devises passe dans l'en-tête du tableau qu'il commande ;
 * les tuiles d'indices deviennent un tableau comparable d'un coup d'œil ;
 * les badges des conditions de financement deviennent des points suivis du
 * mot, et les heures de marché les rejoignent dans la colonne de droite.
 * ========================================================================= */

/** Mise en forme française d'une valeur affichée par la fixture ou l'API :
 *  virgule décimale, vrai signe moins, espace insécable avant « % »,
 *  « pb » pour les points de base. Le nombre lui-même ne change pas. */
function fr(affiche: string) {
  return affiche
    .replace(/^-/, "−")
    .replace(/(\d)\.(\d)/g, "$1,$2")
    .replace(/\s*%/, " %")
    .replace(/\s*bps\b/i, " pb");
}

const TON_FINANCEMENT: Record<ConditionTone, string> = {
  positive: "bg-green-500",
  neutral: "bg-blue-500",
  negative: "bg-red-500",
};

/** Heures d'ouverture, toutes exprimées en GMT. */
const HEURES = [
  { place: "Abidjan", ouverture: "08:00", fermeture: "16:30" },
  { place: "New York", ouverture: "14:30", fermeture: "21:00" },
  { place: "Tokyo", ouverture: "00:00", fermeture: "06:00" },
];

const VUES = [
  { value: "equities", label: "Actions" },
  { value: "fx", label: "Devises" },
] as const;

/* Colonnes du tableau des actifs (à partir de sm) : nom, niveau, jour, 7 jours. */
const COLONNES = "sm:grid sm:grid-cols-[minmax(0,1.4fr)_7rem_6rem_6.5rem] sm:items-center sm:gap-4";

export function MarketsPage() {
  const { t } = useI18n();
  const [view, setView] = useState<"fx" | "equities">("equities");

  // Trois requetes, trois blocs. Chacune retombe sur sa fixture
  // independamment : une route lente ne vide pas les deux autres cartes.
  const indices = useMarketIndices();
  const { fx: FX, equities: EQUITIES, commodities: COMMODITIES } = indices.data;
  const taux = useSovereignYields();
  const BONDS = taux.data;
  const FUNDING = useMarketConditions().data;

  const assetUp = useMemo(
    () => [...FX, ...EQUITIES].filter((a) => a.up).length,
    [FX, EQUITIES]
  );
  const assetTot = FX.length + EQUITIES.length;
  const actifs = view === "fx" ? FX : EQUITIES;

  return (
    <div className="space-y-5" {...sourceAttr(indices.fromApi)}>
      {/* ===== En-tête ===== */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t("page.markets.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("page.markets.subtitle")}</p>
      </div>

      {/* ===== Bandeau : climat de marché + matières premières ===== */}
      <div className="card-surface grid grid-cols-2 gap-px overflow-hidden bg-border lg:grid-cols-[1.5fr_repeat(4,minmax(0,1fr))] [&>*]:bg-card">
        <div className="col-span-2 px-4 py-3 lg:col-span-1">
          <p className="text-xs text-muted-foreground">Climat de marché</p>
          <p className="mt-0.5 flex items-center gap-2 text-lg font-semibold text-foreground">
            <span className="h-2 w-2 rounded-full bg-green-500" />
            Risk-on
          </p>
          <div className="mt-2 flex items-center gap-3">
            <span
              className="h-1 flex-1 overflow-hidden rounded-full bg-border"
              role="img"
              aria-label={`${assetUp} actifs sur ${assetTot} en hausse`}
            >
              <span className="block h-full rounded-full bg-green-500" style={{ width: `${(assetUp / assetTot) * 100}%` }} />
            </span>
            <span className="whitespace-nowrap text-xs text-muted-foreground">
              {assetUp} actifs sur {assetTot} en hausse
            </span>
          </div>
        </div>
        {COMMODITIES.map((k) => (
          <div key={k.name} className="min-w-0 px-4 py-3">
            <p className="truncate text-xs text-muted-foreground">{k.name}</p>
            <p className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
              {fr(k.value)}
              {k.unit && <span className="ml-1 text-xs font-normal text-muted-foreground">{k.unit}</span>}
            </p>
            <Pastille ton={k.up ? "hausse" : "baisse"}>{fr(k.change)}</Pastille>
          </div>
        ))}
      </div>

      {/* ===== Tableau des actifs (actions / devises) ===== */}
      <section className="card-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-baseline gap-2">
            <h2 className="text-base font-semibold text-foreground">
              {view === "fx" ? "Marché des changes" : "Indices actions"}
            </h2>
            <span className="text-xs text-muted-foreground">
              {view === "fx" ? `${FX.length} paires` : `${EQUITIES.length} indices`}
            </span>
          </div>
          <div role="radiogroup" aria-label="Type d'actifs" className="flex items-center rounded-md bg-muted p-0.5">
            {VUES.map((v) => (
              <button
                key={v.value}
                role="radio"
                aria-checked={view === v.value}
                onClick={() => setView(v.value)}
                className={cn(
                  "whitespace-nowrap rounded-sm px-2.5 py-1 text-xs font-medium transition-colors",
                  view === v.value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>
        <div className={cn("hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground", COLONNES)}>
          <span>{view === "fx" ? "Paire" : "Indice"}</span>
          <span className="text-right">{view === "fx" ? "Cours" : "Niveau"}</span>
          <span className="text-right">Jour</span>
          <span className="text-center">7 jours</span>
        </div>
        <ul className="divide-y divide-border border-t border-border sm:border-t-0">
          {actifs.map((a) => (
            <li
              key={a.name}
              className={cn("flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-accent/30", COLONNES)}
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate text-sm font-medium text-foreground">{a.name}</span>
                {a.countryCode && <Flag code={a.countryCode} size={14} />}
              </span>
              <span className="flex shrink-0 items-center gap-3 sm:contents">
                <span className="text-right text-sm font-semibold tabular-nums text-foreground">{fr(a.value)}</span>
                <span className="flex justify-end">
                  <Pastille ton={a.up ? "hausse" : "baisse"}>{fr(a.change)}</Pastille>
                </span>
              </span>
              {/* Toutes les lignes n'ont pas de micro-courbe : un tableau vide
                  tracerait un cadre sans trait, qui se lit comme un graphique
                  casse. La colonne reste, vide. */}
              <span className="hidden justify-center sm:flex">
                {a.spark && <Sparkline data={a.spark} color={a.up ? "#22C55E" : "#EF4444"} width={88} height={24} />}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* ===== La courbe UMOA-Titres — les seules donnees mesurees de la page.
           Elle vient avant les rendements de reference, et pas apres : c'est
           le marche de notre zone, et c'est le seul bloc ou les chiffres sont
           reels. Le bloc suivant porte des rendements mondiaux ecrits a la
           main, qui n'ont aucun rapport avec cette courbe. ===== */}
      <CourbeTauxCard />

      {/* ===== Taux de reference + financement et heures ===== */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="card-surface overflow-hidden lg:col-span-2">
          <div className="px-4 py-3">
            <h2 className="text-base font-semibold text-foreground">Taux souverains de référence</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Rendements souverains à 10 ans · États-Unis, Allemagne, Japon, Italie
            </p>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] gap-3 border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground">
            <span>Instrument</span>
            <span className="text-right">Rendement</span>
            <span className="text-right">Variation</span>
          </div>
          <ul className="divide-y divide-border">
            {BONDS.map((b) => {
              // Une hausse de taux renchérit le financement : ambre ; une
              // baisse le détend : vert ; aucune variation : neutre.
              const nulle = variationDe(b.change) === 0;
              return (
                <li key={b.label} className="grid grid-cols-[minmax(0,1fr)_4.5rem_4.5rem] items-center gap-3 px-4 py-2.5">
                  <span className="flex min-w-0 items-center gap-2">
                    {b.countryCode && <Flag code={b.countryCode} size={16} />}
                    <span className="min-w-0 text-sm leading-snug text-foreground">{b.label}</span>
                  </span>
                  <span className="text-right text-sm font-semibold tabular-nums text-foreground">{fr(b.value)}</span>
                  <span className="flex justify-end">
                    <Pastille ton={nulle ? "neutre" : b.up ? "tension" : "hausse"}>{fr(b.change)}</Pastille>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="card-surface overflow-hidden">
          <h2 className="px-4 py-3 text-base font-semibold text-foreground">Conditions de financement</h2>
          <ul className="divide-y divide-border border-t border-border">
            {FUNDING.map((f) => (
              <li key={f.label} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="min-w-0 text-muted-foreground">{f.label}</span>
                <span className="flex shrink-0 items-center gap-1.5 text-foreground">
                  <span className={cn("h-2 w-2 rounded-full", TON_FINANCEMENT[f.tone])} />
                  {fr(f.stance)}
                </span>
              </li>
            ))}
          </ul>
          <div className="border-t border-border px-4 py-3">
            <h3 className="text-sm font-semibold text-foreground">
              Heures de marché <span className="text-xs font-normal text-muted-foreground">GMT</span>
            </h3>
            <dl className="mt-2 space-y-1.5 text-sm">
              {HEURES.map((h) => (
                <div key={h.place} className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">{h.place}</dt>
                  <dd className="tabular-nums text-foreground">
                    {h.ouverture} – {h.fermeture}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </div>

      <BandeauMaquette partiel />
    </div>
  );
}

/** Pastille de variation. « tension » sert aux taux : une hausse de rendement. */
function Pastille({ ton, children }: { ton: "hausse" | "baisse" | "tension" | "neutre"; children: React.ReactNode }) {
  const classes = {
    hausse: "bg-green-500/10 text-green-700 dark:text-green-400",
    baisse: "bg-red-500/10 text-red-700 dark:text-red-400",
    tension: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
    neutre: "bg-muted text-muted-foreground",
  }[ton];
  return (
    <span className={cn("inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium tabular-nums", classes)}>
      {children}
    </span>
  );
}
