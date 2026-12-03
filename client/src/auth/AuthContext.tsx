import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { queryClient } from "@/lib/queryClient";
import { ApiError, setAccessToken, setReauthorizer, USE_API } from "@/api/client";
import {
  loginRequest,
  logoutRequest,
  meRequest,
  refreshRequest,
  registerRequest,
  fetchAbonnement,
  planOf,
  type Abonnement,
  type AuthUser,
  type PlanCompte,
  type RegisterInput,
  type Tokens,
} from "@/api/auth";
import type { AccessLevel } from "@/auth/access";

/* =========================================================================
 * La session.
 *
 * Quatre etats, et le premier est le moins evident :
 *
 *   « offline »       — `VITE_USE_API` n'est pas a `true`. Il n'y a pas de
 *                       backend, donc **pas de comptes**, donc rien a
 *                       verifier. C'est le mode de la demonstration publiee
 *                       sur GitHub Pages. Les gardes laissent passer et la
 *                       page le dit : un ecran de connexion qui ne peut
 *                       aboutir serait pire qu'aucun.
 *   « loading »       — un jeton de rafraichissement est en magasin, on
 *                       tente de rouvrir la session avant de rendre la page.
 *   « anonymous »     — pas de session.
 *   « authenticated » — `user` est renseigne.
 *
 * Ou vit le jeton de rafraichissement
 * -----------------------------------
 * Dans `localStorage`, et ce n'est pas le meilleur endroit : une faille XSS
 * le lirait. Le bon emplacement est un cookie `httpOnly`, que ce backend ne
 * peut pas poser aujourd'hui — il repond `Access-Control-Allow-Origin: *`
 * avec `credentials: true`, combinaison que les navigateurs refusent, donc
 * aucune requete creditee ne passe. Le point est signale a l'equipe backend ;
 * en attendant, le jeton d'acces, lui, ne quitte jamais la memoire.
 *
 * Pourquoi un seul renouvellement a la fois
 * -----------------------------------------
 * Le backend **fait tourner** le jeton de rafraichissement et detecte sa
 * reutilisation (`SECURITY_TOKEN_REUSE_DETECTED`, puis 403 et session
 * fermee). Deux requetes qui expirent ensemble en lanceraient deux, et la
 * seconde ferait fermer la session de l'utilisateur. `renewal` garde donc
 * l'unique promesse en cours et tout le monde l'attend.
 * ========================================================================= */

export type AuthStatus = "offline" | "loading" | "anonymous" | "authenticated";

interface AuthValue {
  status: AuthStatus;
  user: AuthUser | null;
  /**
   * L'offre du compte courant.
   *
   * Hors ligne elle vaut `"pro"` : la demonstration publiee n'a pas de
   * backend, donc pas d'abonnement a vendre, et tout refuser n'y protegerait
   * aucune donnee reelle — c'est la meme logique que `gated`.
   */
  plan: PlanCompte;
  /**
   * `true` quand l'offre est **etablie**, pas supposee.
   *
   * L'abonnement arrive par une seconde requete, apres la session. Entre les
   * deux, `plan` vaut « gratuit » par defaut — et repondre cela a un abonne
   * lui afficherait l'offre payante une fraction de seconde sur une page
   * qu'il a payee. C'est le meme oubli que le troisieme etat de la session,
   * un cran plus bas : `useAccessFor` rend donc « pending » tant que ceci
   * est faux, et la grille affiche son squelette.
   */
  planConnu: boolean;
  /** `true` des que le cloisonnement doit etre applique (donc hors demo). */
  gated: boolean;
  login(email: string, password: string): Promise<void>;
  register(input: RegisterInput): Promise<void>;
  logout(): Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

/** Cle du jeton de rafraichissement. Le jeton d'acces reste en memoire. */
const STORAGE_KEY = "sig-refresh-token";

/** Marge avant expiration : on renouvelle deux minutes avant l'echeance. */
const RENEW_MARGIN_S = 120;

function readStored(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    // Navigation privee, stockage bloque : on repart simplement anonyme.
    return null;
  }
}

function writeStored(token: string | null): void {
  try {
    if (token === null) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, token);
  } catch {
    // Rien a faire : la session vivra le temps de l'onglet.
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  /**
   * L'abonnement du compte, lu par `GET /subscriptions/me`.
   *
   * Il vit ici et non dans React Query parce que le cloisonnement des pages
   * en depend : une requete qui se recharge en arriere-plan ferait clignoter
   * une page de niveau D entre « ouverte » et « payante ». Un etat, pose une
   * fois par session, ne clignote pas.
   */
  const [abonnement, setAbonnement] = useState<Abonnement | null>(null);
  const [planConnu, setPlanConnu] = useState(false);
  const [status, setStatus] = useState<AuthStatus>(() => {
    if (!USE_API) return "offline";
    return readStored() ? "loading" : "anonymous";
  });

  /** Le minuteur de renouvellement anticipe. */
  const timer = useRef<number | null>(null);
  /** L'unique renouvellement en cours, partage par tous les appelants. */
  const renewal = useRef<Promise<boolean> | null>(null);
  /** Attente avant la prochaine tentative, en secondes, apres un echec. */
  const backoff = useRef(0);

  const clearTimer = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const endSession = useCallback(() => {
    clearTimer();
    setAccessToken(null);
    writeStored(null);
    setUser(null);
    setAbonnement(null);
    setPlanConnu(false);
    setStatus("anonymous");
    // Sans cela, les reponses obtenues avec le jeton resteraient en cache et
    // la page suivante afficherait, sous un bandeau « non connecte », les
    // donnees de la session fermee.
    queryClient.clear();
  }, [clearTimer]);

  /**
   * Coupe la session **sans jeter** le jeton de rafraichissement.
   *
   * C'est le cas d'un echec passager : 429 du limiteur de debit, 502 d'un
   * proxy, reseau coupe. Le jeton est peut-etre encore parfaitement valide,
   * et le detruire deconnecterait l'utilisateur pour une raison qui n'a rien
   * a voir avec lui. Mesure du 2026-11-21 : dix-huit navigations d'affilee
   * suffisent a declencher le limiteur du backend, et la session tombait.
   */
  const suspendSession = useCallback(() => {
    clearTimer();
    setAccessToken(null);
    setUser(null);
    // L'offre est oubliee elle aussi : le jeton d'acces vient de partir, donc
    // l'abonnement d'un utilisateur dont la session reprendra n'est plus
    // verifiable. Le garder ouvrirait une page vendue sur une session coupee.
    setAbonnement(null);
    setPlanConnu(false);
    setStatus("anonymous");
  }, [clearTimer]);

  /** Pose la paire de jetons et arme le renouvellement anticipe. */
  const applyTokens = useCallback(
    (tokens: Tokens, onExpiry: () => Promise<boolean>) => {
      setAccessToken(tokens.accessToken);
      writeStored(tokens.refreshToken);
      clearTimer();
      const delay = Math.max(30, (tokens.expiresIn || 3600) - RENEW_MARGIN_S);
      timer.current = window.setTimeout(() => void onExpiry(), delay * 1000);
    },
    [clearTimer]
  );

  /**
   * Renouvelle la session. Rend `false` quand il n'y a plus rien a sauver —
   * l'appelant doit alors considerer l'utilisateur deconnecte.
   */
  const renew = useCallback((): Promise<boolean> => {
    if (renewal.current) return renewal.current;

    const stored = readStored();
    if (!stored) return Promise.resolve(false);

    const run = (async () => {
      try {
        const tokens = await refreshRequest(stored);
        backoff.current = 0;
        applyTokens(tokens, renew);
        return true;
      } catch (e) {
        // Seul un refus d'authentification condamne la session. Tout le
        // reste — 429, 5xx, reseau — est passager : on garde le jeton et on
        // reessaie, en espacant les tentatives.
        const refuse =
          e instanceof ApiError && (e.status === 401 || e.status === 403);
        if (refuse) {
          endSession();
        } else {
          suspendSession();
          backoff.current = Math.min(
            backoff.current ? backoff.current * 2 : 30,
            300
          );
          timer.current = window.setTimeout(
            () => void renew(),
            backoff.current * 1000
          );
        }
        return false;
      } finally {
        renewal.current = null;
      }
    })();

    renewal.current = run;
    return run;
  }, [applyTokens, endSession, suspendSession]);

  /* ----------------------------------------------- ouverture de session */

  useEffect(() => {
    if (!USE_API) return;

    // `apiFetch` s'en sert pour rattraper un 401 et rejouer la requete.
    setReauthorizer(renew);

    let annule = false;
    const stored = readStored();
    if (!stored) {
      setStatus("anonymous");
      return () => setReauthorizer(null);
    }

    void (async () => {
      const ok = await renew();
      if (annule) return;
      if (!ok) return; // `renew` a deja ferme la session.
      try {
        const profil = await meRequest();
        if (annule) return;
        setUser(profil);
        setStatus("authenticated");
      } catch {
        if (!annule) endSession();
      }
    })();

    return () => {
      annule = true;
      setReauthorizer(null);
    };
    // `renew` et `endSession` sont stables, la session ne se rouvre donc
    // qu'au montage.
  }, [renew, endSession]);

  /* ------------------------------------------------------- l'abonnement */

  /**
   * Lit l'offre du compte des que la session est ouverte.
   *
   * **Un seul endroit pour trois chemins.** La session s'ouvre par
   * `login`, par `register` ou par la reprise au chargement de la page ; cet
   * effet est declenche par le *resultat* — `status` passe a
   * « authenticated » — et non par chacune des trois causes. Poser la requete
   * dans les trois fonctions aurait laisse le quatrieme chemin, celui qu'on
   * ajoute six mois plus tard, sans abonnement et donc sans page D.
   *
   * **Un echec n'est pas une absence.** Si la route tombe, `planConnu` passe
   * quand meme a `true` avec un abonnement nul : le compte est traite comme
   * gratuit et voit l'offre. Rester « pending » serait pire — la page
   * afficherait son squelette indefiniment, sans rien dire. Et accorder le
   * benefice du doute ouvrirait du contenu vendu sur une simple panne
   * reseau. Un 401 est deja rattrape par `apiFetch`, qui renouvelle le jeton
   * et rejoue la requete une fois.
   */
  useEffect(() => {
    if (!USE_API) return;
    if (status !== "authenticated" || !user) return;

    let annule = false;
    void (async () => {
      try {
        const a = await fetchAbonnement();
        if (annule) return;
        setAbonnement(a);
      } catch {
        if (annule) return;
        setAbonnement(null);
      } finally {
        if (!annule) setPlanConnu(true);
      }
    })();

    return () => {
      annule = true;
    };
  }, [status, user?.id]);

  useEffect(() => clearTimer, [clearTimer]);

  /* ------------------------------------------------------------ actions */

  const login = useCallback(
    async (email: string, password: string) => {
      const session = await loginRequest(email, password);
      applyTokens(session, renew);
      // Les pages ouvertes avant la connexion ont pu mettre en cache des
      // replis ou des 401 ; on les rejoue avec le jeton.
      queryClient.clear();
      setUser(session.user);
      setStatus("authenticated");
    },
    [applyTokens, renew]
  );

  const register = useCallback(
    async (input: RegisterInput) => {
      const session = await registerRequest(input);
      applyTokens(session, renew);
      queryClient.clear();
      setUser(session.user);
      setStatus("authenticated");
    },
    [applyTokens, renew]
  );

  const logout = useCallback(async () => {
    try {
      // Revoque le jeton de rafraichissement cote serveur. Un echec reseau
      // ne doit pas empecher la deconnexion locale.
      await logoutRequest();
    } catch {
      // On ferme la session localement quoi qu'il arrive.
    }
    endSession();
  }, [endSession]);

  const value = useMemo<AuthValue>(
    () => ({
      status,
      user,
      plan: status === "offline" ? "pro" : planOf(user, abonnement),
      // Hors ligne il n'y a pas d'abonnement a attendre : l'offre est connue
      // d'emblee, et faire patienter la demonstration n'aurait aucun sens.
      planConnu: status === "offline" ? true : planConnu,
      gated: status !== "offline",
      login,
      register,
      logout,
    }),
    [status, user, abonnement, planConnu, login, register, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("useAuth doit etre appele dans <AuthProvider>");
  }
  return value;
}

/**
 * `true` quand l'utilisateur a droit a un contenu reserve.
 *
 * Hors ligne, personne ne peut se connecter : refuser condamnerait la
 * demonstration sans rien proteger, puisqu'il n'y a alors aucune donnee
 * reelle a couvrir — le mode statique n'emet aucune requete.
 */
export function useHasAccount(): boolean {
  const { status } = useAuth();
  return status === "offline" || status === "authenticated";
}

/**
 * L'etat d'acces d'un bloc reserve, vu par l'ecran.
 *
 * Le troisieme cas est celui qu'on oublie : pendant que la session se
 * rouvre, on ne sait pas encore. Repondre « verrouille » afficherait
 * « demande un compte » a un utilisateur connecte, une seconde, a chaque
 * chargement de page — un clignotement qui ment.
 */
export function useAccessState(): "granted" | "locked" | "pending" {
  const { status } = useAuth();
  if (status === "offline" || status === "authenticated") return "granted";
  if (status === "loading") return "pending";
  return "locked";
}

/** `true` quand le compte courant ouvre les pages de niveau D. */
export function useIsPro(): boolean {
  return useAuth().plan === "pro";
}

/**
 * L'etat d'acces pour un niveau donne — la reponse complete, en un endroit.
 *
 * Quatre reponses, parce que le niveau D en demande une quatrieme :
 *
 *   « pending »  la session se rouvre, on ne sait pas encore.
 *   « granted »  ouvert.
 *   « locked »   il manque un **compte** : l'invitation est de se connecter.
 *   « upgrade »  le compte existe, il manque l'**abonnement**.
 *
 * Distinguer les deux derniers n'est pas cosmetique, c'est ce qui evite une
 * boucle. Un compte gratuit sur `/screener` renvoye vers `/login` y
 * arriverait **deja connecte** ; l'ecran de connexion le renverrait aussitot
 * vers son `next`, c'est-a-dire `/screener`, qui le renverrait a `/login`.
 * L'utilisateur tournerait en rond sans jamais lire la raison. « upgrade »
 * affiche donc l'offre sur place, et ne redirige rien.
 */
export function useAccessFor(
  level: AccessLevel
): "granted" | "locked" | "upgrade" | "pending" {
  const { status, plan, planConnu } = useAuth();

  // Hors ligne : ni compte ni abonnement possibles, et aucune donnee reelle
  // a couvrir. Tout s'ouvre, comme pour `useHasAccount`.
  if (status === "offline") return "granted";
  if (status === "loading") return "pending";

  // A et B n'exigent rien de la session a l'echelle de la page : le detail
  // de B est garde separement, par `<DetailPrive>`.
  if (level === "A" || level === "B") return "granted";

  // Le compte d'abord, l'offre ensuite — l'ordre compte : proposer
  // l'abonnement a un anonyme lui cacherait qu'il doit d'abord s'inscrire.
  if (status !== "authenticated") return "locked";

  // L'offre arrive apres la session. Tant qu'elle n'est pas etablie, un
  // abonne verrait l'ecran de vente de la page qu'il a payee — bref, mais
  // faux. On attend, comme on attend la session elle-meme.
  if (level === "D" && !planConnu) return "pending";
  if (level === "D" && plan !== "pro") return "upgrade";
  return "granted";
}
