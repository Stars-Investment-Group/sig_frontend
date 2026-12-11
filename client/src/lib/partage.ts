import { toast } from "@/hooks/use-toast";

/* =========================================================================
 * Partager une page, l'exporter en PDF.
 *
 * Plusieurs boutons « Partager » et « Download PDF » ne faisaient rien :
 * aucun `onClick`. Un bouton muet est pire qu'un bouton absent, car on
 * clique, on attend, et on conclut que le site est en panne. Ces deux
 * fonctions donnent toujours un retour visible.
 * ========================================================================= */

/**
 * Au telephone, la feuille de partage du systeme (WhatsApp, e-mail…) ; sur
 * ordinateur, le lien copie dans le presse-papiers, avec un message qui le
 * dit. Sur Windows, Chrome expose aussi `navigator.share`, mais une fenetre
 * systeme y surprend plus qu'elle n'aide : on la reserve aux ecrans tactiles.
 */
export async function partagerLien(
  titre: string,
  url: string = window.location.href
): Promise<void> {
  if (typeof navigator.share === "function" && navigator.maxTouchPoints > 0) {
    try {
      await navigator.share({ title: titre, url });
      return;
    } catch (e) {
      // Fermer la feuille de partage n'est pas une erreur.
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast({
      title: "Lien copié",
      description: "Collez-le dans un message ou un e-mail pour partager cette page.",
    });
  } catch {
    // Presse-papiers refuse (page non securisee, permission) : on montre le
    // lien pour qu'il puisse au moins etre copie a la main.
    toast({ title: "Copiez ce lien pour partager la page", description: url });
  }
}

/**
 * Ouvre la fenetre d'impression du navigateur, ou l'on choisit « Enregistrer
 * au format PDF ». Pas de bibliotheque de generation : le navigateur sait
 * deja le faire, et la mise en page imprimee masque le menu, l'en-tete et
 * les boutons (`print:hidden`).
 *
 * Le theme sombre est retire le temps de l'impression : sur papier blanc,
 * un texte clair prevu pour un fond sombre serait presque illisible.
 */
export function exporterPdf(): void {
  const html = document.documentElement;
  const etaitSombre = html.classList.contains("dark");
  if (etaitSombre) html.classList.remove("dark");
  const retablir = () => {
    if (etaitSombre) html.classList.add("dark");
    window.removeEventListener("afterprint", retablir);
  };
  window.addEventListener("afterprint", retablir);
  window.print();
}
