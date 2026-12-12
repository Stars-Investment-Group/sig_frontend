import { ScoreBar } from "@/components/common/ScoreGauge";
import {
  ARetenir,
  Bloc,
  MomentumBadge,
  OutlookBadge,
  Point,
  SousTitre,
  Statut,
  libellePilier,
  libellePolitique,
  libelleSurveillance,
} from "@/components/country/shared";
import type { CountryProfile } from "@/data/countryProfile";
import type { PillarKey, RatingDriver } from "@shared/schema";
import { DYNAMIQUE, PERSPECTIVE, libelleRegime, nombreFr, nomPays, pourcentFr } from "@/lib/libelles";
import { cn } from "@/lib/utils";

/**
 * Onglet Qualitative Analysis — planche P7.
 *
 * Contenu editorial par nature : la planche attend des narratifs qu'aucun
 * module backend ne produit. Tout est donc **derive des scores** pour rester
 * coherent avec la notation de l'onglet voisin, et le point ouvert 3 du plan
 * (redaction analyste ou champ backend ?) reste a trancher.
 *
 * Les onze sections de la planche sont numerotees comme elle.
 *
 * Absente : la **carte infranationale** du bloc « Strategic Sector Focus ».
 * Elle demande une source de decoupage administratif que le fond Natural Earth
 * ne fournit pas — point ouvert 4.
 *
 * Refonte du 2026-12-11 : les onze titres passent en francais, numeros
 * conserves pour garder le fil de la planche sur une page aussi longue. Les
 * cartes dans la carte (colonnes de l'architecture, phases du regime) et les
 * tuiles d'icones (priorites, profils d'investisseurs) sont retirees : les
 * colonnes deviennent des bandes a filets, les listes des lignes. Le tableau
 * des dependances devient une liste lisible au telephone. Les chiffres
 * s'ecrivent a la francaise et les qualificatifs anglais (« Strong »,
 * « High », « Moderate ») sont traduits. Deux estimations que rien ne
 * signalait le disent maintenant : la structure sectorielle et la
 * composition de la croissance.
 */

const pillarScore = (profile: CountryProfile, key: PillarKey): number =>
  profile.rating.pillars.find((p) => p.key === key)?.score ?? 5;

/** Qualificatif a trois paliers, pour transformer un score en phrase. */
const grade = (score: number, scale: [string, string, string]): string =>
  score >= 6.5 ? scale[0] : score >= 4.5 ? scale[1] : scale[2];

/** « le pilier « Capacité budgétaire » » : le nom entre guillemets evite d'accorder un article. */
const pilier = (driver: RatingDriver | undefined) =>
  driver ? `« ${libellePilier(driver.label)} »` : null;

export function QualitativeTab({ profile }: { profile: CountryProfile }) {
  const { country, regime, rating, metrics } = profile;
  const advanced = country.incomeLevel === "High";
  const nom = nomPays(country.code, country.name);
  const regimeFr = libelleRegime(regime.regime);
  const dynamique = (DYNAMIQUE[regime.momentum]?.mot ?? regime.momentum).toLowerCase();
  const politique = libellePolitique(regime.policyStance);
  const atout = pilier(rating.positiveDrivers[0]);
  const frein = pilier(rating.negativeDrivers[0]);

  const tiles = [
    {
      label: "Perspectives de croissance",
      value: grade(pillarScore(profile, "macroStrength"), ["Solides", "Modérées", "Fragiles"]),
      score: pillarScore(profile, "macroStrength"),
      detail: `${pourcentFr(metrics.growth)}, régime ${regimeFr.toLowerCase()}.`,
    },
    {
      label: "Crédibilité de la politique",
      value: grade(pillarScore(profile, "politicalInstitutionalQuality"), [
        "Élevée",
        "Correcte",
        "Sous surveillance",
      ]),
      score: pillarScore(profile, "politicalInstitutionalQuality"),
      detail: `Politique ${politique.toLowerCase()}, taux à ${pourcentFr(metrics.policyRate, 2)}.`,
    },
    {
      label: "Résilience extérieure",
      value: grade(pillarScore(profile, "externalResilience"), ["Confortable", "Modérée", "Tendue"]),
      score: pillarScore(profile, "externalResilience"),
      detail: `Compte courant à ${pourcentFr(metrics.currentAccount)} du PIB.`,
    },
  ];

  const policyMix = [
    {
      label: "Budgétaire",
      value: grade(pillarScore(profile, "fiscalCapacity"), [
        "Marge préservée",
        "Consolidation graduelle",
        "Consolidation contrainte",
      ]),
    },
    { label: "Monétaire", value: politique },
    {
      label: "Régime de change",
      value: country.currency === "XOF" ? "Fixe (ancrage euro)" : "Flottement géré",
    },
    {
      label: "Structurel",
      value: grade(pillarScore(profile, "structuralOpportunity"), [
        "Réformes actives",
        "Réformes progressives",
        "Réformes à l'arrêt",
      ]),
    },
  ];

  return (
    <div className="space-y-6">
      {/* ===== 1. Vue SIG d'ensemble ===== */}
      <Bloc
        titre="1. Vue SIG d'ensemble"
        action={
          <>
            <OutlookBadge outlook={rating.outlook} />
            <MomentumBadge momentum={regime.momentum} />
          </>
        }
      >
        <p className="px-4 pb-3 text-sm leading-relaxed text-muted-foreground">
          {nom} se situe en régime <strong className="text-foreground">{regimeFr.toLowerCase()}</strong>{" "}
          avec une dynamique {dynamique}. Le score composite de{" "}
          <strong className="text-foreground">{nombreFr(rating.compositeScore, 1)}/10</strong> place le
          pays au {rating.rank}
          <sup>{rating.rank === 1 ? "er" : "e"}</sup> rang de l&apos;univers suivi. La trajectoire dépend
          d&apos;abord {atout ? `du pilier ${atout}` : "de la croissance"}, tandis que{" "}
          {frein ? `le pilier ${frein}` : "le profil de risque"} constitue la principale réserve.
        </p>

        <div className="grid gap-px border-t border-border bg-border sm:grid-cols-3 [&>*]:bg-card">
          {tiles.map((tile) => (
            <div key={tile.label} className="px-4 py-3">
              <p className="text-xs text-muted-foreground">{tile.label}</p>
              <p className="mt-0.5 text-base font-semibold text-foreground">{tile.value}</p>
              <ScoreBar value={tile.score} max={10} className="mt-1.5" />
              <p className="mt-2 text-xs leading-snug text-muted-foreground">{tile.detail}</p>
            </div>
          ))}
        </div>

        <div className="border-t border-border px-4 py-3">
          <SousTitre>Points clés de la Vue SIG</SousTitre>
          <ul className="mt-2 grid gap-x-8 gap-y-1.5 text-sm leading-relaxed text-muted-foreground lg:grid-cols-2">
            {profile.houseView.bullets.map((bullet) => (
              <li key={bullet} className="flex gap-2">
                <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-muted-foreground" />
                {bullet}
              </li>
            ))}
          </ul>
        </div>
      </Bloc>

      {/* ===== 2. Régime macro et politique économique ===== */}
      <Bloc titre="2. Régime macro et politique économique">
        <div className="grid divide-y divide-border border-t border-border lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          <div className="px-4 py-3">
            <p className="mb-3 text-sm text-muted-foreground">
              Régime macro :{" "}
              <strong className="text-foreground">
                {regimeFr}, {dynamique}
              </strong>
            </p>
            <RegimePhases profile={profile} />

            <SousTitre className="mt-5">Dosage des politiques (actuel)</SousTitre>
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
              {policyMix.map((item) => (
                <div key={item.label} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{item.label}</dt>
                  <dd className="text-sm font-medium leading-snug text-foreground">{item.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="px-4 py-3">
            <SousTitre>Priorités de politique économique</SousTitre>
            <ul className="mt-2 divide-y divide-border">
              {buildPolicyPriorities(profile).map((item) => (
                <li key={item.title} className="py-2 first:pt-0 last:pb-0">
                  <p className="text-sm font-medium text-foreground">{item.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{item.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Bloc>

      {/* ===== 3. Architecture économique ===== */}
      <Bloc
        titre="3. Architecture économique du pays"
        sousTitre="Modèle économique structurel, des dotations aux résultats"
      >
        <CountryArchitecture profile={profile} />

        <div className="grid divide-y divide-border border-t border-border lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          <div className="px-4 py-3">
            <SousTitre>Structure économique</SousTitre>
            <p className="mb-2 text-xs text-muted-foreground">Estimation selon le niveau de revenu</p>
            <EconomicStructure advanced={advanced} />
          </div>
          <div className="px-4 py-3">
            <SousTitre>Composition de la croissance</SousTitre>
            <p className="mb-2 text-xs text-muted-foreground">
              Répartition type des contributions, en points de PIB
            </p>
            <GrowthComposition profile={profile} />
          </div>
        </div>

        <ARetenir>
          La chaîne tient d&apos;abord {atout ? `au pilier ${atout}` : "aux moteurs de croissance"} ; la
          boucle de réinvestissement reste conditionnée par{" "}
          {frein ? `le pilier ${frein}` : "la capacité budgétaire"}.
        </ARetenir>
      </Bloc>

      {/* ===== 4 + 5 + 6. Atouts, expositions, secteur ===== */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Bloc titre="4. Atouts stratégiques">
          <ListeFacteurs drivers={rating.positiveDrivers} point="bg-green-500" />
        </Bloc>

        <Bloc titre="5. Expositions stratégiques">
          <ListeFacteurs drivers={rating.negativeDrivers} point="bg-red-500" />
        </Bloc>

        <Bloc titre="6. Secteur stratégique prioritaire" sousTitre="Chaîne de valeur du secteur prioritaire">
          <div className="border-t border-border px-4 py-3">
            <ValueChain />
            <SousTitre className="mt-4">Opportunités d&apos;investissement</SousTitre>
            <ul className="mt-1.5 space-y-1 text-sm text-muted-foreground">
              {[
                "Productivité agricole et vulgarisation",
                "Replantation et agriculture résiliente au climat",
                "Transformation et broyage locaux",
                "Certification qualité et traçabilité",
                "Logistique, stockage et chaîne du froid",
              ].map((item) => (
                <li key={item} className="flex gap-2">
                  <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-muted-foreground" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <ARetenir>
            Monter dans la chaîne de valeur capte davantage de valeur ajoutée domestique et réduit
            l&apos;exposition au prix de la matière brute.
          </ARetenir>
          <p className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground">
            La carte des régions prévue par la maquette attend une source de découpage administratif.
          </p>
        </Bloc>
      </section>

      {/* ===== 7 + 8. Dépendances et contexte politique ===== */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Bloc titre="7. Dépendances et vulnérabilités">
          <ul className="divide-y divide-border border-t border-border">
            {buildDependencies(profile).map((row) => {
              const impact = IMPACT[row.impact] ?? { mot: row.impact, point: "bg-muted-foreground" };
              return (
                <li key={row.label} className="px-4 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <span className="min-w-0 text-sm font-medium text-foreground">{row.label}</span>
                    <Statut point={impact.point} mot={`Impact ${impact.mot}`} />
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{row.mitigation}</p>
                </li>
              );
            })}
          </ul>
        </Bloc>

        <Bloc titre="8. Contexte politique et géopolitique">
          <div className="border-t border-border px-4 py-3">
            <PoliticalTimeline profile={profile} />
          </div>
          <div className="border-t border-border px-4 py-3">
            <SousTitre>Évaluation</SousTitre>
            <ul className="mt-1.5 space-y-1.5 text-sm text-muted-foreground">
              {buildPoliticalAssessment(profile).map((item) => (
                <li key={item} className="flex gap-2">
                  <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-muted-foreground" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </Bloc>
      </section>

      {/* ===== 9 + 10. Transmission et risques ===== */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Bloc
          titre="9. Canaux de transmission des marchés"
          sousTitre="Des facteurs globaux aux résultats domestiques"
        >
          {/* Trois colonnes sauf quand le bloc n'a qu'une demi-largeur
              étroite (entre 1024 et 1280 px) : elles y seraient illisibles. */}
          <div className="grid gap-px border-t border-border bg-border sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3 [&>*]:bg-card">
            {[
              {
                title: "Facteurs globaux",
                items: ["Taux des économies avancées", "Prix des matières premières", "Appétit pour le risque"],
              },
              {
                title: "Transmission",
                items: [
                  country.currency === "XOF" ? "Parité fixe : pas de canal de change" : "Canal de change",
                  "Coût du financement externe",
                  "Termes de l'échange",
                ],
              },
              {
                title: "Effets domestiques",
                items: [
                  `Croissance : ${pourcentFr(metrics.growth)}`,
                  `Inflation : ${pourcentFr(metrics.inflation)}`,
                  `Solde budgétaire : ${pourcentFr(metrics.fiscalBalance)} du PIB`,
                ],
              },
            ].map((column, i) => (
              <div key={column.title} className="px-4 py-3">
                <SousTitre>
                  <span className="mr-1.5 tabular-nums text-muted-foreground">{i + 1}</span>
                  {column.title}
                </SousTitre>
                <ul className="mt-1.5 space-y-1 text-xs text-muted-foreground">
                  {column.items.map((item) => (
                    <li key={item} className="flex gap-2">
                      <span aria-hidden="true" className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-muted-foreground" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
            Sensibilité la plus forte :{" "}
            <span className="font-medium text-foreground">
              {country.currency === "XOF"
                ? "prix des matières premières et liquidité globale"
                : "taux directeurs externes et change"}
            </span>
            .
          </p>
        </Bloc>

        <Bloc titre="10. Risques et catalyseurs">
          <div className="grid divide-y divide-border border-t border-border sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div className="px-4 py-3">
              <SousTitre className="flex items-center gap-1.5">
                <Point className="bg-red-500" />
                Risques principaux
              </SousTitre>
              <ListeSimple items={rating.downgradeTriggers} />
            </div>
            <div className="px-4 py-3">
              <SousTitre className="flex items-center gap-1.5">
                <Point className="bg-green-500" />
                Catalyseurs
              </SousTitre>
              <ListeSimple items={rating.upgradeTriggers} />
            </div>
          </div>
        </Bloc>
      </section>

      {/* ===== 11. Implications pour les investisseurs ===== */}
      <Bloc titre="11. Implications pour les investisseurs" sousTitre="Cinq profils, une lecture par profil">
        <div
          className={cn(
            "hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground",
            COLONNES_INVESTISSEURS
          )}
        >
          <span>Profil</span>
          <span>Périmètre</span>
          <span>Implication</span>
        </div>
        <ul className="divide-y divide-border border-t border-border lg:border-t-0">
          {buildInvestorImplications(profile).map((row) => (
            <li key={row.profile} className={cn("px-4 py-2.5", COLONNES_INVESTISSEURS)}>
              <span className="block text-sm font-medium text-foreground">{row.profile}</span>
              <span className="block text-xs text-muted-foreground">{row.context}</span>
              <span className="mt-1 block text-sm text-foreground lg:mt-0">{row.implication}</span>
            </li>
          ))}
        </ul>
      </Bloc>
    </div>
  );
}

const COLONNES_INVESTISSEURS =
  "lg:grid lg:grid-cols-[11rem_minmax(0,1fr)_minmax(0,1.5fr)] lg:items-baseline lg:gap-4";

/** L'impact d'une dependance : la valeur reste anglaise, comparee plus bas. */
const IMPACT: Record<string, { mot: string; point: string }> = {
  High: { mot: "élevé", point: "bg-red-500" },
  Medium: { mot: "moyen", point: "bg-amber-500" },
};

function ListeFacteurs({ drivers, point }: { drivers: RatingDriver[]; point: string }) {
  return (
    <ul className="divide-y divide-border border-t border-border">
      {drivers.map((driver) => (
        <li key={driver.label} className="px-4 py-2.5">
          <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
            <Point className={point} />
            {libellePilier(driver.label)}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{driver.rationale}</p>
        </li>
      ))}
    </ul>
  );
}

function ListeSimple({ items }: { items: string[] }) {
  return (
    <ul className="mt-1.5 space-y-1.5 text-sm text-muted-foreground">
      {items.map((item) => (
        <li key={item} className="flex gap-2">
          <span aria-hidden="true" className="mt-2 h-1 w-1 shrink-0 rounded-full bg-muted-foreground" />
          {item}
        </li>
      ))}
    </ul>
  );
}

/* =========================================================================
 * Frise des phases de régime
 * ========================================================================= */

const PHASE_TONE: Record<string, string> = {
  Expansion: "bg-emerald-500",
  Boom: "bg-emerald-600",
  Goldilocks: "bg-emerald-400",
  Recovery: "bg-blue-500",
  Transition: "bg-amber-500",
  Stagflation: "bg-orange-600",
  Recession: "bg-red-500",
};

/**
 * La planche montre quatre phases datees. `MacroRegime` ne porte qu'un
 * `validFrom`/`validTo` : les phases amont sont donc estimees, et la phase a
 * venir affichee en pointilles. Le module 4 les remplacera par son historique.
 *
 * Les phases ne sont plus des encadres dans l'encadre : un trait de couleur
 * au-dessus du nom suffit a les distinguer, et la phase en cours est dite en
 * toutes lettres plutot que par un liseré.
 */
function RegimePhases({ profile }: { profile: CountryProfile }) {
  const { regime } = profile;
  const currentYear = regime.validFrom.getFullYear();
  const priorPhase = regime.momentum === "Improving" ? "Recovery" : "Transition";

  const phases = [
    { label: "Stabilisation", span: `${currentYear - 14}–${currentYear - 11}`, tone: PHASE_TONE.Recession, current: false, future: false },
    { label: libelleRegime(priorPhase), span: `${currentYear - 10}–${currentYear - 6}`, tone: PHASE_TONE[priorPhase], current: false, future: false },
    { label: libelleRegime(regime.regime), span: `${currentYear - 5}–${currentYear}`, tone: PHASE_TONE[regime.regime] ?? "bg-slate-400", current: true, future: false },
    { label: "Consolidation", span: `${currentYear + 1} et après`, tone: "", current: false, future: true },
  ];

  return (
    <ol className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
      {phases.map((phase) => (
        // La cle est la periode : deux phases peuvent porter le meme nom
        // (« Transition » avant « Transition »), jamais la meme periode.
        <li key={phase.span} className="min-w-0">
          <span
            aria-hidden="true"
            className={cn(
              "block rounded-full",
              phase.future ? "border-t-2 border-dashed border-muted-foreground/50" : cn("h-1", phase.tone)
            )}
          />
          <p
            className={cn(
              "mt-1.5 truncate text-xs",
              phase.current ? "font-semibold text-foreground" : "font-medium text-muted-foreground"
            )}
          >
            {phase.label}
          </p>
          <p className="text-[11px] tabular-nums text-muted-foreground">
            {phase.span}
            {phase.current && " · en cours"}
            {phase.future && " · attendue"}
          </p>
        </li>
      ))}
    </ol>
  );
}

/* =========================================================================
 * Architecture pays
 * ========================================================================= */

function CountryArchitecture({ profile }: { profile: CountryProfile }) {
  const { country, metrics } = profile;
  const advanced = country.incomeLevel === "High";

  const columns = [
    {
      title: "Dotations",
      items: advanced
        ? ["Capital humain qualifié", "Base industrielle installée", "Marchés de capitaux profonds", "Infrastructure mature"]
        : ["Ressources agricoles et minières", "Démographie jeune", "Position géographique", "Terres arables"],
    },
    {
      title: "Moteurs de croissance",
      items: advanced
        ? ["Services à forte valeur", "Industrie exportatrice", "Innovation et technologie", "Consommation intérieure"]
        : ["Agro-industrie", "Infrastructures et BTP", "Énergie et logistique", "Services et commerce"],
    },
    {
      title: "Résultats économiques",
      items: [
        `Croissance : ${pourcentFr(metrics.growth)}`,
        `Inflation : ${pourcentFr(metrics.inflation)}`,
        `Chômage : ${pourcentFr(metrics.unemployment)}`,
        `Solde budgétaire : ${pourcentFr(metrics.fiscalBalance)} du PIB`,
      ],
    },
    {
      title: "Leviers",
      items: ["Cadre institutionnel", "Accès au financement", "Intégration régionale", "Capital humain"],
    },
  ];

  return (
    <>
      {/* Les quatre étapes de la chaîne, numérotées dans l'ordre de lecture :
          le numéro remplace les flèches, qui disparaissaient au téléphone. */}
      <div className="grid gap-px border-t border-border bg-border sm:grid-cols-2 xl:grid-cols-4 [&>*]:bg-card">
        {columns.map((column, i) => (
          <div key={column.title} className="px-4 py-3">
            <SousTitre>
              <span className="mr-1.5 tabular-nums text-muted-foreground">{i + 1}</span>
              {column.title}
            </SousTitre>
            <ul className="mt-1.5 space-y-1 text-xs text-muted-foreground">
              {column.items.map((item) => (
                <li key={item} className="flex gap-2">
                  <span aria-hidden="true" className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-muted-foreground" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">
        Boucle de réinvestissement : épargne → investissement → productivité → croissance.
      </p>
    </>
  );
}

/* =========================================================================
 * Structure économique et composition de la croissance
 * ========================================================================= */

/**
 * Repartition sectorielle estimee a partir du niveau de revenu.
 *
 * Aucun module ne sert encore la structure sectorielle ; la regle de Clark
 * (plus une economie s'enrichit, plus les services pesent) donne une estimation
 * defendable, et le libelle le dit.
 */
function EconomicStructure({ advanced }: { advanced: boolean }) {
  const slices = advanced
    ? [
        { label: "Agriculture", value: 2, color: "#059669" },
        { label: "Industrie", value: 23, color: "#2563EB" },
        { label: "Services", value: 75, color: "#94A3B8" },
      ]
    : [
        { label: "Agriculture", value: 22, color: "#059669" },
        { label: "Industrie", value: 27, color: "#2563EB" },
        { label: "Services", value: 51, color: "#94A3B8" },
      ];

  const circumference = 2 * Math.PI * 40;
  let offset = 0;

  return (
    <div className="flex items-center gap-4">
      <svg
        viewBox="0 0 100 100"
        className="h-24 w-24 shrink-0 -rotate-90"
        role="img"
        aria-label={`Structure sectorielle estimée : ${slices.map((s) => `${s.label.toLowerCase()} ${s.value} %`).join(", ")}`}
      >
        {slices.map((slice) => {
          const dash = (slice.value / 100) * circumference;
          const element = (
            <circle
              key={slice.label}
              cx="50"
              cy="50"
              r="40"
              fill="none"
              stroke={slice.color}
              strokeWidth="14"
              strokeDasharray={`${dash} ${circumference - dash}`}
              strokeDashoffset={-offset}
            />
          );
          offset += dash;
          return element;
        })}
      </svg>
      <ul className="flex-1 space-y-1.5">
        {slices.map((slice) => (
          <li key={slice.label} className="flex items-center justify-between gap-2 text-sm">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: slice.color }} />
              {slice.label}
            </span>
            <span className="font-semibold tabular-nums text-foreground">
              {slice.value}
              {" "}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Contributions a la croissance, en points de PIB, sommant au total observe. */
function GrowthComposition({ profile }: { profile: CountryProfile }) {
  const total = profile.metrics.growth;
  // Repartition type : la consommation privee porte l'essentiel, puis
  // l'investissement, le solde exterieur et la depense publique.
  const shares = [
    { label: "Consommation privée", share: 0.42, color: "#059669" },
    { label: "Investissement", share: 0.38, color: "#2563EB" },
    { label: "Exportations nettes", share: 0.12, color: "#D97706" },
    { label: "Consommation publique", share: 0.08, color: "#DC2626" },
  ];
  const max = Math.max(...shares.map((s) => Math.abs(s.share * total)), 0.1);

  return (
    <>
      <ul className="space-y-2">
        {shares.map((item) => {
          const value = Math.round(item.share * total * 10) / 10;
          return (
            <li key={item.label}>
              <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
                <span className="text-muted-foreground">{item.label}</span>
                <span className="font-semibold tabular-nums text-foreground">
                  {nombreFr(value, 1)}
                  {" "}pt
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${(Math.abs(value) / max) * 100}%`,
                    backgroundColor: item.color,
                  }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 flex items-baseline justify-between border-t border-border pt-2 text-sm">
        <span className="font-medium text-foreground">Croissance du PIB réel</span>
        <span className="font-semibold tabular-nums text-foreground">{pourcentFr(total)}</span>
      </p>
    </>
  );
}

/* =========================================================================
 * Chaîne de valeur et frise politique
 * ========================================================================= */

function ValueChain() {
  const steps = [
    { label: "Production", hint: "Petits producteurs" },
    { label: "Agrégation", hint: "Collecte, logistique" },
    { label: "Transformation", hint: "Valeur ajoutée" },
    { label: "Marchés globaux", hint: "Marques, export" },
  ];
  return (
    <ol className="space-y-2">
      {steps.map((step, i) => (
        <li key={step.label} className="flex items-baseline gap-2.5">
          <span className="w-3 shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">{i + 1}</span>
          <span className="min-w-0">
            <span className="block text-sm font-medium text-foreground">{step.label}</span>
            <span className="block text-xs text-muted-foreground">{step.hint}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * Frise politique.
 *
 * Les jalons sont cales sur l'annee de la revue courante : aucun module ne sert
 * de calendrier electoral, mais la structure de la planche est respectee et se
 * remplira avec le module 9.
 */
function PoliticalTimeline({ profile }: { profile: CountryProfile }) {
  const year = profile.rating.reviewDate.getFullYear();
  const milestones = [
    { period: `${year - 6}`, label: "Élection présidentielle", hint: "Transition pacifique", point: "bg-green-500" },
    { period: `${year - 5}–${year - 2}`, label: "Continuité institutionnelle", hint: "Agenda de réformes", point: "bg-green-500" },
    { period: `${year}`, label: "Cycle électoral", hint: "Échéance à venir", point: "bg-amber-500" },
    { period: `${year + 1} et après`, label: "Test de stabilité", hint: "Période post-électorale", point: "bg-muted-foreground" },
  ];

  return (
    <ol className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
      {milestones.map((m) => (
        <li key={m.period} className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-semibold tabular-nums text-foreground">
            <Point className={m.point} />
            {m.period}
          </p>
          <p className="mt-0.5 text-xs font-medium leading-tight text-foreground">{m.label}</p>
          <p className="text-[11px] leading-tight text-muted-foreground">{m.hint}</p>
        </li>
      ))}
    </ol>
  );
}

/* =========================================================================
 * Contenus dérivés
 * ========================================================================= */

function buildPolicyPriorities(profile: CountryProfile) {
  return [
    {
      title: "Discipline budgétaire",
      text: profile.rating.upgradeTriggers[0] ?? "Maintenir la trajectoire de déficit.",
    },
    {
      title: "Développement du secteur privé",
      text: "Climat des affaires, exécution des PPP, accès au financement.",
    },
    { title: "Capital humain", text: "Qualité de l'éducation, formation, emploi." },
    {
      title: "Infrastructure et énergie",
      text: "Combler le déficit électrique, logistique et numérique.",
    },
    {
      title: "Gouvernance et institutions",
      text: "Transparence et gestion des finances publiques.",
    },
  ];
}

function buildDependencies(profile: CountryProfile) {
  const { country, rating, metrics } = profile;
  const external = pillarScore(profile, "externalResilience");
  const fiscal = pillarScore(profile, "fiscalCapacity");
  const impactOf = (score: number) => (score < 5.5 ? "High" : "Medium");

  return [
    {
      label: country.currency === "XOF" ? "Ancrage monétaire à l'euro" : "Conditions financières globales",
      impact: impactOf(external),
      mitigation: grade(external, [
        "Réserves confortables",
        "Réserves adéquates",
        "Réserves à reconstituer",
      ]),
    },
    {
      label: "Financement du déficit",
      impact: impactOf(fiscal),
      mitigation: `Solde à ${pourcentFr(metrics.fiscalBalance)} du PIB, ${grade(fiscal, [
        "accès au marché préservé",
        "recours accru au marché régional",
        "dépendance aux bailleurs",
      ])}`,
    },
    {
      label: "Concentration des exportations",
      impact: impactOf(pillarScore(profile, "structuralOpportunity")),
      mitigation: rating.upgradeTriggers[0] ?? "Agenda de diversification à préciser",
    },
    {
      label: "Stabilité institutionnelle",
      impact: impactOf(pillarScore(profile, "politicalInstitutionalQuality")),
      mitigation: rating.watchStatus ? libelleSurveillance(rating.watchStatus) : "Aucune surveillance active",
    },
    {
      label: "Sensibilité climatique",
      impact: country.incomeLevel === "High" ? "Medium" : "High",
      mitigation: "Systèmes d'alerte précoce et planification de l'adaptation",
    },
  ];
}

function buildPoliticalAssessment(profile: CountryProfile): string[] {
  const score = pillarScore(profile, "politicalInstitutionalQuality");
  return [
    grade(score, [
      "Environnement politique stable sur la période récente.",
      "Continuité institutionnelle, avec quelques incertitudes d'exécution.",
      "Incertitude institutionnelle marquée.",
    ]),
    "Capacité de l'État et agenda de croissance inclusive soutiennent l'atténuation du risque.",
    `Qualité institutionnelle notée ${nombreFr(score, 1)}/10 dans le module 5.`,
    profile.rating.watchStatus
      ? `Statut de surveillance : ${libelleSurveillance(profile.rating.watchStatus)}.`
      : "Aucun statut de surveillance actif.",
  ];
}

function buildInvestorImplications(profile: CountryProfile) {
  const { rating, regime, metrics } = profile;
  const market = pillarScore(profile, "marketAttractiveness");
  const perspective = (PERSPECTIVE[rating.outlook]?.mot ?? rating.outlook).toLowerCase();
  const dynamique = (DYNAMIQUE[regime.momentum]?.mot ?? regime.momentum).toLowerCase();

  return [
    {
      profile: "Investisseur souverain",
      context: "Dette souveraine et suivi de la notation.",
      implication: `Score ${nombreFr(rating.compositeScore, 1)}/10, perspective ${perspective} : ${grade(
        market,
        [
          "portage attractif au regard du risque.",
          "portage correct, à surveiller sur la duration.",
          "prime de risque élevée, exposition à limiter.",
        ]
      )}`,
    },
    {
      profile: "Investisseur actions",
      context: "Exposition aux marchés frontières et émergents.",
      implication: grade(pillarScore(profile, "macroStrength"), [
        "Environnement porteur pour les bénéfices.",
        "Sélectivité requise par secteur.",
        "Visibilité insuffisante sur les bénéfices.",
      ]),
    },
    {
      profile: "Crédit privé",
      context: "Financement d'entreprises et d'infrastructures.",
      implication: grade(pillarScore(profile, "fiscalCapacity"), [
        "Structures robustes, risque souverain contenu.",
        "Exiger des garanties et un suivi rapproché.",
        "Risque de refinancement élevé.",
      ]),
    },
    {
      profile: "Actifs réels",
      context: "Infrastructure, agro-industrie, immobilier.",
      implication: grade(pillarScore(profile, "structuralOpportunity"), [
        "Pipeline d'opportunités structurelles clair.",
        "Opportunités ciblées, horizon long.",
        "Horizon d'investissement à rallonger.",
      ]),
    },
    {
      profile: "Gestion des risques",
      context: "Suivi du risque pays dans le portefeuille.",
      implication: `Score de risque ${metrics.riskScore}/100, dynamique ${dynamique} : ajuster les couvertures en conséquence.`,
    },
  ];
}
