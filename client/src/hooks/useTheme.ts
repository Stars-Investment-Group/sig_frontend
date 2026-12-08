import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

/**
 * Gestion du thème clair / sombre (sans dépendance).
 * Ajoute la classe `dark` sur <html> et persiste dans localStorage.
 *
 * Le changement de thème se fait d'un seul bloc : le nouveau thème s'étend en
 * cercle depuis le point cliqué (View Transitions API). Avant, l'en-tête et
 * le contenu changeaient instantanément tandis que la barre latérale et
 * chaque lien du menu faisaient leur propre fondu, à des vitesses
 * différentes : l'écran restait coupé en deux un instant.
 *
 * - Pendant la bascule, la classe `theme-bascule` coupe les transitions de
 *   couleur des éléments (voir index.css), sinon ils refont leur fondu à
 *   l'intérieur du cercle.
 * - Réglage « réduire les animations », ou navigateur sans View Transitions :
 *   changement instantané, toujours d'un seul bloc.
 */
const STORAGE_KEY = "sig-theme";
const DUREE_CERCLE_MS = 500;
const EVENEMENT = "sig-theme-change";

export type Theme = "light" | "dark";

/** Point d'origine du cercle, en pixels de la fenêtre. */
export interface OrigineBascule {
  x: number;
  y: number;
}

type DocumentAvecTransition = Document & {
  startViewTransition?: (miseAJour: () => void) => {
    ready: Promise<void>;
    finished: Promise<void>;
  };
};

function getInitialTheme(): Theme {
  if (typeof window === "undefined") return "light";
  const saved = window.localStorage.getItem(STORAGE_KEY) as Theme | null;
  if (saved === "light" || saved === "dark") return saved;
  // Détection du système d'exploitation
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function themeAffiche(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function appliquerClasse(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(getInitialTheme);

  useEffect(() => {
    appliquerClasse(theme);
    window.localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  // Les autres instances du hook (en-tête, Paramètres) suivent le changement :
  // sans cela, l'icône de l'en-tête restait sur l'ancien thème après un choix
  // fait dans les Paramètres.
  useEffect(() => {
    const suivre = (e: Event) => setThemeState((e as CustomEvent<Theme>).detail);
    window.addEventListener(EVENEMENT, suivre);
    return () => window.removeEventListener(EVENEMENT, suivre);
  }, []);

  /**
   * Change de thème. Sans origine (choix depuis les Paramètres), le cercle
   * part du centre de l'écran.
   */
  const setTheme = (suivant: Theme, origine?: OrigineBascule) => {
    const root = document.documentElement;
    // On compare au thème affiché, pas à l'état de ce composant : le bouton
    // de l'en-tête et la page Paramètres ont chacun leur instance du hook,
    // et l'un peut avoir changé le thème sans que l'autre le sache.
    if (suivant === themeAffiche()) {
      setThemeState(suivant);
      return;
    }
    const doc = document as DocumentAvecTransition;

    // La classe et l'état changent dans le même rendu, pour que la capture
    // « après » montre déjà la bonne icône et les bonnes couleurs.
    const basculer = () => {
      root.classList.add("theme-bascule");
      appliquerClasse(suivant);
      flushSync(() => {
        setThemeState(suivant);
        window.dispatchEvent(new CustomEvent<Theme>(EVENEMENT, { detail: suivant }));
      });
    };
    const relacher = () => root.classList.remove("theme-bascule");

    const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!doc.startViewTransition || reduit) {
      basculer();
      // Deux images plus tard, le nouveau thème est peint : les transitions
      // peuvent revenir sans rejouer de fondu.
      requestAnimationFrame(() => requestAnimationFrame(relacher));
      return;
    }

    const x = origine?.x ?? window.innerWidth / 2;
    const y = origine?.y ?? window.innerHeight / 2;
    // Rayon jusqu'au coin le plus éloigné : le cercle couvre tout l'écran.
    const rayon = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const transition = doc.startViewTransition(basculer);
    transition.ready
      .then(() => {
        root.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${rayon}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: DUREE_CERCLE_MS,
            easing: "cubic-bezier(0.4, 0, 0.2, 1)",
            pseudoElement: "::view-transition-new(root)",
          }
        );
      })
      .catch(relacher);
    transition.finished.then(relacher, relacher);
  };

  const toggleTheme = (origine?: OrigineBascule) =>
    setTheme(themeAffiche() === "dark" ? "light" : "dark", origine);

  return { theme, setTheme, toggleTheme };
}
