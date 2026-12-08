import * as React from "react";
import * as SwitchPrimitives from "@radix-ui/react-switch";
import { cn } from "@/lib/utils";

/**
 * Interrupteur activé / désactivé.
 *
 * Construit sur la primitive Radix (clavier, `role="switch"`, état annoncé
 * aux lecteurs d'écran) plutôt qu'en modifiant `ui/switch.tsx`, que le projet
 * traite comme du code généré.
 *
 * Rail 40 × 24, pastille 18 px à 3 px du bord : elle reste toujours dans le
 * rail. L'ancien interrupteur des Paramètres positionnait sa pastille en
 * absolu sans `left`, si bien qu'activée elle sortait entièrement du rail.
 * Le glissement a un léger rebond ; la règle « réduire les animations »
 * d'index.css le ramène à un changement net.
 */
export const Interrupteur = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitives.Root
    ref={ref}
    className={cn(
      "inline-flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full p-[3px] transition-colors duration-200",
      "data-[state=checked]:bg-primary data-[state=unchecked]:bg-slate-300 dark:data-[state=unchecked]:bg-slate-600",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
      "disabled:cursor-not-allowed disabled:opacity-50",
      className
    )}
    {...props}
  >
    <SwitchPrimitives.Thumb
      className={cn(
        "pointer-events-none block h-[18px] w-[18px] rounded-full bg-white shadow-sm",
        "transition-transform duration-300 [transition-timing-function:cubic-bezier(0.3,1.4,0.5,1)]",
        "data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0"
      )}
    />
  </SwitchPrimitives.Root>
));
Interrupteur.displayName = "Interrupteur";
