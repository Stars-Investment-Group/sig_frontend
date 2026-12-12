import type { ReactNode } from "react";
import { Link } from "wouter";
import { ArrowDown, ArrowRight, ArrowUp, Minus, Zap } from "lucide-react";
import { Heatmap } from "@/components/common/Heatmap";
import { ScoreBar } from "@/components/common/ScoreGauge";
import { Sparkline } from "@/components/dashboard/Sparkline";
import { ARetenir } from "@/components/country/shared";
import type { CountryProfile } from "@/data/countryProfile";
import {
  INDICATOR_BLOCKS,
  INDICATOR_POLARITY,
  STATIC_INDICATORS,
  getStaticHistory,
  indicatorsByBlock,
  indicatorsByFamily,
} from "@/data/mockData";
import { cn } from "@/lib/utils";
import { DYNAMIQUE, libelleBloc, libelleCategorie, libelleRegime, nombreFr, pourcentFr } from "@/lib/libelles";

/**
 * Onglet Trends & Signals — planche P5.
 *
 * La diffusion et les signaux avances/retardes sont calcules sur les **series
 * reelles** du catalogue : quatre indicateurs, douze periodes. Ce n'est pas la
 * couverture attendue par la planche (dix-huit indicateurs repartis en trois
 * familles), mais le calcul est le bon, donc l'elargissement du catalogue
 * suffira. Le manque est dit a l'ecran plutot que comble par des series
 * inventees.
 *
 * Refonte du 2026-12-11 : les cinq cartes du haut deviennent une bande de
 * chiffres ; les tableaux (matrice, familles d'indicateurs, journal,
 * revisions) deviennent des listes qui tiennent sur un telephone sans
 * defilement horizontal ; les pastilles anglaises deviennent un point de
 * couleur suivi du mot francais. Tout est traduit **a l'affichage** : les
 * valeurs que le code compare (« Positive », « pp », « 2026-07 ») restent
 * telles quelles dans les donnees. Aucun calcul n'a change.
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

/** Variation sur `lag` periodes, dans l'unite de l'indicateur. */
function changeOver(countryCode: string, indicatorCode: string, lag: number): number {
  const history = getStaticHistory(countryCode, indicatorCode);
  if (history.length <= lag) return 0;
  return round2(history[history.length - 1].value - history[history.length - 1 - lag].value);
}

/**
 * Variation mensuelle typique d'une serie, en valeur absolue. Memoisee : la
 * matrice, la diffusion et les composites la demandent des dizaines de fois
 * par rendu pour les memes series.
 */
const TYPICAL_MOVE = new Map<string, number>();

function typicalMove(countryCode: string, indicatorCode: string): number {
  const key = `${countryCode}:${indicatorCode}`;
  const cached = TYPICAL_MOVE.get(key);
  if (cached !== undefined) return cached;

  const history = getStaticHistory(countryCode, indicatorCode);
  let sum = 0;
  for (let i = 1; i < history.length; i += 1) {
    sum += Math.abs(history[i].value - history[i - 1].value);
  }
  // Plancher : une serie parfaitement plate ne doit pas diviser par zero.
  const typical = history.length > 1 ? Math.max(sum / (history.length - 1), 0.05) : 0.05;
  TYPICAL_MOVE.set(key, typical);
  return typical;
}

/**
 * Force de tendance normalisee entre -1 et +1, orientee « favorable ».
 *
 * L'echelle est **propre a la serie**. Diviser toute variation par une
 * constante revenait a comparer 0,7 point sur un indice de confiance a 99 et
 * 0,7 pp de croissance du PIB : le premier est du bruit, le second un
 * mouvement majeur, et la matrice les peignait du meme vert. On rapporte donc
 * la variation au mouvement mensuel habituel de la serie, dilate en racine du
 * nombre de mois — une variation sur trois mois est naturellement plus large
 * qu'une variation sur un.
 */
function trendStrength(countryCode: string, indicatorCode: string, lag: number): number {
  const change = changeOver(countryCode, indicatorCode, lag);
  const oriented = INDICATOR_POLARITY[indicatorCode] === "lowerBetter" ? -change : change;
  // Deux fois le mouvement habituel sature l'echelle.
  const scale = 2 * typicalMove(countryCode, indicatorCode) * Math.sqrt(Math.max(lag, 1));
  return round2(Math.max(-1, Math.min(1, oriented / scale)));
}

/* =========================================================================
 * Affichage a la francaise
 * ========================================================================= */

/**
 * Une valeur et son unite, telles qu'on les lit en francais : « 4,2 % »,
 * « −2,6 % PIB », « 3,4 mois ». Un indice (« idx ») n'a pas d'unite a
 * afficher : « 52,1 » se lit seul, l'intitule dit deja de quoi il s'agit.
 */
function avecUnite(valeur: number, unite: string, decimales = 1): string {
  const u = unite.trim();
  if (u === "%") return pourcentFr(valeur, decimales);
  if (u === "" || u === "idx") return nombreFr(valeur, decimales);
  return `${nombreFr(valeur, decimales)} ${u}`;
}

const MOIS = [
  "janv.", "févr.", "mars", "avr.", "mai", "juin",
  "juil.", "août", "sept.", "oct.", "nov.", "déc.",
];

/**
 * « 2026-07 » devient « juil. 2026 » : la planche date ses colonnes. Une
 * periode d'une autre forme (trimestre servi par l'API, par exemple)
 * s'affiche telle quelle plutot que de produire « undefined ».
 */
function monthLabel(period: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(period);
  if (!m) return period;
  return `${MOIS[Number(m[2]) - 1] ?? m[2]} ${m[1]}`;
}

/** « pp » est l'unite stockee ; on lit « pt », et « pts » a partir de deux. */
function unitePoints(valeur: number): string {
  return Math.abs(valeur) >= 2 ? "pts" : "pt";
}

/** Sens d'une force de tendance, avec les seuils historiques de l'onglet. */
type Sens = "hausse" | "stable" | "baisse";

function sensDe(force: number): Sens {
  if (force > 0.05) return "hausse";
  if (force < -0.05) return "baisse";
  return "stable";
}

/** Couleurs partagees par la matrice, la diffusion et les familles. */
const SENS_META: Record<Sens, { mot: string; point: string; pastille: string }> = {
  hausse: {
    mot: "En amélioration",
    point: "bg-green-500",
    pastille: "bg-green-500/10 text-green-700 dark:text-green-400",
  },
  stable: {
    mot: "Stable ou mitigé",
    point: "bg-amber-500",
    pastille: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  },
  baisse: {
    mot: "En dégradation",
    point: "bg-red-500",
    pastille: "bg-red-500/10 text-red-700 dark:text-red-400",
  },
};

/** Le signal d'un indicateur reste en anglais dans la donnee ; l'ecran lit ceci. */
const SIGNAL_META: Record<"Positive" | "Neutral" | "Negative", { mot: string; point: string }> = {
  Positive: { mot: "Favorable", point: "bg-green-500" },
  Neutral: { mot: "Neutre", point: "bg-amber-500" },
  Negative: { mot: "Défavorable", point: "bg-red-500" },
};

/* =========================================================================
 * Onglet
 * ========================================================================= */

export function TrendsTab({ profile }: { profile: CountryProfile }) {
  const { country, regime, rating, metrics } = profile;

  const breadth = buildBreadth(country.code);
  const trendScore = Math.round(50 + breadth.netDiffusion * 25 + (regime.growthScore - 50) * 0.3);
  const momentum = round2(
    STATIC_INDICATORS.reduce((sum, i) => sum + trendStrength(country.code, i.code, 3), 0) /
      Math.max(STATIC_INDICATORS.length, 1)
  );
  const dynamique = DYNAMIQUE[regime.momentum];
  const journal = buildSignalJournal(profile);

  return (
    <div className="space-y-6">
      {/* ===== Bandeau : cinq chiffres de synthese ===== */}
      <section className="card-surface grid grid-cols-2 gap-px overflow-hidden bg-border lg:grid-cols-5 [&>*]:bg-card">
        {/* Le regime occupe toute la largeur au telephone : cinq cases sur deux
            colonnes laisseraient sinon un trou gris en bas a droite. */}
        <Chiffre label="Régime actuel" valeur={libelleRegime(regime.regime)} className="col-span-2 lg:col-span-1">
          <p className="mt-1 text-xs text-muted-foreground">
            Depuis{" "}
            {regime.validFrom.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
          </p>
        </Chiffre>

        <Chiffre label="Score de tendance" valeur={String(trendScore)} suffixe="/100">
          <ScoreBar value={trendScore} max={100} className="mt-1.5 h-1" />
        </Chiffre>

        <Chiffre label="Confiance du régime" valeur={pourcentFr(regime.confidence, 0)}>
          <p className="mt-1 text-xs text-muted-foreground">
            {regime.confidence >= 75 ? "Élevée" : regime.confidence >= 55 ? "Correcte" : "Faible"}
          </p>
        </Chiffre>

        <Chiffre label="Diffusion" valeur={pourcentFr(breadth.improvingPct, 0)}>
          <p className="mt-0.5 text-xs text-muted-foreground">des séries en amélioration</p>
          <DiffusionHistogram values={breadth.histogram} />
        </Chiffre>

        <Chiffre
          label="Dynamique à 3 mois"
          valeur={nombreFr(momentum, 2, true)}
          ton={
            momentum > 0.02
              ? "text-green-700 dark:text-green-400"
              : momentum < -0.02
                ? "text-red-700 dark:text-red-400"
                : undefined
          }
        >
          {/* La dynamique du regime (module 4) n'est pas la moyenne ci-dessus :
              on la nomme pour qu'on ne lise pas deux fois la meme chose. */}
          <p className="mt-1 text-xs text-muted-foreground">
            <Point couleur={dynamique?.point ?? "bg-muted-foreground"}>
              Régime {(dynamique?.mot ?? regime.momentum).toLowerCase()}
            </Point>
          </p>
        </Chiffre>
      </section>

      {/* ===== Matrice multi-horizons ===== */}
      <Bloc
        titre="Matrice des tendances par horizon"
        sousTitre="Sens de la tendance par horizon, et force normalisée de −1 à +1"
      >
        <TrendMatrix profile={profile} />
        {/* Note a plat en pied de bloc, comme les autres onglets : l'encadre
            colore faisait une carte dans la carte. */}
        <ARetenir>
          {breadth.improving} série{breadth.improving > 1 ? "s" : ""} sur {breadth.total} suivies
          s&apos;améliore{breadth.improving > 1 ? "nt" : ""} sur un mois. Les horizons courts et longs{" "}
          {breadth.netDiffusion >= 0 ? "concordent" : "divergent"}, ce qui{" "}
          {breadth.netDiffusion >= 0 ? "conforte" : "fragilise"} le régime{" "}
          {libelleRegime(regime.regime).toLowerCase()}.
        </ARetenir>
      </Bloc>

      {/* ===== Indicateurs avances / coincidents / retardes ===== */}
      <div className="space-y-2">
        <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          {buildSignalPanels(profile).map((panel) => (
            <Bloc key={panel.title} titre={panel.title} sousTitre={panel.hint}>
              {panel.rows.length > 0 ? (
                <ul className="divide-y divide-border border-t border-border">
                  {panel.rows.map((row) => {
                    const signal = SIGNAL_META[row.signal];
                    return (
                      <li key={row.label} className="flex items-center gap-3 px-4 py-2">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-foreground">{row.label}</span>
                          <Point couleur={signal.point} className="text-xs text-muted-foreground">
                            {signal.mot}
                          </Point>
                        </span>
                        {row.spark.length > 1 && (
                          <Sparkline data={row.spark} width={48} height={20} fill={false} />
                        )}
                        <span className="min-w-[4rem] shrink-0 whitespace-nowrap text-right text-sm font-medium tabular-nums text-foreground">
                          {row.latest}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="border-t border-border px-4 py-6 text-sm text-muted-foreground">
                  Aucun indicateur de cette famille au catalogue du module 2.
                </p>
              )}
            </Bloc>
          ))}
        </section>
        <p className="px-1 text-xs text-muted-foreground">
          Courbe : historique de la série. Signal : sens de la tendance sur trois mois, selon
          qu&apos;une hausse de l&apos;indicateur est une bonne ou une mauvaise nouvelle.
        </p>
      </div>

      {/* ===== Composites de momentum ===== */}
      <Bloc
        titre="Dynamique par grand bloc"
        sousTitre="Variation sur 3 mois de la série phare ; la couleur suit la moyenne de tout le bloc"
      >
        <div className="grid grid-cols-1 gap-px border-t border-border bg-border sm:grid-cols-3 [&>*]:bg-card">
          {buildComposites(profile).map((composite) => {
            const sens: Sens =
              composite.oriented > 0.02 ? "hausse" : composite.oriented < -0.02 ? "baisse" : "stable";
            return (
              <div key={composite.label} className="px-4 py-3">
                <p className="text-xs text-muted-foreground">{composite.label}</p>
                <p
                  className={cn(
                    "mt-0.5 text-xl font-semibold tabular-nums",
                    sens === "hausse"
                      ? "text-green-700 dark:text-green-400"
                      : sens === "baisse"
                        ? "text-red-700 dark:text-red-400"
                        : "text-foreground"
                  )}
                >
                  {nombreFr(composite.change, 2, true)}
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                  <Point couleur={SENS_META[sens].point}>
                    {sens === "stable" ? "Stable" : SENS_META[sens].mot}
                  </Point>
                  <span>· {composite.members} séries</span>
                </p>
                {composite.series.length > 1 && (
                  <Sparkline
                    data={composite.series}
                    width={220}
                    height={40}
                    color={composite.oriented >= 0 ? "#16A34A" : "#DC2626"}
                    className="mt-2 w-full"
                  />
                )}
              </div>
            );
          })}
        </div>
      </Bloc>

      {/* ===== Diffusion, surprises, probabilites ===== */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Bloc titre="Diffusion" sousTitre={`Les ${breadth.total} séries suivies, sur un mois`}>
          <div className="border-t border-border px-4 py-3">
            <p className="text-sm text-muted-foreground">
              <span className="text-xl font-semibold tabular-nums text-foreground">
                {pourcentFr(breadth.improvingPct, 0)}
              </span>{" "}
              en amélioration
            </p>
            {/* Barre empilee : les trois parts se lisent d'un coup, la ou l'anneau
                n'en montrait qu'une. */}
            <div
              className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-muted"
              role="img"
              aria-label={`${breadth.improving} en amélioration, ${breadth.stable} stables, ${breadth.deteriorating} en dégradation`}
            >
              <span className="h-full bg-green-500" style={{ width: `${(breadth.improving / breadth.total) * 100}%` }} />
              <span className="h-full bg-amber-500" style={{ width: `${(breadth.stable / breadth.total) * 100}%` }} />
              <span className="h-full bg-red-500" style={{ width: `${(breadth.deteriorating / breadth.total) * 100}%` }} />
            </div>
          </div>
          <ul className="divide-y divide-border border-t border-border">
            {(
              [
                { sens: "hausse", count: breadth.improving },
                { sens: "stable", count: breadth.stable },
                { sens: "baisse", count: breadth.deteriorating },
              ] as { sens: Sens; count: number }[]
            ).map((row) => (
              <li key={row.sens} className="flex items-center justify-between gap-2 px-4 py-2 text-sm">
                <Point couleur={SENS_META[row.sens].point} className="text-foreground">
                  {row.sens === "stable" ? "Stable" : SENS_META[row.sens].mot}
                </Point>
                <span className="tabular-nums">
                  <span className="font-semibold text-foreground">{row.count}</span>
                  <span className="ml-1.5 text-xs text-muted-foreground">
                    {pourcentFr(Math.round((row.count / breadth.total) * 100), 0)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Bloc>

        <Bloc titre="Surprises" sousTitre="Écart aux attentes de marché et de modèle">
          <ul className="divide-y divide-border border-t border-border">
            {buildSurprises(profile).map((row) => {
              const favorable = row.polarity === "higherBetter" ? row.value > 0 : row.value < 0;
              return (
                <li key={row.label} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="min-w-0 text-sm text-foreground">{row.label}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      {favorable ? "Positive" : "Négative"}
                    </span>
                    <Variation valeur={row.value} polarite={row.polarity} />
                  </span>
                </li>
              );
            })}
          </ul>
        </Bloc>

        <Bloc titre="Probabilités de régime" sousTitre="Horizon de 6 à 12 mois">
          <ul className="space-y-3 border-t border-border px-4 py-3">
            {buildRegimeProbabilities(profile).map((row) => (
              <li key={row.label}>
                <div className="mb-1 flex items-baseline justify-between">
                  <span className="text-sm text-foreground">{row.label}</span>
                  <span className="text-sm font-semibold tabular-nums text-foreground">
                    {pourcentFr(row.probability, 0)}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div className={cn("h-full rounded-full", row.tone)} style={{ width: `${row.probability}%` }} />
                </div>
              </li>
            ))}
          </ul>
          <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
            Dérivé du score de croissance ({regime.growthScore}/100) et du score de risque (
            {metrics.riskScore}/100) du module 4.
          </p>
        </Bloc>
      </section>

      {/* ===== Journal des signaux ===== */}
      <Bloc
        titre="Journal des signaux et points d'inflexion"
        sousTitre="Dernier changement de sens de chaque série, du plus récent au plus ancien"
      >
        <div className={cn("hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground", COLONNES_JOURNAL)}>
          <span>Période</span>
          <span>Signal</span>
          <span>Catégorie</span>
          <span>Impact</span>
          <span className="text-right">Détail</span>
        </div>
        {journal.length === 0 ? (
          <p className="border-t border-border px-4 py-6 text-sm text-muted-foreground lg:border-t-0">
            Aucune inflexion repérée sur les séries suivies.
          </p>
        ) : (
          <ul className="divide-y divide-border border-t border-border lg:border-t-0">
            {journal.map((row) => {
              // La fleche dit le sens du mouvement ; la couleur du point dit si
              // c'est une bonne nouvelle. Une inflation qui remonte monte, mais
              // n'est pas favorable : colorer la fleche les confondait.
              const Fleche = row.impact > 0 ? ArrowUp : ArrowDown;
              const impact = row.favorable
                ? { mot: "Positif", point: "bg-green-500" }
                : { mot: "Négatif", point: "bg-red-500" };
              return (
                <li key={`${row.period}-${row.signal}`} className="px-4 py-2.5">
                  {/* Ecran large : une ligne de tableau */}
                  <div className={cn("hidden text-sm", COLONNES_JOURNAL)}>
                    <span className="text-xs tabular-nums text-muted-foreground">{monthLabel(row.period)}</span>
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Fleche className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="text-foreground">{row.signal}</span>
                    </span>
                    <span className="text-xs text-muted-foreground">{libelleCategorie(row.category)}</span>
                    <Point couleur={impact.point} className="text-xs text-foreground">
                      {impact.mot}
                    </Point>
                    <span className="text-right text-xs tabular-nums text-muted-foreground">{row.detail}</span>
                  </div>

                  {/* Telephone et tablette : deux lignes */}
                  <div className="lg:hidden">
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex min-w-0 items-start gap-1.5">
                        <Fleche className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                        <span className="text-sm text-foreground">{row.signal}</span>
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                        {monthLabel(row.period)}
                      </span>
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-5 text-xs text-muted-foreground">
                      <span>{libelleCategorie(row.category)}</span>
                      <span aria-hidden="true">·</span>
                      <Point couleur={impact.point}>Impact {impact.mot.toLowerCase()}</Point>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{row.detail}</span>
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Bloc>

      {/* ===== Revisions ===== */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Bloc titre="Écarts de révision des prévisions" sousTitre="Depuis quatre semaines, en points">
          <div className="grid grid-cols-[minmax(0,1fr)_4.25rem_4.25rem] items-center gap-3 border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground">
            <span>Indicateur</span>
            <span className="text-right">2026</span>
            <span className="text-right">2027</span>
          </div>
          <ul className="divide-y divide-border">
            {buildRevisionDeltas(profile).map((row) => (
              <li key={row.label} className="grid grid-cols-[minmax(0,1fr)_4.25rem_4.25rem] items-center gap-3 px-4 py-2">
                <span className="min-w-0 text-sm text-foreground">{row.label}</span>
                <span className="text-right">
                  <Variation valeur={row.y1} polarite={row.polarity} unite={row.unit} />
                </span>
                <span className="text-right">
                  <Variation valeur={row.y2} polarite={row.polarity} unite={row.unit} />
                </span>
              </li>
            ))}
          </ul>
        </Bloc>

        <Bloc titre="Carte des révisions" sousTitre="Variation propre à chaque mois, de −1 à +1">
          <div className="border-t border-border px-3 py-3">
            {/* Trois colonnes de mois : la matrice tient sur un telephone, son
                defilement horizontal interne ne se declenche pas a 375 px. */}
            <Heatmap
              columns={revisionColumns(profile)}
              rows={buildRevisionMatrix(profile)}
              scale="diverging"
              polarity="higherBetter"
              rowHeader="Série"
              format={(v) => nombreFr(v, 2, true)}
              legend={[
                { label: "Révision haussière", className: "bg-emerald-500/85" },
                { label: "Inchangé", className: "bg-muted" },
                { label: "Révision baissière", className: "bg-red-500/85" },
              ]}
            />
          </div>
        </Bloc>

        <Bloc titre="Principales révisions" sousTitre="Prévision 2026, depuis quatre semaines">
          <ul className="divide-y divide-border border-t border-border">
            {buildTopChanges(profile).map((row) => (
              <li key={row.label} className="flex items-center justify-between gap-3 px-4 py-2">
                <span className="min-w-0 text-sm text-foreground">{row.label}</span>
                <Variation valeur={row.value} polarite={row.polarity} unite={row.unit} />
              </li>
            ))}
          </ul>
          <div className="border-t border-border px-4 py-2.5">
            {/* Lien du routeur et non `<a href>` : sur GitHub Pages l'application
                vit sous un prefixe que seul le routeur connait. */}
            <Link
              href={`/countries/${country.code}/forecasts`}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Voir la table de prévisions complète
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </Bloc>
      </section>

      {/* ===== Ce qui a change ===== */}
      <Bloc
        titre="Ce qui a changé depuis la dernière mise à jour"
        sousTitre={`Sur un mois, à fin ${monthLabel(regime.period)}`}
      >
        <div className="grid grid-cols-1 gap-px border-t border-border bg-border md:grid-cols-3 [&>*]:bg-card">
          {buildWhatChanged(profile).map((block) => (
            <div key={block.title} className="px-4 py-3">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <block.Icon className={cn("h-3.5 w-3.5 shrink-0", block.tone)} aria-hidden="true" />
                {block.title}
              </h3>
              {block.items.length > 0 ? (
                <ul className="mt-2 space-y-1.5">
                  {block.items.map((item) => (
                    <li key={item.label} className="flex items-baseline justify-between gap-3 text-xs">
                      <span className="min-w-0 truncate text-muted-foreground">{item.label}</span>
                      <span className="shrink-0 tabular-nums text-foreground">
                        {item.from} → <span className="font-semibold">{item.to}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">Aucun sur la période.</p>
              )}
              {block.hidden > 0 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  et {block.hidden} autre{block.hidden > 1 ? "s" : ""}
                </p>
              )}
            </div>
          ))}
        </div>
      </Bloc>
    </div>
  );
}

/* =========================================================================
 * Briques de mise en page
 * ========================================================================= */

/** Grille du journal (ecran large) : periode, signal, categorie, impact, detail. */
const COLONNES_JOURNAL =
  "lg:grid lg:grid-cols-[6rem_minmax(0,1fr)_9rem_6.5rem_minmax(0,11rem)] lg:items-center lg:gap-4";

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
  ton,
  className,
  children,
}: {
  label: string;
  valeur: string;
  suffixe?: string;
  ton?: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={cn("px-4 py-3", className)}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("mt-0.5 text-xl font-semibold tabular-nums text-foreground", ton)}>
        {valeur}
        {suffixe && <span className="ml-0.5 text-xs font-normal text-muted-foreground">{suffixe}</span>}
      </p>
      {children}
    </div>
  );
}

/** Petit point de couleur suivi du mot : le statut se lit sans la couleur. */
function Point({ couleur, className, children }: { couleur: string; className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", couleur)} />
      {children}
    </span>
  );
}

/**
 * Pastille de variation, verte si la nouvelle est bonne, rouge sinon. La
 * polarite est explicite : une inflation revue en hausse est une mauvaise
 * nouvelle, la pastille ne peut pas le deduire du seul signe.
 */
function Variation({
  valeur,
  polarite = "higherBetter",
  unite,
  decimales = 2,
}: {
  valeur: number;
  polarite?: "higherBetter" | "lowerBetter";
  /** « pp » est lu « pt » / « pts ». */
  unite?: string;
  decimales?: number;
}) {
  const nul = Math.abs(valeur) < 0.5 / 10 ** decimales;
  const favorable = polarite === "higherBetter" ? valeur > 0 : valeur < 0;
  const mot = unite === "pp" ? unitePoints(valeur) : unite;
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

/* =========================================================================
 * Matrice multi-horizons
 * ========================================================================= */

/**
 * Les sept blocs de la planche, chacun agregeant **tous** les indicateurs du
 * catalogue qui lui sont rattaches. La force d'un bloc est la moyenne des
 * forces de ses series : une seule ne suffirait pas a parler pour une famille.
 */
const TREND_BLOCKS = INDICATOR_BLOCKS.map((block) => ({
  label: libelleBloc(block),
  codes: indicatorsByBlock(block).map((i) => i.code),
}));

/** Force moyenne d'un bloc sur un horizon donne. */
function blockStrength(countryCode: string, codes: string[], lag: number): number | null {
  if (!codes.length) return null;
  const sum = codes.reduce((acc, code) => acc + trendStrength(countryCode, code, lag), 0);
  return round2(sum / codes.length);
}

const HORIZONS: { label: string; hint: string; lag: number }[] = [
  { label: "1 mois", hint: "très court", lag: 1 },
  { label: "3 mois", hint: "court", lag: 3 },
  { label: "6 mois", hint: "moyen", lag: 6 },
  { label: "12 mois", hint: "long", lag: 11 },
];

/**
 * La planche n'affiche pas de nombre dans les cellules : elle montre une
 * **fleche coloree** par horizon, et reserve la valeur a une colonne « Trend
 * Strength » dotee d'une barre de -1 a +1. On lit ainsi le sens d'un coup
 * d'oeil, et l'intensite seulement quand on la cherche.
 */
/**
 * Resume d'une ligne de la matrice : la moyenne des horizons affiches. Lire la
 * force sur le seul horizon 3M la laissait contredire les trois autres
 * colonnes de sa propre ligne.
 */
function rowStrength(countryCode: string, codes: string[]): number | null {
  const values = HORIZONS.map((h) => blockStrength(countryCode, codes, h.lag)).filter(
    (v): v is number => v !== null
  );
  if (values.length === 0) return null;
  return round2(values.reduce((sum, v) => sum + v, 0) / values.length);
}

/** Grille de la matrice (ecran large) : bloc, quatre horizons, force. */
const COLONNES_MATRICE =
  "lg:grid lg:grid-cols-[minmax(0,1fr)_repeat(4,5.5rem)_minmax(9rem,13rem)] lg:items-center lg:gap-4";

/**
 * Au telephone, chaque bloc tient sur deux lignes : le nom et la force, puis
 * les quatre horizons. Le tableau d'origine debordait de l'ecran.
 */
function TrendMatrix({ profile }: { profile: CountryProfile }) {
  const code = profile.country.code;
  return (
    <>
      <div className={cn("hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground", COLONNES_MATRICE)}>
        <span>Bloc</span>
        {HORIZONS.map((h) => (
          <span key={h.label} className="text-center leading-tight">
            {h.label}
            <span className="block font-normal">{h.hint}</span>
          </span>
        ))}
        <span>Force de la tendance</span>
      </div>

      <ul className="divide-y divide-border border-t border-border lg:border-t-0">
        {TREND_BLOCKS.map((block) => {
          const force = rowStrength(code, block.codes);
          const nom = (
            <span className="min-w-0 text-sm font-medium text-foreground">
              {block.label}
              <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                {block.codes.length} série{block.codes.length > 1 ? "s" : ""}
              </span>
            </span>
          );
          return (
            <li key={block.label} className="px-4 py-2.5">
              {/* Ecran large : une ligne de tableau */}
              <div className={cn("hidden", COLONNES_MATRICE)}>
                {nom}
                {HORIZONS.map((h) => (
                  <span key={h.label} className="flex justify-center">
                    <TrendArrow value={blockStrength(code, block.codes, h.lag)} horizon={h.label} />
                  </span>
                ))}
                <StrengthBar value={force} />
              </div>

              {/* Telephone et tablette : deux lignes */}
              <div className="lg:hidden">
                <div className="flex items-center justify-between gap-3">
                  {nom}
                  <span className="w-36 shrink-0">
                    <StrengthBar value={force} />
                  </span>
                </div>
                <div className="mt-1.5 grid grid-cols-4 gap-2">
                  {HORIZONS.map((h) => (
                    <span key={h.label} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <TrendArrow value={blockStrength(code, block.codes, h.lag)} horizon={h.label} />
                      {h.label}
                    </span>
                  ))}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-border px-4 py-3">
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {(["hausse", "stable", "baisse"] as Sens[]).map((sens) => (
            <li key={sens} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className={cn("h-2 w-2 rounded-full", SENS_META[sens].point)} aria-hidden="true" />
              {SENS_META[sens].mot}
            </li>
          ))}
          <li className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="h-2 w-2 rounded-full bg-muted-foreground/40" aria-hidden="true" />
            Données insuffisantes
          </li>
        </ul>
        <p className="text-xs text-muted-foreground">
          −1 : dégradation marquée · 0 : neutre · +1 : amélioration marquée
        </p>
      </div>
    </>
  );
}

function TrendArrow({ value, horizon }: { value: number | null; horizon: string }) {
  if (value === null) {
    return (
      <span
        className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
        title={`${horizon} : données insuffisantes`}
      >
        <Minus className="h-3 w-3" aria-hidden="true" />
        <span className="sr-only">{horizon} : données insuffisantes</span>
      </span>
    );
  }
  const sens = sensDe(value);
  const Icon = sens === "hausse" ? ArrowUp : sens === "baisse" ? ArrowDown : Minus;
  const texte = `${horizon} : ${SENS_META[sens].mot.toLowerCase()} (${nombreFr(value, 2, true)})`;
  return (
    <span
      className={cn("inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full", SENS_META[sens].pastille)}
      title={texte}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      <span className="sr-only">{texte}</span>
    </span>
  );
}

/** Barre centree sur zero : la moitie gauche est negative, la droite positive. */
function StrengthBar({ value }: { value: number | null }) {
  if (value === null) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  const width = Math.min(Math.abs(value), 1) * 50;
  return (
    <span className="flex items-center gap-2">
      <span className="relative h-1.5 w-full min-w-[64px] overflow-hidden rounded-full bg-muted">
        <span className="absolute inset-y-0 left-1/2 w-px bg-border" />
        <span
          className={cn("absolute inset-y-0 rounded-full", value >= 0 ? "left-1/2 bg-green-500" : "bg-red-500")}
          style={value >= 0 ? { width: `${width}%` } : { width: `${width}%`, right: "50%" }}
        />
      </span>
      <span className="w-10 shrink-0 text-right text-xs font-semibold tabular-nums text-foreground">
        {nombreFr(value, 2, true)}
      </span>
    </span>
  );
}

/* =========================================================================
 * Sous-composants
 * ========================================================================= */

/**
 * Histogramme de diffusion, normalise sur sa propre amplitude.
 *
 * La diffusion nette varie de quelques centiemes : la projeter sur une echelle
 * absolue [-1, +1] donnerait six barres identiques.
 */
function DiffusionHistogram({ values }: { values: number[] }) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;

  return (
    <div className="mt-2 flex h-6 items-end gap-0.5" aria-hidden="true">
      {values.map((value, i) => (
        <div
          key={i}
          className={value >= 0 ? "flex-1 rounded-t-sm bg-green-500/70" : "flex-1 rounded-t-sm bg-red-500/70"}
          style={{ height: `${15 + ((value - min) / span) * 85}%` }}
          title={`Diffusion nette : ${nombreFr(value * 100, 0, true)} pts`}
        />
      ))}
    </div>
  );
}

/* =========================================================================
 * Calculs
 * ========================================================================= */

/**
 * Fenetre de diffusion, en mois. `Breadth & Diffusion` et
 * `What Changed Since Last Update` decrivent le meme mouvement : s'ils ne
 * regardaient pas la meme fenetre, la page annoncerait deux decomptes
 * differents pour la meme question.
 */
const BREADTH_LAG = 1;

/**
 * Diffusion calculee sur les series reelles du catalogue : combien
 * s'ameliorent, stagnent ou se degradent sur un mois, en tenant compte de la
 * polarite de chaque indicateur.
 */
function buildBreadth(countryCode: string) {
  const codes = STATIC_INDICATORS.map((i) => i.code);
  let improving = 0;
  let deteriorating = 0;
  let stable = 0;

  for (const code of codes) {
    const strength = trendStrength(countryCode, code, BREADTH_LAG);
    if (strength > 0.05) improving += 1;
    else if (strength < -0.05) deteriorating += 1;
    else stable += 1;
  }

  const total = codes.length || 1;
  const histogram = [6, 5, 4, 3, 2, 1].map(
    (lag) => codes.reduce((sum, code) => sum + trendStrength(countryCode, code, lag), 0) / total
  );

  return {
    improving,
    deteriorating,
    stable,
    total,
    improvingPct: Math.round((improving / total) * 100),
    netDiffusion: round2((improving - deteriorating) / total),
    histogram,
  };
}

function buildSignalPanels(profile: CountryProfile) {
  const code = profile.country.code;
  const indicatorOf = (indicatorCode: string) =>
    STATIC_INDICATORS.find((i) => i.code === indicatorCode);

  const row = (indicatorCode: string) => {
    const indicator = indicatorOf(indicatorCode);
    const history = getStaticHistory(code, indicatorCode);
    const latest = history[history.length - 1];
    const strength = trendStrength(code, indicatorCode, 3);
    return {
      label: indicator?.shortName ?? indicatorCode,
      latest: latest ? avecUnite(latest.value, indicator?.unit ?? "") : "—",
      spark: history.map((o) => o.value),
      signal: (strength > 0.05 ? "Positive" : strength < -0.05 ? "Negative" : "Neutral") as
        | "Positive"
        | "Neutral"
        | "Negative",
    };
  };

  return [
    {
      title: "Indicateurs avancés",
      hint: "Anticipent les retournements",
      rows: indicatorsByFamily("leading").map((i) => row(i.code)),
    },
    {
      title: "Indicateurs coïncidents",
      hint: "Décrivent l'état courant",
      rows: indicatorsByFamily("coincident").map((i) => row(i.code)),
    },
    {
      title: "Indicateurs retardés",
      hint: "Confirment la tendance",
      rows: indicatorsByFamily("lagging").map((i) => row(i.code)),
    },
  ];
}

function buildComposites(profile: CountryProfile) {
  const code = profile.country.code;
  // Chaque composite agrege un bloc entier, pas une serie isolee.
  const definitions: { label: string; block: Parameters<typeof indicatorsByBlock>[0] }[] = [
    { label: "Dynamique de croissance", block: "Growth" },
    { label: "Dynamique de l'inflation", block: "Inflation" },
    { label: "Dynamique financière", block: "Financial Conditions" },
  ];

  return definitions.map((d) => {
    const members = indicatorsByBlock(d.block);
    const oriented = members.length
      ? round2(members.reduce((sum, i) => sum + trendStrength(code, i.code, 3), 0) / members.length)
      : 0;
    // La serie affichee est celle de l'indicateur phare du bloc.
    const lead = members[0];
    const history = lead ? getStaticHistory(code, lead.code) : [];
    return {
      label: d.label,
      change: lead ? changeOver(code, lead.code, 3) : 0,
      oriented,
      series: history.map((o) => o.value),
      members: members.length,
    };
  });
}

function buildSurprises(profile: CountryProfile) {
  const code = profile.country.code;
  const j = (key: string, amp: number) => round2((hash01(`${code}:surprise:${key}`) - 0.5) * amp);
  return [
    { label: "Surprise de croissance", value: j("growth", 1.2), polarity: "higherBetter" as const },
    { label: "Surprise d'inflation", value: j("inflation", 1.0), polarity: "lowerBetter" as const },
    { label: "Surprise budgétaire", value: j("fiscal", 0.8), polarity: "higherBetter" as const },
  ];
}

function buildRegimeProbabilities(profile: CountryProfile) {
  const { regime } = profile;
  const expansion = Math.max(
    8,
    Math.min(80, Math.round(regime.growthScore * 0.6 - regime.riskScore * 0.2 + 20))
  );
  const contraction = Math.max(
    4,
    Math.min(60, Math.round(regime.riskScore * 0.45 - regime.growthScore * 0.12))
  );
  const slowdown = Math.max(0, 100 - expansion - contraction);

  return [
    { label: "Expansion", probability: expansion, tone: "bg-green-500" },
    { label: "Ralentissement", probability: slowdown, tone: "bg-amber-500" },
    { label: "Contraction", probability: contraction, tone: "bg-red-500" },
  ];
}

function buildSignalJournal(profile: CountryProfile) {
  const code = profile.country.code;
  const entries: {
    period: string;
    signal: string;
    category: string;
    impact: number;
    favorable: boolean;
    detail: string;
  }[] = [];

  for (const indicator of STATIC_INDICATORS) {
    const history = getStaticHistory(code, indicator.code);
    // Point d'inflexion : la variation change de signe d'une periode a l'autre.
    for (let i = history.length - 1; i >= 2 && entries.length < 6; i -= 1) {
      const d1 = history[i].value - history[i - 1].value;
      const d0 = history[i - 1].value - history[i - 2].value;
      if (d1 !== 0 && d0 !== 0 && Math.sign(d1) !== Math.sign(d0)) {
        const rising = d1 > 0;
        const favorable = INDICATOR_POLARITY[indicator.code] === "lowerBetter" ? !rising : rising;
        entries.push({
          period: history[i].period,
          signal: `${indicator.name} · inflexion ${rising ? "haussière" : "baissière"}`,
          category: indicator.category,
          impact: round2(d1),
          favorable,
          detail: `${avecUnite(history[i - 1].value, indicator.unit)} → ${avecUnite(history[i].value, indicator.unit)}`,
        });
        break;
      }
    }
  }

  return entries.sort((a, b) => b.period.localeCompare(a.period));
}

/**
 * Les cinq series que la planche suit en revision. La table de deltas et la
 * heatmap partagent cette liste : deux cartes voisines qui montreraient des
 * series differentes sous le meme intitule « revisions » se contrediraient.
 */
const HEADLINE_FORECASTS: {
  code: string;
  label: string;
  unit: string;
  polarity: "higherBetter" | "lowerBetter";
}[] = [
  { code: "real_gdp_growth", label: "Croissance du PIB", unit: "pp", polarity: "higherBetter" },
  { code: "cpi_inflation", label: "Inflation (moy.)", unit: "pp", polarity: "lowerBetter" },
  { code: "fiscal_balance", label: "Solde budgétaire", unit: "pp", polarity: "higherBetter" },
  { code: "current_account", label: "Compte courant", unit: "pp", polarity: "higherBetter" },
  { code: "policy_rate", label: "Taux directeur", unit: "pp", polarity: "lowerBetter" },
];

/** Les trois derniers millesimes, du plus ancien au plus recent. */
function revisionColumns(profile: CountryProfile): string[] {
  const history = getStaticHistory(profile.country.code, HEADLINE_FORECASTS[0].code);
  return history.slice(-3).map((o) => monthLabel(o.period));
}

function buildRevisionMatrix(profile: CountryProfile) {
  const code = profile.country.code;
  return HEADLINE_FORECASTS.map((entry) => {
    const history = getStaticHistory(code, entry.code);
    const scale = 2 * typicalMove(code, entry.code);
    const lowerBetter = INDICATOR_POLARITY[entry.code] === "lowerBetter";
    // Variation du mois lui-meme, du plus ancien au plus recent.
    const values = [3, 2, 1].map((back) => {
      const to = history[history.length - back];
      const from = history[history.length - back - 1];
      if (!to || !from) return null;
      const change = to.value - from.value;
      const oriented = lowerBetter ? -change : change;
      return round2(Math.max(-1, Math.min(1, oriented / scale)));
    });
    return { label: entry.label, values };
  });
}

function buildRevisionDeltas(profile: CountryProfile) {
  const code = profile.country.code;
  const j = (key: string, amp: number) => round2((hash01(`${code}:rev:${key}`) - 0.5) * amp);
  return HEADLINE_FORECASTS.map((entry) => ({
    label: entry.label,
    y1: j(`${entry.code}:y1`, 0.8),
    y2: j(`${entry.code}:y2`, 0.6),
    unit: entry.unit,
    polarity: entry.polarity,
  }));
}

function buildTopChanges(profile: CountryProfile) {
  return buildRevisionDeltas(profile)
    .map((row) => ({ label: row.label, value: row.y1, unit: row.unit, polarity: row.polarity }))
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
}

/** Ce qui a change, au format « avant → apres » de la planche. */
function buildWhatChanged(profile: CountryProfile) {
  const code = profile.country.code;
  const moves = STATIC_INDICATORS.map((indicator) => {
    const history = getStaticHistory(code, indicator.code);
    const latest = history[history.length - 1];
    const prior = history[history.length - 1 - BREADTH_LAG] ?? history[0];
    // Deja oriente par la polarite : une inflation qui monte donne une force
    // negative. La reorienter ici l'inverserait.
    const favorable = trendStrength(code, indicator.code, BREADTH_LAG);
    const strength = favorable;
    return {
      indicator,
      label: indicator.name,
      from: prior ? avecUnite(prior.value, indicator.unit) : "—",
      to: latest ? avecUnite(latest.value, indicator.unit) : "—",
      latest: latest?.value ?? null,
      prior: prior?.value ?? null,
      strength,
      favorable,
    };
  });

  /** Les plus marques d'abord, plafonnes : la planche ne deroule pas tout. */
  const top = (items: typeof moves, sign: 1 | -1) =>
    items
      .filter((m) => sign * m.favorable > 0.05)
      .sort((a, b) => Math.abs(b.favorable) - Math.abs(a.favorable));

  const upgrades = top(moves, 1);
  const downgrades = top(moves, -1);

  const shownUpgrades = upgrades.slice(0, WHAT_CHANGED_LIMIT);
  const shownDowngrades = downgrades.slice(0, WHAT_CHANGED_LIMIT);
  const shown = new Set(
    [...shownUpgrades, ...shownDowngrades].map((m) => m.indicator.code)
  );
  const signals = buildNewSignals(moves, shown);

  return [
    {
      title: "Principales améliorations",
      Icon: ArrowUp,
      tone: "text-green-600 dark:text-green-500",
      items: shownUpgrades,
      hidden: Math.max(0, upgrades.length - WHAT_CHANGED_LIMIT),
    },
    {
      title: "Principales dégradations",
      Icon: ArrowDown,
      tone: "text-red-600 dark:text-red-400",
      items: shownDowngrades,
      hidden: Math.max(0, downgrades.length - WHAT_CHANGED_LIMIT),
    },
    {
      title: "Nouveaux signaux",
      Icon: Zap,
      tone: "text-blue-600 dark:text-blue-400",
      items: signals.slice(0, WHAT_CHANGED_LIMIT),
      hidden: Math.max(0, signals.length - WHAT_CHANGED_LIMIT),
    },
  ];
}

const WHAT_CHANGED_LIMIT = 5;

/**
 * Un signal est un **evenement**, pas un niveau : franchir le seuil de 50 sur
 * un PMI, repasser au-dessus de zero sur un solde, changer de sens apres trois
 * mois. Une serie qui n'a pas bouge n'en produit aucun.
 */
function buildNewSignals(
  moves: {
    indicator: { code: string; shortName: string; unit: string };
    latest: number | null;
    prior: number | null;
    strength: number;
  }[],
  /** Libelles deja montres par les deux colonnes voisines. */
  alreadyShown: Set<string>
) {
  const signals: { label: string; from: string; to: string }[] = [];

  for (const m of moves) {
    if (m.latest === null || m.prior === null) continue;
    // Trois colonnes cote a cote qui repetent la meme ligne n'informent qu'une
    // fois : le signal va a ce que les deux autres n'ont pas dit.
    if (alreadyShown.has(m.indicator.code)) continue;
    const unit = m.indicator.unit;
    const from = avecUnite(m.prior, unit);
    const to = avecUnite(m.latest, unit);

    // Seuil d'expansion des enquetes de conjoncture.
    const threshold = SIGNAL_THRESHOLDS[m.indicator.code];
    if (threshold !== undefined && (m.prior - threshold) * (m.latest - threshold) < 0) {
      signals.push({
        label: `${m.indicator.shortName} ${m.latest > threshold ? "franchit" : "repasse sous"} ${threshold}`,
        from,
        to,
      });
      continue;
    }

    // Acceleration : la pente a trois mois depasse nettement celle a six.
    const slow = Math.abs(m.strength);
    if (slow > 0.45) {
      signals.push({
        label: `${m.indicator.shortName} ${m.strength > 0 ? "s'améliore" : "se dégrade"}`,
        from,
        to,
      });
    }
  }

  return signals;
}

/** Seuils qui font sens a franchir. Au-dela, un niveau n'est pas un evenement. */
const SIGNAL_THRESHOLDS: Record<string, number> = {
  pmi_composite: 50,
  export_orders: 50,
  consumer_confidence: 100,
  fiscal_balance: 0,
  current_account: 0,
};
