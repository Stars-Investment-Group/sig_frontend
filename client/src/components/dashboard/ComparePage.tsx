import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useSearchParams } from "wouter";
import { Download, Plus, RotateCcw, Share2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Flag } from "@/components/Flag";
import { Sparkline } from "@/components/dashboard/Sparkline";
import { Breadcrumb } from "@/components/common/Breadcrumb";
import { KeyTakeaway } from "@/components/common/KeyTakeaway";
import { ScoreBar } from "@/components/common/ScoreGauge";
import {
  COMPARABLE_INDICATORS,
  METRIC_GROUPS,
  METRIC_SETS,
  buildComparison,
  buildNormalizedSeries,
  buildSectorScores,
  type Comparison,
  type ComparisonScorecard,
  type MetricGroup,
} from "@/data/comparison";
import { STATIC_COUNTRIES } from "@/data/mockData";
import { useUniverseSources } from "@/api/universeSources";
import { useIndicatorSeries } from "@/api/indicatorSeries";
import { sourceAttr } from "@/api/useApiData";
import { exportCsv } from "@/utils/exportCsv";
import { partagerLien } from "@/lib/partage";
import { PERSPECTIVE, nombreFr, nomPays } from "@/lib/libelles";
import { cn } from "@/lib/utils";

/**
 * Compare Countries — planche P3.
 *
 * La sélection vit dans l'URL (`/compare?codes=CIV,SEN,USA`) : c'est ce qui
 * rend « Save Comparison » et « Share » réalisables sans backend — le lien
 * *est* la comparaison sauvegardée.
 *
 * Toutes les valeurs proviennent des profils pays déjà dérivés ; cette page
 * n'invente aucune donnée, elle normalise. Les z-scores sont calculés sur la
 * sélection courante, donc retirer un pays repositionne les autres : c'est le
 * comportement attendu d'une comparaison entre pairs.
 *
 * Refonte du 2026-12-11 :
 *  - « Sauvegarder » et « Partager » copiaient tous deux le lien, en silence :
 *    un seul bouton « Partager » reste, qui le dit (`partagerLien`) ; le
 *    second « Export CSV », en double au bas de la page, est retire ;
 *  - les trois listes deroulantes deviennent des pastilles ; la fenetre
 *    (12, 6, 3 mois) passe sur le graphique qu'elle pilote, seul a la lire ;
 *  - les cartes par pays deviennent un classement en liste ;
 *  - la grille 0-100 garde la disposition de la planche a partir de 1280 px ;
 *    en dessous elle passe une metrique par ligne, sans defilement lateral ;
 *  - les previsions (dix-huit colonnes) se lisent un indicateur a la fois ;
 *  - tout en francais a l'affichage : noms de pays, familles, virgule
 *    decimale, vrai signe moins. Les codes de l'URL ne changent pas.
 */

const MIN_COUNTRIES = 2;
const MAX_COUNTRIES = 8;
const DEFAULT_CODES = ["CIV", "SEN", "NGA", "ZAF"].filter((code) =>
  STATIC_COUNTRIES.some((c) => c.code === code)
);

/**
 * L'UEMOA se lit dans le referentiel au lieu d'etre ecrite a la main : la
 * liste figee datait de l'epoque ou seuls la Cote d'Ivoire et le Senegal
 * etaient suivis, et la pastille « UEMOA » n'en selectionnait que deux sur
 * huit. Les huit membres tiennent exactement dans le plafond de huit pays.
 */
const UEMOA_CODES = STATIC_COUNTRIES.filter((c) => c.region === "UEMOA").map((c) => c.code);

/** Groupes de pairs proposés par le sélecteur « Peer Group ». */
const PEER_GROUPS: { key: string; label: string; codes: string[] }[] = [
  { key: "uemoa", label: "UEMOA", codes: UEMOA_CODES },
  { key: "africa", label: "Afrique", codes: ["CIV", "SEN", "NGA", "ZAF"] },
  { key: "g7", label: "Économies avancées", codes: ["USA", "GBR", "DEU", "FRA", "JPN"] },
  { key: "emerging", label: "Émergents", codes: ["BRA", "IND", "CHN", "ZAF"] },
];

const TIMEFRAMES = [
  { key: "12m", label: "12 mois" },
  { key: "6m", label: "6 mois" },
  { key: "3m", label: "3 mois" },
];

/** Les familles de metriques restent anglaises dans la donnee : on les traduit ici. */
const GROUPE: Record<MetricGroup, string> = {
  Macro: "Macro",
  Fiscal: "Budget",
  External: "Extérieur",
  Markets: "Marchés",
  Structural: "Structurel",
};

const memeSelection = (a: string[], b: string[]) =>
  a.length === b.length && a.every((code) => b.includes(code));

const nomDuPays = (code: string) =>
  nomPays(code, STATIC_COUNTRIES.find((c) => c.code === code)?.name);

/** « % » -> « en % », « /10 » -> « sur 10 » : l'unite dite en mots. */
function uniteAffichee(unite: string): string {
  if (unite === "%") return "en %";
  if (unite === "% PIB") return "en % du PIB";
  const sur = /^\/(\d+)$/.exec(unite);
  return sur ? `sur ${sur[1]}` : unite;
}

/** 3.24 et « % » -> « 3,2 % » ; 6.5 et « /10 » -> « 6,5/10 ». */
function valeurUnite(v: number, unite: string): string {
  const n = nombreFr(v, 1);
  return unite.startsWith("%") ? `${n} ${unite}` : `${n}${unite}`;
}

export function ComparePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [metricSet, setMetricSet] = useState<string>("all");
  const [timeframe, setTimeframe] = useState<string>("12m");
  const [trendIndicator, setTrendIndicator] = useState<string>(
    COMPARABLE_INDICATORS[0]?.code ?? "real_gdp_growth"
  );

  const codes = useMemo(() => {
    const raw = (searchParams.get("codes") ?? "").split(",").filter(Boolean);
    const valid = raw
      .map((c) => c.toUpperCase())
      .filter((c, i, arr) => arr.indexOf(c) === i)
      .filter((c) => STATIC_COUNTRIES.some((country) => country.code === c));
    return (valid.length >= MIN_COUNTRIES ? valid : DEFAULT_CODES).slice(0, MAX_COUNTRIES);
  }, [searchParams]);

  const setCodes = (next: string[]) =>
    setSearchParams({ codes: next.join(",") }, { replace: true });

  const groups: MetricGroup[] = METRIC_SETS[metricSet]?.groups ?? METRIC_GROUPS;

  // Les metriques et la normalisation 0-100 portent sur **tout** l'univers :
  // retirer un pays de la selection ne doit pas deplacer la grille. Les deux
  // series lues entierement — la sparkline de croissance et la trajectoire
  // normalisee — tiennent chacune en une requete, la route `?indicator=`
  // rendant les vingt-quatre pays.
  const sources = useUniverseSources();
  const spark = useIndicatorSeries(["real_gdp_growth"]);
  const trend = useIndicatorSeries([trendIndicator]);

  const comparison = useMemo(
    () => buildComparison(codes, groups, sources.data, spark.data),
    [codes, groups, sources.data, spark.data]
  );
  const sectors = useMemo(
    () => buildSectorScores(codes, sources.data),
    [codes, sources.data]
  );
  const trendSeries = useMemo(
    () => buildNormalizedSeries(codes, trendIndicator, sources.data, trend.data),
    [codes, trendIndicator, sources.data, trend.data]
  );

  // Le menu « Ajouter » se lit dans l'ordre alphabetique francais.
  const available = STATIC_COUNTRIES.filter((c) => !codes.includes(c.code))
    .map((c) => ({ code: c.code, nom: nomPays(c.code, c.name) }))
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const leader = [...comparison.scorecards].sort((a, b) => b.score100 - a.score100)[0];
  const laggard = [...comparison.scorecards].sort((a, b) => a.score100 - b.score100)[0];
  const classement = [...comparison.scorecards].sort((a, b) => a.rank - b.rank);

  const handleExport = () => {
    const rows = comparison.rows.flatMap((row) =>
      row.cells.map((cell, i) => {
        const pays = comparison.profiles[i].country;
        return {
          Métrique: row.metric.label,
          Famille: GROUPE[row.metric.group] ?? row.metric.group,
          Pays: nomPays(pays.code, pays.name),
          Code: pays.code,
          Valeur: cell.raw,
          Unité: row.metric.unit,
          "Z-score": cell.z,
          Rang: cell.rank,
        };
      })
    );
    exportCsv(rows, `sig-comparaison-${codes.join("-").toLowerCase()}`);
  };

  return (
    <div className="space-y-6" {...sourceAttr(sources.fromApi)}>
      {/* ===== En-tête ===== */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Breadcrumb
            items={[{ label: "Accueil", href: "/" }, { label: "Comparer des pays" }]}
            className="mb-1"
          />
          <h1 className="text-2xl font-bold text-foreground">Comparer des pays</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {codes.length} pays comparés sur les mêmes indicateurs. Le lien de cette page garde la
            sélection : partagez-le pour partager la comparaison.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button
            variant="outline"
            size="sm"
            className="gap-2"
            onClick={() => partagerLien("Comparaison de pays · SIG")}
            title="Copie le lien de cette comparaison. Il garde les pays choisis : ouvrez-le plus tard pour la retrouver."
          >
            <Share2 className="h-4 w-4" /> Partager
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-2"
            onClick={handleExport}
            title="Télécharge le tableau détaillé : valeurs, z-scores et rangs"
          >
            <Download className="h-4 w-4" /> Exporter (CSV)
          </Button>
        </div>
      </div>

      {/* ===== Sélection et réglages ===== */}
      <section className="card-surface overflow-hidden print:hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-foreground">Pays comparés</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {codes.length} sur {MAX_COUNTRIES} au maximum · {MIN_COUNTRIES} au minimum
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            onClick={() => setCodes(DEFAULT_CODES)}
            disabled={memeSelection(codes, DEFAULT_CODES)}
            title="Revenir à la sélection de départ"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Réinitialiser
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
          {codes.map((code) => {
            const nom = nomDuPays(code);
            const removable = codes.length > MIN_COUNTRIES;
            return (
              <span
                key={code}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card py-1 pl-2.5 pr-1 text-xs font-medium text-foreground"
              >
                <Flag code={code} size={16} />
                {nom}
                <button
                  type="button"
                  disabled={!removable}
                  onClick={() => setCodes(codes.filter((c) => c !== code))}
                  aria-label={`Retirer ${nom}`}
                  title={removable ? "Retirer" : `Minimum ${MIN_COUNTRIES} pays`}
                  className="rounded-full p-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}

          {codes.length < MAX_COUNTRIES && available.length > 0 ? (
            // Le menu natif couvre la pastille : un clic l'ouvre, et le
            // clavier y arrive comme sur n'importe quel champ.
            <label className="relative inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-dashed border-border py-1 pl-2.5 pr-3 text-xs font-medium text-muted-foreground transition-colors focus-within:ring-2 focus-within:ring-ring hover:bg-accent hover:text-foreground">
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Ajouter un pays
              <select
                value=""
                onChange={(e) => e.target.value && setCodes([...codes, e.target.value])}
                aria-label="Ajouter un pays à la comparaison"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              >
                <option value="">Ajouter un pays…</option>
                {available.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.nom}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span className="text-xs text-muted-foreground">Maximum atteint</span>
          )}
        </div>

        <div className="space-y-3 border-t border-border px-4 py-3">
          <Reglage label="Groupes de pairs" aide="Remplace la sélection">
            {PEER_GROUPS.map((g) => (
              <Pastille
                key={g.key}
                actif={memeSelection(codes, g.codes)}
                onClick={() => setCodes(g.codes.slice(0, MAX_COUNTRIES))}
              >
                {g.label} · {g.codes.length}
              </Pastille>
            ))}
          </Reglage>
          <Reglage label="Métriques" aide="Pour la vue par métrique et le tableau détaillé">
            {Object.entries(METRIC_SETS).map(([key, set]) => (
              <Pastille key={key} actif={metricSet === key} onClick={() => setMetricSet(key)}>
                {set.label}
              </Pastille>
            ))}
          </Reglage>
        </div>
      </section>

      {/* ===== Classement de la sélection ===== */}
      <Bloc
        titre="Classement de la sélection"
        sousTitre="Score SIG sur 100, perspective de notation et évolution depuis la revue précédente"
      >
        <div
          className={cn(
            "hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground",
            COLONNES_CLASSEMENT
          )}
        >
          <span>#</span>
          <span>Pays</span>
          <span>Score SIG</span>
          <span>Perspective</span>
          <span className="text-right" title="Variation du score SIG depuis la revue précédente, en points sur 100">
            Depuis la revue
          </span>
          <span>Croissance du PIB</span>
        </div>
        <ul className="divide-y divide-border border-t border-border lg:border-t-0">
          {classement.map((card) => (
            <LigneClassement key={card.code} card={card} total={classement.length} />
          ))}
        </ul>
      </Bloc>

      {/* ===== Grille 0-100 ===== */}
      <Bloc
        titre="Forces et faiblesses par métrique"
        sousTitre="Scores de 0 à 100 normalisés sur l'univers couvert, 100 = le plus favorable"
        action={
          <span className="flex items-center gap-2 text-[11px] text-muted-foreground">
            Moins favorable
            {/* Les cinq paliers de bandFor, du moins bon au meilleur : la grille
                est en paliers, un degrade continu promettait une nuance qu'elle
                n'a pas. */}
            <span className="flex gap-0.5" aria-hidden="true">
              {[...BANDES].reverse().map((c) => (
                <span key={c} className={cn("h-2.5 w-4 rounded-sm", c.split(" ")[0])} />
              ))}
            </span>
            Plus favorable
          </span>
        }
      >
        <ComparisonGrid comparison={comparison} />
        <div className="px-4 pb-4">
          <p className="mt-3 text-[11px] text-muted-foreground">
            Les scores sont normalisés sur <strong>l&apos;univers couvert</strong> (les{" "}
            {STATIC_COUNTRIES.length} pays suivis), pas sur la sélection : ils ne bougent pas quand on
            ajoute ou retire un pays. Le z-score du tableau détaillé, lui, reste relatif à la
            sélection, c&apos;est ce qui en fait une mesure d&apos;écart au groupe.
          </p>
          <KeyTakeaway label="À retenir" tone={leader ? "positive" : "neutral"}>
            {leader && nomPays(leader.code, leader.name)} mène la sélection avec {leader?.score100}/100 ;{" "}
            {laggard && nomPays(laggard.code, laggard.name)} ferme la marche à {laggard?.score100}/100.
            L&apos;écart se lit surtout sur {dominantMetric(comparison)}.
          </KeyTakeaway>
        </div>
      </Bloc>

      {/* ===== Nuage et trajectoires ===== */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Bloc titre="Croissance contre risque" sousTitre="Quatre quadrants, en écarts-types sur la sélection">
          <div className="px-4 pb-4">
            <GrowthRiskScatter comparison={comparison} />
          </div>
        </Bloc>

        <Bloc
          titre="Trajectoires normalisées"
          sousTitre="Chaque pays centré sur sa propre moyenne, en écarts-types : 0 = son régime habituel"
        >
          <div className="flex flex-wrap items-center gap-2 px-4 pb-3">
            <select
              value={trendIndicator}
              onChange={(e) => setTrendIndicator(e.target.value)}
              aria-label="Indicateur comparé"
              className="h-8 max-w-full rounded-md border border-border bg-card px-2 text-xs text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {COMPARABLE_INDICATORS.map((i) => (
                <option key={i.code} value={i.code}>
                  {i.name}
                </option>
              ))}
            </select>
            <div role="group" aria-label="Fenêtre affichée" className="flex flex-wrap items-center gap-2">
              {TIMEFRAMES.map((t) => (
                <Pastille key={t.key} actif={timeframe === t.key} onClick={() => setTimeframe(t.key)}>
                  {t.label}
                </Pastille>
              ))}
            </div>
          </div>
          <div className="px-4 pb-4">
            <NormalizedTrendChart series={trendSeries} timeframe={timeframe} />
          </div>
        </Bloc>
      </section>

      {/* ===== Prévisions ===== */}
      <Previsions comparison={comparison} />

      {/* ===== Secteurs stratégiques ===== */}
      <Bloc
        titre="Secteurs stratégiques"
        sousTitre="Scores de 0 à 100, ancrés sur le pilier d'opportunité structurelle, en attente d'un module sectoriel"
      >
        <div className="grid grid-cols-1 gap-x-6 gap-y-5 border-t border-border px-4 py-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {sectors.map((sector) => {
            const best = Math.max(...sector.scores);
            return (
              <div key={sector.sector}>
                <h3 className="mb-2 text-sm font-medium text-foreground">{sector.sector}</h3>
                <ul className="space-y-2">
                  {sector.scores.map((score, i) => {
                    const pays = comparison.profiles[i].country;
                    return (
                      <li key={pays.code}>
                        <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                          <span className="flex min-w-0 items-center gap-1.5">
                            <Flag code={pays.code} size={14} />
                            <span className="truncate text-muted-foreground">
                              {nomPays(pays.code, pays.name)}
                            </span>
                          </span>
                          <span
                            className={
                              score === best
                                ? "shrink-0 font-semibold tabular-nums text-foreground"
                                : "shrink-0 tabular-nums text-muted-foreground"
                            }
                          >
                            {score}
                          </span>
                        </div>
                        <ScoreBar value={score} max={100} className="h-1" />
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </Bloc>

      {/* ===== Tableau détaillé ===== */}
      <Bloc
        titre="Tableau détaillé"
        sousTitre="Valeurs brutes, écart au groupe (z-score) et rang dans la sélection"
      >
        <p className="px-4 pb-3 text-[11px] text-muted-foreground">
          Sous chaque valeur, l&apos;écart à la moyenne de la sélection en écarts-types : positif =
          plus favorable que le groupe, y compris pour l&apos;inflation ou le risque, où une valeur
          basse est meilleure. La meilleure valeur de chaque ligne est en gras.
        </p>
        <TableauDetaille comparison={comparison} />
      </Bloc>
    </div>
  );
}

/* =========================================================================
 * Cadres et petits elements
 * ========================================================================= */

function Bloc({
  titre,
  sousTitre,
  action,
  children,
}: {
  titre: string;
  sousTitre?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="card-surface overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground">{titre}</h2>
          {sousTitre && <p className="mt-0.5 text-xs text-muted-foreground">{sousTitre}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Reglage({ label, aide, children }: { label: string; aide?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:gap-3">
      <span className="shrink-0 pt-1 text-xs font-medium text-muted-foreground sm:w-36">
        {label}
        {aide && <span className="block text-[11px] font-normal">{aide}</span>}
      </span>
      <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
        {children}
      </div>
    </div>
  );
}

function Pastille({
  actif,
  onClick,
  children,
}: {
  actif: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={actif}
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        actif
          ? "border-primary bg-primary/10 text-primary"
          : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}

function Point({ className }: { className: string }) {
  return <span aria-hidden="true" className={cn("inline-block h-2 w-2 shrink-0 rounded-full", className)} />;
}

/** Score sur 100 : le chiffre, puis l'echelle en petit. */
function Score({ value }: { value: number }) {
  return (
    <span className="flex shrink-0 items-baseline">
      <span className="text-sm font-semibold tabular-nums text-foreground">{value}</span>
      <span className="text-[11px] text-muted-foreground">/100</span>
    </span>
  );
}

/**
 * Evolution du score SIG depuis la revue precedente, **en points sur 100**.
 *
 * `changeSincePrior` est sur l'echelle de la note (/10) ; le score affiche a
 * cote est sur 100. Afficher « +0,12 » a cote de « 64/100 » melangeait deux
 * echelles : on convertit, comme la Liste de suivi.
 */
function VariationScore({ valeur }: { valeur: number }) {
  const points = valeur * 10;
  const nul = Math.abs(points) < 0.05;
  const ton = nul
    ? "bg-muted text-muted-foreground"
    : points > 0
      ? "bg-green-500/10 text-green-700 dark:text-green-400"
      : "bg-red-500/10 text-red-700 dark:text-red-400";
  return (
    <span
      className={cn("inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium tabular-nums", ton)}
      title="Variation du score SIG depuis la revue précédente, en points sur 100"
    >
      {nul ? "Inchangé" : `${nombreFr(points, 1, true)} ${Math.abs(points) >= 2 ? "pts" : "pt"}`}
    </span>
  );
}

/* =========================================================================
 * Classement
 * ========================================================================= */

/* Colonnes (grand ecran) : rang, pays, score, perspective, variation,
   croissance. En dessous, chaque pays tient sur deux lignes. */
const COLONNES_CLASSEMENT =
  "lg:grid lg:grid-cols-[1.5rem_minmax(0,1.4fr)_minmax(0,1fr)_7.5rem_6.5rem_6.5rem] lg:items-center lg:gap-4";

function LigneClassement({ card, total }: { card: ComparisonScorecard; total: number }) {
  const nom = nomPays(card.code, card.name);
  const perspective = PERSPECTIVE[card.outlook] ?? { mot: card.outlook, point: "bg-muted-foreground" };
  const rang = (
    <span className="text-xs tabular-nums text-muted-foreground" title={`Rang ${card.rank} sur ${total}`}>
      {card.rank}
    </span>
  );
  const pays = (
    <span className="flex min-w-0 items-center gap-2">
      <Flag code={card.code} size={16} />
      <Link
        href={`/countries/${card.code}`}
        className="truncate text-sm font-medium text-foreground hover:underline"
      >
        {nom}
      </Link>
    </span>
  );
  const statut = (
    <span className="flex items-center gap-1.5 whitespace-nowrap text-xs text-foreground">
      <Point className={perspective.point} />
      {perspective.mot}
    </span>
  );
  const courbe =
    card.spark.length > 1 ? (
      <Sparkline data={card.spark} width={96} height={22} />
    ) : (
      <span className="text-xs text-muted-foreground">—</span>
    );

  return (
    <li className="px-4 py-2.5 transition-colors hover:bg-accent/30">
      {/* Écran large : une ligne à colonnes */}
      <div className={cn("hidden", COLONNES_CLASSEMENT)}>
        {rang}
        {pays}
        <span className="flex items-center gap-3">
          <Score value={card.score100} />
          <ScoreBar value={card.score100} max={100} className="h-1 flex-1" />
        </span>
        {statut}
        <span className="text-right">
          <VariationScore valeur={card.changeSincePrior} />
        </span>
        <span title="Trajectoire de la croissance du PIB sur la période disponible">{courbe}</span>
      </div>

      {/* Téléphone et tablette : deux lignes */}
      <div className="lg:hidden">
        <div className="flex items-center gap-2">
          <span className="w-4 shrink-0">{rang}</span>
          <span className="min-w-0 flex-1">{pays}</span>
          <Score value={card.score100} />
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 pl-6">
          {statut}
          <VariationScore valeur={card.changeSincePrior} />
          {card.spark.length > 1 && (
            <span className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
              Croissance du PIB
              <Sparkline data={card.spark} width={72} height={18} />
            </span>
          )}
        </div>
      </div>
    </li>
  );
}

/* =========================================================================
 * Grille 0-100
 * ========================================================================= */

/** Cinq paliers, du plus favorable au moins favorable — ceux de `Heatmap`. */
const BANDES = [
  "bg-emerald-500/80 text-white",
  "bg-emerald-400/40 text-foreground",
  "bg-amber-400/45 text-foreground",
  "bg-orange-500/55 text-foreground",
  "bg-red-500/85 text-white",
] as const;

const bandFor = (score: number) => {
  if (score >= 80) return BANDES[0];
  if (score >= 60) return BANDES[1];
  if (score >= 40) return BANDES[2];
  if (score >= 20) return BANDES[3];
  return BANDES[4];
};

/**
 * Le nombre de pays, passe en variable CSS : les grilles de cellules en
 * tirent leur nombre de colonnes (`repeat(var(--n), …)`), ce qu'une classe
 * statique ne sait pas faire pour deux a huit pays.
 */
const nombreDePays = (n: number) => ({ "--n": n }) as CSSProperties;

/** En-tete des colonnes de cellules : drapeau et code, aligne sur les cellules. */
function EnTetePays({ comparison, className }: { comparison: Comparison; className: string }) {
  return (
    <span className={className}>
      {comparison.profiles.map((p) => (
        <span
          key={p.country.code}
          className="flex flex-col items-center gap-0.5 text-[10px] font-medium text-muted-foreground"
          title={nomPays(p.country.code, p.country.name)}
        >
          <Flag code={p.country.code} size={14} />
          {p.country.code}
        </span>
      ))}
    </span>
  );
}

/**
 * Grille de comparaison.
 *
 * A partir de 1280 px : **pays en lignes, metriques en colonnes groupees**.
 * C'est la disposition de la planche, et la bonne a cet effectif : huit pays et
 * douze metriques tiennent en huit lignes larges, alors que l'inverse donnait
 * douze lignes etroites ou les pays se lisaient mal.
 *
 * En dessous, douze colonnes ne tiennent pas sans defilement lateral : la
 * grille passe **une metrique par ligne**, groupees par famille, chaque groupe
 * rappelant les pays en tete de ses colonnes. Memes cellules, memes paliers.
 *
 * `Heatmap` ne gere pas les en-tetes de colonnes groupes sur deux rangs ; cette
 * grille est donc ecrite ici, en reprenant la meme echelle de couleur.
 */
function ComparisonGrid({ comparison }: { comparison: Comparison }) {
  const groups = METRIC_GROUPS.filter((g) => comparison.rows.some((r) => r.metric.group === g));
  const n = comparison.profiles.length;
  const LIGNE = "sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-3";
  const CELLULES =
    "grid gap-1 grid-cols-[repeat(var(--n),minmax(0,1fr))] sm:grid-cols-[repeat(var(--n),2.75rem)]";

  const titreCellule = (pays: string, label: string, raw: number, unit: string, score: number, rank: number) =>
    `${pays} · ${label} : ${valeurUnite(raw, unit)}, score ${score} sur 100, rang ${rank} sur ${n}`;

  return (
    <>
      {/* ===== Grand écran : la disposition de la planche ===== */}
      <div className="hidden overflow-x-auto px-4 pb-1 xl:block">
        <table className="w-full border-separate border-spacing-x-0 border-spacing-y-1 text-sm">
          <thead>
            <tr>
              <th rowSpan={2} className="px-2 text-left text-xs font-medium text-muted-foreground">
                Pays
              </th>
              {groups.map((group) => (
                <th
                  key={group}
                  colSpan={comparison.rows.filter((r) => r.metric.group === group).length}
                  className="border-b border-border px-1 pb-1 text-center text-xs font-medium text-muted-foreground"
                >
                  {GROUPE[group]}
                </th>
              ))}
              <th
                rowSpan={2}
                className="px-2 text-center text-xs font-medium text-muted-foreground"
                title="Note composite SIG, sur 100 : ce n'est pas la moyenne des cases"
              >
                Score SIG
              </th>
            </tr>
            <tr>
              {groups.flatMap((group) =>
                comparison.rows
                  .filter((r) => r.metric.group === group)
                  .map((row) => (
                    <th
                      key={row.metric.key}
                      className="px-1 pb-1 text-center text-[11px] font-normal leading-tight text-muted-foreground"
                      title={`${row.metric.label}, ${uniteAffichee(row.metric.unit)}`}
                    >
                      {row.metric.label}
                    </th>
                  ))
              )}
            </tr>
          </thead>
          <tbody>
            {comparison.profiles.map((profile, countryIndex) => {
              const card = comparison.scorecards[countryIndex];
              const nom = nomPays(profile.country.code, profile.country.name);
              return (
                <tr key={profile.country.code}>
                  <th scope="row" className="whitespace-nowrap px-2 text-left">
                    <span className="flex items-center gap-1.5">
                      <Flag code={profile.country.code} size={16} />
                      <span className="text-xs font-medium text-foreground">{nom}</span>
                    </span>
                  </th>
                  {groups.flatMap((group) =>
                    comparison.rows
                      .filter((r) => r.metric.group === group)
                      .map((row) => {
                        const cell = row.cells[countryIndex];
                        return (
                          <td key={row.metric.key} className="p-0.5">
                            <div
                              className={cn(
                                "rounded-sm px-1.5 py-1.5 text-center text-[11px] font-semibold tabular-nums",
                                bandFor(cell.score)
                              )}
                              title={titreCellule(nom, row.metric.label, cell.raw, row.metric.unit, cell.score, cell.rank)}
                            >
                              {cell.score}
                            </div>
                          </td>
                        );
                      })
                  )}
                  <td className="p-0.5">
                    <div className="rounded-sm bg-muted px-1.5 py-1.5 text-center text-[11px] font-bold tabular-nums text-foreground">
                      {card.score100}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* ===== Téléphone et tablette : une métrique par ligne ===== */}
      <div className="xl:hidden" style={nombreDePays(n)}>
        {groups.map((group) => (
          <div key={group}>
            <div
              className={cn(
                "border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground",
                LIGNE
              )}
            >
              <span>{GROUPE[group]}</span>
              <EnTetePays comparison={comparison} className={cn("mt-1.5 sm:mt-0", CELLULES)} />
            </div>
            <ul className="divide-y divide-border">
              {comparison.rows
                .filter((r) => r.metric.group === group)
                .map((row) => (
                  <li key={row.metric.key} className={cn("px-4 py-2", LIGNE)}>
                    <p className="text-sm text-foreground">
                      {row.metric.label}{" "}
                      <span className="text-xs text-muted-foreground">{uniteAffichee(row.metric.unit)}</span>
                    </p>
                    <div className={cn("mt-1.5 sm:mt-0", CELLULES)}>
                      {row.cells.map((cell, i) => {
                        const pays = comparison.profiles[i].country;
                        const titre = titreCellule(
                          nomPays(pays.code, pays.name),
                          row.metric.label,
                          cell.raw,
                          row.metric.unit,
                          cell.score,
                          cell.rank
                        );
                        return (
                          <div
                            key={pays.code}
                            className={cn(
                              "rounded-sm py-1.5 text-center text-[11px] font-semibold tabular-nums",
                              bandFor(cell.score)
                            )}
                            title={titre}
                          >
                            {cell.score}
                          </div>
                        );
                      })}
                    </div>
                  </li>
                ))}
            </ul>
          </div>
        ))}
        <div className={cn("border-t border-border px-4 py-2", LIGNE)}>
          <p className="text-sm font-medium text-foreground">
            Score SIG <span className="text-xs font-normal text-muted-foreground">sur 100</span>
          </p>
          <div className={cn("mt-1.5 sm:mt-0", CELLULES)}>
            {comparison.scorecards.map((card) => (
              <div
                key={card.code}
                className="rounded-sm bg-muted py-1.5 text-center text-[11px] font-bold tabular-nums text-foreground"
                title={`${nomPays(card.code, card.name)} : note composite SIG ${card.score100} sur 100`}
              >
                {card.score100}
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

/* =========================================================================
 * Tableau détaillé : valeurs brutes, z-score et rang
 * ========================================================================= */

/**
 * Une metrique par ligne, un pays par colonne, groupees par famille comme la
 * grille. Le tableau d'origine alignait huit colonnes de « 3.2 (+0.45) » et
 * defilait de cote au telephone ; la valeur et l'ecart s'empilent desormais
 * dans la cellule, et le libelle passe au-dessus des cellules sous 1024 px.
 */
function TableauDetaille({ comparison }: { comparison: Comparison }) {
  const groups = METRIC_GROUPS.filter((g) => comparison.rows.some((r) => r.metric.group === g));
  const n = comparison.profiles.length;
  const LIGNE = "lg:grid lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-3";
  const CELLULES =
    "grid gap-1 grid-cols-[repeat(var(--n),minmax(0,1fr))] lg:grid-cols-[repeat(var(--n),4rem)]";

  return (
    <div style={nombreDePays(n)}>
      {groups.map((group) => (
        <div key={group}>
          <div
            className={cn(
              "border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground",
              LIGNE
            )}
          >
            <span>{GROUPE[group]}</span>
            <EnTetePays comparison={comparison} className={cn("mt-1.5 lg:mt-0", CELLULES)} />
          </div>
          <ul className="divide-y divide-border">
            {comparison.rows
              .filter((r) => r.metric.group === group)
              .map((row) => (
                <li key={row.metric.key} className={cn("px-4 py-2", LIGNE)}>
                  <p className="text-sm text-foreground">
                    {row.metric.label}{" "}
                    <span className="text-xs text-muted-foreground">{uniteAffichee(row.metric.unit)}</span>
                  </p>
                  <div className={cn("mt-1.5 lg:mt-0", CELLULES)}>
                    {row.cells.map((cell, i) => {
                      const pays = comparison.profiles[i].country;
                      return (
                        <div
                          key={pays.code}
                          className="text-center tabular-nums"
                          title={`${nomPays(pays.code, pays.name)} : ${valeurUnite(cell.raw, row.metric.unit)}, écart ${nombreFr(cell.z, 2, true)}, rang ${cell.rank} sur ${n}`}
                        >
                          <span
                            className={cn(
                              "block text-xs",
                              cell.rank === 1 ? "font-semibold text-foreground" : "text-muted-foreground"
                            )}
                          >
                            {nombreFr(cell.raw, 1)}
                          </span>
                          <span className="block text-[10px] text-muted-foreground">
                            {nombreFr(cell.z, 2, true)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </li>
              ))}
          </ul>
        </div>
      ))}
      <div className={cn("border-t border-border px-4 py-2.5", LIGNE)}>
        <p className="text-sm font-semibold text-foreground">
          Score composite <span className="text-xs font-normal text-muted-foreground">sur 100</span>
        </p>
        <div className={cn("mt-1.5 lg:mt-0", CELLULES)}>
          {comparison.scorecards.map((card) => (
            <span
              key={card.code}
              className="text-center text-sm font-semibold tabular-nums text-foreground"
              title={`${nomPays(card.code, card.name)} : ${card.score100} sur 100`}
            >
              {card.score100}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
 * Prévisions
 * ========================================================================= */

/** Les libelles de prevision arrivent de la donnee, deux en partie en anglais. */
const PREVISION_NOM: Record<string, string> = {
  "Inflation, avg": "Inflation moyenne",
};
const PREVISION_COURT: Record<string, string> = {
  "Croissance du PIB réel": "Croissance",
  "Inflation, avg": "Inflation",
};

/** « Solde budgétaire (% GDP) » -> nom « Solde budgétaire », unité « % du PIB ». */
function libellePrevision(indicator: string): { nom: string; court: string; unite: string } {
  const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(indicator);
  const base = m ? m[1] : indicator;
  const unite = m ? m[2].replace(/%\s*(GDP|du PIB|PIB)/i, "% du PIB") : "";
  return {
    nom: PREVISION_NOM[base] ?? base,
    court: PREVISION_COURT[base] ?? base,
    unite,
  };
}

const COLONNES_PREVISIONS =
  "grid grid-cols-[minmax(0,1fr)_3rem_3rem_3rem] items-center gap-3 sm:grid-cols-[minmax(0,1fr)_4rem_4.5rem_4.5rem_6rem] sm:gap-4";

/**
 * Comparaison des previsions : **un indicateur a la fois, un pays par ligne**.
 *
 * L'empilement par metrique donnait trente-six lignes a derouler ; la grille
 * de la planche, six metriques sur trois horizons, faisait dix-huit colonnes
 * qui defilaient de cote. Une pastille par indicateur garde les six
 * accessibles, et chaque pays tient sur une ligne lisible au telephone.
 */
function Previsions({ comparison }: { comparison: Comparison }) {
  const indicateurs = comparison.profiles[0]?.forecastRows.map((r) => r.indicator) ?? [];
  const [choix, setChoix] = useState<string | null>(null);
  const actif = choix && indicateurs.includes(choix) ? choix : indicateurs[0];
  const libelle = actif ? libellePrevision(actif) : null;

  return (
    <Bloc titre="Prévisions" sousTitre="Réalisé 2024, prévisions 2025 et 2026 de la Vue SIG, un pays par ligne">
      {!actif || !libelle ? (
        <p className="border-t border-border px-4 py-6 text-sm text-muted-foreground">
          Aucune prévision disponible pour cette sélection.
        </p>
      ) : (
        <>
          <div role="group" aria-label="Indicateur" className="flex flex-wrap items-center gap-2 px-4 pb-3">
            {indicateurs.map((indicator) => (
              <Pastille key={indicator} actif={indicator === actif} onClick={() => setChoix(indicator)}>
                {libellePrevision(indicator).court}
              </Pastille>
            ))}
          </div>

          <div
            className={cn(
              "border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground",
              COLONNES_PREVISIONS
            )}
          >
            <span className="min-w-0 truncate">
              {libelle.nom}
              {libelle.unite && <span className="font-normal">, en {libelle.unite}</span>}
            </span>
            <span className="text-right">2024</span>
            <span className="text-right">
              2025 <span className="font-normal">prév.</span>
            </span>
            <span className="text-right">
              2026 <span className="font-normal">prév.</span>
            </span>
            <span className="hidden sm:block">2023 à 2027</span>
          </div>

          <ul className="divide-y divide-border">
            {comparison.profiles.map((profile) => {
              const row = profile.forecastRows.find((r) => r.indicator === actif);
              const nom = nomPays(profile.country.code, profile.country.name);
              return (
                <li key={profile.country.code} className={cn("px-4 py-2.5 text-sm", COLONNES_PREVISIONS)}>
                  <span className="flex min-w-0 items-center gap-2">
                    <Flag code={profile.country.code} size={16} />
                    <Link
                      href={`/countries/${profile.country.code}`}
                      className="truncate font-medium text-foreground hover:underline"
                      title={nom}
                    >
                      {nom}
                    </Link>
                  </span>
                  {row ? (
                    [row.a2024, row.f2025, row.f2026].map((value, i) => (
                      <span
                        key={i}
                        className={cn(
                          "text-right tabular-nums",
                          i === 1 ? "font-semibold text-foreground" : "text-muted-foreground"
                        )}
                      >
                        {nombreFr(value, 1)}
                      </span>
                    ))
                  ) : (
                    // Une prevision absente s'ecrit absente : afficher 0,0
                    // ferait lire une donnee qui n'existe pas.
                    <span className="col-span-3 text-right text-xs text-muted-foreground">
                      Pas de prévision
                    </span>
                  )}
                  <span className="hidden sm:block">
                    {row && row.spark.length > 1 && (
                      <Sparkline data={row.spark} width={88} height={20} fill={false} />
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="border-t border-border px-4 py-2.5 text-[11px] text-muted-foreground">
            prév. = prévision. Source : prévisions de la Vue SIG.
          </p>
        </>
      )}
    </Bloc>
  );
}

/** Métrique où l'écart entre le meilleur et le moins bon est le plus large. */
function dominantMetric(comparison: Comparison): string {
  let best = { label: "l'ensemble des métriques", spread: -1 };
  for (const row of comparison.rows) {
    const zs = row.cells.map((c) => c.z);
    const spread = Math.max(...zs) - Math.min(...zs);
    if (spread > best.spread) best = { label: row.metric.label.toLowerCase(), spread };
  }
  return best.label;
}

/* =========================================================================
 * Nuage croissance / risque
 * ========================================================================= */

const SERIES_COLORS = [
  "#2563EB",
  "#059669",
  "#D97706",
  "#DC2626",
  "#7C3AED",
  "#0891B2",
  "#DB2777",
  "#65A30D",
];

/**
 * Decale les etiquettes qui se superposent.
 *
 * Deux pays aux coordonnees voisines ecrivaient leur code au meme endroit, et
 * le nuage affichait « GHABEN ». On pose les etiquettes de haut en bas et on
 * descend celles qui mordent sur une deja posee.
 */
function placeLabels<T extends { cx: number; cy: number }>(points: T[]): (T & { labelY: number })[] {
  const placed: { cx: number; labelY: number }[] = [];
  return points
    .slice()
    .sort((a, b) => a.cy - b.cy)
    .map((point) => {
      let labelY = point.cy - 11;
      // 22 px : la largeur d'un code alpha-3 a 9 px de fonte, a peu pres.
      while (
        placed.some((p) => Math.abs(p.cx - point.cx) < 22 && Math.abs(p.labelY - labelY) < 10)
      ) {
        labelY += 10;
      }
      placed.push({ cx: point.cx, labelY });
      return { ...point, labelY };
    });
}

function GrowthRiskScatter({ comparison }: { comparison: Comparison }) {
  const width = 360;
  const height = 300;
  const pad = 34;

  // Axes en écarts-types : la croissance en abscisse, la sécurité en ordonnée.
  const growth = zOf(comparison.profiles.map((p) => p.metrics.growth));
  const safety = zOf(comparison.profiles.map((p) => -p.metrics.riskScore));

  const bound = 2.2;
  const x = (z: number) => pad + ((z + bound) / (2 * bound)) * (width - 2 * pad);
  const y = (z: number) => height - pad - ((z + bound) / (2 * bound)) * (height - 2 * pad);

  return (
    <>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Croissance contre risque">
        <rect x={pad} y={pad} width={width - 2 * pad} height={height - 2 * pad} className="fill-muted/30" />
        <line x1={x(0)} x2={x(0)} y1={pad} y2={height - pad} className="stroke-border" strokeDasharray="4 3" />
        <line x1={pad} x2={width - pad} y1={y(0)} y2={y(0)} className="stroke-border" strokeDasharray="4 3" />

        {/* Les quatre quadrants nommes, comme sur la planche. */}
        <text x={pad + 5} y={pad + 11} fontSize="8.5" className="fill-muted-foreground">
          Croissance faible
        </text>
        <text x={pad + 5} y={pad + 20} fontSize="8.5" className="fill-muted-foreground">
          Risque faible
        </text>
        <text x={width - pad - 5} y={pad + 11} textAnchor="end" fontSize="8.5" className="fill-green-600 dark:fill-green-500">
          Croissance forte
        </text>
        <text x={width - pad - 5} y={pad + 20} textAnchor="end" fontSize="8.5" className="fill-green-600 dark:fill-green-500">
          Risque faible
        </text>
        <text x={pad + 5} y={height - pad - 12} fontSize="8.5" className="fill-red-600 dark:fill-red-400">
          Croissance faible
        </text>
        <text x={pad + 5} y={height - pad - 3} fontSize="8.5" className="fill-red-600 dark:fill-red-400">
          Risque élevé
        </text>
        <text x={width - pad - 5} y={height - pad - 12} textAnchor="end" fontSize="8.5" className="fill-muted-foreground">
          Croissance forte
        </text>
        <text x={width - pad - 5} y={height - pad - 3} textAnchor="end" fontSize="8.5" className="fill-muted-foreground">
          Risque élevé
        </text>

        {placeLabels(
          comparison.profiles.map((profile, i) => ({
            code: profile.country.code,
            cx: x(clamp(growth[i], bound)),
            cy: y(clamp(safety[i], bound)),
            color: SERIES_COLORS[i % SERIES_COLORS.length],
          }))
        ).map((p) => (
          <g key={p.code}>
            <circle cx={p.cx} cy={p.cy} r={7} fill={p.color} fillOpacity={0.85} />
            <text
              x={p.cx}
              y={p.labelY}
              textAnchor="middle"
              fontSize="9"
              className="fill-foreground font-semibold"
            >
              {p.code}
            </text>
          </g>
        ))}
      </svg>
      <p className="mt-1 text-[11px] text-muted-foreground">
        Quadrant supérieur droit : croissance au-dessus de la moyenne du groupe et risque en dessous.
      </p>
    </>
  );
}

function zOf(values: number[]): number[] {
  const n = values.length || 1;
  const mean = values.reduce((s, v) => s + v, 0) / n;
  const sd = Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / n);
  return values.map((v) => (sd === 0 ? 0 : (v - mean) / sd));
}

const clamp = (v: number, bound: number) => Math.max(-bound, Math.min(bound, v));

/* =========================================================================
 * Trajectoires normalisées
 * ========================================================================= */

const MOIS_COURTS = [
  "janv.", "févr.", "mars", "avr.", "mai", "juin",
  "juil.", "août", "sept.", "oct.", "nov.", "déc.",
];

/** « 2026-07 » -> « juil. 2026 ». Une autre forme de periode passe telle quelle. */
function moisCourt(period: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(period);
  const mois = m ? MOIS_COURTS[Number(m[2]) - 1] : undefined;
  return m && mois ? `${mois} ${m[1]}` : period;
}

function NormalizedTrendChart({
  series,
  timeframe,
}: {
  series: ReturnType<typeof buildNormalizedSeries>;
  timeframe: string;
}) {
  const keep = timeframe === "3m" ? 3 : timeframe === "6m" ? 6 : 12;
  const trimmed = series.map((s) => ({
    ...s,
    points: s.points.slice(-keep),
    periods: s.periods.slice(-keep),
  }));

  const width = 360;
  const height = 250;
  // 22 px a droite : l'etiquette « juil. 2026 » du dernier point est centree
  // sur le bord, et le SVG rogne ce qui deborde.
  const pad = { top: 16, right: 22, bottom: 34, left: 30 };
  const length = Math.max(...trimmed.map((s) => s.points.length), 2);
  const all = trimmed.flatMap((s) => s.points);
  const bound = Math.max(1.6, Math.ceil(Math.max(...all.map(Math.abs), 1) * 10) / 10);

  const x = (i: number) => pad.left + (i / (length - 1)) * (width - pad.left - pad.right);
  const y = (v: number) =>
    pad.top + ((bound - v) / (2 * bound)) * (height - pad.top - pad.bottom);

  return (
    <>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Trajectoires normalisées">
        {[bound, bound / 2, 0, -bound / 2, -bound].map((tick) => (
          <g key={tick}>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={y(tick)}
              y2={y(tick)}
              className="stroke-border"
              strokeDasharray={tick === 0 ? undefined : "3 3"}
            />
            <text x={pad.left - 5} y={y(tick) + 3} textAnchor="end" fontSize="8.5" className="fill-muted-foreground">
              {nombreFr(tick, 1)}
            </text>
          </g>
        ))}

        {trimmed.map((s, i) => (
          <polyline
            key={s.code}
            points={s.points.map((v, j) => `${x(j)},${y(v)}`).join(" ")}
            fill="none"
            stroke={SERIES_COLORS[i % SERIES_COLORS.length]}
            strokeWidth={2}
            strokeLinejoin="round"
          />
        ))}

        {trimmed[0]?.periods.map((period, i) =>
          i % 3 === 0 || i === length - 1 ? (
            <text key={period} x={x(i)} y={height - 20} textAnchor="middle" fontSize="8" className="fill-muted-foreground">
              {moisCourt(period)}
            </text>
          ) : null
        )}
      </svg>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {trimmed.map((s, i) => (
          <li key={s.code} className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: SERIES_COLORS[i % SERIES_COLORS.length] }}
            />
            {nomPays(s.code, s.name)}
          </li>
        ))}
      </ul>
    </>
  );
}
