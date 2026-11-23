/* =========================================================================
 * Les niveaux d'acces des pages — `Acces_Pages_Tracker.pdf`, 2026-11-21.
 *
 * Ce fichier est la **seule source de verite** du cloisonnement, comme
 * `components/country/tabs.ts` l'est pour les onglets : le routeur, la
 * sidebar, la recherche globale et les gardes le lisent tous. Changer le
 * niveau d'une page doit rester la modification d'une ligne.
 *
 *   A — public          : tout le contenu, sans compte.
 *   B — public + detail : la page s'affiche, le detail demande un compte.
 *   C — compte          : rien sans compte ; renvoi vers la connexion.
 *   D — compte + offre  : un compte **abonne**. L'anonyme passe par la
 *                         connexion, le compte gratuit voit l'offre.
 *
 * Le niveau D a ete ajoute le 2026-11-23, sur la segmentation en trois
 * parties decidee par le proprietaire du produit : public, compte, et
 * compte + abonnement. Quatre pages y passent — Explorateur, Screener,
 * Regimes, Rapports — et les Alertes prennent un **plafond** plutot qu'une
 * porte : trois avec un compte, toutes avec l'offre.
 *
 * Ce que le front ne peut pas savoir
 * ----------------------------------
 * Le backend n'a **aucun champ d'abonnement** : `RoleUser` vaut
 * USER | ADMIN | ANALYSTE, ce qui decrit l'equipe et non l'offre vendue, et
 * l'inscription force `USER`. `planOf()` dans `api/auth.ts` est donc le seul
 * point ou le niveau D se decide, et il lira un champ `plan` le jour ou le
 * backend en expose un. Tant qu'il n'y en a pas, aucun client ne peut etre
 * abonne : c'est une limite de la donnee, pas un choix d'ecran.
 *
 * Ce que ce cloisonnement protege, et ce qu'il ne protege pas
 * -----------------------------------------------------------
 * Il est **la seule chose** qui rende le niveau C reel cote navigateur, pour
 * une raison contre-intuitive : sans lui, une page privee ouverte sans jeton
 * ne se viderait pas. Les routes protegees repondraient 401, `useApiData`
 * retomberait sur son repli, et la page s'afficherait **entierement remplie**
 * de chiffres fabriques. Un visiteur non connecte verrait une page complete
 * et credible. Le repli, qui est une qualite partout ailleurs, est ici le
 * piege.
 *
 * Il ne remplace pour autant aucune protection serveur : tout ce qui est
 * sensible doit rester derriere le garde JWT du backend. Une garde d'ecran
 * se contourne avec la console du navigateur ; elle protege l'experience,
 * pas la donnee.
 * ========================================================================= */

export type AccessLevel = "A" | "B" | "C" | "D";

export interface PageAccess {
  /** Prefixe de chemin, sans le `base` de Vite. */
  path: string;
  level: AccessLevel;
  /** Le nom de la page dans le document, pour les messages et l'audit. */
  label: string;
  /**
   * Nombre de lignes visibles avec un compte **gratuit**, quand la page est
   * plafonnee au lieu d'etre fermee.
   *
   * C'est le cas des Alertes : trois avec un compte, toutes avec l'offre. Un
   * plafond n'est pas une porte, et c'est pour cela qu'il vit ici plutot que
   * dans le niveau — la page reste de niveau C, elle se contente de montrer
   * moins. `undefined` signifie « pas de plafond ».
   */
  quotaGratuit?: number;
}

/**
 * Le tableau du document, ligne pour ligne.
 *
 * L'ordre n'a pas d'importance : la resolution prend le prefixe **le plus
 * long**, de sorte que `/countries/CIV/notation` trouve `/countries` et non
 * `/`.
 */
export const PAGE_ACCESS: PageAccess[] = [
  { path: "/", level: "A", label: "Global Overview" },
  { path: "/indicators", level: "A", label: "Indicators" },
  { path: "/markets", level: "A", label: "Markets" },
  { path: "/calendar", level: "A", label: "Calendar" },

  { path: "/regions", level: "B", label: "Régions" },
  { path: "/countries", level: "B", label: "Countries" },
  { path: "/themes", level: "B", label: "Themes" },
  { path: "/policy", level: "B", label: "Policy Tracker" },

  /* --- Compte suffisant ------------------------------------------------ */

  { path: "/watchlist", level: "C", label: "Watchlist" },
  { path: "/settings", level: "C", label: "Settings" },

  /**
   * Les Alertes restent accessibles avec un simple compte, mais **plafonnees
   * a trois**. Les fermer entierement contredirait la decision : le
   * proprietaire les a citees parmi les pages privees *en precisant* le
   * plafond, donc la page s'ouvre et c'est la liste qui s'arrete.
   */
  { path: "/alerts", level: "C", label: "Alerts", quotaGratuit: 3 },

  /* --- Compte + abonnement (2026-11-23) -------------------------------- */

  { path: "/regimes", level: "D", label: "Régimes" },
  { path: "/reports", level: "D", label: "Reports" },
  { path: "/data", level: "D", label: "Data Explorer" },
  { path: "/screener", level: "D", label: "Screener" },

  /* --- Les deux pages que le document ne cite pas ---------------------- */

  /**
   * `/compare` reste a **C**, et il faut dire pourquoi, parce que le mot
   * « prive » a change de sens entre les deux decisions.
   *
   * Le 2026-11-22 le proprietaire a tranche « Comparer pays reste en prive »,
   * quand « prive » voulait dire *demande un compte* — il n'y avait que deux
   * niveaux. Le 2026-11-23 il a enumere « les pages qui passent en prive »
   * au sens *abonnement*, et `/compare` n'y figure pas, precede de « tout
   * reste le meme ». Les deux phrases concordent donc sur C.
   *
   * Reste que c'est l'outil qui balaie les 24 pays a la fois, comme le
   * Screener et l'Explorateur, tous deux passes en D. **A confirmer** : si
   * l'intention etait de vendre la comparaison multi-pays, c'est une ligne
   * a changer ici, et une seule.
   */
  { path: "/compare", level: "C", label: "Comparaison multi-pays" },

  /** L'ecran de connexion lui-meme, forcement ouvert. */
  { path: "/login", level: "A", label: "Connexion" },
];

/**
 * Le niveau d'une page.
 *
 * Par defaut **D**, le plus ferme, et c'est volontaire : une page ajoutee
 * sans etre inscrite ici doit se fermer, pas s'ouvrir.
 *
 * Le defaut etait C jusqu'au 2026-11-23, et il a du suivre l'arrivee de
 * l'abonnement. Depuis que D existe, les deux oublis possibles ne coutent
 * plus la meme chose : une page qui devait etre D et tombe en C ouvre du
 * contenu **vendu** a n'importe quel compte gratuit — et l'inscription est
 * libre, donc la barriere ne vaut rien ; une page qui devait etre C et tombe
 * en D est seulement trop fermee, et quelqu'un le signale le jour meme. Le
 * defaut doit donc suivre le niveau le plus restrictif, pas le dernier connu.
 */
export function accessOf(pathname: string): AccessLevel {
  return pageOf(pathname)?.level ?? "D";
}

/** Le plafond gratuit d'une page, s'il y en a un. */
export function quotaOf(pathname: string): number | undefined {
  return pageOf(pathname)?.quotaGratuit;
}

/** La fiche de la page, pour nommer ce qui est reserve dans l'invitation. */
export function pageOf(pathname: string): PageAccess | null {
  const path = normalise(pathname);
  if (path === "/") return PAGE_ACCESS[0];

  let best: PageAccess | null = null;
  for (const entry of PAGE_ACCESS) {
    if (entry.path === "/") continue;
    if (path === entry.path || path.startsWith(`${entry.path}/`)) {
      if (!best || entry.path.length > best.path.length) best = entry;
    }
  }
  return best;
}

/** Retire la requete, le fragment et la barre finale. */
function normalise(pathname: string): string {
  const path = pathname.split("?")[0].split("#")[0];
  if (path.length > 1 && path.endsWith("/")) return path.slice(0, -1);
  return path || "/";
}
