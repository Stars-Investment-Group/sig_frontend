import type { ComponentType, ReactNode } from "react";
import { ARetenir, Chiffre, Statut, aLaFrancaise } from "@/components/country/shared";
import {
  growthForecastVsConsensus,
  inflationRatePath,
  macroKeyMetrics,
  forecastAssumptions,
  fiscalExternal,
  fiscalExternalMetrics,
  sovereignCurve,
  marketTableData,
  cocoaProduction,
  cocoaPrices,
  cocoaMetrics,
  waemuPeers,
  dataQualityScores,
  recentDataUpdates,
} from "@/data/mockDashboard";
import { nombreFr, pourcentFr } from "@/lib/libelles";
import { cn } from "@/lib/utils";

/**
 * Vue « Analyse quantitative » — planche P8, partie basse de l'onglet
 * `/countries/:code/quantitative`.
 *
 * La planche **empile ses sept sections numérotées** ; elle n'en cache aucune.
 * L'ancien sélecteur n'en montrait qu'une à la fois, ce qui obligeait à cliquer
 * sept fois pour parcourir la page. La barre du haut reste, comme **sommaire** :
 * elle fait défiler vers la section au lieu de masquer les autres.
 *
 * Refonte du 2026-12-12, la dernière de la fiche pays :
 * - tout l'écran est en français, nombres compris (virgule, vrai signe moins,
 *   espace insécable avant « % », « pb »), années prévues notées « 2025p ».
 *   La traduction se fait **à l'affichage** : les fixtures gardent « 2025F »
 *   et leurs libellés d'origine, aucun chiffre ni aucun calcul ne change ;
 * - les couleurs des graphiques viennent du thème (`stroke-primary`,
 *   `fill-muted-foreground`…) au lieu d'hexadécimaux qui ignoraient le mode
 *   sombre, et les légendes passent sous le graphique, en HTML, où elles
 *   restent lisibles au téléphone ;
 * - les tableaux deviennent des listes, sans défilement horizontal à 375 px,
 *   et la barre d'ancres passe à la ligne au lieu de déborder ;
 * - la vue ne reçoit aucun pays : elle le dit en tête, plutôt que de laisser
 *   lire ces chiffres ivoiriens comme ceux du pays affiché.
 *
 * `TopKpi`, autrefois exporté pour l'onglet pays, n'était plus importé nulle
 * part depuis que la bande de repères vit dans `QuantitativeTab` : retiré.
 */

/* =========================================================================
 * Affichage à la française
 * ========================================================================= */

/** « 2025F » se lit « 2025p » (prévision) ; une année observée reste nue. */
const annee = (an: string) => an.replace(/F$/, "p");

/**
 * Une valeur déjà mise en forme par la fixture (« -2.8 », « 18.2% »,
 * « 4 500 ») réécrite à la française, le séparateur des milliers rendu
 * insécable pour que « 4 500 » ne se coupe pas en fin de ligne.
 */
const valeurFr = (v: string) => aLaFrancaise(v).replace(/(\d) (?=\d{3}(?!\d))/g, "$1 ");

/** Entier avec espace insécable des milliers : 5000 -> « 5 000 ». */
const entierFr = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

/** Échéance d'une obligation : « 1Y » -> « 1 an », « 10Y » -> « 10 ans ». */
function echeance(t: string): string {
  const m = /^(\d+)Y$/.exec(t);
  if (!m) return t;
  return m[1] === "1" ? "1 an" : `${m[1]} ans`;
}

/*
 * Libellés des fixtures encore en anglais ou abrégés, lus par leur valeur
 * exacte. Le repli rend le libellé brut : un mot anglais qui dépasse se voit
 * et se corrige, une case vide se prendrait pour une donnée manquante.
 */
const LIBELLES: Record<string, string> = {
  // Chiffres clés
  "Inflation (CPI Avg, %)": "Inflation moyenne (IPC, %)",
  "Taux directeur (%, eop)": "Taux directeur (%, fin de période)",
  "Solde budgétaire (% GDP)": "Solde budgétaire (% du PIB)",
  // Hypothèses de prévision
  "Cocoa Price (USD/t)": "Prix du cacao (USD/t)",
  "Oil Price (Brent, USD/bbl)": "Prix du pétrole (Brent, USD/baril)",
  "Global Growth (%)": "Croissance mondiale (%)",
  "Regional Taux directeur (%)": "Taux directeur régional (%)",
  "FX XOF/USD": "Change (XOF pour 1 USD)",
  // Budget et extérieur
  "Recettes (fiscales, % PIB)": "Recettes fiscales (% du PIB)",
  "Solde primaire (% PIB)": "Solde primaire (% du PIB)",
  "Dette publique (% PIB)": "Dette publique (% du PIB)",
  "Dette extérieure (% PIB)": "Dette extérieure (% du PIB)",
  "Réserves brutes (mois d'imports)": "Réserves brutes (mois d'importations)",
  // Marchés financiers
  "5Y Yield": "Rendement à 5 ans",
  "10Y Yield": "Rendement à 10 ans",
  "Spread EMBI (pb)": "Écart EMBI (pb)",
  "CDS 5Y (bps)": "CDS à 5 ans (pb)",
  "Eurobond 2032": "Euro-obligation 2032",
  // Secteur cacao
  "Avg Price (USD/t)": "Prix moyen (USD/t)",
  "Farm Gate Price (XOF/kg)": "Prix bord champ (XOF/kg)",
  // Qualité des données
  Overall: "Global",
  Coverage: "Couverture",
  Timeliness: "Ponctualité",
  Consistency: "Cohérence",
  Revisions: "Révisions",
  "Inflation (CPI)": "Inflation (IPC)",
};
const libelle = (v: string) => LIBELLES[v] ?? v;

/**
 * Noms des pairs, lus par le nom et non par le code : la fixture code le
 * Bénin, le Togo et le Niger « SEN », `nomPays(code)` les appellerait tous
 * Sénégal.
 */
const NOMS_PAIRS: Record<string, string> = { Benin: "Bénin", Senegal: "Sénégal" };
const nomPair = (v: string) => NOMS_PAIRS[v] ?? v;

/** Niveau d'un score de qualité, aux seuils de l'ancienne jauge : 80 et 60. */
function niveauQualite(score: number): { mot: string; point: string } {
  if (score >= 80) return { mot: "Satisfaisant", point: "bg-green-500" };
  if (score >= 60) return { mot: "À surveiller", point: "bg-amber-500" };
  return { mot: "Insuffisant", point: "bg-red-500" };
}

/* =========================================================================
 * La vue
 * ========================================================================= */

const SECTIONS: { titre: string; sousTitre?: string; Contenu: ComponentType }[] = [
  { titre: "Instantané macro", Contenu: InstantaneMacro },
  { titre: "Moteur de prévision", Contenu: MoteurPrevision },
  { titre: "Budget et extérieur", Contenu: BudgetExterieur },
  { titre: "Marchés financiers", Contenu: MarchesFinanciers },
  { titre: "Secteurs stratégiques", sousTitre: "Secteur suivi : cacao", Contenu: SecteursStrategiques },
  { titre: "Comparaison avec les pairs", Contenu: ComparaisonPairs },
  { titre: "Qualité des données", Contenu: QualiteDonnees },
];

export function QuantitativeAnalysisView() {
  return (
    // Tout ce qui suit est fixture : `data-source` le rend vérifiable, comme
    // sur les blocs branchés à l'API.
    // L'avertissement « exemple ivoirien » est porté par l'encadré « À savoir »
    // de QuantitativeTab, juste au-dessus : le répéter ici le doublerait.
    <div className="space-y-6" data-source="mock">

      {/* Sommaire : il situe dans la page, il ne filtre pas. Deux colonnes au
          téléphone, puis des liens qui passent à la ligne ; collant à partir
          de `lg` seulement, où il tient sur une ou deux lignes. */}
      <nav
        aria-label="Sections de l'analyse quantitative"
        className="card-surface p-1 print:hidden lg:sticky lg:top-16 lg:z-20"
      >
        <ol className="grid grid-cols-2 gap-1 sm:flex sm:flex-wrap">
          {SECTIONS.map((s, i) => (
            <li key={s.titre}>
              <a
                href={`#qa-${i + 1}`}
                className="flex items-baseline gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium leading-tight text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <span className="tabular-nums">{i + 1}.</span>
                {s.titre}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      {SECTIONS.map(({ titre, sousTitre, Contenu }, i) => (
        <section
          key={titre}
          id={`qa-${i + 1}`}
          aria-labelledby={`qa-${i + 1}-titre`}
          className="scroll-mt-20 lg:scroll-mt-40"
        >
          <div className="mb-3">
            <h2 id={`qa-${i + 1}-titre`} className="text-base font-semibold text-foreground">
              {i + 1}. {titre}
            </h2>
            {sousTitre && <p className="mt-0.5 text-xs text-muted-foreground">{sousTitre}</p>}
          </div>
          <Contenu />
        </section>
      ))}
    </div>
  );
}

/* =========================================================================
 * Briques de mise en page
 * ========================================================================= */

/**
 * Carte d'une section : même forme que `Bloc` (shared.tsx), mais titre de
 * niveau 3, puisque la section numérotée porte déjà le h2.
 */
function Carte({
  titre,
  sousTitre,
  children,
  className,
}: {
  titre: string;
  sousTitre?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("card-surface overflow-hidden", className)}>
      <div className="px-4 py-3">
        <h3 className="text-sm font-semibold text-foreground">{titre}</h3>
        {sousTitre && <p className="mt-0.5 text-xs text-muted-foreground">{sousTitre}</p>}
      </div>
      {children}
    </div>
  );
}

type Repere = { libelle: string; pastille: string };

/** Les marques de légende, alignées sur les classes des graphiques. */
const PASTILLE = {
  ligne: "h-0.5 w-4 rounded-full bg-primary",
  tirets: "w-4 border-t-2 border-dashed border-muted-foreground",
  zone: "h-2.5 w-2.5 rounded-sm bg-primary/20",
  barre: "h-2.5 w-2.5 rounded-sm bg-primary",
  barreAmbre: "h-2.5 w-2.5 rounded-sm bg-amber-500",
  barreGrise: "h-2.5 w-2.5 rounded-sm bg-muted-foreground/40",
};

/** Zone de graphique d'une carte, avec sa légende en HTML sous le dessin. */
function Graphe({ children, legende }: { children: ReactNode; legende?: Repere[] }) {
  return (
    <div className="border-t border-border px-4 py-3">
      {children}
      {legende && (
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          {legende.map((r) => (
            <li key={r.libelle} className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span aria-hidden="true" className={cn("shrink-0", r.pastille)} />
              {r.libelle}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Liste libellé / valeur, pour les hypothèses et les indicateurs de marché. */
function ListeValeurs({ lignes }: { lignes: { label: string; value: string }[] }) {
  return (
    <dl className="divide-y divide-border border-t border-border text-sm">
      {lignes.map((l) => (
        <div key={l.label} className="flex items-baseline justify-between gap-4 px-4 py-2">
          <dt className="min-w-0 text-muted-foreground">{libelle(l.label)}</dt>
          <dd className="shrink-0 text-right font-medium tabular-nums text-foreground">{valeurFr(l.value)}</dd>
        </div>
      ))}
    </dl>
  );
}

/* =========================================================================
 * 1. Instantané macro
 * ========================================================================= */

const COLONNES_CHIFFRES = "grid grid-cols-[minmax(0,1fr)_4rem_4rem] items-baseline gap-3";

function InstantaneMacro() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Carte titre="Prévision et consensus" sousTitre="Croissance du PIB réel (%) et zone d'incertitude · p : prévision">
          <Graphe
            legende={[
              { libelle: "SIG", pastille: PASTILLE.ligne },
              { libelle: "Consensus", pastille: PASTILLE.tirets },
              { libelle: "Zone d'incertitude SIG", pastille: PASTILLE.zone },
            ]}
          >
            <GrowthVsConsensusChart />
          </Graphe>
        </Carte>

        <Carte
          titre="Inflation et taux directeur"
          sousTitre={`En %, bande cible de la BCEAO de 1 à 3 % · p : prévision`}
        >
          <Graphe
            legende={[
              { libelle: "Inflation", pastille: PASTILLE.ligne },
              { libelle: "Taux directeur", pastille: PASTILLE.tirets },
            ]}
          >
            <InflationRateChart />
          </Graphe>
        </Carte>
      </div>

      <Carte titre="Chiffres clés" sousTitre="p : prévision">
        <div
          className={cn(
            COLONNES_CHIFFRES,
            "border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground"
          )}
        >
          <span>Indicateur</span>
          <span className="text-right">2024</span>
          <span className="text-right">{annee("2025F")}</span>
        </div>
        <ul className="divide-y divide-border">
          {macroKeyMetrics.map((r) => (
            <li key={r.label} className={cn(COLONNES_CHIFFRES, "px-4 py-2 text-sm")}>
              <span className="min-w-0 text-foreground">{libelle(r.label)}</span>
              <span className="text-right tabular-nums text-muted-foreground">{valeurFr(r["2024"])}</span>
              <span className="text-right font-semibold tabular-nums text-foreground">{valeurFr(r["2025F"])}</span>
            </li>
          ))}
        </ul>
        <ARetenir>
          La Côte d&apos;Ivoire conserve un écart de croissance positif face au consensus ;
          l&apos;inflation reste dans la bande cible de la BCEAO.
        </ARetenir>
      </Carte>
    </div>
  );
}

/* =========================================================================
 * 2. Moteur de prévision
 * ========================================================================= */

function MoteurPrevision() {
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <Carte
        titre="Trajectoire de croissance du PIB"
        sousTitre={`Croissance du PIB réel (%), intervalle de confiance à 80 % · p : prévision`}
        className="xl:col-span-2"
      >
        <Graphe
          legende={[
            { libelle: "Prévision centrale", pastille: PASTILLE.ligne },
            { libelle: `Intervalle à 80 %`, pastille: PASTILLE.zone },
          ]}
        >
          <ConfidenceIntervalChart />
        </Graphe>
      </Carte>

      <Carte titre="Hypothèses clés">
        <ListeValeurs lignes={forecastAssumptions} />
        <div className="border-t border-border px-4 py-3">
          <h4 className="text-sm font-semibold text-foreground">Note sur le modèle</h4>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Le moteur combine les hypothèses de prix du cacao, du pétrole et de la croissance
            mondiale. L&apos;intervalle à 80&nbsp;% capture l&apos;incertitude sur les chocs externes.
          </p>
        </div>
      </Carte>
    </div>
  );
}

/* =========================================================================
 * 3. Budget et extérieur
 * ========================================================================= */

function BudgetExterieur() {
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <Carte
        titre="Soldes budgétaire et courant"
        sousTitre="En % du PIB, de 2023 à 2027p · p : prévision"
        className="xl:col-span-2"
      >
        <Graphe
          legende={[
            { libelle: "Solde budgétaire", pastille: PASTILLE.barre },
            { libelle: "Solde courant", pastille: PASTILLE.barreAmbre },
          ]}
        >
          <FiscalExternalChart />
        </Graphe>
      </Carte>

      {/* Deux colonnes, puis une seule à côté du graphique en grand écran. La
          cinquième case prend la ligne entière au téléphone : une case vide
          laisserait voir le fond des filets. */}
      <Carte titre="Repères budgétaires et extérieurs">
        <div className="grid grid-cols-2 gap-px border-t border-border bg-border xl:grid-cols-1 [&>*]:bg-card">
          {fiscalExternalMetrics.map((m, i, liste) => (
            <Chiffre
              key={m.label}
              label={libelle(m.label)}
              valeur={valeurFr(m.value)}
              className={cn(i === liste.length - 1 && liste.length % 2 === 1 && "col-span-2 xl:col-span-1")}
            />
          ))}
        </div>
      </Carte>
    </div>
  );
}

/* =========================================================================
 * 4. Marchés financiers
 * ========================================================================= */

function MarchesFinanciers() {
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <Carte
        titre="Courbe des taux souverains"
        sousTitre="Obligations de la Côte d'Ivoire en USD, rendement par échéance (%)"
      >
        <Graphe>
          <YieldCurveChart />
        </Graphe>
      </Carte>

      <Carte titre="Écart EMBI" sousTitre="En points de base (pb)">
        <Graphe>
          <EmbiSpreadChart />
        </Graphe>
        <ListeValeurs lignes={marketTableData.map((r) => ({ label: r.metric, value: r.value }))} />
      </Carte>
    </div>
  );
}

/* =========================================================================
 * 5. Secteurs stratégiques
 * ========================================================================= */

function SecteursStrategiques() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Carte titre="Production et exportations de cacao" sousTitre="En millions de tonnes">
          <Graphe
            legende={[
              { libelle: "Production", pastille: PASTILLE.barre },
              { libelle: "Exportations", pastille: PASTILLE.barreAmbre },
            ]}
          >
            <CocoaBarChart />
          </Graphe>
        </Carte>

        <Carte titre="Prix du cacao" sousTitre="En USD par tonne">
          <Graphe>
            <CocoaPriceChart />
          </Graphe>
        </Carte>
      </div>

      <Carte titre="Repères du secteur">
        <div className="grid grid-cols-2 gap-px border-t border-border bg-border lg:grid-cols-4 [&>*]:bg-card">
          {cocoaMetrics.map((m) => (
            <Chiffre key={m.label} label={libelle(m.label)} valeur={valeurFr(m.value)} />
          ))}
        </div>
      </Carte>
    </div>
  );
}

/* =========================================================================
 * 6. Comparaison avec les pairs
 * ========================================================================= */

/** Grille du tableau des pairs, à partir de `sm` ; au téléphone, deux lignes. */
const COLONNES_PAIRS = "sm:grid sm:grid-cols-[minmax(0,1fr)_repeat(3,6.5rem)] sm:items-baseline sm:gap-3";

function ComparaisonPairs() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Carte
          titre="Croissance des pairs de l'UEMOA"
          sousTitre="Croissance du PIB réel en 2025p (%) · p : prévision"
          className="xl:col-span-2"
        >
          <Graphe
            legende={[
              { libelle: "Côte d'Ivoire", pastille: PASTILLE.barre },
              { libelle: "Autres pays de l'UEMOA", pastille: PASTILLE.barreGrise },
            ]}
          >
            <PeerBarChart />
          </Graphe>
        </Carte>

        <Carte titre="Inflation et croissance" sousTitre="Nuage de points, 2025p (%)">
          <Graphe>
            <ScatterPlot />
          </Graphe>
        </Carte>
      </div>

      <Carte titre="Tableau des pairs" sousTitre="2025p, en % ; solde budgétaire en % du PIB">
        <div
          className={cn(
            "hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium leading-tight text-muted-foreground",
            COLONNES_PAIRS
          )}
        >
          <span>Pays</span>
          <span className="text-right">Croissance</span>
          <span className="text-right">Inflation</span>
          <span className="text-right">Solde budgétaire</span>
        </div>
        <ul className="divide-y divide-border border-t border-border sm:border-t-0">
          {waemuPeers.map((p) => (
            <li key={p.country} className="px-4 py-2 text-sm">
              {/* Écran moyen et large : une ligne de tableau */}
              <div className={cn("hidden", COLONNES_PAIRS)}>
                <span className="min-w-0 font-medium text-foreground">{nomPair(p.country)}</span>
                <span className="text-right font-semibold tabular-nums text-foreground">{pourcentFr(p.growth)}</span>
                <span className="text-right tabular-nums text-muted-foreground">{pourcentFr(p.inflation)}</span>
                <span className="text-right tabular-nums text-muted-foreground">{pourcentFr(p.fiscal)}</span>
              </div>
              {/* Téléphone : le pays, puis ses trois chiffres */}
              <div className="sm:hidden">
                <p className="font-medium text-foreground">{nomPair(p.country)}</p>
                <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                  <span>
                    Croissance{" "}
                    <span className="font-semibold tabular-nums text-foreground">{pourcentFr(p.growth)}</span>
                  </span>
                  <span>
                    Inflation <span className="tabular-nums text-foreground">{pourcentFr(p.inflation)}</span>
                  </span>
                  <span>
                    Solde budgétaire <span className="tabular-nums text-foreground">{pourcentFr(p.fiscal)}</span>
                  </span>
                </p>
              </div>
            </li>
          ))}
        </ul>
      </Carte>
    </div>
  );
}

/* =========================================================================
 * 7. Qualité des données
 * ========================================================================= */

function QualiteDonnees() {
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <Carte
        titre="Scores de qualité des données"
        sousTitre="Sur 100 · satisfaisant à partir de 80, à surveiller de 60 à 79"
        className="xl:col-span-2"
      >
        <ul className="divide-y divide-border border-t border-border">
          {dataQualityScores.map((s) => {
            const niveau = niveauQualite(s.score);
            return (
              <li key={s.label} className="px-4 py-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium text-foreground">{libelle(s.label)}</span>
                  <Statut point={niveau.point} mot={niveau.mot} />
                </div>
                <div className="mt-1.5 flex items-center gap-3">
                  {/* La barre reste neutre : le sens est porté par le point. */}
                  <div aria-hidden="true" className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Math.max(0, Math.min(100, s.score))}%` }}
                    />
                  </div>
                  <span className="w-14 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                    <span className="font-semibold text-foreground">{s.score}</span>/100
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      </Carte>

      <Carte titre="Mises à jour récentes" sousTitre="Dernière publication, périodicité et ancienneté">
        <ul className="divide-y divide-border border-t border-border">
          {recentDataUpdates.map((r) => (
            <li key={r.indicator} className="flex items-start justify-between gap-3 px-4 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">{libelle(r.indicator)}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {r.date} · {r.frequency}
                </p>
              </div>
              <span className="shrink-0 text-xs text-muted-foreground">il y a {r.freshness}</span>
            </li>
          ))}
        </ul>
      </Carte>
    </div>
  );
}

/* =========================================================================
 * Graphiques SVG
 *
 * Couleurs du thème uniquement : `primary` pour la série principale,
 * `muted-foreground` pour la série de référence (consensus, taux, pairs),
 * `amber-500` pour la seconde série d'un histogramme. Les trois restent
 * lisibles sur fond clair comme sur fond sombre.
 * ========================================================================= */

/** Taille des textes des graphiques, en unités du viewBox. */
const TEXTE = 11;

function GrowthVsConsensusChart() {
  const W = 460, H = 220;
  const pad = { top: 18, right: 16, bottom: 28, left: 40 };
  const data = growthForecastVsConsensus;
  const values = data.map((d) => [d.low, d.high, d.sig, d.consensus]).flat();
  const min = Math.min(...values) - 0.5, max = Math.max(...values) + 0.5, range = max - min;
  const iw = W - pad.left - pad.right, ih = H - pad.top - pad.bottom;
  const x = (i: number) => pad.left + (i / (data.length - 1)) * iw;
  const y = (v: number) => pad.top + ((max - v) / range) * ih;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      role="img"
      aria-label="Croissance du PIB réel de 2024 à 2027 : prévision SIG, consensus et zone d'incertitude"
    >
      {[0, 1, 2, 3, 4].map((g) => {
        const gy = pad.top + (g / 4) * ih;
        return (
          <g key={g}>
            <line x1={pad.left} x2={W - pad.right} y1={gy} y2={gy} className="stroke-border" strokeDasharray="3 3" />
            <text x={pad.left - 6} y={gy + 3} textAnchor="end" fontSize={TEXTE} className="fill-muted-foreground tabular-nums">
              {nombreFr(max - (g / 4) * range, 1)}
            </text>
          </g>
        );
      })}
      {data.map((d, i) => (
        <rect key={d.year} x={x(i) - 8} y={y(d.high)} width={16} height={y(d.low) - y(d.high)} rx={2} className="fill-primary/15" />
      ))}
      <polyline points={data.map((d, i) => `${x(i)},${y(d.sig)}`).join(" ")} fill="none" strokeWidth={2} className="stroke-primary" />
      <polyline
        points={data.map((d, i) => `${x(i)},${y(d.consensus)}`).join(" ")}
        fill="none"
        strokeWidth={2}
        strokeDasharray="5 4"
        className="stroke-muted-foreground"
      />
      {data.map((d, i) => (
        <g key={d.year}>
          <circle cx={x(i)} cy={y(d.sig)} r={3} className="fill-primary" />
          <circle cx={x(i)} cy={y(d.consensus)} r={3} className="fill-muted-foreground" />
        </g>
      ))}
      {data.map((d, i) => (
        <text key={d.year} x={x(i)} y={H - 8} textAnchor="middle" fontSize={TEXTE} className="fill-muted-foreground">
          {annee(d.year)}
        </text>
      ))}
    </svg>
  );
}

function InflationRateChart() {
  const W = 460, H = 220;
  const pad = { top: 18, right: 16, bottom: 28, left: 40 };
  const data = inflationRatePath;
  const min = 0, max = 6, range = max - min;
  const iw = W - pad.left - pad.right, ih = H - pad.top - pad.bottom;
  const x = (i: number) => pad.left + (i / (data.length - 1)) * iw;
  const y = (v: number) => pad.top + ((max - v) / range) * ih;
  // Cible de la BCEAO : 2 % plus ou moins 1 point, soit 1 à 3 % (la
  // planche disait « 2 à 4 % », corrigé le 2026-12-12 sur décision du
  // propriétaire). L'axe est inversé : y(3) est le haut de la bande, y(1) le bas.
  const targetTop = y(3), targetBottom = y(1);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      role="img"
      aria-label="Inflation et taux directeur de 2024 à 2027, avec la bande cible de 1 à 3 %"
    >
      <rect x={pad.left} y={targetTop} width={iw} height={targetBottom - targetTop} className="fill-amber-500/15" />
      <text x={pad.left + 4} y={targetTop - 4} fontSize={TEXTE} className="fill-amber-600 dark:fill-amber-400">
        {`Cible 1 à 3 %`}
      </text>
      {[0, 1, 2, 3, 4, 5, 6].map((g) => (
        <g key={g}>
          <line x1={pad.left} x2={W - pad.right} y1={y(g)} y2={y(g)} className="stroke-border" strokeDasharray="3 3" />
          <text x={pad.left - 6} y={y(g) + 3} textAnchor="end" fontSize={TEXTE} className="fill-muted-foreground tabular-nums">
            {pourcentFr(g, 0)}
          </text>
        </g>
      ))}
      <polyline points={data.map((d, i) => `${x(i)},${y(d.inflation)}`).join(" ")} fill="none" strokeWidth={2} className="stroke-primary" />
      <polyline
        points={data.map((d, i) => `${x(i)},${y(d.rate)}`).join(" ")}
        fill="none"
        strokeWidth={2}
        strokeDasharray="5 4"
        className="stroke-muted-foreground"
      />
      {data.map((d, i) => (
        <g key={d.year}>
          <circle cx={x(i)} cy={y(d.inflation)} r={3} className="fill-primary" />
          <circle cx={x(i)} cy={y(d.rate)} r={3} className="fill-muted-foreground" />
        </g>
      ))}
      {data.map((d, i) => (
        <text key={d.year} x={x(i)} y={H - 8} textAnchor="middle" fontSize={TEXTE} className="fill-muted-foreground">
          {annee(d.year)}
        </text>
      ))}
    </svg>
  );
}

function ConfidenceIntervalChart() {
  const W = 560, H = 220;
  const pad = { top: 18, right: 20, bottom: 28, left: 46 };
  const data = [
    { year: "2024", low: 5.4, high: 6.2, mid: 5.8 },
    { year: "2025F", low: 5.9, high: 6.8, mid: 6.4 },
    { year: "2026F", low: 6.2, high: 7.2, mid: 6.8 },
    { year: "2027F", low: 6.4, high: 7.4, mid: 7.0 },
  ];
  const values = data.map((d) => [d.low, d.high]).flat();
  const min = Math.min(...values) - 0.5, max = Math.max(...values) + 0.5, range = max - min;
  const iw = W - pad.left - pad.right, ih = H - pad.top - pad.bottom;
  const x = (i: number) => pad.left + (i / (data.length - 1)) * iw;
  const y = (v: number) => pad.top + ((max - v) / range) * ih;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      role="img"
      aria-label="Trajectoire de croissance du PIB de 2024 à 2027, avec intervalle de confiance à 80 %"
    >
      {[0, 1, 2, 3, 4].map((g) => {
        const gy = pad.top + (g / 4) * ih;
        return (
          <g key={g}>
            <line x1={pad.left} x2={W - pad.right} y1={gy} y2={gy} className="stroke-border" strokeDasharray="3 3" />
            <text x={pad.left - 6} y={gy + 3} textAnchor="end" fontSize={TEXTE} className="fill-muted-foreground tabular-nums">
              {nombreFr(max - (g / 4) * range, 1)}
            </text>
          </g>
        );
      })}
      {data.map((d, i) => (
        <rect key={d.year} x={x(i) - 12} y={y(d.high)} width={24} height={y(d.low) - y(d.high)} rx={3} className="fill-primary/20" />
      ))}
      {data.map((d, i) => (
        <g key={d.year}>
          <circle cx={x(i)} cy={y(d.mid)} r={3.5} className="fill-primary" />
          <line x1={x(i)} y1={y(d.high)} x2={x(i)} y2={y(d.low)} strokeWidth={1.5} className="stroke-primary" />
        </g>
      ))}
      <polyline points={data.map((d, i) => `${x(i)},${y(d.mid)}`).join(" ")} fill="none" strokeWidth={2} className="stroke-primary" />
      {data.map((d, i) => (
        <text key={d.year} x={x(i)} y={H - 8} textAnchor="middle" fontSize={TEXTE} className="fill-muted-foreground">
          {annee(d.year)}
        </text>
      ))}
    </svg>
  );
}

function FiscalExternalChart() {
  const W = 560, H = 220;
  const pad = { top: 18, right: 16, bottom: 28, left: 40 };
  const data = fiscalExternal;
  const values = data.map((d) => [d.fiscal, d.current]).flat();
  const min = Math.min(...values) - 1, max = 1, range = max - min;
  const iw = W - pad.left - pad.right, ih = H - pad.top - pad.bottom;
  // Une colonne par année, barres centrées dedans : avec x(0) = pad.left la
  // première barre recouvrait les graduations et la dernière débordait.
  const x = (i: number) => pad.left + ((i + 0.5) / data.length) * iw;
  const y = (v: number) => pad.top + ((max - v) / range) * ih;
  const zeroY = y(0);
  // Barres négatives : le haut de la barre est la ligne zéro, pas la valeur.
  // En SVG l'axe y descend, donc le haut est le plus petit des deux y.
  const barW = (iw / data.length) * 0.3;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      role="img"
      aria-label="Soldes budgétaire et courant en % du PIB, de 2023 à 2027"
    >
      {[-3, -2, -1, 0].map((g) => {
        const gy = y(g);
        return (
          <g key={g}>
            <line x1={pad.left} x2={W - pad.right} y1={gy} y2={gy} className="stroke-border" strokeDasharray="3 3" />
            <text x={pad.left - 6} y={gy + 3} textAnchor="end" fontSize={TEXTE} className="fill-muted-foreground tabular-nums">
              {pourcentFr(g, 0)}
            </text>
          </g>
        );
      })}
      <line x1={pad.left} x2={W - pad.right} y1={zeroY} y2={zeroY} className="stroke-muted-foreground" />
      {data.map((d, i) => (
        <g key={d.year}>
          <rect
            x={x(i) - barW - 2}
            y={Math.min(zeroY, y(d.fiscal))}
            width={barW}
            height={Math.abs(zeroY - y(d.fiscal))}
            rx={2}
            className="fill-primary"
          />
          <rect
            x={x(i) + 2}
            y={Math.min(zeroY, y(d.current))}
            width={barW}
            height={Math.abs(zeroY - y(d.current))}
            rx={2}
            className="fill-amber-500"
          />
          <text x={x(i)} y={H - 8} textAnchor="middle" fontSize={TEXTE} className="fill-muted-foreground">
            {annee(d.year)}
          </text>
        </g>
      ))}
    </svg>
  );
}

function YieldCurveChart() {
  const W = 420, H = 200;
  const pad = { top: 18, right: 20, bottom: 26, left: 40 };
  const data = sovereignCurve;
  const min = 3, max = 8, range = max - min;
  const iw = W - pad.left - pad.right, ih = H - pad.top - pad.bottom;
  const x = (i: number) => pad.left + (i / (data.length - 1)) * iw;
  const y = (v: number) => pad.top + ((max - v) / range) * ih;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      role="img"
      aria-label="Courbe des taux souverains, rendement par échéance de 1 à 10 ans"
    >
      {[4, 5, 6, 7, 8].map((g) => {
        const gy = y(g);
        return (
          <g key={g}>
            <line x1={pad.left} x2={W - pad.right} y1={gy} y2={gy} className="stroke-border" strokeDasharray="3 3" />
            <text x={pad.left - 6} y={gy + 3} textAnchor="end" fontSize={TEXTE} className="fill-muted-foreground tabular-nums">
              {pourcentFr(g, 0)}
            </text>
          </g>
        );
      })}
      <path
        d={`M ${data.map((d, i) => `${x(i)},${y(d.yield)}`).join(" L ")} L ${x(data.length - 1)},${H - pad.bottom} L ${pad.left},${H - pad.bottom} Z`}
        className="fill-primary/10"
      />
      <polyline points={data.map((d, i) => `${x(i)},${y(d.yield)}`).join(" ")} fill="none" strokeWidth={2} className="stroke-primary" />
      {data.map((d, i) => (
        <g key={d.tenor}>
          <circle cx={x(i)} cy={y(d.yield)} r={3} className="fill-primary" />
          <text x={x(i)} y={H - 8} textAnchor="middle" fontSize={TEXTE} className="fill-muted-foreground">
            {echeance(d.tenor)}
          </text>
        </g>
      ))}
    </svg>
  );
}

function EmbiSpreadChart() {
  const W = 420, H = 200;
  const pad = { top: 18, right: 16, bottom: 26, left: 40 };
  const pts = [320, 350, 395, 385, 400, 385];
  const min = 300, max = 420, range = max - min;
  const iw = W - pad.left - pad.right, ih = H - pad.top - pad.bottom;
  const x = (i: number) => pad.left + (i / (pts.length - 1)) * iw;
  const y = (v: number) => pad.top + ((max - v) / range) * ih;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Évolution de l'écart EMBI, en points de base">
      {[300, 340, 380, 420].map((g) => {
        const gy = y(g);
        return (
          <g key={g}>
            <line x1={pad.left} x2={W - pad.right} y1={gy} y2={gy} className="stroke-border" strokeDasharray="3 3" />
            <text x={pad.left - 6} y={gy + 3} textAnchor="end" fontSize={TEXTE} className="fill-muted-foreground tabular-nums">
              {g}
            </text>
          </g>
        );
      })}
      <polyline points={pts.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" strokeWidth={2} className="stroke-primary" />
      {pts.map((v, i) => (
        <circle key={i} cx={x(i)} cy={y(v)} r={3} className="fill-primary" />
      ))}
    </svg>
  );
}

function CocoaBarChart() {
  const W = 420, H = 200;
  const pad = { top: 18, right: 16, bottom: 26, left: 34 };
  const data = cocoaProduction;
  const maxV = 3;
  const iw = W - pad.left - pad.right, ih = H - pad.top - pad.bottom;
  const bw = iw / data.length;
  const x = (i: number) => pad.left + i * bw + bw / 2;
  const y = (v: number) => pad.top + ((maxV - v) / maxV) * ih;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      role="img"
      aria-label="Production et exportations de cacao de 2021 à 2025, en millions de tonnes"
    >
      {[0, 1, 2, 3].map((g) => {
        const gy = y(g);
        return (
          <g key={g}>
            <line x1={pad.left} x2={W - pad.right} y1={gy} y2={gy} className="stroke-border" strokeDasharray="3 3" />
            <text x={pad.left - 6} y={gy + 3} textAnchor="end" fontSize={TEXTE} className="fill-muted-foreground tabular-nums">
              {g}
            </text>
          </g>
        );
      })}
      {data.map((d, i) => (
        <g key={d.year}>
          <rect
            x={x(i) - bw * 0.35}
            y={y(d.production)}
            width={bw * 0.3}
            height={H - pad.bottom - y(d.production)}
            rx={2}
            className="fill-primary"
          />
          <rect
            x={x(i) + bw * 0.05}
            y={y(d.exports)}
            width={bw * 0.3}
            height={H - pad.bottom - y(d.exports)}
            rx={2}
            className="fill-amber-500"
          />
          <text x={x(i)} y={H - 8} textAnchor="middle" fontSize={TEXTE} className="fill-muted-foreground">
            {d.year}
          </text>
        </g>
      ))}
    </svg>
  );
}

function CocoaPriceChart() {
  const W = 420, H = 200;
  const pad = { top: 18, right: 20, bottom: 26, left: 46 };
  const data = cocoaPrices;
  const min = 2000, max = 5600, range = max - min;
  const iw = W - pad.left - pad.right, ih = H - pad.top - pad.bottom;
  const x = (i: number) => pad.left + (i / (data.length - 1)) * iw;
  const y = (v: number) => pad.top + ((max - v) / range) * ih;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Prix du cacao de 2021 à 2025, en USD par tonne">
      {[2000, 3000, 4000, 5000].map((g) => {
        const gy = y(g);
        return (
          <g key={g}>
            <line x1={pad.left} x2={W - pad.right} y1={gy} y2={gy} className="stroke-border" strokeDasharray="3 3" />
            <text x={pad.left - 6} y={gy + 3} textAnchor="end" fontSize={TEXTE} className="fill-muted-foreground tabular-nums">
              {entierFr(g)}
            </text>
          </g>
        );
      })}
      <path
        d={`M ${data.map((d, i) => `${x(i)},${y(d.value)}`).join(" L ")} L ${x(data.length - 1)},${H - pad.bottom} L ${pad.left},${H - pad.bottom} Z`}
        className="fill-primary/10"
      />
      <polyline points={data.map((d, i) => `${x(i)},${y(d.value)}`).join(" ")} fill="none" strokeWidth={2} className="stroke-primary" />
      {data.map((d, i) => (
        <g key={d.year}>
          <circle cx={x(i)} cy={y(d.value)} r={3} className="fill-primary" />
          <text x={x(i)} y={H - 8} textAnchor="middle" fontSize={TEXTE} className="fill-muted-foreground">
            {d.year}
          </text>
        </g>
      ))}
    </svg>
  );
}

function PeerBarChart() {
  const W = 520, H = 200;
  const pad = { top: 18, right: 16, bottom: 26, left: 40 };
  const data = waemuPeers;
  const maxV = 8;
  const iw = W - pad.left - pad.right, ih = H - pad.top - pad.bottom;
  const bw = iw / data.length;
  const x = (i: number) => pad.left + i * bw + bw / 2;
  const y = (v: number) => pad.top + ((maxV - v) / maxV) * ih;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      role="img"
      aria-label="Croissance du PIB réel prévue en 2025 pour cinq pays de l'UEMOA"
    >
      {[0, 2, 4, 6, 8].map((g) => {
        const gy = y(g);
        return (
          <g key={g}>
            <line x1={pad.left} x2={W - pad.right} y1={gy} y2={gy} className="stroke-border" strokeDasharray="3 3" />
            <text x={pad.left - 6} y={gy + 3} textAnchor="end" fontSize={TEXTE} className="fill-muted-foreground tabular-nums">
              {pourcentFr(g, 0)}
            </text>
          </g>
        );
      })}
      {data.map((d, i) => {
        const ivoirien = d.country === "Côte d'Ivoire";
        return (
          <g key={d.country}>
            <rect
              x={x(i) - bw * 0.3}
              y={y(d.growth)}
              width={bw * 0.6}
              height={H - pad.bottom - y(d.growth)}
              rx={2}
              className={ivoirien ? "fill-primary" : "fill-muted-foreground/40"}
            />
            <text x={x(i)} y={y(d.growth) - 5} textAnchor="middle" fontSize={TEXTE} className="fill-foreground tabular-nums">
              {nombreFr(d.growth, 1)}
            </text>
            <text x={x(i)} y={H - 8} textAnchor="middle" fontSize={TEXTE} className="fill-muted-foreground">
              {nomPair(d.country)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function ScatterPlot() {
  const W = 400, H = 210;
  const pad = { top: 20, right: 16, bottom: 36, left: 34 };
  const pts = waemuPeers.map((p) => ({ x: p.growth, y: p.inflation, nom: nomPair(p.country) }));
  const minX = 4, maxX = 7, rangeX = maxX - minX;
  const minY = 2, maxY = 4.5, rangeY = maxY - minY;
  const iw = W - pad.left - pad.right, ih = H - pad.top - pad.bottom;
  const x = (v: number) => pad.left + ((v - minX) / rangeX) * iw;
  const y = (v: number) => pad.top + ((maxY - v) / rangeY) * ih;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      role="img"
      aria-label="Inflation selon la croissance prévue en 2025, cinq pays de l'UEMOA"
    >
      {[2, 3, 4].map((g) => (
        <g key={`y${g}`}>
          <line x1={pad.left} x2={W - pad.right} y1={y(g)} y2={y(g)} className="stroke-border" strokeDasharray="3 3" />
          <text x={pad.left - 6} y={y(g) + 3} textAnchor="end" fontSize={TEXTE} className="fill-muted-foreground tabular-nums">
            {nombreFr(g, 0)}
          </text>
        </g>
      ))}
      {[4, 5, 6, 7].map((g) => (
        <g key={`x${g}`}>
          <line x1={x(g)} x2={x(g)} y1={pad.top} y2={H - pad.bottom} className="stroke-border" strokeDasharray="3 3" />
          <text x={x(g)} y={H - pad.bottom + 14} textAnchor="middle" fontSize={TEXTE} className="fill-muted-foreground tabular-nums">
            {nombreFr(g, 0)}
          </text>
        </g>
      ))}
      {pts.map((p, i) => {
        // Le nom se pose à droite du point, sauf près du bord droit.
        const aDroite = x(p.x) < pad.left + iw * 0.7;
        return (
          <g key={p.nom}>
            <line x1={x(p.x)} y1={y(minY)} x2={x(p.x)} y2={y(maxY)} className="stroke-primary/15" />
            <circle cx={x(p.x)} cy={y(p.y)} r={5} className={i === 0 ? "fill-primary" : "fill-muted-foreground/60"} />
            <text
              x={aDroite ? x(p.x) + 8 : x(p.x) - 8}
              y={y(p.y) + 4}
              textAnchor={aDroite ? "start" : "end"}
              fontSize={TEXTE}
              className={i === 0 ? "fill-foreground font-medium" : "fill-muted-foreground"}
            >
              {p.nom}
            </text>
          </g>
        );
      })}
      <text x={pad.left} y={pad.top - 8} fontSize={TEXTE} className="fill-muted-foreground">
        Inflation (%)
      </text>
      <text x={W - pad.right} y={H - 4} textAnchor="end" fontSize={TEXTE} className="fill-muted-foreground">
        Croissance du PIB (%)
      </text>
    </svg>
  );
}
