import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Home,
  Map,
  Flag,
  Radar,
  Activity,
  Landmark,
  Calendar,
  Bell,
  Star,
  FileText,
  Database,
  SlidersHorizontal,
  Settings,
  Layers,
  LineChart,
  Globe,
  Menu,
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  Lock,
  X,
} from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { GlobalSearch } from "@/components/layout/GlobalSearch";
import { useI18n } from "@/lib/i18n";
import { WATCHED_COUNTRIES } from "@/data/watchlist";
import { useAlerts } from "@/data/alerts";
import { cn } from "@/lib/utils";
import { useAccessState, useHasAccount, useIsPro } from "@/auth/AuthContext";
import { useModalAuth } from "@/auth/ModalAuth";
import { UserMenu } from "@/auth/UserMenu";
import { accessOf } from "@/auth/access";
import { usePageAccessAttr } from "@/auth/Gate";

/** Largeurs de la sidebar (étendue / réduite) sur desktop */
const SIDEBAR_EXPANDED = "w-[240px]";
const SIDEBAR_COLLAPSED = "w-[64px]";

/** Liens directs de premier niveau (hors groupe Overview en accordéon) */
const topLevelLinks = [
  { name: "Indicators", href: "/indicators", icon: Activity },
  { name: "Markets", href: "/markets", icon: LineChart },
  { name: "Themes", href: "/themes", icon: Layers },
  { name: "Policy Tracker", href: "/policy", icon: Landmark },
  { name: "Calendar", href: "/calendar", icon: Calendar },
  { name: "Alerts", href: "/alerts", icon: Bell },
  { name: "Watchlist", href: "/watchlist", icon: Star },
  { name: "Reports", href: "/reports", icon: FileText },
  { name: "Data Explorer", href: "/data", icon: Database },
  { name: "Screener", href: "/screener", icon: SlidersHorizontal },
  { name: "Settings", href: "/settings", icon: Settings },
];

/** Groupe parent Overview (2e niveau imbriqué) */
const overviewParent = {
  name: "Overview",
  href: "/",
  icon: Home,
  children: [
    { name: "Global Overview", href: "/", icon: Home },
    { name: "Regions", href: "/regions", icon: Map },
    { name: "Countries", href: "/countries", icon: Flag },
    { name: "Regimes", href: "/regimes", icon: Radar },
  ],
};

/** Traductions locales des libellés de navigation (indépendantes de GlobalOverview) */
const NAV_I18N: Record<string, Record<string, string>> = {
  fr: {
    Overview: "Vue d’ensemble",
    "Global Overview": "Vue globale",
    Regions: "Régions",
    Countries: "Pays",
    Regimes: "Régimes",
    Indicators: "Indicateurs",
    Markets: "Marchés",
    Themes: "Thèmes",
    "Policy Tracker": "Tracker de Politique",
    Calendar: "Calendrier",
    Alerts: "Alertes",
    Watchlist: "Liste de suivi",
    Reports: "Rapports",
    "Data Explorer": "Explorateur de Données",
    Screener: "Screener",
    Settings: "Paramètres",
    Help: "Aide",
    Feedback: "Commentaires",
    Collapse: "Replier",
  },
  en: {},
  es: {
    Overview: "Resumen",
    Regions: "Regiones",
    Countries: "Países",
    Regimes: "Regímenes",
    Indicators: "Indicadores",
    Markets: "Mercados",
    "Policy Tracker": "Tracker de Política",
    Calendar: "Calendario",
    Alerts: "Alertas",
    Watchlist: "Seguimiento",
    Reports: "Informes",
    "Data Explorer": "Explorador de Datos",
    Screener: "Filtro",
    Settings: "Ajustes",
    Help: "Ayuda",
    Feedback: "Comentarios",
    Collapse: "Plegar",
  },
  pt: {
    Overview: "Resumo",
    Regions: "Regiões",
    Countries: "Países",
    Regimes: "Regimes",
    Indicators: "Indicadores",
    Markets: "Mercados",
    "Policy Tracker": "Tracker de Política",
    Calendar: "Calendário",
    Alerts: "Alertas",
    Watchlist: "Seguimento",
    Reports: "Relatórios",
    "Data Explorer": "Explorador de Dados",
    Screener: "Filtro",
    Settings: "Definições",
    Help: "Ajuda",
    Feedback: "Comentários",
    Collapse: "Recolher",
  },
  ar: {
    Overview: "نظرة عامة",
    Regions: "المناطق",
    Countries: "الدول",
    Regimes: "الأنظمة",
    Indicators: "المؤشرات",
    Markets: "الأسواق",
    "Policy Tracker": "متابعة السياسات",
    Calendar: "التقويم",
    Alerts: "التنبيهات",
    Watchlist: "قائمة المتابعة",
    Reports: "التقارير",
    "Data Explorer": "مستكشف البيانات",
    Screener: "المصفاة",
    Settings: "الإعدادات",
    Help: "مساعدة",
    Feedback: "ملاحظات",
    Collapse: "طيّ",
  },
};

/**
 * Le marqueur d'une entree reservee, dans la sidebar.
 *
 * Deux marques distinctes pour deux manques distincts : le cadenas dit qu'il
 * faut un compte, la pastille « Pro » qu'il faut l'abonnement. Les confondre
 * enverrait un abonne potentiel vers un formulaire d'inscription qu'il a deja
 * rempli.
 */
function Marque({ quoi }: { quoi: "compte" | "pro" | null }) {
  if (quoi === null) return null;

  if (quoi === "pro") {
    return (
      <span
        className="shrink-0 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary"
        aria-label="Réservé à l'offre Pro"
      >
        Pro
      </span>
    );
  }

  return (
    <Lock
      className="h-3 w-3 shrink-0 opacity-60"
      aria-label="Réservé aux titulaires d'un compte"
    />
  );
}

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { language } = useI18n();
  const [location] = useLocation();

  const trNav = (label: string) => NAV_I18N[language]?.[label] ?? label;
  // Le document d'acces du 2026-11-21, etendu a l'abonnement le 2026-11-23 :
  // les entrees reservees portent un marqueur. Le lien reste cliquable — il
  // mene a la connexion ou a l'offre, c'est le comportement demande — mais la
  // page ne se decouvre plus au clic.
  const acces = useAccessState();
  const estPro = useIsPro();
  const { ouvrir: ouvrirConnexion } = useModalAuth();
  const aUnCompte = acces === "granted";

  /**
   * Ce qu'une entree doit afficher : un cadenas s'il manque le **compte**,
   * une pastille « Pro » s'il ne manque que l'**abonnement**, rien si la page
   * s'ouvre. Pendant que la session se rouvre (`pending`), rien non plus —
   * marquer a cet instant ferait clignoter un cadenas sur les ecrans de
   * quelqu'un qui y a droit, a chaque chargement.
   */
  const marqueur = (href: string): "compte" | "pro" | null => {
    const niveau = accessOf(href);
    if (niveau !== "C" && niveau !== "D") return null;
    if (acces === "locked") return "compte";
    if (acces === "granted" && niveau === "D" && !estPro) return "pro";
    return null;
  };

  /**
   * Ce qui se passe au clic sur une entree reservee.
   *
   * Tant qu'il manque un **compte**, on n'emmene nulle part : la fenetre
   * de connexion s'ouvre sur la page courante, et la navigation n'a lieu
   * qu'apres, vers l'entree demandee. Partir d'abord vers `/login` pour
   * revenir ensuite, c'etait deux rechargements et la perte de l'ecran
   * qu'on regardait — et c'est exactement ce que faisait la barre
   * laterale jusqu'au 2026-11-29.
   *
   * Quand il ne manque que l'**abonnement**, on navigue normalement : la
   * page porte l'offre, et ouvrir un formulaire de connexion a quelqu'un
   * de deja connecte serait le message le plus desorientant possible.
   *
   * `preventDefault` suffit a retenir wouter, qui le teste avant de
   * naviguer. Il ne voit meme pas passer Ctrl+clic ni le clic du milieu,
   * qu'il ecarte en amont : ces deux-la ouvrent donc `/login` dans un
   * onglet neuf, ou la page garde tout son sens puisqu'il n'y a rien
   * derriere a flouter.
   */
  const interception =
    (href: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
      if (marqueur(href) !== "compte") return;
      e.preventDefault();
      ouvrirConnexion({ next: href, naviguerApres: true });
    };
  // Pose `data-page-access` et `data-session` sur le conteneur principal :
  // le tableau du document se verifie alors d'un balayage des seize routes,
  // sans deduire le niveau de ce qui s'affiche.
  const accesAttr = usePageAccessAttr();
  // La cloche compte les non-lues du centre d'alertes, pas un nombre fixe.
  const unreadAlerts = useAlerts().filter((a) => !a.read).length;
  const isMobile = useIsMobile();
  const [collapsed, setCollapsed] = useState(false); // desktop : 240px ↔ 64px
  const [mobileOpen, setMobileOpen] = useState(false); // mobile : drawer

  // Le tiroir se referme dès qu'on change de page : il restait ouvert par-dessus
  // la page choisie, qu'il fallait fermer à la main. Échap le ferme aussi.
  useEffect(() => {
    setMobileOpen(false);
  }, [location]);
  useEffect(() => {
    if (!mobileOpen) return;
    const fermer = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", fermer);
    return () => window.removeEventListener("keydown", fermer);
  }, [mobileOpen]);
  const [overviewOpen, setOverviewOpen] = useState(true); // accordéon Overview ouvert par défaut

  const isActive = (href: string) =>
    href === "/" ? location === "/" : location.startsWith(href);

  /** Bascule la sidebar selon le contexte (desktop = réduire, mobile = drawer) */
  const toggleSidebar = () => {
    if (isMobile) {
      setMobileOpen((o) => !o);
    } else {
      setCollapsed((c) => !c);
    }
  };

  const sidebarWidth = collapsed ? SIDEBAR_COLLAPSED : SIDEBAR_EXPANDED;

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* ===== Sidebar persistante =====
           Desktop   : toujours affichée (largeur collapsed ↔ expanded)
           Mobile    : hors-écran par défaut, glisse via translate-x */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border transition-[width,transform] duration-300 print:hidden",
          collapsed ? SIDEBAR_COLLAPSED : SIDEBAR_EXPANDED,
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        {/* LOGO SIG */}
        <div className="flex h-16 shrink-0 items-center border-b border-sidebar-border bg-sidebar">
          <div
            className={cn(
              "flex min-h-16 flex-1 items-center gap-2.5 px-5",
              collapsed && "justify-center px-0"
            )}
          >
            <Globe className="h-6 w-6 shrink-0 text-sidebar-primary" />
            <span className={cn("flex items-baseline gap-1.5", collapsed && "hidden")}>
              <span className="font-serif text-2xl font-bold leading-none text-sidebar-foreground">
                SIG
              </span>
              <span className="text-[9px] font-semibold uppercase leading-[1.15] tracking-wide text-sidebar-muted">
                Global
                <br />
                Macro Tracker
              </span>
            </span>
          </div>
          {/* Bouton fermer (mobile uniquement) */}
          <button
            onClick={() => setMobileOpen(false)}
            className="mr-3 rounded-md p-1 text-sidebar-muted hover:text-sidebar-foreground lg:hidden"
            aria-label="Fermer le menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
          {/* ===== Groupe parent OVERVIEW (accordéon / nested menu) ===== */}
          {!collapsed ? (
            <div className="mb-3">
              <button
                onClick={() => setOverviewOpen((o) => !o)}
                className={cn(
                  "nav-link w-full justify-start px-3",
                  isActive("/") && "active"
                )}
                aria-expanded={overviewOpen}
              >
                <Home className="h-4 w-4 flex-shrink-0" />
                <span className="flex-1 text-left">{trNav(overviewParent.name)}</span>
                {overviewOpen ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
              </button>

              {/* Sous-items imbriqués */}
              {overviewOpen && (
                <div className="mt-1 space-y-1 border-l border-sidebar-border pl-3">
                  {overviewParent.children.map((child) => {
                    const active = isActive(child.href);
                    return (
                      <Link key={child.name} href={child.href} onClick={interception(child.href)}>
                        <span
                          className={cn("nav-link justify-start px-2", active && "active")}
                          aria-current={active ? "page" : undefined}
                        >
                          <child.icon className="h-4 w-4 flex-shrink-0" />
                          <span className="flex-1">{trNav(child.name)}</span>
                          <Marque quoi={marqueur(child.href)} />
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* Version repliée : le groupe Overview montre juste son icône Home */
            <Link href="/">
              <span
                className={cn(
                  "nav-link justify-center px-0",
                  isActive("/") && "active"
                )}
                title="Overview"
              >
                <Home className="h-4 w-4 flex-shrink-0" />
              </span>
            </Link>
          )}

          {/* ===== Liens directs de premier niveau ===== */}
          <div className="space-y-1">
            {topLevelLinks.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link key={item.name} href={item.href} onClick={interception(item.href)}>
                  <span
                    className={cn(
                      "nav-link",
                      active && "active",
                      collapsed ? "justify-center px-0" : "justify-start px-3"
                    )}
                    title={collapsed ? item.name : undefined}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon className="h-4 w-4 flex-shrink-0" />
                    <span className={collapsed ? "hidden" : "flex-1"}>
                      {trNav(item.name)}
                    </span>
                    {!collapsed && <Marque quoi={marqueur(item.href)} />}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>

        {/* ===== Pied de sidebar ===== */}
        <div className="border-t border-sidebar-border p-3">
          <div className="space-y-1">
            {/* Collapse — replie la sidebar (desktop) */}
            {!isMobile && (
              <button
                onClick={() => setCollapsed((c) => !c)}
                className={cn(
                  "nav-link w-full",
                  collapsed ? "justify-center px-0" : "justify-start px-3"
                )}
                title={collapsed ? trNav("Collapse") : undefined}
              >
                <ChevronsLeft
                  className={cn(
                    "h-4 w-4 flex-shrink-0 transition-transform",
                    collapsed && "rotate-180"
                  )}
                />
                <span className={collapsed ? "hidden" : ""}>{trNav("Collapse")}</span>
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* ===== Overlay mobile (clic extérieur pour fermer) — masqué sur desktop ===== */}
      <div
        className={cn(
          "fixed inset-0 z-40 bg-black/50 lg:hidden",
          mobileOpen ? "block" : "hidden"
        )}
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />

      {/* ===== Zone droite ===== */}
      <div
        className={cn(
          // Colonne de hauteur écran au minimum : sur une page courte, le
          // contenu prend la place libre et le pied de page reste en bas,
          // au lieu de remonter au milieu de l'écran. Sur une page longue,
          // rien ne change : il suit le contenu, sans rester collé à l'écran.
          "flex min-h-screen flex-col transition-[padding] duration-300",
          collapsed ? "lg:pl-[64px] pl-0" : "lg:pl-[240px] pl-0",
          // A l'impression (export PDF), le menu est masque : la place qu'on
          // lui reservait deviendrait une marge blanche.
          "print:pl-0"
        )}
      >
        {/* Top Header — menu + recherche centrée + actions */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-white px-4 md:px-6 dark:bg-card print:hidden">
          {/* Côté Gauche : Bouton Menu */}
          <div className="flex items-center shrink-0">
            <button
              onClick={toggleSidebar}
              className="rounded-md p-2 text-muted-foreground hover:bg-slate-100 hover:text-foreground dark:hover:bg-slate-800"
              aria-label={isMobile ? "Ouvrir le menu" : "Réduire la navigation"}
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>

          {/* Centre : Recherche globale (pays, indicateurs, pages) */}
          <GlobalSearch />

          {/* Côté Droit : Actions & Profil */}
          <div className="flex items-center gap-1 shrink-0 md:gap-3">
            {/* Sélecteur de langue */}
            <LanguageSwitcher />
            {/* Bascule thème clair / sombre */}
            <ThemeToggle />
            {/* Liste de suivi et alertes — toutes deux de niveau C.
                Les compteurs ne s'affichent que pour une session ouverte :
                sans compte ils viendraient du repli statique, et annoncer
                « 3 alertes non lues » a un visiteur qui n'a pas de compte
                est la meme faute que d'afficher un chiffre invente. Les
                liens, eux, restent — ils menent a la connexion. */}
            <Link
              href="/watchlist"
              onClick={interception("/watchlist")}
              className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground"
            >
              <Star className="h-5 w-5" />
              <span className="hidden text-xs font-medium md:inline">
                Watchlist{aUnCompte ? ` (${WATCHED_COUNTRIES.length})` : ""}
              </span>
            </Link>
            <Link
              href="/alerts"
              onClick={interception("/alerts")}
              aria-label={
                aUnCompte
                  ? `${unreadAlerts} alertes non lues`
                  : "Alertes · réservé aux titulaires d'un compte"
              }
              className="relative rounded-md p-1 text-muted-foreground hover:text-foreground"
            >
              <Bell className="h-5 w-5" />
              {aUnCompte && unreadAlerts > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                  {unreadAlerts}
                </span>
              )}
            </Link>

            {/* Session : initiales et deconnexion, ou invitation a se
                connecter. L'avatar « Alex B. » de la maquette etait ecrit en
                dur et affirmait une session inexistante. */}
            <UserMenu />
          </div>
        </header>

        {/* Contenu principal — grille 12 colonnes responsive, p-6 */}
        <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 md:p-6" {...accesAttr}>
          {children}
        </main>

        {/* Pied de page global — présent sur toutes les pages des maquettes */}
        <footer className="border-t border-border bg-card">
          <div className="mx-auto flex max-w-[1600px] flex-col gap-2 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between md:px-6">
            <span className="font-medium text-foreground">SIG Global Macro Tracker</span>
            <span>&copy; {new Date().getFullYear()} SIG Global. Tous droits réservés.</span>
            <nav className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <a href="#" className="hover:text-foreground">Conditions d&apos;utilisation</a>
              <a href="#" className="hover:text-foreground">Confidentialité</a>
              <a href="#" className="hover:text-foreground">Contact</a>
            </nav>
          </div>
        </footer>
      </div>
    </div>
  );
}
