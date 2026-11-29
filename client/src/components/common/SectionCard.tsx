import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Enveloppe de section des fiches pays.
 *
 * Les maquettes repetent partout le meme bloc : un titre, parfois un
 * sous-titre, parfois une action a droite, puis le contenu. Centraliser ce
 * cadre evite de redupliquer `card-surface p-5` et la hierarchie de titres
 * dans les six onglets.
 */

/**
 * `title` est un `ReactNode` ici alors que le DOM n'accepte qu'une chaine,
 * d'ou l'`Omit`. Tout le reste des attributs HTML est **transmis** au
 * `<section>`, et ce n'est pas une commodite.
 *
 * Sans ce transfert, un `{...sourceAttr(fromApi)}` passe a une `SectionCard`
 * etait silencieusement perdu : une carte branchee sur l'API et la meme
 * carte sur son repli rendaient un DOM identique, donc la provenance
 * n'etait plus verifiable — precisement la panne que `data-source` existe
 * pour rendre impossible. Constate le 2026-11-29 sur la carte d'inflation.
 */
interface SectionCardProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  title?: ReactNode;
  subtitle?: ReactNode;
  /** Contenu aligne a droite du titre : selecteur, bouton, legende... */
  action?: ReactNode;
  /** Pastille placee juste apres le titre (orientation, statut...). */
  badge?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Retire le fond et la bordure : utile pour imbriquer une sous-section. */
  bare?: boolean;
}

export function SectionCard({
  title,
  subtitle,
  action,
  badge,
  children,
  className,
  bare = false,
  ...reste
}: SectionCardProps) {
  return (
    <section {...reste} className={cn(bare ? "" : "card-surface p-5", className)}>
      {(title || action) && (
        <header className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title && (
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-foreground">{title}</h2>
                {badge}
              </div>
            )}
            {subtitle && (
              <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
            )}
          </div>
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

/** Sous-titre de niveau 3, pour les sections qui se decoupent en panneaux. */
export function SubHeading({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <h3 className={cn("text-sm font-semibold text-foreground", className)}>{children}</h3>
  );
}
