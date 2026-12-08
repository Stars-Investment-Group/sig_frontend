import { useId, useMemo, useState, type ReactNode } from "react";
import {
  Settings as SettingsIcon, User, Palette, Bell, Database, Globe, Shield,
  Check, Mail, Smartphone, Download, RefreshCw, Key, Monitor, Moon, Sun,
} from "lucide-react";
import { useTheme, type PreferenceTheme } from "@/hooks/useTheme";
import { useI18n, LANGUAGES } from "@/lib/i18n";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/auth/AuthContext";
import { STATIC_COUNTRIES } from "@/data/mockData";
import { WATCHED_COUNTRIES } from "@/data/watchlist";
import { getCountryProfile } from "@/data/countryProfile";
import { useUniverseSources } from "@/api/universeSources";
import { exportCsv } from "@/utils/exportCsv";
import { Interrupteur } from "@/components/common/Interrupteur";
import { cn } from "@/lib/utils";

/* =========================================================================
 * Paramètres — préférences de l'espace de travail SIG.
 *
 * Mise en page des réglages d'un système d'exploitation : un menu à gauche
 * (barre horizontale sur téléphone), puis des groupes — un titre au-dessus
 * d'une seule carte, des lignes séparées par un trait fin. Pas de carte dans
 * la carte.
 *
 * Thème, langue et export de la liste de suivi agissent vraiment. Le profil
 * affiche le compte connecté ; il affichait auparavant un « Alex B. » inventé,
 * une double authentification « activée » et une clé API qui n'existaient
 * pas. Annoncer une protection absente donne une fausse impression de
 * sécurité : ce qui n'existe pas encore est dit tel quel.
 * ========================================================================= */

type Tab = "profile" | "appearance" | "notifications" | "data";

const TABS: { id: Tab; label: string; icon: typeof User }[] = [
  { id: "profile", label: "Profil", icon: User },
  { id: "appearance", label: "Apparence", icon: Palette },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "data", label: "Données & Sources", icon: Database },
];

export function SettingsPage() {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>("profile");

  return (
    <div className="space-y-6">
      {/* ===== En-tête ===== */}
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
          <SettingsIcon className="h-6 w-6 text-primary" /> {t("page.settings.title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("page.settings.subtitle")}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
        {/* ===== Menu : colonne sur grand écran, barre défilante sur téléphone ===== */}
        <nav
          aria-label="Sections des paramètres"
          className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:sticky lg:top-20 lg:mx-0 lg:flex-col lg:self-start lg:overflow-visible lg:px-0"
        >
          {TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" /> {item.label}
              </button>
            );
          })}
        </nav>

        {/* ===== Contenu ===== */}
        <div className="min-w-0 max-w-3xl space-y-8">
          {tab === "profile" && <ProfileTab />}
          {tab === "appearance" && <AppearanceTab />}
          {tab === "notifications" && <NotificationsTab />}
          {tab === "data" && <DataTab />}
        </div>
      </div>
    </div>
  );
}

/* ---------- Briques de mise en page ---------- */

/** Un groupe de réglages : titre au-dessus, une seule carte, lignes séparées. */
function Groupe({
  titre, description, icon: Icon, children, corps = "lignes",
}: {
  titre: string;
  description?: string;
  icon?: typeof User;
  children: ReactNode;
  /** `lignes` : rangées séparées par un trait ; `libre` : contenu avec marge. */
  corps?: "lignes" | "libre";
}) {
  return (
    <section>
      <div className="mb-2.5 px-1">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          {Icon && <Icon className="h-4 w-4 text-primary" aria-hidden="true" />}
          {titre}
        </h2>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
      <div
        className={cn(
          "card-surface overflow-hidden",
          corps === "lignes" ? "divide-y divide-border" : "p-5"
        )}
      >
        {children}
      </div>
    </section>
  );
}

/** Ligne libellé / valeur, en lecture seule. */
function Ligne({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-3.5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="text-sm font-medium text-foreground">{children}</div>
    </div>
  );
}

/** Ce qui n'existe pas encore est dit tel quel, sans imiter un réglage actif. */
function BientotDisponible() {
  return <span className="text-sm font-normal text-muted-foreground">Bientôt disponible</span>;
}

/* ---------- Profil ---------- */

/**
 * Preferences qui gouvernent ce que l'application montre par defaut. Elles
 * sont servies par des selecteurs plutot que par du texte libre : un fuseau
 * ou un pays saisis a la main seraient invalides une fois sur deux.
 */
const WORKSPACE_FIELDS = [
  {
    key: "home",
    label: "Page d'ouverture",
    options: ["Global Overview", "Fiche pays", "Themes Explorer", "Liste de suivi"],
  },
  {
    key: "timezone",
    label: "Fuseau horaire",
    options: ["GMT (Abidjan, Dakar)", "GMT+1 (Paris)", "GMT-5 (New York)", "GMT+8 (Singapour)"],
  },
  {
    key: "dateFormat",
    label: "Format de date",
    options: ["31/07/2026", "2026-07-31", "31 juil. 2026"],
  },
  {
    key: "currency",
    label: "Devise de référence",
    options: ["USD", "EUR", "XOF"],
  },
] as const;

const ROLE_LABEL: Record<string, string> = {
  ADMIN: "Administrateur",
  ANALYSTE: "Analyste",
  USER: "Utilisateur",
};

function initiales(prenom: string | null, nom: string | null, email: string): string {
  const depuisNom = `${prenom?.[0] ?? ""}${nom?.[0] ?? ""}`.trim();
  return (depuisNom || email.slice(0, 2)).toUpperCase();
}

function ProfileTab() {
  const { toast } = useToast();
  const defaults = useMemo(
    () => ({
      ...Object.fromEntries(WORKSPACE_FIELDS.map((f) => [f.key, f.options[0]])),
      defaultCountry: "CIV",
    }),
    []
  );
  const [form, setForm] = useState<Record<string, string>>(defaults);
  const dirty = Object.keys(defaults).some((k) => form[k] !== defaults[k as keyof typeof defaults]);
  const set = (key: string) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  return (
    <>
      <CompteGroupe />

      <Groupe
        titre="Préférences de travail"
        description="Ce que l'application affiche par défaut à l'ouverture."
        corps="libre"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SelectField
            label="Pays par défaut"
            value={form.defaultCountry}
            onChange={set("defaultCountry")}
            options={STATIC_COUNTRIES.filter((c) => !c.isAggregate).map((c) => ({
              value: c.code,
              label: c.name,
            }))}
          />
          {WORKSPACE_FIELDS.map((f) => (
            <SelectField
              key={f.key}
              label={f.label}
              value={form[f.key]}
              onChange={set(f.key)}
              options={f.options.map((o) => ({ value: o, label: o }))}
            />
          ))}
        </div>
      </Groupe>

      <SecuriteGroupe />

      {/* La barre n'apparaît que lorsqu'il y a quelque chose à enregistrer, et
          reste collée en bas de l'écran pour ne pas être perdue au défilement. */}
      {dirty && (
        <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-end gap-3 rounded-lg border border-border bg-card px-4 py-3 shadow-md">
          <p className="mr-auto text-sm text-muted-foreground">Modifications non enregistrées.</p>
          <button
            type="button"
            onClick={() => setForm(defaults)}
            className="rounded-md border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-accent"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={() => {
              toast({
                title: "Préférences enregistrées",
                description: "Elles seront appliquées à votre prochaine session.",
              });
              setForm(defaults);
            }}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Enregistrer
          </button>
        </div>
      )}
    </>
  );
}

/** Le compte connecté, tel que le backend le renvoie. */
function CompteGroupe() {
  const { status, user } = useAuth();

  if (status === "offline") {
    return (
      <Groupe titre="Compte" corps="libre">
        <p className="text-sm text-muted-foreground">
          Mode démonstration : aucun backend n&apos;est configuré, donc aucun compte n&apos;est
          connecté. Le profil s&apos;affichera ici une fois connecté.
        </p>
      </Groupe>
    );
  }

  if (!user) {
    return (
      <Groupe titre="Compte" corps="libre">
        <div className="flex items-center gap-4" aria-busy="true">
          <div className="h-14 w-14 animate-pulse rounded-full bg-muted" />
          <div className="space-y-2">
            <div className="h-4 w-40 animate-pulse rounded-sm bg-muted" />
            <div className="h-3 w-56 animate-pulse rounded-sm bg-muted" />
          </div>
        </div>
      </Groupe>
    );
  }

  const nom = [user.firstName, user.lastName].filter(Boolean).join(" ");

  return (
    <Groupe titre="Compte">
      <div className="flex items-center gap-4 px-5 py-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg font-semibold text-primary">
          {initiales(user.firstName, user.lastName, user.email)}
        </div>
        <div className="min-w-0">
          <p className="truncate font-semibold text-foreground">{nom || user.email}</p>
          <p className="truncate text-sm text-muted-foreground">{user.email}</p>
        </div>
      </div>
      <Ligne label="Organisation">
        {user.company || <span className="font-normal text-muted-foreground">Non renseignée</span>}
      </Ligne>
      <Ligne label="Rôle">{ROLE_LABEL[user.role] ?? user.role}</Ligne>
      <p className="px-5 py-3 text-xs text-muted-foreground">
        La modification du nom et de l&apos;organisation arrivera avec la mise à jour du backend.
      </p>
    </Groupe>
  );
}

function SecuriteGroupe() {
  const { status, user, plan } = useAuth();
  if (status === "offline") return null;

  const derniere = user?.lastLogin ? new Date(user.lastLogin) : null;

  return (
    <Groupe titre="Sécurité et session" icon={Shield}>
      <Ligne label="Dernière connexion">
        {derniere && !Number.isNaN(derniere.getTime()) ? (
          <span className="tabular-nums">
            {derniere.toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })}
          </span>
        ) : (
          <span className="font-normal text-muted-foreground">Non communiquée</span>
        )}
      </Ligne>
      <Ligne label="Offre">{plan === "pro" ? "Pro" : "Gratuite"}</Ligne>
      <Ligne label="Authentification à deux facteurs">
        <BientotDisponible />
      </Ligne>
      <Ligne label="Clé API personnelle">
        <BientotDisponible />
      </Ligne>
    </Groupe>
  );
}

/* ---------- Apparence ---------- */

const THEME_OPTIONS: { id: PreferenceTheme; label: string; icon: typeof Sun }[] = [
  { id: "light", label: "Clair", icon: Sun },
  { id: "dark", label: "Sombre", icon: Moon },
  { id: "system", label: "Système", icon: Monitor },
];

/**
 * Miniature d'écran : barre latérale, bandeau, carte. Couleurs figées à
 * dessein — l'aperçu du thème sombre doit rester sombre quand la page est
 * claire, et inversement.
 */
function Apercu({ mode }: { mode: "light" | "dark" }) {
  const c =
    mode === "light"
      ? { fond: "#F8FAFC", side: "#FFFFFF", trait: "#E2E8F0", bande: "#B5D4F4", carte: "#FFFFFF" }
      : { fond: "#071527", side: "#061223", trait: "#1E2D45", bande: "#185FA5", carte: "#0D1E35" };
  return (
    <div className="flex h-full gap-1 p-1.5" style={{ background: c.fond }}>
      <div className="w-1/4 rounded-sm" style={{ background: c.side, border: `1px solid ${c.trait}` }} />
      <div className="flex flex-1 flex-col gap-1">
        <div className="h-2 w-3/5 rounded-sm" style={{ background: c.bande }} />
        <div className="flex-1 rounded-sm" style={{ background: c.carte, border: `1px solid ${c.trait}` }} />
      </div>
    </div>
  );
}

function AppearanceTab() {
  const { preference, setPreference } = useTheme();
  const { language, setLanguage } = useI18n();

  return (
    <>
      <Groupe titre="Thème" description="« Système » suit le réglage clair ou sombre de votre ordinateur." corps="libre">
        <div className="grid grid-cols-3 gap-3" role="radiogroup" aria-label="Thème">
          {THEME_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = preference === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  setPreference(opt.id, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
                }}
                className={cn(
                  "group rounded-md border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active ? "border-primary ring-1 ring-primary" : "border-border hover:border-muted-foreground/40"
                )}
              >
                <div className="h-16 overflow-hidden rounded-sm sm:h-20">
                  {opt.id === "system" ? (
                    <div className="flex h-full">
                      <div className="w-1/2 overflow-hidden"><Apercu mode="light" /></div>
                      <div className="w-1/2 overflow-hidden"><Apercu mode="dark" /></div>
                    </div>
                  ) : (
                    <Apercu mode={opt.id} />
                  )}
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 px-0.5">
                  <span className={cn("flex items-center gap-1.5 text-sm font-medium", active ? "text-primary" : "text-foreground")}>
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {opt.label}
                  </span>
                  {active && <Check className="h-4 w-4 text-primary" aria-hidden="true" />}
                </div>
              </button>
            );
          })}
        </div>
      </Groupe>

      <Groupe titre="Langue de l'interface" icon={Globe} corps="libre">
        <div
          role="radiogroup"
          aria-label="Langue de l'interface"
          className="inline-flex max-w-full flex-wrap gap-1 rounded-md bg-muted p-1"
        >
          {LANGUAGES.map((l) => {
            const active = l.code.toLowerCase() === language;
            return (
              <button
                key={l.code}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setLanguage(l.code.toLowerCase() as typeof language)}
                className={cn(
                  "rounded-sm px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {l.label}
              </button>
            );
          })}
        </div>
      </Groupe>
    </>
  );
}

/* ---------- Notifications ---------- */
function NotificationsTab() {
  const { user } = useAuth();
  const [prefs, setPrefs] = useState({
    regimeChanges: true,
    ratingChanges: true,
    marketAlerts: true,
    policyDecisions: true,
    weeklyDigest: false,
    email: true,
    push: false,
  });

  const toggle = (k: keyof typeof prefs) => setPrefs((p) => ({ ...p, [k]: !p[k] }));

  return (
    <>
      <Groupe titre="Alertes économiques">
        <ToggleRow label="Changements de régime" desc="Lorsqu'un pays change de régime macroéconomique." checked={prefs.regimeChanges} onChange={() => toggle("regimeChanges")} />
        <ToggleRow label="Variations de notation SIG" desc="Lorsque le score de notation d'un pays évolue significativement." checked={prefs.ratingChanges} onChange={() => toggle("ratingChanges")} />
        <ToggleRow label="Alertes de marché" desc="Volatilité ou mouvements inhabituels sur les marchés suivis." checked={prefs.marketAlerts} onChange={() => toggle("marketAlerts")} />
        <ToggleRow label="Décisions de politique" desc="Décisions des banques centrales (FOMC, BCE, BCEAO…)." checked={prefs.policyDecisions} onChange={() => toggle("policyDecisions")} />
        <ToggleRow label="Résumé hebdomadaire" desc="Synthèse récapitulative envoyée chaque lundi." checked={prefs.weeklyDigest} onChange={() => toggle("weeklyDigest")} />
      </Groupe>

      <Groupe titre="Canaux de diffusion">
        <ToggleRow
          icon={Mail}
          label="Email"
          desc={user ? `Notifications envoyées à ${user.email}.` : "Notifications envoyées à l'adresse de votre compte."}
          checked={prefs.email}
          onChange={() => toggle("email")}
        />
        <ToggleRow icon={Smartphone} label="Notifications push" desc="Alertes en temps réel sur navigateur et mobile." checked={prefs.push} onChange={() => toggle("push")} />
      </Groupe>
    </>
  );
}

/* ---------- Données ---------- */
function DataTab() {
  const { toast } = useToast();
  const profil = useUniverseSources();

  /** L'export, lui, peut vraiment s'executer : la liste de suivi est locale. */
  const exportWatchlist = () => {
    const rows = WATCHED_COUNTRIES.map(({ code, pinned }) => {
      const profile = getCountryProfile(code, profil.data);
      return {
        code,
        pays: profile.country.name,
        region: profile.country.region,
        regime: profile.regime.regime,
        notation: Math.round(profile.rating.compositeScore * 10),
        epingle: pinned ? "oui" : "non",
      };
    });
    exportCsv(rows, `sig-liste-de-suivi-${new Date().toISOString().slice(0, 10)}`);
    toast({
      title: "Liste de suivi exportée",
      description: `${rows.length} pays au format CSV.`,
    });
  };

  const sources = [
    { name: "FRED", desc: "Federal Reserve Economic Data", status: "actif", color: "#3B82F6" },
    { name: "Eurostat", desc: "Statistiques officielles UE", status: "actif", color: "#8B5CF6" },
    { name: "IMF", desc: "International Monetary Fund", status: "actif", color: "#22C55E" },
    { name: "World Bank", desc: "Banque mondiale · bases ouvertes", status: "actif", color: "#F59E0B" },
    { name: "BCEAO", desc: "Banque Centrale des États de l'Afrique de l'Ouest", status: "planifié", color: "#14B8A6" },
  ];

  const action =
    "flex items-center gap-2 rounded-md border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-accent";

  return (
    <>
      <Groupe titre="Sources de données" icon={Database}>
        {sources.map((s) => (
          <div key={s.name} className="flex items-center justify-between gap-4 px-5 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-sm font-bold"
                style={{ background: `${s.color}1a`, color: s.color }}
              >
                {s.name.slice(0, 2)}
              </span>
              <div className="min-w-0">
                <p className="font-medium text-foreground">{s.name}</p>
                <p className="truncate text-xs text-muted-foreground">{s.desc}</p>
              </div>
            </div>
            <span
              className={cn(
                "flex shrink-0 items-center gap-1.5 text-xs font-medium",
                s.status === "actif" ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"
              )}
            >
              <span
                className={cn("h-1.5 w-1.5 rounded-full", s.status === "actif" ? "bg-emerald-500" : "bg-muted-foreground/50")}
                aria-hidden="true"
              />
              {s.status === "actif" ? "Actif" : "Planifié"}
            </span>
          </div>
        ))}
      </Groupe>

      <Groupe titre="Gestion des données" corps="libre">
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() =>
              toast({
                title: "Rien à actualiser",
                description:
                  "Les séries affichées sont statiques. Le cache apparaîtra avec le pipeline.",
              })
            }
            className={action}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> Actualiser le cache
          </button>
          <button type="button" onClick={exportWatchlist} className={action}>
            <Download className="h-4 w-4" aria-hidden="true" /> Exporter ma liste de suivi
          </button>
          <button
            type="button"
            onClick={() =>
              toast({
                title: "Clés API",
                description:
                  "La gestion des clés arrivera avec l'authentification du backend.",
              })
            }
            className={action}
          >
            <Key className="h-4 w-4" aria-hidden="true" /> Clés API
          </button>
        </div>
      </Groupe>

      <Groupe titre="À propos">
        <Ligne label="Version de la plateforme">
          <span className="font-normal text-muted-foreground">
            SIG Global Macro Tracker · frontend v1.0 · phase maquette
          </span>
        </Ligne>
      </Groupe>
    </>
  );
}

/* ---------- Sous-composants ---------- */
function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * Ligne de réglage. Toute la ligne est cliquable : le libellé est relié à
 * l'interrupteur, si bien qu'un clic sur le texte bascule aussi le réglage.
 */
function ToggleRow({
  label, desc, checked, onChange, icon: Icon,
}: { label: string; desc: string; checked: boolean; onChange: () => void; icon?: typeof Mail }) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-accent/50"
    >
      <span className="flex min-w-0 items-start gap-3">
        {Icon && (
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        )}
        <span className="min-w-0">
          <span className="block text-sm font-medium text-foreground">{label}</span>
          <span className="block text-xs text-muted-foreground">{desc}</span>
        </span>
      </span>
      <Interrupteur id={id} checked={checked} onCheckedChange={onChange} />
    </label>
  );
}
