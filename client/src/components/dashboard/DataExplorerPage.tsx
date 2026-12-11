import { useEffect, useRef, useState } from "react";
import { ArrowRight, Calendar, Download, Share2, Star, Check, Info, ChevronDown, TrendingUp, TrendingDown, LineChart, BarChart3, AreaChart, ScatterChart, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Flag } from "@/components/Flag";
import { STATIC_COUNTRIES } from "@/data/mockData";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { exportCsv } from "@/utils/exportCsv";
import { useExplorerSeries, type ExplorerSeries } from "@/api/explorer";
import { sourceAttr } from "@/api/useApiData";
import { useI18n } from "@/lib/i18n";
import { libelleFrequence } from "@/lib/libelles";
import { partagerLien } from "@/lib/partage";
import { toast } from "@/hooks/use-toast";

/* Croissance du PIB réel (g.a.) du pays choisi dans le sélecteur. */

/**
 * Millesimes reels issus du jeu statique : une ligne par periode, avec la
 * valeur du dernier millesime, celle du millesime precedent, et le nombre de
 * revisions connues. Alimente par `getVintages` (module 3).
 */
/**
 * Pays proposes par le selecteur. Le choix pilote la serie, le drapeau et le
 * nom affiches : auparavant le selecteur ne commandait rien, le drapeau
 * ivoirien etait ecrit en dur et les chiffres restaient ceux de la Cote
 * d'Ivoire quand on choisissait le Senegal.
 */
const EXPLORER_COUNTRIES = ["CIV", "SEN", "GHA"] as const;
const nomPays = (code: string) =>
  STATIC_COUNTRIES.find((c) => c.code === code)?.name ?? code;
const EXPLORER_INDICATOR = "real_gdp_growth";

/*
 * La serie, ses millesimes et ses metadonnees viennent de
 * `useExplorerSeries` (`@/api/explorer`) : du backend quand il repond, du
 * jeu statique sinon. Elles etaient derivees ici, au niveau du module, ce
 * qui les figeait au chargement du fichier et interdisait toute source
 * asynchrone.
 */

export interface RelatedIndicator {
  name: string;
  latest: string;
  yoy: string;
  dir: "up" | "down";
}

const relatedIndicators: RelatedIndicator[] = [
  { name: "PIB réel (USD constants 2015)", latest: "$81.45B", yoy: "6.2%", dir: "up" },
  { name: "PIB par habitant (USD constants)", latest: "$2,868", yoy: "4.1%", dir: "up" },
  { name: "Croissance du PIB (trim., g.a.)", latest: "6.4%", yoy: "0.7 pp", dir: "up" },
  { name: "Inflation, IPC (annuelle, %)", latest: "3.5%", yoy: "-0.3 pp", dir: "down" },
  { name: "Investissement (% du PIB)", latest: "22.7%", yoy: "0.9 pp", dir: "up" },
];

const revisionHistory = [
  { date: "May 16, 2025", values: "2020–2024", maxChange: "+0.1", notes: "Incorpore les derniers comptes nationaux" },
  { date: "Oct 15, 2024", values: "2019–2023", maxChange: "+0.2", notes: "Révision annuelle" },
  { date: "May 16, 2024", values: "2018–2022", maxChange: "0.0", notes: "Changement de base" },
];

const releaseCalendar = [
  { date: "May 16, 2025", event: "Révision annuelle", source: "World Bank - WDI" },
  { date: "May 31, 2026", event: "Révision annuelle", source: "World Bank - WDI" },
  { date: "May 15, 2027", event: "Révision annuelle", source: "World Bank - WDI" },
];

const qaBadges = ["Fraîcheur", "Exactitude", "Complétude", "Cohérence"];
const tags = ["#Croissance", "#ComptesNationaux", "#PIBréel", "#GlissementAnnuel", "#Macro"];

const SECTION_PADDING = "card-surface p-5";

/** Excel et SDMX exigent le générateur côté backend (module 10). */
type ExportFormat = "CSV" | "JSON";
const EXPORT_FORMATS: { id: string; enabled: boolean }[] = [
  { id: "CSV", enabled: true },
  { id: "Excel", enabled: false },
  { id: "JSON", enabled: true },
  { id: "SDMX", enabled: false },
];

function H({ children }: { children: React.ReactNode }) {
  return <h2 className="text-base font-semibold text-foreground">{children}</h2>;
}

/** Nombre de periodes affichees avant « Load More History ». */
const INITIAL_ROWS = 8;

/**
 * Fenetres du graphique. Elles etaient decoratives : aucun gestionnaire, et
 * « 10Y » reste allume quoi qu'on clique. Un selecteur qui affiche un etat
 * faux desinforme plus qu'il n'informe.
 */
const RANGES = [
  { label: "3M", points: 3 },
  { label: "6M", points: 6 },
  { label: "12M", points: 12 },
  { label: "Max", points: Number.POSITIVE_INFINITY },
] as const;

type RangeLabel = (typeof RANGES)[number]["label"];

/* -------------------------------------------------------------------------
 * La vue : ce que « Enregistrer la vue » garde et ce que « Partager » met
 * dans le lien. Ces deux boutons n'avaient aucun `onClick`.
 *
 * Ordre de lecture a l'ouverture : 1. le lien partage (`?pays=…`), 2. la vue
 * enregistree sur ce navigateur, 3. la vue par defaut. Chaque champ est
 * verifie : un lien modifie a la main ne doit pas casser la page.
 * ------------------------------------------------------------------------- */

interface Vue {
  pays: string;
  periode: RangeLabel;
  type: "line" | "bar";
  comparer: string | null;
  revisions: boolean;
}

const CLE_VUE = "sig-explorateur-vue";

const VUE_DEFAUT: Vue = {
  pays: EXPLORER_COUNTRIES[0],
  periode: "12M",
  type: "line",
  comparer: null,
  revisions: true,
};

const estPays = (c: unknown): c is string =>
  typeof c === "string" && (EXPLORER_COUNTRIES as readonly string[]).includes(c);

function nettoyerVue(brut: Record<string, unknown>): Vue {
  const pays = estPays(brut.pays) ? brut.pays : VUE_DEFAUT.pays;
  const comparer = estPays(brut.comparer) && brut.comparer !== pays ? brut.comparer : null;
  return {
    pays,
    periode: RANGES.some((r) => r.label === brut.periode)
      ? (brut.periode as RangeLabel)
      : VUE_DEFAUT.periode,
    type: brut.type === "bar" || brut.type === "barres" ? "bar" : "line",
    comparer,
    revisions: brut.revisions !== false && brut.revisions !== "0",
  };
}

function vueInitiale(): Vue {
  const q = new URLSearchParams(window.location.search);
  if (q.has("pays")) return nettoyerVue(Object.fromEntries(q));
  try {
    const enregistree = JSON.parse(localStorage.getItem(CLE_VUE) ?? "null");
    if (enregistree && typeof enregistree === "object") return nettoyerVue(enregistree);
  } catch {
    // Valeur illisible : on repart de la vue par defaut.
  }
  return VUE_DEFAUT;
}

/** Le lien de la vue : l'ouvrir redonne le meme pays, la meme periode, le meme graphique. */
function lienDeVue(v: Vue): string {
  const q = new URLSearchParams({
    pays: v.pays,
    periode: v.periode,
    type: v.type === "bar" ? "barres" : "courbe",
  });
  if (v.comparer) q.set("comparer", v.comparer);
  if (!v.revisions) q.set("revisions", "0");
  return `${window.location.origin}${window.location.pathname}?${q}`;
}

/**
 * Prochaine publication : un mois apres la derniere periode couverte. La
 * date etait ecrite en dur au 21 mai 2026, donc **anterieure** a la date
 * d'arrete des donnees — une publication a venir qui serait deja passee.
 */
function nextRelease(chart: ExplorerSeries["chart"]): string {
  const last = chart[chart.length - 1]?.year;
  if (!last) return "n/d";
  const [year, month] = last.split("-").map(Number);
  const next = new Date(year, month, 15);
  return next.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function DataExplorerPage() {
  const { t } = useI18n();
  // Lue une seule fois, au montage : la vue ne doit pas changer sous la main.
  const [vue0] = useState(vueInitiale);
  const [showVintages, setShowVintages] = useState(vue0.revisions);
  const [chartType, setChartType] = useState<"line" | "bar">(vue0.type);
  const [range, setRange] = useState<RangeLabel>(vue0.periode);
  const [includeMeta, setIncludeMeta] = useState(true);
  const [includeVintages, setIncludeVintages] = useState(true);
  const [includeFootnotes, setIncludeFootnotes] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormat>("CSV");
  const [expanded, setExpanded] = useState(false);

  const [pays, setPays] = useState<string>(vue0.pays);
  const [comparer, setComparer] = useState<string | null>(vue0.comparer);
  const serie = useExplorerSeries(pays, EXPLORER_INDICATOR);
  // Toujours appele (regle des hooks). Sans comparaison il reprend la cle de
  // la serie principale, deja en cache : aucune requete de plus.
  const serieComparee = useExplorerSeries(comparer ?? pays, EXPLORER_INDICATOR);
  const comparaison = comparer && comparer !== pays ? serieComparee.data.chart : null;
  const { chart, vintageRows } = serie.data;

  const choisirPays = (code: string) => {
    setPays(code);
    // Comparer un pays a lui-meme ne montrerait qu'une courbe.
    if (code === comparer) setComparer(null);
  };

  const vueActuelle = (): Vue => ({
    pays,
    periode: range,
    type: chartType,
    comparer,
    revisions: showVintages,
  });

  const enregistrerVue = () => {
    try {
      localStorage.setItem(CLE_VUE, JSON.stringify(vueActuelle()));
      toast({
        title: "Vue enregistrée",
        description:
          "La page s'ouvrira sur ce pays et ces réglages à votre prochaine visite.",
      });
    } catch {
      toast({
        title: "Enregistrement impossible",
        description: "Ce navigateur refuse la sauvegarde locale (navigation privée ?).",
      });
    }
  };

  const partagerVue = () =>
    partagerLien("Explorateur de données · SIG", lienDeVue(vueActuelle()));

  const visibleRows = expanded ? vintageRows : vintageRows.slice(0, INITIAL_ROWS);
  const latest = vintageRows[0];

  /** Construit le jeu exporté à partir des options cochées. */
  const buildExportRows = () => {
    const base = includeVintages
      ? vintageRows.map((r) => ({
          period: r.year,
          value: r.latest,
          previousVintage: r.prev,
          change: r.change,
          firstRelease: r.first,
          observations: r.obs,
        }))
      : chart.map((d) => ({ period: String(d.year), value: d.value }));

    if (!includeMeta) return base;
    return base.map((row) => ({
      indicator: "Croissance du PIB réel (g.a.)",
      countryCode: pays,
      unit: "%",
      source: "IMF - WEO",
      ...row,
      ...(includeFootnotes ? { footnote: "Valeurs de démonstration, jeu statique." } : {}),
    }));
  };

  const handleDownload = () => {
    const rows = buildExportRows();
    const filename = `sig-real-gdp-growth-civ-${new Date().toISOString().slice(0, 10)}`;

    if (exportFormat === "CSV") {
      exportCsv(rows, filename);
      return;
    }

    const blob = new Blob([JSON.stringify(rows, null, 2)], {
      type: "application/json;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${filename}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6" {...sourceAttr(serie.fromApi)}>
      {/* ===== En-tête ===== */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t("page.data.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("page.data.subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="gap-2"
            onClick={enregistrerVue}
            title="Rouvrir la page sur ce pays et ces réglages"
          >
            <Star className="h-4 w-4" /> Enregistrer la vue
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="gap-2"
            onClick={partagerVue}
            title="Copier un lien qui rouvre cette vue"
          >
            <Share2 className="h-4 w-4" /> Partager
          </Button>
          <Button size="sm" className="gap-2" onClick={handleDownload}>
            <Download className="h-4 w-4" /> Télécharger
          </Button>
        </div>
      </div>

      {/* ===== Barre de filtres ===== */}
      <FilterBar
        pays={pays}
        onPays={choisirPays}
        comparer={comparer}
        onComparer={setComparer}
        source={serie.data.source}
        frequency={serie.data.frequency}
        range={serie.data.range}
      />

      {/* ===== Fiche indicateur + graphique =====
          La maquette met l'identite de la serie a gauche et le graphe a droite :
          on lit ce qu'on regarde avant de regarder la courbe. */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className={SECTION_PADDING}>
          <div className="flex flex-wrap items-center gap-2">
            <H>Croissance du PIB réel (g.a.)</H>
            <Badge className="bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400">
              Official
            </Badge>
          </div>
          <p className="mt-2 inline-flex items-center gap-1.5 text-sm">
            <Flag code={pays} size={16} />
            <span className="font-medium text-foreground">{nomPays(pays)}</span>
          </p>
          <p className="text-xs text-muted-foreground">IMF - World Economic Outlook</p>

          <p className="mt-4 text-4xl font-bold tabular-nums text-foreground">
            {latest ? latest.latest.toFixed(1) : "—"}%
          </p>
          <p className="text-xs text-muted-foreground">Dernier ({latest?.year ?? "n/d"})</p>

          {latest && (
            <p
              className={`mt-2 inline-flex items-center gap-1 text-sm font-medium ${
                latest.change >= 0
                  ? "text-green-600 dark:text-green-500"
                  : "text-red-600 dark:text-red-400"
              }`}
            >
              {latest.change >= 0 ? (
                <TrendingUp className="h-4 w-4" />
              ) : (
                <TrendingDown className="h-4 w-4" />
              )}
              {latest.change >= 0 ? "+" : ""}
              {latest.change.toFixed(1)} pp vs millésime précédent
            </p>
          )}

          <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3">
            {[
              ["Prochaine publication", nextRelease(chart)],
              ["Fréquence", serie.data.frequency === "Monthly" ? "Mensuelle" : "Trimestrielle"],
              ["Unité", "Pourcentage (%)"],
              ["Corrigé des variations saisonnières", "Oui"],
              ["Couverture", `${vintageRows.length} périodes`],
              ["Millésimes", `${latest?.obs ?? 0} sur la dernière période`],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-[11px] leading-tight text-muted-foreground">{k}</dt>
                <dd className="text-sm font-medium text-foreground">{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className={`${SECTION_PADDING} lg:col-span-2`}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {RANGES.map((r) => (
                <button
                  key={r.label}
                  onClick={() => setRange(r.label)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    range === r.label
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setChartType("line")}
                aria-label="Courbe"
                className={`rounded-md p-1.5 ${chartType === "line" ? "bg-muted text-primary" : "text-muted-foreground hover:text-foreground"}`}
              >
                <LineChart className="h-4 w-4" />
              </button>
              <button
                onClick={() => setChartType("bar")}
                aria-label="Barres"
                className={`rounded-md p-1.5 ${chartType === "bar" ? "bg-muted text-primary" : "text-muted-foreground hover:text-foreground"}`}
              >
                <BarChart3 className="h-4 w-4" />
              </button>
            </div>
          </div>

          <Chart type={chartType} range={range} data={chart} comparaison={comparaison} />

          {/* La legende annoncait « la zone grisee indique la prevision »,
              mais le graphique ne trace aucune zone grisee : la serie n'a pas
              de point de prevision. Elle laisse la place a la legende des
              deux pays quand on compare. */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
            <span>Source : IMF - WEO</span>
            {comparaison && comparer && (
              <span className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 rounded-full" style={{ background: COULEUR_SERIE }} />
                  {nomPays(pays)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 rounded-full" style={{ background: COULEUR_COMPAREE }} />
                  {nomPays(comparer)}
                </span>
              </span>
            )}
          </div>
        </div>
      </section>

      {/* ===== Valeurs et millésimes, pleine largeur ===== */}
      <section className={SECTION_PADDING}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <H>Valeurs et millésimes</H>
            <Info className="h-3.5 w-3.5 text-muted-foreground" />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>Afficher les révisions</span>
              <Switch checked={showVintages} onCheckedChange={setShowVintages} />
            </div>
            <Button variant="outline" size="sm" className="gap-2" onClick={handleDownload}>
              <Download className="h-4 w-4" /> Exporter le tableau
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-2 py-2 font-medium">Période</th>
                <th className="px-2 py-2 text-right font-medium">Dernier</th>
                {showVintages && (
                  <>
                    <th className="px-2 py-2 text-right font-medium">Précédent</th>
                    <th className="px-2 py-2 text-right font-medium">Change (pp)</th>
                    <th className="px-2 py-2 text-right font-medium">Il y a 3M</th>
                    <th className="px-2 py-2 text-right font-medium">Il y a 6M</th>
                    <th className="px-2 py-2 text-right font-medium">Il y a 1 an</th>
                  </>
                )}
                <th className="px-2 py-2 text-right font-medium">Millésimes</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((r) => (
                <tr key={r.year} className="border-b border-border/50 last:border-0">
                  <td className="px-2 py-2 font-medium text-foreground">{r.year}</td>
                  <td className="px-2 py-2 text-right font-semibold tabular-nums text-foreground">
                    {r.latest.toFixed(1)}
                  </td>
                  {showVintages && (
                    <>
                      <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">
                        {r.prev.toFixed(1)}
                      </td>
                      <td
                        className={`px-2 py-2 text-right tabular-nums ${
                          r.change > 0
                            ? "font-semibold text-green-600 dark:text-green-500"
                            : r.change < 0
                              ? "font-semibold text-red-600 dark:text-red-400"
                              : "text-muted-foreground"
                        }`}
                      >
                        {r.change > 0 ? "+" : ""}
                        {r.change.toFixed(1)}
                      </td>
                      {[3, 6, 12].map((months) => {
                        const value = serie.data.valueAsOf(r.year, months);
                        return (
                          <td
                            key={months}
                            className="px-2 py-2 text-right tabular-nums text-muted-foreground"
                          >
                            {value === null ? "—" : value.toFixed(1)}
                          </td>
                        );
                      })}
                    </>
                  )}
                  <td className="px-2 py-2 text-right tabular-nums text-muted-foreground">{r.obs}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
          <span className="text-xs text-muted-foreground">
            {visibleRows.length} période{visibleRows.length > 1 ? "s" : ""} sur {vintageRows.length}
          </span>
          {vintageRows.length > INITIAL_ROWS && (
            <Button variant="outline" size="sm" onClick={() => setExpanded((v) => !v)}>
              {expanded ? "Réduire l'historique" : "Charger plus d'historique"}
            </Button>
          )}
        </div>

        <p className="mt-2 text-[11px] text-muted-foreground">
          « Il y a 3M / 6M / 1 an » donne la valeur de la période <em>telle qu'on la connaissait</em>{" "}
          à cette date, pas la valeur d'une période antérieure. Un tiret signale qu&apos;aucun
          millésime n&apos;était publié.
        </p>
      </section>

      {/* ===== Source, calendrier, export ===== */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className={SECTION_PADDING}>
          <H>Source et méthodologie</H>
          <dl className="mt-3 space-y-2">
            {[
              ["Source", "IMF - World Economic Outlook"],
              ["Publication", "Avril 2026"],
              ["Prochaine", "21 mai 2026"],
              ["Couverture", `${vintageRows.length} périodes`],
              ["Fréquence", "Mensuelle"],
              ["Unité", "Pourcentage (%)"],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 border-b border-border/50 pb-1.5 text-xs last:border-0">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="text-right font-medium text-foreground">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Croissance annuelle du PIB réel, en monnaie locale constante. Les valeurs de prévision
            sont produites par le FMI et peuvent différer des notes pays.
          </p>
        </div>

        <div className={SECTION_PADDING}>
          <div className="flex items-center justify-between">
            <H>Calendrier de publication</H>
            <a href="/calendar" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              Calendrier complet <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-1 py-1.5 font-medium">Publication</th>
                <th className="px-1 py-1.5 font-medium">Période</th>
                <th className="px-1 py-1.5 font-medium">Statut</th>
              </tr>
            </thead>
            <tbody>
              {vintageRows.slice(0, 5).map((r, i) => (
                <tr key={r.year} className="border-b border-border/50 last:border-0">
                  <td className="px-1 py-2 text-xs tabular-nums text-muted-foreground">{r.first}</td>
                  <td className="px-1 py-2 text-xs text-foreground">{r.year}</td>
                  <td className="px-1 py-2">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${
                        i === 0 ? "text-blue-600 dark:text-blue-400" : "text-green-600 dark:text-green-500"
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full ${i === 0 ? "bg-blue-500" : "bg-green-500"}`}
                      />
                      {i === 0 ? "À venir" : "Publié"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className={SECTION_PADDING}>
          <H>Téléchargement et export</H>
          <p className="mt-2 text-xs text-muted-foreground">
            Télécharge l&apos;historique complet au format voulu.
          </p>
          <div className="mt-3 flex gap-1 rounded-lg bg-muted p-1">
            {EXPORT_FORMATS.map(({ id, enabled }) => (
              <button
                key={id}
                disabled={!enabled}
                onClick={() => enabled && setExportFormat(id as ExportFormat)}
                title={enabled ? undefined : "Disponible avec le backend (module 10)"}
                className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                  exportFormat === id
                    ? "bg-background text-foreground shadow-sm"
                    : enabled
                      ? "text-muted-foreground hover:text-foreground"
                      : "cursor-not-allowed text-muted-foreground/40"
                }`}
              >
                {id}
              </button>
            ))}
          </div>

          <div className="mt-3 space-y-2">
            {[
              ["Métadonnées", includeMeta, setIncludeMeta],
              ["Millésimes", includeVintages, setIncludeVintages],
              ["Notes de bas de page", includeFootnotes, setIncludeFootnotes],
            ].map(([label, checked, setter]) => (
              <label key={label as string} className="flex items-center gap-2 text-xs text-muted-foreground">
                <Checkbox
                  checked={checked as boolean}
                  onCheckedChange={(v) => (setter as (b: boolean) => void)(Boolean(v))}
                />
                {label as string}
              </label>
            ))}
          </div>

          <Button className="mt-4 w-full gap-2" size="sm" onClick={handleDownload}>
            <Download className="h-4 w-4" /> Télécharger ({exportFormat})
          </Button>

          <div className="mt-4 border-t border-border pt-3">
            <p className="text-xs font-medium text-foreground">Accès API</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Cet indicateur sera accessible via l&apos;API du module 10.
            </p>
          </div>
        </div>
      </section>

      {/* ===== Indicateurs liés, révisions, qualité ===== */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className={SECTION_PADDING}>
          <H>Indicateurs liés</H>
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-1 py-1.5 font-medium">Indicateur</th>
                <th className="px-1 py-1.5 text-right font-medium">Dernier</th>
                <th className="px-1 py-1.5 text-right font-medium">Variation</th>
              </tr>
            </thead>
            <tbody>
              {relatedIndicators.map((r) => (
                <tr key={r.name} className="border-b border-border/50 last:border-0">
                  <td className="px-1 py-2 text-xs text-foreground">{r.name}</td>
                  <td className="px-1 py-2 text-right text-xs font-semibold tabular-nums text-foreground">
                    {r.latest}
                  </td>
                  <td
                    className={`px-1 py-2 text-right text-xs font-medium tabular-nums ${
                      r.dir === "up"
                        ? "text-green-600 dark:text-green-500"
                        : "text-red-600 dark:text-red-400"
                    }`}
                  >
                    {r.yoy}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <a href="/indicators" className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            Explorer d&apos;autres indicateurs <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <div className={SECTION_PADDING}>
          <H>Historique des révisions</H>
          <p className="mt-1 text-xs text-muted-foreground">
            Dernière période : {latest?.year ?? "n/d"}, comment la valeur a changé d&apos;un
            millésime à l&apos;autre.
          </p>
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-1 py-1.5 font-medium">Millésime</th>
                <th className="px-1 py-1.5 text-right font-medium">Valeur</th>
                <th className="px-1 py-1.5 text-right font-medium">Change (pp)</th>
              </tr>
            </thead>
            <tbody>
              {(latest ? serie.data.vintagesFor(latest.year) : []).map(
                (v, i, all) => {
                  const older = all[i + 1];
                  const delta = older ? Math.round((v.value - older.value) * 10) / 10 : null;
                  return (
                    <tr key={v.vintageDate} className="border-b border-border/50 last:border-0">
                      <td className="px-1 py-2 text-xs tabular-nums text-muted-foreground">
                        {v.vintageDate}
                      </td>
                      <td className="px-1 py-2 text-right text-xs font-semibold tabular-nums text-foreground">
                        {v.value.toFixed(1)}
                      </td>
                      <td
                        className={`px-1 py-2 text-right text-xs tabular-nums ${
                          delta === null
                            ? "text-muted-foreground"
                            : delta > 0
                              ? "font-semibold text-green-600 dark:text-green-500"
                              : delta < 0
                                ? "font-semibold text-red-600 dark:text-red-400"
                                : "text-muted-foreground"
                        }`}
                      >
                        {delta === null ? "—" : `${delta > 0 ? "+" : ""}${delta.toFixed(1)}`}
                      </td>
                    </tr>
                  );
                }
              )}
            </tbody>
          </table>
          <p className="mt-2 text-[11px] text-muted-foreground">
            {revisionHistory.length} campagnes de révision connues sur la série.
          </p>
        </div>

        <div className={SECTION_PADDING}>
          <div className="flex items-center justify-between">
            <H>Qualité des données</H>
            <Badge className="bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400">
              High
            </Badge>
          </div>
          <ul className="mt-3 space-y-2 text-sm">
            {qaBadges.map((b) => (
              <li key={b} className="flex items-start gap-2 text-muted-foreground">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-600 dark:text-green-500" />
                <span className="text-xs">
                  <span className="font-medium text-foreground">{b} : </span>
                  {qualityDesc(b)}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex items-baseline justify-between border-t border-border pt-3">
            <span className="text-xs text-muted-foreground">Score global</span>
            <span className="text-lg font-bold tabular-nums text-foreground">95/100</span>
          </div>
        </div>
      </section>

      {/* ===== Notes et tags ===== */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className={`${SECTION_PADDING} lg:col-span-2`}>
          <H>Notes sur l’indicateur</H>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Des ruptures de série peuvent survenir lors d&apos;un changement de méthodologie ou
            d&apos;un rebasage. Les valeurs de prévision sont grisées sur le graphe et portent
            l&apos;indicateur <code className="text-foreground">isForecast</code> dans les données.
          </p>
        </div>

        <div className={SECTION_PADDING}>
          <H>Étiquettes</H>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {tags.map((tag) => (
              <span
                key={tag}
                className="cursor-pointer rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

function qualityDesc(name: string): string {
  switch (name) {
    case "Fraîcheur": return "Publiée dans les délais attendus.";
    case "Exactitude": return "Données source cohérentes et fiables.";
    case "Complétude": return "Aucune observation manquante sur la période.";
    case "Cohérence": return "Méthodologie stable dans le temps.";
    default: return "";
  }
}

/* ============ Filter Bar ============ */
function FilterBar({
  pays,
  onPays,
  comparer,
  onComparer,
  source,
  frequency,
  range,
}: {
  pays: string;
  onPays: (code: string) => void;
  comparer: string | null;
  onComparer: (code: string | null) => void;
  source: string;
  frequency: ExplorerSeries["frequency"];
  range: ExplorerSeries["range"];
}) {
  return (
    <div className="card-surface p-5">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div>
          <Label>Indicateur</Label>
          <Select defaultValue="gdp">
            <SelectTrigger className="mt-1 h-9 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="gdp">Croissance du PIB réel (g.a.)</SelectItem>
              <SelectItem value="inflation">Inflation (CPI %)</SelectItem>
              <SelectItem value="fiscal">Solde budgétaire (% GDP)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label>Pays / Région</Label>
          <Select value={pays} onValueChange={onPays}>
            <SelectTrigger className="mt-1 h-9 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {/* Le drapeau est dans chaque option : la valeur affichée
                  reprend celui du pays choisi. */}
              {EXPLORER_COUNTRIES.map((code) => (
                <SelectItem key={code} value={code}>
                  <span className="inline-flex items-center gap-1.5">
                    <Flag code={code} size={14} />
                    {nomPays(code)}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label>Source</Label>
          <Select defaultValue={source}>
            <SelectTrigger className="mt-1 h-9 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={source}>{source}</SelectItem>
              <SelectItem value="World Bank - WDI">World Bank - WDI</SelectItem>
              <SelectItem value="BCEAO">BCEAO</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label>Périodicité</Label>
          <Select defaultValue={frequency}>
            <SelectTrigger className="mt-1 h-9 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={frequency}>{libelleFrequence(frequency)}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        {/* Date range */}
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Calendar className="h-4 w-4" />
          <span className="rounded-md border border-border px-2 py-1.5 tabular-nums">
            {range.from}
          </span>
          <span>→</span>
          <span className="rounded-md border border-border px-2 py-1.5 tabular-nums">
            {range.to}
          </span>
        </div>

        {/* Cette rangee doublait les boutons de l'en-tete (Enregistrer,
            Partager, Exporter) et aucun ne fonctionnait, pas plus que
            l'interrupteur « Revisions », deja present et actif au-dessus du
            tableau des millesimes. Il reste la comparaison, qui marche. */}
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground sm:ml-auto">
          <span>Comparer avec</span>
          <Select
            value={comparer ?? "none"}
            onValueChange={(v) => onComparer(v === "none" ? null : v)}
          >
            <SelectTrigger className="h-8 w-[150px] text-xs" aria-label="Pays de comparaison">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Aucun</SelectItem>
              {EXPLORER_COUNTRIES.filter((code) => code !== pays).map((code) => (
                <SelectItem key={code} value={code}>
                  <span className="inline-flex items-center gap-1.5">
                    <Flag code={code} size={14} />
                    {nomPays(code)}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <label className="text-xs font-medium text-muted-foreground">{children}</label>;
}

/* ============ Chart ============ */

/** Bleu pour la serie choisie, ambre pour le pays compare : lisibles sur les deux themes. */
const COULEUR_SERIE = "#2563EB";
const COULEUR_COMPAREE = "#D97706";

/** 5.25 -> « 5,25 », -1 -> « −1 » : virgule et vrai signe moins. */
const fr = (v: number, decimales: number) =>
  v.toFixed(decimales).replace(".", ",").replace("-", "−");

/**
 * Une echelle a pas rond (0,5 · 1 · 2 · 2,5 · 5…). L'ancienne divisait
 * l'ecart en quatre parts egales puis arrondissait chaque graduation a
 * l'unite, d'ou deux « 5 % » l'un au-dessus de l'autre.
 */
function echelle(lo: number, hi: number) {
  const brut = (hi - lo) / 4 || 1;
  const pas = [0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50].find((p) => p >= brut) ?? 100;
  const bas = Math.floor(lo / pas) * pas;
  const haut = Math.ceil(hi / pas) * pas;
  const graduations: number[] = [];
  for (let v = bas; v <= haut + pas / 1000; v += pas) graduations.push(Number(v.toFixed(4)));
  const decimales = Number.isInteger(pas) ? 0 : Number.isInteger(pas * 2) ? 1 : 2;
  return { bas, haut: haut === bas ? bas + pas : haut, graduations, decimales };
}

function Chart({
  type,
  range,
  data,
  comparaison,
}: {
  type: "line" | "bar";
  range: RangeLabel;
  data: ExplorerSeries["chart"];
  comparaison?: ExplorerSeries["chart"] | null;
}) {
  // Le dessin se fait a la largeur reelle de son cadre. Avec une largeur
  // fixe de 560, le navigateur reduisait tout au telephone, textes compris,
  // et les dates de l'axe tombaient a cinq pixels de haut.
  const cadre = useRef<HTMLDivElement>(null);
  const [largeur, setLargeur] = useState(560);
  useEffect(() => {
    const el = cadre.current;
    if (!el) return;
    const obs = new ResizeObserver(([entree]) =>
      setLargeur(Math.max(240, Math.round(entree.contentRect.width)))
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  const W = largeur;
  const H = largeur < 420 ? 200 : 240;
  const pad = { top: 16, right: 18, bottom: 30, left: 44 };
  const points = RANGES.find((r) => r.label === range)?.points ?? Number.POSITIVE_INFINITY;
  // Au moins deux points : une polyligne a un sommet ne se trace pas, et le
  // calcul de x diviserait par zero.
  const visible = Number.isFinite(points)
    ? data.slice(-Math.max(2, points))
    : data;

  // Le pays compare est aligne periode par periode sur la serie principale :
  // une periode qu'il n'a pas reste vide, elle n'est pas inventee.
  const parPeriode = new Map((comparaison ?? []).map((d) => [d.year, d.value]));
  const compare = comparaison ? visible.map((d) => parPeriode.get(d.year) ?? null) : [];

  const valeurs = [
    ...visible.map((d) => d.value),
    ...compare.filter((v): v is number => v !== null),
  ];
  const vMin = Math.min(...valeurs);
  const vMax = Math.max(...valeurs);
  // Des barres partent toujours de zero, sinon leur hauteur ment : c'est
  // ce qui les faisait deborder sous l'axe, l'echelle commencant a 4 %
  // alors que les barres etaient tracees depuis 0 %. Une courbe, elle,
  // peut cadrer sur ses valeurs, avec un peu d'air au-dessus et au-dessous.
  const marge = (vMax - vMin) * 0.1 || 0.5;
  const { bas, haut, graduations, decimales } =
    type === "bar"
      ? echelle(Math.min(0, vMin), Math.max(0, vMax))
      : echelle(vMin - marge, vMax + marge);

  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;
  const y = (v: number) => pad.top + ((haut - v) / (haut - bas)) * innerH;
  const n = visible.length;
  const bande = innerW / n;
  // Une courbe va d'un bord a l'autre ; une barre est centree dans sa bande.
  // Les etiquettes suivent la meme regle, sans quoi elles se decalent des barres.
  const x = (i: number) =>
    type === "bar" ? pad.left + (i + 0.5) * bande : pad.left + (i / (n - 1)) * innerW;
  // Une date sur deux, trois… quand la place manque : environ 44 px par date,
  // sans quoi elles se chevauchent.
  const saut = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(innerW / 44))));

  const trace = (vals: (number | null)[]) =>
    vals
      .map((v, i) => (v === null ? null : `${x(i)},${y(v)}`))
      .filter(Boolean)
      .join(" ");

  const largeurBarre = comparaison ? bande * 0.32 : bande * 0.5;
  const zero = y(0);

  return (
    <div ref={cadre} className="w-full">
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block h-auto w-full" role="img" aria-label="Évolution de la série">
      {/* grille */}
      {graduations.map((val) => {
        const gy = y(val);
        return (
          <g key={val}>
            <line x1={pad.left} x2={W - pad.right} y1={gy} y2={gy} stroke="currentColor" className="stroke-border" strokeDasharray={val === 0 ? undefined : "3 3"} />
            <text x={pad.left - 6} y={gy + 3} textAnchor="end" fontSize="10" className="fill-muted-foreground tabular-nums">{`${fr(val, decimales)} %`}</text>
          </g>
        );
      })}

      {type === "line" ? (
        <>
          {comparaison && (
            <polyline points={trace(compare)} fill="none" stroke={COULEUR_COMPAREE} strokeWidth={2} strokeDasharray="5 4" strokeLinejoin="round" strokeLinecap="round" />
          )}
          <polyline points={trace(visible.map((d) => d.value))} fill="none" stroke={COULEUR_SERIE} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {visible.map((d, i) => (
            <circle key={d.year} cx={x(i)} cy={y(d.value)} r={3} fill={COULEUR_SERIE} className="cursor-pointer">
              <title>{`${d.year} : ${fr(d.value, 1)} %`}</title>
            </circle>
          ))}
        </>
      ) : (
        visible.map((d, i) => {
          const c = compare[i];
          const decale = comparaison ? largeurBarre / 2 + 1 : 0;
          return (
            <g key={d.year}>
              <rect x={x(i) - decale - largeurBarre / 2} y={Math.min(y(d.value), zero)} width={largeurBarre} height={Math.abs(zero - y(d.value))} fill={COULEUR_SERIE} rx="2">
                <title>{`${d.year} : ${fr(d.value, 1)} %`}</title>
              </rect>
              {comparaison && c !== null && c !== undefined && (
                <rect x={x(i) + 1} y={Math.min(y(c), zero)} width={largeurBarre} height={Math.abs(zero - y(c))} fill={COULEUR_COMPAREE} rx="2">
                  <title>{`${d.year} : ${fr(c, 1)} %`}</title>
                </rect>
              )}
            </g>
          );
        })
      )}

      {/* axe X */}
      {visible.map((d, i) =>
        i % saut === 0 ? (
          <text key={d.year} x={x(i)} y={H - 10} textAnchor="middle" fontSize="10" className="fill-muted-foreground tabular-nums">{d.year}</text>
        ) : null
      )}
    </svg>
    </div>
  );
}
