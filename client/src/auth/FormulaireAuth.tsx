import { useMemo, useState } from "react";
import { AlertCircle, Loader2, LogIn } from "lucide-react";
import { ApiError, USE_API } from "@/api/client";
import { useAuth } from "@/auth/AuthContext";
import { pageOf } from "@/auth/access";
import { cn } from "@/lib/utils";

/* =========================================================================
 * Le formulaire de connexion et d'inscription, sans son enveloppe.
 *
 * Extrait de `LoginPage` le 2026-11-29 pour servir les deux presentations
 * sans se dupliquer : la page `/login`, ou l'on arrive apres une
 * redirection, et la fenetre modale, qui s'ouvre **par-dessus** la page
 * courante sans la quitter.
 *
 * La difference n'est pas qu'esthetique, et c'est elle qui justifie le
 * decoupage. Sur une page de niveau B, cliquer un detail reserve
 * renvoyait vers `/login`, puis revenait : deux navigations, la page
 * rechargee, et la perte de l'endroit exact ou l'on regardait. En modale,
 * la page reste montee derriere ; a la fermeture, le detail est simplement
 * la. `onReussite` existe pour ca — la page `/login` navigue, la modale se
 * contente de se fermer.
 *
 * Deux comportements sont conserves tels quels, parce qu'ils repondent a
 * des questions que l'utilisateur se pose vraiment :
 *
 *   - **pourquoi suis-je ici ?** `next` nomme la page attendue, pas
 *     seulement l'adresse de retour. Une porte qui ne dit pas ce qu'elle
 *     ferme n'est qu'un mur.
 *   - **est-ce que ca peut marcher ?** Sans `VITE_USE_API`, il n'y a pas
 *     de backend, donc aucun compte possible. Le formulaire le dit au lieu
 *     d'echouer sur un appel vers `localhost`.
 * ========================================================================= */

/** La regle du backend, `RegisterDto.@Matches`, verifiee avant l'envoi. */
const FORT = /((?=.*\d)|(?=.*\W+))(?![.\n])(?=.*[A-Z])(?=.*[a-z]).*$/;

function motDePasseInvalide(mdp: string): string | null {
  if (mdp.length < 8) return "Au moins 8 caractères.";
  if (!FORT.test(mdp)) {
    return "Une majuscule, une minuscule et un chiffre ou un symbole.";
  }
  return null;
}

/** Traduit l'echec en une phrase lisible plutot qu'en code HTTP. */
function messageDErreur(e: unknown, inscription: boolean): string {
  if (e instanceof ApiError) {
    if (e.status === 401) return "Email ou mot de passe incorrect.";
    if (e.status === 409) return "Un compte existe déjà avec cette adresse.";
    if (e.status === 429) {
      return "Trop de tentatives. Patientez une minute avant de réessayer.";
    }
    // Le cas le plus frequent en developpement, et le plus mal dit
    // jusqu'ici : aucun backend n'ecoute. L'ancien message generique
    // (« La connexion a echoue ») etait indiscernable d'un mauvais mot de
    // passe, et on cherchait son erreur du mauvais cote pendant que le
    // serveur, lui, n'etait simplement pas lance.
    if (e.status === 0) {
      return "Le serveur d’authentification n’est pas joignable. Vérifiez qu’il est démarré — ce n’est pas votre mot de passe.";
    }
    if (e.status >= 500) {
      return "Le serveur a rencontré une erreur. Réessayez dans un instant.";
    }
    const brut = Array.isArray(e.body?.message)
      ? e.body?.message.join(" · ")
      : e.body?.message;
    if (brut) return brut;
  }
  if (e instanceof Error && e.name === "AbortError") {
    return "Le serveur n'a pas répondu dans le délai imparti.";
  }
  return inscription
    ? "La création du compte a échoué."
    : "La connexion a échoué.";
}

export interface FormulaireAuthProps {
  /** Page attendue apres connexion — sert a la nommer autant qu'a y aller. */
  next: string;
  /** Ouvrir d'emblee sur l'inscription plutot que sur la connexion. */
  inscriptionParDefaut?: boolean;
  /** Appele apres un succes. La page navigue, la modale se ferme. */
  onReussite: () => void;
  /** Donne le focus au premier champ — vrai en modale, faux sur la page. */
  focusAuto?: boolean;
  /** Change la phrase d'explication : en modale, on ne « revient » nulle part. */
  enModale?: boolean;
}

/**
 * Pourquoi l'utilisateur voit ce formulaire, dit juste.
 *
 * Le niveau de la page change le sens de la phrase, et se tromper la-dessus
 * induit en erreur : sur `/regions`, qui est de niveau B, la **page** est
 * publique et seul son detail est reserve. Annoncer « Regions est reserve
 * aux titulaires d'un compte » ferait croire a une page fermee alors qu'elle
 * s'affiche derriere la fenetre.
 */
function phraseDAcces(
  label: string,
  niveau: "A" | "B" | "C" | "D",
  enModale: boolean
): React.ReactNode {
  const retour = enModale
    ? "Le contenu s’affichera ici même."
    : "Vous y serez ramené aussitôt connecté.";

  if (niveau === "B") {
    return (
      <>
        Le détail de <span className="font-medium text-foreground">{label}</span>{" "}
        demande un compte. {retour}
      </>
    );
  }
  if (niveau === "D") {
    return (
      <>
        <span className="font-medium text-foreground">{label}</span> fait partie
        de l’offre Pro. Connectez-vous d’abord ; l’abonnement se demande ensuite.
      </>
    );
  }
  return (
    <>
      <span className="font-medium text-foreground">{label}</span> est réservé
      aux titulaires d’un compte. {retour}
    </>
  );
}

export function FormulaireAuth({
  next,
  inscriptionParDefaut = false,
  onReussite,
  focusAuto = false,
  enModale = false,
}: FormulaireAuthProps) {
  const { login, register } = useAuth();

  const [inscription, setInscription] = useState(inscriptionParDefaut);
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [prenom, setPrenom] = useState("");
  const [nom, setNom] = useState("");
  const [societe, setSociete] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const cible = useMemo(() => pageOf(next), [next]);
  const faible = inscription ? motDePasseInvalide(motDePasse) : null;
  const pretAEnvoyer =
    email.trim().length > 3 && motDePasse.length > 0 && !faible && !envoi;

  async function soumettre(e: React.FormEvent) {
    e.preventDefault();
    if (!pretAEnvoyer) return;
    setErreur(null);
    setEnvoi(true);
    try {
      if (inscription) {
        await register({
          email: email.trim(),
          password: motDePasse,
          firstName: prenom.trim() || undefined,
          lastName: nom.trim() || undefined,
          company: societe.trim() || undefined,
        });
      } else {
        await login(email.trim(), motDePasse);
      }
      onReussite();
    } catch (e) {
      setErreur(messageDErreur(e, inscription));
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <>
      {/* Pourquoi l'utilisateur est ici, quand il vient d'une page fermee. */}
      {cible && next !== "/" && (
        <p className="mt-5 border-l-2 border-primary/40 pl-3 text-[0.8125rem] leading-relaxed text-muted-foreground">
          {phraseDAcces(cible.label, cible.level, enModale)}
        </p>
      )}

      {/* Le cas ou le formulaire ne peut pas aboutir : on le dit. */}
      {!USE_API && (
        <div className="mt-4 flex gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Cette démonstration tourne <strong>sans backend</strong> : aucun
            compte ne peut y être créé ni vérifié. Toutes les pages y sont donc
            ouvertes, et les chiffres affichés sont illustratifs.
          </span>
        </div>
      )}

      <form onSubmit={soumettre} className="mt-6 space-y-4">
        <Champ
          id="email"
          label="Adresse email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={setEmail}
          required
          focusAuto={focusAuto}
        />

        {inscription && (
          <div className="grid grid-cols-2 gap-3">
            <Champ
              id="prenom"
              label="Prénom"
              value={prenom}
              onChange={setPrenom}
              autoComplete="given-name"
              optionnel
            />
            <Champ
              id="nom"
              label="Nom"
              value={nom}
              onChange={setNom}
              autoComplete="family-name"
              optionnel
            />
          </div>
        )}

        {inscription && (
          <Champ
            id="societe"
            label="Société"
            value={societe}
            onChange={setSociete}
            autoComplete="organization"
            optionnel
          />
        )}

        <div>
          <Champ
            id="mdp"
            label="Mot de passe"
            type="password"
            autoComplete={inscription ? "new-password" : "current-password"}
            value={motDePasse}
            onChange={setMotDePasse}
            required
          />
          {inscription && (
            <p
              className={cn(
                "mt-1.5 text-xs",
                motDePasse.length === 0
                  ? "text-muted-foreground"
                  : faible
                    ? "text-red-600 dark:text-red-400"
                    : "text-emerald-600 dark:text-emerald-400"
              )}
            >
              {faible ??
                (motDePasse.length === 0
                  ? "8 caractères minimum, une majuscule, une minuscule et un chiffre ou un symbole."
                  : "Mot de passe conforme.")}
            </p>
          )}
        </div>

        {erreur && (
          <div
            role="alert"
            className="flex gap-2.5 rounded-lg border border-red-300 bg-red-50 px-3 py-2.5 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{erreur}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={!pretAEnvoyer}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {envoi ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <LogIn className="h-4 w-4" />
          )}
          {inscription ? "Créer le compte" : "Se connecter"}
        </button>
      </form>

      <p className="mt-6 text-center text-[0.8125rem] text-muted-foreground">
        {inscription ? "Vous avez déjà un compte ?" : "Pas encore de compte ?"}{" "}
        <button
          type="button"
          onClick={() => {
            setInscription((v) => !v);
            setErreur(null);
          }}
          className="font-semibold text-primary hover:underline"
        >
          {inscription ? "Se connecter" : "Créer un compte"}
        </button>
      </p>
    </>
  );
}

/* ------------------------------------------------------------- un champ */

function Champ({
  id,
  label,
  value,
  onChange,
  type = "text",
  autoComplete,
  required,
  optionnel,
  focusAuto,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  autoComplete?: string;
  required?: boolean;
  optionnel?: boolean;
  focusAuto?: boolean;
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-[0.8125rem] font-medium text-foreground/80"
      >
        {label}
        {optionnel && (
          <span className="ml-1 font-normal text-muted-foreground">(facultatif)</span>
        )}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        required={required}
        autoComplete={autoComplete}
        // eslint-disable-next-line jsx-a11y/no-autofocus -- cible d'une modale
        autoFocus={focusAuto}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/60 focus:border-primary focus:ring-2 focus:ring-primary/25"
      />
    </div>
  );
}
