import { useState } from "react";
import { CalendarDays, ChevronDown, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KpiStrip } from "@/components/dashboard/KpiStrip";
import { HouseViewCard } from "@/components/dashboard/HouseViewCard";
import { RegimeMapCard } from "@/components/dashboard/RegimeMapCard";
import { RegionSnapshotTable } from "@/components/dashboard/RegionSnapshot";
import { TopMovers } from "@/components/dashboard/TopMovers";
import { WhatChanged } from "@/components/dashboard/WhatChanged";
import { CountryScreener } from "@/components/dashboard/CountryScreener";
import { RegionalRegimeMatrix } from "@/components/dashboard/RegionalRegimeMatrix";
import { UpcomingEvents } from "@/components/dashboard/UpcomingEvents";
import { DashboardFooter } from "@/components/dashboard/DashboardFooter";
import { useRegionSnapshots } from "@/api/regions";
import { useGlobalKpis } from "@/api/overview";
import { sourceAttr } from "@/api/useApiData";
import { DATA_AS_OF } from "@/data/mockData";
import { useI18n } from "@/lib/i18n";
import { nomRegion } from "@/lib/libelles";
import { exporterPdf } from "@/lib/partage";
import { BandeauMaquette } from "@/components/common/BandeauMaquette";

/**
 * Global Overview — planche P1 des maquettes.
 *
 * L'ordre des rangees suit la planche : House View et KPI, carte et regions,
 * Top Movers, What Changed, matrice et evenements, screener, puis le triptyque
 * alertes / confiance / mode d'emploi.
 *
 * Refonte du 2026-12-11 : l'ordre ne bouge pas. La Vue SIG et les quatre
 * chiffres partagent une seule bande, le bouton PDF imprime enfin la page
 * (il n'avait aucune action), et tout s'ecrit en francais — les regions sont
 * traduites a l'affichage, la valeur filtree reste celle du backend.
 */

/** Fenetre de donnees affichee dans l'en-tete, derivee de la date d'arrete. */
function dataWindowLabel(): string {
  const end = DATA_AS_OF;
  const start = new Date(end.getFullYear(), end.getMonth() - 1, end.getDate());
  const fmt = (d: Date) =>
    d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  return `${fmt(start)} – ${fmt(end)} ${end.getFullYear()}`;
}

export default function GlobalOverview() {
  const { t } = useI18n();
  const kpis = useGlobalKpis();
  const [region, setRegion] = useState("all");

  // Le filtre doit proposer les regions reellement affichees par le
  // tableau : une option sans ligne correspondante ne mene qu a un vide.
  const regionRows = useRegionSnapshots();
  const regions = ["all", ...regionRows.data.map((r) => r.region)];

  return (
    <div className="space-y-6">
      {/* ===== En-tete de page ===== */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t("nav.globalOverview")}</h1>
          <p className="text-sm text-muted-foreground">{t("nav.subtitle")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {/* Filtre regional : pilote le screener et la table regionale */}
          <div className="relative">
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              aria-label="Filtrer par region"
              className="appearance-none rounded-md border border-border bg-card py-2 pl-3 pr-8 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            >
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r === "all" ? "Toutes les régions" : nomRegion(r)}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          </div>

          {/* Fenetre de donnees. Elle deviendra selectionnable quand le module 3
              servira de la profondeur d'historique ; aujourd'hui le jeu statique
              n'a qu'un arrete, afficher un selecteur actif serait mentir. */}
          <span
            className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm text-muted-foreground"
            title="Fenêtre du jeu de données. Sélectionnable une fois l'historique servi par le backend."
          >
            <CalendarDays className="h-4 w-4" />
            {dataWindowLabel()}
          </span>

          <Button variant="outline" className="gap-2" onClick={exporterPdf}>
            <Download className="h-4 w-4" />
            PDF
          </Button>
        </div>
      </div>

      {/* ===== Rangee 1 — House View + bande de KPI, une seule carte ===== */}
      {/* La Vue SIG passe au-dessus des chiffres et non a cote : dans une
          colonne d'un cinquieme, le seul texte redige de la page se repliait
          sur neuf lignes et etirait toute la bande. */}
      <section className="card-surface grid gap-px overflow-hidden bg-border [&>*]:bg-card">
        <HouseViewCard />
        <div {...sourceAttr(kpis.fromApi)}>
          <KpiStrip kpis={kpis.data} />
        </div>
      </section>

      {/* ===== Rangee 2 — Carte des regimes + Vue regionale ===== */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <RegimeMapCard />
        <RegionSnapshotTable activeRegion={region} />
      </section>

      {/* ===== Rangee 3 — Top Movers / Watchlist ===== */}
      <TopMovers />

      {/* ===== Rangee 4 — What Changed ===== */}
      <WhatChanged />

      {/* ===== Rangee 5 — Matrice regionale + Evenements a venir ===== */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <RegionalRegimeMatrix />
        <UpcomingEvents />
      </section>

      {/* ===== Rangee 6 — Country Screener ===== */}
      <CountryScreener activeRegion={region} />

      {/* ===== Rangee 7 — Alertes, confiance, mode d'emploi ===== */}
      <DashboardFooter />

      <BandeauMaquette className="pb-2" />
    </div>
  );
}
