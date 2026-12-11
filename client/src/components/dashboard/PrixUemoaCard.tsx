import { Flag } from "@/components/Flag";
import { SectionCard } from "@/components/common/SectionCard";
import { useInflationUemoa } from "@/api/bceao";
import { usePrixUemoa } from "@/api/prix";
import { sourceAttr } from "@/api/useApiData";
import { cn } from "@/lib/utils";
import { MentionMesuree } from "@/components/common/MentionMesuree";

/* =========================================================================
 * D'ou vient la hausse des prix — donnees mesurees.
 *
 * L'ecart entre l'inflation d'ensemble et la sous-jacente est l'information
 * de cette carte, et il n'est pas decoratif : il dit si la hausse des prix
 * va passer ou pas.
 *
 *   · ensemble 3,3 %, sous-jacente 1,3 % (le Mali en aout 2026) : un choc
 *     alimentaire et energetique. Il se resorbe de lui-meme.
 *   · ensemble 3,0 %, sous-jacente 3,0 % (le Burkina) : une inflation
 *     installee. Elle ne passera pas seule.
 *
 * Les deux appellent des decisions opposees, et l'inflation d'ensemble seule
 * ne permet pas de les distinguer. C'est pourquoi cette carte existe a cote
 * de celle qui donne l'ensemble, et non a sa place.
 *
 * Deux sources, deux requetes, zero duplication
 * ---------------------------------------------
 * L'ensemble vient de `useInflationUemoa` (`dataset = "EDEN"`), les trois
 * sous-indices de `usePrixUemoa` (`dataset = "EDEN-PRIX"`). L'ensemble n'est
 * pas recopie dans le second jeu : deux reponses pour une meme serie au meme
 * mois, et l'ecran en choisirait une au hasard. React Query garde la
 * premiere requete en cache, deja faite par la carte du dessus, donc
 * l'ecart ne coute rien.
 *
 * La provenance est celle du maillon faible : si l'un des deux jeux vient du
 * repli, la carte annonce `mock`. Afficher `api` parce que la moitie des
 * chiffres vient de l'API serait pire que de ne rien dire.
 * ========================================================================= */

/** Au-dela, l'ecart cesse d'etre du bruit de mesure. */
const SEUIL_ECART = 1;

function couleurEcart(v: number): string {
  if (v >= SEUIL_ECART) return "text-amber-600 dark:text-amber-500";
  if (v <= -SEUIL_ECART) return "text-sky-600 dark:text-sky-400";
  return "text-muted-foreground";
}

function couleurPrix(v: number): string {
  if (v < 0) return "text-sky-600 dark:text-sky-400";
  if (v > 3) return "text-red-600 dark:text-red-400";
  return "text-emerald-600 dark:text-emerald-400";
}

const pct = (v: number | null | undefined) =>
  v === null || v === undefined
    ? "—"
    : `${v.toFixed(1).replace(".", ",").replace("-", "\u2212")}\u00a0%`;

const mois = (iso: string) => {
  const [a, m] = iso.split("-");
  const d = new Date(Number(a), Number(m) - 1, 1);
  return d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
};

export function PrixUemoaCard() {
  const decoupage = usePrixUemoa();
  const ensemble = useInflationUemoa();

  const { pays, arrete } = decoupage.data;

  // L'ensemble, par entite : la derniere valeur de chaque serie.
  const parPays = new Map(
    ensemble.data.series.map((s) => [s.code, s.serie[s.serie.length - 1]])
  );

  return (
    <SectionCard
      title="D'où vient la hausse des prix"
      subtitle={`Décomposition de l'inflation, ${mois(arrete)} · source BCEAO`}
      {...sourceAttr(decoupage.fromApi && ensemble.fromApi)}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="th-collant py-2 pr-3 font-medium">État</th>
              <th className="th-collant py-2 pr-3 text-right font-medium">
                Ensemble
              </th>
              <th className="th-collant py-2 pr-3 text-right font-medium">
                <span className="whitespace-nowrap sm:hidden" title="Sous-jacente">Sous-j.</span>
                <span className="hidden sm:inline">Sous-jacente</span>
              </th>
              <th className="th-collant py-2 pr-3 text-right font-medium">Écart</th>
              {/* Au téléphone, ces deux colonnes passent sous le nom de l'État. */}
              <th className="th-collant hidden py-2 pr-3 text-right font-medium sm:table-cell">
                Alimentation
              </th>
              <th className="th-collant hidden py-2 pr-3 text-right font-medium sm:table-cell">
                Énergie
              </th>
            </tr>
          </thead>
          <tbody>
            {pays.map((p) => {
              const ens = parPays.get(p.code);
              const ecart =
                ens !== undefined && p.sousJacente !== null
                  ? ens - p.sousJacente
                  : null;
              const union = p.code === "UMOA";
              return (
                <tr
                  key={p.code}
                  className={cn(
                    "border-b border-border/50 last:border-0",
                    union && "bg-muted/40 font-medium"
                  )}
                >
                  <td className="py-1.5 pr-3">
                    <span className="flex items-center gap-2 text-foreground">
                      {!union && <Flag code={p.code} size={13} />}
                      {p.nom}
                    </span>
                    <span className="block text-[11px] font-normal text-muted-foreground sm:hidden">
                      <span className="whitespace-nowrap">Alim. {pct(p.alimentation)}</span>
                      {" · "}
                      <span className="whitespace-nowrap">Énergie {pct(p.energie)}</span>
                    </span>
                  </td>
                  <td
                    className={cn(
                      "py-1.5 pr-3 text-right font-mono tabular-nums",
                      ens === undefined ? "text-muted-foreground" : couleurPrix(ens)
                    )}
                  >
                    {pct(ens)}
                  </td>
                  <td
                    className={cn(
                      "py-1.5 pr-3 text-right font-mono tabular-nums",
                      p.sousJacente === null
                        ? "text-muted-foreground"
                        : couleurPrix(p.sousJacente)
                    )}
                  >
                    {pct(p.sousJacente)}
                  </td>
                  <td
                    className={cn(
                      "py-1.5 pr-3 text-right font-mono tabular-nums",
                      ecart === null ? "text-muted-foreground" : couleurEcart(ecart)
                    )}
                  >
                    {/* Un ecart de -0,04 arrondi a un decimal donne « -0,0 »,
                        qui a l'air d'une anomalie. En deca du dixieme les
                        deux mesures sont confondues : on ecrit zero. */}
                    {ecart === null
                      ? "—"
                      : Math.abs(ecart) < 0.05
                        ? "0,0"
                        : `${ecart > 0 ? "+" : "\u2212"}${Math.abs(ecart).toFixed(1).replace(".", ",")}`}
                  </td>
                  <td className="hidden py-1.5 pr-3 text-right font-mono tabular-nums text-muted-foreground sm:table-cell">
                    {pct(p.alimentation)}
                  </td>
                  <td className="hidden py-1.5 pr-3 text-right font-mono tabular-nums text-muted-foreground sm:table-cell">
                    {pct(p.energie)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <MentionMesuree>
        Données réelles de la BCEAO, par son portail EDEN. L’écart se lit :{" "}
        <strong className="font-medium text-foreground">positif</strong>, la
        hausse vient de l’alimentation ou de l’énergie et se résorbera ;{" "}
        <strong className="font-medium text-foreground">proche de zéro</strong>,
        l’inflation est installée et ne passera pas seule. La sous-jacente
        exclut les produits frais et l’énergie.
      </MentionMesuree>
    </SectionCard>
  );
}
