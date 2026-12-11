import { Heatmap } from "@/components/common/Heatmap";
import { useI18n } from "@/lib/i18n";
import { nomRegion } from "@/lib/libelles";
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
 *
 * Refonte du 2026-12-11 : des intitules de colonnes d'un mot (« Budget »
 * plutot que « Soutenabilité budgétaire »), pour que les six colonnes
 * tiennent dans un telephone sans defiler. Regions et legende en francais.
 */

const COLUMNS = [
  { key: "overall", label: "Global" },
  { key: "growth", label: "Croissance" },
  { key: "inflation", label: "Inflation" },
  { key: "external", label: "Extérieur" },
  { key: "fiscal", label: "Budget" },
  { key: "policy", label: "Monnaie" },
] as const;

/** Les cinq paliers de la legende, du moins risque au plus risque. */
const LEGEND = [
  { label: "0–20 très faible", className: "bg-emerald-500/80" },
  { label: "21–40 faible", className: "bg-emerald-400/40" },
  { label: "41–60 modéré", className: "bg-amber-400/45" },
  { label: "61–80 élevé", className: "bg-orange-500/55" },
  { label: "81–100 très élevé", className: "bg-red-500/85" },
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
      className="card-surface flex flex-col p-4 sm:p-5 lg:col-span-3"
      {...sourceAttr(matrice.fromApi)}
    >
      <div className="mb-4">
        <h2 className="text-base font-semibold text-foreground">{t("matrix.title")}</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Risque de 0 à 100 par région et par axe : plus le chiffre est bas, mieux c&apos;est
        </p>
      </div>

      <Heatmap
        columns={COLUMNS.map((c) => c.label)}
        rows={matrice.data.map((row) => ({
          label: nomRegion(row.region),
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
        // Au telephone, sept colonnes ne tiennent pas : on resserre les cases et
        // on masque « Global », deja donne region par region dans la Vue
        // regionale juste au-dessus. Retouche locale plutot que dans `Heatmap`,
        // partage avec Comparer et Tendances qui, eux, ont la place.
        className="max-sm:[&_table]:[border-spacing:2px] max-sm:[&_td>div]:px-1 max-sm:[&_th]:px-0.5 max-sm:[&_tr>*:nth-child(2)]:hidden"
      />
    </div>
  );
}
