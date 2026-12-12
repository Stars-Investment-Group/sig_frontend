import { QuantitativeAnalysisView } from "@/components/dashboard/QuantitativeAnalysisView";
import { KeyTakeaway } from "@/components/common/KeyTakeaway";
import { Sparkline } from "@/components/dashboard/Sparkline";
import {
  Chiffre,
  LienSuite,
  OutlookBadge,
  Pastille,
  aLaFrancaise,
  ecartKpi,
  libelleKpi,
  tonDe,
} from "@/components/country/shared";
import type { CountryProfile } from "@/data/countryProfile";
import { libelleRegime, nomPays } from "@/lib/libelles";
import { cn } from "@/lib/utils";

/**
 * Onglet Quantitative Analysis — planche P8.
 *
 * La planche ouvre sur une rangee unique : la House View a gauche, cinq KPI a
 * sa droite. Les sept sections numerotees suivent, toutes visibles.
 *
 * Les KPI viennent du profil pays, donc suivent le selecteur. Les sept sections
 * restent adossees aux fixtures Cote d'Ivoire tant que le module 3 ne sert pas
 * cette profondeur d'historique par pays — c'est dit a l'ecran.
 *
 * Refonte du 2026-12-11 : la Vue SIG et les cinq reperes forment une seule
 * bande, comme sur l'accueil et le Resume, au lieu d'une carte et de cinq
 * cartes juxtaposees. Les variations prennent leur unite (« +0,2 pt ») et
 * leur couleur suit la polarite de l'indicateur. Les sept sections du
 * dessous (`QuantitativeAnalysisView`) ne sont pas touchees ici.
 */

export function QuantitativeTab({ profile }: { profile: CountryProfile }) {
  const { houseView, regime, country } = profile;
  const kpis = profile.kpis.filter((k) => k.id !== "risk").slice(0, 5);

  return (
    <div className="space-y-6">
      {/* ===== Vue SIG + 5 repères, une seule bande ===== */}
      <section className="card-surface grid gap-px overflow-hidden bg-border [&>*]:bg-card">
        <div className="px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <h2 className="text-base font-semibold text-foreground">Vue SIG</h2>
            <OutlookBadge outlook={houseView.stance} />
          </div>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {houseView.bullets[0]} {houseView.bullets[1]}
          </p>
          <LienSuite href={`/countries/${country.code}/qualitative`} className="mt-2">
            Lire la vue complète
          </LienSuite>
        </div>

        {/* Cinq cases : deux colonnes au téléphone, la cinquième prend la
            ligne entière — une case vide laisserait voir le fond des filets. */}
        <div>
          <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-5 [&>*]:bg-card">
            {kpis.map((kpi, i) => (
              <Chiffre
                key={kpi.id}
                label={libelleKpi(kpi)}
                valeur={aLaFrancaise(kpi.value)}
                className={cn(i === kpis.length - 1 && kpis.length % 2 === 1 && "col-span-2 sm:col-span-1")}
              >
                <p className="mt-1">
                  <Pastille ton={tonDe(kpi.delta, kpi.polarity)} title="Depuis la période précédente">
                    {ecartKpi(kpi)}
                  </Pastille>
                </p>
                {kpi.spark.length > 1 && (
                  <Sparkline
                    data={kpi.spark}
                    width={120}
                    height={28}
                    color={kpi.polarity === "lowerBetter" ? "#D97706" : "#2563EB"}
                    className="mt-2 w-full"
                  />
                )}
              </Chiffre>
            ))}
          </div>
        </div>
      </section>

      <KeyTakeaway tone="caution" label="À savoir">
        Les sept sections ci-dessous (prévisions face au consensus, courbe souveraine, secteur
        stratégique, qualité des données) restent adossées aux données d&apos;exemple de la Côte
        d&apos;Ivoire. Elles se brancheront pays par pays dès que le module 3 exposera cette
        profondeur d&apos;historique. Les repères ci-dessus, eux, suivent déjà{" "}
        {nomPays(country.code, country.name)}, en régime {libelleRegime(regime.regime).toLowerCase()}.
      </KeyTakeaway>

      <QuantitativeAnalysisView />
    </div>
  );
}
