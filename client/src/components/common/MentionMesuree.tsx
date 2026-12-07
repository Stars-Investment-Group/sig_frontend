import type { ReactNode } from "react";
import { BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils";

/* =========================================================================
 * La mention qui signe un bloc de donnees reelles.
 *
 * Elle commencait par l'emoji ✅, recopie dans cinq cartes. Un emoji se rend
 * differemment selon le systeme (case verte sous Windows, coche noire
 * ailleurs), ne suit pas le theme sombre et n'a pas la graisse des icones
 * Lucide du reste de l'interface. Une icone, un seul endroit.
 *
 * Le texte reste celui de chaque carte : il dit d'ou vient la donnee et
 * comment la lire, ce qui differe d'un bloc a l'autre. Il doit commencer par
 * « Donnees reelles » : c'est la formule a laquelle renvoie
 * `BandeauMaquette`, qui dit au lecteur que ce qui ne la porte pas est
 * illustratif.
 * ========================================================================= */

export function MentionMesuree({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p className={cn("mt-3 flex gap-1.5 text-xs text-muted-foreground", className)}>
      <BadgeCheck
        className="mt-px h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
        aria-hidden="true"
      />
      <span>{children}</span>
    </p>
  );
}
