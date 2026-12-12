import type { HTMLAttributes, ReactNode } from "react";
import { Link } from "wouter";
import { ArrowRight } from "lucide-react";
import type { CountryRating, MacroRegime } from "@shared/schema";
import type { ProfileKpi } from "@/data/countryProfile";
import { DYNAMIQUE, PERSPECTIVE, nombreFr } from "@/lib/libelles";
import { cn } from "@/lib/utils";

/**
 * Vocabulaire et briques partagés par les onglets de la fiche pays.
 *
 * Ils portent un vocabulaire : perspective, dynamique, statut de
 * surveillance. Les centraliser évite que deux onglets colorent ou nomment
 * la même notion différemment.
 *
 * Refonte du 2026-12-11 : les pastilles colorées en anglais (« Positive »,
 * « Improving », « On Watch · Negative ») deviennent un point de couleur
 * suivi du mot français, comme sur l'accueil, la liste de suivi et les
 * thèmes. Les noms et les props exportés ne changent pas : Notation,
 * Tendances et Comparer les emploient aussi. On ajoute les petites briques
 * de mise en page (bloc, chiffre, pastille de variation) et les traductions
 * d'affichage propres à la fiche — les valeurs comparées restent anglaises
 * dans les données, seul l'écran lit leur traduction.
 */

/* =========================================================================
 * Point de statut
 * ========================================================================= */

/** Le point de couleur seul, pour une ligne qui pose déjà son mot. */
export function Point({ className }: { className: string }) {
  return <span aria-hidden="true" className={cn("inline-block h-2 w-2 shrink-0 rounded-full", className)} />;
}

/** Point de couleur suivi du mot : la forme commune de tous les statuts. */
export function Statut({ point, mot, className }: { point: string; mot: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium text-foreground", className)}>
      <Point className={point} />
      {mot}
    </span>
  );
}

/* =========================================================================
 * Perspective, dynamique, surveillance
 * ========================================================================= */

/** Perspective de notation. Le mot seul (« Stable ») ne dirait pas de quoi. */
export function OutlookBadge({ outlook }: { outlook: CountryRating["outlook"] }) {
  const p = PERSPECTIVE[outlook] ?? { mot: outlook, point: "bg-muted-foreground" };
  return <Statut point={p.point} mot={`Perspective ${p.mot.toLowerCase()}`} />;
}

export function MomentumBadge({ momentum }: { momentum: MacroRegime["momentum"] }) {
  const d = DYNAMIQUE[momentum] ?? { mot: momentum, point: "bg-muted-foreground" };
  return <Statut point={d.point} mot={`Dynamique ${d.mot.toLowerCase()}`} />;
}

/** Statut de surveillance : absent quand le pays n'est pas sous revue. */
export function WatchBadge({ status }: { status: string | null }) {
  if (!status) return <Statut point="bg-muted-foreground" mot="Aucune surveillance" />;
  return <Statut point="bg-amber-500" mot={libelleSurveillance(status)} />;
}

const SURVEILLANCE: Record<string, string> = {
  "On Watch": "Sous surveillance",
  "Under Review": "En cours de revue",
};

/** « On Watch · Negative » -> « Sous surveillance, perspective négative ». */
export function libelleSurveillance(status: string): string {
  const [etat, sens] = status.split(" · ");
  const mot = SURVEILLANCE[etat] ?? etat;
  if (!sens) return mot;
  return `${mot}, perspective ${(PERSPECTIVE[sens]?.mot ?? sens).toLowerCase()}`;
}

/** Mention de gouvernance exigée par la maquette P6. */
export const MODEL_DISCLAIMER =
  "Les scores sont une sortie de modèle. L'orientation et le statut de surveillance relèvent du jugement analyste.";

/* =========================================================================
 * Traductions d'affichage propres à la fiche
 * ========================================================================= */

/*
 * Politique monétaire et piliers de notation : les deux traducteurs vivent
 * dans lib/libelles.ts depuis le 2026-12-12, parce que la phrase « Vue SIG »
 * de data/countryProfile.ts en a besoin aussi, et qu'une couche de données ne
 * doit pas importer un composant. Réexportés ici pour que les onglets qui les
 * importent de ce fichier ne changent pas.
 */
export { libellePilier, libellePolitique } from "@/lib/libelles";

/**
 * Un nombre déjà mis en forme par la donnée (« 5.6% », « -18 bps »,
 * « 601.5 ») réécrit à la française : virgule, vrai signe moins, espace
 * insécable avant « % », « pb » au lieu de « bps ». À n'appliquer qu'à une
 * valeur, jamais à un libellé : « (% GDP) » n'a pas de chiffre devant.
 */
export function aLaFrancaise(texte: string): string {
  return texte
    .replace(/(\d)\.(\d)/g, "$1,$2")
    .replace(/(^|[\s(])-(?=\d)/g, "$1−")
    .replace(/(\d)\s*%/g, "$1 %")
    .replace(/(\d)\s*bps\b/g, "$1 pb");
}

/** « 3 août 2026 ». L'heure est retirée : une date seule lue en UTC peut reculer d'un jour. */
export function dateLongue(d: Date | string): string {
  const date = typeof d === "string" ? new Date(`${d.slice(0, 10)}T00:00:00`) : d;
  if (Number.isNaN(date.getTime())) return String(d);
  return date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

/** « 2026-07 » -> « juillet 2026 », « 2026Q2 » -> « T2 2026 ». */
export function periodeFr(p: string): string {
  const mois = /^(\d{4})-(\d{2})$/.exec(p);
  if (mois) {
    return new Date(Number(mois[1]), Number(mois[2]) - 1, 1).toLocaleDateString("fr-FR", {
      month: "long",
      year: "numeric",
    });
  }
  const trimestre = /^(\d{4})Q([1-4])$/.exec(p);
  if (trimestre) return `T${trimestre[2]} ${trimestre[1]}`;
  return p;
}

/* =========================================================================
 * Les repères chiffrés du profil (KPI)
 * ========================================================================= */

/** Libellés lus par l'identifiant du repère : le profil en écrit deux en anglais. */
const LIBELLE_KPI: Record<string, string> = {
  growth: "Croissance du PIB réel",
  inflation: "Inflation (IPC)",
  fiscal: "Solde budgétaire (% du PIB)",
  current: "Solde courant (% du PIB)",
  rate: "Taux directeur",
  risk: "Risque global",
};

export function libelleKpi(kpi: Pick<ProfileKpi, "id" | "label">): string {
  return LIBELLE_KPI[kpi.id] ?? kpi.label;
}

const REFERENCE_KPI: Record<string, string> = {
  "vs période précédente": "depuis la période précédente",
  "vs revue précédente": "depuis la revue précédente",
};

export function referenceKpi(deltaLabel: string): string {
  return REFERENCE_KPI[deltaLabel] ?? deltaLabel;
}

/**
 * La variation d'un repère : des points de pourcentage, sauf pour le risque
 * global, qui varie en points de score sur 100.
 */
export function ecartKpi(kpi: Pick<ProfileKpi, "id" | "delta">): string {
  if (Math.abs(kpi.delta) < 0.001) return "inchangé";
  const mot = kpi.id === "risk" && Math.abs(kpi.delta) >= 2 ? "pts" : "pt";
  return `${nombreFr(kpi.delta, 1, true)} ${mot}`;
}

/* =========================================================================
 * Briques de mise en page
 * ========================================================================= */

export type Ton = "favorable" | "defavorable" | "neutre";

const TON_PASTILLE: Record<Ton, string> = {
  favorable: "bg-green-500/10 text-green-700 dark:text-green-400",
  defavorable: "bg-red-500/10 text-red-700 dark:text-red-400",
  neutre: "bg-muted text-muted-foreground",
};

/** Le sens d'une variation : la polarité dit si une hausse est une bonne nouvelle. */
export function tonDe(delta: number, polarity: "higherBetter" | "lowerBetter", epsilon = 0.001): Ton {
  if (Math.abs(delta) <= epsilon) return "neutre";
  return (polarity === "higherBetter" ? delta > 0 : delta < 0) ? "favorable" : "defavorable";
}

/** Pastille de variation : verte, rouge ou neutre. */
export function Pastille({ ton, children, title }: { ton: Ton; children: ReactNode; title?: string }) {
  return (
    <span
      title={title}
      className={cn(
        "inline-block whitespace-nowrap rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums",
        TON_PASTILLE[ton]
      )}
    >
      {children}
    </span>
  );
}

/**
 * Une case de la bande des chiffres clés. La bande elle-même est
 * `card-surface grid gap-px overflow-hidden bg-border [&>*]:bg-card` : les
 * filets entre cases sont le fond qui transparaît.
 */
export function Chiffre({
  label,
  valeur,
  suffixe,
  children,
  className,
}: {
  label: ReactNode;
  valeur: ReactNode;
  suffixe?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("px-4 py-3", className)}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-xl font-semibold tabular-nums text-foreground">
        {valeur}
        {suffixe && <span className="ml-0.5 text-xs font-normal text-muted-foreground">{suffixe}</span>}
      </p>
      {children}
    </div>
  );
}

/**
 * Bloc de section : une carte, un en-tête `px-4 py-3`, puis un contenu qui
 * pose ses propres filets. Remplace `SectionCard` dans la fiche, dont le
 * `p-5` forçait chaque liste à flotter en retrait de ses bords. Les attributs
 * HTML sont transmis, `data-source` compris.
 */
export function Bloc({
  titre,
  sousTitre,
  action,
  children,
  className,
  ...reste
}: Omit<HTMLAttributes<HTMLElement>, "title"> & {
  titre: ReactNode;
  sousTitre?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section {...reste} className={cn("card-surface overflow-hidden", className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground">{titre}</h2>
          {sousTitre && <p className="mt-0.5 text-xs text-muted-foreground">{sousTitre}</p>}
        </div>
        {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
      </div>
      {children}
    </section>
  );
}

/** Sous-titre à l'intérieur d'un bloc. */
export function SousTitre({ children, className }: { children: ReactNode; className?: string }) {
  return <h3 className={cn("text-sm font-semibold text-foreground", className)}>{children}</h3>;
}

/**
 * Lien vers la suite (autre onglet, autre page). Un `<a>` rechargeait toute
 * l'application ; `Link` reste dans la page.
 */
export function LienSuite({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline", className)}
    >
      {children}
      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
    </Link>
  );
}

/** Note « à retenir » posée en pied de bloc, sans encadré dans l'encadré. */
export function ARetenir({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("border-t border-border px-4 py-3 text-xs leading-relaxed text-muted-foreground", className)}>
      <span className="font-semibold text-foreground">À retenir : </span>
      {children}
    </p>
  );
}
