import { useMemo } from "react";
import { apiFetch, toNumber } from "@/api/client";
import { useApiData, type ApiData } from "@/api/useApiData";
import {
  FINANCES_ANNEES,
  FINANCES_UEMOA,
  type FinancesPays,
} from "@/data/financesUemoa";

/* =========================================================================
 * Les finances publiques de l'UEMOA, relues en base.
 *
 * Source : les 31 bulletins trimestriels d'UMOA-Titres, lus par
 * `scripts/lire-bulletins.py` et injectes sous `provider = "UMOA-TITRES"`.
 * Recettes, depenses et solde en % du PIB n'existent **dans aucune autre
 * source** de cette base : EDEN ne publie que le solde en FCFA.
 *
 * Pourquoi `dataset = "BULLETIN"` et pas le provider seul
 * -------------------------------------------------------
 * Les bulletins impriment aussi 2025 et 2026 avec une asterisque : des
 * projections. Elles sont en base sous `dataset = "BULLETIN-PROJ"`, parce
 * que la table n'a **aucune colonne** pour dire qu'une valeur est prevue.
 * Demander `dataset=BULLETIN` est donc ce qui garantit qu'aucune prevision
 * n'entre dans la serie historique — le filtre est la separation, il n'est
 * pas une optimisation.
 *
 * Le millesime, refait a la lecture
 * ---------------------------------
 * Un couple (pays, annee) figure dans jusqu'a seize bulletins, et 475 de ces
 * couples ne portent pas la meme valeur d'un bulletin a l'autre : ce sont
 * des revisions. L'injecteur a deja reduit au bulletin le plus recent, donc
 * la base ne porte qu'une valeur par couple — mais rien dans la table ne
 * l'garantit, puisque sa cle d'unicite inclut le `seriesCode` et que deux
 * `seriesCode` differents pourraient porter la meme grandeur. On reduit donc
 * aussi ici, et c'est bon marche.
 * ========================================================================= */

const PROVIDER = "UMOA-TITRES";
const DATASET = "BULLETIN";

/** `BUL-<PAYS>-<INDICATEUR>-A`, tel que l'injecteur l'ecrit. */
const INDICATEURS = {
  recettes: "RECETTES_ET_DONS",
  depenses: "DEPENSES",
  solde: "SOLDE_BUDGETAIRE",
  pctPib: "SOLDE_BUDGETAIRE_PCT_PIB",
} as const;

interface WireObservation {
  seriesCode: string;
  period: string;
  value: unknown;
}

async function fetchFinances(): Promise<WireObservation[]> {
  const body = await apiFetch<WireObservation[] | { data?: WireObservation[] }>(
    "/uemoa/indicators",
    { query: { provider: PROVIDER, dataset: DATASET } }
  );
  return Array.isArray(body) ? body : (body.data ?? []);
}

export interface FinancesUemoa {
  pays: FinancesPays[];
  /** Les annees couvertes, dans l'ordre. */
  annees: string[];
}

const REPLI: FinancesUemoa = {
  pays: [...FINANCES_UEMOA],
  annees: [...FINANCES_ANNEES],
};

/** L'ordre de l'Union, agregat en dernier. */
const ORDRE = ["BEN", "BFA", "CIV", "GNB", "MLI", "NER", "SEN", "TGO", "UMOA"];

/** Le nom d'affichage vient du repli : la base ne porte pas de libelle pays. */
const NOMS = new Map(FINANCES_UEMOA.map((p) => [p.code, p.nom]));

/**
 * Les finances publiques des huit Etats et de l'Union.
 *
 * Le repli est le **plancher**, jamais une alternative : pendant le
 * chargement, hors ligne ou sur une route qui repond mal, la carte montre
 * les memes chiffres. `sourceAttr` dit lequel des deux est a l'ecran.
 */
export function useFinancesUemoa(): ApiData<FinancesUemoa> {
  const brut = useApiData(["bulletins", "finances", DATASET], fetchFinances, []);

  const data = useMemo<FinancesUemoa>(() => {
    const lignes = brut.data;
    // `useApiData` ne protege pas du tableau vide : `[]` est defini, donc il
    // deviendrait la donnee avec `fromApi: true` et la carte se viderait
    // sans rien dire. Longueur nulle vaut absence.
    if (!brut.fromApi || lignes.length === 0) return REPLI;

    // code pays -> indicateur -> annee -> valeur
    const par = new Map<string, Map<string, Map<string, number>>>();
    const annees = new Set<string>();

    for (const o of lignes) {
      const m = /^BUL-([A-Z]+)-(.+)-A$/.exec(o.seriesCode ?? "");
      if (!m) continue;
      // Les series mensuelles et trimestrielles du meme jeu ne nous
      // concernent pas : seules les annuelles portent le TOFE.
      if (!/^\d{4}$/.test(o.period)) continue;
      const v = toNumber(o.value);
      if (v === null) continue;
      const [, pays, indicateur] = m;
      if (!par.has(pays)) par.set(pays, new Map());
      const parInd = par.get(pays)!;
      if (!parInd.has(indicateur)) parInd.set(indicateur, new Map());
      parInd.get(indicateur)!.set(o.period, v);
      if (indicateur === INDICATEURS.pctPib) annees.add(o.period);
    }

    // Un `Set` ne se deplie pas sous la cible TypeScript du depot : on le
    // parcourt plutot que de l'etaler. Meme contrainte que `Map.values()`
    // dans `api/bceao.ts`.
    const triees: string[] = [];
    annees.forEach((a) => triees.push(a));
    triees.sort();
    if (triees.length === 0) return REPLI;

    const pays: FinancesPays[] = [];
    for (const code of ORDRE) {
      const parInd = par.get(code);
      if (!parInd) continue;
      const pct = parInd.get(INDICATEURS.pctPib);
      if (!pct || pct.size === 0) continue;
      const serie = triees
        .filter((a) => pct.has(a))
        .map((a) => pct.get(a)!);
      const derniere = triees.filter((a) => pct.has(a)).at(-1)!;
      const lire = (ind: string) => parInd.get(ind)?.get(derniere) ?? null;
      pays.push({
        code,
        nom: NOMS.get(code) ?? code,
        recettes: lire(INDICATEURS.recettes),
        depenses: lire(INDICATEURS.depenses),
        solde: lire(INDICATEURS.solde),
        soldePctPib: serie,
      });
    }
    if (pays.length === 0) return REPLI;

    return { pays, annees: triees };
  }, [brut.data, brut.fromApi]);

  return { ...brut, data };
}
