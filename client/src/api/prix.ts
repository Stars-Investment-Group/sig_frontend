import { useMemo } from "react";
import { apiFetch, toNumber } from "@/api/client";
import { useApiData, type ApiData } from "@/api/useApiData";
import { PRIX_ARRETE, PRIX_UEMOA, type PrixPays } from "@/data/prixUemoa";

/* =========================================================================
 * La decomposition de l'inflation, relue en base.
 *
 * Source : les sous-indices de prix du portail EDEN, injectes sous
 * `dataset = "EDEN-PRIX"`. Ils sont **hors du cadrage** des 22 codes que
 * `lire-eden.py` retient, donc ecartes jusqu'au 2026-11-29 — et
 * `core_inflation` a ete declaree « absente » du depot pendant une semaine
 * alors que `SR3145M0BP` est litteralement « evolution annuelle de l'indice
 * des prix hors produits frais et energie ».
 *
 * Ce module ne rend **pas** l'inflation d'ensemble
 * -----------------------------------------------
 * Elle est deja en base sous `dataset = "EDEN"` et lue par `api/bceao.ts`.
 * L'ecrire une seconde fois ici donnerait deux reponses pour la meme serie
 * au meme mois, et l'ecran en choisirait une au hasard — le piege que le
 * recoupement DBnomics/EDEN a mis au jour. La carte appelle les deux hooks ;
 * React Query garde la requete d'ensemble en cache, donc le decoupage ne
 * coute aucun aller-retour de plus pour elle.
 * ========================================================================= */

const PROVIDER = "BCEAO-EDEN";
const DATASET = "EDEN-PRIX";

/** Suffixe EDEN -> champ. Les trois sous-indices, et eux seuls. */
const CHAMPS: Record<string, "sousJacente" | "alimentation" | "energie"> = {
  SR3145M0BP: "sousJacente",
  SR3060M0BP: "alimentation",
  SR3144M0BP: "energie",
};

/** Le prefixe d'un code de serie est la lettre du pays, triplee. */
const PAYS_PAR_PREFIXE: Record<string, string> = {
  AAA: "CIV", BBB: "BEN", CCC: "BFA", DDD: "MLI", HHH: "NER",
  KKK: "SEN", SSS: "GNB", TTT: "TGO", ZZZ: "UMOA",
};

const ORDRE = ["BEN", "BFA", "CIV", "GNB", "MLI", "NER", "SEN", "TGO", "UMOA"];

/** Le nom d'affichage vient du repli : la base ne porte pas de libelle pays. */
const NOMS = new Map(PRIX_UEMOA.map((p) => [p.code, p.nom]));

interface WireObservation {
  seriesCode: string;
  period: string;
  value: unknown;
}

async function fetchPrix(): Promise<WireObservation[]> {
  const body = await apiFetch<WireObservation[] | { data?: WireObservation[] }>(
    "/uemoa/indicators",
    { query: { provider: PROVIDER, dataset: DATASET } }
  );
  return Array.isArray(body) ? body : (body.data ?? []);
}

export interface PrixUemoa {
  pays: PrixPays[];
  /** Mois du dernier point, au format ISO. */
  arrete: string;
}

const REPLI: PrixUemoa = { pays: [...PRIX_UEMOA], arrete: PRIX_ARRETE };

export function usePrixUemoa(): ApiData<PrixUemoa> {
  const brut = useApiData(["bceao", "prix", DATASET], fetchPrix, []);

  const data = useMemo<PrixUemoa>(() => {
    const lignes = brut.data;
    // `useApiData` ne protege pas du tableau vide : `[]` est defini, donc il
    // deviendrait la donnee avec `fromApi: true` et la carte se viderait
    // sans rien dire. Longueur nulle vaut absence.
    if (!brut.fromApi || lignes.length === 0) return REPLI;

    // pays -> champ -> {periode, valeur} le plus recent
    const par = new Map<string, Map<string, { periode: string; valeur: number }>>();
    let arrete = "";

    for (const o of lignes) {
      const code = o.seriesCode ?? "";
      const champ = CHAMPS[code.slice(3)];
      const pays = PAYS_PAR_PREFIXE[code.slice(0, 3)];
      if (!champ || !pays) continue;
      const v = toNumber(o.value);
      if (v === null) continue;
      if (!par.has(pays)) par.set(pays, new Map());
      const courant = par.get(pays)!.get(champ);
      if (!courant || o.period > courant.periode) {
        par.get(pays)!.set(champ, { periode: o.period, valeur: v });
      }
      if (o.period > arrete) arrete = o.period;
    }

    if (par.size === 0) return REPLI;

    const pays: PrixPays[] = [];
    for (const code of ORDRE) {
      const champs = par.get(code);
      if (!champs) continue;
      // Une serie arretee un mois plus tot rend `null` plutot que sa valeur
      // de l'avant-dernier mois : presenter un chiffre ancien comme le
      // dernier connu est pire qu'un tiret.
      const lire = (c: string) => {
        const x = champs.get(c);
        return x && x.periode === arrete ? x.valeur : null;
      };
      pays.push({
        code,
        nom: NOMS.get(code) ?? code,
        sousJacente: lire("sousJacente"),
        alimentation: lire("alimentation"),
        energie: lire("energie"),
      });
    }
    if (pays.length === 0) return REPLI;

    return { pays, arrete: arrete || PRIX_ARRETE };
  }, [brut.data, brut.fromApi]);

  return { ...brut, data };
}
