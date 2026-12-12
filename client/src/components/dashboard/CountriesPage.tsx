import { Suspense, lazy, useEffect, useMemo } from "react";
import { useLocation, useParams, useSearchParams } from "wouter";
import { ChevronDown, Download, GitCompare, Lock, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Flag } from "@/components/Flag";
import { Breadcrumb } from "@/components/common/Breadcrumb";
import { COUNTRY_TABS, DEFAULT_TAB, isCountryTab } from "@/components/country/tabs";
import { dateLongue } from "@/components/country/shared";
import { getCountryProfile } from "@/data/countryProfile";
import { useCountrySources } from "@/api/countrySources";
import { sourceAttr } from "@/api/useApiData";
import { STATIC_COUNTRIES } from "@/data/mockData";
import { useI18n } from "@/lib/i18n";
import { libelleRevenu, nomPays, nomRegion } from "@/lib/libelles";
import { cn } from "@/lib/utils";
import { exporterPdf, partagerLien } from "@/lib/partage";
import { DetailPrive } from "@/auth/Gate";
import { useAccessState } from "@/auth/AuthContext";

/**
 * Fiche pays — conteneur à onglets.
 *
 * Le pays **et** l'onglet vivent dans l'URL (`/countries/:code/:tab`) : un lien
 * partagé rouvre exactement la même vue, et la recherche globale peut pointer
 * sur un onglet précis. Les anciens liens `?code=XXX` restent honorés puis
 * réécrits vers la forme canonique.
 *
 * Refonte du 2026-12-11 : l'en-tête parle français (région, revenu, date en
 * toutes lettres), la date rejoint la ligne de description au lieu d'un bloc
 * à part, et le sélecteur de pays est trié par nom français — on cherche
 * « Sénégal » à la lettre S, pas après le Royaume-Uni. Au téléphone, les six
 * onglets tiennent sur une grille visible d'un coup au lieu d'une barre qui
 * défilait de côté et cachait la moitié des sections.
 */

/** Pays affiché par défaut — le pays vitrine des maquettes. */
const DEFAULT_COUNTRY = "CIV";

const SummaryTab = lazy(() =>
  import("@/components/country/SummaryTab").then((m) => ({ default: m.SummaryTab }))
);
const NotationRiskTab = lazy(() =>
  import("@/components/country/NotationRiskTab").then((m) => ({ default: m.NotationRiskTab }))
);
const QuantitativeTab = lazy(() =>
  import("@/components/country/QuantitativeTab").then((m) => ({ default: m.QuantitativeTab }))
);
const QualitativeTab = lazy(() =>
  import("@/components/country/QualitativeTab").then((m) => ({ default: m.QualitativeTab }))
);
const ForecastsTab = lazy(() =>
  import("@/components/country/ForecastsTab").then((m) => ({ default: m.ForecastsTab }))
);
const TrendsTab = lazy(() =>
  import("@/components/country/TrendsTab").then((m) => ({ default: m.TrendsTab }))
);

export function CountriesPage() {
  const params = useParams<{ code?: string; tab?: string }>();
  const [searchParams] = useSearchParams();
  const [location, navigate] = useLocation();
  const { t } = useI18n();

  // `?code=` est l'ancienne forme : on la lit encore, puis on la réécrit.
  const requested = (params.code ?? searchParams.get("code") ?? DEFAULT_COUNTRY).toUpperCase();
  const country =
    STATIC_COUNTRIES.find((c) => c.code === requested) ??
    STATIC_COUNTRIES.find((c) => c.code === DEFAULT_COUNTRY) ??
    STATIC_COUNTRIES[0];

  const tab = isCountryTab(params.tab) ? (params.tab as string) : DEFAULT_TAB;
  const canonical = `/countries/${country.code}/${tab}`;

  // Toute URL incomplète ou inconnue converge vers la forme canonique.
  useEffect(() => {
    const [path] = location.split("?");
    if (path !== canonical) navigate(canonical, { replace: true });
  }, [canonical, location, navigate]);

  // Les six onglets consomment ce profil et rien d'autre : brancher les
  // sources ici fait donc basculer toute la fiche.
  const sources = useCountrySources(country.code);
  const profile = useMemo(
    () => getCountryProfile(country.code, sources.data),
    [country.code, sources.data]
  );

  // Dernier segment du fil d'Ariane : l'onglet courant, dans la langue active.
  const activeTab = COUNTRY_TABS.find((item) => item.slug === tab);
  const activeTabLabel = activeTab
    ? t(activeTab.i18nKey) === activeTab.i18nKey
      ? activeTab.label
      : t(activeTab.i18nKey)
    : "";

  const nom = nomPays(country.code, country.name);

  return (
    <div className="space-y-6" {...sourceAttr(sources.fromApi)}>
      <CountryHeader
        tabLabel={activeTabLabel}
        code={country.code}
        name={nom}
        region={country.region}
        subregion={country.subregion}
        incomeLevel={country.incomeLevel}
        lastUpdated={profile.lastUpdated}
        onSelect={(code) => navigate(`/countries/${code}/${tab}`)}
        onCompare={(code) => navigate(`/compare?codes=${comparisonCodes(code)}`)}
      />

      <CountryTabBar active={tab} countryCode={country.code} t={t} />

      {/* Niveau B. Le document parle de « fiche détaillée » : le Résumé est
          l'aperçu public, les cinq onglets d'analyse sont le détail. La
          barre d'onglets reste entière et marque les onglets réservés d'un
          cadenas — masquer les onglets cacherait au visiteur ce que le
          compte lui apporterait. */}
      {tab === "summary" ? (
        <Suspense fallback={<TabLoader />}>
          <SummaryTab profile={profile} />
        </Suspense>
      ) : (
        <DetailPrive
          quoi={`L'onglet « ${activeTabLabel} »`}
          detail={`Le résumé de ${nom} reste consultable librement. L'analyse détaillée (notation, séries, prévisions et signaux) demande un compte, et vous serez ramené sur cet onglet.`}
        >
          <Suspense fallback={<TabLoader />}>
            {tab === "notation" && <NotationRiskTab profile={profile} />}
            {tab === "quantitative" && <QuantitativeTab profile={profile} />}
            {tab === "qualitative" && <QualitativeTab profile={profile} />}
            {tab === "forecasts" && <ForecastsTab profile={profile} />}
            {tab === "trends" && <TrendsTab profile={profile} />}
          </Suspense>
        </DetailPrive>
      )}
    </div>
  );
}

/**
 * Sélection de départ d'une comparaison lancée depuis la fiche pays : le pays
 * courant, puis ses pairs de même région. C'est la question qu'on se pose en
 * arrivant depuis une fiche — « comment se situe-t-il chez lui ? ».
 */
function comparisonCodes(code: string): string {
  const country = STATIC_COUNTRIES.find((c) => c.code === code);
  const peers = STATIC_COUNTRIES.filter(
    (c) => c.region === country?.region && c.code !== code
  ).slice(0, 3);
  return [code, ...peers.map((p) => p.code)].join(",");
}

/** Les pays du sélecteur, par ordre alphabétique de leur nom français. */
const PAYS_TRIES = [...STATIC_COUNTRIES].sort((a, b) =>
  nomPays(a.code, a.name).localeCompare(nomPays(b.code, b.name), "fr")
);

/* =========================================================================
 * En-tête pays
 * ========================================================================= */

function CountryHeader({
  tabLabel,
  code,
  name,
  region,
  subregion,
  incomeLevel,
  lastUpdated,
  onSelect,
  onCompare,
}: {
  /** Libelle de l'onglet courant, dernier segment du fil d'Ariane. */
  tabLabel: string;
  code: string;
  /** Nom deja traduit en francais. */
  name: string;
  region: string;
  subregion: string | null;
  incomeLevel: string | null;
  lastUpdated: Date;
  onSelect: (code: string) => void;
  onCompare: (code: string) => void;
}) {
  // La sous-region repete parfois la region (« UEMOA ») : on ne l'ecrit qu'une fois.
  const tags = [
    nomRegion(region),
    subregion && subregion !== region ? nomRegion(subregion) : null,
    incomeLevel ? `Revenu ${libelleRevenu(incomeLevel).toLowerCase()}` : null,
  ].filter(Boolean) as string[];

  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {/* Les planches P5 a P9 posent un fil d'Ariane au-dessus du titre. Il
            remplace le surtitre de P2 : il dit la meme chose, et il navigue. */}
        <Breadcrumb
          items={[
            { label: "Pays", href: "/countries" },
            { label: name },
            { label: tabLabel },
          ]}
        />
        <div className="mt-1.5 flex min-w-0 items-center gap-3">
          <Flag code={code} size={32} />
          <h1 className="truncate text-2xl font-bold text-foreground">{name}</h1>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {tags.join(" · ")}
          <span className="block sm:inline">
            <span className="hidden sm:inline"> · </span>
            Mis à jour le {dateLongue(lastUpdated)}
          </span>
        </p>
      </div>

      <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto print:hidden">
        <div className="relative w-full sm:w-auto">
          <select
            value={code}
            onChange={(e) => onSelect(e.target.value)}
            aria-label="Choisir un pays"
            className="h-9 w-full appearance-none rounded-md border border-border bg-card pl-3 pr-8 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-ring sm:w-52"
          >
            {PAYS_TRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {nomPays(c.code, c.name)}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        </div>
        <Button
          variant="outline"
          size="sm"
          className="h-9 gap-1.5"
          onClick={() => onCompare(code)}
          title="Comparer ce pays à ses pairs"
        >
          <GitCompare className="h-4 w-4" aria-hidden="true" /> Comparer
        </Button>
        {/* Ces deux boutons n'avaient aucun `onClick` : on cliquait, rien ne
            se passait. Voir `lib/partage.ts`. */}
        <Button
          variant="outline"
          size="sm"
          className="h-9 gap-1.5"
          onClick={() => partagerLien(`${name} · SIG Global Macro Tracker`)}
          title="Copier le lien de cette fiche"
        >
          <Share2 className="h-4 w-4" aria-hidden="true" /> Partager
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="h-9 gap-1.5"
          onClick={exporterPdf}
          title="Ouvre l'impression : choisissez « Enregistrer au format PDF »"
        >
          <Download className="h-4 w-4" aria-hidden="true" /> PDF
        </Button>
      </div>
    </div>
  );
}

/* =========================================================================
 * Barre d'onglets
 * ========================================================================= */

/**
 * Deux formes pour une meme liste. Sous 1280 px, une grille de boutons (deux
 * colonnes au telephone, trois sur tablette) : les six sections se voient
 * d'un coup, ce que la barre defilante ne permettait pas — elle en cachait
 * trois sur quatre au telephone, sans rien qui le signale. A partir de
 * 1280 px, la barre soulignee classique, qui y tient sur une ligne.
 *
 * Les icones des onglets sont retirees : six pictogrammes a cote de six mots
 * n'apprenaient rien, et prenaient la place dont les libelles francais, plus
 * longs, ont besoin. Seul reste le cadenas, qui, lui, informe.
 */
function CountryTabBar({
  active,
  countryCode,
  t,
}: {
  active: string;
  countryCode: string;
  t: (key: string) => string;
}) {
  const [, navigate] = useLocation();
  const verrouille = useAccessState() === "locked";

  return (
    <div
      role="tablist"
      aria-label="Sections de la fiche pays"
      className={cn(
        "grid grid-cols-2 gap-1 rounded-lg bg-muted p-1 sm:grid-cols-3 print:hidden",
        "xl:flex xl:gap-1 xl:overflow-x-auto xl:rounded-none xl:border-b xl:border-border xl:bg-transparent xl:p-0"
      )}
    >
      {COUNTRY_TABS.map((item) => {
        const selected = item.slug === active;
        const label = t(item.i18nKey);
        return (
          <button
            key={item.slug}
            role="tab"
            type="button"
            aria-selected={selected}
            onClick={() => navigate(`/countries/${countryCode}/${item.slug}`)}
            className={cn(
              "flex min-w-0 items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-medium transition-colors",
              "focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              "xl:-mb-px xl:shrink-0 xl:justify-start xl:whitespace-nowrap xl:rounded-none xl:border-b-2 xl:px-3 xl:py-2.5",
              selected
                ? "bg-background text-foreground shadow-sm xl:border-primary xl:bg-transparent xl:text-primary xl:shadow-none"
                : "text-muted-foreground hover:text-foreground xl:border-transparent xl:hover:border-border"
            )}
          >
            <span className="min-w-0 text-center leading-tight xl:text-left">
              {label === item.i18nKey ? item.label : label}
            </span>
            {verrouille && item.slug !== DEFAULT_TAB && (
              <Lock
                className="h-3 w-3 shrink-0 opacity-60"
                aria-label="Réservé aux titulaires d'un compte"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Squelette du chargement d'un onglet : la forme de la page qui arrive. */
function TabLoader() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Chargement de l'onglet">
      <div className="h-28 animate-pulse rounded-lg border border-border bg-card" />
      <div className="h-64 animate-pulse rounded-lg border border-border bg-card" />
    </div>
  );
}
