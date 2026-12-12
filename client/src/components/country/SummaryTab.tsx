import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Flag } from "@/components/Flag";
import { Sparkline } from "@/components/dashboard/Sparkline";
import { ScoreBar } from "@/components/common/ScoreGauge";
import { countryTimeline, marketSnapshot, strategicSectors } from "@/data/mockDashboard";
import { STATIC_COUNTRIES, STATIC_INDICATORS } from "@/data/mockData";
import type { CountryProfile, ProfileKpi } from "@/data/countryProfile";
import {
  ARetenir,
  Bloc,
  Chiffre,
  LienSuite,
  OutlookBadge,
  Pastille,
  Point,
  SousTitre,
  Statut,
  aLaFrancaise,
  dateLongue,
  ecartKpi,
  libelleKpi,
  libellePilier,
  libellePolitique,
  periodeFr,
  referenceKpi,
  tonDe,
} from "@/components/country/shared";
import { DYNAMIQUE, libelleRegime, libelleRevenu, nombreFr, nomPays, nomRegion, pourcentFr } from "@/lib/libelles";
import { cn } from "@/lib/utils";

/**
 * Onglet Summary — planche P2.
 *
 * La planche organise la page en six rangees : House View et 6 KPI, puis
 * regime / trajectoire / revisions, previsions et pairs, secteurs et risques,
 * frise et marches, enfin le triptyque de bas de page. L'ordre et les
 * proportions suivent la maquette.
 *
 * Toutes les valeurs chiffrees viennent du profil pays, donc changent avec le
 * selecteur. Les blocs encore adosses aux fixtures Cote d'Ivoire (secteurs,
 * frise, marches) sont signales comme tels : ils dependent du module 9 et du
 * produit marches/portefeuille.
 *
 * Refonte du 2026-12-11 : l'ordre des rangees ne bouge pas. La Vue SIG et
 * les six chiffres partagent une seule bande, comme sur l'accueil ; les
 * tableaux (previsions, risques, marches) deviennent des listes qui tiennent
 * au telephone sans defiler de cote ; les tuiles d'icones et les pastilles
 * « High Impact » laissent place a un point suivi du mot ; tout s'ecrit en
 * francais (virgule, vrai signe moins, « pt » et « pb »), **a l'affichage
 * seulement** — le profil garde ses valeurs anglaises, sur lesquelles on
 * compare. Les blocs d'exemple disent desormais en clair qu'ils montrent la
 * Cote d'Ivoire : « Fixture » ne parlait qu'aux developpeurs.
 */

/** Cible de couverture de la beta, arretee avec l'equipe produit. */
const TARGET_COUNTRIES = 208;
const TARGET_INDICATORS = 156;

export function SummaryTab({ profile }: { profile: CountryProfile }) {
  const { houseView, kpis, rating, regime, metrics } = profile;

  return (
    <div className="space-y-6">
      {/* ===== 1. Vue SIG + 6 chiffres clés, une seule bande ===== */}
      {/* La Vue SIG passe au-dessus des chiffres, comme sur l'accueil : dans
          un tiers de largeur, le seul texte rédigé de l'onglet se repliait
          sur quinze lignes et étirait toute la rangée. */}
      <section className="card-surface grid gap-px overflow-hidden bg-border [&>*]:bg-card">
        <div className="px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <h2 className="text-base font-semibold text-foreground">Vue SIG</h2>
            <OutlookBadge outlook={houseView.stance} />
          </div>
          <ul className="mt-2 grid gap-x-8 gap-y-1.5 text-sm leading-relaxed text-muted-foreground lg:grid-cols-2">
            {houseView.bullets.map((bullet) => (
              <li key={bullet} className="flex gap-2">
                <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-muted-foreground" />
                {bullet}
              </li>
            ))}
          </ul>
          <LienSuite href={`/countries/${profile.country.code}/qualitative`} className="mt-2">
            Lire la vue complète
          </LienSuite>
        </div>

        {/* La bande dans son propre conteneur : `[&>*]:bg-card` ne doit
            peindre que ce conteneur, pas la grille dont le fond fait les filets. */}
        <div>
          <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-3 xl:grid-cols-6 [&>*]:bg-card">
            {kpis.map((kpi) => (
              <CaseKpi key={kpi.id} kpi={kpi} riskScore={metrics.riskScore} />
            ))}
          </div>
        </div>
      </section>

      {/* ===== 2. Régime + trajectoire + révisions ===== */}
      {/* Sur tablette, la courbe prend la première ligne entière et les deux
          listes se partagent la seconde ; au-delà de 1280 px, l'ordre de la
          maquette revient : régime, courbe, révisions. */}
      <section className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
        <RegimeBloc profile={profile} />

        <Bloc
          titre="Croissance du PIB réel"
          sousTitre="En %, de 2021 à 2027"
          className="md:order-first md:col-span-2 xl:order-none"
        >
          <div className="px-4 pb-2">
            <GdpChart profile={profile} />
          </div>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="inline-block w-4 border-t-2 border-blue-600" />
              Réalisé
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className="inline-block w-4 border-t-2 border-dashed border-blue-600" />
              Prévision
            </span>
            <span>Source : SIG, FMI</span>
          </p>
        </Bloc>

        <Bloc
          titre="Ce qui a changé depuis la dernière revue"
          sousTitre={`Revue du ${dateLongue(rating.reviewDate)}`}
        >
          <ul className="divide-y divide-border border-t border-border">
            {kpis
              .filter((k) => k.id !== "risk")
              .slice(0, 4)
              .map((kpi) => (
                <li key={kpi.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-foreground">{libelleKpi(kpi)}</span>
                    <span className="block text-xs tabular-nums text-muted-foreground">
                      Avant : {aLaFrancaise(kpi.previous)}
                    </span>
                  </span>
                  <Pastille ton={tonDe(kpi.delta, kpi.polarity)}>{ecartKpi(kpi)}</Pastille>
                </li>
              ))}
          </ul>
          <div className="border-t border-border px-4 py-2.5">
            <LienSuite href={`/countries/${profile.country.code}/notation`}>
              Voir les revues précédentes
            </LienSuite>
          </div>
        </Bloc>
      </section>

      {/* ===== 3. Prévisions + positionnement ===== */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Bloc
          titre="Synthèse des prévisions"
          sousTitre="2023 et 2024 réalisés, « p » : prévision SIG"
          className="xl:col-span-2"
        >
          <PrevisionsListe profile={profile} />
          <p className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
            Source : prévisions SIG
          </p>
          <ARetenir>
            La trajectoire 2025-2027 suppose un régime{" "}
            {libelleRegime(regime.regime).toLowerCase()} maintenu et une politique monétaire{" "}
            {libellePolitique(regime.policyStance).toLowerCase()} inchangée. Un décrochage de la
            croissance sous {pourcentFr(metrics.growth - 1.5)} invaliderait ce profil.
          </ARetenir>
        </Bloc>

        <PeerPositioning profile={profile} />
      </section>

      {/* ===== 4. Secteurs + risques ===== */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <SecteursBloc />
        <RisquesBloc profile={profile} />
      </section>

      {/* ===== 5. Agenda + marchés ===== */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <AgendaBloc />
        <MarcheBloc />
      </section>

      {/* ===== 6. Priorités, confiance, notes de couverture ===== */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Bloc titre="Ce qui compte maintenant">
          <ul className="divide-y divide-border border-t border-border">
            {buildWhatMatters(profile).map((item) => (
              <li key={item} className="px-4 py-2.5 text-sm leading-relaxed text-muted-foreground">
                {item}
              </li>
            ))}
          </ul>
        </Bloc>

        <Bloc titre="Sources et confiance des données">
          <div className="px-4 pb-3">
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
              <span className="text-xs text-muted-foreground">Confiance globale</span>
              <span className="text-sm font-semibold text-foreground">
                {rating.confidence >= 75 ? "Élevée" : rating.confidence >= 55 ? "Correcte" : "Faible"}
                <span className="ml-1.5 text-xs font-normal tabular-nums text-muted-foreground">
                  {rating.confidence}
                  {" "}%
                </span>
              </span>
            </div>
            <ScoreBar value={rating.confidence} max={100} />
          </div>

          <dl className="divide-y divide-border border-t border-border">
            <LigneCouverture label="Pays couverts" valeur={String(STATIC_COUNTRIES.length)} note={`sur ${TARGET_COUNTRIES}`} />
            <LigneCouverture label="Indicateurs" valeur={String(STATIC_INDICATORS.length)} note={`sur ${TARGET_INDICATORS}`} />
            <LigneCouverture label="Fraîcheur" valeur={periodeFr(regime.period)} note="dernier arrêté" />
          </dl>

          <div className="border-t border-border px-4 py-2.5">
            <LienSuite href={`/countries/${profile.country.code}/notation`}>Méthodologie et sources</LienSuite>
          </div>
        </Bloc>

        <Bloc titre="Notes de couverture">
          <ul className="divide-y divide-border border-t border-border">
            {[
              `Prévisions mises à jour le ${dateLongue(rating.reviewDate)}.`,
              "La fréquence des données varie selon l'indicateur.",
              "Les scores sont une sortie de modèle ; l'orientation relève du jugement analyste.",
              "Utilisez le screener pour comparer les pays et construire une liste de suivi.",
            ].map((note) => (
              <li key={note} className="px-4 py-2.5 text-sm leading-relaxed text-muted-foreground">
                {note}
              </li>
            ))}
          </ul>
        </Bloc>
      </section>
    </div>
  );
}

/* =========================================================================
 * Chiffres clés
 * ========================================================================= */

/** Trois paliers du score de risque sur 100 : plus haut, plus risque. */
function niveauRisque(score: number): { mot: string; point: string } {
  if (score >= 60) return { mot: "Élevé", point: "bg-red-500" };
  if (score >= 40) return { mot: "Moyen", point: "bg-amber-500" };
  return { mot: "Faible", point: "bg-green-500" };
}

function CaseKpi({ kpi, riskScore }: { kpi: ProfileKpi; riskScore: number }) {
  const risque = kpi.id === "risk" ? niveauRisque(riskScore) : null;
  return (
    <Chiffre
      label={libelleKpi(kpi)}
      valeur={
        risque ? (
          <span className="inline-flex items-center gap-2">
            <Point className={risque.point} />
            {risque.mot}
            <span className="text-xs font-normal text-muted-foreground">{riskScore}/100</span>
          </span>
        ) : (
          aLaFrancaise(kpi.value)
        )
      }
    >
      <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-muted-foreground">
        <Pastille ton={tonDe(kpi.delta, kpi.polarity)}>{ecartKpi(kpi)}</Pastille>
        {referenceKpi(kpi.deltaLabel)}
      </p>
      <Sparkline
        data={kpi.spark}
        width={180}
        height={28}
        color={kpi.polarity === "lowerBetter" ? "#D97706" : "#2563EB"}
        className="mt-2 w-full"
      />
    </Chiffre>
  );
}

/* =========================================================================
 * Régime macro
 * ========================================================================= */

/** Les libelles des lignes de regime, ecrits par le profil en partie en anglais. */
const LIGNE: Record<string, string> = {
  Regime: "Régime",
  "Régime de croissance": "Régime de croissance",
  "Inflation Regime": "Régime d'inflation",
  "External Position": "Position extérieure",
  "Fiscal Stance": "Marges budgétaires",
  "Policy Stance": "Politique monétaire",
  "Cycle Position": "Position dans le cycle",
};

const VALEUR: Record<string, string> = {
  // Croissance
  "Above Potential": "Au-dessus du potentiel",
  "At Potential": "Au potentiel",
  "Below Potential": "Sous le potentiel",
  Contracting: "En contraction",
  // Inflation : niveau, puis sens
  Elevated: "Élevée",
  Moderate: "Modérée",
  Subdued: "Contenue",
  easing: "en reflux",
  rising: "en hausse",
  stable: "stable",
  // Position exterieure
  Comfortable: "Confortable",
  Adequate: "Adéquate",
  Stretched: "Tendue",
  // Marges budgetaires
  "Ample space": "Amples",
  "Limited space": "Limitées",
  Constrained: "Contraintes",
  // Cycle
  "Mid-to-late expansion": "Milieu à fin d'expansion",
  "Early expansion": "Début d'expansion",
  "Mid expansion": "Milieu d'expansion",
  "Late cycle / inflection": "Fin de cycle, point d'inflexion",
  "Late cycle under stress": "Fin de cycle sous tension",
  Contraction: "Contraction",
};

/** Une valeur de ligne de regime, en francais. Une forme inconnue passe telle quelle. */
function valeurLigne(label: string, value: string): string {
  if (label === "Regime") {
    const [nom, dynamique] = value.split(" / ");
    const mot = dynamique ? DYNAMIQUE[dynamique]?.mot.toLowerCase() ?? dynamique : null;
    return mot ? `${libelleRegime(nom)}, ${mot}` : libelleRegime(nom);
  }
  if (label === "Policy Stance") return libellePolitique(value);
  if (label === "Inflation Regime" && value.includes(" & ")) {
    const [niveau, sens] = value.split(" & ");
    return `${VALEUR[niveau] ?? niveau}, ${VALEUR[sens] ?? sens}`;
  }
  return VALEUR[value] ?? value;
}

function RegimeBloc({ profile }: { profile: CountryProfile }) {
  const dynamique = DYNAMIQUE[profile.regime.momentum];
  return (
    <Bloc titre="Régime macroéconomique">
      <dl className="divide-y divide-border border-t border-border">
        {profile.regimeLines.map((line) => (
          <div key={line.label} className="flex items-baseline justify-between gap-3 px-4 py-2">
            <dt className="text-xs text-muted-foreground">{LIGNE[line.label] ?? line.label}</dt>
            <dd className="flex items-center gap-1.5 text-right text-sm font-medium text-foreground">
              {line.label === "Regime" && dynamique && <Point className={dynamique.point} />}
              {valeurLigne(line.label, line.value)}
            </dd>
          </div>
        ))}
      </dl>
    </Bloc>
  );
}

/* =========================================================================
 * Trajectoire de croissance
 * ========================================================================= */

function GdpChart({ profile }: { profile: CountryProfile }) {
  const data = profile.gdpPath;
  const width = 360;
  const height = 180;
  const pad = { top: 16, right: 12, bottom: 26, left: 34 };

  const values = data.map((d) => d.actual ?? d.forecast ?? 0);
  const min = Math.min(...values) - 1;
  const max = Math.max(...values) + 1;
  const range = max - min || 1;

  const x = (i: number) => pad.left + (i / (data.length - 1)) * (width - pad.left - pad.right);
  const y = (v: number) => pad.top + ((max - v) / range) * (height - pad.top - pad.bottom);

  const actualPoints = data
    .map((d, i) => (d.actual === null ? null : `${x(i)},${y(d.actual)}`))
    .filter(Boolean)
    .join(" ");

  // La prévision reprend au dernier point réalisé, sinon la courbe est coupée.
  const lastActualIndex = data.reduce((acc, d, i) => (d.actual !== null ? i : acc), -1);
  const forecastPoints = data
    .map((d, i) => {
      if (i === lastActualIndex && d.actual !== null) return `${x(i)},${y(d.actual)}`;
      return d.forecast === null ? null : `${x(i)},${y(d.forecast)}`;
    })
    .filter(Boolean)
    .join(" ");

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full"
      role="img"
      aria-label={`Croissance du PIB réel de ${nomPays(profile.country.code, profile.country.name)}, de 2021 à 2027, prévisions en pointillés`}
    >
      {[0, 1, 2, 3].map((g) => {
        const gy = pad.top + (g / 3) * (height - pad.top - pad.bottom);
        return (
          <g key={g}>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={gy}
              y2={gy}
              className="stroke-border"
              strokeDasharray="3 3"
            />
            <text x={pad.left - 6} y={gy + 3} textAnchor="end" fontSize="10" className="fill-muted-foreground">
              {nombreFr(max - (g / 3) * range, 1)}
            </text>
          </g>
        );
      })}

      {actualPoints && (
        <polyline
          points={actualPoints}
          fill="none"
          stroke="#2563EB"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
      {forecastPoints && (
        <polyline
          points={forecastPoints}
          fill="none"
          stroke="#2563EB"
          strokeWidth={2}
          strokeDasharray="5 4"
          strokeLinejoin="round"
        />
      )}

      {/* « 2025F » s'affiche « 2025 » : la ligne pointillée et la légende
          disent déjà qu'il s'agit d'une prévision. */}
      {data.map((d, i) => (
        <text key={d.year} x={x(i)} y={height - 8} textAnchor="middle" fontSize="10" className="fill-muted-foreground">
          {d.year.replace(/F$/, "")}
        </text>
      ))}

      {data.map((d, i) => {
        const value = d.actual ?? d.forecast;
        return value === null || value === undefined ? null : (
          <circle key={`pt-${d.year}`} cx={x(i)} cy={y(value)} r={2.6} fill="#2563EB" />
        );
      })}
    </svg>
  );
}

/** Priorités de suivi, déduites des points faibles de la notation. */
function buildWhatMatters(profile: CountryProfile): string[] {
  const { rating, regime, metrics } = profile;
  const frein = rating.negativeDrivers[0];
  return [
    `Trajectoire de politique monétaire : orientation ${libellePolitique(regime.policyStance).toLowerCase()}, taux directeur à ${pourcentFr(metrics.policyRate, 2)}.`,
    `${frein ? libellePilier(frein.label) : "Profil de risque"} : ${frein?.rationale ?? "principal frein à la notation."}`,
    `Déclencheur de révision haussière : ${rating.upgradeTriggers[0] ?? "à définir"}.`,
    `Point de vigilance : ${rating.downgradeTriggers[0] ?? "à définir"}.`,
  ];
}

function LigneCouverture({ label, valeur, note }: { label: string; valeur: string; note: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-4 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-right">
        <span className="text-sm font-semibold tabular-nums text-foreground">{valeur}</span>
        <span className="ml-1 text-xs text-muted-foreground">{note}</span>
      </dd>
    </div>
  );
}

/* =========================================================================
 * Synthèse des prévisions
 * ========================================================================= */

/** Les libelles du profil, dont deux restaient en anglais (« avg », « GDP »). */
const INDICATEUR: Record<string, string> = {
  "Inflation, avg (%)": "Inflation moyenne (%)",
  "Solde budgétaire (% GDP)": "Solde budgétaire (% du PIB)",
};

const ANNEES = [
  { cle: "a2023", label: "2023" },
  { cle: "a2024", label: "2024" },
  { cle: "f2025", label: "2025p" },
  { cle: "f2026", label: "2026p" },
  { cle: "f2027", label: "2027p" },
] as const;

const COLONNES_PREVISIONS =
  "md:grid md:grid-cols-[minmax(0,1fr)_repeat(5,3.5rem)_4.5rem] md:items-center md:gap-3";

function PrevisionsListe({ profile }: { profile: CountryProfile }) {
  return (
    <>
      <div
        className={cn(
          "hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground",
          COLONNES_PREVISIONS
        )}
      >
        <span>Indicateur</span>
        {ANNEES.map((a) => (
          <span key={a.cle} className="text-right">
            {a.label}
          </span>
        ))}
        <span className="text-center">Tendance</span>
      </div>

      <ul className="divide-y divide-border border-t border-border md:border-t-0">
        {profile.forecastRows.map((row) => (
          <li key={row.indicator} className={cn("px-4 py-2.5 text-sm", COLONNES_PREVISIONS)}>
            <span className="flex items-center justify-between gap-3">
              <span className="min-w-0 font-medium text-foreground">
                {INDICATEUR[row.indicator] ?? row.indicator}
              </span>
              <span className="shrink-0 md:hidden">
                <Sparkline data={row.spark} color="#2563EB" width={56} height={18} fill={false} />
              </span>
            </span>

            {/* Telephone : les cinq annees sur une ligne, l'annee au-dessus du chiffre. */}
            <span className="mt-1.5 grid grid-cols-5 gap-1 md:hidden">
              {ANNEES.map((a) => (
                <span key={a.cle} className="text-center">
                  <span className="block text-[11px] text-muted-foreground">{a.label}</span>
                  <span
                    className={cn(
                      "block tabular-nums",
                      a.cle === "f2025" ? "font-semibold text-foreground" : "text-muted-foreground"
                    )}
                  >
                    {nombreFr(row[a.cle], 1)}
                  </span>
                </span>
              ))}
            </span>

            {ANNEES.map((a) => (
              <span
                key={a.cle}
                className={cn(
                  "hidden text-right tabular-nums md:block",
                  a.cle === "f2025"
                    ? "font-semibold text-foreground"
                    : a.cle.startsWith("a")
                      ? "text-muted-foreground"
                      : "text-foreground"
                )}
              >
                {nombreFr(row[a.cle], 1)}
              </span>
            ))}
            <span className="hidden justify-center md:flex">
              <Sparkline data={row.spark} color="#2563EB" width={64} height={22} />
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/* =========================================================================
 * Positionnement relatif
 * ========================================================================= */

type PeerMetric = "growth" | "inflation" | "fiscal" | "score";

const PEER_METRICS: { key: PeerMetric; label: string; format: (v: number) => string }[] = [
  { key: "growth", label: "Croissance du PIB", format: (v) => pourcentFr(v) },
  { key: "inflation", label: "Inflation", format: (v) => pourcentFr(v) },
  { key: "fiscal", label: "Solde budgétaire", format: (v) => `${pourcentFr(v)} du PIB` },
  { key: "score", label: "Score SIG", format: (v) => `${nombreFr(v, 1)}/10` },
];

/** « Africa » -> « Afrique » ; « Revenu Lower-Middle » -> « Revenu intermédiaire inférieur ». */
function groupeFr(groupe: string): string {
  return groupe.startsWith("Revenu ")
    ? `Revenu ${libelleRevenu(groupe.slice("Revenu ".length)).toLowerCase()}`
    : nomRegion(groupe);
}

function PeerPositioning({ profile }: { profile: CountryProfile }) {
  const [metric, setMetric] = useState<PeerMetric>("growth");
  const active = PEER_METRICS.find((m) => m.key === metric)!;
  const peers = profile.peers;
  const groupe = groupeFr(profile.peerGroup);

  const values = peers.map((p) => p[metric]);
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 0);
  const span = max - min || 1;
  const average = values.reduce((s, v) => s + v, 0) / values.length;

  // Barres et ligne de moyenne partagent la meme echelle, sinon la reference
  // ne voudrait rien dire.
  const toPct = (value: number) => ((value - min) / span) * 100;

  const selectClass =
    "h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

  return (
    <Bloc
      titre="Positionnement face aux pairs"
      action={
        <>
          <select
            value={profile.peerGroup}
            disabled
            aria-label="Groupe de comparaison"
            title="Le groupe se replie sur la tranche de revenu quand la région compte moins de deux pairs. Il deviendra sélectionnable avec le module 1."
            className={cn(selectClass, "max-w-[11rem] opacity-70")}
          >
            <option value={profile.peerGroup}>{groupe}</option>
          </select>
          <select
            value={metric}
            onChange={(e) => setMetric(e.target.value as PeerMetric)}
            aria-label="Mesure comparée"
            className={selectClass}
          >
            {PEER_METRICS.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        </>
      }
    >
      <div className="relative mx-4 mb-3">
        {/* Ligne de moyenne du groupe, comme la maquette. */}
        <div
          className="pointer-events-none absolute inset-y-0 z-10 border-l border-dashed border-foreground/40"
          style={{ left: `${toPct(average)}%` }}
          aria-hidden="true"
        />

        <ul className="space-y-2.5">
          {peers.map((peer) => {
            const value = peer[metric];
            const isSelf = peer.code === profile.country.code;
            return (
              <li key={peer.code}>
                <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Flag code={peer.code} size={14} />
                    <span className={isSelf ? "truncate font-semibold text-foreground" : "truncate text-muted-foreground"}>
                      {nomPays(peer.code, peer.name)}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-foreground">{active.format(value)}</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={isSelf ? "h-full rounded-full bg-primary" : "h-full rounded-full bg-slate-400 dark:bg-slate-500"}
                    style={{ width: `${Math.max(toPct(value), 2)}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
        <span aria-hidden="true" className="inline-block h-3 border-l border-dashed border-foreground/40" />
        Moyenne du groupe ({groupe}) : {active.format(average)}
        <span className="ml-auto">Source : FMI, SIG</span>
      </p>
    </Bloc>
  );
}

/* =========================================================================
 * Secteurs stratégiques (exemple Côte d'Ivoire)
 * ========================================================================= */

/** L'impact strategique d'un secteur : un poids, pas un danger, d'ou le vert. */
const IMPACT: Record<string, { mot: string; point: string }> = {
  High: { mot: "élevé", point: "bg-green-500" },
  Medium: { mot: "moyen", point: "bg-amber-500" },
  Low: { mot: "faible", point: "bg-muted-foreground" },
};

function SecteursBloc() {
  return (
    <Bloc
      titre="Secteurs stratégiques et chaînes de valeur"
      sousTitre="Exemple de la Côte d'Ivoire, en attendant le module sectoriel"
      className="xl:col-span-2"
    >
      <div className="grid divide-y divide-border border-t border-border sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        {strategicSectors.map((sector) => {
          const impact = IMPACT[sector.impact] ?? { mot: sector.impact, point: "bg-muted-foreground" };
          return (
            <article key={sector.name} className="px-4 py-3">
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <SousTitre>{sector.name}</SousTitre>
                <Statut point={impact.point} mot={`Impact ${impact.mot}`} className="font-normal text-muted-foreground" />
              </div>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{sector.summary}</p>

              <dl className="mt-3 grid grid-cols-3 gap-3">
                {sector.stats.map((stat) => (
                  <div key={stat.label} className="min-w-0">
                    <dt className="text-[11px] leading-tight text-muted-foreground">{stat.label}</dt>
                    <dd className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
                      {aLaFrancaise(stat.value)}
                    </dd>
                  </div>
                ))}
              </dl>

              <p className="mt-3 text-xs text-muted-foreground">
                Orientation : <span className="font-medium text-foreground">{sector.outlook}</span>
              </p>

              <p className="mt-2 text-xs font-medium text-foreground">Priorités</p>
              <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
                {sector.drivers.map((driver) => (
                  <li key={driver} className="flex gap-2">
                    <span aria-hidden="true" className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-muted-foreground" />
                    {driver}
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
    </Bloc>
  );
}

/* =========================================================================
 * Risques, dérivés des piliers de notation
 * ========================================================================= */

const RISK_LABEL: Record<string, string> = {
  macroStrength: "Demande et croissance",
  macroResilience: "Résilience macro",
  fiscalCapacity: "Budgétaire",
  externalResilience: "Externe",
  politicalInstitutionalQuality: "Politique & gouvernance",
  structuralOpportunity: "Structurel",
  marketAttractiveness: "Marché",
};

/** Point de surveillance associé à chaque pilier. */
const RISK_MONITOR: Record<string, string> = {
  macroStrength: "Croissance mondiale, demande externe",
  macroResilience: "Amortisseurs et marges de manœuvre",
  fiscalCapacity: "Recettes, charge de la dette",
  externalResilience: "Réserves, termes de l'échange",
  politicalInstitutionalQuality: "Élections, réformes",
  structuralOpportunity: "Exécution des investissements",
  marketAttractiveness: "Spread souverain, liquidité",
};

/** Un pilier bien note est un risque faible : l'echelle est inversee. */
const NIVEAU_PILIER = {
  Low: { mot: "Faible", point: "bg-green-500" },
  Medium: { mot: "Moyen", point: "bg-amber-500" },
  High: { mot: "Élevé", point: "bg-red-500" },
};

function RisquesBloc({ profile }: { profile: CountryProfile }) {
  const levelOf = (score: number) => (score >= 6.5 ? "Low" : score >= 4.5 ? "Medium" : "High");

  return (
    <Bloc titre="Risques par pilier" sousTitre="Dérivés des 7 piliers de la notation (module 5)">
      <ul className="divide-y divide-border border-t border-border">
        {profile.rating.pillars.map((pillar) => {
          const niveau = NIVEAU_PILIER[levelOf(pillar.score)];
          return (
            <li key={pillar.key} className="px-4 py-2.5">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 text-sm font-medium text-foreground">
                  {RISK_LABEL[pillar.key] ?? libellePilier(pillar.label)}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <Statut point={niveau.point} mot={niveau.mot} />
                  <Evolution vsPrior={pillar.vsPrior} />
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">À suivre : {RISK_MONITOR[pillar.key] ?? "—"}</p>
            </li>
          );
        })}
      </ul>
      <div className="border-t border-border px-4 py-2.5">
        <LienSuite href={`/countries/${profile.country.code}/notation`}>
          Voir le tableau de bord des risques
        </LienSuite>
      </div>
    </Bloc>
  );
}

/** Évolution du pilier depuis la revue précédente : une flèche, et son sens en toutes lettres. */
function Evolution({ vsPrior }: { vsPrior: number }) {
  const sens = vsPrior > 0.03 ? "hausse" : vsPrior < -0.03 ? "baisse" : "stable";
  const texte =
    sens === "hausse"
      ? "Pilier en amélioration depuis la revue précédente"
      : sens === "baisse"
        ? "Pilier en dégradation depuis la revue précédente"
        : "Pilier stable depuis la revue précédente";
  const Icone = sens === "hausse" ? ArrowUpRight : sens === "baisse" ? ArrowDownRight : Minus;
  return (
    <span title={texte} className="inline-flex">
      <Icone
        aria-hidden="true"
        className={cn(
          "h-3.5 w-3.5",
          sens === "hausse"
            ? "text-green-600 dark:text-green-500"
            : sens === "baisse"
              ? "text-red-600 dark:text-red-400"
              : "text-muted-foreground"
        )}
      />
      <span className="sr-only">{texte}</span>
    </span>
  );
}

/* =========================================================================
 * Agenda et marchés (exemples)
 * ========================================================================= */

const ETIQUETTE: Record<string, string> = {
  Policy: "Politique monétaire",
  Fiscal: "Budget",
  Event: "Événement",
  Forecast: "Prévisions",
};

function AgendaBloc() {
  return (
    <Bloc titre="Agenda politique et événements" sousTitre="Exemple, en attendant le calendrier (module 9)">
      <ol className="divide-y divide-border border-t border-border">
        {countryTimeline.map((event) => (
          <li key={event.title} className="flex gap-3 px-4 py-2.5">
            <span className="w-28 shrink-0 text-xs font-medium tabular-nums text-foreground">
              {dateLongue(event.date)}
            </span>
            <span className="min-w-0">
              <span className="block text-sm text-foreground">{event.title}</span>
              <span className="block text-xs text-muted-foreground">{ETIQUETTE[event.tag] ?? event.tag}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="border-t border-border px-4 py-2.5">
        <LienSuite href="/calendar">Voir le calendrier complet</LienSuite>
      </div>
    </Bloc>
  );
}

const COLONNES_MARCHE =
  "md:grid md:grid-cols-[minmax(0,1fr)_5.5rem_5rem_6.5rem_5rem] md:items-center md:gap-4";

/** Le signe d'une variation deja mise en forme (« -18 bps », « +2.3% »). */
function signeDe(texte: string): number {
  const t = texte.trim();
  return t.startsWith("-") ? -1 : t.startsWith("+") ? 1 : 0;
}

function MarcheBloc() {
  return (
    <Bloc
      titre="Aperçu de marché"
      sousTitre="Exemple, en attendant le produit marchés et portefeuille"
      className="xl:col-span-2"
    >
      <div
        className={cn(
          "hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground",
          COLONNES_MARCHE
        )}
      >
        <span>Indicateur</span>
        <span className="text-right">Dernier</span>
        <span className="text-right">1 mois</span>
        <span className="text-right">Depuis janvier</span>
        <span className="text-center">12 mois</span>
      </div>

      <ul className="divide-y divide-border border-t border-border md:border-t-0">
        {marketSnapshot.map((metric) => {
          const mois = (
            <Pastille ton={tonDe(signeDe(metric.change), metric.polarity)}>{aLaFrancaise(metric.change)}</Pastille>
          );
          const annee = (
            <Pastille ton={tonDe(signeDe(metric.ytd), metric.polarity)}>{aLaFrancaise(metric.ytd)}</Pastille>
          );
          return (
            <li key={metric.label} className={cn("px-4 py-2.5 text-sm", COLONNES_MARCHE)}>
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 font-medium text-foreground">{metric.label}</span>
                <span className="shrink-0 font-semibold tabular-nums text-foreground md:hidden">
                  {aLaFrancaise(metric.value)}
                </span>
              </span>

              {/* Telephone : les deux variations sous le nom. */}
              <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground md:hidden">
                <span className="inline-flex items-center gap-1.5">1 mois {mois}</span>
                <span className="inline-flex items-center gap-1.5">depuis janvier {annee}</span>
              </span>

              <span className="hidden text-right font-semibold tabular-nums text-foreground md:block">
                {aLaFrancaise(metric.value)}
              </span>
              <span className="hidden text-right md:block">{mois}</span>
              <span className="hidden text-right md:block">{annee}</span>
              <span className="hidden justify-center md:flex">
                <Sparkline
                  data={metric.spark}
                  width={72}
                  height={22}
                  fill={false}
                  color={metric.polarity === "lowerBetter" ? "#059669" : "#2563EB"}
                />
              </span>
            </li>
          );
        })}
      </ul>
      <div className="border-t border-border px-4 py-2.5">
        <LienSuite href="/markets">Voir le tableau de bord marchés</LienSuite>
      </div>
    </Bloc>
  );
}
