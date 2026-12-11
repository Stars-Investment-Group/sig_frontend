import { useId, type HTMLAttributes, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { ChevronDown, ChevronRight, Download, LogOut, Monitor, Moon, Sun } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Flag } from "@/components/Flag";
import { useTheme, type PreferenceTheme } from "@/hooks/useTheme";
import { useI18n, LANGUAGES, type Language } from "@/lib/i18n";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/auth/AuthContext";
import { WATCHED_COUNTRIES } from "@/data/watchlist";
import { getCountryProfile } from "@/data/countryProfile";
import { useUniverseSources } from "@/api/universeSources";
import { sourceAttr } from "@/api/useApiData";
import { exportCsv } from "@/utils/exportCsv";
import { libelleRegime, nomPays, nomRegion } from "@/lib/libelles";
import { cn } from "@/lib/utils";

/* =========================================================================
 * Paramètres — le compte, l'affichage et l'origine des données.
 *
 * Refonte du 2026-12-11 : une seule colonne de sections au lieu de quatre
 * onglets. Il reste trop peu de réglages pour justifier un menu, et la barre
 * d'onglets défilait de côté sur téléphone. Chaque section est une carte,
 * chaque réglage une ligne : le libellé et une phrase d'explication à gauche,
 * la valeur ou la commande à droite (en dessous sur téléphone).
 *
 * Règle tenue : chaque commande agit vraiment. Thème et langue passent par
 * `useTheme` et `useI18n`, qui les enregistrent dans le navigateur ; l'export
 * télécharge un fichier ; la déconnexion ferme la session. Ont été retirés,
 * parce qu'ils ne faisaient rien :
 *
 *   - les « Préférences de travail » (pays par défaut, page d'ouverture,
 *     fuseau, format de date, devise) : rien ne les lisait, et « Enregistrer »
 *     annonçait une application « à la prochaine session » qui n'arrivait pas ;
 *   - les sept interrupteurs de notifications : un état local jamais
 *     enregistré ni lu. La page dit à la place où se lisent les alertes, et
 *     que l'envoi par email n'est pas encore réglable ;
 *   - « Actualiser le cache » et « Clés API », qui n'ouvraient qu'un message.
 *
 * Les sources de données disaient FRED, Eurostat, FMI et Banque mondiale
 * « actifs » et la BCEAO « planifiée » : c'est l'inverse. Les seules données
 * mesurées du produit viennent de la BCEAO (EDEN) et d'UMOA-Titres ; le
 * reste est illustratif (voir `BandeauMaquette`). La liste le dit tel quel.
 * ========================================================================= */

export function SettingsPage() {
  const { t } = useI18n();

  return (
    <div className="max-w-3xl space-y-5">
      {/* ===== En-tête ===== */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t("page.settings.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Votre compte, l&apos;affichage, les notifications et l&apos;origine des données.
        </p>
      </div>

      <SectionCompte />
      <SectionSession />
      <SectionAffichage />
      <SectionNotifications />
      <SectionDonnees />
      <SectionSources />

      <p className="px-1 text-xs text-muted-foreground">
        Version de la plateforme : SIG Global Macro Tracker · frontend v1.0 · phase maquette
      </p>
    </div>
  );
}

/* =========================================================================
 * Briques de mise en page
 * ========================================================================= */

/** Une section : en-tête titré, puis des lignes séparées d'un trait fin. */
function Section({
  titre,
  sousTitre,
  children,
  ...rest
}: {
  titre: string;
  sousTitre?: ReactNode;
  children: ReactNode;
} & Omit<HTMLAttributes<HTMLElement>, "title">) {
  // `rest` est transmis à la balise : c'est par là que passe `data-source`.
  // Un conteneur qui l'avalerait rendrait l'API et le repli indiscernables.
  const id = useId();
  return (
    <section aria-labelledby={id} className="card-surface overflow-hidden" {...rest}>
      <div className="px-4 py-3">
        <h2 id={id} className="text-base font-semibold text-foreground">
          {titre}
        </h2>
        {sousTitre && <p className="mt-0.5 text-xs text-muted-foreground">{sousTitre}</p>}
      </div>
      <div className="divide-y divide-border border-t border-border">{children}</div>
    </section>
  );
}

/**
 * Une ligne de réglage : libellé et explication à gauche, valeur ou commande
 * à droite. Sur téléphone, la commande passe sous le libellé.
 *
 * `pour` relie le libellé à un champ (`<label htmlFor>`) ; `idLibelle` le
 * rend désignable par un groupe (`aria-labelledby`).
 */
function Ligne({
  libelle,
  explication,
  pour,
  idLibelle,
  children,
}: {
  libelle: string;
  explication?: ReactNode;
  pour?: string;
  idLibelle?: string;
  children?: ReactNode;
}) {
  const classeLibelle = "block text-sm font-medium text-foreground";
  return (
    <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0 sm:flex-1">
        {pour ? (
          <label htmlFor={pour} id={idLibelle} className={classeLibelle}>
            {libelle}
          </label>
        ) : (
          <p id={idLibelle} className={classeLibelle}>
            {libelle}
          </p>
        )}
        {explication && (
          <div className="mt-0.5 break-words text-xs text-muted-foreground">{explication}</div>
        )}
      </div>
      {children !== undefined && (
        <div className="min-w-0 break-words text-sm text-foreground sm:max-w-[60%] sm:text-end">
          {children}
        </div>
      )}
    </div>
  );
}

/** Une valeur absente ou une fonction qui n'existe pas encore, dite telle quelle. */
function Muet({ children }: { children: ReactNode }) {
  return <span className="text-muted-foreground">{children}</span>;
}

/** Une date ISO lisible, ou `null` si le serveur n'en a pas donné de valide. */
function dateValide(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/* =========================================================================
 * Compte
 * ========================================================================= */

const ROLE_LABEL: Record<string, string> = {
  ADMIN: "Administrateur",
  ANALYSTE: "Analyste",
  USER: "Utilisateur",
};

/** Le compte connecté, tel que le serveur le renvoie. */
function SectionCompte() {
  const { status, user } = useAuth();

  if (status === "offline") {
    return (
      <Section titre="Compte">
        <p className="px-4 py-3 text-sm text-muted-foreground">
          Mode démonstration : aucun serveur n&apos;est configuré, donc aucun compte n&apos;est
          connecté. Le profil s&apos;affichera ici une fois connecté.
        </p>
      </Section>
    );
  }

  // Pas d'animation de chargement : la session est déjà ouverte quand la page
  // s'affiche, le profil arrive dans l'instant.
  if (!user) {
    return (
      <Section titre="Compte">
        <p className="px-4 py-3 text-sm text-muted-foreground" aria-busy="true">
          Chargement du compte…
        </p>
      </Section>
    );
  }

  const nom = [user.firstName, user.lastName].filter(Boolean).join(" ");
  const creation = dateValide(user.createdAt);

  return (
    <Section
      titre="Compte"
      sousTitre="Les informations enregistrées pour votre compte. Leur modification arrivera avec une prochaine mise à jour du serveur."
    >
      <Ligne libelle="Nom">{nom || <Muet>Non renseigné</Muet>}</Ligne>
      <Ligne libelle="Adresse email">{user.email}</Ligne>
      <Ligne libelle="Organisation">{user.company || <Muet>Non renseignée</Muet>}</Ligne>
      <Ligne libelle="Rôle">{ROLE_LABEL[user.role] ?? user.role}</Ligne>
      {creation && (
        <Ligne libelle="Compte créé le">
          <span className="tabular-nums">
            {creation.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
          </span>
        </Ligne>
      )}
    </Section>
  );
}

/* =========================================================================
 * Sécurité et session
 * ========================================================================= */

function SectionSession() {
  const { status, user, plan, planConnu, logout } = useAuth();
  const [, navigate] = useLocation();
  if (status === "offline") return null;

  const derniere = dateValide(user?.lastLogin);

  return (
    <Section
      titre="Sécurité et session"
      sousTitre="Votre accès à la plateforme et les protections du compte."
    >
      <Ligne libelle="Dernière connexion">
        {derniere ? (
          <span className="tabular-nums">
            {derniere.toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })}
          </span>
        ) : (
          <Muet>Non communiquée</Muet>
        )}
      </Ligne>
      {/* L'offre arrive par une seconde requête : tant qu'elle n'est pas
          établie, « Gratuite » serait une supposition, pas une réponse. */}
      <Ligne
        libelle="Offre"
        explication="L'offre Pro ouvre Régimes, Rapports, l'Explorateur de données, le Screener et toutes les alertes."
      >
        {!planConnu ? <Muet>Vérification…</Muet> : plan === "pro" ? "Pro" : "Gratuite"}
      </Ligne>
      {/* Une protection absente n'est pas affichée comme active : annoncer
          une sécurité qui n'existe pas en donne une fausse impression. */}
      <Ligne libelle="Authentification à deux facteurs" explication="Un code demandé en plus du mot de passe.">
        <Muet>Pas encore disponible</Muet>
      </Ligne>
      <Ligne libelle="Clé API personnelle" explication="Pour lire les données depuis vos propres outils.">
        <Muet>Pas encore disponible</Muet>
      </Ligne>
      <Ligne libelle="Session" explication="Ferme votre session dans ce navigateur.">
        {/* On quitte d'abord la page : rester sur une page réservée après la
            déconnexion renverrait aussitôt vers l'écran de connexion. */}
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            navigate("/");
            void logout();
          }}
        >
          <LogOut aria-hidden="true" /> Se déconnecter
        </Button>
      </Ligne>
    </Section>
  );
}

/* =========================================================================
 * Affichage
 * ========================================================================= */

const THEME_OPTIONS: { id: PreferenceTheme; label: string; icon: typeof Sun }[] = [
  { id: "light", label: "Clair", icon: Sun },
  { id: "dark", label: "Sombre", icon: Moon },
  { id: "system", label: "Système", icon: Monitor },
];

/** Les langues nommées en français, à l'affichage ; le code reste celui d'i18n. */
const NOM_LANGUE: Record<string, string> = {
  FR: "Français",
  EN: "Anglais",
  ES: "Espagnol",
  PT: "Portugais",
  AR: "Arabe",
};

function SectionAffichage() {
  const { preference, setPreference } = useTheme();
  const { language, setLanguage } = useI18n();
  const idTheme = useId();
  const groupeTheme = useId();
  const idLangue = useId();

  return (
    <Section titre="Affichage" sousTitre="Enregistré dans ce navigateur et appliqué tout de suite.">
      <Ligne
        libelle="Thème"
        idLibelle={idTheme}
        explication="« Système » suit le réglage clair ou sombre de votre ordinateur."
      >
        {/* De vrais boutons radio, masqués : les flèches du clavier passent
            d'une option à l'autre sans code supplémentaire. */}
        <div role="radiogroup" aria-labelledby={idTheme} className="inline-flex rounded-md bg-muted p-0.5">
          {THEME_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const actif = preference === opt.id;
            return (
              <label
                key={opt.id}
                className={cn(
                  "relative flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-sm px-2.5 py-1.5 text-xs font-medium transition-colors",
                  "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                  actif ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <input
                  type="radio"
                  name={groupeTheme}
                  value={opt.id}
                  checked={actif}
                  onChange={(e) => {
                    // Le cercle de bascule part de l'option choisie.
                    const r = (e.currentTarget.closest("label") ?? e.currentTarget).getBoundingClientRect();
                    setPreference(opt.id, { x: r.left + r.width / 2, y: r.top + r.height / 2 });
                  }}
                  className="sr-only"
                />
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {opt.label}
              </label>
            );
          })}
        </div>
      </Ligne>

      <Ligne
        libelle="Langue de l'interface"
        pour={idLangue}
        explication="La traduction couvre le menu et les titres ; la plupart des contenus restent en français."
      >
        <div className="relative w-full sm:w-44">
          <select
            id={idLangue}
            value={language}
            onChange={(e) => setLanguage(e.target.value as Language)}
            className="h-9 w-full appearance-none rounded-md border border-border bg-background pe-8 ps-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code.toLowerCase()}>
                {NOM_LANGUE[l.code] ?? l.label}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute end-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
        </div>
      </Ligne>
    </Section>
  );
}

/* =========================================================================
 * Notifications
 * ========================================================================= */

function SectionNotifications() {
  const { user } = useAuth();

  return (
    <Section titre="Notifications" sousTitre="Ce qui vous est signalé, et par quel canal.">
      <Ligne
        libelle="Alertes économiques"
        explication="Changements de régime, notations, marchés, politique monétaire et publications de données."
      >
        <Link href="/alerts" className={buttonVariants({ variant: "outline", size: "sm" })}>
          Voir les alertes <ChevronRight className="rtl:rotate-180" aria-hidden="true" />
        </Link>
      </Ligne>
      <Ligne
        libelle="Envoi par email ou sur mobile"
        explication={
          user
            ? `Recevoir ces alertes à ${user.email} ou sur votre téléphone.`
            : "Recevoir ces alertes par email ou sur votre téléphone."
        }
      >
        <Muet>Pas encore disponible</Muet>
      </Ligne>
    </Section>
  );
}

/* =========================================================================
 * Vos données — l'export de la liste de suivi
 * ========================================================================= */

function SectionDonnees() {
  const { toast } = useToast();
  const profil = useUniverseSources();

  /** L'export s'exécute vraiment : la liste de suivi est locale. */
  const exporter = () => {
    const rows = WATCHED_COUNTRIES.map(({ code, pinned }) => {
      const profile = getCountryProfile(code, profil.data);
      // Traduits à la sortie seulement : le profil garde ses valeurs d'origine.
      return {
        code,
        pays: nomPays(code, profile.country.name),
        region: nomRegion(profile.country.region),
        regime: libelleRegime(profile.regime.regime),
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

  return (
    <Section
      titre="Vos données"
      sousTitre="Ce que vous pouvez télécharger."
      {...sourceAttr(profil.fromApi)}
    >
      <Ligne
        libelle="Liste de suivi"
        explication={
          <>
            <p>
              Fichier CSV : pays, région, régime et notation SIG des{" "}
              {WATCHED_COUNTRIES.length} pays suivis.
            </p>
            <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1" aria-label="Pays suivis">
              {WATCHED_COUNTRIES.map(({ code }) => (
                <li key={code} className="flex items-center gap-1.5 text-foreground">
                  <Flag code={code} size={14} />
                  {nomPays(code)}
                </li>
              ))}
            </ul>
          </>
        }
      >
        <Button variant="outline" size="sm" onClick={exporter}>
          <Download aria-hidden="true" /> Exporter en CSV
        </Button>
      </Ligne>
    </Section>
  );
}

/* =========================================================================
 * Sources des données
 * ========================================================================= */

const SOURCES: { nom: string; desc: string; reelle: boolean }[] = [
  { nom: "BCEAO", desc: "Banque Centrale des États de l'Afrique de l'Ouest · base EDEN", reelle: true },
  { nom: "UMOA-Titres", desc: "Courbe des taux et bulletins trimestriels des États de l'UEMOA", reelle: true },
  { nom: "FRED", desc: "Federal Reserve Economic Data", reelle: false },
  { nom: "Eurostat", desc: "Statistiques officielles de l'Union européenne", reelle: false },
  { nom: "FMI", desc: "Fonds monétaire international", reelle: false },
  { nom: "Banque mondiale", desc: "Bases de données ouvertes", reelle: false },
];

function SectionSources() {
  return (
    <Section titre="Sources des données" sousTitre="D'où viennent les chiffres affichés.">
      {SOURCES.map((s) => (
        <Ligne key={s.nom} libelle={s.nom} explication={s.desc}>
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span
              className={cn("h-2 w-2 shrink-0 rounded-full", s.reelle ? "bg-green-500" : "bg-muted-foreground/50")}
              aria-hidden="true"
            />
            {s.reelle ? "Données réelles" : <Muet>Pas encore connectée</Muet>}
          </span>
        </Ligne>
      ))}
      <p className="px-4 py-3 text-xs text-muted-foreground">
        Les blocs issus d&apos;une source réelle portent la mention « Données réelles » ; les
        autres chiffres sont illustratifs, en attente du pipeline de données.
      </p>
    </Section>
  );
}
