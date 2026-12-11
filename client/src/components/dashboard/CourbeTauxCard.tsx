import { useMemo, useState } from "react";
import { Line } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  type TooltipItem,
} from "chart.js";
import "@/lib/chartMotion";
import { Flag } from "@/components/Flag";
import { SectionCard } from "@/components/common/SectionCard";
import { MentionMesuree } from "@/components/common/MentionMesuree";
import {
  COURBE_ARRETE,
  COURBE_COMPARAISON,
  COURBE_PAYS,
  NOM_PAYS,
  courbeDe,
} from "@/data/courbesUmoa";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend);

/* =========================================================================
 * La courbe des taux souverains de l'UMOA — les deux taux, cote a cote.
 *
 * C'est le **seul bloc de donnees de marche mesurees** du produit : 122
 * points releves dans les classeurs publies par UMOA-Titres, contre des
 * fixtures de maquette partout ailleurs sur cette page. D'ou l'etiquette
 * explicite en pied de carte — un chiffre mesure et un chiffre invente ne
 * doivent jamais se cotoyer sans qu'on puisse les distinguer.
 *
 * Les deux taux sont traces tous les deux, sur demande du proprietaire du
 * produit : c'est ainsi qu'UMOA-Titres les publie, et l'un ne se deduit pas
 * de l'autre. Le lissage ajuste la courbe, il ne la remplace pas.
 *
 * L'axe des abscisses est la **maturite**, pas le temps : ce graphique est
 * une structure par terme, pas une serie temporelle. C'est pourquoi il n'est
 * pas construit sur `TimeSeriesChart`, qui trace une serie unique sur des
 * dates. Les points sont ordonnes par `mois` et non par le libelle, sans quoi
 * « 1 an » se placerait entre « 1 mois » et « 20 ans » par ordre alphabetique.
 * ========================================================================= */

/** Bleu pour la courbe ajustee, ambre pour la brute. Lisibles sur les deux themes. */
const COULEUR_LISSAGE = "rgb(37, 99, 235)";
const COULEUR_ZERO = "rgb(217, 119, 6)";

/** Nombre a la francaise : virgule decimale, vrai signe moins. */
const fr = (v: number, decimales: number) =>
  v.toFixed(decimales).replace(".", ",").replace("-", "\u2212");

/** 5.1234 -> « 5,12 % », avec une espace insecable avant le signe. */
const taux = (v: number) => `${fr(v, 2)}\u00a0%`;

/** Variation en points de base : « +12 pb », « −5 pb », et « 0 pb » sans
 *  signe. L'entier est la regle, mais une decimale reste lisible. */
const variation = (pb: number) =>
  pb === 0
    ? "0\u00a0pb"
    : `${pb > 0 ? "+" : ""}${fr(pb, Number.isInteger(pb) ? 0 : 1)}\u00a0pb`;

const jour = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

export function CourbeTauxCard() {
  const [pays, setPays] = useState<string>(
    COURBE_PAYS.includes("CIV") ? "CIV" : COURBE_PAYS[0]
  );

  const points = useMemo(() => courbeDe(pays), [pays]);

  const donnees = useMemo(
    () => ({
      labels: points.map((p) => p.maturite),
      datasets: [
        {
          label: "Taux après lissage",
          data: points.map((p) => p.apresLissage),
          borderColor: COULEUR_LISSAGE,
          backgroundColor: COULEUR_LISSAGE,
          borderWidth: 2,
          pointRadius: 3,
          tension: 0.25,
        },
        {
          label: "Taux zéro coupon",
          data: points.map((p) => p.zeroCoupon),
          borderColor: COULEUR_ZERO,
          backgroundColor: COULEUR_ZERO,
          borderWidth: 2,
          borderDash: [5, 4],
          pointRadius: 3,
          tension: 0.25,
        },
      ],
    }),
    [points]
  );

  const options = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index" as const, intersect: false },
      plugins: {
        legend: {
          position: "top" as const,
          align: "end" as const,
          labels: { boxWidth: 14, usePointStyle: true, font: { size: 11 } },
        },
        tooltip: {
          callbacks: {
            // `parsed.y` est declare nullable par Chart.js : un point absent
            // existe dans ses types, meme si la fixture n'en contient pas.
            label: (ctx: TooltipItem<"line">) =>
              ctx.parsed.y === null
                ? `${ctx.dataset.label} : —`
                : `${ctx.dataset.label} : ${taux(ctx.parsed.y)}`,
          },
        },
      },
      scales: {
        x: {
          title: { display: true, text: "Maturité", font: { size: 11 } },
          grid: { display: false },
          ticks: { font: { size: 10 }, maxRotation: 45, minRotation: 0 },
        },
        y: {
          // Pas de `beginAtZero` : une courbe souveraine vit entre 2 % et
          // 10 %, et partir de zero ecraserait toute sa forme.
          ticks: {
            font: { size: 10 },
            callback: (v: string | number) => `${fr(Number(v), 1)}\u00a0%`,
          },
          grid: { color: "rgba(100, 116, 139, 0.18)" },
        },
      },
    }),
    []
  );

  return (
    <SectionCard
      title="Courbe des taux souverains · UMOA-Titres"
      subtitle={`Arrêté du ${jour(COURBE_ARRETE)} · variation depuis le ${jour(
        COURBE_COMPARAISON
      )}`}
    >
      {/* Les huit Etats de l'Union. Tous n'emettent pas sur les memes termes :
          la Cote d'Ivoire va jusqu'a 20 ans, la Guinee-Bissau s'arrete bien
          avant, et la courbe se raccourcit donc d'elle-meme. */}
      <div className="mb-4 flex flex-wrap gap-1.5">
        {COURBE_PAYS.map((code) => (
          <button
            key={code}
            onClick={() => setPays(code)}
            aria-pressed={code === pays}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
              code === pays
                ? "border-primary bg-primary/10 text-primary"
                : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
            }`}
          >
            <Flag code={code} size={13} />
            {NOM_PAYS[code] ?? code}
          </button>
        ))}
      </div>

      <div className="h-72" data-courbe={pays} data-points={points.length}>
        <Line data={donnees} options={options} />
      </div>

      {/* Le detail chiffre : un graphique se lit, un tableau se verifie. */}
      <div className="tableau-long mt-4">
        <table className="w-full text-sm">
          <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="th-collant py-2 pr-3 font-medium">Maturité</th>
              <th className="th-collant py-2 pr-3 text-right font-medium">Après lissage</th>
              <th className="th-collant py-2 pr-3 text-right font-medium">Zéro coupon</th>
              {/* `pr-2` : la barre de defilement du tableau se pose par-dessus
                  le contenu au telephone ; sans marge, elle masque « pb ». */}
              <th className="th-collant py-2 pr-2 text-right font-medium">Var. hebdo.</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p) => (
              <tr key={p.mois} className="border-b border-border/50 last:border-0">
                <td className="py-1.5 pr-3 text-foreground">{p.maturite}</td>
                <td className="whitespace-nowrap py-1.5 pr-3 text-right font-mono tabular-nums text-foreground">
                  {taux(p.apresLissage)}
                </td>
                <td className="whitespace-nowrap py-1.5 pr-3 text-right font-mono tabular-nums text-muted-foreground">
                  {taux(p.zeroCoupon)}
                </td>
                <td
                  className={`whitespace-nowrap py-1.5 pr-2 text-right font-mono tabular-nums ${
                    p.varBps > 0
                      ? "text-red-600 dark:text-red-400"
                      : p.varBps < 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-muted-foreground"
                  }`}
                >
                  {/* Un taux qui monte renchérit la dette de l'Etat : la
                      hausse est donc en rouge, l'inverse d'un cours d'action.
                      Et « 0 » reste « 0 », sans signe : un point immobile
                      n'est ni une hausse ni une baisse. « pb » : point de
                      base, l'abreviation francaise de « bps ». */}
                  {variation(p.varBps)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <MentionMesuree>
        Données réelles, lues dans les classeurs publiés par UMOA-Titres,
        contrairement aux autres blocs de cette page, qui restent des données
        de maquette. Une variation de 0 pb (point de base, soit 0,01 %) signifie que le taux n’a pas bougé
        sur la semaine, ce qui est fréquent sur les maturités peu traitées.
      </MentionMesuree>
    </SectionCard>
  );
}
