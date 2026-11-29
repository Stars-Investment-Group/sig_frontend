import { useMemo } from "react";
import { apiFetch, toNumber } from "@/api/client";
import { useApiData, type ApiData } from "@/api/useApiData";
import {
  TAUX_ARRETE_DIRECTEURS,
  TAUX_ARRETE_MARCHE,
  TAUX_DIRECTEURS,
  TAUX_MARCHE_UMOA,
  TAUX_SEMAINES,
  type TauxDirecteur,
  type TauxMarche,
} from "@/data/tauxDirecteurs";

/* =========================================================================
 * Les taux directeurs et le marche monetaire de l'UMOA, relus en base.
 *
 * Source : les exports « marches de capitaux » du portail EDEN de la BCEAO,
 * injectes sous `dataset = "EDEN-TAUX"`. Ils dormaient dans le dossier des
 * telechargements : `lire-eden.py` filtre sur les 22 codes du cadrage, qui
 * n'en contient aucun, donc leur contenu etait ecarte — et cette absence a
 * ete prise pour un fichier vide pendant une semaine.
 *
 * Pourquoi un `dataset` a part
 * ----------------------------
 * `/uemoa/indicators?provider=BCEAO-EDEN` rend deja 5 159 lignes, soit
 * 825 Ko. Y ajouter ces series ferait grossir d'autant la requete de la
 * carte d'inflation, qui n'en a aucun besoin. La route filtre sur
 * `dataset` en egalite stricte : une requete, 1 152 lignes, et les deux
 * cartes restent independantes.
 *
 * Administre contre marche : la distinction porte l'affichage
 * ----------------------------------------------------------
 * Un taux directeur est **decide** : sa serie est plate entre deux reunions,
 * et seuls ses paliers sont en base — la date d'un palier est celle de la
 * decision, et la derniere valeur court jusqu'a la suivante. Un taux de
 * marche bouge chaque semaine et est stocke entier.
 *
 * D'ou deux lectures differentes ici : pour un taux directeur on montre le
 * niveau courant et la date ou il a ete fixe ; pour un taux de marche, la
 * derniere valeur et sa courbe.
 *
 * Ce que cette source ne dit pas
 * ------------------------------
 * **Le taux directeur annonce de la BCEAO n'y est pas.** Le seul taux decide
 * qu'on en tire pour l'Union est le plafond du corridor, le guichet de pret
 * marginal : les banques ne peuvent pas soumissionner au-dela, donc le taux
 * maximum de soumission *est* ce guichet. La carte le nomme comme tel et ne
 * le presente jamais comme « le taux directeur de la BCEAO ».
 * ========================================================================= */

const PROVIDER = "BCEAO-EDEN";
const DATASET = "EDEN-TAUX";

/** Les taux decides affiches, dans cet ordre. Doit suivre la fixture. */
const DIRECTEURS: readonly { code: string; nom: string; drapeau: string | null }[] =
  TAUX_DIRECTEURS.map((d) => ({ code: d.code, nom: d.nom, drapeau: d.drapeau }));

/** Les taux de marche affiches, dans cet ordre. */
const MARCHE: readonly { code: string; nom: string }[] = TAUX_MARCHE_UMOA.map((m) => ({
  code: m.code,
  nom: m.nom,
}));

interface WireObservation {
  seriesCode: string;
  period: string;
  value: unknown;
}

async function fetchTaux(): Promise<WireObservation[]> {
  const body = await apiFetch<WireObservation[] | { data?: WireObservation[] }>(
    "/uemoa/indicators",
    { query: { provider: PROVIDER, dataset: DATASET } }
  );
  return Array.isArray(body) ? body : (body.data ?? []);
}

export interface TauxUmoa {
  directeurs: TauxDirecteur[];
  marche: TauxMarche[];
  arreteDirecteurs: string;
  arreteMarche: string;
}

const REPLI: TauxUmoa = {
  directeurs: [...TAUX_DIRECTEURS],
  marche: [...TAUX_MARCHE_UMOA],
  arreteDirecteurs: TAUX_ARRETE_DIRECTEURS,
  arreteMarche: TAUX_ARRETE_MARCHE,
};

/**
 * Les taux directeurs et le marche monetaire.
 *
 * Le repli est le **plancher**, jamais une alternative : pendant le
 * chargement, hors ligne ou sur une route qui repond mal, la carte montre
 * les memes chiffres, simplement plus courts. `sourceAttr` dit lequel des
 * deux est a l'ecran.
 */
export function useTauxUmoa(): ApiData<TauxUmoa> {
  const brut = useApiData(["bceao", "taux", DATASET], fetchTaux, []);

  const data = useMemo<TauxUmoa>(() => {
    const lignes = brut.data;
    // `useApiData` ne protege pas du tableau vide : `[]` est defini, donc il
    // deviendrait la donnee avec `fromApi: true` et la carte se viderait
    // sans rien dire. Longueur nulle vaut absence.
    if (!brut.fromApi || lignes.length === 0) return REPLI;

    const par = new Map<string, [string, number][]>();
    for (const o of lignes) {
      const v = toNumber(o.value);
      if (v === null || !o.seriesCode) continue;
      if (!par.has(o.seriesCode)) par.set(o.seriesCode, []);
      par.get(o.seriesCode)!.push([o.period, v]);
    }
    par.forEach((pts) => pts.sort((a, b) => a[0].localeCompare(b[0])));

    const directeurs: TauxDirecteur[] = [];
    for (const d of DIRECTEURS) {
      const pts = par.get(d.code);
      if (!pts || pts.length === 0) continue;
      directeurs.push({
        ...d,
        paliers: pts.map(([periode, valeur]) => ({ periode, valeur })),
      });
    }

    const marche: TauxMarche[] = [];
    for (const m of MARCHE) {
      const pts = par.get(m.code);
      if (!pts || pts.length === 0) continue;
      const recents = pts.slice(-TAUX_SEMAINES);
      marche.push({
        ...m,
        debut: recents[0][0],
        serie: recents.map(([, v]) => v),
      });
    }

    // Un jeu partiel vaut mieux que le repli entier : si la base ne porte
    // que les taux directeurs, on les montre et on garde le marche du
    // repli, plutot que de jeter ce qui a ete mesure.
    if (directeurs.length === 0 && marche.length === 0) return REPLI;

    const dernier = (xs: string[]) =>
      xs.reduce((a, b) => (b > a ? b : a), "") || "";

    return {
      directeurs: directeurs.length ? directeurs : REPLI.directeurs,
      marche: marche.length ? marche : REPLI.marche,
      arreteDirecteurs:
        dernier(directeurs.flatMap((d) => d.paliers.map((p) => p.periode))) ||
        TAUX_ARRETE_DIRECTEURS,
      arreteMarche:
        dernier(
          marche.map((m) => par.get(m.code)?.at(-1)?.[0] ?? "")
        ) || TAUX_ARRETE_MARCHE,
    };
  }, [brut.data, brut.fromApi]);

  return { ...brut, data };
}
