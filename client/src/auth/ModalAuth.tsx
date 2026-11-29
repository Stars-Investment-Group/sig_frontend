import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useLocation } from "wouter";
import { X } from "lucide-react";
import { FormulaireAuth } from "@/auth/FormulaireAuth";
import { useAuth } from "@/auth/AuthContext";

/* =========================================================================
 * La fenetre de connexion, par-dessus la page.
 *
 * Pourquoi une modale plutot qu'une page, et ce que ca change vraiment
 * ---------------------------------------------------------------------
 * Jusqu'ici, cliquer un detail reserve sur une page de niveau B envoyait
 * vers `/login`, puis ramenait : la page etait demontee, rechargee, et
 * l'on perdait l'endroit exact que l'on regardait — l'onglet ouvert, la
 * ligne du tableau, le theme deplie. En modale, la page reste **montee
 * derriere**. A la fermeture, le detail est simplement la, deverrouille,
 * au meme endroit. C'est la raison d'etre de ce composant ; le verre
 * depoli n'en est que la consequence visible.
 *
 * La page `/login` n'est pas supprimee pour autant : une redirection de
 * niveau C ou D arrive sans page derriere, et un lien partage doit
 * continuer a ouvrir quelque chose. Les deux presentations partagent
 * `FormulaireAuth` et ne peuvent donc pas diverger.
 *
 * Ce qui fait qu'une modale est utilisable, et qu'on oublie souvent
 * -----------------------------------------------------------------
 *   - **Echap** la ferme, et le clic sur le fond aussi.
 *   - Le **focus** entre dedans a l'ouverture et **revient** d'ou il
 *     venait a la fermeture. Sans ce retour, un utilisateur au clavier se
 *     retrouve projete en haut du document.
 *   - Le focus **ne sort pas** de la fenetre tant qu'elle est ouverte :
 *     tabuler derriere une modale, c'est remplir un formulaire qu'on ne
 *     voit pas.
 *   - Le defilement de la page est **gele**, sinon le fond glisse sous la
 *     fenetre des qu'on utilise la molette.
 *   - L'animation est **supprimee** si le systeme demande moins de
 *     mouvement (`prefers-reduced-motion`).
 *
 * Le verre depoli
 * ---------------
 * `backdrop-blur` flout ce qu'il y a **derriere** l'element. Il ne rend
 * donc rien sur un fond uni : il lui faut du contenu derriere, ce que
 * cette modale a par construction. Les deux couches sont volontairement
 * translucides avec un voile (`bg-background/70`), parce qu'un flou seul
 * ne suffit pas a garantir le contraste du texte par-dessus un graphique
 * clair. Les teintes passent par les jetons semantiques, donc le clair et
 * le sombre suivent sans regle supplementaire.
 * ========================================================================= */

interface ModalAuthValue {
  /**
   * Ouvre la fenetre. `next` nomme la page visee, pour l'expliquer.
   *
   * `naviguerApres` distingue les deux usages, et la distinction compte :
   * depuis un detail de niveau B on **reste** sur place, puisque le
   * contenu s'y deverrouille ; depuis une entree de menu on **y va**,
   * puisque c'est la page qu'on a demandee.
   */
  ouvrir(options?: {
    next?: string;
    inscription?: boolean;
    naviguerApres?: boolean;
  }): void;
  fermer(): void;
  ouverte: boolean;
}

const ModalAuthContext = createContext<ModalAuthValue | null>(null);

/** Les elements qui peuvent recevoir le focus, pour l'y enfermer. */
const FOCUSABLES =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export function ModalAuthProvider({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const [location, naviguer] = useLocation();
  const [etat, setEtat] = useState<{
    next: string;
    inscription: boolean;
    naviguerApres: boolean;
    declencheur: HTMLElement | null;
  } | null>(null);

  const ouvrir = useCallback<ModalAuthValue["ouvrir"]>((options) => {
    const cible =
      options?.next ?? window.location.pathname + window.location.search;

    // Sur `/login` il y a deja un formulaire a l'ecran. En poser un second
    // par-dessus affichait la meme chose deux fois, l'une floutee derriere
    // l'autre — signale a l'ecran le 2026-11-29. On met la page a jour
    // plutot que d'empiler.
    if (window.location.pathname.endsWith("/login")) {
      naviguer(`/login?next=${encodeURIComponent(cible)}`);
      return;
    }

    setEtat({
      next: cible,
      inscription: options?.inscription ?? false,
      naviguerApres: options?.naviguerApres ?? false,
      // L'element a rendre le focus se note **ici**, a l'ouverture, et non
      // dans la fenetre. React applique l'`autoFocus` du champ e-mail
      // pendant la phase de commit, donc avant le premier `useEffect` de la
      // fenetre : un souvenir pris la-bas memoriserait le champ de la
      // fenetre elle-meme, qui disparait a la fermeture, et le focus
      // retomberait sur `body`. Mesure au navigateur le 2026-11-29.
      declencheur: document.activeElement as HTMLElement | null,
    });
  }, [naviguer]);

  const fermer = useCallback(() => setEtat(null), []);

  // Une session qui s'ouvre ferme la fenetre, d'ou qu'elle vienne — y
  // compris d'un autre onglet. Laisser un formulaire de connexion ouvert
  // devant quelqu'un de connecte serait au mieux troublant.
  useEffect(() => {
    if (status === "authenticated") setEtat(null);
  }, [status]);

  // Une navigation ferme aussi : la fenetre appartient a la page qui l'a
  // ouverte, et son `next` ne veut plus rien dire ailleurs.
  //
  // Le garde sur la premiere execution n'est pas une precaution de style.
  // React execute les effets des enfants avant ceux du parent : une page reservee
  // qui ouvre la fenetre depuis son propre effet la verrait refermee
  // aussitot par celui-ci, au tout premier rendu. Seul un changement reel
  // d'adresse doit fermer.
  const adressePrecedente = useRef(location);
  useEffect(() => {
    if (adressePrecedente.current === location) return;
    adressePrecedente.current = location;
    setEtat(null);
  }, [location]);

  const valeur = useMemo<ModalAuthValue>(
    () => ({ ouvrir, fermer, ouverte: etat !== null }),
    [ouvrir, fermer, etat]
  );

  return (
    <ModalAuthContext.Provider value={valeur}>
      {children}
      {etat && (
        <Fenetre
          next={etat.next}
          inscription={etat.inscription}
          declencheur={etat.declencheur}
          onFermer={fermer}
          onReussite={() => {
            fermer();
            if (etat.naviguerApres) naviguer(etat.next);
          }}
        />
      )}
    </ModalAuthContext.Provider>
  );
}

export function useModalAuth(): ModalAuthValue {
  const v = useContext(ModalAuthContext);
  if (!v) throw new Error("useModalAuth doit etre appele dans <ModalAuthProvider>");
  return v;
}

/* --------------------------------------------------------- la fenetre */

function Fenetre({
  next,
  inscription,
  declencheur,
  onFermer,
  onReussite,
}: {
  next: string;
  inscription: boolean;
  /** L'element qui avait le focus a l'ouverture, note par le fournisseur. */
  declencheur: HTMLElement | null;
  onFermer: () => void;
  onReussite: () => void;
}) {
  const panneau = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Geler le defilement sans faire sauter la page : on compense la
    // largeur de la barre, sinon le contenu se decale de ~15 px a
    // l'ouverture et redevient net a la fermeture.
    const barre = window.innerWidth - document.documentElement.clientWidth;
    const overflow = document.body.style.overflow;
    const padding = document.body.style.paddingRight;
    document.body.style.overflow = "hidden";
    if (barre > 0) document.body.style.paddingRight = `${barre}px`;

    function auClavier(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onFermer();
        return;
      }
      if (e.key !== "Tab" || !panneau.current) return;

      // Enfermer le focus : sans cela on tabule dans la page du dessous,
      // qu'on ne voit pas et qui est pourtant encore active.
      const cibles = Array.from(
        panneau.current.querySelectorAll<HTMLElement>(FOCUSABLES)
      ).filter((el) => el.offsetParent !== null);
      if (cibles.length === 0) return;

      const premier = cibles[0];
      const dernier = cibles[cibles.length - 1];
      if (e.shiftKey && document.activeElement === premier) {
        e.preventDefault();
        dernier.focus();
      } else if (!e.shiftKey && document.activeElement === dernier) {
        e.preventDefault();
        premier.focus();
      }
    }

    document.addEventListener("keydown", auClavier, true);
    return () => {
      document.removeEventListener("keydown", auClavier, true);
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = padding;

      // Rendre le focus la ou il etait : sans ce retour, un utilisateur au
      // clavier reprend en haut du document, loin de ce qu'il faisait.
      //
      // Le report d'une frame n'est pas une precaution decorative — sans
      // lui, ca ne marche pas. Le nettoyage s'execute pendant que React
      // demonte le portail ; le navigateur, lui, deplace le focus vers
      // `body` **apres** le retrait de l'element qui le portait, donc
      // juste apres notre appel, qui est ainsi annule. Mesure au
      // navigateur le 2026-11-29 : focus rendu a `body` au lieu du bouton
      // d'origine. Rendre le focus a la frame suivante remet l'ordre.
      const cible = declencheur;
      if (cible && typeof cible.focus === "function") {
        requestAnimationFrame(() => {
          // L'element a pu disparaitre entre-temps — c'est le cas normal
          // apres une connexion reussie, ou la carte verrouillee cede la
          // place au contenu. `isConnected` evite d'appeler focus sur un
          // noeud detache, qui echouerait en silence.
          if (cible.isConnected) cible.focus();
        });
      }
    };
  }, [onFermer, declencheur]);

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-6"
      data-modal="auth"
    >
      {/* Le voile.
          Premiere version : `backdrop-blur-md` (12 px) et 70 % d'opacite.
          Vu a l'ecran, c'etait de la bouillie — la page derriere n'etait
          plus reconnaissable, et une fenetre posee sur une purée ne donne
          pas l'impression de flotter, juste celle d'un ecran casse.
          Quatre pixels suffisent a reculer le fond ; l'assombrissement
          leger fait le reste du travail de contraste, et l'on continue de
          reconnaitre la page sur laquelle on est — ce qui est tout
          l'interet d'une fenetre plutot que d'une page. */}
      <div
        className="absolute inset-0 bg-foreground/15 backdrop-blur-[4px] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200 dark:bg-background/60"
        onClick={onFermer}
        aria-hidden="true"
      />

      <div
        ref={panneau}
        role="dialog"
        aria-modal="true"
        aria-labelledby="titre-auth"
        className="relative w-full max-w-[25rem] overflow-y-auto rounded-2xl border border-border/70 bg-card p-7 shadow-[0_24px_60px_-15px_rgb(0_0_0/0.25)] sm:p-9 motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:duration-150"
        style={{ maxHeight: "calc(100dvh - 2rem)" }}
      >
        <button
          type="button"
          onClick={onFermer}
          aria-label="Fermer"
          className="absolute right-3.5 top-3.5 rounded-full p-1.5 text-muted-foreground/70 transition hover:bg-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
        >
          <X className="h-4 w-4" />
        </button>

        {/* En-tete depouille : la pastille ronde de la premiere version
            ajoutait du poids sans rien dire — le titre suffit a annoncer
            ce qu'on fait, et le sous-titre a dire ou l'on est. */}
        <div className="pr-6">
          <h2
            id="titre-auth"
            className="text-[1.375rem] font-semibold leading-tight tracking-[-0.01em] text-foreground"
          >
            {inscription ? "Créer un compte" : "Connexion"}
          </h2>
          <p className="mt-1 text-[0.8125rem] text-muted-foreground">
            SIG Global Macro Tracker
          </p>
        </div>

        {/* En modale, reussir ne navigue pas : la page est deja derriere,
            et le contenu reserve s'y affiche des la fermeture. */}
        <FormulaireAuth
          next={next}
          inscriptionParDefaut={inscription}
          onReussite={onReussite}
          focusAuto
          enModale
        />
      </div>
    </div>,
    document.body
  );
}
