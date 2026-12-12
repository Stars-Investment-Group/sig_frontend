import { useMemo, useState, type ReactNode } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { exporterPdf } from "@/lib/partage";
import { ScoreBar } from "@/components/common/ScoreGauge";
import { Waterfall } from "@/components/common/Waterfall";
import { ARetenir, libellePolitique } from "@/components/country/shared";
import type { CountryProfile } from "@/data/countryProfile";
import { getStaticHistory, getVintages } from "@/data/mockData";
import { cn } from "@/lib/utils";
import { DYNAMIQUE, PERSPECTIVE, libelleRegime, nomPays, nombreFr, pourcentFr } from "@/lib/libelles";

/**
 * Onglet Forecasts & Scenarios — planche P9.
 *
 * C'est l'onglet qui exploite le plus directement la dimension millésime
 * ajoutée en phase 2 : le sélecteur « Forecast Vintage » et la colonne
 * « Change vs » lisent les vraies dates de publication des observations, pas
 * une liste codée en dur. Sans `vintageDate`, cette planche était infaisable.
 *
 * Refonte du 2026-12-11 : les cartes de chiffres deviennent des bandes, les
 * tableaux des listes lisibles au téléphone sans défilement horizontal, et
 * tout est écrit en français — virgule décimale, vrai signe moins, « pt »
 * pour les points, millésimes en dates lisibles, années prévues notées
 * « 2026p ». La traduction se fait **à l'affichage** : les valeurs que le
 * code compare (« 2025F », dates ISO des millésimes, libellés d'indicateur)
 * restent telles quelles. Aucun chiffre ni aucun calcul n'a changé.
 */

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

function hash01(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

/* =========================================================================
 * Affichage à la française
 * ========================================================================= */

/** « 2025F » se lit « 2025p » (prévision) ; une année observée reste nue. */
const annee = (an: string) => an.replace(/F$/, "p");

/**
 * Une date ISO de millésime, lue en français : « 15 avril 2026 ». L'heure est
 * retirée avant la lecture, sans quoi une date seule lue en UTC peut reculer
 * d'un jour selon le fuseau.
 */
function dateMillesime(iso: string, mois: "long" | "short" = "long"): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: mois, year: "numeric" });
}

const MOIS = [
  "janv.", "févr.", "mars", "avr.", "mai", "juin",
  "juil.", "août", "sept.", "oct.", "nov.", "déc.",
];

/** « 2026-07 » -> « juil. 2026 » ; une autre forme s'affiche telle quelle. */
function moisAnnee(period: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(period);
  if (!m) return period;
  return `${MOIS[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}

/**
 * Orientation de la politique monétaire, en minuscules dans une phrase. Le
 * mot vient de `shared.tsx`, le même que sur la page Régimes.
 */
const politique = (v: string) => libellePolitique(v).toLowerCase();

/**
 * Deux libellés de `countryProfile` mêlent encore l'anglais. On les traduit
 * ici plutôt qu'à la source : le libellé y sert aussi de graine au tirage
 * des chiffres, le changer là-bas changerait les prévisions affichées.
 */
const LIBELLES_INDICATEURS: Record<string, string> = {
  "Inflation, avg (%)": "Inflation moyenne (%)",
  "Solde budgétaire (% GDP)": "Solde budgétaire (% du PIB)",
};
const libelleIndicateur = (v: string) => LIBELLES_INDICATEURS[v] ?? v;

/** Position SIG : le mot et la couleur de son point. */
const POSITION: Record<string, string> = {
  Constructif: "bg-green-500",
  Neutre: "bg-blue-500",
  Prudent: "bg-amber-500",
};

const NOM_SCENARIO: Record<string, string> = {
  Upside: "Haussier",
  Base: "Central",
  Downside: "Baissier",
  Stress: "Stress",
};

/* =========================================================================
 * Onglet
 * ========================================================================= */

export function ForecastsTab({ profile }: { profile: CountryProfile }) {
  const { country, regime, rating, metrics } = profile;

  // Millésimes réellement disponibles dans les observations du module 3.
  const vintages = useMemo(() => {
    const history = getStaticHistory(country.code, "real_gdp_growth");
    const latestPeriod = history[history.length - 1]?.period;
    if (!latestPeriod) return [] as string[];
    return getVintages(country.code, "real_gdp_growth", latestPeriod).map((o) => o.vintageDate);
  }, [country.code]);

  const [current, setCurrent] = useState(vintages[0] ?? "");
  const [compare, setCompare] = useState(vintages[1] ?? vintages[0] ?? "");

  const conviction = Math.round(rating.confidence * 0.9);
  const stance =
    regime.momentum === "Improving"
      ? "Constructif"
      : regime.momentum === "Stable"
        ? "Neutre"
        : "Prudent";

  const forecastKpis = [
    { id: "growth", label: "Croissance 2026 (prévision)", value: metrics.growth + 0.3, unit: "%", polarity: "higherBetter" as const },
    { id: "inflation", label: "Inflation 2026 (prévision)", value: metrics.inflation - 0.2, unit: "%", polarity: "lowerBetter" as const },
    { id: "fiscal", label: "Solde budgétaire 2026 (prévision)", value: metrics.fiscalBalance + 0.2, unit: "% du PIB", polarity: "higherBetter" as const },
    { id: "rate", label: "Taux directeur fin 2026 (prévision)", value: metrics.policyRate - 0.25, unit: "%", polarity: "lowerBetter" as const },
  ];

  const hypotheses = buildAssumptions(profile);
  const performance = buildPerformance(profile);
  const libelleCourant = current ? dateMillesime(current) : "millésime courant";
  const libelleCompare = compare ? dateMillesime(compare) : "millésime précédent";

  return (
    <div className="space-y-6">
      {/* ===== Contrôles de millésime ===== */}
      <Bloc
        titre="Millésime de prévision"
        sousTitre={
          vintages.length
            ? `${vintages.length} millésime${vintages.length > 1 ? "s" : ""} disponible${vintages.length > 1 ? "s" : ""} pour la dernière période`
            : "Aucun millésime disponible pour ce pays"
        }
        action={
          <Button
            variant="outline"
            size="sm"
            className="gap-2 print:hidden"
            onClick={exporterPdf}
            title="Ouvre l'impression : choisissez « Enregistrer au format PDF »"
          >
            <Download className="h-4 w-4" /> PDF
          </Button>
        }
      >
        <div className="grid grid-cols-1 gap-3 border-t border-border px-4 py-3 sm:grid-cols-2">
          <label className="text-xs text-muted-foreground">
            Millésime courant
            <select
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              className="mt-1 h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {vintages.map((v) => (
                <option key={v} value={v}>
                  {dateMillesime(v)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-muted-foreground">
            Comparer avec
            <select
              value={compare}
              onChange={(e) => setCompare(e.target.value)}
              className="mt-1 h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {vintages.map((v) => (
                <option key={v} value={v}>
                  {dateMillesime(v)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </Bloc>

      {/* ===== 1. Prévision centrale ===== */}
      <Bloc titre="Prévision centrale SIG">
        <p className="px-4 pb-3 text-sm leading-relaxed text-muted-foreground">
          La trajectoire centrale retient une croissance de{" "}
          <strong className="font-semibold text-foreground">{pourcentFr(round1(metrics.growth + 0.3))}</strong> en
          2026, une inflation ramenée à{" "}
          <strong className="font-semibold text-foreground">{pourcentFr(round1(metrics.inflation - 0.2))}</strong> et
          une politique monétaire {politique(regime.policyStance)}. Le régime{" "}
          {libelleRegime(regime.regime).toLowerCase()} constitue l&apos;hypothèse structurante de ce millésime.
        </p>
        <div className="grid grid-cols-2 gap-px border-t border-border bg-border lg:grid-cols-4 [&>*]:bg-card">
          <Chiffre
            label="Position SIG"
            valeur={
              <span className="inline-flex items-center gap-2">
                <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", POSITION[stance])} />
                {stance}
              </span>
            }
          />
          <Chiffre label="Conviction" valeur={pourcentFr(conviction, 0)}>
            <ScoreBar value={conviction} max={100} className="mt-1.5 h-1" />
          </Chiffre>
          <Chiffre label="Millésime" valeur={current ? dateMillesime(current, "short") : "—"} />
          <Chiffre label="Horizon" valeur="2025 à 2027" />
        </div>
      </Bloc>

      {/* ===== 2. Chiffres de prévision ===== */}
      <section className="card-surface grid grid-cols-2 gap-px overflow-hidden bg-border lg:grid-cols-4 [&>*]:bg-card">
        {forecastKpis.map((kpi) => {
          const delta = round2((hash01(`${country.code}:${kpi.id}:rev`) - 0.48) * 0.8);
          return (
            <Chiffre key={kpi.id} label={kpi.label} valeur={nombreFr(round1(kpi.value), 1)} suffixe={kpi.unit}>
              <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
                <Variation valeur={delta} polarite={kpi.polarity} unite="pt" />
                depuis le millésime précédent
              </p>
            </Chiffre>
          );
        })}
      </section>

      {/* ===== Hypothèses + enseignements, côte à côte comme la planche ===== */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Bloc
          titre="Hypothèses clés"
          sousTitre={`Millésime du ${libelleCourant} · révision par rapport au ${libelleCompare}`}
          className="xl:col-span-2"
        >
          <ListeHypotheses rows={hypotheses} enTete="Hypothèse" />
        </Bloc>

        <Bloc titre="À retenir">
          <ul className="divide-y divide-border border-t border-border">
            {buildTakeaways(profile).map((item) => (
              <li key={item.title} className="px-4 py-2.5">
                <p className="text-sm font-medium text-foreground">{item.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{item.text}</p>
              </li>
            ))}
            <li className="bg-muted/40 px-4 py-2.5">
              <p className="text-sm font-medium text-foreground">Pourquoi cela compte</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                L&apos;espace de politique économique s&apos;améliore graduellement, mais les risques
                baissiers (demande externe, prix des matières premières) justifient la prudence.
              </p>
            </li>
          </ul>
        </Bloc>
      </section>

      {/* ===== 1. Synthèse des prévisions ===== */}
      <ForecastSummary profile={profile} />

      {/* ===== 2. Scénarios ===== */}
      <Bloc titre="2. Analyse de scénarios" sousTitre="Sensibilités exprimées en points de croissance">
        <div className="grid grid-cols-2 gap-px border-t border-border bg-border xl:grid-cols-4 [&>*]:bg-card">
          {buildScenarioCards(profile).map((scenario) => (
            <div key={scenario.name} className="px-4 py-3">
              <h3 className="text-sm font-semibold text-foreground">
                {NOM_SCENARIO[scenario.name] ?? scenario.name}
              </h3>
              <p className="mt-0.5 text-xl font-semibold tabular-nums text-foreground">
                {nombreFr(scenario.growth, 1)}
                <span className="ml-0.5 text-xs font-normal text-muted-foreground">% de croissance</span>
              </p>
              <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                Inflation {pourcentFr(scenario.inflation)} · probabilité {pourcentFr(scenario.probability, 0)}
              </p>
              <p className="mt-1.5 text-xs leading-snug text-muted-foreground">{scenario.narrative}</p>
            </div>
          ))}
        </div>

        <div className="border-t border-border px-4 py-3">
          <h3 className="text-sm font-semibold text-foreground">Facteurs de scénario</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">Effet de chaque facteur sur la croissance, en points</p>
        </div>
        <div className={cn("hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground", COLONNES_FACTEURS)}>
          <span>Facteur</span>
          <span className="text-right">Baissier</span>
          <span className="text-right">Central</span>
          <span className="text-right">Haussier</span>
        </div>
        <ul className="divide-y divide-border border-t border-border sm:border-t-0">
          {buildScenarioDrivers(profile).map((row) => (
            <li key={row.label} className="px-4 py-2">
              {/* Écran moyen et large : une ligne de tableau */}
              <div className={cn("hidden", COLONNES_FACTEURS)}>
                <span className="min-w-0 text-sm text-foreground">{row.label}</span>
                <span className="text-right"><Variation valeur={row.down} unite="pt" /></span>
                <span className="text-right text-xs tabular-nums text-muted-foreground">0,00 pt</span>
                <span className="text-right"><Variation valeur={row.up} unite="pt" /></span>
              </div>
              {/* Téléphone : le facteur, puis ses trois effets */}
              <div className="sm:hidden">
                <p className="text-sm text-foreground">{row.label}</p>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    Baissier <Variation valeur={row.down} unite="pt" />
                  </span>
                  <span className="tabular-nums">Central 0,00 pt</span>
                  <span className="inline-flex items-center gap-1">
                    Haussier <Variation valeur={row.up} unite="pt" />
                  </span>
                </p>
              </div>
            </li>
          ))}
        </ul>
      </Bloc>

      {/* ===== 3. Cascade de révision ===== */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Bloc
          titre="3. Cascade de révision"
          sousTitre={`Décomposition de la révision entre le ${libelleCompare} et le ${libelleCourant}`}
        >
          <div className="border-t border-border px-4 py-3">
            <RevisionWaterfall profile={profile} />
          </div>
        </Bloc>

        <Bloc titre="Résumé de la révision">
          <ul className="divide-y divide-border border-t border-border">
            {buildRevisionSummary(profile).map((item) => (
              <li key={item} className="px-4 py-2.5 text-sm leading-relaxed text-muted-foreground">
                {item}
              </li>
            ))}
          </ul>
          {/* Note a plat en pied de bloc, comme les autres onglets : l'encadre
              colore faisait une carte dans la carte. */}
          <ARetenir>
            La révision nette reste inférieure à l&apos;erreur moyenne historique du modèle (
            {nombreFr(performance.mae, 2)}&nbsp;pt) : elle ne change pas l&apos;orientation.
          </ARetenir>
        </Bloc>
      </section>

      {/* ===== 4 + 5. Entrées du modèle et contributions ===== */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Bloc titre="4. Entrées clés du modèle" sousTitre="Hypothèses exogènes et leur révision">
          {/* Colonne étroite en grand écran : la liste garde sa forme en deux
              lignes au lieu de serrer quatre colonnes dans un tiers de page. */}
          <ListeHypotheses rows={hypotheses} enTete="Entrée" compacte />
        </Bloc>

        <Bloc
          titre="5. Contributions à la croissance"
          sousTitre={`Croissance de ${pourcentFr(round1(metrics.growth + 0.3))}, contributions en points`}
        >
          <DriverContributions profile={profile} />
        </Bloc>

        <Bloc titre="Notes sur le modèle">
          <p className="border-t border-border px-4 py-3 text-sm leading-relaxed text-muted-foreground">
            Le modèle relie conditions externes, politiques domestiques et moteurs structurels pour
            projeter les résultats. Les contributions ci-contre somment à la croissance centrale ;
            les écarts de millésime se lisent dans la cascade de révision.
          </p>
          <ul className="divide-y divide-border border-t border-border text-sm text-muted-foreground">
            <li className="px-4 py-2">Couverture des prévisions : 2023 à 2027.</li>
            <li className="px-4 py-2">Données macro jusqu&apos;à {moisAnnee(regime.period)}.</li>
            <li className="px-4 py-2">
              {vintages.length} millésime{vintages.length > 1 ? "s" : ""} conservé
              {vintages.length > 1 ? "s" : ""} pour la dernière période.
            </li>
          </ul>
        </Bloc>
      </section>

      {/* ===== 6 + 7. Prévisions budgétaires et extérieures ===== */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Bloc titre="6. Prévisions budgétaires" sousTitre="En points de PIB · p : prévision">
          <ForecastGrid rows={buildFiscalForecasts(profile)} />
        </Bloc>

        <Bloc
          titre="7. Prévisions extérieures"
          sousTitre="En points de PIB, réserves en mois d'importations · p : prévision"
        >
          <ForecastGrid rows={buildExternalForecasts(profile)} />
        </Bloc>
      </section>

      {/* ===== 8 + 9. Incertitude ===== */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Bloc titre="8. Bandes de confiance" sousTitre="Éventail 40 / 60 / 80 % autour du scénario central">
          <div className="border-t border-border px-4 py-3">
            <ConfidenceFan profile={profile} />
          </div>
        </Bloc>

        <Bloc titre="9. Distribution des prévisions" sousTitre="10 000 tirages, croissance 2026">
          <div className="border-t border-border px-4 py-3">
            <Distribution profile={profile} />
          </div>
        </Bloc>
      </section>

      {/* ===== 10 + 11. Performance et méthodologie ===== */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Bloc titre="10. Performance du modèle" sousTitre="Erreurs en points de croissance">
          <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_5rem] items-center gap-3 border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium leading-tight text-muted-foreground">
            <span>Mesure</span>
            <span className="text-right">Historique</span>
            <span className="text-right">Hors échantillon</span>
          </div>
          <ul className="divide-y divide-border">
            {[
              ["Erreur quadratique moyenne (pt)", nombreFr(performance.rmse, 2), nombreFr(performance.rmse * 1.18, 2)],
              ["Erreur absolue moyenne (pt)", nombreFr(performance.mae, 2), nombreFr(performance.mae * 1.15, 2)],
              ["Sens correctement prévu", pourcentFr(performance.direction, 0), pourcentFr(Math.round(performance.direction * 0.94), 0)],
              ["Biais (pt)", nombreFr(performance.bias, 2), nombreFr(performance.bias * 1.3, 2)],
            ].map(([label, backtest, out]) => (
              <li key={label} className="grid grid-cols-[minmax(0,1fr)_4.5rem_5rem] items-center gap-3 px-4 py-2 text-sm">
                <span className="min-w-0 text-foreground">{label}</span>
                <span className="text-right font-medium tabular-nums text-foreground">{backtest}</span>
                <span className="text-right tabular-nums text-muted-foreground">{out}</span>
              </li>
            ))}
          </ul>
        </Bloc>

        <Bloc titre="11. Notes de méthode">
          <dl className="divide-y divide-border border-t border-border text-sm">
            {[
              ["Type de modèle", "Nowcast et projection à facteurs, révisés à chaque millésime"],
              ["Couverture", `${nomPays(country.code, country.name)} · 4 séries au catalogue`],
              ["Fréquence de révision", "Mensuelle, alignée sur les publications source"],
              ["Horizon", "3 ans (2025 à 2027)"],
              ["Millésimes conservés", `${vintages.length} pour la dernière période`],
            ].map(([label, value]) => (
              <div key={label} className="flex items-start justify-between gap-4 px-4 py-2">
                <dt className="shrink-0 text-muted-foreground">{label}</dt>
                <dd className="text-right font-medium text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
        </Bloc>
      </section>
    </div>
  );
}

/* =========================================================================
 * Briques de mise en page
 * ========================================================================= */

function Bloc({
  titre,
  sousTitre,
  action,
  children,
  className,
}: {
  titre: string;
  sousTitre?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("card-surface overflow-hidden", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground">{titre}</h2>
          {sousTitre && <p className="mt-0.5 text-xs text-muted-foreground">{sousTitre}</p>}
        </div>
        {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
      </div>
      {children}
    </section>
  );
}

function Chiffre({
  label,
  valeur,
  suffixe,
  children,
}: {
  label: string;
  valeur: ReactNode;
  suffixe?: string;
  children?: ReactNode;
}) {
  return (
    <div className="px-4 py-3">
      <p className="text-xs leading-snug text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-xl font-semibold tabular-nums text-foreground">
        {valeur}
        {suffixe && <span className="ml-0.5 text-xs font-normal text-muted-foreground">{suffixe}</span>}
      </p>
      {children}
    </div>
  );
}

/**
 * Pastille de variation, verte si la nouvelle est bonne, rouge sinon. La
 * polarité est explicite : un taux directeur revu en hausse n'est pas une
 * bonne nouvelle, la pastille ne peut pas le déduire du seul signe.
 */
function Variation({
  valeur,
  polarite = "higherBetter",
  unite,
  decimales = 2,
}: {
  valeur: number;
  polarite?: "higherBetter" | "lowerBetter";
  /** « pt » passe au pluriel à partir de deux. */
  unite?: string;
  decimales?: number;
}) {
  const nul = Math.abs(valeur) < 0.5 / 10 ** decimales;
  const favorable = polarite === "higherBetter" ? valeur > 0 : valeur < 0;
  const mot = unite === "pt" && Math.abs(valeur) >= 2 ? "pts" : unite;
  return (
    <span
      className={cn(
        "inline-block whitespace-nowrap rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums",
        nul
          ? "bg-muted text-muted-foreground"
          : favorable
            ? "bg-green-500/10 text-green-700 dark:text-green-400"
            : "bg-red-500/10 text-red-700 dark:text-red-400"
      )}
    >
      {nul ? nombreFr(0, decimales) : nombreFr(valeur, decimales, true)}
      {mot && ` ${mot}`}
    </span>
  );
}

/** Grille des facteurs de scénario (écran moyen et large). */
const COLONNES_FACTEURS =
  "sm:grid sm:grid-cols-[minmax(0,1fr)_6rem_5rem_6rem] sm:items-center sm:gap-4";

/** Grille des hypothèses (écran moyen et large). */
const COLONNES_HYPOTHESES =
  "sm:grid sm:grid-cols-[minmax(0,1fr)_7rem_7rem_6rem] sm:items-center sm:gap-4";

/**
 * Hypothèses du millésime. Au téléphone — et partout en version `compacte`,
 * pour la colonne étroite des entrées du modèle — chaque ligne tient sur deux
 * lignes : l'intitulé et sa révision, puis les deux années.
 */
function ListeHypotheses({
  rows,
  enTete,
  compacte = false,
}: {
  rows: ReturnType<typeof buildAssumptions>;
  enTete: string;
  compacte?: boolean;
}) {
  return (
    <>
      {!compacte && (
        <div className={cn("hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground", COLONNES_HYPOTHESES)}>
          <span>{enTete}</span>
          <span className="text-right">2026p</span>
          <span className="text-right">2027p</span>
          <span className="text-right">Révision</span>
        </div>
      )}
      <ul className={cn("divide-y divide-border border-t border-border", !compacte && "sm:border-t-0")}>
        {rows.map((row) => (
          <li key={row.label} className="px-4 py-2">
            {!compacte && (
              <div className={cn("hidden text-sm", COLONNES_HYPOTHESES)}>
                <span className="min-w-0 text-foreground">{row.label}</span>
                <span className="text-right tabular-nums text-foreground">{row.y2026}</span>
                <span className="text-right tabular-nums text-muted-foreground">{row.y2027}</span>
                <span className="text-right">
                  <Variation valeur={row.change} polarite={row.polarity} />
                </span>
              </div>
            )}
            <div className={cn(!compacte && "sm:hidden")}>
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0 text-sm text-foreground">{row.label}</span>
                <span className="shrink-0" title="Révision">
                  <Variation valeur={row.change} polarite={row.polarity} />
                </span>
              </div>
              <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                2026p : <span className="text-foreground">{row.y2026}</span> · 2027p : {row.y2027}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/* =========================================================================
 * Synthèse des prévisions — graphe + table par métrique
 * ========================================================================= */

function ForecastSummary({ profile }: { profile: CountryProfile }) {
  const [metric, setMetric] = useState(profile.forecastRows[0]?.indicator ?? "");
  // L'état survit à un changement de pays. Si la métrique choisie n'existe
  // plus, on revient à la première, et le sélecteur l'affiche aussi : la
  // courbe et son intitulé parlent toujours de la même série.
  const choisie = profile.forecastRows.some((r) => r.indicator === metric)
    ? metric
    : profile.forecastRows[0]?.indicator ?? "";
  const row = profile.forecastRows.find((r) => r.indicator === choisie);

  if (!row) {
    return (
      <Bloc titre="1. Synthèse des prévisions">
        <p className="border-t border-border px-4 py-6 text-sm text-muted-foreground">
          Aucune prévision n&apos;est disponible pour ce pays.
        </p>
      </Bloc>
    );
  }

  const years = ["2023", "2024", "2025F", "2026F", "2027F"];
  const sig = [row.a2023, row.a2024, row.f2025, row.f2026, row.f2027];
  // Le consensus est décalé du SIG de façon déterministe, par métrique.
  const consensus = sig.map((v, i) =>
    round1(v + (hash01(`${profile.country.code}:${row.indicator}:cons:${i}`) - 0.5) * 0.9)
  );

  return (
    <Bloc
      titre="1. Synthèse des prévisions"
      sousTitre="Trajectoire SIG comparée au consensus · p : prévision"
      action={
        <select
          value={choisie}
          onChange={(e) => setMetric(e.target.value)}
          aria-label="Indicateur projeté"
          className="h-8 max-w-[15rem] rounded-md border border-border bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        >
          {profile.forecastRows.map((r) => (
            <option key={r.indicator} value={r.indicator}>
              {libelleIndicateur(r.indicator)}
            </option>
          ))}
        </select>
      }
    >
      <div className="grid grid-cols-1 border-t border-border xl:grid-cols-5">
        <div className="px-4 py-3 xl:col-span-3">
          <LineChart years={years} sig={sig} consensus={consensus} label={libelleIndicateur(row.indicator)} />
        </div>

        <div className="border-t border-border xl:col-span-2 xl:border-l xl:border-t-0">
          {/* La dernière colonne est l'écart SIG moins consensus : c'est ce que
              le calcul a toujours donné. Elle était intitulée « vs millésime »,
              ce qui faisait lire une révision là où il y a un écart de vues. */}
          <div className="grid grid-cols-[minmax(0,1fr)_3.5rem_4.75rem_4.75rem] items-center gap-3 border-b border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground">
            <span>Année</span>
            <span className="text-right">SIG</span>
            <span className="text-right">Consensus</span>
            <span className="text-right">Écart</span>
          </div>
          <ul className="divide-y divide-border">
            {years.map((year, i) => (
              <li
                key={year}
                className="grid grid-cols-[minmax(0,1fr)_3.5rem_4.75rem_4.75rem] items-center gap-3 px-4 py-2 text-sm"
              >
                <span className="text-foreground">{annee(year)}</span>
                <span className="text-right font-semibold tabular-nums text-foreground">{nombreFr(sig[i], 1)}</span>
                <span className="text-right tabular-nums text-muted-foreground">{nombreFr(consensus[i], 1)}</span>
                <span className="text-right">
                  <Variation valeur={round2(sig[i] - consensus[i])} polarite={row.polarity} unite="pt" />
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Bloc>
  );
}

function LineChart({
  years,
  sig,
  consensus,
  label,
}: {
  years: string[];
  sig: number[];
  consensus: number[];
  label: string;
}) {
  const width = 380;
  const height = 190;
  const pad = { top: 18, right: 12, bottom: 26, left: 34 };
  const all = [...sig, ...consensus];
  const min = Math.min(...all) - 0.8;
  const max = Math.max(...all) + 0.8;
  const range = max - min || 1;

  const x = (i: number) => pad.left + (i / (years.length - 1)) * (width - pad.left - pad.right);
  const y = (v: number) => pad.top + ((max - v) / range) * (height - pad.top - pad.bottom);
  const toPoints = (series: number[]) => series.map((v, i) => `${x(i)},${y(v)}`).join(" ");

  // Les deux dernières années sont des prévisions : zone grisée, comme la maquette.
  const forecastStart = x(years.findIndex((yr) => yr.endsWith("F")));

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label={`${label} : SIG et consensus`}>
      <rect
        x={forecastStart}
        y={pad.top}
        width={width - pad.right - forecastStart}
        height={height - pad.top - pad.bottom}
        className="fill-muted/50"
      />
      {[0, 1, 2, 3].map((g) => {
        const gy = pad.top + (g / 3) * (height - pad.top - pad.bottom);
        return (
          <g key={g}>
            <line x1={pad.left} x2={width - pad.right} y1={gy} y2={gy} className="stroke-border" strokeDasharray="3 3" />
            <text x={pad.left - 6} y={gy + 3} textAnchor="end" fontSize="9" className="fill-muted-foreground">
              {nombreFr(max - (g / 3) * range, 1)}
            </text>
          </g>
        );
      })}

      <polyline points={toPoints(consensus)} fill="none" stroke="#94A3B8" strokeWidth={2} strokeDasharray="4 3" />
      <polyline points={toPoints(sig)} fill="none" stroke="#2563EB" strokeWidth={2.2} strokeLinejoin="round" />
      {sig.map((v, i) => (
        <circle key={years[i]} cx={x(i)} cy={y(v)} r={2.8} fill="#2563EB" />
      ))}

      {years.map((year, i) => (
        <text key={year} x={x(i)} y={height - 8} textAnchor="middle" fontSize="8.5" className="fill-muted-foreground">
          {annee(year)}
        </text>
      ))}

      <g transform={`translate(${pad.left}, ${pad.top - 7})`}>
        <circle cx={4} cy={0} r={3} fill="#2563EB" />
        <text x={12} y={3} fontSize="9" className="fill-muted-foreground">SIG</text>
        <line x1={38} y1={0} x2={52} y2={0} stroke="#94A3B8" strokeWidth={2} strokeDasharray="4 3" />
        <text x={58} y={3} fontSize="9" className="fill-muted-foreground">Consensus</text>
      </g>
    </svg>
  );
}

/* =========================================================================
 * Incertitude
 * ========================================================================= */

function ConfidenceFan({ profile }: { profile: CountryProfile }) {
  const width = 360;
  const height = 180;
  const pad = { top: 14, right: 12, bottom: 24, left: 32 };
  const years = ["2025F", "2026F", "2027F"];
  const central = years.map((yr, i) =>
    round1(profile.metrics.growth + 0.2 * i + (hash01(`${profile.country.code}:fan:${yr}`) - 0.5) * 0.4)
  );

  // L'incertitude s'élargit avec l'horizon : 0,6 / 1,2 / 1,8 point à 80%.
  const bands = [
    { level: "80 %", spread: [0.6, 1.2, 1.8], opacity: 0.12 },
    { level: "60 %", spread: [0.4, 0.8, 1.2], opacity: 0.18 },
    { level: "40 %", spread: [0.22, 0.45, 0.7], opacity: 0.26 },
  ];

  const min = Math.min(...central.map((v, i) => v - bands[0].spread[i])) - 0.4;
  const max = Math.max(...central.map((v, i) => v + bands[0].spread[i])) + 0.4;
  const range = max - min || 1;
  const x = (i: number) => pad.left + (i / (years.length - 1)) * (width - pad.left - pad.right);
  const y = (v: number) => pad.top + ((max - v) / range) * (height - pad.top - pad.bottom);

  return (
    <>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Éventail de confiance des prévisions de croissance">
        {bands.map((band) => {
          const upper = central.map((v, i) => `${x(i)},${y(v + band.spread[i])}`);
          const lower = central
            .map((v, i) => `${x(i)},${y(v - band.spread[i])}`)
            .reverse();
          return (
            <polygon
              key={band.level}
              points={[...upper, ...lower].join(" ")}
              fill="#2563EB"
              opacity={band.opacity}
            />
          );
        })}
        <polyline points={central.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke="#2563EB" strokeWidth={2.2} />
        {central.map((v, i) => (
          <circle key={years[i]} cx={x(i)} cy={y(v)} r={3} fill="#2563EB" />
        ))}
        {years.map((year, i) => (
          <text key={year} x={x(i)} y={height - 8} textAnchor="middle" fontSize="9" className="fill-muted-foreground">
            {annee(year)}
          </text>
        ))}
        {[0, 1, 2].map((g) => {
          const gy = pad.top + (g / 2) * (height - pad.top - pad.bottom);
          return (
            <text key={g} x={pad.left - 6} y={gy + 3} textAnchor="end" fontSize="9" className="fill-muted-foreground">
              {nombreFr(max - (g / 2) * range, 1)}
            </text>
          );
        })}
      </svg>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {bands.map((band) => (
          <li key={band.level} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: "#2563EB", opacity: band.opacity * 3 }} />
            Intervalle à {band.level}
          </li>
        ))}
      </ul>
    </>
  );
}

function Distribution({ profile }: { profile: CountryProfile }) {
  const center = profile.metrics.growth + 0.3;
  // Cloche discrète centrée sur la prévision, avec un léger biais déterministe.
  const skew = (hash01(`${profile.country.code}:skew`) - 0.5) * 0.6;
  const bins = Array.from({ length: 11 }, (_, i) => {
    const offset = (i - 5) * 0.4;
    const value = round1(center + offset + skew);
    const weight = Math.exp(-((offset - skew) ** 2) / 0.9);
    return { value, count: Math.round(weight * 2400) };
  });
  const maxCount = Math.max(...bins.map((b) => b.count));

  const p10 = round1(center - 1.3);
  const p50 = round1(center);
  const p90 = round1(center + 1.4);

  return (
    <>
      <div className="flex h-36 items-end gap-1">
        {bins.map((bin) => (
          <div key={bin.value} className="flex h-full min-w-0 flex-1 flex-col justify-end">
            <div
              className="rounded-t-sm bg-primary/70"
              style={{ height: `${(bin.count / maxCount) * 100}%` }}
              title={`${pourcentFr(bin.value)} · ${bin.count.toLocaleString("fr-FR")} tirages`}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs tabular-nums text-muted-foreground">
        <span>{pourcentFr(bins[0].value)}</span>
        <span>{pourcentFr(bins[bins.length - 1].value)}</span>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-border bg-border text-center [&>*]:bg-card">
        {(
          [
            ["P10", "bas", p10],
            ["P50", "médiane", p50],
            ["P90", "haut", p90],
          ] as [string, string, number][]
        ).map(([label, sens, value]) => (
          <div key={label} className="px-2 py-2">
            <dt className="text-xs text-muted-foreground">
              {label} · {sens}
            </dt>
            <dd className="text-sm font-semibold tabular-nums text-foreground">{pourcentFr(value)}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

/* =========================================================================
 * Contenus dérivés
 * ========================================================================= */

function buildAssumptions(profile: CountryProfile) {
  const { country, metrics } = profile;
  const j = (key: string, amp: number) => round2((hash01(`${country.code}:${key}`) - 0.5) * amp);

  return [
    {
      label: "Brent (USD le baril)",
      y2026: nombreFr(78 + j("brent", 8), 0),
      y2027: nombreFr(80 + j("brent27", 8), 0),
      change: j("brentrev", 3),
      polarity: "higherBetter" as const,
    },
    {
      label: "Croissance mondiale (%)",
      y2026: nombreFr(3.1 + j("world", 0.5), 1),
      y2027: nombreFr(3.2 + j("world27", 0.5), 1),
      change: j("worldrev", 0.4),
      polarity: "higherBetter" as const,
    },
    {
      label: "Taux directeur (%)",
      y2026: nombreFr(round1(metrics.policyRate - 0.25), 2),
      y2027: nombreFr(round1(metrics.policyRate - 0.5), 2),
      change: j("raterev", 0.5),
      polarity: "lowerBetter" as const,
    },
    {
      label: `Taux de change (${country.currency ?? "n.d."})`,
      y2026: country.currency === "XOF" ? "655,96 (fixe)" : `${nombreFr(1 + j("fx", 0.3), 2)} (indice)`,
      y2027: country.currency === "XOF" ? "655,96 (fixe)" : `${nombreFr(1 + j("fx27", 0.3), 2)} (indice)`,
      change: country.currency === "XOF" ? 0 : j("fxrev", 0.6),
      polarity: "higherBetter" as const,
    },
    {
      label: "Prix de la matière première clé",
      y2026: `${nombreFr(100 + j("commo", 22), 0)} (indice)`,
      y2027: `${nombreFr(103 + j("commo27", 22), 0)} (indice)`,
      change: j("commorev", 4),
      polarity: "higherBetter" as const,
    },
  ];
}

function buildScenarioCards(profile: CountryProfile) {
  const { metrics, rating } = profile;
  const base = round1(metrics.growth + 0.3);
  const infl = round1(metrics.inflation - 0.2);
  const tilt = rating.outlook === "Positive" ? 1 : rating.outlook === "Negative" ? -1 : 0;

  return [
    {
      name: "Upside",
      growth: round1(base + 1.1),
      inflation: round1(infl + 0.3),
      probability: 20 + tilt * 5,
      narrative: "Demande externe soutenue et investissements avancés plus vite que prévu.",
    },
    {
      name: "Base",
      growth: base,
      inflation: infl,
      probability: 54,
      narrative: "Poursuite du régime courant, politique économique inchangée.",
    },
    {
      name: "Downside",
      growth: round1(base - 1.3),
      inflation: round1(infl + 0.9),
      probability: 19 - tilt * 3,
      narrative: "Resserrement des conditions financières et repli des termes de l'échange.",
    },
    {
      name: "Stress",
      growth: round1(base - 2.8),
      inflation: round1(infl + 2.2),
      probability: 7 - tilt * 2,
      narrative: "Choc combiné : perte d'accès au marché et choc d'offre.",
    },
  ];
}

function buildScenarioDrivers(profile: CountryProfile) {
  const j = (key: string, amp: number) => round2((hash01(`${profile.country.code}:${key}`) - 0.5) * amp);
  return [
    { label: "Demande externe", down: -0.6 + j("d1", 0.3), up: 0.5 + j("u1", 0.3) },
    { label: "Termes de l'échange", down: -0.45 + j("d2", 0.3), up: 0.4 + j("u2", 0.3) },
    { label: "Conditions financières", down: -0.5 + j("d3", 0.3), up: 0.3 + j("u3", 0.2) },
    { label: "Investissement public", down: -0.3 + j("d4", 0.2), up: 0.45 + j("u4", 0.3) },
    { label: "Récoltes / production sectorielle", down: -0.4 + j("d5", 0.3), up: 0.35 + j("u5", 0.3) },
  ];
}

function RevisionWaterfall({ profile }: { profile: CountryProfile }) {
  const j = (key: string, amp: number) => round2((hash01(`${profile.country.code}:rev:${key}`) - 0.5) * amp);
  const steps = [
    { label: "Données révisées", value: j("data", 0.4) },
    { label: "Hypothèses externes", value: j("assump", 0.5) },
    { label: "Politique économique", value: j("policy", 0.3) },
    { label: "Changement de modèle", value: j("model", 0.2) },
  ];
  const start = round2(profile.metrics.growth + 0.3 - steps.reduce((s, x) => s + x.value, 0));

  return (
    <Waterfall
      start={{ label: "Millésime précédent", value: start }}
      steps={steps}
      end={{ label: "Millésime courant", value: round2(profile.metrics.growth + 0.3) }}
      unit={" pt"}
      height={190}
    />
  );
}

function buildRevisionSummary(profile: CountryProfile): string[] {
  const { regime, rating, metrics } = profile;
  const perspective = PERSPECTIVE[rating.outlook]?.mot ?? rating.outlook;
  return [
    `Croissance 2026 portée à ${pourcentFr(round1(metrics.growth + 0.3))} : la révision vient d'abord des données publiées depuis le millésime précédent.`,
    `Inflation ramenée à ${pourcentFr(round1(metrics.inflation - 0.2))}, cohérente avec une politique ${politique(regime.policyStance)}.`,
    `Perspective de notation inchangée (${perspective.toLowerCase()}) : la révision reste dans la marge d'erreur du modèle.`,
  ];
}

/**
 * Contributions a la croissance, en points.
 *
 * Elles **somment a la croissance centrale** : une decomposition dont le total
 * ne retombe pas sur le chiffre affiche juste au-dessus ne serait pas lisible.
 */
function DriverContributions({ profile }: { profile: CountryProfile }) {
  const total = round1(profile.metrics.growth + 0.3);
  const shares = [
    { label: "Consommation", share: 0.5, color: "#2563EB" },
    { label: "Investissement", share: 0.22, color: "#059669" },
    { label: "Dépense publique", share: 0.07, color: "#7C3AED" },
    { label: "Exportations nettes", share: 0.17, color: "#D97706" },
    { label: "Stocks et autres", share: 0.04, color: "#94A3B8" },
  ];
  const values = shares.map((item) => ({
    ...item,
    value: Math.round(item.share * total * 10) / 10,
  }));
  const max = Math.max(...values.map((v) => Math.abs(v.value)), 0.1);

  return (
    <>
      <ul className="space-y-2.5 border-t border-border px-4 py-3">
        {values.map((item) => (
          <li key={item.label}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
              <span className="text-foreground">{item.label}</span>
              {/* Le signe suit la valeur : une croissance négative donne des
                  contributions négatives, qu'un « + » fixe aurait écrites « +-0.3 ». */}
              <span className="font-medium tabular-nums text-foreground">{nombreFr(item.value, 1, true)}</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full"
                style={{ width: `${(Math.abs(item.value) / max) * 100}%`, backgroundColor: item.color }}
              />
            </div>
          </li>
        ))}
      </ul>
      <p className="flex items-baseline justify-between border-t border-border px-4 py-2.5 text-sm">
        <span className="font-semibold text-foreground">Total</span>
        <span className="text-lg font-semibold tabular-nums text-foreground">{pourcentFr(total)}</span>
      </p>
    </>
  );
}

interface ForecastGridRow {
  label: string;
  values: number[];
}

/** Colonnes partagées par l'en-tête et les lignes : poste, puis quatre années. */
const COLONNES_GRILLE = "grid grid-cols-[minmax(0,1fr)_repeat(4,2.75rem)] items-center gap-2 xl:grid-cols-[minmax(0,1fr)_repeat(4,3.5rem)] xl:gap-3";

/**
 * Table annuelle 2024 a 2027p, partagee par les sections 6 et 7. Quatre
 * nombres courts tiennent sur un telephone a cote de l'intitule, qui passe
 * a la ligne au besoin : pas de defilement horizontal.
 */
function ForecastGrid({ rows }: { rows: ForecastGridRow[] }) {
  return (
    <>
      <div className={cn(COLONNES_GRILLE, "border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground")}>
        <span>Poste</span>
        {["2024", "2025F", "2026F", "2027F"].map((an) => (
          <span key={an} className="text-right">{annee(an)}</span>
        ))}
      </div>
      <ul className="divide-y divide-border">
        {rows.map((row) => (
          <li key={row.label} className={cn(COLONNES_GRILLE, "px-4 py-2")}>
            <span className="min-w-0 text-sm text-foreground">{row.label}</span>
            {row.values.map((value, i) => (
              <span
                key={i}
                className={cn(
                  "text-right text-sm tabular-nums",
                  i === 1 ? "font-semibold text-foreground" : "text-muted-foreground"
                )}
              >
                {nombreFr(value, 1)}
              </span>
            ))}
          </li>
        ))}
      </ul>
      <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">Source : prévisions SIG</p>
    </>
  );
}

function buildFiscalForecasts(profile: CountryProfile): ForecastGridRow[] {
  const balance = profile.metrics.fiscalBalance;
  const j = (key: string, amp: number) => round1((hash01(`${profile.country.code}:fis:${key}`) - 0.5) * amp);
  const revenue = round1(16 + j("rev", 4));
  const spending = round1(revenue - balance);
  return [
    { label: "Recettes", values: [revenue, revenue + 0.4, revenue + 0.6, revenue + 0.9] },
    { label: "Dépenses", values: [spending, spending + 0.2, spending + 0.3, spending + 0.4] },
    {
      label: "Solde primaire",
      values: [balance + 1.2, balance + 1.4, balance + 1.5, balance + 1.7],
    },
    { label: "Solde global", values: [balance, balance + 0.2, balance + 0.3, balance + 0.5] },
    {
      label: "Dette publique",
      values: [round1(55 + j("debt", 20)), round1(56 + j("debt", 20)), round1(56 + j("debt", 20)), round1(55 + j("debt", 20))],
    },
  ];
}

function buildExternalForecasts(profile: CountryProfile): ForecastGridRow[] {
  const current = profile.metrics.currentAccount;
  const j = (key: string, amp: number) => round1((hash01(`${profile.country.code}:ext:${key}`) - 0.5) * amp);
  const exports = round1(30 + j("exp", 12));
  const imports = round1(exports - current - 2);
  return [
    { label: "Compte courant", values: [current, current + 0.3, current + 0.5, current + 0.6] },
    {
      label: "Balance commerciale",
      values: [current + 2, current + 2.2, current + 2.4, current + 2.5],
    },
    { label: "Exportations", values: [exports, exports + 0.8, exports + 1.2, exports + 1.6] },
    { label: "Importations", values: [imports, imports + 0.6, imports + 0.9, imports + 1.2] },
    {
      label: "Réserves (mois d'import.)",
      values: [round1(3.5 + j("res", 2)), round1(3.6 + j("res", 2)), round1(3.8 + j("res", 2)), round1(4 + j("res", 2))],
    },
  ];
}

/**
 * Quatre enseignements, deduits des metriques et de la notation. Les mots
 * anglais du contrat (regime, dynamique, perspective) sont traduits ici, a
 * l'affichage : la phrase les citait tels quels (« momentum improving »).
 */
function buildTakeaways(profile: CountryProfile) {
  const { metrics, rating, regime } = profile;
  const dynamique = DYNAMIQUE[regime.momentum]?.mot ?? regime.momentum;
  const perspective = PERSPECTIVE[rating.outlook]?.mot ?? rating.outlook;
  return [
    {
      title: "Perspective de croissance",
      text: `Croissance projetée à ${pourcentFr(round1(metrics.growth + 0.3))}, régime ${libelleRegime(regime.regime).toLowerCase()}, dynamique ${dynamique.toLowerCase()}.`,
    },
    {
      title: "Convergence de l'inflation",
      text: `Inflation ramenée à ${pourcentFr(round1(metrics.inflation - 0.2))}, politique ${politique(regime.policyStance)}.`,
    },
    {
      title: "Consolidation budgétaire",
      text: `Solde à ${pourcentFr(metrics.fiscalBalance)} du PIB ; ${rating.upgradeTriggers[0] ?? "trajectoire à confirmer"}.`,
    },
    {
      title: "Position extérieure",
      text: `Compte courant à ${pourcentFr(metrics.currentAccount)} du PIB, perspective ${perspective.toLowerCase()}.`,
    },
  ];
}

function buildPerformance(profile: CountryProfile) {
  const { country, regime } = profile;
  // Un régime instable se prévoit moins bien : l'erreur suit le score de risque.
  const noise = regime.riskScore / 100;
  return {
    rmse: round2(0.55 + noise * 0.9 + (hash01(`${country.code}:rmse`) - 0.5) * 0.2),
    mae: round2(0.4 + noise * 0.7 + (hash01(`${country.code}:mae`) - 0.5) * 0.15),
    direction: Math.round(82 - noise * 22),
    bias: round2((hash01(`${country.code}:bias`) - 0.5) * 0.5),
  };
}
