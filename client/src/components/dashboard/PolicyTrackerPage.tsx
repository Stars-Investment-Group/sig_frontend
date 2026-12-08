import { useState } from "react";
import { Flag } from "@/components/Flag";
import { Landmark, ArrowUpRight, ArrowDownRight, Minus, ChevronDown, History } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { type CentralBankRow, type Tone } from "@/data/policy";
import { useCentralBanks, usePolicyActions } from "@/api/policy";
import { sourceAttr } from "@/api/useApiData";
import { DetailPrive } from "@/auth/Gate";
import { TauxUmoaCard } from "@/components/dashboard/TauxUmoaCard";
import { BandeauMaquette } from "@/components/common/BandeauMaquette";
import { cn } from "@/lib/utils";

/* =========================================================================
 * Policy Tracker — Suivi des décisions de politique économique & monétaire.
 *
 * Les fixtures et les derivations vivent dans `@/data/policy` : l'injecteur
 * les ecrit en base et la page les sert en repli, donc les deux affichent les
 * memes chiffres. Ne pas les recopier ici.
 *
 * Mise en page (2026-12-08) : les six banques forment un tableau comparable
 * d'un coup d'oeil, une ligne par banque, le detail se deplie sous la ligne.
 * Avant, six grandes cartes empilees a barre laterale de couleur obligeaient
 * a faire defiler la page pour comparer deux taux. Les « Actions recentes »
 * deviennent un journal des decisions a colonnes : mouvement en pastille,
 * taux avant et apres, au lieu d'une phrase par decision.
 * ========================================================================= */

/** Orientation : libellé court et couleur du point. */
const TONE_META: Record<Tone, { label: string; dot: string }> = {
  restrictive: { label: "Restrictive", dot: "bg-amber-500" },
  neutral: { label: "Neutre", dot: "bg-blue-500" },
  dovish: { label: "Accommodante", dot: "bg-green-500" },
};

const DIR_COLOR = { down: "#22C55E", up: "#EF4444", flat: "#3B82F6" } as const;

/* Colonnes du tableau des banques (écran large) : banque, taux, mouvement,
   orientation, trajectoire 6 mois, prochaine réunion, chevron. */
const COLONNES_BANQUES =
  "lg:grid lg:grid-cols-[minmax(0,1.6fr)_5.5rem_6rem_8.5rem_5.5rem_7rem_1rem] lg:items-center lg:gap-4";
/* Colonnes du journal : date, banque, décision, taux avant → après. */
const COLONNES_JOURNAL =
  "md:grid md:grid-cols-[6rem_minmax(0,1fr)_6rem_10rem] md:items-center md:gap-4";

/** « -25 bps » -> « −25 pb » : abréviation française, vrai signe moins. */
function enPointsDeBase(texte: string) {
  return texte.replace(/bps/g, "pb").replace(/^-/, "−");
}

function pourcent(n: number) {
  return `${n.toFixed(2).replace(".", ",")} %`;
}

export function PolicyTrackerPage() {
  const { t } = useI18n();
  // Le taux et l'orientation viennent de la base ; le calendrier, les cibles
  // et la trajectoire restent du repli, faute de colonnes. Voir `api/policy`.
  const banques = useCentralBanks();
  const CENTRAL_BANKS = banques.data;
  const RECENT_ACTIONS = usePolicyActions().data;
  const [expanded, setExpanded] = useState<string | null>("USA");

  // Comptes du bandeau : ils decrivent les cartes affichees juste en dessous.
  const cuts = CENTRAL_BANKS.filter((b) => b.changeDir === "down").length;
  const rates = CENTRAL_BANKS.map((b) => parseFloat(b.currentRate.replace(",", ".")));
  const corridor = `${Math.min(...rates).toFixed(2).replace(".", ",")}–${Math.max(...rates)
    .toFixed(2)
    .replace(".", ",")} %`;

  const baissesJournal = RECENT_ACTIONS.filter((a) => a.dir === "down").length;
  const haussesJournal = RECENT_ACTIONS.length - baissesJournal;

  return (
    <div className="space-y-5" {...sourceAttr(banques.fromApi)}>
      {/* ===== En-tête ===== */}
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-foreground">
          <Landmark className="h-6 w-6 text-primary" /> {t("page.policy.title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("page.policy.subtitle")}</p>
      </div>

      {/* ===== Synthèse : message et trois chiffres, séparés par des filets ===== */}
      <section className="card-surface grid grid-cols-3 gap-px overflow-hidden bg-border lg:grid-cols-[minmax(0,1fr)_9rem_9rem_10rem] [&>*]:bg-card">
        <div className="col-span-3 px-4 py-3.5 lg:col-span-1">
          <p className="text-sm font-semibold text-foreground">Politique monétaire mondiale</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Normalisation en cours : assouplissement graduel dans les économies avancées, maintien sous haute surveillance en Inde.
          </p>
        </div>
        <Chiffre label={`Baisse${cuts > 1 ? "s" : ""} récente${cuts > 1 ? "s" : ""}`} valeur={String(cuts)} classe="text-green-600 dark:text-green-500" />
        <Chiffre label="Banques suivies" valeur={String(CENTRAL_BANKS.length)} />
        <Chiffre label="Corridor global" valeur={corridor} classe="text-base sm:text-lg" />
      </section>

      {/* ===== Taux mesurés ===== */}
      {/* Place avant les six banques : les chiffres mesurés passent devant
          les blocs de maquette, pour qu'on ne prenne pas les seconds pour
          les premiers. */}
      <TauxUmoaCard />

      {/* ===== Banques centrales : tableau, détail dépliable ===== */}
      <section className="card-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3">
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
            <Landmark className="h-4 w-4 text-primary" /> Banques centrales suivies
          </h2>
          {/* La légende de l'orientation, à côté de ce qu'elle explique. Elle
              décrit le niveau du taux (module 4), non son dernier mouvement. */}
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground" title="Orientation du module 4 : elle décrit le niveau du taux, non son dernier mouvement.">
            {(Object.keys(TONE_META) as Tone[]).map((tone) => (
              <span key={tone} className="flex items-center gap-1.5">
                <span className={cn("h-2 w-2 rounded-full", TONE_META[tone].dot)} />
                {TONE_META[tone].label}
              </span>
            ))}
          </div>
        </div>
        <div className={cn("hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground", COLONNES_BANQUES)}>
          <span>Banque</span>
          <span className="text-right">Taux</span>
          <span>Mouvement</span>
          <span>Orientation</span>
          <span>6 mois</span>
          <span>Réunion</span>
          <span />
        </div>
        <ul className="divide-y divide-border border-t border-border lg:border-t-0">
          {CENTRAL_BANKS.map((cb) => (
            <LigneBanque
              key={cb.code}
              cb={cb}
              ouverte={expanded === cb.code}
              basculer={() => setExpanded(expanded === cb.code ? null : cb.code)}
            />
          ))}
        </ul>
        <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">
          L'orientation décrit le niveau du taux, non son dernier mouvement.
        </p>
      </section>

      {/* ===== Journal des décisions =====
           Niveau B : le bandeau et les fiches de banques restent publics, le
           journal des décisions est le détail réservé. */}
      <DetailPrive
        quoi="Le journal des décisions"
        detail="Les taux directeurs et l'orientation de chaque banque centrale restent consultables librement. L'historique daté des décisions demande un compte."
      >
        <section className="card-surface overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
              <History className="h-4 w-4 text-primary" /> Journal des décisions
            </h2>
            <span className="text-xs text-muted-foreground">
              {baissesJournal} baisse{baissesJournal > 1 ? "s" : ""} · {haussesJournal} hausse{haussesJournal > 1 ? "s" : ""}
            </span>
          </div>
          <div className={cn("hidden border-y border-border bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground", COLONNES_JOURNAL)}>
            <span>Date</span>
            <span>Banque centrale</span>
            <span>Décision</span>
            <span className="text-right">Taux directeur</span>
          </div>
          <ul className="divide-y divide-border border-t border-border md:border-t-0">
            {RECENT_ACTIONS.map((a, i) => (
              <li key={i} className={cn("px-4 py-3", COLONNES_JOURNAL)}>
                {/* Téléphone : banque et pastille sur une ligne, date et taux sur la suivante */}
                <span className="hidden text-sm text-muted-foreground md:block">{a.date}</span>
                <div className="flex items-center justify-between gap-3 md:contents">
                  <span className="truncate text-sm font-medium text-foreground">{a.bank}</span>
                  <span>
                    <Mouvement dir={a.dir} texte={`${a.bps > 0 ? "+" : ""}${a.bps} bps`} />
                  </span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-3 md:mt-0 md:block">
                  <span className="text-xs text-muted-foreground md:hidden">{a.date}</span>
                  <span className="block text-right font-mono text-xs tabular-nums md:text-sm">
                    <span className="text-muted-foreground">{pourcent(a.rateBefore)}</span>
                    <span className="mx-1.5 text-muted-foreground" aria-label="puis">→</span>
                    <span className="font-semibold text-foreground">{pourcent(a.rateAfter)}</span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </DetailPrive>

      <BandeauMaquette partiel />
    </div>
  );
}

/* ---------- Ligne d'une banque, avec son détail ---------- */
function LigneBanque({ cb, ouverte, basculer }: { cb: CentralBankRow; ouverte: boolean; basculer: () => void }) {
  const tone = TONE_META[cb.tone];
  const couleur = DIR_COLOR[cb.changeDir];
  const idDetail = `banque-${cb.code}`;
  return (
    <li>
      <button
        onClick={basculer}
        aria-expanded={ouverte}
        aria-controls={idDetail}
        className={cn(
          "w-full px-4 py-3 text-left transition-colors hover:bg-accent/40",
          ouverte && "bg-muted/40",
          COLONNES_BANQUES
        )}
      >
        {/* Ligne 1 sur téléphone : banque et taux */}
        <div className="flex items-center justify-between gap-3 lg:contents">
          <span className="flex min-w-0 items-center gap-2.5">
            <Flag code={cb.code} size={20} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-foreground">{cb.name}</span>
              <span className="block text-xs text-muted-foreground">{cb.region}</span>
            </span>
          </span>
          <span className="shrink-0 text-right font-mono text-sm font-semibold tabular-nums text-foreground">
            {cb.currentRate}
          </span>
        </div>
        {/* Ligne 2 sur téléphone : orientation, réunion, mouvement */}
        <div className="mt-1.5 flex items-center justify-between gap-3 lg:hidden">
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className={cn("h-2 w-2 rounded-full", tone.dot)} />
            {tone.label} · réunion {cb.nextMeeting}
          </span>
          <Mouvement dir={cb.changeDir} texte={cb.lastChange} />
        </div>
        {/* Colonnes de l'écran large */}
        <span className="hidden lg:block">
          <Mouvement dir={cb.changeDir} texte={cb.lastChange} />
        </span>
        <span className="hidden items-center gap-1.5 text-sm text-foreground lg:flex">
          <span className={cn("h-2 w-2 shrink-0 rounded-full", tone.dot)} />
          {tone.label}
        </span>
        <span className="hidden lg:block">
          <RatePath values={cb.trend} color={couleur} largeur={80} hauteur={22} points={false} />
        </span>
        <span className="hidden text-xs text-muted-foreground lg:block">{cb.nextMeeting}</span>
        <ChevronDown
          className={cn("hidden h-4 w-4 text-muted-foreground transition-transform lg:block", ouverte && "rotate-180")}
        />
      </button>

      {ouverte && (
        <div id={idDetail} className="grid grid-cols-1 gap-5 border-t border-border bg-muted/40 px-4 py-4 sm:grid-cols-3 lg:pl-[2.875rem]">
          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Inflation contre cible</p>
            <InflationCible actuelle={cb.inflationNow} cible={cb.inflationTarget} />
          </div>
          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Orientation</p>
            <p className="text-sm text-foreground">{cb.toneLabel}</p>
            <p className="mt-1 text-sm text-muted-foreground">Biais : {cb.policyBias}</p>
            <p className="mt-1 text-sm text-muted-foreground">Prochaine réunion : {cb.nextMeeting}</p>
          </div>
          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Évolution du taux, 6 mois</p>
            <RatePath values={cb.trend} color={couleur} largeur={200} hauteur={48} points />
          </div>
        </div>
      )}
    </li>
  );
}

/* ---------- Helpers ---------- */

/** Pastille du mouvement : verte pour une baisse, rouge pour une hausse. */
function Mouvement({ dir, texte }: { dir: "up" | "down" | "flat"; texte: string }) {
  const Icone = dir === "down" ? ArrowDownRight : dir === "up" ? ArrowUpRight : Minus;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 font-mono text-xs font-semibold tabular-nums",
        dir === "down" && "bg-green-500/10 text-green-700 dark:text-green-400",
        dir === "up" && "bg-red-500/10 text-red-600 dark:text-red-400",
        dir === "flat" && "bg-muted text-muted-foreground"
      )}
    >
      <Icone className="h-3 w-3" />
      {enPointsDeBase(texte)}
    </span>
  );
}

/** Nombres d'un libellé : « 1-3 % » -> [1, 3], « 2,0 % » -> [2]. */
function nombres(texte: string): number[] {
  return (texte.replace(/,/g, ".").match(/\d+(\.\d+)?/g) ?? []).map(Number);
}

/**
 * Jauge inflation / cible : la barre est l'inflation observée, la zone
 * claire la cible (un trait quand la cible est un point, une bande quand
 * c'est une fourchette, comme le 1-3 % de la BCEAO).
 */
function InflationCible({ actuelle, cible }: { actuelle: string; cible: string }) {
  const valeur = parseFloat(actuelle.replace(",", ".").replace(/[^\d.-]/g, ""));
  const bornes = nombres(cible);
  if (!Number.isFinite(valeur) || bornes.length === 0) {
    return (
      <p className="text-sm text-foreground">
        {actuelle} <span className="text-muted-foreground">· cible {cible}</span>
      </p>
    );
  }
  const bas = bornes[0];
  const haut = bornes[bornes.length - 1];
  const echelle = Math.max(valeur, haut) * 1.4 || 1;
  const pos = (v: number) => `${Math.min(100, Math.max(0, (v / echelle) * 100))}%`;
  const couleur =
    valeur > haut ? "bg-amber-500" : valeur < bas ? "bg-blue-500" : "bg-green-500";
  const verdict = valeur > haut ? "au-dessus de la cible" : valeur < bas ? "sous la cible" : "dans la cible";
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-muted-foreground">Actuelle</span>
        <span className="font-semibold tabular-nums text-foreground">{actuelle}</span>
      </div>
      <div className="relative my-2 h-1.5 rounded-full bg-border" role="img" aria-label={`Inflation ${actuelle}, ${verdict} (${cible})`}>
        {bas !== haut && (
          <span
            className="absolute inset-y-0 rounded-full bg-foreground/15"
            style={{ left: pos(bas), width: `calc(${pos(haut)} - ${pos(bas)})` }}
          />
        )}
        <span className={cn("absolute inset-y-0 left-0 rounded-full", couleur)} style={{ width: pos(valeur) }} />
        <span className="absolute -top-1 h-3.5 w-0.5 rounded-full bg-foreground" style={{ left: pos(haut) }} />
      </div>
      <p className="text-xs text-muted-foreground">
        Cible {cible} · {verdict}
      </p>
    </div>
  );
}

function RatePath({
  values,
  color,
  largeur,
  hauteur,
  points,
}: {
  values: number[];
  color: string;
  largeur: number;
  hauteur: number;
  points: boolean;
}) {
  const pad = points ? 4 : 2;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const stepX = (largeur - pad * 2) / Math.max(1, values.length - 1);
  const coord = values.map((v, i) => ({
    x: pad + i * stepX,
    y: pad + ((max - v) / range) * (hauteur - pad * 2),
  }));
  return (
    <svg
      viewBox={`0 0 ${largeur} ${hauteur}`}
      width={largeur}
      height={hauteur}
      className="max-w-full"
      aria-hidden="true"
    >
      <polyline
        points={coord.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ")}
        fill="none"
        stroke={color}
        strokeWidth={points ? 2 : 1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {points && coord.map((c, i) => <circle key={i} cx={c.x} cy={c.y} r={2.4} fill={color} />)}
    </svg>
  );
}

function Chiffre({ label, valeur, classe }: { label: string; valeur: string; classe?: string }) {
  return (
    <div className="px-4 py-3.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("mt-0.5 text-xl font-bold tabular-nums text-foreground", classe)}>{valeur}</p>
    </div>
  );
}
