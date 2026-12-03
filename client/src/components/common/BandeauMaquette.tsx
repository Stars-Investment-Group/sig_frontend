import { cn } from "@/lib/utils";

/* =========================================================================
 * L'avertissement de bas de page sur les donnees illustratives.
 *
 * Il etait **recopie dans huit fichiers**, avec trois libelles differents, et
 * renvoyait a « la spec §H » — une reference interne qui ne veut rien dire
 * pour qui lit l'ecran. Un seul endroit desormais.
 *
 * Pourquoi le garder
 * ------------------
 * La regle du depot est de ne jamais presenter les ~15 000 observations
 * fabriquees comme des faits macroeconomiques. Sans etiquette, un chiffre
 * invente a exactement l'allure d'une mesure : c'est le seul signal qui
 * distingue les deux pour un lecteur. Le supprimer ferait du tracker un site
 * qui affirme des chiffres faux.
 *
 * Pourquoi le reecrire
 * --------------------
 * Le texte d'origine disait que **tout** l'ecran etait de la maquette. Depuis
 * que les blocs mesures existent — l'inflation et sa decomposition, les
 * finances publiques, les taux, la courbe UMOA-Titres — c'est devenu faux sur
 * les pages qui en portent : il niait les seules donnees reelles du produit.
 * `partiel` dit laquelle des deux phrases s'applique, et chaque bloc mesure
 * porte deja sa propre mention « ✅ Donnees reelles ».
 * ========================================================================= */

interface BandeauMaquetteProps {
  /**
   * `true` sur une page qui porte **aussi** des blocs mesures.
   *
   * L'avertissement devient alors une regle de lecture au lieu d'une
   * affirmation globale : ce qui n'a pas de ✅ est illustratif.
   */
  partiel?: boolean;
  /** Ce qui est illustratif, quand ce n'est pas « Donnees ». */
  quoi?: string;
  className?: string;
}

export function BandeauMaquette({
  partiel = false,
  quoi = "Données",
  className,
}: BandeauMaquetteProps) {
  return (
    <p className={cn("text-xs text-muted-foreground", className)}>
      {partiel
        ? "⚠️ Les blocs sans la mention ✅ portent des valeurs illustratives, pas des mesures."
        : `⚠️ ${quoi} illustratives, en attente du pipeline de données.`}
    </p>
  );
}
