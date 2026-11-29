import { useMemo } from "react";
import { apiFetch, toNumber } from "@/api/client";
import { useApiData, type ApiData } from "@/api/useApiData";
import {
  INFLATION_ARRETE,
  INFLATION_MOIS,
  INFLATION_UEMOA,
  type SerieInflation,
} from "@/data/inflationUemoa";

/* =========================================================================
 * Les observations BCEAO d'`economic_indicators`, relues.
 *
 * La page qui les affichait a ete supprimee le 2026-11-21 sur instruction
 * du document d'acces, et avec elle `api/uemoa.ts`. Ce module n'est pas sa
 * resurrection : il ne rend pas une page BCEAO, il alimente un bloc
 * d'inflation dans l'ecran des indicateurs, ou la donnee a un sens pour
 * qui ne cherche pas la BCEAO.
 *
 * La regle de preseance, et pourquoi elle est serveur
 * ---------------------------------------------------
 * La table porte **deux sources** pour les memes grandeurs : les 4 991
 * observations de DBnomics, arretees a 2024, et les 5 159 d'EDEN, qui
 * vont a septembre 2026. Elles divergent sur 251 couples (serie, periode)
 * de plus de 0,5 % — ce sont des revisions, et les bulletins trimestriels
 * confirment EDEN sur les huit Etats.
 *
 * Lire la table sans choisir rendrait l'une ou l'autre au hasard. La
 * route accepte un filtre `provider`, donc le choix se fait **a la
 * requete** : on ne reduit pas cote client ce qu'on peut ne pas demander.
 *
 * Le cout d'une requete, assume
 * -----------------------------
 * `/uemoa/indicators` ne filtre que sur l'egalite stricte, et le code de
 * serie porte le pays dans son prefixe : `AAASR3072M0BP` pour la Cote
 * d'Ivoire, `KKK…` pour le Senegal. Il n'existe donc aucune requete qui
 * rende un indicateur pour les neuf entites.
 *
 * Entre neuf allers-retours — a 0,5 a 0,8 s le trajet depuis l'Afrique de
 * l'Ouest — et un seul qui rapporte tout le jeu EDEN, le second gagne,
 * et React Query le garde pour la session. C'est le meme arbitrage que
 * `/macro-data/latest` ailleurs dans ce dossier. Un filtre par liste de
 * codes cote backend le rendrait inutile ; il est demande.
 * ========================================================================= */

/** Le `provider` des lignes injectees depuis EDEN. */
const PROVIDER_EDEN = "BCEAO-EDEN";

/** Taux d'inflation en glissement annuel, frequence mensuelle. */
const SUFFIXE_INFLATION = "SR3072M0BP";

/** Le prefixe d'un code de serie est la lettre du pays, triplee. */
const PAYS_PAR_PREFIXE: Record<string, { code: string; nom: string }> = {
  AAA: { code: "CIV", nom: "Côte d'Ivoire" },
  BBB: { code: "BEN", nom: "Bénin" },
  CCC: { code: "BFA", nom: "Burkina Faso" },
  DDD: { code: "MLI", nom: "Mali" },
  HHH: { code: "NER", nom: "Niger" },
  KKK: { code: "SEN", nom: "Sénégal" },
  SSS: { code: "GNB", nom: "Guinée-Bissau" },
  TTT: { code: "TGO", nom: "Togo" },
  ZZZ: { code: "UMOA", nom: "UMOA (ensemble)" },
};

const ORDRE = ["BEN", "BFA", "CIV", "GNB", "MLI", "NER", "SEN", "TGO", "UMOA"];

interface WireObservation {
  provider: string;
  dataset: string;
  seriesCode: string;
  seriesName: string;
  country: string | null;
  period: string;
  value: unknown;
}

async function fetchEden(): Promise<WireObservation[]> {
  const body = await apiFetch<WireObservation[] | { data?: WireObservation[] }>(
    "/uemoa/indicators",
    { query: { provider: PROVIDER_EDEN } }
  );
  return Array.isArray(body) ? body : (body.data ?? []);
}

export interface InflationUemoa {
  /** Les séries, dans l'ordre de l'Union, agrégat en dernier. */
  series: SerieInflation[];
  /** Mois du dernier point, au format ISO. */
  arrete: string;
}

const REPLI: InflationUemoa = {
  series: [...INFLATION_UEMOA],
  arrete: INFLATION_ARRETE,
};

/**
 * L'inflation en glissement annuel des huit Etats et de l'Union.
 *
 * Le repli est le **plancher**, jamais une alternative : pendant le
 * chargement, hors ligne ou sur une route qui repond mal, la carte montre
 * les memes chiffres, simplement plus courts. `sourceAttr` dit lequel des
 * deux est a l'ecran.
 */
export function useInflationUemoa(): ApiData<InflationUemoa> {
  const brut = useApiData(["bceao", "inflation", PROVIDER_EDEN], fetchEden, []);

  const data = useMemo<InflationUemoa>(() => {
    const lignes = brut.data;
    // `useApiData` ne protege pas du tableau vide : `[]` est defini, donc
    // il deviendrait la donnee avec `fromApi: true` et la carte se
    // viderait sans rien dire. Longueur nulle vaut absence.
    if (!brut.fromApi || lignes.length === 0) return REPLI;

    const par = new Map<string, { nom: string; points: [string, number][] }>();
    for (const o of lignes) {
      const code = o.seriesCode ?? "";
      if (code.slice(3) !== SUFFIXE_INFLATION) continue;
      const pays = PAYS_PAR_PREFIXE[code.slice(0, 3)];
      if (!pays) continue;
      const v = toNumber(o.value);
      if (v === null) continue;
      if (!par.has(pays.code)) par.set(pays.code, { nom: pays.nom, points: [] });
      par.get(pays.code)!.points.push([o.period, v]);
    }

    if (par.size === 0) return REPLI;

    const series: SerieInflation[] = [];
    for (const code of ORDRE) {
      const e = par.get(code);
      if (!e) continue;
      e.points.sort((a, b) => a[0].localeCompare(b[0]));
      series.push({
        code,
        nom: e.nom,
        serie: e.points.slice(-INFLATION_MOIS).map(([, v]) => v),
      });
    }
    if (series.length === 0) return REPLI;

    // `Map.values()` ne se deplie pas sous la cible TypeScript du depot :
    // on parcourt la carte plutot que de l'etaler.
    let arrete = "";
    par.forEach((e) => {
      for (const [periode] of e.points) {
        if (periode > arrete) arrete = periode;
      }
    });

    return { series, arrete: arrete || INFLATION_ARRETE };
  }, [brut.data, brut.fromApi]);

  return { ...brut, data };
}
