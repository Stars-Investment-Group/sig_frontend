import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

/**
 * Gestion du thème clair / sombre (sans dépendance).
 * Ajoute la classe `dark` sur <html> et persiste le choix dans localStorage.
 *
 * Trois préférences : clair, sombre, ou « système », qui suit le réglage de
 * l'ordinateur et change avec lui. `theme` est toujours le thème *affiché*
 * (clair ou sombre) ; `preference` est ce que l'utilisateur a choisi.
 *
 * Le changement se fait d'un seul bloc : le nouveau thème s'étend en cercle
 * depuis le point cliqué (View Transitions API). Avant, l'en-tête et le
 * contenu changeaient instantanément tandis que la barre latérale et chaque
 * lien du menu faisaient leur propre fondu, à des vitesses différentes :
 * l'écran restait coupé en deux un instant.
 *
 * - Pendant la bascule, la classe `theme-bascule` coupe les transitions de
 *   couleur des éléments (voir index.css), sinon ils refont leur fondu à
 *   l'intérieur du cercle.
 * - Réglage « réduire les animations », ou navigateur sans View Transitions :
 *   changement instantané, toujours d'un seul bloc.
 * - Un changement venu du système (préférence « système ») est instantané :
 *   personne n'a cliqué, il n'y a pas d'origine au cercle.
 */
const STORAGE_KEY = "sig-theme";
const DUREE_CERCLE_MS = 500;
const EVENEMENT = "sig-theme-change";
const REQUETE_SYSTEME = "(prefers-color-scheme: dark)";

export type Theme = "light" | "dark";
export type PreferenceTheme = Theme | "system";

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

function themeSysteme(): Theme {
  return window.matchMedia(REQUETE_SYSTEME).matches ? "dark" : "light";
}

function preferenceInitiale(): PreferenceTheme {
  if (typeof window === "undefined") return "light";
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === "light" || saved === "dark" || saved === "system") return saved;
  // Aucun choix enregistré : on suit l'ordinateur.
  return "system";
}

function resoudre(preference: PreferenceTheme): Theme {
  return preference === "system" ? themeSysteme() : preference;
}

function themeAffiche(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function appliquerClasse(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
}

export function useTheme() {
  const [preference, setPreferenceState] = useState<PreferenceTheme>(preferenceInitiale);
  // Incrémenté quand l'ordinateur change de thème, pour refaire le rendu.
  const [, setRevisionSysteme] = useState(0);
  const theme = resoudre(preference);

  useEffect(() => {
    appliquerClasse(resoudre(preference));
    window.localStorage.setItem(STORAGE_KEY, preference);
  }, [preference]);

  // Les autres instances du hook (en-tête, Paramètres) suivent le changement :
  // sans cela, l'icône de l'en-tête restait sur l'ancien thème après un choix
  // fait dans les Paramètres.
  useEffect(() => {
    const suivre = (e: Event) =>
      setPreferenceState((e as CustomEvent<PreferenceTheme>).detail);
    window.addEventListener(EVENEMENT, suivre);
    return () => window.removeEventListener(EVENEMENT, suivre);
  }, []);

  // Préférence « système » : l'ordinateur passe en sombre le soir, la page
  // suit sans recharger.
  useEffect(() => {
    if (preference !== "system") return;
    const media = window.matchMedia(REQUETE_SYSTEME);
    const suivre = () => {
      appliquerClasse(themeSysteme());
      setRevisionSysteme((n) => n + 1);
    };
    media.addEventListener("change", suivre);
    return () => media.removeEventListener("change", suivre);
  }, [preference]);

  /** Change la préférence. Sans origine, le cercle part du centre de l'écran. */
  const setPreference = (suivante: PreferenceTheme, origine?: OrigineBascule) => {
    const root = document.documentElement;
    const cible = resoudre(suivante);
    const enregistrer = () => {
      setPreferenceState(suivante);
      window.dispatchEvent(new CustomEvent<PreferenceTheme>(EVENEMENT, { detail: suivante }));
    };

    // On compare au thème affiché, pas à l'état de ce composant : le bouton
    // de l'en-tête et la page Paramètres ont chacun leur instance du hook.
    // Passer de « sombre » à « système » sur un ordinateur en sombre ne
    // change rien à l'écran : pas de cercle.
    if (cible === themeAffiche()) {
      enregistrer();
      return;
    }

    const doc = document as DocumentAvecTransition;
    // La classe et l'état changent dans le même rendu, pour que la capture
    // « après » montre déjà la bonne icône et les bonnes couleurs.
    const basculer = () => {
      root.classList.add("theme-bascule");
      appliquerClasse(cible);
      flushSync(enregistrer);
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

  /** Choix explicite clair ou sombre. */
  const setTheme = (suivant: Theme, origine?: OrigineBascule) =>
    setPreference(suivant, origine);

  /** Bouton de l'en-tête : inverse le thème affiché, en choix explicite. */
  const toggleTheme = (origine?: OrigineBascule) =>
    setPreference(themeAffiche() === "dark" ? "light" : "dark", origine);

  return { theme, preference, setPreference, setTheme, toggleTheme };
}
