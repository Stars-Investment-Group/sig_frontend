import { lazy, Suspense } from "react";
import { Switch, Route, Redirect, Router as WouterRouter } from "wouter";
import { queryClient } from "@/lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { I18nProvider } from "@/lib/i18n";
import { AuthProvider } from "@/auth/AuthContext";
import { ModalAuthProvider } from "@/auth/ModalAuth";
import { PagePrivee } from "@/auth/Gate";
import AppLayout from "@/components/layout/AppLayout";

/* ===== Code-splitting : chaque page est chargée à la demande
   (améliore nettement le temps de chargement initial et le bundle) ===== */
const GlobalOverview = lazy(() => import("@/pages/GlobalOverview"));
const RegimesPage = lazy(() =>
  import("@/components/dashboard/RegimesPage").then((m) => ({ default: m.RegimesPage }))
);
const RegionsPage = lazy(() =>
  import("@/components/dashboard/RegionsPage").then((m) => ({ default: m.RegionsPage }))
);
const CountriesPage = lazy(() =>
  import("@/components/dashboard/CountriesPage").then((m) => ({ default: m.CountriesPage }))
);
const ThemesPage = lazy(() =>
  import("@/components/dashboard/ThemesPage").then((m) => ({ default: m.ThemesPage }))
);
const ComparePage = lazy(() =>
  import("@/components/dashboard/ComparePage").then((m) => ({ default: m.ComparePage }))
);
const DataExplorerPage = lazy(() =>
  import("@/components/dashboard/DataExplorerPage").then((m) => ({ default: m.DataExplorerPage }))
);
const IndicatorsPage = lazy(() =>
  import("@/components/dashboard/IndicatorsPage").then((m) => ({ default: m.IndicatorsPage }))
);
const MarketsPage = lazy(() =>
  import("@/components/dashboard/MarketsPage").then((m) => ({ default: m.MarketsPage }))
);
const PolicyTrackerPage = lazy(() =>
  import("@/components/dashboard/PolicyTrackerPage").then((m) => ({ default: m.PolicyTrackerPage }))
);
const CalendarPage = lazy(() =>
  import("@/components/dashboard/CalendarPage").then((m) => ({ default: m.CalendarPage }))
);
const AlertsPage = lazy(() =>
  import("@/components/dashboard/AlertsPage").then((m) => ({ default: m.AlertsPage }))
);
const WatchlistPage = lazy(() =>
  import("@/components/dashboard/WatchlistPage").then((m) => ({ default: m.WatchlistPage }))
);
const ReportsPage = lazy(() =>
  import("@/components/dashboard/ReportsPage").then((m) => ({ default: m.ReportsPage }))
);
const ScreenerPage = lazy(() =>
  import("@/components/dashboard/ScreenerPage").then((m) => ({ default: m.ScreenerPage }))
);
const SettingsPage = lazy(() =>
  import("@/components/dashboard/SettingsPage").then((m) => ({ default: m.SettingsPage }))
);
const LoginPage = lazy(() =>
  import("@/auth/LoginPage").then((m) => ({ default: m.LoginPage }))
);
const NotFound = lazy(() => import("@/pages/not-found"));

/** Fallback de chargement léger affiché pendant le lazy-load d'une page. */
function PageLoader() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Chargement de la page">
      <div className="space-y-2">
        <div className="h-7 w-64 animate-pulse rounded bg-muted" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded bg-muted" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-40 animate-pulse rounded-lg border border-border bg-card" />
        ))}
      </div>
    </div>
  );
}

/** Pays d'atterrissage des anciennes routes sans code pays. */
const LEGACY_COUNTRY = "CIV";

/* =========================================================================
 * Les niveaux d'acces, `Acces_Pages_Tracker.pdf` du 2026-11-21.
 *
 * `client/src/auth/access.ts` en est le registre ; ce routeur n'en est que
 * l'application. Les pages de **niveau C** sont enveloppees de `PagePrivee`,
 * qui renvoie l'anonyme vers `/login?next=…`. Les pages de **niveau B**
 * s'affichent pour tout le monde et posent elles-memes un `DetailPrive`
 * autour de ce qu'elles reservent — le niveau ne se lit donc pas entierement
 * ici, et c'est voulu : seule la page sait ou passe la frontiere entre son
 * apercu et son detail.
 * ========================================================================= */

function Router() {
  return (
    <AppLayout>
      <Suspense fallback={<PageLoader />}>
        <Switch>
          {/* ----------------------------------------- niveau A, public */}
          <Route path="/" component={GlobalOverview} />
          <Route path="/indicators">
            <IndicatorsPage />
          </Route>
          <Route path="/markets">
            <MarketsPage />
          </Route>
          <Route path="/calendar">
            <CalendarPage />
          </Route>
          <Route path="/login">
            <LoginPage />
          </Route>

          {/* --------------------------- niveau B, public + detail prive */}
          <Route path="/regions">
            <RegionsPage />
          </Route>
          {/* Fiche pays : le pays et l'onglet vivent dans l'URL. Les trois
              formes convergent vers /countries/:code/:tab dans le composant. */}
          <Route path="/countries">
            <CountriesPage />
          </Route>
          <Route path="/countries/:code">
            <CountriesPage />
          </Route>
          <Route path="/countries/:code/:tab">
            <CountriesPage />
          </Route>
          {/* Themes Explorer (module 11). Le theme ouvert vit dans `?code=`,
              donc le drill-down est partageable. */}
          <Route path="/themes">
            <ThemesPage />
          </Route>
          <Route path="/policy">
            <PolicyTrackerPage />
          </Route>

          {/* Anciennes pages autonomes, remplacees par les onglets de la
              fiche pays. Elles restent adressables et redirigent vers
              l'onglet reel, dont elles heritent le niveau d'acces. */}
          <Route path="/quantitative">
            <Redirect to={`/countries/${LEGACY_COUNTRY}/quantitative`} replace />
          </Route>
          <Route path="/qualitative">
            <Redirect to={`/countries/${LEGACY_COUNTRY}/qualitative`} replace />
          </Route>
          <Route path="/rating">
            <Redirect to={`/countries/${LEGACY_COUNTRY}/notation`} replace />
          </Route>
          <Route path="/trends">
            <Redirect to={`/countries/${LEGACY_COUNTRY}/trends`} replace />
          </Route>

          {/* ------------------------------------------ niveau C, prive */}
          <Route path="/regimes">
            <PagePrivee>
              <RegimesPage />
            </PagePrivee>
          </Route>
          <Route path="/alerts">
            <PagePrivee>
              <AlertsPage />
            </PagePrivee>
          </Route>
          <Route path="/watchlist">
            <PagePrivee>
              <WatchlistPage />
            </PagePrivee>
          </Route>
          <Route path="/reports">
            <PagePrivee>
              <ReportsPage />
            </PagePrivee>
          </Route>
          <Route path="/data">
            <PagePrivee>
              <DataExplorerPage />
            </PagePrivee>
          </Route>
          <Route path="/screener">
            <PagePrivee>
              <ScreenerPage />
            </PagePrivee>
          </Route>
          <Route path="/settings">
            <PagePrivee>
              <SettingsPage />
            </PagePrivee>
          </Route>
          {/* Comparaison multi-pays : la selection vit dans `?codes=`.
              Aucune entree de sidebar — la nav du Menu Bar PDF fait foi ; la
              page s'atteint depuis la fiche pays et le screener. Absente du
              document d'acces, classee C par analogie avec le screener. */}
          <Route path="/compare">
            <PagePrivee>
              <ComparePage />
            </PagePrivee>
          </Route>

          <Route component={NotFound} />
        </Switch>
      </Suspense>
    </AppLayout>
  );
}

/**
 * Prefixe d'URL du routeur.
 *
 * `import.meta.env.BASE_URL` vaut le `base` de Vite. Sur GitHub Pages il vaut
 * `/sig_frontend/` : sans le passer a wouter, un clic sur « Pays » naviguerait
 * vers `/countries` et sortirait du site. La barre finale est retiree, wouter
 * attendant un prefixe sans elle.
 */
const ROUTER_BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <I18nProvider>
          <TooltipProvider>
            <Toaster />
            <WouterRouter base={ROUTER_BASE}>
              {/* A l'interieur du routeur : la fenetre de connexion lit la
                  localisation pour se fermer a la navigation, et pour
                  savoir quelle page elle couvre. */}
              <ModalAuthProvider>
                <Router />
              </ModalAuthProvider>
            </WouterRouter>
          </TooltipProvider>
        </I18nProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
