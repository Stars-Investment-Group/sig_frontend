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

/** Mémorise le choix replié / déplié d'une visite à l'autre. */
const CLE_REPLIEE = "sig-sidebar-repliee";

interface LienNav {
  name: string;
  href: string;
  icon: typeof Home;
}

/**
 * Les liens qui suivent le groupe « Vue d'ensemble », dans l'ordre exact de
 * `SIG Tracker Menu Bar.pdf` (items 2 à 11 ; Thèmes, module 11, se place
 * entre Marchés et Tracker de politique depuis 2026-10-01).
 *
 * Refonte du 2026-12-12 : onze liens à la suite obligeaient à tout lire pour
 * en trouver un. Ils sont rangés en trois sections titrées ; l'ordre ne bouge
 * pas, seules des étiquettes s'intercalent. Paramètres, dernier du document,
 * passe au pied de la barre juste avant « Replier » : il reste le dernier.
 * Les titres sont des clés de NAV_I18N, en anglais comme les noms.
 */
const SECTIONS: { titre: string; liens: LienNav[] }[] = [
  {
    titre: "Analysis",
    liens: [
      { name: "Indicators", href: "/indicators", icon: Activity },
      { name: "Markets", href: "/markets", icon: LineChart },
      { name: "Themes", href: "/themes", icon: Layers },
      { name: "Policy Tracker", href: "/policy", icon: Landmark },
      { name: "Calendar", href: "/calendar", icon: Calendar },
    ],
  },
  {
    titre: "My tracking",
    liens: [
      { name: "Alerts", href: "/alerts", icon: Bell },
      { name: "Watchlist", href: "/watchlist", icon: Star },
      { name: "Reports", href: "/reports", icon: FileText },
    ],
  },
  {
    titre: "Tools",
    liens: [
      { name: "Data Explorer", href: "/data", icon: Database },
      { name: "Screener", href: "/screener", icon: SlidersHorizontal },
    ],
  },
];

const LIEN_PARAMETRES: LienNav = { name: "Settings", href: "/settings", icon: Settings };

/** Groupe parent Overview (2e niveau imbriqué) */
const overviewParent: { name: string; href: string; icon: typeof Home; children: LienNav[] } = {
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
    "Policy Tracker": "Tracker de politique",
    Calendar: "Calendrier",
    Alerts: "Alertes",
    Watchlist: "Liste de suivi",
    Reports: "Rapports",
    "Data Explorer": "Explorateur de données",
    Screener: "Screener",
    Settings: "Paramètres",
    Help: "Aide",
    Feedback: "Commentaires",
    Collapse: "Replier",
    Expand: "Déplier",
    Analysis: "Analyses",
    "My tracking": "Mon suivi",
    Tools: "Outils",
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
    Expand: "Desplegar",
    Analysis: "Análisis",
    "My tracking": "Mi seguimiento",
    Tools: "Herramientas",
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
    Expand: "Expandir",
    Analysis: "Análises",
    "My tracking": "O meu acompanhamento",
    Tools: "Ferramentas",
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
    Expand: "توسيع",
    Analysis: "التحليلات",
    "My tracking": "متابعتي",
    Tools: "الأدوات",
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

/**
 * Vrai sous 1024 px, là où la barre devient un tiroir (`lg:translate-x-0`).
 *
 * L'ancien test reprenait `useIsMobile`, dont le seuil est 768 px : entre 768
 * et 1023 px la barre était cachée, mais le bouton du menu la « repliait »
 * au lieu d'ouvrir le tiroir — sur tablette, le menu était inaccessible.
 */
function useModeTiroir() {
  const requete = "(max-width: 1023px)";
  const [tiroir, setTiroir] = useState(
    () => typeof window !== "undefined" && window.matchMedia(requete).matches
  );
  useEffect(() => {
    const mql = window.matchMedia(requete);
    const maj = () => setTiroir(mql.matches);
    maj();
    mql.addEventListener("change", maj);
    return () => mql.removeEventListener("change", maj);
  }, []);
  return tiroir;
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
  const modeTiroir = useModeTiroir();
  // Desktop : 240 px ↔ 64 px, retenu d'une visite à l'autre.
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(CLE_REPLIEE) === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(CLE_REPLIEE, collapsed ? "1" : "0");
    } catch {
      // stockage refusé (navigation privée) : le choix vaut pour la visite
    }
  }, [collapsed]);
  // Le tiroir est toujours déplié : un choix « replié » fait sur grand écran
  // ne doit pas donner un tiroir de 64 px quand la fenêtre rétrécit.
  const replie = collapsed && !modeTiroir;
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
    if (modeTiroir) {
      setMobileOpen((o) => !o);
    } else {
      setCollapsed((c) => !c);
    }
  };

  /**
   * Un lien de la barre. Replié, il ne garde que l'icône, avec son nom en
   * bulle et pour les lecteurs d'écran — en français : la bulle affichait
   * le nom anglais (« Policy Tracker »).
   */
  const lienNav = (item: LienNav, sousNiveau = false) => {
    const active = isActive(item.href);
    const Icon = item.icon;
    return (
      <Link key={item.href} href={item.href} onClick={interception(item.href)}>
        <span
          className={cn(
            "nav-link",
            active && "active",
            replie ? "justify-center px-0" : sousNiveau ? "justify-start px-2" : "justify-start px-3"
          )}
          title={replie ? trNav(item.name) : undefined}
          aria-current={active ? "page" : undefined}
        >
          <Icon className="h-4 w-4 flex-shrink-0" />
          <span className={replie ? "sr-only" : "flex-1"}>{trNav(item.name)}</span>
          {!replie && <Marque quoi={marqueur(item.href)} />}
        </span>
      </Link>
    );
  };
  const enfantActif = overviewParent.children.some((c) => isActive(c.href));

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* ===== Sidebar persistante =====
           Desktop   : toujours affichée (largeur collapsed ↔ expanded)
           Mobile    : hors-écran par défaut, glisse via translate-x */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border transition-[width,transform] duration-300 print:hidden",
          replie ? SIDEBAR_COLLAPSED : SIDEBAR_EXPANDED,
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        {/* LOGO SIG */}
        <div className="flex h-16 shrink-0 items-center border-b border-sidebar-border bg-sidebar">
          <div
            className={cn(
              "flex min-h-16 flex-1 items-center gap-2.5 px-5",
              replie && "justify-center px-0"
            )}
          >
            <Globe className="h-6 w-6 shrink-0 text-sidebar-primary" />
            <span className={cn("flex items-baseline gap-1.5", replie && "hidden")}>
              <span className="font-serif text-2xl font-bold leading-none text-sidebar-foreground">
                SIG
              </span>
              <span className="whitespace-nowrap text-[10px] font-semibold uppercase leading-[1.15] tracking-wide text-sidebar-muted">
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
        <nav className="flex-1 overflow-y-auto px-3 py-3">
          {/* ===== Groupe parent OVERVIEW (accordéon / nested menu) ===== */}
          {!replie ? (
            <div>
              {/* Le parent n'est pas une page : il ne se surligne pas, sauf
                  replié sur une de ses pages — sinon plus rien ne dirait où
                  l'on est. Surligner parent et enfant à la fois mettait deux
                  lignes en avant sur l'accueil. */}
              <button
                onClick={() => setOverviewOpen((o) => !o)}
                className={cn(
                  "nav-link w-full justify-start px-3",
                  !overviewOpen && enfantActif && "active"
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
                  {overviewParent.children.map((child) => lienNav(child, true))}
                </div>
              )}
            </div>
          ) : (
            /* Repliée : les quatre pages du groupe restent, en icônes. Avant,
               seule la maison restait, et Régions, Pays, Régimes devenaient
               introuvables. */
            <div className="space-y-1">{overviewParent.children.map((child) => lienNav(child))}</div>
          )}

          {/* ===== Sections titrées, dans l'ordre du document de menu ===== */}
          {SECTIONS.map((section) => (
            <div
              key={section.titre}
              className={replie ? "mt-2 border-t border-sidebar-border pt-2" : "mt-3"}
            >
              {!replie && (
                <p className="px-3 pb-1 text-xs font-medium text-sidebar-muted/70">
                  {trNav(section.titre)}
                </p>
              )}
              <div className="space-y-1">{section.liens.map((item) => lienNav(item))}</div>
            </div>
          ))}
        </nav>

        {/* ===== Pied de sidebar ===== */}
        <div className="border-t border-sidebar-border p-3">
          <div className="space-y-1">
            {lienNav(LIEN_PARAMETRES)}
            {/* Collapse — replie la sidebar (grand écran seulement) */}
            {!modeTiroir && (
              <button
                onClick={() => setCollapsed((c) => !c)}
                className={cn(
                  "nav-link w-full",
                  replie ? "justify-center px-0" : "justify-start px-3"
                )}
                title={replie ? trNav("Expand") : undefined}
                aria-label={replie ? trNav("Expand") : undefined}
              >
                <ChevronsLeft
                  className={cn(
                    "h-4 w-4 flex-shrink-0 transition-transform",
                    replie && "rotate-180"
                  )}
                />
                <span className={replie ? "hidden" : ""}>{trNav("Collapse")}</span>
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
          replie ? "lg:pl-[64px] pl-0" : "lg:pl-[240px] pl-0",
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
              aria-label={
                modeTiroir
                  ? "Ouvrir le menu"
                  : replie
                    ? "Déplier la navigation"
                    : "Réduire la navigation"
              }
              aria-expanded={modeTiroir ? mobileOpen : !replie}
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
                {trNav("Watchlist")}
                {aUnCompte ? ` (${WATCHED_COUNTRIES.length})` : ""}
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
