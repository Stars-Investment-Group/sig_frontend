import type { ReactNode } from "react";
import { Link } from "wouter";
import { ArrowDownRight, ArrowUpRight, Info } from "lucide-react";
import { Flag } from "@/components/Flag";
import { Button } from "@/components/ui/button";
import { ScoreBar } from "@/components/common/ScoreGauge";
import { Waterfall, type WaterfallStep } from "@/components/common/Waterfall";
import {
  ARetenir,
  Bloc,
  Chiffre,
  MODEL_DISCLAIMER,
  Pastille,
  SousTitre,
  dateLongue,
  libellePilier,
  libelleSurveillance,
  periodeFr,
  tonDe,
} from "@/components/country/shared";
import type { CountryProfile } from "@/data/countryProfile";
import { PILLAR_WEIGHTS, STATIC_RATINGS, STATIC_COUNTRIES } from "@/data/mockData";
import type { CountryRating, PillarKey } from "@shared/schema";
import { cn } from "@/lib/utils";
import { DYNAMIQUE, PERSPECTIVE, nomPays, nombreFr, pourcentFr } from "@/lib/libelles";

/**
 * Onglet Notation & Risk — planche P6, module 5.
 *
 * La planche numerote ses dix sections et ouvre sur un bandeau de **cinq
 * cartes** distinctes plutot qu'un bloc unique. L'ordre et la numerotation sont
 * repris tels quels : c'est ainsi qu'un analyste cite une section en reunion.
 *
 * C'est l'onglet dont le contrat est le plus complet : les 7 piliers, leurs
 * ponderations et le score composite sont types dans `shared/schema.ts`, donc
 * tout ce qui est affiche ici se branchera tel quel.
 *
 * Refonte du 2026-12-11 : les cinq cartes deviennent une bande de chiffres ;
 * les tableaux (piliers, decomposition, facteurs, pairs) deviennent des listes
 * lisibles au telephone sans defilement horizontal ; perspective et
 * surveillance sont un point de couleur suivi du mot francais ; les tuiles
 * d'icones de la gouvernance disparaissent. Les noms des piliers et du statut
 * de surveillance viennent de `shared.tsx`, pour que Synthese et Notation
 * disent les memes mots. La donnee reste anglaise (« Macro Strength »,
 * « On Watch · Negative ») : seul l'ecran la traduit. Aucun calcul n'a change.
 */

/* =========================================================================
 * Derivations en attente du backend
 * ========================================================================= */

interface Scenario {
  name: string;
  score: number;
  probability: number;
  note: string;
  /** Couleur du point devant le nom du scenario. */
  tone: string;
}

/** Probabilites inclinees par l'orientation : la somme reste a 100. */
const PROBABILITIES: Record<CountryRating["outlook"], [number, number, number, number]> = {
  Positive: [26, 52, 16, 6],
  Stable: [20, 55, 18, 7],
  Negative: [13, 50, 26, 11],
};

function buildScenarios(rating: CountryRating): Scenario[] {
  const [up, base, down, stress] = PROBABILITIES[rating.outlook];
  const s = rating.compositeScore;
  return [
    {
      name: "Downside",
      score: Math.max(0, Math.round((s - 0.7) * 10) / 10),
      probability: down,
      note: "Dégradation du momentum sans rupture du cadre macro.",
      tone: "bg-red-500",
    },
    {
      name: "Base Case",
      score: s,
      probability: base,
      note: "Trajectoire centrale du modèle, politiques inchangées.",
      tone: "bg-blue-500",
    },
    {
      name: "Upside",
      score: Math.min(10, Math.round((s + 0.6) * 10) / 10),
      probability: up,
      note: "Déclencheurs de révision haussière atteints sur deux piliers.",
      tone: "bg-green-500",
    },
    {
      name: "Stress",
      score: Math.max(0, Math.round((s - 1.6) * 10) / 10),
      probability: stress,
      note: "Choc externe combiné à une perte d'accès au financement.",
      tone: "bg-muted-foreground",
    },
  ];
}

/** Le nom du scenario reste anglais dans la donnee ; l'ecran lit celui-ci. */
const NOM_SCENARIO: Record<string, string> = {
  Downside: "Baissier",
  "Base Case": "Central",
  Upside: "Haussier",
  Stress: "Stress",
};

/**
 * Pont de notation, regroupe en 4 blocs.
 *
 * Les contributions sont les `vsPrior` des piliers ponderes : leur somme vaut
 * exactement `changeSincePrior`, donc le pont se referme sur le score courant.
 */
const BRIDGE_GROUPS: { label: string; keys: PillarKey[] }[] = [
  { label: "Macro", keys: ["macroStrength", "macroResilience"] },
  { label: "Budgétaire et extérieur", keys: ["fiscalCapacity", "externalResilience"] },
  { label: "Politique et structurel", keys: ["politicalInstitutionalQuality", "structuralOpportunity"] },
  { label: "Marché", keys: ["marketAttractiveness"] },
];

function buildBridge(rating: CountryRating): WaterfallStep[] {
  return BRIDGE_GROUPS.map((group) => ({
    label: group.label,
    value:
      Math.round(
        rating.pillars
          .filter((p) => group.keys.includes(p.key))
          .reduce((sum, p) => sum + p.vsPrior * PILLAR_WEIGHTS[p.key], 0) * 100
      ) / 100,
  }));
}

/** Titre numerote, comme les dix sections de la planche. */
function numbered(index: number, title: string): string {
  return `${index}. ${title}`;
}

/* =========================================================================
 * Affichage a la francaise
 * ========================================================================= */

/** Points de score sur 10 : « pt », puis « pts » a partir de deux. */
const mot = (v: number) => (Math.abs(v) >= 2 ? "pts" : "pt");

/**
 * Pastille d'ecart en points de score : verte si le score monte, rouge s'il
 * baisse. Un ecart qui s'arrondit a zero reste neutre — « +0,00 » en vert
 * annoncerait un progres qui n'existe pas.
 */
function Ecart({ valeur, unite = true }: { valeur: number; unite?: boolean }) {
  const ton = tonDe(valeur, "higherBetter", 0.005);
  return (
    <Pastille ton={ton}>
      {ton === "neutre" ? nombreFr(0, 2) : nombreFr(valeur, 2, true)}
      {unite && ` ${mot(valeur)}`}
    </Pastille>
  );
}

/** Point de couleur suivi d'un texte qui peut passer a la ligne. */
function PointTexte({ point, className, children }: { point: string; className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-start gap-1.5", className)}>
      <span aria-hidden="true" className={cn("mt-[0.45em] h-2 w-2 shrink-0 rounded-full", point)} />
      <span className="min-w-0">{children}</span>
    </span>
  );
}

/** Identifiant de la section vers laquelle mene « Voir la justification ». */
const ANCRE_FACTEURS = "notation-facteurs";

/* =========================================================================
 * Onglet
 * ========================================================================= */

export function NotationRiskTab({ profile }: { profile: CountryProfile }) {
  const { rating, country, regime } = profile;
  const scenarios = buildScenarios(rating);
  const bridge = buildBridge(rating);
  const priorScore = Math.round((rating.compositeScore - rating.changeSincePrior) * 100) / 100;

  const perspective = PERSPECTIVE[rating.outlook] ?? { mot: rating.outlook, point: "bg-muted-foreground" };
  const dynamique = DYNAMIQUE[regime.momentum]?.mot ?? regime.momentum;
  const prochaineRevue = new Date(
    rating.reviewDate.getFullYear(),
    rating.reviewDate.getMonth() + 3,
    rating.reviewDate.getDate()
  );
  const tonVariation = tonDe(rating.changeSincePrior, "higherBetter", 0.005);
  const blocMoteur = [...bridge].sort((a, b) => Math.abs(b.value) - Math.abs(a.value))[0];

  return (
    <div className="space-y-6">
      {/* ===== Bandeau : cinq chiffres ===== */}
      <section className="card-surface grid grid-cols-2 gap-px overflow-hidden bg-border lg:grid-cols-5 [&>*]:bg-card">
        {/* Le score occupe toute la largeur au telephone : cinq cases sur deux
            colonnes laisseraient sinon un trou gris en bas a droite. */}
        <Chiffre
          label="Score composite SIG"
          valeur={nombreFr(rating.compositeScore, 1)}
          suffixe="/10"
          className="col-span-2 lg:col-span-1"
        >
          <CompositeScale score={rating.compositeScore} />
          <p className="mt-1.5 text-xs text-muted-foreground">
            Rang dans l&apos;univers :{" "}
            <span className="font-medium tabular-nums text-foreground">
              {rating.rank} sur {rating.universe}
            </span>
          </p>
        </Chiffre>

        <Chiffre
          label="Perspective"
          valeur={
            <span className="inline-flex items-center gap-2">
              <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", perspective.point)} />
              {perspective.mot}
            </span>
          }
        >
          <p className="mt-1 text-xs text-muted-foreground">Dynamique : {dynamique.toLowerCase()}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">Prochaine revue : {dateLongue(prochaineRevue)}</p>
        </Chiffre>

        <Chiffre
          label="Surveillance"
          valeur={
            <PointTexte
              point={rating.watchStatus ? "bg-amber-500" : "bg-muted-foreground"}
              className="text-sm font-semibold leading-snug"
            >
              {rating.watchStatus ? libelleSurveillance(rating.watchStatus) : "Aucune surveillance"}
            </PointTexte>
          }
        >
          <p className="mt-1 text-xs text-muted-foreground">Depuis le {dateLongue(rating.reviewDate)}</p>
          {/* Le bouton ne faisait rien. Il mene maintenant aux facteurs de la
              notation, qui portent la justification de chaque pilier. */}
          <Button
            variant="outline"
            size="sm"
            className="mt-2 h-7 w-full text-xs print:hidden"
            onClick={() => document.getElementById(ANCRE_FACTEURS)?.scrollIntoView({ block: "start" })}
          >
            Voir la justification
          </Button>
        </Chiffre>

        <Chiffre label="Confiance du modèle" valeur={pourcentFr(rating.confidence, 0)}>
          <ScoreBar value={rating.confidence} max={100} className="mt-1.5 h-1" />
          <p className="mt-1 text-xs text-muted-foreground">
            {rating.confidence >= 75 ? "Élevée" : rating.confidence >= 55 ? "Correcte" : "Faible"}
          </p>
        </Chiffre>

        <Chiffre
          label="Variation depuis la revue précédente"
          valeur={
            <span
              className={cn(
                tonVariation === "favorable" && "text-green-700 dark:text-green-400",
                tonVariation === "defavorable" && "text-red-700 dark:text-red-400"
              )}
            >
              {tonVariation === "neutre" ? nombreFr(0, 2) : nombreFr(rating.changeSincePrior, 2, true)}
            </span>
          }
          suffixe={mot(rating.changeSincePrior)}
        >
          <p className="mt-1 text-xs text-muted-foreground">
            Depuis {nombreFr(priorScore, 2)}, le {dateLongue(rating.reviewDate)}
          </p>
        </Chiffre>
      </section>

      <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {MODEL_DISCLAIMER}
      </p>

      {/* ===== 1 + 2. Piliers et decomposition ===== */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Bloc titre={numbered(1, "Scores par pilier")} sousTitre="7 piliers, notés sur 10">
          <PillarList rating={rating} />
          <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
            Les pondérations reflètent le cadre de modèle.
          </p>
        </Bloc>

        <Bloc
          titre={numbered(2, "Décomposition du score")}
          sousTitre="Contribution pondérée de chaque pilier au composite"
        >
          <ScoreTree rating={rating} />
        </Bloc>
      </section>

      {/* ===== 3 + 4. Facteurs ===== */}
      <section id={ANCRE_FACTEURS} className="grid scroll-mt-20 grid-cols-1 gap-6 lg:grid-cols-2">
        <Bloc titre={numbered(3, "Facteurs positifs")} sousTitre="Écart du pilier à la moyenne des piliers du pays">
          <DriverList drivers={rating.positiveDrivers} />
        </Bloc>
        <Bloc titre={numbered(4, "Facteurs négatifs")} sousTitre="Écart du pilier à la moyenne des piliers du pays">
          <DriverList drivers={rating.negativeDrivers} />
        </Bloc>
      </section>

      {/* ===== 5 + 6. Declencheurs et scenarios ===== */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Bloc
          titre={numbered(5, "Déclencheurs de révision")}
          sousTitre="Seuils susceptibles de faire bouger l'orientation ou le score"
        >
          <div className="grid grid-cols-1 gap-px border-t border-border bg-border sm:grid-cols-2 [&>*]:bg-card">
            <ListeDeclencheurs
              titre="Révision haussière"
              Icone={ArrowUpRight}
              ton="text-green-600 dark:text-green-500"
              point="bg-green-500"
              items={rating.upgradeTriggers}
            />
            <ListeDeclencheurs
              titre="Révision baissière"
              Icone={ArrowDownRight}
              ton="text-red-600 dark:text-red-400"
              point="bg-red-500"
              items={rating.downgradeTriggers}
            />
          </div>
        </Bloc>

        <Bloc titre={numbered(6, "Scores selon les scénarios")}>
          <div className="grid grid-cols-2 gap-px border-t border-border bg-border [&>*]:bg-card">
            {scenarios.map((scenario) => (
              <div key={scenario.name} className="px-4 py-3">
                <SousTitre className="flex items-center gap-1.5">
                  <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", scenario.tone)} />
                  {NOM_SCENARIO[scenario.name] ?? scenario.name}
                </SousTitre>
                <p className="mt-0.5 text-xl font-semibold tabular-nums text-foreground">
                  {nombreFr(scenario.score, 1)}
                  <span className="ml-0.5 text-xs font-normal text-muted-foreground">/10</span>
                </p>
                <p className="text-xs tabular-nums text-muted-foreground">
                  Probabilité {pourcentFr(scenario.probability, 0)}
                </p>
                <p className="mt-1.5 text-xs leading-snug text-muted-foreground">{scenario.note}</p>
              </div>
            ))}
          </div>
          <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
            Somme des probabilités : {pourcentFr(scenarios.reduce((s, x) => s + x.probability, 0), 0)}
          </p>
        </Bloc>
      </section>

      {/* ===== 7 + 8. Pont et pairs ===== */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Bloc
          titre={numbered(7, "Pont de notation")}
          sousTitre={`Du score précédent (${nombreFr(priorScore, 2)}) au score courant (${nombreFr(rating.compositeScore, 1)})`}
        >
          <div className="border-t border-border px-4 py-3">
            <Waterfall
              start={{ label: "Revue précédente", value: priorScore }}
              steps={bridge}
              end={{ label: "Score courant", value: rating.compositeScore }}
              height={190}
            />
          </div>
          <ARetenir>
            La variation nette de {nombreFr(rating.changeSincePrior, 2, true)} {mot(rating.changeSincePrior) === "pt" ? "point" : "points"} vient
            principalement du bloc {blocMoteur?.label.toLowerCase()}.
          </ARetenir>
        </Bloc>

        <Bloc
          titre={numbered(8, "Positionnement face aux pairs")}
          sousTitre={`Score composite des ${STATIC_RATINGS.length} pays couverts`}
        >
          <PeerRatingList currentCode={country.code} />
        </Bloc>
      </section>

      {/* ===== 9 + 10. Fondations et gouvernance ===== */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Bloc titre={numbered(9, "Données et entrées du modèle")}>
          <div className="grid grid-cols-2 gap-px border-t border-border bg-border [&>*]:bg-card">
            {[
              { label: "Couverture", value: `${STATIC_COUNTRIES.length} pays`, hint: `sur ${rating.universe} dans l'univers` },
              { label: "Fraîcheur", value: periodeFr(regime.period), hint: "dernier arrêté" },
              { label: "Version du modèle", value: "notation v0", hint: "dérivée du module 4" },
              {
                label: "Dernière mise à jour",
                value: rating.reviewDate.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }),
                hint: "module 5 attendu",
              },
            ].map((tile) => (
              <div key={tile.label} className="px-4 py-3">
                <p className="text-xs text-muted-foreground">{tile.label}</p>
                <p className="mt-0.5 text-base font-semibold tabular-nums text-foreground">{tile.value}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{tile.hint}</p>
              </div>
            ))}
          </div>
          <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
            Le détail est dans la section « Sources et confiance des données » de{" "}
            <Link href={`/countries/${country.code}/summary`} className="font-medium text-primary hover:underline">
              l&apos;onglet Synthèse
            </Link>
            .
          </p>
        </Bloc>

        <Bloc titre={numbered(10, "Méthodologie et gouvernance")}>
          <dl className="divide-y divide-border border-t border-border">
            {[
              {
                title: "Méthodologie",
                text: `Moyenne pondérée des 7 piliers (${Object.values(PILLAR_WEIGHTS)
                  .map((w) => pourcentFr(w * 100, 0))
                  .join(" · ")}).`,
              },
              {
                title: "Cadence de revue",
                text: "Trimestrielle, avec revue exceptionnelle sur franchissement d'un déclencheur.",
              },
              {
                title: "Gouvernance",
                text: "Le modèle produit le score ; le comité d'investissement arrête l'orientation.",
              },
              {
                title: "Propriétaire du modèle",
                text: "SIG Research, équipe macro.",
              },
            ].map((item) => (
              <div key={item.title} className="px-4 py-2.5">
                <dt className="text-sm font-medium text-foreground">{item.title}</dt>
                <dd className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{item.text}</dd>
              </div>
            ))}
          </dl>
        </Bloc>
      </section>
    </div>
  );
}

/* =========================================================================
 * Sous-composants
 * ========================================================================= */

/**
 * Echelle du score composite : 0 - Neutre 5 - 10, comme la planche.
 *
 * Le repere median compte : sans lui, 6,3 sur une barre nue ne dit pas si le
 * pays est au-dessus ou en dessous de la moyenne de l'univers.
 */
function CompositeScale({ score }: { score: number }) {
  return (
    <div className="mt-1.5">
      <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: `${(score / 10) * 100}%` }} />
        <span className="absolute inset-y-0 left-1/2 w-px bg-foreground/30" aria-hidden="true" />
      </div>
      <div className="mt-0.5 flex justify-between text-[10px] text-muted-foreground">
        <span>0</span>
        <span>5 : neutre</span>
        <span>10</span>
      </div>
    </div>
  );
}

/** Colonnes des piliers (a partir du petit ecran) : pilier, score, niveau, ecart, centile. */
const COLONNES_PILIERS =
  "sm:grid sm:grid-cols-[minmax(0,1fr)_2.75rem_5rem_5rem_3.5rem] sm:items-center sm:gap-3";

/** Au telephone, chaque pilier tient sur deux lignes : le nom et le score, puis le detail. */
function PillarList({ rating }: { rating: CountryRating }) {
  return (
    <>
      <div className={cn("hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium leading-tight text-muted-foreground", COLONNES_PILIERS)}>
        <span>Pilier</span>
        <span className="text-right">Score</span>
        <span>Niveau</span>
        <span className="text-right">Depuis la revue</span>
        <span className="text-right">Centile</span>
      </div>
      <ul className="divide-y divide-border border-t border-border sm:border-t-0">
        {rating.pillars.map((pillar) => (
          <li key={pillar.key} className="px-4 py-2.5">
            <div className={cn("hidden text-sm", COLONNES_PILIERS)}>
              <span className="min-w-0 text-foreground">{libellePilier(pillar.key)}</span>
              <span className="text-right font-semibold tabular-nums text-foreground">{nombreFr(pillar.score, 1)}</span>
              <ScoreBar value={pillar.score} max={10} />
              <span className="text-right"><Ecart valeur={pillar.vsPrior} unite={false} /></span>
              <span className="text-right text-xs tabular-nums text-muted-foreground">{pillar.percentile}</span>
            </div>
            <div className="sm:hidden">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 text-sm text-foreground">{libellePilier(pillar.key)}</span>
                <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                  {nombreFr(pillar.score, 1)}
                  <span className="text-xs font-normal text-muted-foreground">/10</span>
                </span>
              </div>
              <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                <ScoreBar value={pillar.score} max={10} className="w-20 shrink-0" />
                <Ecart valeur={pillar.vsPrior} unite={false} />
                <span className="tabular-nums">centile {pillar.percentile}</span>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Colonnes de la decomposition (a partir du petit ecran) : pilier, poids, contribution, part. */
const COLONNES_DECOMPOSITION =
  "sm:grid sm:grid-cols-[minmax(0,1fr)_3.5rem_5.5rem_5.5rem] sm:items-center sm:gap-3";

/**
 * Arbre de decomposition.
 *
 * La planche montre trois colonnes : contribution ponderee, ajustement
 * analyste, score ajuste. Notre modele n'applique **aucun ajustement** — les
 * contributions somment exactement au composite. On l'affiche a zero plutot que
 * de le masquer : la colonne existera telle quelle quand le module 5 la servira.
 */
function ScoreTree({ rating }: { rating: CountryRating }) {
  const contributions = rating.pillars.map((pillar) => ({
    key: pillar.key,
    label: libellePilier(pillar.key),
    weight: PILLAR_WEIGHTS[pillar.key],
    value: Math.round(pillar.score * PILLAR_WEIGHTS[pillar.key] * 100) / 100,
  }));
  const total = Math.round(contributions.reduce((s, c) => s + c.value, 0) * 100) / 100;
  const adjustment = Math.round((rating.compositeScore - total) * 100) / 100;

  return (
    <>
      <div className={cn("hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground", COLONNES_DECOMPOSITION)}>
        <span>Pilier</span>
        <span className="text-right">Poids</span>
        <span className="text-right">Contribution</span>
        <span>Part</span>
      </div>
      <ul className="divide-y divide-border border-t border-border sm:border-t-0">
        {contributions.map((c) => {
          const part = (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${(c.value / rating.compositeScore) * 100}%` }}
              />
            </div>
          );
          return (
            <li key={c.key} className="px-4 py-2">
              <div className={cn("hidden text-sm", COLONNES_DECOMPOSITION)}>
                <span className="min-w-0 text-foreground">{c.label}</span>
                <span className="text-right text-xs tabular-nums text-muted-foreground">{pourcentFr(c.weight * 100, 0)}</span>
                <span className="text-right font-semibold tabular-nums text-foreground">{nombreFr(c.value, 2, true)}</span>
                {part}
              </div>
              <div className="sm:hidden">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 text-sm text-foreground">{c.label}</span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                    {nombreFr(c.value, 2, true)}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="w-20 shrink-0 tabular-nums">poids {pourcentFr(c.weight * 100, 0)}</span>
                  {part}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <dl className="space-y-1.5 border-t border-border px-4 py-3 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Somme des contributions</dt>
          <dd className="font-semibold tabular-nums text-foreground">{nombreFr(total, 2)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          {/* Notre modele n'applique aucun ajustement : le residu n'est que
              l'arrondi du composite. L'appeler « ajustement analyste »
              contredirait la note juste en dessous. */}
          <dt className="text-muted-foreground">Écart d&apos;arrondi</dt>
          <dd className="font-semibold tabular-nums text-foreground">
            {Math.abs(adjustment) < 0.005 ? nombreFr(0, 2) : nombreFr(adjustment, 2, true)}
          </dd>
        </div>
        <div className="flex items-baseline justify-between gap-3 border-t border-border pt-1.5">
          <dt className="font-semibold text-foreground">Score ajusté</dt>
          <dd className="text-lg font-semibold tabular-nums text-foreground">
            {nombreFr(rating.compositeScore, 1)}
            <span className="ml-0.5 text-xs font-normal text-muted-foreground">/10</span>
          </dd>
        </div>
      </dl>

      <p className="border-t border-border px-4 py-2.5 text-xs leading-relaxed text-muted-foreground">
        Les contributions sont pondérées. Le modèle n&apos;applique{" "}
        <strong className="font-semibold text-foreground">aucun ajustement analyste</strong> : le score
        affiché est sa sortie brute, et l&apos;écart ci-dessus n&apos;est que l&apos;arrondi. La colonne
        d&apos;ajustement de la maquette apparaîtra avec le module 5.
      </p>
    </>
  );
}

/**
 * Facteurs de la notation : le pilier et son ecart, puis la justification.
 * L'impact porte deja son signe : la polarite par defaut suffit.
 */
function DriverList({ drivers }: { drivers: CountryRating["positiveDrivers"] }) {
  return (
    <>
      <ul className="divide-y divide-border border-t border-border">
        {drivers.map((driver) => (
          <li key={driver.label} className="px-4 py-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 text-sm font-medium text-foreground">{libellePilier(driver.label)}</span>
              <Ecart valeur={driver.impact} />
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{driver.rationale}</p>
          </li>
        ))}
      </ul>
      <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
        Facteurs retenus par l&apos;analyste selon la force du signal.
      </p>
    </>
  );
}

function ListeDeclencheurs({
  titre,
  Icone,
  ton,
  point,
  items,
}: {
  titre: string;
  Icone: typeof ArrowUpRight;
  ton: string;
  point: string;
  items: string[];
}) {
  return (
    <div className="px-4 py-3">
      <SousTitre className="flex items-center gap-1.5">
        <Icone className={cn("h-4 w-4 shrink-0", ton)} aria-hidden="true" />
        {titre}
      </SousTitre>
      <ul className="mt-2 space-y-2">
        {items.map((trigger) => (
          <li key={trigger} className="text-xs leading-relaxed text-muted-foreground">
            <PointTexte point={point}>{trigger}</PointTexte>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Colonnes des pairs (a partir du petit ecran) : pays, score, niveau, centile, ecart. */
const COLONNES_PAIRS =
  "sm:grid sm:grid-cols-[minmax(0,1fr)_2.75rem_5.5rem_3.5rem_4.5rem] sm:items-center sm:gap-3";

function PeerRatingList({ currentCode }: { currentCode: string }) {
  const rows = [...STATIC_RATINGS]
    .sort((a, b) => b.compositeScore - a.compositeScore)
    .map((rating) => ({
      rating,
      name: nomPays(
        rating.countryCode,
        STATIC_COUNTRIES.find((c) => c.code === rating.countryCode)?.name ?? rating.countryCode
      ),
      percentile: Math.max(1, Math.round(100 - (rating.rank / rating.universe) * 100)),
    }));

  return (
    <>
      <div className={cn("hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium leading-tight text-muted-foreground", COLONNES_PAIRS)}>
        <span>Pays</span>
        <span className="text-right">Score</span>
        <span>Niveau</span>
        <span className="text-right">Centile</span>
        <span className="text-right">Depuis la revue</span>
      </div>
      <ul className="divide-y divide-border border-t border-border sm:border-t-0">
        {rows.map(({ rating, name, percentile }) => {
          const isSelf = rating.countryCode === currentCode;
          const pays = (
            <span className="flex min-w-0 items-center gap-2">
              <Flag code={rating.countryCode} size={16} />
              <span className="min-w-0">
                {/* Lien du routeur : sur GitHub Pages l'application vit sous un
                    prefixe que seul le routeur connait. */}
                <Link
                  href={`/countries/${rating.countryCode}/notation`}
                  className={cn("block truncate text-sm text-foreground hover:underline", isSelf && "font-semibold")}
                >
                  {name}
                </Link>
                <span className="block text-xs tabular-nums text-muted-foreground sm:hidden">
                  centile {percentile}
                </span>
              </span>
            </span>
          );
          return (
            <li
              key={rating.countryCode}
              aria-current={isSelf ? "true" : undefined}
              // La planche surligne la ligne du pays courant.
              className={cn("px-4 py-2", isSelf && "bg-amber-500/10")}
            >
              <div className={cn("hidden", COLONNES_PAIRS)}>
                {pays}
                <span className="text-right text-sm font-semibold tabular-nums text-foreground">
                  {nombreFr(rating.compositeScore, 1)}
                </span>
                <ScoreBar value={rating.compositeScore} max={10} />
                <span className="text-right text-xs tabular-nums text-muted-foreground">{percentile}</span>
                <span className="text-right"><Ecart valeur={rating.changeSincePrior} unite={false} /></span>
              </div>
              <div className="flex items-center justify-between gap-3 sm:hidden">
                {pays}
                <span className="flex shrink-0 items-center gap-2">
                  <span className="text-sm font-semibold tabular-nums text-foreground">
                    {nombreFr(rating.compositeScore, 1)}
                  </span>
                  <Ecart valeur={rating.changeSincePrior} unite={false} />
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
