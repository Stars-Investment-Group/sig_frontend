import { Flag } from "@/components/Flag";
import { SectionCard, SubHeading } from "@/components/common/SectionCard";
import { Sparkline } from "@/components/dashboard/Sparkline";
import { useTauxUmoa } from "@/api/taux";
import { sourceAttr } from "@/api/useApiData";
import { cn } from "@/lib/utils";
import { MentionMesuree } from "@/components/common/MentionMesuree";

/* =========================================================================
 * Taux directeurs et marche monetaire de l'UMOA — donnees mesurees.
 *
 * Le troisieme bloc mesure du produit, apres la courbe UMOA-Titres sur
 * Marches et l'inflation sur Indicateurs. Le reste de cet ecran est une
 * fixture de maquette, d'ou l'etiquette en pied : un chiffre mesure et un
 * chiffre invente ne doivent jamais se cotoyer sans qu'on puisse les
 * distinguer.
 *
 * Deux tableaux, parce que les deux natures de taux ne se lisent pas pareil
 * ---------------------------------------------------------------------------
 * Un **taux directeur** est decide : on montre son niveau et la date ou il a
 * ete fixe, plus la variation depuis le palier precedent. Une courbe n'y
 * apprendrait rien, ce sont des marches d'escalier.
 *
 * Un **taux de marche** bouge chaque semaine : on montre sa derniere valeur
 * et sa courbe. C'est sa variation qui est l'information.
 *
 * Ce que la carte ne pretend pas montrer
 * --------------------------------------
 * **Le taux directeur annonce de la BCEAO.** Il n'est pas dans la source.
 * La ligne de l'Union est le **guichet de pret marginal**, nomme comme tel :
 * les banques ne peuvent pas soumissionner au-dela, donc le taux maximum de
 * soumission est ce guichet. Ecrire « taux directeur BCEAO » au-dessus de
 * 5,00 % serait faux, et personne ne s'en apercevrait.
 * ========================================================================= */

/** « 2026-09-16 » -> « 16 sept. 2026 » ; « 2026-W11 » -> « sem. 11 de 2026 ». */
function quand(periode: string): string {
  const semaine = /^(\d{4})-W(\d{2})$/.exec(periode);
  if (semaine) return `sem. ${Number(semaine[2])} de ${semaine[1]}`;
  const jour = /^(\d{4})-(\d{2})-(\d{2})$/.exec(periode);
  if (!jour) return periode;
  const d = new Date(Number(jour[1]), Number(jour[2]) - 1, Number(jour[3]));
  return d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const pourcent = (v: number) => `${v.toFixed(2).replace(".", ",")} %`;

/** La variation entre les deux derniers paliers, en points de base. */
function variation(paliers: readonly { valeur: number }[]) {
  if (paliers.length < 2) return null;
  const bps = Math.round((paliers[paliers.length - 1].valeur -
    paliers[paliers.length - 2].valeur) * 100);
  if (bps === 0) return null;
  return {
    texte: `${bps > 0 ? "+" : ""}${bps} pb`,
    hausse: bps > 0,
  };
}

export function TauxUmoaCard() {
  const { data, fromApi } = useTauxUmoa();
  const { directeurs, marche, arreteMarche } = data;

  return (
    <SectionCard
      title="Taux directeurs et marché monétaire"
      subtitle={`Source BCEAO · marché de l'Union arrêté à la ${quand(arreteMarche)}`}
      {...sourceAttr(fromApi)}
    >
      <SubHeading className="mb-2">Taux décidés</SubHeading>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="th-collant py-2 pr-3 font-medium">Banque centrale</th>
              <th className="th-collant py-2 pr-3 text-right font-medium">Niveau</th>
              <th className="th-collant py-2 pr-3 text-right font-medium">
                Dernier mouvement
              </th>
              <th className="th-collant py-2 pr-3 font-medium">Fixé le</th>
            </tr>
          </thead>
          <tbody>
            {directeurs.map((d) => {
              const dernier = d.paliers[d.paliers.length - 1];
              const v = variation(d.paliers);
              return (
                <tr key={d.code} className="border-b border-border/50 last:border-0">
                  <td className="py-1.5 pr-3">
                    <span className="flex items-center gap-2 text-foreground">
                      {d.drapeau && <Flag code={d.drapeau} size={13} />}
                      {d.nom}
                    </span>
                  </td>
                  <td className="py-1.5 pr-3 text-right font-mono tabular-nums text-foreground">
                    {dernier ? pourcent(dernier.valeur) : "—"}
                  </td>
                  <td
                    className={cn(
                      "py-1.5 pr-3 text-right font-mono tabular-nums",
                      v === null
                        ? "text-muted-foreground"
                        : v.hausse
                          ? "text-red-600 dark:text-red-400"
                          : "text-emerald-600 dark:text-emerald-400"
                    )}
                  >
                    {v === null ? "—" : v.texte}
                  </td>
                  <td className="py-1.5 pr-3 text-muted-foreground">
                    {dernier ? quand(dernier.periode) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <SubHeading className="mb-2 mt-5">
        Marché monétaire de l’UMOA, hebdomadaire
      </SubHeading>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="th-collant py-2 pr-3 font-medium">Taux</th>
              <th className="th-collant py-2 pr-3 text-right font-medium">Dernier</th>
              <th className="th-collant py-2 pr-3 font-medium">
                {marche[0] ? `Depuis la ${quand(marche[0].debut)}` : "Évolution"}
              </th>
            </tr>
          </thead>
          <tbody>
            {marche.map((m) => {
              const dernier = m.serie[m.serie.length - 1];
              return (
                <tr key={m.code} className="border-b border-border/50 last:border-0">
                  <td className="py-1.5 pr-3 text-foreground">{m.nom}</td>
                  <td className="py-1.5 pr-3 text-right font-mono tabular-nums text-foreground">
                    {dernier === undefined ? "—" : pourcent(dernier)}
                  </td>
                  <td className="py-1.5 pr-0 sm:pr-3">
                    {/* Au telephone, une courbe de 130 px faisait deborder le
                        tableau de quelques pixels : il defilait de cote. */}
                    {m.serie.length > 1 && (
                      <>
                        <span className="sm:hidden">
                          <Sparkline data={m.serie} width={88} height={22} />
                        </span>
                        <span className="hidden sm:inline">
                          <Sparkline data={m.serie} width={130} height={22} />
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
        aux autres blocs de cette page. La ligne de l’Union est le{" "}
        <strong className="font-medium text-foreground">
          guichet de prêt marginal
        </strong>
        , pas le taux directeur annoncé : cette source porte le marché
        monétaire, pas la décision du Comité de politique monétaire.
      </MentionMesuree>
    </SectionCard>
  );
}
