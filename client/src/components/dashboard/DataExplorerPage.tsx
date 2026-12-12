import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import {
  ArrowRight,
  BarChart3,
  Bookmark,
  ChevronRight,
  Download,
  LineChart,
  Share2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Flag } from "@/components/Flag";
import { Sparkline } from "@/components/dashboard/Sparkline";
import { BandeauMaquette } from "@/components/common/BandeauMaquette";
import {
  INDICATOR_POLARITY,
  STATIC_INDICATORS,
  getStaticHistory,
  type CatalogueEntry,
} from "@/data/mockData";
import { exportCsv } from "@/utils/exportCsv";
import { useExplorerSeries, type ExplorerSeries } from "@/api/explorer";
import { sourceAttr } from "@/api/useApiData";
import { useI18n } from "@/lib/i18n";
import {
  libelleCategorie,
  libelleFamille,
  libelleFrequence,
  nombreFr,
  nomPays,
} from "@/lib/libelles";
import { partagerLien } from "@/lib/partage";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

/* =========================================================================
 * Explorateur de donnees — module 3.
 *
 * Une serie (un pays, un indicateur), ses valeurs et ses millesimes. C'est
 * la seule page qui montre les revisions : une periode n'y a pas une valeur
 * mais une suite d'etats de connaissance.
 *
 * Refonte du 2026-12-11
 * ---------------------
 *  - Le selecteur « Indicateur » pilote enfin la serie. Il proposait trois
 *    libelles et ne commandait rien : la page restait sur la croissance du
 *    PIB quoi qu'on choisisse. Il propose maintenant les 24 indicateurs du
 *    catalogue, ranges par categorie, et le choix entraine le graphique, la
 *    liste des valeurs, les revisions, les chiffres cles, la fiche et
 *    l'export. Il entre dans la vue enregistree et dans le lien partage
 *    (`?indicateur=`), verifie comme les autres champs.
 *  - « Source » et « Periodicite » deviennent du texte. Une serie n'a qu'une
 *    source et qu'une periodicite : il n'y a rien a choisir, et un menu qui
 *    propose « World Bank - WDI » sans rien changer fait croire a un choix
 *    qui n'existe pas. La source annoncee etait « IMF - WEO » alors que les
 *    valeurs sont illustratives ; l'ecran dit desormais ce qu'elles sont
 *    (voir `SOURCE_SERIE`). La periodicite est lue sur les periodes
 *    elles-memes (voir `pasDeTemps`).
 *  - Mise en page alignee sur les autres pages : une bande de chiffres
 *    cles, le graphique pleine largeur, des listes au lieu de tableaux
 *    larges (celui des millesimes defilait de cote au telephone), des
 *    pastilles pour les reglages, et plus de badge « Official » ni de note
 *    « High · 95/100 » que rien ne calculait.
 *  - Les blocs qui portaient des chiffres ecrits a la main sont derives de
 *    la serie ou du catalogue : les indicateurs lies (« $81.45B », figes
 *    sur la Cote d'Ivoire quel que soit le pays), les « trois campagnes de
 *    revision » datees en anglais, un calendrier dont la premiere ligne
 *    etait « A venir » alors que sa date etait passee. Aucun chiffre n'est
 *    affiche qui ne vienne des donnees.
 * ========================================================================= */

/**
 * Pays proposes par le selecteur. Le choix pilote la serie, le drapeau et le
 * nom affiches : auparavant le selecteur ne commandait rien, le drapeau
 * ivoirien etait ecrit en dur et les chiffres restaient ceux de la Cote
 * d'Ivoire quand on choisissait le Senegal.
 */
const EXPLORER_COUNTRIES = ["CIV", "SEN", "GHA"] as const;

/** L'indicateur ouvert par defaut : celui que la page montrait seul jusqu'ici. */
const INDICATEUR_DEFAUT = "real_gdp_growth";

/**
 * Ce que sont les valeurs de cette page, dans les deux modes. Le jeu
 * statique est fabrique, et la base a ete remplie depuis lui (chaque ligne
 * porte `source = 'SIG-MOCK'`). Le champ `source` des observations
 * statiques dit « BCEAO » ou « IMF » selon le pays : l'afficher ferait
 * passer un chiffre invente pour une publication de la BCEAO.
 */
const SOURCE_SERIE = "SIG (données illustratives)";

/*
 * La serie, ses millesimes et ses metadonnees viennent de
 * `useExplorerSeries` (`@/api/explorer`) : du backend quand il repond, du
 * jeu statique sinon.
 */

/* =========================================================================
 * Catalogue, unites et mise en forme
 * ========================================================================= */

const ficheIndicateur = (code: string): CatalogueEntry | undefined =>
  STATIC_INDICATORS.find((i) => i.code === code);

const estIndicateur = (c: unknown): c is string =>
  typeof c === "string" && STATIC_INDICATORS.some((i) => i.code === c);

/** Les indicateurs du catalogue, groupes par categorie, dans l'ordre du catalogue. */
const GROUPES_INDICATEURS: { categorie: string; indicateurs: CatalogueEntry[] }[] = (() => {
  const groupes = new Map<string, CatalogueEntry[]>();
  for (const i of STATIC_INDICATORS) {
    groupes.set(i.category, [...(groupes.get(i.category) ?? []), i]);
  }
  return Array.from(groupes, ([categorie, indicateurs]) => ({ categorie, indicateurs }));
})();

/**
 * L'unite d'un indicateur, sous les formes dont l'ecran a besoin. Le
 * graphique ecrivait « % » en dur sur son axe : un indice PMI a 51 y serait
 * devenu « 51 % » des qu'on pouvait choisir l'indicateur.
 */
interface Unite {
  /** Dans la fiche : « Pourcentage (%) ». */
  libelle: string;
  /** Dans une phrase : « valeurs en % du PIB ». */
  phrase: string;
  /** Apres un nombre : « 5,8 % », « 6,5 mois », rien pour un indice. */
  apres: string;
  /** Sur l'axe du graphique, ou la place manque : « % » seul. */
  axe: string;
  /** L'unite d'un ecart : des points, ou des mois. */
  ecart: string;
}

function uniteDe(unit: string | undefined): Unite {
  const u = (unit ?? "").trim();
  switch (u) {
    case "%":
      return { libelle: "Pourcentage (%)", phrase: "en %", apres: "\u00a0%", axe: "\u00a0%", ecart: "pt" };
    case "% PIB":
      return { libelle: "Pourcentage du PIB", phrase: "en % du PIB", apres: "\u00a0% du PIB", axe: "\u00a0%", ecart: "pt" };
    case "idx":
      return { libelle: "Indice", phrase: "en points d'indice", apres: "", axe: "", ecart: "pt" };
    case "mois":
      return { libelle: "Mois", phrase: "en mois", apres: "\u00a0mois", axe: "", ecart: "mois" };
    default:
      return {
        libelle: u || "n/d",
        phrase: u ? `en ${u}` : "sans unité précisée",
        apres: u ? `\u00a0${u}` : "",
        axe: "",
        ecart: "pt",
      };
  }
}

/** « 5,8 % », « −3,2 % du PIB », « 51,2 » pour un indice. */
const valeurFr = (v: number, u: Unite) => `${nombreFr(v, 1)}${u.apres}`;

/** « +0,2 pt », « −0,3 mois ». */
const ecartFr = (v: number, u: Unite) => `${nombreFr(v, 1, true)}\u00a0${u.ecart}`;

/**
 * Vert quand l'ecart va dans le bon sens pour l'indicateur, rouge sinon :
 * une hausse de la croissance est une bonne nouvelle, une hausse de
 * l'inflation ou de la dette une mauvaise. Le sens vient du catalogue ; il
 * etait ignore, et toute hausse s'affichait en vert.
 */
function tonEcart(v: number, indicateur: string): string {
  if (Math.abs(v) < 0.05) return "text-muted-foreground";
  const hausseFavorable = INDICATOR_POLARITY[indicateur] !== "lowerBetter";
  return (v > 0) === hausseFavorable
    ? "text-green-600 dark:text-green-400"
    : "text-red-600 dark:text-red-400";
}

/** « 2026-07 » -> « juil. 2026 » ; `long` : « juillet 2026 ». */
function moisFr(period: string, forme: "court" | "long" = "court"): string {
  const [annee, mois] = period.split("-").map(Number);
  if (!annee || !mois) return period;
  return new Date(annee, mois - 1, 1).toLocaleDateString("fr-FR", {
    month: forme === "long" ? "long" : "short",
    year: "numeric",
  });
}

/**
 * « 2026-04-01 » -> « 1 avr. 2026 ». `jourCourt` (libelles) omet l'annee,
 * ce qui ne va pas ici : les millesimes d'une meme periode s'etalent sur
 * deux ans, et « 1 juil. » designerait aussi bien 2025 que 2026.
 */
function dateFr(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso || "n/d";
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

/** Nombre de mois entre deux periodes `YYYY-MM`. */
function moisEntre(a: string, b: string): number {
  const [ya, ma] = a.split("-").map(Number);
  const [yb, mb] = b.split("-").map(Number);
  return (yb - ya) * 12 + (mb - ma);
}

/**
 * Le pas de la serie, en mois, lu sur ses periodes : 1 mensuel, 3
 * trimestriel, 12 annuel. On le lit sur les donnees et non sur le
 * catalogue parce que les deux divergent aujourd'hui : cinq indicateurs y
 * sont declares trimestriels (compte courant, solde budgetaire, dette…)
 * alors que leurs series ont un point par mois. Annoncer « trimestrielle »
 * au-dessus de douze points mensuels contredirait ce que l'ecran montre.
 */
function pasDeTemps(chart: ExplorerSeries["chart"]): number | null {
  const ecarts = chart
    .slice(1)
    .map((d, i) => moisEntre(chart[i].year, d.year))
    .filter((e) => Number.isFinite(e) && e > 0);
  return ecarts.length ? Math.min(...ecarts) : null;
}

const PERIODICITE: Record<number, string> = {
  1: "Mensuelle",
  3: "Trimestrielle",
  6: "Semestrielle",
  12: "Annuelle",
};

/* =========================================================================
 * Reglages
 * ========================================================================= */

/** Nombre de periodes affichees avant « Afficher les N periodes ». */
const INITIAL_ROWS = 8;

/**
 * Fenetres du graphique. `label` est la valeur gardee dans la vue et le lien
 * (`?periode=12M`) : la changer casserait les vues deja enregistrees. Seul
 * `texte` s'affiche.
 */
const RANGES = [
  { label: "3M", texte: "3 mois", points: 3 },
  { label: "6M", texte: "6 mois", points: 6 },
  { label: "12M", texte: "12 mois", points: 12 },
  { label: "Max", texte: "Tout", points: Number.POSITIVE_INFINITY },
] as const;

type RangeLabel = (typeof RANGES)[number]["label"];

/**
 * Excel et SDMX exigent le generateur cote backend (module 10). Ils etaient
 * affiches en boutons grises ; ils sont maintenant dits en une phrase, pour
 * qu'aucun bouton ne semble proposer ce qu'il ne fait pas.
 */
type ExportFormat = "CSV" | "JSON";
const FORMATS: ExportFormat[] = ["CSV", "JSON"];

/* -------------------------------------------------------------------------
 * La vue : ce que « Enregistrer la vue » garde et ce que « Partager » met
 * dans le lien. Ces deux boutons n'avaient aucun `onClick`.
 *
 * Ordre de lecture a l'ouverture : 1. le lien partage (`?pays=…`,
 * `?indicateur=…` — un seul champ suffit), 2. la vue enregistree sur ce
 * navigateur, 3. la vue par defaut. Chaque champ est verifie : un lien
 * modifie a la main ne doit pas casser la page.
 * ------------------------------------------------------------------------- */

interface Vue {
  pays: string;
  indicateur: string;
  periode: RangeLabel;
  type: "line" | "bar";
  comparer: string | null;
  revisions: boolean;
}

const CLE_VUE = "sig-explorateur-vue";

const VUE_DEFAUT: Vue = {
  pays: EXPLORER_COUNTRIES[0],
  indicateur: INDICATEUR_DEFAUT,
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
    // Une vue enregistree avant le 2026-12-11 n'a pas ce champ : elle
    // rouvre la croissance du PIB, qui etait alors le seul indicateur.
    indicateur: estIndicateur(brut.indicateur) ? brut.indicateur : VUE_DEFAUT.indicateur,
    periode: RANGES.some((r) => r.label === brut.periode)
      ? (brut.periode as RangeLabel)
      : VUE_DEFAUT.periode,
    type: brut.type === "bar" || brut.type === "barres" ? "bar" : "line",
    comparer,
    revisions: brut.revisions !== false && brut.revisions !== "0",
  };
}

/** Les champs d'un lien de vue : la presence d'un seul fait primer le lien. */
const CHAMPS_LIEN = ["pays", "indicateur", "periode", "type", "comparer", "revisions"];

function vueInitiale(): Vue {
  const q = new URLSearchParams(window.location.search);
  if (CHAMPS_LIEN.some((champ) => q.has(champ))) return nettoyerVue(Object.fromEntries(q));
  try {
    const enregistree = JSON.parse(localStorage.getItem(CLE_VUE) ?? "null");
    if (enregistree && typeof enregistree === "object") return nettoyerVue(enregistree);
  } catch {
    // Valeur illisible : on repart de la vue par defaut.
  }
  return VUE_DEFAUT;
}

/** Le lien de la vue : l'ouvrir redonne le meme pays, le meme indicateur, la meme periode, le meme graphique. */
function lienDeVue(v: Vue): string {
  const q = new URLSearchParams({
    pays: v.pays,
    indicateur: v.indicateur,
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
 * C'est une estimation, et l'ecran le dit.
 */
function nextRelease(chart: ExplorerSeries["chart"]): string {
  const last = chart[chart.length - 1]?.year;
  if (!last) return "n/d";
  const [year, month] = last.split("-").map(Number);
  if (!year || !month) return "n/d";
  const next = new Date(year, month, 15);
  return next.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/* =========================================================================
 * Styles partages de la page
 * ========================================================================= */

const SELECT =
  "h-8 w-full min-w-0 rounded-md border border-border bg-background px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring";

/** Pastille de reglage : meme dessin que les filtres de Themes et du screener. */
const pastille = (actif: boolean) =>
  cn(
    "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    actif
      ? "border-primary bg-primary/10 text-primary"
      : "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground"
  );

const ENTETE_LISTE =
  "hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground";

/* Valeurs et millesimes, grand ecran : periode, valeur, precedent, revision,
   connue il y a 3 mois / 6 mois / 1 an, nombre de millesimes. Sans les
   revisions : periode, valeur, millesimes. En dessous, des blocs compacts. */
const COLONNES_REVISIONS =
  "lg:grid lg:grid-cols-[minmax(0,1fr)_4rem_4.5rem_4.5rem_4rem_4rem_4rem_4.5rem] lg:gap-3";
const COLONNES_VALEURS = "lg:grid lg:grid-cols-[minmax(0,1fr)_6rem_6rem] lg:gap-3";

/* Historique des revisions : date du millesime, nature, valeur, revision. */
const COLONNES_MILLESIMES =
  "sm:grid sm:grid-cols-[minmax(0,1fr)_6rem_4.5rem_5rem] sm:items-center sm:gap-3";

/* Publications recentes : periode, 1re publication, dernier millesime, nombre. */
const COLONNES_PUBLICATIONS =
  "sm:grid sm:grid-cols-[minmax(0,1fr)_7rem_7rem_4.5rem] sm:items-center sm:gap-3";

/* =========================================================================
 * Page
 * ========================================================================= */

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
  const [indicateur, setIndicateur] = useState<string>(vue0.indicateur);
  const [comparer, setComparer] = useState<string | null>(vue0.comparer);
  const serie = useExplorerSeries(pays, indicateur);
  // Toujours appele (regle des hooks). Sans comparaison il reprend la cle de
  // la serie principale, deja en cache : aucune requete de plus.
  const serieComparee = useExplorerSeries(comparer ?? pays, indicateur);
  const comparaison = comparer && comparer !== pays ? serieComparee.data.chart : null;
  const { chart, vintageRows, vintagesFor, valueAsOf } = serie.data;

  // L'indicateur est verifie a l'ouverture (`nettoyerVue`) et a chaque
  // choix : la fiche existe. Pas de repli sur un autre indicateur s'il
  // manquait — on afficherait ses metadonnees sous un autre nom.
  const fiche = ficheIndicateur(indicateur);
  const nomIndicateur = fiche?.name ?? indicateur;
  const unite = uniteDe(fiche?.unit);
  const haut = useRef<HTMLDivElement>(null);

  /* Ce qui se derive de la serie entiere : periodicite, completude,
     nombre de millesimes, et le millesime courant de la derniere periode. */
  const derive = useMemo(() => {
    const pas = pasDeTemps(chart);
    const premiere = chart[0]?.year;
    const derniere = chart[chart.length - 1]?.year;
    const attendues =
      pas && premiere && derniere ? Math.round(moisEntre(premiere, derniere) / pas) + 1 : chart.length;
    const dates = new Set(
      vintageRows.flatMap((r) => vintagesFor(r.year).map((v) => v.vintageDate))
    );
    return {
      periodicite: (pas !== null && PERIODICITE[pas]) || libelleFrequence(serie.data.frequency),
      manquantes: Math.max(0, attendues - chart.length),
      millesimes: dates.size,
      courant: vintageRows[0] ? vintagesFor(vintageRows[0].year)[0] : undefined,
    };
    // `serie.data` est memoise par le hook : il ne change qu'avec la serie.
  }, [serie.data]);

  /* Les indicateurs de la meme categorie, pour le meme pays. Leurs valeurs
     sont lues dans le jeu statique, comme le fait la page Themes : une
     requete par indicateur pour cinq lignes reproduirait le N+1 que
     l'API layer evite partout ailleurs. Le bloc le dit par son propre
     `data-source`. */
  const lies = useMemo(() => {
    if (!fiche) return [];
    return STATIC_INDICATORS.filter((i) => i.category === fiche.category && i.code !== fiche.code)
      .slice(0, 5)
      .map((i) => {
        const historique = getStaticHistory(pays, i.code);
        const dernier = historique[historique.length - 1];
        const precedent = historique[historique.length - 2];
        return {
          fiche: i,
          dernier: dernier ? dernier.value : null,
          ecart:
            dernier && precedent ? Math.round((dernier.value - precedent.value) * 10) / 10 : null,
          spark: historique.map((o) => o.value),
        };
      });
  }, [fiche, pays]);

  const choisirPays = (code: string) => {
    setPays(code);
    // Comparer un pays a lui-meme ne montrerait qu'une courbe.
    if (code === comparer) setComparer(null);
  };

  const choisirIndicateur = (code: string) => {
    if (estIndicateur(code)) setIndicateur(code);
  };

  /** Depuis « Indicateurs lies » : on change de serie et on remonte la voir. */
  const explorerIndicateur = (code: string) => {
    choisirIndicateur(code);
    haut.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const vueActuelle = (): Vue => ({
    pays,
    indicateur,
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
          "La page s'ouvrira sur ce pays, cet indicateur et ces réglages à votre prochaine visite.",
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

  /* Chiffres cles. */
  const dernier = chart[chart.length - 1];
  const avant = chart[chart.length - 2];
  const surUnMois =
    dernier && avant ? Math.round((dernier.value - avant.value) * 10) / 10 : null;
  const revise = latest !== undefined && latest.obs > 1;
  const dernierCompare = comparaison ? comparaison[comparaison.length - 1] : undefined;
  const millesimesDernier = latest ? vintagesFor(latest.year) : [];

  /** Construit le jeu exporte a partir des options cochees. */
  const buildExportRows = () => {
    const base: Record<string, string | number>[] = includeVintages
      ? vintageRows.map((r) => ({
          "Période": r.year,
          "Valeur": r.latest,
          "Millésime précédent": r.prev,
          [`Révision (${unite.ecart})`]: r.change,
          "Première publication": r.first,
          "Millésimes": r.obs,
        }))
      : chart.map((d) => ({ "Période": d.year, "Valeur": d.value }));

    const avecMeta = includeMeta
      ? base.map((row) => ({
          "Indicateur": nomIndicateur,
          "Code indicateur": indicateur,
          "Pays": nomPays(pays),
          "Code pays": pays,
          "Unité": unite.libelle,
          "Source": SOURCE_SERIE,
          ...row,
        }))
      : base;
    // La note ne dependait que des metadonnees : cochee seule, elle ne
    // faisait rien. Elle s'ajoute maintenant dans tous les cas.
    return includeFootnotes
      ? avecMeta.map((row) => ({ ...row, "Note": "Valeurs illustratives, pas des mesures." }))
      : avecMeta;
  };

  const handleDownload = () => {
    const rows = buildExportRows();
    const filename = `sig-${indicateur.replace(/_/g, "-")}-${pays.toLowerCase()}-${new Date()
      .toISOString()
      .slice(0, 10)}`;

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

  const optionsExport = [
    { label: "Métadonnées", checked: includeMeta, set: setIncludeMeta },
    { label: "Millésimes et révisions", checked: includeVintages, set: setIncludeVintages },
    { label: "Notes", checked: includeFootnotes, set: setIncludeFootnotes },
  ];

  const couverture = `${moisFr(serie.data.range.from)} → ${moisFr(serie.data.range.to)}`;

  return (
    <div ref={haut} className="scroll-mt-4 space-y-6" {...sourceAttr(serie.fromApi)}>
      {/* ===== En-tête ===== */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t("page.data.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("page.data.subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button
            variant="outline"
            size="sm"
            className="gap-2"
            onClick={enregistrerVue}
            title="Rouvrir la page sur ce pays, cet indicateur et ces réglages"
          >
            <Bookmark className="h-4 w-4" /> Enregistrer la vue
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
          <Button
            size="sm"
            className="gap-2"
            onClick={handleDownload}
            title={`Télécharger la série au format ${exportFormat}`}
          >
            <Download className="h-4 w-4" /> Télécharger
          </Button>
        </div>
      </div>

      {/* ===== Choix de la série =====
          Trois menus qui agissent, puis ce qui ne se choisit pas, dit en
          clair : la source et la periodicite d'une serie sont uniques. */}
      <section className="card-surface overflow-hidden" aria-label="Choix de la série">
        <div className="grid grid-cols-1 gap-3 px-4 py-3 sm:grid-cols-3 print:hidden">
          <Champ label="Indicateur" htmlFor="explorateur-indicateur">
            <select
              id="explorateur-indicateur"
              value={indicateur}
              onChange={(e) => choisirIndicateur(e.target.value)}
              className={SELECT}
            >
              {GROUPES_INDICATEURS.map(({ categorie, indicateurs }) => (
                <optgroup key={categorie} label={libelleCategorie(categorie)}>
                  {indicateurs.map((i) => (
                    <option key={i.code} value={i.code}>
                      {i.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </Champ>

          <Champ label="Pays" htmlFor="explorateur-pays">
            <span className="flex items-center gap-2">
              <Flag code={pays} size={16} />
              <select
                id="explorateur-pays"
                value={pays}
                onChange={(e) => choisirPays(e.target.value)}
                className={SELECT}
              >
                {EXPLORER_COUNTRIES.map((code) => (
                  <option key={code} value={code}>
                    {nomPays(code)}
                  </option>
                ))}
              </select>
            </span>
          </Champ>

          <Champ label="Comparer avec" htmlFor="explorateur-comparer">
            <span className="flex items-center gap-2">
              {comparer && <Flag code={comparer} size={16} />}
              <select
                id="explorateur-comparer"
                value={comparer ?? "none"}
                onChange={(e) => setComparer(e.target.value === "none" ? null : e.target.value)}
                className={SELECT}
              >
                <option value="none">Aucun pays</option>
                {EXPLORER_COUNTRIES.filter((code) => code !== pays).map((code) => (
                  <option key={code} value={code}>
                    {nomPays(code)}
                  </option>
                ))}
              </select>
            </span>
          </Champ>
        </div>

        <p className="flex flex-wrap gap-x-5 gap-y-1 border-t border-border px-4 py-2 text-xs text-muted-foreground print:border-t-0">
          <span>
            Source : <span className="font-medium text-foreground">{SOURCE_SERIE}</span>
          </span>
          <span>
            Périodicité :{" "}
            <span className="font-medium text-foreground">{derive.periodicite.toLowerCase()}</span>
          </span>
          <span>
            Couverture : <span className="font-medium tabular-nums text-foreground">{couverture}</span>
          </span>
        </p>
      </section>

      {/* ===== Chiffres clés ===== */}
      <section
        aria-label="Chiffres clés"
        className="card-surface grid grid-cols-2 gap-px overflow-hidden bg-border lg:grid-cols-4 [&>*]:bg-card"
      >
        <Chiffre label="Dernière valeur" {...partiesValeur(dernier?.value, unite)}>
          <Note>
            {dernier ? moisFr(dernier.year) : "n/d"}
            {derive.courant?.isForecast ? " · prévision" : ""}
          </Note>
          {comparer && dernierCompare && (
            <Note>
              {nomPays(comparer)} : {valeurFr(dernierCompare.value, unite)}
              {dernier && dernierCompare.year !== dernier.year
                ? ` (${moisFr(dernierCompare.year)})`
                : ""}
            </Note>
          )}
        </Chiffre>

        <Chiffre
          label="Sur un mois"
          valeur={surUnMois === null ? "—" : nombreFr(surUnMois, 1, true)}
          suffixe={surUnMois === null ? undefined : unite.ecart}
          ton={surUnMois === null ? undefined : tonEcart(surUnMois, indicateur)}
        >
          <Note>{avant ? `par rapport à ${moisFr(avant.year)}` : "une seule période"}</Note>
        </Chiffre>

        <Chiffre
          label="Dernière révision"
          valeur={revise ? nombreFr(latest.change, 1, true) : "Aucune"}
          suffixe={revise ? unite.ecart : undefined}
          ton={revise ? tonEcart(latest.change, indicateur) : "text-muted-foreground"}
        >
          <Note>
            {revise
              ? `chiffre de ${moisFr(latest.year)}, entre ses deux derniers millésimes`
              : "un seul millésime publié"}
          </Note>
        </Chiffre>

        <Chiffre label="Prochaine publication" valeur={nextRelease(chart)}>
          <Note>estimée : un mois après la dernière période</Note>
        </Chiffre>
      </section>

      {/* ===== Graphique ===== */}
      <section className="card-surface overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-foreground">{nomIndicateur}</h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
              <Flag code={pays} size={14} />
              <span>{nomPays(pays)}</span>
              {comparaison && comparer && (
                <>
                  <span>comparé à</span>
                  <Flag code={comparer} size={14} />
                  <span>{nomPays(comparer)}</span>
                </>
              )}
              <span>· valeurs {unite.phrase}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 print:hidden">
            <div role="group" aria-label="Période affichée" className="flex flex-wrap gap-1.5">
              {RANGES.map((r) => (
                <button
                  key={r.label}
                  type="button"
                  aria-pressed={range === r.label}
                  onClick={() => setRange(r.label)}
                  className={pastille(range === r.label)}
                >
                  {r.texte}
                </button>
              ))}
            </div>
            <div role="group" aria-label="Type de graphique" className="flex gap-1.5">
              <button
                type="button"
                aria-pressed={chartType === "line"}
                onClick={() => setChartType("line")}
                className={pastille(chartType === "line")}
              >
                <LineChart className="h-3.5 w-3.5" aria-hidden="true" /> Courbe
              </button>
              <button
                type="button"
                aria-pressed={chartType === "bar"}
                onClick={() => setChartType("bar")}
                className={pastille(chartType === "bar")}
              >
                <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" /> Barres
              </button>
            </div>
          </div>
        </div>

        <div className="px-4 pb-3">
          {chart.length >= 2 ? (
            <Chart
              type={chartType}
              range={range}
              data={chart}
              comparaison={comparaison}
              unite={unite}
              noms={{ serie: nomPays(pays), comparee: comparer ? nomPays(comparer) : null }}
              titre={`${nomIndicateur}, ${nomPays(pays)}${comparaison && comparer ? ` et ${nomPays(comparer)}` : ""}`}
            />
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Pas assez de points pour tracer la série.
            </p>
          )}
        </div>

        {/* La legende annoncait « la zone grisee indique la prevision »,
            mais le graphique ne trace aucune zone grisee. Elle laisse la
            place a la legende des deux pays quand on compare. */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2 text-xs text-muted-foreground">
          <span>Source : {SOURCE_SERIE}</span>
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
      </section>

      {/* ===== Valeurs et millésimes =====
          Une liste a colonnes sur grand ecran, un bloc de deux ou trois
          lignes par periode au telephone : le tableau a huit colonnes y
          defilait de cote. */}
      <Bloc
        titre="Valeurs et millésimes"
        sousTitre={
          <>
            Un millésime est la valeur telle qu&apos;elle était publiée à une date donnée : une même
            période peut être révisée plusieurs fois. Valeurs {unite.phrase}
            {showVintages ? `, révisions en ${unite.ecart === "pt" ? "points" : unite.ecart}` : ""}.
          </>
        }
        action={
          <button
            type="button"
            aria-pressed={showVintages}
            onClick={() => setShowVintages((v) => !v)}
            className={cn(pastille(showVintages), "print:hidden")}
          >
            Afficher les révisions
          </button>
        }
      >
        <div
          className={cn(
            ENTETE_LISTE,
            "lg:items-end",
            showVintages ? COLONNES_REVISIONS : COLONNES_VALEURS
          )}
        >
          <span>Période</span>
          <span className="text-right">Valeur</span>
          {showVintages && (
            <>
              <span className="text-right">Précédent</span>
              <span className="text-right">Révision</span>
              <span className="text-right leading-tight">
                Il y a<br />3 mois
              </span>
              <span className="text-right leading-tight">
                Il y a<br />6 mois
              </span>
              <span className="text-right leading-tight">
                Il y a<br />1 an
              </span>
            </>
          )}
          <span className="text-right">Millésimes</span>
        </div>

        <ul className="divide-y divide-border border-t border-border lg:border-t-0">
          {visibleRows.map((r) => {
            const prevision = vintagesFor(r.year)[0]?.isForecast ?? false;
            const connues = [3, 6, 12].map((mois) => valueAsOf(r.year, mois));
            const aRevision = r.obs > 1;
            const revision = aRevision ? (
              <span className={cn("tabular-nums", tonEcart(r.change, indicateur))}>
                {nombreFr(r.change, 1, true)}
              </span>
            ) : (
              <span className="text-muted-foreground">—</span>
            );
            const periode = (
              <span className="text-sm font-medium text-foreground">
                {moisFr(r.year)}
                {prevision && <MarquePrevision />}
              </span>
            );
            const nb = `${r.obs} millésime${r.obs > 1 ? "s" : ""}`;
            const tiret = (v: number | null) => (v === null ? "—" : nombreFr(v));

            return (
              <li key={r.year} className="px-4 py-2.5">
                {/* Grand écran : une ligne de colonnes */}
                <div
                  className={cn(
                    "hidden lg:items-center",
                    showVintages ? COLONNES_REVISIONS : COLONNES_VALEURS
                  )}
                >
                  {periode}
                  <span className="text-right text-sm font-semibold tabular-nums text-foreground">
                    {nombreFr(r.latest)}
                  </span>
                  {showVintages && (
                    <>
                      <span className="text-right text-sm tabular-nums text-muted-foreground">
                        {aRevision ? nombreFr(r.prev) : "—"}
                      </span>
                      <span className="text-right text-sm">{revision}</span>
                      {connues.map((v, i) => (
                        <span key={i} className="text-right text-sm tabular-nums text-muted-foreground">
                          {tiret(v)}
                        </span>
                      ))}
                    </>
                  )}
                  <span className="text-right text-sm tabular-nums text-muted-foreground">{r.obs}</span>
                </div>

                {/* Téléphone et tablette : un bloc compact */}
                <div className="lg:hidden">
                  <div className="flex items-baseline justify-between gap-3">
                    {periode}
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                      {valeurFr(r.latest, unite)}
                    </span>
                  </div>
                  {showVintages ? (
                    <>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {aRevision ? (
                          <>
                            Précédent <span className="tabular-nums">{nombreFr(r.prev)}</span> · révision{" "}
                            {revision}
                          </>
                        ) : (
                          "Pas de révision"
                        )}{" "}
                        · {nb}
                      </p>
                      <p className="text-xs tabular-nums text-muted-foreground">
                        Connue il y a 3 mois : {tiret(connues[0])} · 6 mois : {tiret(connues[1])} · 1 an :{" "}
                        {tiret(connues[2])}
                      </p>
                    </>
                  ) : (
                    <p className="mt-0.5 text-xs text-muted-foreground">{nb}</p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-2.5">
          <p className="text-xs text-muted-foreground">
            {visibleRows.length} période{visibleRows.length > 1 ? "s" : ""} sur {vintageRows.length}
          </p>
          {vintageRows.length > INITIAL_ROWS && (
            <Button
              variant="outline"
              size="sm"
              className="h-8 print:hidden"
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? "Réduire" : `Afficher les ${vintageRows.length} périodes`}
            </Button>
          )}
        </div>

        {showVintages && (
          <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
            « Il y a 3 mois / 6 mois / 1 an » donne la valeur de la période{" "}
            <em>telle qu&apos;on la connaissait</em> à cette date, pas la valeur d&apos;une période
            antérieure. Un tiret signale qu&apos;aucun millésime n&apos;était encore publié ; « prév. »,
            que le dernier chiffre connu a été publié avant la fin de la période.
          </p>
        )}
      </Bloc>

      {/* ===== Révisions du dernier chiffre + publications récentes ===== */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Bloc
          titre="Historique des révisions"
          sousTitre={
            latest
              ? `Comment le chiffre de ${moisFr(latest.year, "long")} a changé d'un millésime à l'autre`
              : undefined
          }
        >
          {millesimesDernier.length > 0 ? (
            <>
              <div className={cn(ENTETE_LISTE, COLONNES_MILLESIMES)}>
                <span>Publié le</span>
                <span>Nature</span>
                <span className="text-right">Valeur</span>
                <span className="text-right">Révision</span>
              </div>
              <ul className="divide-y divide-border border-t border-border sm:border-t-0">
                {millesimesDernier.map((v, i, tous) => {
                  const plusAncien = tous[i + 1];
                  const delta = plusAncien
                    ? Math.round((v.value - plusAncien.value) * 10) / 10
                    : null;
                  const ecart =
                    delta === null ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      <span className={cn("tabular-nums", tonEcart(delta, indicateur))}>
                        {ecartFr(delta, unite)}
                      </span>
                    );
                  return (
                    <li key={v.vintageDate} className={cn("px-4 py-2.5 text-sm", COLONNES_MILLESIMES)}>
                      <span className="flex items-baseline justify-between gap-3 sm:block">
                        <span className="tabular-nums text-foreground">{dateFr(v.vintageDate)}</span>
                        <span className="shrink-0 font-semibold tabular-nums text-foreground sm:hidden">
                          {valeurFr(v.value, unite)}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground sm:mt-0">
                        {v.isForecast ? "Prévision" : "Estimation"}
                        <span className="sm:hidden">
                          {" · "}
                          {delta === null ? "premier chiffre publié" : <>révision {ecart}</>}
                        </span>
                      </span>
                      <span className="hidden text-right font-semibold tabular-nums text-foreground sm:block">
                        {nombreFr(v.value)}
                      </span>
                      <span className="hidden text-right sm:block">{ecart}</span>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <p className="border-t border-border px-4 py-6 text-sm text-muted-foreground">
              Aucun millésime connu pour la dernière période.
            </p>
          )}
          <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
            « Prévision » : publiée avant la fin de la période. « Estimation » : publiée après.
          </p>
        </Bloc>

        <Bloc
          titre="Publications récentes"
          sousTitre="Première publication et dernier millésime des cinq dernières périodes"
          action={
            <Link
              href="/calendar"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline print:hidden"
            >
              Calendrier complet <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          }
        >
          <div className={cn(ENTETE_LISTE, COLONNES_PUBLICATIONS)}>
            <span>Période</span>
            <span>1re publication</span>
            <span>Dernier millésime</span>
            <span className="text-right">Millésimes</span>
          </div>
          <ul className="divide-y divide-border border-t border-border sm:border-t-0">
            {vintageRows.slice(0, 5).map((r) => {
              const dernierMillesime = vintagesFor(r.year)[0]?.vintageDate ?? r.first;
              return (
                <li key={r.year} className={cn("px-4 py-2.5 text-sm", COLONNES_PUBLICATIONS)}>
                  <span className="flex items-baseline justify-between gap-3 sm:block">
                    <span className="font-medium text-foreground">{moisFr(r.year)}</span>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground sm:hidden">
                      {r.obs} millésime{r.obs > 1 ? "s" : ""}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground sm:mt-0">
                    <span className="sm:hidden">1re publication </span>
                    {dateFr(r.first)}
                    <span className="sm:hidden"> · dernier millésime {dateFr(dernierMillesime)}</span>
                  </span>
                  <span className="hidden text-xs tabular-nums text-muted-foreground sm:block">
                    {dateFr(dernierMillesime)}
                  </span>
                  <span className="hidden text-right text-xs tabular-nums text-muted-foreground sm:block">
                    {r.obs}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
            Prochaine publication estimée :{" "}
            <span className="font-medium text-foreground">{nextRelease(chart)}</span>
          </p>
        </Bloc>
      </div>

      {/* ===== Fiche de l'indicateur + indicateurs liés =====
          La fiche reunit ce qui etait reparti en quatre cartes (fiche,
          source et methodologie, qualite, etiquettes). Ses lignes sont lues
          dans le catalogue ou calculees sur la serie. */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Bloc titre="Fiche de l'indicateur" sousTitre={fiche?.description}>
          <dl className="divide-y divide-border border-t border-border">
            {(
              [
                ["Source", SOURCE_SERIE],
                ["Périodicité", derive.periodicite],
                ["Unité", unite.libelle],
                [
                  "Corrigé des variations saisonnières",
                  fiche ? (fiche.isSeasonallyAdjusted ? "Oui" : "Non") : "n/d",
                ],
                ["Catégorie", fiche ? libelleCategorie(fiche.category) : "n/d"],
                [
                  "Place dans le cycle",
                  fiche ? `Indicateur ${libelleFamille(fiche.family).toLowerCase()}` : "n/d",
                ],
                ["Couverture", couverture],
                [
                  "Complétude",
                  `${chart.length} période${chart.length > 1 ? "s" : ""}, ${
                    derive.manquantes === 0
                      ? "aucune manquante"
                      : `${derive.manquantes} manquante${derive.manquantes > 1 ? "s" : ""}`
                  }`,
                ],
                ["Dates de publication", `${derive.millesimes} millésime${derive.millesimes > 1 ? "s" : ""}`],
                ["Prochaine publication (estimée)", nextRelease(chart)],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-4 px-4 py-2 text-sm">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="text-right font-medium text-foreground">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="border-t border-border px-4 py-3 text-xs leading-relaxed text-muted-foreground">
            Une valeur publiée avant la fin de sa période est une prévision ; elle est ensuite
            révisée à chaque nouveau millésime. Des ruptures de série peuvent survenir lors
            d&apos;un changement de méthodologie ou d&apos;un rebasage.
          </p>
        </Bloc>

        <Bloc
          titre="Indicateurs liés"
          sousTitre={
            fiche
              ? `Même catégorie (${libelleCategorie(fiche.category).toLowerCase()}), pour ${nomPays(pays)}. Choisissez-en un pour l'explorer.`
              : undefined
          }
          action={
            <Link
              href="/indicators"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline print:hidden"
            >
              Tous les indicateurs <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          }
        >
          {lies.length > 0 ? (
            <ul className="divide-y divide-border border-t border-border" {...sourceAttr(false)}>
              {lies.map((l) => {
                const u = uniteDe(l.fiche.unit);
                return (
                  <li key={l.fiche.code}>
                    <button
                      type="button"
                      onClick={() => explorerIndicateur(l.fiche.code)}
                      className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent/40 focus:outline-none focus-visible:bg-accent/40"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">
                          {l.fiche.name}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {l.ecart === null ? (
                            `Valeurs ${u.phrase}`
                          ) : (
                            <>
                              <span className={cn("tabular-nums", tonEcart(l.ecart, l.fiche.code))}>
                                {ecartFr(l.ecart, u)}
                              </span>{" "}
                              sur un mois
                            </>
                          )}
                        </span>
                      </span>
                      {l.spark.length > 1 && (
                        <span className="hidden shrink-0 sm:inline">
                          <Sparkline data={l.spark} width={88} height={22} fill={false} />
                        </span>
                      )}
                      <span className="shrink-0 text-right text-sm font-semibold tabular-nums text-foreground">
                        {l.dernier === null ? "—" : valeurFr(l.dernier, u)}
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="border-t border-border px-4 py-6 text-sm text-muted-foreground">
              Aucun autre indicateur dans cette catégorie.
            </p>
          )}
        </Bloc>
      </div>

      {/* ===== Téléchargement et export ===== */}
      <Bloc
        titre="Téléchargement et export"
        sousTitre={`La série affichée (${nomIndicateur}, ${nomPays(pays)}), avec les options cochées.`}
        className="print:hidden"
      >
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-border px-4 py-3">
          <div role="group" aria-label="Format du fichier" className="flex items-center gap-1.5">
            <span className="mr-1 text-xs text-muted-foreground">Format</span>
            {FORMATS.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={exportFormat === f}
                onClick={() => setExportFormat(f)}
                className={pastille(exportFormat === f)}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {optionsExport.map((o) => (
              <label key={o.label} className="flex items-center gap-2 text-xs text-foreground">
                <Checkbox checked={o.checked} onCheckedChange={(v) => o.set(Boolean(v))} />
                {o.label}
              </label>
            ))}
          </div>

          <Button size="sm" className="gap-2 sm:ml-auto" onClick={handleDownload}>
            <Download className="h-4 w-4" /> Télécharger ({exportFormat})
          </Button>
        </div>
        <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
          Les formats Excel et SDMX, comme l&apos;accès à cet indicateur par API, demandent le
          générateur du backend (module 10), pas encore disponible.
        </p>
      </Bloc>

      <BandeauMaquette />
    </div>
  );
}

/* =========================================================================
 * Petits composants de la page
 * ========================================================================= */

function Champ({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={htmlFor} className="mb-1 block text-xs text-muted-foreground">
        {label}
      </label>
      {children}
    </div>
  );
}

function Bloc({
  titre,
  sousTitre,
  action,
  className,
  children,
}: {
  titre: string;
  sousTitre?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("card-surface overflow-hidden", className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-foreground">{titre}</h2>
          {sousTitre && <p className="mt-0.5 text-xs text-muted-foreground">{sousTitre}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/**
 * La valeur d'une case de la bande : « 5,8 % » d'un seul tenant pour un
 * pourcentage, comme la bande de l'accueil ; l'unite en petit pour les
 * autres (« −3,2 » puis « % du PIB »), qui deborderait sinon d'une demi-case
 * au telephone.
 */
function partiesValeur(v: number | undefined, u: Unite): { valeur: string; suffixe?: string } {
  if (v === undefined) return { valeur: "—" };
  if (u.apres === "\u00a0%") return { valeur: `${nombreFr(v, 1)}\u00a0%` };
  return { valeur: nombreFr(v, 1), suffixe: u.apres.trim() || undefined };
}

function Chiffre({
  label,
  valeur,
  suffixe,
  ton,
  children,
}: {
  label: string;
  valeur: string;
  suffixe?: string;
  ton?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("mt-0.5 text-xl font-semibold tabular-nums text-foreground", ton)}>
        {valeur}
        {suffixe && <span className="ml-1 text-xs font-normal text-muted-foreground">{suffixe}</span>}
      </p>
      {children}
    </div>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="mt-0.5 text-xs text-muted-foreground">{children}</p>;
}

function MarquePrevision() {
  return (
    <span
      className="ml-1.5 text-[11px] font-normal text-muted-foreground"
      title="Dernier chiffre publié avant la fin de la période : c'est encore une prévision."
    >
      prév.
    </span>
  );
}

/* ============ Chart ============ */

/** Bleu pour la serie choisie, ambre pour le pays compare : lisibles sur les deux themes. */
const COULEUR_SERIE = "#2563EB";
const COULEUR_COMPAREE = "#D97706";

/** 5.25 -> « 5,25 », -1 -> « −1 » : virgule et vrai signe moins. */
const fr = (v: number, decimales: number) =>
  v.toFixed(decimales).replace(".", ",").replace("-", "−");

/**
 * Etiquette de l'axe des dates : le mois seul (« sept. »), et l'annee quand
 * elle change par rapport a l'etiquette precedente (« janv. 2026 ») ou sur
 * la premiere. L'axe ecrivait « 2026-07 » ; « juil. 26 » se serait lu
 * « 26 juillet ».
 */
function moisAxe(period: string, avecAnnee: boolean): string {
  const [annee, mois] = period.split("-").map(Number);
  if (!annee || !mois) return period;
  return new Date(annee, mois - 1, 1).toLocaleDateString(
    "fr-FR",
    avecAnnee ? { month: "short", year: "numeric" } : { month: "short" }
  );
}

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
  unite,
  noms,
  titre,
}: {
  type: "line" | "bar";
  range: RangeLabel;
  data: ExplorerSeries["chart"];
  comparaison?: ExplorerSeries["chart"] | null;
  /** L'unite de l'indicateur choisi : l'axe ecrivait « % » quel qu'il soit. */
  unite: Unite;
  /** Les pays, pour les infobulles : avec deux series, « 5,8 % » seul ne dit pas lequel. */
  noms: { serie: string; comparee: string | null };
  titre: string;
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

  /** Infobulle : « Côte d'Ivoire · juillet 2026 : 5,8 % ». */
  const bulle = (nom: string | null, periode: string, v: number) =>
    `${nom ? `${nom} · ` : ""}${moisFr(periode, "long")} : ${fr(v, 1)}${unite.apres}`;

  return (
    <div ref={cadre} className="w-full">
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block h-auto w-full" role="img" aria-label={titre}>
      {/* grille */}
      {graduations.map((val) => {
        const gy = y(val);
        return (
          <g key={val}>
            <line x1={pad.left} x2={W - pad.right} y1={gy} y2={gy} stroke="currentColor" className="stroke-border" strokeDasharray={val === 0 ? undefined : "3 3"} />
            <text x={pad.left - 6} y={gy + 3} textAnchor="end" fontSize="10" className="fill-muted-foreground tabular-nums">{`${fr(val, decimales)}${unite.axe}`}</text>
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
              <title>{bulle(noms.serie, d.year, d.value)}</title>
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
                <title>{bulle(noms.serie, d.year, d.value)}</title>
              </rect>
              {comparaison && c !== null && c !== undefined && (
                <rect x={x(i) + 1} y={Math.min(y(c), zero)} width={largeurBarre} height={Math.abs(zero - y(c))} fill={COULEUR_COMPAREE} rx="2">
                  <title>{bulle(noms.comparee, d.year, c)}</title>
                </rect>
              )}
            </g>
          );
        })
      )}

      {/* axe X */}
      {visible.map((d, i) => {
        if (i % saut !== 0) return null;
        const precedente = i - saut >= 0 ? visible[i - saut].year.slice(0, 4) : null;
        return (
          <text key={d.year} x={x(i)} y={H - 10} textAnchor="middle" fontSize="10" className="fill-muted-foreground tabular-nums">
            {moisAxe(d.year, precedente !== d.year.slice(0, 4))}
          </text>
        );
      })}
    </svg>
    </div>
  );
}
