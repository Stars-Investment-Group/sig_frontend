import { Link, useLocation } from "wouter";
import { useEffect, useRef } from "react";
import { ArrowLeft, Lock, LogIn, Sparkles } from "lucide-react";
import {
  useAccessFor,
  useAccessState,
  useAuth,
} from "@/auth/AuthContext";
import { accessOf, pageOf } from "@/auth/access";
import { useModalAuth } from "@/auth/ModalAuth";

/* =========================================================================
 * Les gardes du document d'acces.
 *
 *   <PagePrivee>    niveaux C et D — rien sans compte. L'anonyme part vers
 *                   `/login?next=…` et **revient ici** une fois connecte ;
 *                   le compte gratuit sur une page D voit l'offre, sur place.
 *   <DetailPrive>   niveau B — la page s'affiche, ce bloc-ci est remplace par
 *                   une invitation. Rien n'est masque par CSS : le contenu
 *                   n'est pas rendu du tout, donc pas lisible dans le DOM.
 *   <PlafondPro>    le pied de liste d'une page plafonnee (les Alertes) :
 *                   dit combien de lignes sont retenues, sans les rendre.
 *
 * `data-access` est a ces gardes ce que `data-source` est aux hooks d'API :
 * invisible a l'ecran, mais un test peut affirmer qu'un bloc est verrouille
 * au lieu de se fier a une capture.
 * ========================================================================= */

/** Chemin courant, requete comprise, pour le retour apres connexion. */
export function useNextTarget(): string {
  const [location] = useLocation();
  const search = typeof window === "undefined" ? "" : window.location.search;
  return `${location}${search}`;
}

export function loginHref(next: string): string {
  return `/login?next=${encodeURIComponent(next)}`;
}

/* --------------------------------------------------- niveaux C et D */

/**
 * Enveloppe une page reservee, de niveau C ou D.
 *
 * Le niveau n'est **pas** un parametre : il est lu dans `access.ts` a partir
 * du chemin courant, pour que le routeur n'ait pas a le repeter. Passer une
 * page de C a D reste donc la modification d'une ligne, dans la table.
 *
 * Trois sorties, et la troisieme est celle qui manquait :
 *
 *   - session en cours de reouverture : un squelette. Rediriger un
 *     utilisateur deja connecte parce que son jeton n'est pas encore revenu
 *     le deconnecterait a chaque rechargement.
 *   - pas de compte : `/login?next=…`, et il revient ici.
 *   - compte gratuit sur une page D : l'offre, **affichee sur place**. Le
 *     renvoyer vers `/login` le ferait tourner en rond, puisqu'il y arrive
 *     deja connecte (voir `useAccessFor`).
 */
export function PagePrivee({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const niveau = accessOf(location);
  const etat = useAccessFor(niveau);
  const next = useNextTarget();

  if (etat === "pending") {
    return (
      <div
        className="space-y-4"
        aria-busy="true"
        aria-label="Ouverture de la session"
        data-access="pending"
      >
        <div className="h-7 w-64 animate-pulse rounded bg-muted" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded bg-muted" />
        <div className="h-64 animate-pulse rounded-xl border border-border bg-card" />
      </div>
    );
  }

  if (etat === "locked") {
    return <EcranReserve quoi={pageOf(location)?.label ?? "Cette page"} next={next} />;
  }

  if (etat === "upgrade") {
    return <EcranPro quoi={pageOf(location)?.label ?? "Cette page"} />;
  }

  return <>{children}</>;
}

/**
 * Ce qu'on voit sur une page reservee quand on n'a pas de compte.
 *
 * Jusqu'au 2026-11-29 cette situation renvoyait vers `/login`, et c'etait
 * une mauvaise reponse pour trois raisons, dont une tres visible : si la
 * fenetre de connexion s'ouvrait par-dessus, on se retrouvait avec **deux
 * formulaires de connexion empiles**, celui de la page derriere et celui
 * de la fenetre devant. Signale a l'ecran, et impossible a defendre.
 *
 * Les deux autres raisons comptent autant. L'URL devenait `/login`, donc
 * recharger ou partager perdait la page qu'on cherchait a atteindre. Et
 * fermer la fenetre laissait devant un formulaire qu'on venait justement
 * de refuser, sans aucune issue.
 *
 * Desormais l'adresse ne bouge pas : `/alerts` reste `/alerts`. La page
 * affiche cette carte, la fenetre s'ouvre par-dessus, et la refuser rend
 * un ecran qui explique et propose une sortie — se connecter, ou revenir
 * d'ou l'on vient.
 *
 * Le contenu reserve, lui, n'est toujours **pas rendu du tout**. C'est le
 * point qui porte tout le reste : les routes protegees repondent 401,
 * `useApiData` retombe sur son repli, et une page laissee rendre
 * s'afficherait entierement remplie de chiffres fabriques.
 */
function EcranReserve({ quoi, next }: { quoi: string; next: string }) {
  const { ouvrir } = useModalAuth();
  const [, naviguer] = useLocation();
  const demandee = useRef(false);

  // La fenetre s'ouvre d'elle-meme a l'arrivee, une seule fois : on vient
  // de cliquer pour aller quelque part, pas pour lire un panneau. Mais si
  // on la ferme, elle ne doit pas se rouvrir en boucle — d'ou le verrou.
  useEffect(() => {
    if (demandee.current) return;
    demandee.current = true;
    ouvrir({ next });
  }, [ouvrir, next]);

  function revenir() {
    // `history.back()` rend la page d'ou l'on vient, ce qui est le plus
    // naturel. Arrive par un lien direct ou un favori, il n'y a pas de
    // « avant » : l'accueil est alors la seule sortie qui existe.
    if (window.history.length > 1) window.history.back();
    else naviguer("/");
  }

  return (
    <div
      data-access="locked"
      className="mx-auto max-w-lg rounded-2xl border border-dashed border-border bg-card p-10 text-center"
    >
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-muted">
        <Lock className="h-5 w-5 text-muted-foreground" />
      </div>
      <h2 className="mt-4 text-base font-semibold text-foreground">
        {quoi} demande un compte
      </h2>
      <p className="mx-auto mt-1.5 max-w-sm text-sm text-muted-foreground">
        La création d’un compte est libre et prend quelques secondes. Les pages
        publiques restent accessibles sans.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => ouvrir({ next })}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90"
        >
          <LogIn className="h-4 w-4" />
          Se connecter
        </button>
        <button
          type="button"
          onClick={revenir}
          className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted"
        >
          <ArrowLeft className="h-4 w-4" />
          Revenir
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------- niveau D */

/**
 * L'ecran d'une page reservee a l'offre, pour un compte connecte.
 *
 * Il ne redirige pas et ne propose pas de se connecter : la personne l'est
 * deja. Lui reproposer la connexion serait le message le plus desorientant
 * possible — elle conclurait que sa session a saute.
 */
export function EcranPro({ quoi }: { quoi: string }) {
  const { user } = useAuth();

  return (
    <div
      data-access="upgrade"
      className="mx-auto max-w-2xl rounded-xl border border-dashed border-border bg-card p-10 text-center"
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
        <Sparkles className="h-6 w-6 text-primary" />
      </div>
      <h2 className="mt-5 text-lg font-semibold text-foreground">
        {quoi} fait partie de l’offre Pro
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
        Votre compte est bien actif
        {user?.email ? ` (${user.email})` : ""}, mais cette page demande un
        abonnement. Les pages publiques et votre espace personnel restent
        accessibles normalement.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <a
          href="mailto:contact@stars-investment.group?subject=Acc%C3%A8s%20Pro%20au%20SIG%20Tracker"
          className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
        >
          <Sparkles className="h-4 w-4" />
          Demander l’accès Pro
        </a>
        <Link
          href="/"
          className="inline-flex items-center rounded-md border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
        >
          Retour à l’accueil
        </Link>
      </div>
    </div>
  );
}

/**
 * Le pied d'une liste plafonnee : les Alertes, trois avec un compte.
 *
 * Il recoit le nombre de lignes **retenues**, pas les lignes : rien de ce qui
 * est au-dela du plafond ne doit atteindre le DOM, sinon le plafond ne serait
 * qu'un effet visuel que la console contourne.
 */
export function PlafondPro({
  retenues,
  quoi,
}: {
  retenues: number;
  quoi: string;
}) {
  if (retenues <= 0) return null;

  return (
    <div
      data-access="upgrade"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-card px-5 py-4"
    >
      <div className="flex items-start gap-3 text-left">
        <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <div>
          <p className="text-sm font-semibold text-foreground">
            {retenues} {quoi}
            {retenues > 1 ? "s" : ""} de plus avec l’offre Pro
          </p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Un compte gratuit en affiche trois. L’offre Pro les ouvre toutes,
            sans limite de nombre.
          </p>
        </div>
      </div>
      <a
        href="mailto:contact@stars-investment.group?subject=Acc%C3%A8s%20Pro%20au%20SIG%20Tracker"
        className="inline-flex shrink-0 items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
      >
        Demander l’accès Pro
      </a>
    </div>
  );
}

/* ------------------------------------------------------- niveau B */

interface DetailPriveProps {
  /** Ce que l'invitation annonce, par exemple « la fiche détaillée ». */
  quoi: string;
  /** Une phrase de plus sur ce que le compte donne a voir. */
  detail?: string;
  children: React.ReactNode;
}

/**
 * Remplace un detail reserve par une invitation a se connecter.
 *
 * Le document demande de « renvoyer vers ce detail apres connexion » : le
 * lien emporte donc l'URL courante, `?code=` et `?codes=` compris, puisque
 * c'est la que vit le detail ouvert.
 */
export function DetailPrive({ quoi, detail, children }: DetailPriveProps) {
  const etat = useAccessState();
  const next = useNextTarget();
  const { ouvrir } = useModalAuth();

  // Session en cours de reouverture : ni l'un ni l'autre. Un squelette, le
  // temps de savoir — annoncer « demande un compte » a quelqu'un qui en a un
  // serait un clignotement mensonger a chaque chargement.
  if (etat === "pending") {
    return (
      <div
        data-access="pending"
        aria-busy="true"
        className="h-48 animate-pulse rounded-xl border border-border bg-card"
      />
    );
  }

  if (etat === "granted") {
    return <div data-access="granted">{children}</div>;
  }

  return (
    <div
      data-access="locked"
      className="rounded-xl border border-dashed border-border bg-card p-8 text-center"
    >
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-muted">
        <Lock className="h-5 w-5 text-muted-foreground" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-foreground">
        {quoi} demande un compte
      </h3>
      <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
        {detail ??
          "Le reste de la page reste librement consultable. Connectez-vous pour ouvrir ce détail — vous serez ramené ici."}
      </p>
      {/* Une fenetre plutot qu'une redirection. C'est le gain principal du
          niveau B : la page reste montee derriere, et a la fermeture ce
          detail-ci s'affiche, au meme endroit, sans rechargement ni perte
          de l'onglet ou de la ligne que l'on regardait. */}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => ouvrir({ next })}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90"
        >
          <LogIn className="h-4 w-4" />
          Se connecter
        </button>
        <button
          type="button"
          onClick={() => ouvrir({ next, inscription: true })}
          className="inline-flex items-center rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted"
        >
          Créer un compte
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------- diagnostic */

/**
 * Le niveau d'acces de la page courante, pose sur le conteneur principal.
 *
 * Il rend le tableau du document verifiable d'un seul balayage : un test
 * parcourt les seize routes et lit `data-page-access`, au lieu de deduire le
 * niveau de ce qui s'affiche.
 */
export function usePageAccessAttr(): Record<string, string> {
  const [location] = useLocation();
  const { status, plan } = useAuth();
  return {
    "data-page-access": accessOf(location),
    "data-session": status,
    // L'offre, pour que le niveau D soit verifiable au meme balayage : sans
    // elle, un ecran « granted » ne dirait pas s'il s'ouvre parce que le
    // compte est abonne ou parce que la page n'exige rien.
    "data-plan": plan,
  };
}
