/**
 * Sparkline SVG léger et réutilisable (sans dépendance externe).
 * Affiche une série sous forme de courbe avec remplissage en dégradé.
 */

interface SparklineProps {
  data: number[];
  /** Couleur de la ligne (accepte hex). Par défaut bleu institutionnel. */
  color?: string;
  width?: number;
  height?: number;
  /** Afficher le remplissage sous la courbe */
  fill?: boolean;
  className?: string;
}

export function Sparkline({
  data,
  color = "#2563EB",
  width = 88,
  height = 32,
  fill = true,
  className,
}: SparklineProps) {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const pad = 3;

  const stepX = width / (data.length - 1);
  const points = data.map((v, i) => {
    const x = i * stepX;
    const y = pad + ((max - v) / range) * (height - pad * 2);
    return { x, y };
  });

  const line = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const last = points[points.length - 1];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={`overflow-visible ${className ?? ""}`}
      aria-hidden="true"
    >
      {fill && (
        // Aplat tres leger plutot qu'un degrade : la surface situe la courbe
        // sans attirer l'oeil. Il evite aussi l'identifiant de degrade, qui
        // etait le meme pour deux sparklines de meme couleur et de meme taille.
        <polygon
          points={`0,${height} ${line} ${width},${height}`}
          fill={color}
          fillOpacity={0.08}
        />
      )}
      <polyline
        points={line}
        fill="none"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last.x} cy={last.y} r={2.2} fill={color} />
    </svg>
  );
}
