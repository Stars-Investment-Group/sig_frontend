import { useMemo, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { Flag } from "@/components/Flag";
import { KeyTakeaway } from "@/components/common/KeyTakeaway";
import { RegimeMapCard } from "@/components/dashboard/RegimeMapCard";
import { STATIC_COUNTRIES, DATA_AS_OF } from "@/data/mockData";
import { useRegimes } from "@/api/regimes";
import { sourceAttr } from "@/api/useApiData";
import { DYNAMIQUE, libelleRegime, nomPays, nomRegion, pourcentFr } from "@/lib/libelles";
import type { MacroRegime } from "@shared/schema";
import { cn } from "@/lib/utils";

/**
 * Regimes — module 4.
 *
 * Remplace la branche `regimes` de l'ancien `SectionPage`, qui portait onze
 * autres sections jamais routees : quatre cents lignes de JSX mort, une table
 * de regions basee sur des codes alpha-2 disparus, et des pastilles restees
 * sur la palette sombre.
 *
 * Tout vient de `STATIC_REGIMES`. Rien n'est ecrit a la main ici, pas meme les
 * effectifs : une page de classification qui compterait faux ne vaudrait rien.
 *
 * Refonte du 2026-12-11 :
 *  - les quatre cartes cliquables deviennent une **bande de chiffres** (la
 *    repartition se lit d'un coup d'oeil) et le filtre passe en **pastilles**
 *    dans l'en-tete de la liste, comme sur Themes ; « Tout afficher » devient
 *    la pastille « Tous » ;
 *  - le tableau a sept colonnes devient une liste : colonnes sur grand ecran,
 *    blocs de trois lignes au telephone, ou le tableau defilait de cote ;
 *  - regime, dynamique et risque s'ecrivent en point colore suivi du mot, avec
 *    le vocabulaire commun du site (`libelleRegime`, `DYNAMIQUE`) ;
 *  - noms de pays et de regions en francais, a l'affichage seulement : le
 *    filtre compare toujours les valeurs du contrat (`"Recovery"`).
 */

const REGIME_ORDER: MacroRegime["regime"][] = [
  "Expansion",
  "Recovery",
  "Transition",
  "Recession",
];

/**
 * Une couleur par regime, du plus porteur au plus degrade. Surchauffe et
 * recession ne partagent pas le rouge : un lecteur doit pouvoir distinguer
 * « l'economie accelere » de « elle recule ». Memes points que le Screener.
 */
const REGIME_POINT: Record<string, string> = {
  Expansion: "bg-blue-500",
  Recovery: "bg-green-500",
  Transition: "bg-amber-500",
  Recession: "bg-red-500",
};

/** Un regime hors des quatre attendus (l'API en connait sept) reste lisible. */
const pointRegime = (regime: string) => REGIME_POINT[regime] ?? "bg-muted-foreground";

/** Rang d'affichage : les quatre regimes du module d'abord, les autres ensuite. */
const rangRegime = (regime: string) => {
  const i = REGIME_ORDER.indexOf(regime as MacroRegime["regime"]);
  return i === -1 ? REGIME_ORDER.length : i;
};

const GROWTH_LABEL: Record<string, string> = {
  strong: "Forte",
  stable: "Stable",
  slow: "Molle",
  negative: "Négative",
};

const INFLATION_LABEL: Record<string, string> = {
  high: "Élevée",
  moderate: "Modérée",
  low: "Basse",
};

const RISK_META: Record<string, { mot: string; pastille: string }> = {
  low: { mot: "Faible", pastille: "bg-green-500/10 text-green-700 dark:text-green-400" },
  medium: { mot: "Moyen", pastille: "bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  high: { mot: "Élevé", pastille: "bg-red-500/10 text-red-700 dark:text-red-400" },
};

const STANCE_LABEL: Record<string, string> = {
  Tight: "Restrictive",
  Neutral: "Neutre",
  Accommodative: "Accommodante",
};

const countryOf = (code: string) => STATIC_COUNTRIES.find((c) => c.code === code);

/* Colonnes (grand ecran) : pays, regime, dynamique, croissance, inflation,
   [politique], risque. La politique monetaire n'a sa colonne qu'a partir de
   1280 px ; entre 1024 et 1280 elle passe sous le nom du pays. */
const COLONNES =
  "lg:grid lg:grid-cols-[minmax(0,1.6fr)_7rem_8rem_4.5rem_4.5rem_6.5rem] lg:items-center lg:gap-3 xl:grid-cols-[minmax(0,1.6fr)_7.5rem_8.5rem_5.5rem_5.5rem_7rem_6.5rem] xl:gap-4";

export function RegimesPage() {
  const [filter, setFilter] = useState<string>("all");
  const regimes = useRegimes();
  const all = regimes.data;

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of all) {
      map.set(r.regime, (map.get(r.regime) ?? 0) + 1);
    }
    return map;
  }, [all]);

  /** Les quatre regimes du module, plus ceux que la donnee apporterait en sus. */
  const regimesAffiches = useMemo(
    () => [
      ...REGIME_ORDER,
      ...Array.from(counts.keys())
        .filter((r) => !REGIME_ORDER.includes(r as MacroRegime["regime"]))
        .sort(),
    ],
    [counts]
  );

  const rows = useMemo(() => {
    const filtered = filter === "all" ? all : all.filter((r) => r.regime === filter);
    // Classe par regime, puis par risque croissant : le plus sain d'abord.
    return [...filtered].sort((a, b) => {
      const byRegime = rangRegime(a.regime) - rangRegime(b.regime);
      return byRegime !== 0 ? byRegime : a.riskScore - b.riskScore;
    });
  }, [filter, all]);

  const total = all.length;
  const expanding = (counts.get("Expansion") ?? 0) + (counts.get("Recovery") ?? 0);

  return (
    <div className="space-y-6" {...sourceAttr(regimes.fromApi)}>
      {/* ===== En-tête ===== */}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Régimes macroéconomiques</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Classification des {total} économies suivies selon la croissance, l&apos;inflation et
            le risque.
          </p>
        </div>
        <p className="text-xs text-muted-foreground">
          Dernière classification ·{" "}
          {DATA_AS_OF.toLocaleDateString("fr-FR", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </p>
      </div>

      {/* ===== Répartition : bande de chiffres ===== */}
      <section
        aria-label="Répartition par régime"
        className="card-surface grid grid-cols-2 gap-px overflow-hidden bg-border lg:grid-cols-4 [&>*]:bg-card"
      >
        {regimesAffiches.map((regime) => {
          const count = counts.get(regime) ?? 0;
          const share = total > 0 ? Math.round((count / total) * 100) : 0;
          return (
            <div key={regime} className="px-4 py-3">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Point className={pointRegime(regime)} />
                {libelleRegime(regime)}
              </p>
              <p className="mt-0.5 text-xl font-semibold tabular-nums text-foreground">
                {count}
                <span className="ml-0.5 text-xs font-normal text-muted-foreground">/{total}</span>
              </p>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                <div
                  className={cn("h-full rounded-full", pointRegime(regime))}
                  style={{ width: `${share}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {pourcentFr(share, 0)} du périmètre
              </p>
            </div>
          );
        })}
      </section>

      <KeyTakeaway label="À retenir" tone={expanding >= total / 2 ? "positive" : "caution"}>
        {expanding} économies sur {total} sont en expansion ou en récupération
        {expanding >= total / 2
          ? " : le cycle reste porteur sur la majorité du périmètre."
          : " seulement : le cycle s'essouffle sur la majorité du périmètre."}
      </KeyTakeaway>

      {/* ===== Cartographie ===== */}
      <div>
        <RegimeMapCard />
        {/* La carte et la liste ne disent pas la meme chose, et la planche P1
            les distingue deja : l'une nuance par risque et dynamique, l'autre
            donne la classification en quatre regimes. Sans cette ligne, deux
            legendes differentes sur une meme page passent pour une erreur. */}
        <p className="mt-2 text-xs text-muted-foreground">
          La carte nuance chaque pays par son <strong className="font-medium">score de risque</strong>{" "}
          et sa <strong className="font-medium">dynamique</strong>. La liste ci-dessous donne la{" "}
          <strong className="font-medium">classification en quatre régimes</strong> du module 4 : les
          deux lectures sont complémentaires, pas interchangeables.
        </p>
      </div>

      {/* ===== Détail par pays ===== */}
      <section className="card-surface overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-foreground">Régimes par pays</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {filter === "all"
                ? `${rows.length} économies, du plus sain au plus exposé dans chaque régime`
                : `${rows.length} économie${rows.length > 1 ? "s" : ""} en ${libelleRegime(filter).toLowerCase()}, du plus sain au plus exposé`}
            </p>
          </div>
          {/* Un filtre qui proposerait un regime absent ne menerait qu'a une
              liste vide : seuls les regimes presents ont leur pastille. */}
          <div role="group" aria-label="Filtrer par régime" className="flex flex-wrap items-center gap-2 print:hidden">
            <Pastille actif={filter === "all"} onClick={() => setFilter("all")}>
              Tous · {total}
            </Pastille>
            {regimesAffiches
              .filter((regime) => (counts.get(regime) ?? 0) > 0)
              .map((regime) => (
                <Pastille
                  key={regime}
                  actif={filter === regime}
                  onClick={() => setFilter(filter === regime ? "all" : regime)}
                >
                  <Point className={pointRegime(regime)} />
                  {libelleRegime(regime)} · {counts.get(regime)}
                </Pastille>
              ))}
          </div>
        </div>

        <div
          className={cn(
            "hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground",
            COLONNES
          )}
        >
          <span>Pays</span>
          <span>Régime</span>
          <span>Dynamique</span>
          <span>Croissance</span>
          <span>Inflation</span>
          <span className="hidden xl:block">Politique monétaire</span>
          <span className="text-right">Risque</span>
        </div>

        {rows.length === 0 ? (
          <p className="border-t border-border px-4 py-8 text-center text-sm text-muted-foreground lg:border-t-0">
            Aucune économie dans ce régime pour l&apos;instant.
          </p>
        ) : (
          <ul className="divide-y divide-border border-t border-border lg:border-t-0">
            {rows.map((r) => (
              <LigneRegime key={r.countryCode} r={r} />
            ))}
          </ul>
        )}
      </section>

      <p className="text-xs text-muted-foreground">
        La classification combine les scores de croissance, d&apos;inflation et de risque du
        module 4. Elle est recalculée à chaque millésime.
      </p>
    </div>
  );
}

/* =========================================================================
 * Une ligne de la liste
 * ========================================================================= */

function LigneRegime({ r }: { r: MacroRegime }) {
  const country = countryOf(r.countryCode);
  const nom = nomPays(r.countryCode, country?.name);
  const region = country ? nomRegion(country.region) : "—";
  const dynamique = DYNAMIQUE[r.momentum] ?? { mot: r.momentum, point: "bg-muted-foreground" };
  const croissance = GROWTH_LABEL[r.gdpGrowthLevel] ?? r.gdpGrowthLevel;
  const inflation = INFLATION_LABEL[r.inflationLevel] ?? r.inflationLevel;
  const politique = STANCE_LABEL[r.policyStance] ?? r.policyStance;
  const risque = RISK_META[r.riskLevel] ?? { mot: r.riskLevel, pastille: "bg-muted text-muted-foreground" };

  const nomPaysLien = (
    <span className="flex min-w-0 items-center gap-2">
      <Flag code={r.countryCode} size={16} />
      <span className="min-w-0">
        <Link
          href={`/countries/${r.countryCode}`}
          className="block truncate text-sm font-medium text-foreground hover:underline"
        >
          {nom}
        </Link>
        <span className="block truncate text-xs text-muted-foreground">
          {region}
          {/* Entre 1024 et 1280 px, la politique monetaire n'a pas de colonne. */}
          <span className="hidden lg:inline xl:hidden"> · politique {politique.toLowerCase()}</span>
        </span>
      </span>
    </span>
  );

  const scoreRisque = (
    <span
      className={cn("inline-block min-w-[2rem] rounded-full px-1.5 py-0.5 text-center text-xs font-medium tabular-nums", risque.pastille)}
      title={`Score de risque : ${r.riskScore} sur 100, plus bas c'est mieux`}
    >
      {r.riskScore}
    </span>
  );

  return (
    <li className="px-4 py-2.5 transition-colors hover:bg-accent/30">
      {/* Écran large : une ligne à colonnes */}
      <div className={cn("hidden", COLONNES)}>
        {nomPaysLien}
        <Statut point={pointRegime(r.regime)} mot={libelleRegime(r.regime)} />
        <Statut point={dynamique.point} mot={dynamique.mot} petit />
        <span className="text-xs text-foreground">{croissance}</span>
        <span className="text-xs text-foreground">{inflation}</span>
        <span className="hidden text-xs text-muted-foreground xl:block">{politique}</span>
        <span className="flex items-center justify-end gap-2">
          <span className="text-xs text-muted-foreground">{risque.mot}</span>
          {scoreRisque}
        </span>
      </div>

      {/* Téléphone et tablette : trois lignes */}
      <div className="lg:hidden">
        <div className="flex items-center gap-3">
          {nomPaysLien}
          <span className="ml-auto flex shrink-0 items-center gap-1.5">
            <span className="text-xs text-muted-foreground">Risque {risque.mot.toLowerCase()}</span>
            {scoreRisque}
          </span>
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-6 text-xs text-foreground">
          <Statut point={pointRegime(r.regime)} mot={libelleRegime(r.regime)} petit />
          <Statut point={dynamique.point} mot={dynamique.mot} petit />
        </p>
        <p className="mt-0.5 pl-6 text-xs text-muted-foreground">
          Croissance {croissance.toLowerCase()} · Inflation {inflation.toLowerCase()} · Politique{" "}
          {politique.toLowerCase()}
        </p>
      </div>
    </li>
  );
}

/* =========================================================================
 * Petits elements
 * ========================================================================= */

function Point({ className }: { className: string }) {
  return <span aria-hidden="true" className={cn("inline-block h-2 w-2 shrink-0 rounded-full", className)} />;
}

function Statut({ point, mot, petit = false }: { point: string; mot: string; petit?: boolean }) {
  return (
    <span className={cn("flex items-center gap-1.5 whitespace-nowrap text-foreground", petit ? "text-xs" : "text-sm")}>
      <Point className={point} />
      {mot}
    </span>
  );
}

function Pastille({
  actif,
  onClick,
  children,
}: {
  actif: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={actif}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium tabular-nums transition-colors",
        actif
          ? "border-primary bg-primary/10 text-primary"
          : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}
