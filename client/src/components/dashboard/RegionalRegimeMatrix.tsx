import { Heatmap } from "@/components/common/Heatmap";
import { useI18n } from "@/lib/i18n";
import { useRegimeMatrix, useRegionSnapshots } from "@/api/regions";
import { sourceAttr } from "@/api/useApiData";

/**
 * Regional Regime Matrix (Risk Score) — planche P1.
 *
 * La maquette affiche des **scores chiffres** dans des cellules colorees, pas
 * des pastilles : l'ecart entre 42 et 55 se lit, ce qu'une pastille orange
 * contre une rouge ne donnait pas. Six colonnes, contre trois auparavant.
 *
 * L'echelle est un risque : `polarity="lowerBetter"`, sans quoi la region la
 * plus risquee ressortirait en vert.
 */

const COLUMNS = [
  { key: "overall", label: "Overall" },
  { key: "growth", label: "Dynamique de croissance" },
  { key: "inflation", label: "Perspective d’inflation" },
  { key: "external", label: "Balance externe" },
  { key: "fiscal", label: "Soutenabilité budgétaire" },
  { key: "policy", label: "Orientation monétaire" },
] as const;

/** Les cinq paliers de la legende, du moins risque au plus risque. */
const LEGEND = [
  { label: "0-20 Very Low", className: "bg-emerald-500/80" },
  { label: "21-40 Low", className: "bg-emerald-400/40" },
  { label: "41-60 Moderate", className: "bg-amber-400/45" },
  { label: "61-80 High", className: "bg-orange-500/55" },
  { label: "81-100 Very High", className: "bg-red-500/85" },
];

export function RegionalRegimeMatrix() {
  const { t } = useI18n();
  // La matrice reprend les regions du tableau voisin, et son score
  // d'ensemble : deux risques differents pour la meme region se verraient.
  //
  // Le bloc est **mixte** : `overall` vient de l'API, les cinq colonnes du
  // repli, faute d'une carte de chaleur regionale joignable (voir
  // `api/regions.ts`). `data-source` reste donc a `mock` — pour un bloc mixte,
  // c'est l'erreur prudente : mieux vaut ne rien promettre que promettre a
  // tort que tout vient du backend.
  const regions = useRegionSnapshots();
  const matrice = useRegimeMatrix(regions.data);

  return (
    <div
      className="card-surface flex flex-col p-5 lg:col-span-3"
      {...sourceAttr(matrice.fromApi)}
    >
      <div className="mb-4">
        <h2 className="text-base font-semibold text-foreground">{t("matrix.title")}</h2>
        <p className="text-xs text-muted-foreground">
          Score de risque 0-100 par région — une valeur basse est favorable
        </p>
      </div>

      <Heatmap
        columns={COLUMNS.map((c) => c.label)}
        rows={matrice.data.map((row) => ({
          label: row.region,
          values: COLUMNS.map((c) => row[c.key]),
        }))}
        scale="sequential"
        min={0}
        max={100}
        polarity="lowerBetter"
        palette="risk"
        rowHeader="Région"
        format={(v) => String(Math.round(v))}
        legend={LEGEND}
      />
    </div>
  );
}
