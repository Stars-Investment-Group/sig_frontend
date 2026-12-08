import { cn } from "@/lib/utils";

/**
 * Curseur de plage : un seul rail, deux poignées (minimum et maximum).
 *
 * Deux `<input type="range">` natifs superposés sur le même rail : le clavier
 * (flèches, Début, Fin) et les lecteurs d'écran fonctionnent sans code, et
 * aucune dépendance n'est ajoutée. Les rails natifs sont rendus transparents
 * et ne captent pas la souris ; seules les poignées la captent (règles
 * `.curseur-plage` dans index.css). Le segment coloré entre les deux
 * poignées est dessiné à part.
 *
 * Remplace les deux curseurs empilés du Screener, où l'on ne voyait pas
 * lequel réglait le minimum et lequel le maximum.
 */
export function CurseurPlage({
  min,
  max,
  step = 1,
  valeur,
  onChange,
  label,
  className,
}: {
  min: number;
  max: number;
  step?: number;
  valeur: [number, number];
  onChange: (v: [number, number]) => void;
  /** Nom du critère, pour les libellés accessibles des deux poignées. */
  label: string;
  className?: string;
}) {
  const [bas, haut] = valeur;
  const etendue = max - min || 1;
  const pct = (v: number) => ((v - min) / etendue) * 100;

  return (
    <div className={cn("curseur-plage relative h-5", className)}>
      {/* Rail et segment sélectionné */}
      <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-border" />
      <div
        className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full bg-primary"
        style={{ left: `${pct(bas)}%`, right: `${100 - pct(haut)}%` }}
      />
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={bas}
        onChange={(e) => onChange([Math.min(+e.target.value, haut), haut])}
        aria-label={`${label}, minimum`}
        // Poignées confondues au maximum : celle du minimum passe devant,
        // sinon on ne pourrait plus la ramener vers la gauche.
        className={cn(bas >= max - step ? "z-20" : "z-10")}
      />
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={haut}
        onChange={(e) => onChange([bas, Math.max(+e.target.value, bas)])}
        aria-label={`${label}, maximum`}
        className="z-10"
      />
    </div>
  );
}
