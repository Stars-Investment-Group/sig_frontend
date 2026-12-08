import { useMemo, useState } from "react";
import { Link } from "wouter";
import { ChevronRight } from "lucide-react";
import { Flag } from "@/components/Flag";
import {
  type RegionFilter,
  type BlockRegime,
} from "@/data/mockDashboard";
import { useRegionsPage } from "@/api/regions";
import { sourceAttr } from "@/api/useApiData";
import { useI18n } from "@/lib/i18n";
import { DetailPrive } from "@/auth/Gate";
import { cn } from "@/lib/utils";

/* =========================================================================
 * Régions — vision synthétique par blocs macroéconomiques, puis le détail
 * des pays surveillés avec filtre de région.
 *
 * Mise en page (2026-12-08) : les cinq régions forment un tableau
 * comparatif, une ligne par région. Les cinq cartes côte à côte étaient trop
 * étroites (« Afrique hors UEMOA » passait à la ligne, les chiffres se
 * tassaient) et ne se comparaient qu'en faisant des allers-retours du
 * regard. Les badges de couleur deviennent des points suivis du mot, et
 * chaque pays ouvre sa fiche.
 * ========================================================================= */

/** Couleur du point, par valeur : vert = favorable, ambre = à surveiller, rouge = défavorable. */
const POINT = { vert: "bg-green-500", ambre: "bg-amber-500", rouge: "bg-red-500" } as const;

const regimeMeta: Record<BlockRegime, { label: string; point: string }> = {
  recovery: { label: "Récupération", point: POINT.vert },
  transition: { label: "Transition", point: POINT.ambre },
  fragile: { label: "Fragile", point: POINT.rouge },
};
const riskMeta = {
  low: { label: "Faible", point: POINT.vert },
  medium: { label: "Moyen", point: POINT.ambre },
  high: { label: "Élevé", point: POINT.rouge },
};
const statusMeta = {
  stable: { label: "Stable", point: POINT.vert },
  watch: { label: "Surveillé", point: POINT.ambre },
  risk: { label: "Risque", point: POINT.rouge },
};

const filters: { value: RegionFilter; label: string }[] = [
  { value: "all", label: "Tous" },
  { value: "uemoa", label: "UEMOA" },
  { value: "africa", label: "Afrique" },
  { value: "emea", label: "EMEA" },
  { value: "americas", label: "Amériques" },
  { value: "apac", label: "APAC" },
];

/* Colonnes (écran large). Régions : nom, régime, quatre scores, signal.
   Pays : pays, région, régime, risque, statut, flèche. */
const COLONNES_REGIONS =
  "lg:grid lg:grid-cols-[minmax(9.5rem,1.2fr)_7.5rem_repeat(4,minmax(0,1fr))_minmax(0,1.7fr)] lg:items-center lg:gap-5";
const COLONNES_PAYS =
  "md:grid md:grid-cols-[minmax(0,1.6fr)_6rem_8rem_6rem_6.5rem_1rem] md:items-center md:gap-4";

/** Les scores des blocs sont orientés « plus haut, mieux » (voir buildRegionBlocks). */
function couleurScore(value: number) {
  return value >= 60 ? POINT.vert : value >= 45 ? POINT.ambre : POINT.rouge;
}

export function RegionsPage() {
  const { t } = useI18n();
  const [filter, setFilter] = useState<RegionFilter>("all");

  // Tout se derive des regimes, deja en cache : la page n'ajoute aucune
  // requete a celles que l'accueil a deja faites.
  const vue = useRegionsPage();
  const { blocs: regionBlocks, lignes: countryWatchRows } = vue.data;

  const rows = useMemo(
    () => (filter === "all" ? countryWatchRows : countryWatchRows.filter((r) => r.region === filter)),
    [countryWatchRows, filter]
  );

  const scores = [
    { key: "growth", label: t("regions.growth") },
    { key: "inflation", label: t("regions.inflation") },
    { key: "fiscal", label: t("regions.fiscal") },
    { key: "risk", label: t("regions.risk") },
  ] as const;

  return (
    <div className="space-y-5" {...sourceAttr(vue.fromApi)}>
      {/* ===== En-tête ===== */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t("page.regions.title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("page.regions.subtitle")}</p>
      </div>

      {/* ===== Vue par région : tableau comparatif ===== */}
      <section className="card-surface overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
          <h2 className="text-base font-semibold text-foreground">Vue par région</h2>
          {/* Sans cette ligne, un « Risque global 38 » en rouge se lit à
              l'envers : c'est un score de solidité, pas un niveau de risque. */}
          <p className="text-xs text-muted-foreground">Scores sur 100 · plus c'est haut, mieux c'est</p>
        </div>
        <div className={cn("hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground", COLONNES_REGIONS)}>
          <span>{t("regions.col.region")}</span>
          <span>{t("regions.col.regime")}</span>
          {scores.map((s) => (
            <span key={s.key} className="truncate" title={s.label}>{s.label}</span>
          ))}
          <span>Signal clé</span>
        </div>
        <ul className="divide-y divide-border border-t border-border lg:border-t-0">
          {regionBlocks.map((b) => (
            <li key={b.id} className={cn("px-4 py-3.5", COLONNES_REGIONS)}>
              {/* Nom et régime : sur une ligne au téléphone, deux colonnes sur grand écran */}
              <div className="flex items-center justify-between gap-3 lg:contents">
                <span className="min-w-0">
                  <span className="whitespace-nowrap text-sm font-semibold text-foreground">{b.name}</span>
                  {/* Sous le nom sur grand écran : « Afrique hors UEMOA » tient alors sur une ligne */}
                  <span className="ml-1.5 whitespace-nowrap text-xs text-muted-foreground lg:ml-0 lg:block">{b.count} pays</span>
                </span>
                <Point point={regimeMeta[b.regime].point} label={regimeMeta[b.regime].label} />
              </div>
              {/* Scores : grille 2 × 2 au téléphone, quatre colonnes sur grand écran */}
              <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-2.5 lg:contents">
                {scores.map((s) => (
                  <div key={s.key} className="min-w-0">
                    <p className="mb-1 text-xs text-muted-foreground lg:hidden">{s.label}</p>
                    <Score value={b[s.key]} label={s.label} />
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs leading-snug text-muted-foreground lg:mt-0 lg:line-clamp-2" title={b.event}>
                {b.event}
              </p>
            </li>
          ))}
        </ul>
      </section>

      {/* ===== Pays surveillés =====
           Niveau B : les cinq blocs régionaux ci-dessus restent publics, le
           détail pays par pays demande un compte. C'est la lecture retenue
           du document — le bloc est l'aperçu, la ligne de pays le détail. */}
      <DetailPrive
        quoi="Le détail pays par pays"
        detail="Les cinq blocs régionaux ci-dessus restent consultables librement. Le classement des 24 pays (régime, niveau de risque et statut de surveillance) demande un compte."
      >
        <section className="card-surface overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <h2 className="text-base font-semibold text-foreground">
              {t("regions.countriesTitle")}{" "}
              <span className="text-sm font-normal text-muted-foreground">{countryWatchRows.length}</span>
            </h2>
            {/* Onglets de région : défilent sur le côté au téléphone */}
            <div className="-mx-1 max-w-full overflow-x-auto px-1 [scrollbar-width:none]">
              <div role="radiogroup" aria-label="Filtrer par région" className="flex w-max items-center rounded-md bg-muted p-0.5">
                {filters.map((f) => (
                  <button
                    key={f.value}
                    role="radio"
                    aria-checked={filter === f.value}
                    onClick={() => setFilter(f.value)}
                    className={cn(
                      "whitespace-nowrap rounded-sm px-2.5 py-1 text-xs font-medium transition-colors",
                      filter === f.value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className={cn("hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground", COLONNES_PAYS)}>
            <span>{t("regions.col.country")}</span>
            <span>{t("regions.col.region")}</span>
            <span>{t("regions.col.regime")}</span>
            <span>{t("regions.col.risk")}</span>
            <span>{t("regions.col.status")}</span>
            <span />
          </div>
          <ul className="tableau-long divide-y divide-border border-t border-border md:border-t-0">
            {rows.map((r) => (
              <li key={r.code}>
                <Link
                  href={`/countries/${r.code}`}
                  className={cn("group flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-accent/40", COLONNES_PAYS)}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Flag code={r.code} size={18} />
                    <span className="truncate text-sm font-medium text-foreground group-hover:underline">{r.name}</span>
                    <span className="hidden font-mono text-xs text-muted-foreground sm:inline">{r.code}</span>
                  </span>
                  {/* Téléphone : régime et risque résumés à droite */}
                  <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground md:hidden">
                    <span className={cn("h-2 w-2 rounded-full", regimeMeta[r.regime].point)} />
                    {regimeMeta[r.regime].label} · {riskMeta[r.risk].label.toLowerCase()}
                  </span>
                  <span className="hidden text-sm text-muted-foreground md:block">{regionLabel(r.region)}</span>
                  <span className="hidden md:block"><Point point={regimeMeta[r.regime].point} label={regimeMeta[r.regime].label} /></span>
                  <span className="hidden md:block"><Point point={riskMeta[r.risk].point} label={riskMeta[r.risk].label} /></span>
                  <span className="hidden md:block"><Point point={statusMeta[r.status].point} label={statusMeta[r.status].label} /></span>
                  <ChevronRight className="hidden h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 md:block" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </DetailPrive>
    </div>
  );
}

function Point({ point, label }: { point: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap text-sm text-foreground">
      <span className={cn("h-2 w-2 shrink-0 rounded-full", point)} />
      {label}
    </span>
  );
}

/** Score sur 100 : le chiffre, puis une barre courte de la même couleur que son verdict. */
function Score({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex items-center gap-2" role="img" aria-label={`${label} : ${value} sur 100`}>
      <span className="w-6 shrink-0 text-right font-mono text-xs font-semibold tabular-nums text-foreground">{value}</span>
      <span className="h-1 flex-1 overflow-hidden rounded-full bg-border">
        <span className={cn("block h-full rounded-full", couleurScore(value))} style={{ width: `${value}%` }} />
      </span>
    </div>
  );
}

function regionLabel(region: RegionFilter) {
  switch (region) {
    case "uemoa": return "UEMOA";
    case "emea": return "EMEA";
    case "americas": return "Amériques";
    case "apac": return "APAC";
    default: return "Afrique";
  }
}
