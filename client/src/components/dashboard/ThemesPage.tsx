import { useMemo, useState } from "react";
import { Link, useSearchParams } from "wouter";
import { ArrowLeft, ChevronRight, Search } from "lucide-react";
import { Flag } from "@/components/Flag";
import { Button } from "@/components/ui/button";
import { Breadcrumb } from "@/components/common/Breadcrumb";
import { KeyTakeaway } from "@/components/common/KeyTakeaway";
import { ScoreBar } from "@/components/common/ScoreGauge";
import { Sparkline } from "@/components/dashboard/Sparkline";
import { STATIC_THEMES, getTheme, type ThemeDetail } from "@/data/themes";
import { getCountryProfile } from "@/data/countryProfile";
import { useUniverseSources } from "@/api/universeSources";
import { sourceAttr } from "@/api/useApiData";
import { STATIC_COUNTRIES, getStaticHistory } from "@/data/mockData";
import type { ThemeSignal, ThemeTrend } from "@shared/schema";
import { cn } from "@/lib/utils";
import { DetailPrive } from "@/auth/Gate";

/**
 * Themes Explorer — module 11.
 *
 * Specifie par `Tracker Section Theme Explore SIG.pdf`. La page repond a une
 * question que ni la fiche pays ni l'explorateur d'indicateurs ne traitent :
 * **naviguer par sujet** plutot que par pays ou par serie.
 *
 * Le theme ouvert vit dans l'URL (`/themes?code=inflation_prices`) : le
 * drill-down de la spec est donc partageable, et le retour a la liste ne perd
 * rien. Les quatre fonctionnalites attendues y sont : vue agregee, comparaison
 * entre pays du perimetre, signaux, et acces aux indicateurs sous-jacents.
 *
 * Refonte du 2026-12-11 : les huit cartes deviennent une liste, ou l'on
 * compare d'un coup d'oeil signaux, tendance et score ; le detail regroupe
 * ses chiffres dans une bande et met les signaux en tete, puisque c'est ce
 * qu'on vient y chercher. Les tuiles colorees par theme sont retirees : huit
 * couleurs sans signification se lisaient comme un code qu'il n'y avait pas.
 */

/* =========================================================================
 * Vocabulaire
 * ========================================================================= */

const TENDANCE: Record<ThemeTrend, { mot: string; point: string }> = {
  improving: { mot: "En amélioration", point: "bg-green-500" },
  stable: { mot: "Stable", point: "bg-blue-500" },
  deteriorating: { mot: "En dégradation", point: "bg-red-500" },
};

/** La gravite etait affichee telle que stockee : « HIGH », en capitales anglaises. */
const GRAVITE: Record<ThemeSignal["severity"], { mot: string; point: string }> = {
  critical: { mot: "Critique", point: "bg-red-500" },
  high: { mot: "Élevée", point: "bg-orange-500" },
  medium: { mot: "Moyenne", point: "bg-amber-500" },
  low: { mot: "Faible", point: "bg-muted-foreground" },
};

const TYPE_SIGNAL: Record<ThemeSignal["signalType"], string> = {
  threshold_breach: "Seuil franchi",
  trend_change: "Inflexion",
  regime_shift: "Bascule de régime",
};

/** Nombre a la francaise : virgule, vrai signe moins. */
const fr = (v: number, decimales = 1) =>
  v.toFixed(decimales).replace(".", ",").replace("-", "−");

/** « 2026-04-01 » -> « 1 avr. 2026 ». L'heure est retiree avant la lecture :
 *  une date seule lue en UTC peut reculer d'un jour selon le fuseau. */
const jour = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const nomPays = (code: string) => STATIC_COUNTRIES.find((c) => c.code === code)?.name ?? code;

function Point({ className }: { className: string }) {
  return <span aria-hidden="true" className={cn("inline-block h-2 w-2 shrink-0 rounded-full", className)} />;
}

/* =========================================================================
 * Page
 * ========================================================================= */

export function ThemesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const code = searchParams.get("code");
  const theme = code ? getTheme(code) : undefined;

  const open = (next: string) => setSearchParams({ code: next });
  const back = () => setSearchParams({});

  // Niveau B : la liste des thèmes est publique, le détail d'un thème
  // demande un compte. Le découpage tombe juste — seule la vue de détail
  // interroge l'API ; la liste se dérive côté client.
  if (!theme) return <ListeThemes onOpen={open} />;
  return (
    <DetailPrive
      quoi={`Le détail du thème « ${theme.name} »`}
      detail="La liste des thèmes reste consultable librement. Les indicateurs, les pays concernés et les signaux calculés demandent un compte, vous reviendrez sur ce thème après connexion."
    >
      <DetailTheme theme={theme} onBack={back} />
    </DetailPrive>
  );
}

/* =========================================================================
 * Liste des themes
 * ========================================================================= */

const COLONNES_LISTE =
  "lg:grid lg:grid-cols-[minmax(0,1.8fr)_4rem_6rem_5rem_9rem_7rem_1rem] lg:items-center lg:gap-4";

function ListeThemes({ onOpen }: { onOpen: (code: string) => void }) {
  const [query, setQuery] = useState("");
  const [avecSignaux, setAvecSignaux] = useState(false);

  const nbAvecSignaux = STATIC_THEMES.filter((t) => t.activeSignals > 0).length;

  const themes = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return STATIC_THEMES.filter(
      (t) =>
        (!needle ||
          t.name.toLowerCase().includes(needle) ||
          (t.description ?? "").toLowerCase().includes(needle)) &&
        (!avecSignaux || t.activeSignals > 0)
    );
  }, [query, avecSignaux]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Explorateur de thèmes</h1>
        <p className="text-sm text-muted-foreground">
          Naviguer par sujet d&apos;analyse plutôt que par pays ou par région.
        </p>
      </div>

      <section className="card-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-baseline gap-2">
            <h2 className="text-base font-semibold text-foreground">Thèmes</h2>
            <span className="text-xs text-muted-foreground">
              {themes.length} sur {STATIC_THEMES.length}
            </span>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full sm:w-auto">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher un thème"
                aria-label="Rechercher un thème"
                className="h-8 w-full rounded-md border border-border bg-background pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring sm:w-48"
              />
            </div>
            <button
              onClick={() => setAvecSignaux((v) => !v)}
              aria-pressed={avecSignaux}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                avecSignaux
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
            >
              Avec signaux actifs · {nbAvecSignaux}
            </button>
          </div>
        </div>

        <div
          className={cn(
            "hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground",
            COLONNES_LISTE
          )}
        >
          <span>Thème</span>
          <span className="text-right">Pays</span>
          <span className="text-right">Indicateurs</span>
          <span className="text-right">Signaux</span>
          <span>Tendance</span>
          <span>Score</span>
          <span />
        </div>

        {themes.length === 0 ? (
          <p className="border-t border-border px-4 py-10 text-center text-sm text-muted-foreground lg:border-t-0">
            Aucun thème ne correspond à cette recherche.
          </p>
        ) : (
          <ul className="divide-y divide-border border-t border-border lg:border-t-0">
            {themes.map((t) => (
              <li key={t.code}>
                <LigneTheme theme={t} onOpen={() => onOpen(t.code)} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function LigneTheme({ theme, onOpen }: { theme: ThemeDetail; onOpen: () => void }) {
  const tendance = TENDANCE[theme.trend];
  const signaux = (
    <span
      className={cn(
        "tabular-nums",
        theme.activeSignals > 0 ? "font-medium text-amber-600 dark:text-amber-500" : "text-muted-foreground"
      )}
    >
      {theme.activeSignals}
    </span>
  );
  const score =
    theme.averageScore === null ? (
      // Pas de barre sans score : une barre vide se lirait comme un zéro.
      <span className="text-xs text-muted-foreground" title="En attente d'indicateurs au catalogue">
        Non noté
      </span>
    ) : (
      <span className="block">
        <span className="text-sm font-semibold tabular-nums text-foreground">{theme.averageScore}</span>
        <ScoreBar value={theme.averageScore} max={100} className="mt-1 h-1" />
      </span>
    );

  return (
    <button
      onClick={onOpen}
      className={cn("w-full px-4 py-3 text-left transition-colors hover:bg-accent/40", COLONNES_LISTE)}
    >
      {/* Nom et description : la seule colonne toujours visible. */}
      <span className="flex items-start justify-between gap-3 lg:block">
        <span className="min-w-0">
          <span className="block text-sm font-medium text-foreground">{theme.name}</span>
          <span className="block text-xs text-muted-foreground">{theme.description}</span>
        </span>
        {/* Téléphone : le score à droite du nom. */}
        <span className="w-16 shrink-0 text-right lg:hidden">{score}</span>
      </span>

      {/* Téléphone : les compteurs et la tendance sur une ligne. */}
      <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground lg:hidden">
        <span>
          {theme.countryCount} pays · {theme.indicatorCount} indicateur{theme.indicatorCount > 1 ? "s" : ""} ·{" "}
          {signaux} {theme.activeSignals > 1 ? "signaux" : "signal"}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Point className={tendance.point} />
          {tendance.mot}
        </span>
      </span>

      {/* Grand écran : une colonne par mesure. */}
      <span className="hidden text-right text-sm tabular-nums text-foreground lg:block">{theme.countryCount}</span>
      <span className="hidden text-right text-sm tabular-nums text-foreground lg:block">{theme.indicatorCount}</span>
      <span className="hidden text-right text-sm lg:block">{signaux}</span>
      <span className="hidden items-center gap-1.5 text-xs text-foreground lg:flex">
        <Point className={tendance.point} />
        {tendance.mot}
      </span>
      <span className="hidden lg:block">{score}</span>
      <ChevronRight className="hidden h-4 w-4 text-muted-foreground lg:block" aria-hidden="true" />
    </button>
  );
}

/* =========================================================================
 * Detail d'un theme
 * ========================================================================= */

function Chiffre({
  label,
  valeur,
  suffixe,
  ton,
  children,
}: {
  label: string;
  valeur: string;
  suffixe?: string;
  ton?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("mt-0.5 text-xl font-semibold tabular-nums text-foreground", ton)}>
        {valeur}
        {suffixe && <span className="ml-0.5 text-xs font-normal text-muted-foreground">{suffixe}</span>}
      </p>
      {children}
    </div>
  );
}

function Bloc({
  titre,
  sousTitre,
  children,
}: {
  titre: string;
  sousTitre?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="card-surface overflow-hidden">
      <div className="px-4 py-3">
        <h2 className="text-base font-semibold text-foreground">{titre}</h2>
        {sousTitre && <p className="mt-0.5 text-xs text-muted-foreground">{sousTitre}</p>}
      </div>
      {children}
    </section>
  );
}

const COLONNES_SIGNAUX = "sm:grid sm:grid-cols-[10rem_minmax(0,1fr)_6.5rem_6rem] sm:items-center sm:gap-4";
const COLONNES_PAYS = "sm:grid sm:grid-cols-[1.5rem_minmax(0,1fr)_7rem_5rem_6.5rem] sm:items-center sm:gap-4";

function DetailTheme({ theme, onBack }: { theme: ThemeDetail; onBack: () => void }) {
  const sources = useUniverseSources();

  // Comparaison : les pays du perimetre, classes par score composite.
  const countries = useMemo(
    () =>
      theme.countryCodes
        .map((code) => {
          const profile = getCountryProfile(code, sources.data);
          return {
            code,
            name: profile.country.name,
            region: profile.country.region,
            score: Math.round(profile.rating.compositeScore * 10),
            riskScore: profile.metrics.riskScore,
            change: profile.rating.changeSincePrior,
          };
        })
        .sort((a, b) => b.score - a.score),
    [theme.countryCodes, sources.data]
  );

  // Les petites courbes montrent un seul pays : on dit lequel, sans quoi on
  // les lirait comme une moyenne du perimetre.
  const apercu = theme.countryCodes[0];

  return (
    <div className="space-y-6" {...sourceAttr(sources.fromApi)}>
      {/* ===== En-tête ===== */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <Breadcrumb items={[{ label: "Thèmes", href: "/themes" }, { label: theme.name }]} className="mb-1" />
          <h1 className="text-2xl font-bold text-foreground">{theme.name}</h1>
          <p className="text-sm text-muted-foreground">{theme.description}</p>
        </div>
        <Button variant="outline" size="sm" className="gap-2" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" /> Tous les thèmes
        </Button>
      </div>

      {/* ===== Chiffres du thème ===== */}
      <section className="card-surface grid grid-cols-2 gap-px overflow-hidden bg-border sm:grid-cols-4 [&>*]:bg-card">
        <Chiffre label="Pays concernés" valeur={String(theme.countryCount)} />
        <Chiffre label="Indicateurs" valeur={String(theme.indicatorCount)} />
        <Chiffre
          label="Signaux actifs"
          valeur={String(theme.activeSignals)}
          ton={theme.activeSignals > 0 ? "text-amber-600 dark:text-amber-500" : undefined}
        />
        {theme.averageScore === null ? (
          <Chiffre label="Score moyen" valeur="Non noté" ton="text-base text-muted-foreground" />
        ) : (
          <Chiffre label="Score moyen" valeur={String(theme.averageScore)} suffixe="/100">
            <ScoreBar value={theme.averageScore} max={100} className="mt-1.5 h-1" />
          </Chiffre>
        )}
      </section>

      {/* ===== Signaux : ce qu'on vient chercher, donc en premier ===== */}
      <Bloc
        titre="Signaux à surveiller"
        sousTitre="Seuils franchis et régimes en dégradation, calculés sur les données courantes"
      >
        {theme.signals.length > 0 ? (
          <>
            <div
              className={cn(
                "hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground",
                COLONNES_SIGNAUX
              )}
            >
              <span>Pays</span>
              <span>Signal</span>
              <span>Gravité</span>
              <span className="text-right">Déclenché le</span>
            </div>
            <ul className="divide-y divide-border border-t border-border sm:border-t-0">
              {theme.signals.map((signal) => {
                const gravite = GRAVITE[signal.severity];
                return (
                  <li key={signal.id} className={cn("px-4 py-2.5 text-sm", COLONNES_SIGNAUX)}>
                    <span className="flex items-center justify-between gap-3 sm:block">
                      <span className="flex min-w-0 items-center gap-2">
                        {signal.countryCode && <Flag code={signal.countryCode} size={16} />}
                        {signal.countryCode ? (
                          <Link
                            href={`/countries/${signal.countryCode}`}
                            className="truncate font-medium text-foreground hover:underline"
                          >
                            {signal.countryName}
                          </Link>
                        ) : (
                          <span className="truncate font-medium text-foreground">{signal.countryName}</span>
                        )}
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground sm:hidden">
                        {jour(signal.triggeredAt)}
                      </span>
                    </span>
                    <span className="mt-1 block min-w-0 sm:mt-0">
                      <span className="block text-foreground">{signal.message}</span>
                      <span className="block text-xs text-muted-foreground">
                        {TYPE_SIGNAL[signal.signalType]}
                        <span className="sm:hidden">
                          {" · "}
                          <span className="inline-flex items-center gap-1 align-middle">
                            <Point className={gravite.point} />
                            {gravite.mot}
                          </span>
                        </span>
                      </span>
                    </span>
                    <span className="hidden items-center gap-1.5 text-xs text-foreground sm:flex">
                      <Point className={gravite.point} />
                      {gravite.mot}
                    </span>
                    <span className="hidden text-right text-xs tabular-nums text-muted-foreground sm:block">
                      {jour(signal.triggeredAt)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <p className="border-t border-border px-4 py-6 text-sm text-muted-foreground">
            Aucun signal actif sur ce thème : aucun seuil franchi, aucun régime en dégradation dans le
            périmètre.
          </p>
        )}
      </Bloc>

      {/* ===== Indicateurs du thème ===== */}
      <Bloc
        titre="Indicateurs du thème"
        sousTitre={
          apercu
            ? `Courbe et dernière valeur pour ${nomPays(apercu)}, premier pays du périmètre`
            : undefined
        }
      >
        {theme.indicators.length > 0 ? (
          <ul className="divide-y divide-border border-t border-border">
            {theme.indicators.map((indicator) => {
              const history = apercu ? getStaticHistory(apercu, indicator.code) : [];
              const dernier = history.at(-1)?.value;
              const pourcent = indicator.unit === "%";
              return (
                <li key={indicator.code} className="flex items-center gap-4 px-4 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">{indicator.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {pourcent ? "en %" : indicator.unit}
                    </span>
                  </span>
                  {history.length > 1 && (
                    <>
                      <span className="sm:hidden">
                        <Sparkline data={history.map((o) => o.value)} width={72} height={22} />
                      </span>
                      <span className="hidden sm:inline">
                        <Sparkline data={history.map((o) => o.value)} width={140} height={24} />
                      </span>
                    </>
                  )}
                  <span className="w-16 shrink-0 text-right text-sm font-semibold tabular-nums text-foreground">
                    {dernier === undefined ? "—" : pourcent ? `${fr(dernier)} %` : fr(dernier)}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="border-t border-border px-4 py-6 text-sm text-muted-foreground">
            Aucun indicateur de ce thème n&apos;est encore disponible.
          </p>
        )}

        {theme.plannedIndicators.length > 0 && (
          <div className="border-t border-border px-4 py-3">
            <KeyTakeaway tone="caution">
              Prévus mais pas encore disponibles : {theme.plannedIndicators.join(", ")}. Ils comptent
              dans les {theme.indicatorCount} indicateurs annoncés ; leurs courbes apparaîtront dès
              qu&apos;ils seront servis.
            </KeyTakeaway>
          </div>
        )}
      </Bloc>

      {/* ===== Comparaison des pays du périmètre ===== */}
      <Bloc
        titre="Comparaison des pays"
        sousTitre={`Les ${countries.length} pays du périmètre, classés par score composite`}
      >
        <div
          className={cn(
            "hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground",
            COLONNES_PAYS
          )}
        >
          <span>#</span>
          <span>Pays</span>
          <span>Score</span>
          <span className="text-right">Risque</span>
          <span className="text-right">Depuis la revue</span>
        </div>
        <ul className="divide-y divide-border border-t border-border sm:border-t-0">
          {countries.map((country, index) => (
            <li key={country.code} className={cn("flex items-center gap-3 px-4 py-2.5 text-sm", COLONNES_PAYS)}>
              <span className="w-5 shrink-0 text-xs tabular-nums text-muted-foreground">{index + 1}</span>
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <Flag code={country.code} size={16} />
                <span className="min-w-0">
                  <Link
                    href={`/countries/${country.code}`}
                    className="block truncate font-medium text-foreground hover:underline"
                  >
                    {country.name}
                  </Link>
                  <span className="block text-xs text-muted-foreground">
                    {country.region}
                    <span className="sm:hidden"> · risque {country.riskScore}/100</span>
                  </span>
                </span>
              </span>
              <span className="w-14 shrink-0 sm:w-auto">
                <span className="font-semibold tabular-nums text-foreground">{country.score}</span>
                <ScoreBar value={country.score} max={100} className="mt-1 h-1" />
              </span>
              <span className="hidden text-right text-xs tabular-nums text-muted-foreground sm:block">
                {country.riskScore}/100
              </span>
              <span className="w-14 shrink-0 text-right sm:w-auto">
                <Variation valeur={country.change} />
              </span>
            </li>
          ))}
        </ul>
      </Bloc>
    </div>
  );
}

/** Variation de la note depuis la revue precedente : plus haut est mieux. */
function Variation({ valeur }: { valeur: number }) {
  const nul = Math.abs(valeur) < 0.005;
  return (
    <span
      className={cn(
        "inline-block rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums",
        nul
          ? "bg-muted text-muted-foreground"
          : valeur > 0
            ? "bg-green-500/10 text-green-700 dark:text-green-400"
            : "bg-red-500/10 text-red-700 dark:text-red-400"
      )}
    >
      {nul ? "0,00" : `${valeur > 0 ? "+" : ""}${fr(valeur, 2)}`}
    </span>
  );
}
