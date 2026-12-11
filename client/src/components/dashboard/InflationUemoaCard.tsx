import { Flag } from "@/components/Flag";
import { SectionCard } from "@/components/common/SectionCard";
import { Sparkline } from "@/components/dashboard/Sparkline";
import { useInflationUemoa } from "@/api/bceao";
import { sourceAttr } from "@/api/useApiData";
import { cn } from "@/lib/utils";
import { MentionMesuree } from "@/components/common/MentionMesuree";

/* =========================================================================
 * L'inflation de l'UEMOA, telle que la BCEAO la publie.
 *
 * Le second bloc de donnees mesurees du produit, apres la courbe des taux.
 * Tout le reste de cet ecran est une fixture de maquette, d'ou l'etiquette
 * en pied : un chiffre mesure et un chiffre invente ne doivent jamais se
 * cotoyer sans qu'on puisse les distinguer.
 *
 * Ce que la serie dit, et ce qu'elle ne dit pas
 * ---------------------------------------------
 * C'est le **glissement annuel** — la variation des prix sur douze mois,
 * pas la moyenne de l'annee. Les deux repondent a des questions
 * differentes et ne se comparent pas : la moyenne annuelle lisse, le
 * glissement montre ou l'on en est ce mois-ci. EDEN publie le glissement
 * a frequence mensuelle, ce qui tranche une question restee ouverte dans
 * `docs/CORRESPONDANCE_BCEAO_EDEN.md`.
 *
 * Une inflation **negative** n'est pas une anomalie d'affichage : le
 * Burkina et la Guinee-Bissau sont passes en deflation en 2025-2026, et
 * la serie le montre. Une carte qui ecreterait a zero effacerait
 * precisement l'information la plus notable.
 * ========================================================================= */

/** Au-dela, la hausse des prix cesse d'etre ordinaire. */
const SEUIL_CIBLE = 3;

function couleur(v: number): string {
  if (v < 0) return "text-sky-600 dark:text-sky-400";
  if (v > SEUIL_CIBLE) return "text-red-600 dark:text-red-400";
  return "text-emerald-600 dark:text-emerald-400";
}

/** 1.3 -> « 1,3 % » : virgule, vrai signe moins, espace insécable. */
const pct = (v: number) =>
  `${v.toFixed(1).replace(".", ",").replace("-", "\u2212")}\u00a0%`;

const mois = (iso: string) => {
  const [a, m] = iso.split("-");
  const d = new Date(Number(a), Number(m) - 1, 1);
  return d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
};

export function InflationUemoaCard() {
  const { data, fromApi } = useInflationUemoa();
  const { series, arrete } = data;

  return (
    <SectionCard
      title="Inflation dans l'UEMOA"
      subtitle={`Glissement annuel, ${mois(arrete)} · source BCEAO`}
      {...sourceAttr(fromApi)}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="th-collant py-2 pr-3 font-medium">État</th>
              <th className="th-collant py-2 pr-3 text-right font-medium">
                Dernier
              </th>
              {/* Au téléphone, cette colonne passe sous la dernière valeur. */}
              <th className="th-collant hidden py-2 pr-3 text-right font-medium sm:table-cell">
                Il y a 12 mois
              </th>
              <th className="th-collant py-2 pr-3 font-medium">24 mois</th>
            </tr>
          </thead>
          <tbody>
            {series.map((s) => {
              const dernier = s.serie.at(-1);
              // Douze points en arriere, quand la serie est assez longue.
              const ancien =
                s.serie.length >= 13 ? s.serie.at(-13) : undefined;
              const union = s.code === "UMOA";
              return (
                <tr
                  key={s.code}
                  className={cn(
                    "border-b border-border/50 last:border-0",
                    // L'agregat n'est pas un Etat de plus : il resume les
                    // huit au-dessus, et se lit differemment.
                    union && "bg-muted/40 font-medium"
                  )}
                >
                  <td className="py-1.5 pr-3">
                    <span className="flex items-center gap-2 text-foreground">
                      {!union && <Flag code={s.code} size={13} />}
                      {s.nom}
                    </span>
                  </td>
                  <td
                    className={cn(
                      "py-1.5 pr-3 text-right font-mono tabular-nums",
                      dernier === undefined ? "text-muted-foreground" : couleur(dernier)
                    )}
                  >
                    <span className="whitespace-nowrap">
                      {dernier === undefined ? "—" : pct(dernier)}
                    </span>
                    {ancien !== undefined && (
                      <span className="block whitespace-nowrap font-sans text-[11px] font-normal text-muted-foreground sm:hidden">
                        il y a 1 an {pct(ancien)}
                      </span>
                    )}
                  </td>
                  <td className="hidden whitespace-nowrap py-1.5 pr-3 text-right font-mono tabular-nums text-muted-foreground sm:table-cell">
                    {ancien === undefined ? "—" : pct(ancien)}
                  </td>
                  <td className="py-1.5 pr-0 sm:pr-3">
                    {s.serie.length > 1 && (
                      <>
                        <span className="sm:hidden">
                          <Sparkline data={s.serie} width={64} height={20} />
                        </span>
                        <span className="hidden sm:inline">
                          <Sparkline data={s.serie} width={110} height={22} />
                        </span>
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <MentionMesuree>
        Données réelles de la BCEAO, par son portail EDEN · contrairement
        aux autres blocs de cette page. Une valeur négative est une baisse
        des prix, pas une erreur : plusieurs États de l’Union sont en
        déflation sur la période.
      </MentionMesuree>
    </SectionCard>
  );
}
