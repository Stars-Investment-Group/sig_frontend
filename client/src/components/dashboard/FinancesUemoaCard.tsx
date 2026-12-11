import { Flag } from "@/components/Flag";
import { SectionCard } from "@/components/common/SectionCard";
import { Sparkline } from "@/components/dashboard/Sparkline";
import { useFinancesUemoa } from "@/api/finances";
import { sourceAttr } from "@/api/useApiData";
import { SEUIL_CONVERGENCE } from "@/data/financesUemoa";
import { cn } from "@/lib/utils";
import { MentionMesuree } from "@/components/common/MentionMesuree";

/* =========================================================================
 * Finances publiques de l'UEMOA — donnees mesurees.
 *
 * Les chiffres les mieux verifies du depot : trois controles independants,
 * tous passes — `recettes - depenses = solde` (111/111), `solde / PIB
 * nominal = solde en % du PIB` avec un PIB venant d'EDEN donc d'une autre
 * source (63/63), et le solde contre la serie EDEN `FP1043A0AP`, sans ecart
 * depuis 2021.
 *
 * Recettes, depenses et solde en % du PIB n'existent dans **aucune autre
 * source** de cette base. EDEN ne publie que le solde en FCFA.
 *
 * Le seuil de 3 % n'est pas decoratif
 * -----------------------------------
 * Le pacte de convergence de l'UEMOA plafonne le deficit a 3 % du PIB. La
 * couleur marque donc un engagement que les Etats ont pris entre eux, pas un
 * palier esthetique choisi par la carte.
 *
 * Deux chiffres qui vont surprendre, et qui sont justes
 * ----------------------------------------------------
 * Le Senegal affiche **-13,7 % du PIB** en 2024 : c'est le deficit apres
 * revelation des engagements dissimules, et les bulletins le portent. La
 * Guinee-Bissau est a -8,2 %. Une carte qui ecreterait ces valeurs
 * effacerait l'information la plus notable de la serie.
 *
 * Ce que la carte ne montre pas
 * -----------------------------
 * **2025 et 2026.** Les bulletins les impriment avec une asterisque : ce
 * sont des projections, rangees sous un `dataset` distinct en base. La carte
 * demande le jeu mesure, donc elles ne peuvent pas s'y glisser.
 * ========================================================================= */

/** Un solde est un deficit : plus il est negatif, plus il est grave. */
function couleur(v: number): string {
  if (v > 0) return "text-sky-600 dark:text-sky-400";
  if (v >= -SEUIL_CONVERGENCE) return "text-emerald-600 dark:text-emerald-400";
  if (v >= -2 * SEUIL_CONVERGENCE) return "text-amber-600 dark:text-amber-500";
  return "text-red-600 dark:text-red-400";
}

const pct = (v: number) =>
  `${v.toFixed(1).replace(".", ",").replace("-", "\u2212")}\u00a0%`;

/** Les milliards de FCFA, avec une espace fine pour les milliers. */
const milliards = (v: number | null) =>
  v === null
    ? "—"
    : Math.round(v).toLocaleString("fr-FR").replace(/ | /g, " ");

export function FinancesUemoaCard() {
  const { data, fromApi } = useFinancesUemoa();
  const { pays, annees } = data;
  const premiere = annees[0];
  const derniere = annees[annees.length - 1];

  return (
    <SectionCard
      title="Finances publiques de l'UEMOA"
      subtitle={`Solde budgétaire, ${premiere}–${derniere} · source UMOA-Titres`}
      {...sourceAttr(fromApi)}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="th-collant py-2 pr-3 font-medium">État</th>
              <th className="th-collant py-2 pr-3 text-right font-medium">
                Solde {derniere}
              </th>
              <th className="th-collant py-2 pr-3 font-medium">
                {premiere}–{derniere}
              </th>
              {/* Au téléphone, recettes et dépenses passent sous le nom de l'État. */}
              <th className="th-collant hidden py-2 pr-3 text-right font-medium sm:table-cell">
                Recettes
              </th>
              <th className="th-collant hidden py-2 pr-3 text-right font-medium sm:table-cell">
                Dépenses
              </th>
            </tr>
          </thead>
          <tbody>
            {pays.map((p) => {
              const dernier = p.soldePctPib[p.soldePctPib.length - 1];
              const union = p.code === "UMOA";
              return (
                <tr
                  key={p.code}
                  className={cn(
                    "border-b border-border/50 last:border-0",
                    // L'agregat n'est pas un Etat de plus : il resume les
                    // huit au-dessus, et se lit differemment.
                    union && "bg-muted/40 font-medium"
                  )}
                >
                  <td className="py-1.5 pr-3">
                    <span className="flex items-center gap-2 text-foreground">
                      {!union && <Flag code={p.code} size={13} />}
                      {p.nom}
                    </span>
                    <span className="block text-[11px] font-normal text-muted-foreground sm:hidden">
                      <span className="whitespace-nowrap">Recettes {milliards(p.recettes)}</span>
                      {" · "}
                      <span className="whitespace-nowrap">dépenses {milliards(p.depenses)} Md</span>
                    </span>
                  </td>
                  <td
                    className={cn(
                      "py-1.5 pr-3 text-right font-mono tabular-nums",
                      dernier === undefined
                        ? "text-muted-foreground"
                        : couleur(dernier)
                    )}
                  >
                    {dernier === undefined ? "—" : pct(dernier)}
                  </td>
                  <td className="py-1.5 pr-0 sm:pr-3">
                    {p.soldePctPib.length > 1 && (
                      <>
                        <span className="sm:hidden">
                          <Sparkline data={p.soldePctPib} width={64} height={20} />
                        </span>
                        <span className="hidden sm:inline">
                          <Sparkline data={p.soldePctPib} width={110} height={22} />
                        </span>
                      </>
                    )}
                  </td>
                  <td className="hidden py-1.5 pr-3 text-right font-mono tabular-nums text-muted-foreground sm:table-cell">
                    {milliards(p.recettes)}
                  </td>
                  <td className="hidden py-1.5 pr-3 text-right font-mono tabular-nums text-muted-foreground sm:table-cell">
                    {milliards(p.depenses)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <MentionMesuree>
        Données réelles des bulletins trimestriels d’UMOA-Titres,
        contrairement aux autres blocs de cette page. Le solde est en % du
        PIB, recettes et dépenses en milliards de FCFA. La couleur marque le{" "}
        <strong className="font-medium text-foreground">
          plafond de 3 % du pacte de convergence
        </strong>{" "}
        de l’UEMOA. Les années 2025 et 2026 existent en projection et sont
        volontairement exclues : une prévision n’est pas une observation.
      </MentionMesuree>
    </SectionCard>
  );
}
