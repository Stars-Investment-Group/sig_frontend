/**
 * Injecte les observations macro des bulletins UMOA-Titres dans
 * `economic_indicators`.
 *
 *   node scripts/injecte-bulletins.mjs <bulletins.json> [chemin/backend]
 *   node scripts/injecte-bulletins.mjs <bulletins.json> [chemin/backend] --ecrire
 *
 * Sans `--ecrire`, **rien n'est ecrit**. La base est partagee avec l'equipe
 * backend : on regarde avant d'y toucher. Meme precaution que
 * `injecte-eden.mjs` pour la chaine de connexion — lue dans le `.env` du
 * backend, jamais affichee, masquee dans les erreurs de Prisma.
 *
 * 7 364 lignes lues, 2 090 faits — et pourquoi
 * -------------------------------------------
 * Le lecteur sort 7 364 observations, mais ce ne sont pas 7 364 grandeurs
 * distinctes : **chaque bulletin trimestriel reimprime tout l'historique**.
 * Les depenses de l'Union pour 2018 figurent dans seize bulletins
 * consecutifs. Il n'y a que 2 090 couples (pays, indicateur, frequence,
 * periode) differents, dont 690 publies plusieurs fois et 429 ou les
 * bulletins **ne donnent pas la meme valeur** : ce sont des revisions.
 *
 * C'est exactement une dimension de millesime, et la table n'en a pas : sa
 * cle d'unicite est `(provider, dataset, seriesCode, period)`. Ecrire les
 * 7 364 lignes telles quelles, ce serait 5 274 collisions silencieuses dont
 * le dernier ecrivain gagne — donc une table remplie de la valeur du
 * bulletin arrive en dernier dans le fichier, au hasard de l'ordre de
 * lecture. C'est la panne que `CLAUDE.md` decrit pour `macro_data` : « each
 * resync overwrites the value instead of keeping the revision ».
 *
 * On reduit donc au **bulletin le plus recent**, comme `toObservations`
 * reduit les millesimes. L'historique des revisions reste dans le JSON ; sa
 * place en base est la migration de millesime que l'equipe backend a
 * enregistree sans jamais l'executer. Le script imprime le compte des
 * revisions a chaque passage, pour que rien ne se perde en silence.
 *
 * Les projections ne touchent pas l'historique
 * --------------------------------------------
 * Un bulletin imprime l'annee en cours avec une asterisque : c'est une
 * prevision. La table n'a **aucune colonne** pour le dire — pas de
 * `isForecast`. Les ranger sous le meme `dataset` que les mesures ferait
 * afficher une prevision comme un fait constate.
 *
 * Elles partent donc sous un `dataset` distinct, `BULLETIN-PROJ`. Apres
 * reduction il n'y a aucune collision possible entre les deux : une cle est
 * soit mesuree, soit projetee, jamais les deux — 245 projections ont
 * justement ete remplacees par la mesure d'un bulletin ulterieur, et c'est
 * la reduction qui s'en charge.
 *
 * Le recoupement avec EDEN, qui est le vrai controle
 * --------------------------------------------------
 * Deux grandeurs existent des deux cotes : le solde budgetaire annuel
 * (`FP1043A0AP`) et l'inflation mensuelle (`SR3072M0BP`). Les sources sont
 * independantes — un portail de la BCEAO d'un cote, les PDF de l'agence de
 * la dette de l'autre. Si elles concordent, l'extraction est juste ; si
 * elles divergent, le script le dit avant d'ecrire. C'est ce controle qui a
 * tranche le desaccord DBnomics/EDEN, et il n'a de valeur que tant qu'on
 * accepte qu'il echoue.
 */

import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const PROVIDER = "UMOA-TITRES";
const DATASET_MESURE = "BULLETIN";
const DATASET_PROJ = "BULLETIN-PROJ";

/**
 * Alpha-2, et `null` pour l'agregat de l'Union — la convention des 4 991
 * lignes DBnomics et des 5 159 lignes EDEN deja presentes. Une troisieme
 * convention dans la meme table serait un piege de plus.
 */
const ALPHA2 = {
  BEN: "BJ",
  BFA: "BF",
  CIV: "CI",
  GNB: "GW",
  MLI: "ML",
  NER: "NE",
  SEN: "SN",
  TGO: "TG",
  UMOA: null,
};

/**
 * Le libelle porte l'unite, parce que la table ne l'a pas en colonne. Un
 * solde en milliards de FCFA et un solde en pourcentage du PIB sont deux
 * series distinctes, et c'est ici que la difference devient lisible.
 */
const LIBELLE = {
  depenses: ["Dépenses totales et prêts nets", "milliards FCFA"],
  recettes_et_dons: ["Recettes totales et dons", "milliards FCFA"],
  solde_budgetaire: ["Solde budgétaire global, dons compris", "milliards FCFA"],
  solde_budgetaire_pct_pib: ["Solde budgétaire global, dons compris", "% du PIB"],
  inflation: ["Taux d'inflation en glissement annuel", "%"],
  masse_monetaire: ["Masse monétaire (M2), glissement annuel", "%"],
  production_industrielle: ["Production industrielle, glissement annuel", "%"],
};

/**
 * Ce que les controles ont etabli — 2026-11-29
 * -------------------------------------------
 * Le bloc **annuel** (TOFE : recettes, depenses, solde, solde en % du PIB)
 * est verifie de trois facons independantes :
 *
 *   · `recettes - depenses = solde` : 111 cas sur 111, aucun echec. Une
 *     colonne lue de travers casserait cette egalite immediatement.
 *   · `solde / PIB nominal = solde en % du PIB`, le PIB venant d'EDEN donc
 *     d'une autre source : 63 cas sur 63.
 *   · le solde annuel contre EDEN `FP1043A0AP` : 48 sur 54, et les six
 *     ecarts sont tous sur 2019-2020 — les bulletins ont cesse de
 *     reimprimer ces annees, EDEN a continue de les reviser. Effet de
 *     millesime, pas faute de lecture. 2021 a 2024 : sans ecart.
 *
 * Le bloc **mensuel et trimestriel** a d'abord ete refuse, sur un
 * diagnostic qui s'est revele faux. Il merite d'etre raconte, parce que
 * c'est le genre d'erreur qu'on refait.
 *
 * L'inflation mensuelle ne concordait avec EDEN qu'a 87 %, et un test
 * maison avait trouve 22 valeurs « appartenant a un autre mois » : d'ou la
 * conclusion que l'attribution des periodes etait fautive. Le test ne
 * prouvait rien. Sur des taux a un decimal dans une plage etroite, une
 * valeur retrouvee a trois ou douze mois d'ecart est une coincidence
 * banale — et sur une dizaine de decalages essayes, elle devient probable.
 *
 * La verification serieuse a consiste a **relire les memes tableaux par
 * coordonnees**, sans rien supposer du decoupage en colonnes, et a
 * comparer : la ou les deux methodes voient la meme cellule, elles donnent
 * la meme valeur, **1 889 fois sur 1 889**. L'attribution etait juste.
 *
 * Ce que cette relecture a trouve, en revanche, c'est un vrai defaut de
 * **couverture** : `find_tables()` ne detecte pas les tableaux sans filets,
 * et le lecteur ne lisait alors rien sur ces pages, sans le signaler. 621
 * observations manquaient. `lire-bulletins.py` les recupere depuis.
 *
 * L'ecart avec EDEN n'a pas bouge pour autant — 87,3 % avant, 87,1 % apres.
 * C'est donc une **difference de source** : les bulletins impriment ce qui
 * etait connu au trimestre, EDEN porte la serie revisee. Exactement le
 * rapport DBnomics/EDEN, qui se traite par la colonne `provider` et non en
 * jetant des donnees. Tout est donc injecte, et le recoupement reste
 * affiche a chaque passage pour que l'ecart ne devienne pas invisible.
 */

/**
 * La frequence se lit dans la forme de la periode, et elle entre dans le
 * code de serie. L'inflation des bulletins est tantot mensuelle, tantot
 * trimestrielle : melangees sous un seul code, elles formeraient une serie
 * a cadence variable qu'un graphique tracerait comme une droite reguliere.
 * C'est la lecon d'EDEN — un code sert une frequence et une seule.
 */
function frequence(periode) {
  if (/^\d{4}$/.test(periode)) return "A";
  if (/^\d{4}-Q[1-4]$/.test(periode)) return "T";
  if (/^\d{4}-\d{2}$/.test(periode)) return "M";
  return null;
}

const NOM_FREQUENCE = { A: "annuel", T: "trimestriel", M: "mensuel" };

/** Recoupements possibles avec EDEN : suffixe EDEN par indicateur et frequence. */
const RECOUPE = {
  "solde_budgetaire|A": "FP1043A0AP",
  "inflation|M": "SR3072M0BP",
};

/**
 * La frontiere entre « ancien » et « recent » pour juger un ecart. Un
 * millesime ne touche que des periodes que les bulletins ont cesse de
 * reimprimer ; au-dela de cette date, un ecart demande une explication.
 */
const RECENT = "2025-01";

const PREFIXE_EDEN = {
  CIV: "AAA",
  BEN: "BBB",
  BFA: "CCC",
  MLI: "DDD",
  NER: "HHH",
  SEN: "KKK",
  GNB: "SSS",
  TGO: "TTT",
  UMOA: "ZZZ",
};

/* -------------------------------------------------------------- arguments */

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const ECRIRE = process.argv.includes("--ecrire");
if (args.length === 0) {
  console.error("Usage : node scripts/injecte-bulletins.mjs <bulletins.json> [backend] [--ecrire]");
  process.exit(2);
}

const fichier = resolve(args[0]);
const backend = resolve(args[1] ?? resolve(root, "../../backend_tracker"));

if (!existsSync(fichier)) {
  console.error(`Fichier introuvable : ${fichier}`);
  process.exit(1);
}
if (!existsSync(backend)) {
  console.error(`Backend introuvable : ${backend}`);
  console.error("Passez son chemin en second argument.");
  process.exit(1);
}

const envPath = resolve(backend, ".env");
if (!existsSync(envPath)) {
  console.error(`Pas de .env dans ${backend} — la chaine de connexion y est lue.`);
  process.exit(1);
}

/** Lit DATABASE_URL sans jamais l'afficher. */
const databaseUrl = (() => {
  const line = readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .find((l) => l.trimStart().startsWith("DATABASE_URL"));
  if (!line) return null;
  return line
    .slice(line.indexOf("=") + 1)
    .trim()
    .replace(/^["']|["']$/g, "");
})();

if (!databaseUrl) {
  console.error("DATABASE_URL absent du .env du backend.");
  process.exit(1);
}

let PrismaClient;
try {
  const requireFromBackend = createRequire(resolve(backend, "package.json"));
  ({ PrismaClient } = requireFromBackend("@prisma/client"));
} catch {
  console.error("Client Prisma introuvable dans le backend.");
  console.error("Depuis le dossier du backend :  npx prisma generate");
  process.exit(1);
}

/* --------------------------------------------------- lecture et reduction */

const charge = JSON.parse(readFileSync(fichier, "utf8"));
const brutes = charge.macro ?? [];

if (brutes.length === 0) {
  console.error("Aucune observation macro dans le fichier.");
  process.exit(1);
}

const inconnus = [...new Set(brutes.map((o) => o.indicateur))].filter((i) => !LIBELLE[i]);
if (inconnus.length) {
  console.error(`Indicateurs sans libellé ni unité : ${inconnus.join(", ")}`);
  console.error("Ajoutez-les à LIBELLE — une série sans unité est un chiffre sans sens.");
  process.exit(1);
}

const paysInconnus = [...new Set(brutes.map((o) => o.pays))].filter((p) => !(p in ALPHA2));
if (paysInconnus.length) {
  console.error(`Pays hors table de correspondance : ${paysInconnus.join(", ")}`);
  process.exit(1);
}

const groupes = new Map();
let periodesIllisibles = 0;

for (const o of brutes) {
  const f = frequence(o.periode);
  if (!f) {
    periodesIllisibles += 1;
    continue;
  }
  const cle = `${o.pays}|${o.indicateur}|${f}|${o.periode}`;
  if (!groupes.has(cle)) groupes.set(cle, []);
  groupes.get(cle).push(o);
}

let republiees = 0;
let revisions = 0;
let projectionsRemplacees = 0;
const exemplesRevision = [];
const retenues = [];

for (const [cle, lot] of groupes) {
  if (lot.length > 1) republiees += 1;

  const valeurs = new Set(lot.map((o) => Math.round(o.valeur * 1e6)));
  if (valeurs.size > 1) {
    revisions += 1;
    if (exemplesRevision.length < 6) {
      const tri = [...lot].sort((a, b) => a.trimestre.localeCompare(b.trimestre));
      const p = tri[0];
      const d = tri[tri.length - 1];
      exemplesRevision.push(
        `${cle.replace(/\|/g, " ")} : ${p.valeur} (${p.trimestre}) → ${d.valeur} (${d.trimestre})`
      );
    }
  }

  // Le bulletin le plus recent gagne. Son format `AAAA-Qn` se compare
  // lexicographiquement dans le bon ordre, ce qui evite un parsing de plus.
  const gagnant = lot.reduce((a, b) => (b.trimestre > a.trimestre ? b : a));

  // Une projection remplacee par une mesure ulterieure : la reduction fait
  // le travail, on le compte pour pouvoir le verifier.
  if (gagnant.projection === false && lot.some((o) => o.projection === true)) {
    projectionsRemplacees += 1;
  }

  const [libelle, unite] = LIBELLE[gagnant.indicateur];
  const f = cle.split("|")[2];
  retenues.push({
    seriesCode: `BUL-${gagnant.pays}-${gagnant.indicateur.toUpperCase()}-${f}`,
    seriesName: `${libelle} — ${unite}, ${NOM_FREQUENCE[f]}`,
    country: ALPHA2[gagnant.pays],
    pays: gagnant.pays,
    indicateur: gagnant.indicateur,
    frequence: f,
    period: gagnant.periode,
    value: gagnant.valeur,
    projection: gagnant.projection === true,
  });
}

/* ------------------------------------- controle arithmetique interne */

/**
 * `recettes - depenses = solde`. C'est le controle le moins cher et le plus
 * severe du lot : une colonne decalee d'un cran, un signe perdu ou une
 * ligne attribuee au mauvais pays casse l'egalite tout de suite, sans
 * qu'aucune source exterieure soit necessaire.
 */
const valeurFiscale = new Map();
for (const o of retenues) {
  if (o.frequence === "A") valeurFiscale.set(`${o.pays}|${o.indicateur}|${o.period}`, o.value);
}

let coherents = 0;
const incoherents = [];
for (const o of retenues) {
  if (o.indicateur !== "solde_budgetaire" || o.frequence !== "A") continue;
  const r = valeurFiscale.get(`${o.pays}|recettes_et_dons|${o.period}`);
  const d = valeurFiscale.get(`${o.pays}|depenses|${o.period}`);
  if (r === undefined || d === undefined) continue;
  if (Math.abs(r - d - o.value) < 1) coherents += 1;
  else {
    incoherents.push(
      `${o.pays} ${o.period} : ${r} − ${d} = ${(r - d).toFixed(1)} mais solde=${o.value}`
    );
  }
}

/* ------------------------------------------------ perimetre d'injection */

const aInjecter = retenues;

const mesurees = aInjecter.filter((o) => !o.projection);
const projetees = aInjecter.filter((o) => o.projection);

// Apres reduction une cle est unique par construction. On l'assure quand
// meme : c'est le genre de faute dont les totaux restent plausibles.
const vues = new Set();
for (const o of aInjecter) {
  const k = `${o.seriesCode}|${o.period}`;
  if (vues.has(k)) {
    console.error(`Clé en double après réduction : ${k} — réduction incorrecte, rien n'est écrit.`);
    process.exit(1);
  }
  vues.add(k);
}

console.log(`fichier            : ${fichier}`);
console.log(`observations lues  : ${brutes.length}`);
if (periodesIllisibles) console.log(`périodes illisibles: ${periodesIllisibles} (ignorées)`);
console.log();
console.log("Ce que les bulletins répètent :");
console.log(`   faits distincts (pays, indicateur, fréquence, période) : ${groupes.size}`);
console.log(`   dont publiés par plusieurs bulletins                   : ${republiees}`);
console.log(`   dont les bulletins donnent des valeurs différentes     : ${revisions}`);
console.log(`   projections remplacées par une mesure ultérieure       : ${projectionsRemplacees}`);
if (exemplesRevision.length) {
  console.log();
  console.log("   Révisions — on garde la valeur du bulletin le plus récent :");
  for (const e of exemplesRevision) console.log(`      ${e}`);
}
console.log();
console.log("Contrôle arithmétique interne (recettes − dépenses = solde) :");
console.log(`   ${coherents} vérifiés, ${incoherents.length} en échec`);
for (const e of incoherents.slice(0, 6)) console.log(`      ${e}`);
if (incoherents.length) {
  console.log();
  console.log("   Une colonne est lue de travers. Rien ne sera écrit.");
  process.exit(1);
}
console.log();

const parInd = new Map();
for (const o of aInjecter) parInd.set(o.indicateur, (parInd.get(o.indicateur) ?? 0) + 1);
console.log("Par indicateur :");
for (const [i, n] of [...parInd].sort()) console.log(`   ${String(n).padStart(5)}  ${i}`);
console.log();

console.log("À écrire après réduction :");
console.log(`   ${String(mesurees.length).padStart(5)} mesurées    → dataset="${DATASET_MESURE}"`);
console.log(`   ${String(projetees.length).padStart(5)} projections → dataset="${DATASET_PROJ}"`);
console.log(
  `   ${new Set(aInjecter.map((o) => o.seriesCode)).size} séries, ` +
    `${new Set(aInjecter.map((o) => o.pays)).size} entités`
);
console.log(`mode               : ${ECRIRE ? "ÉCRITURE" : "examen — rien ne sera écrit"}`);
console.log();

const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });

/** Prisma met la chaine de connexion dans ses erreurs. Jamais a l'ecran. */
function sansSecret(error) {
  return String(error?.message ?? error).replaceAll(databaseUrl, "***");
}

try {
  const parProvider = await prisma.economicIndicator.groupBy({
    by: ["provider", "dataset"],
    _count: { _all: true },
  });
  console.log("Déjà en base :");
  if (parProvider.length === 0) console.log("   (table vide)");
  for (const p of parProvider) {
    console.log(
      `   ${String(p.provider).padEnd(16)} ${String(p.dataset).padEnd(18)} ${p._count._all} lignes`
    );
  }
  console.log();

  /* ------------------------------- recoupement avec les lignes EDEN */

  const aRecouper = aInjecter.filter(
    (o) => !o.projection && RECOUPE[`${o.indicateur}|${o.frequence}`]
  );

  if (aRecouper.length) {
    const codeEden = (o) => PREFIXE_EDEN[o.pays] + RECOUPE[`${o.indicateur}|${o.frequence}`];
    const codesEden = [...new Set(aRecouper.map(codeEden))];
    const eden = await prisma.economicIndicator.findMany({
      where: { provider: "BCEAO-EDEN", seriesCode: { in: codesEden } },
      select: { seriesCode: true, period: true, value: true },
    });
    const parCle = new Map(eden.map((e) => [`${e.seriesCode}|${e.period}`, Number(e.value)]));

    let compares = 0;
    let identiques = 0;
    const ecarts = [];
    let periodeMax = "";
    for (const o of aRecouper) {
      const cle = `${codeEden(o)}|${o.period}`;
      if (!parCle.has(cle)) continue;
      compares += 1;
      if (o.period > periodeMax) periodeMax = o.period;
      const ecart = Math.abs(parCle.get(cle) - o.value);
      if (ecart < 0.05) identiques += 1;
      else {
        ecarts.push({
          periode: o.period,
          ecart,
          texte: `${o.pays} ${o.indicateur} ${o.period} : EDEN=${parCle.get(cle)} vs bulletin=${o.value}`,
        });
      }
    }

    console.log("Recoupement avec les observations EDEN déjà en base :");
    console.log(`   couples comparables  : ${compares}`);
    console.log(`   concordants (< 0,05) : ${identiques}`);
    if (compares > 0) {
      console.log(`   taux de concordance  : ${((identiques / compares) * 100).toFixed(1)} %`);
    }
    if (ecarts.length) {
      // Trois populations a ne pas confondre. Un ecart de 0,1 sur un taux
      // publie a un decimal est un arrondi. Un ecart reel sur une periode
      // ancienne est un millesime : le bulletin a cesse de reimprimer
      // l'annee, EDEN a continue de la reviser. Un ecart reel sur une
      // periode recente serait autre chose, et c'est le seul qui doive
      // arreter la main.
      const arrondis = ecarts.filter((e) => e.ecart <= 0.15);
      const reels = ecarts.filter((e) => e.ecart > 0.15);
      const recents = reels.filter((e) => e.periode >= RECENT);
      console.log(`   dont arrondis (<= 0,15) : ${arrondis.length}`);
      console.log(`   écarts réels (> 0,15)   : ${reels.length}`);
      console.log(`      · périodes anciennes (< ${RECENT}) : ${reels.length - recents.length}`);
      console.log(`      · périodes récentes (>= ${RECENT}) : ${recents.length}`);
      console.log();
      console.log("   Écarts réels — deux sources qui ne disent pas la même chose :");
      for (const e of reels.slice(0, 8)) console.log(`      ${e.texte}`);
      console.log();
      if (recents.length === 0) {
        console.log("   → aucun écart réel sur les périodes récentes : effet de millésime.");
        console.log("     Les bulletins impriment ce qui était connu, EDEN la série révisée.");
      } else {
        console.log(`   → ${recents.length} écart(s) réel(s) sur des périodes récentes, qu'un`);
        console.log("     millésime n'explique pas. À regarder avant d'écrire :");
        for (const e of recents.slice(0, 6)) console.log(`      ${e.texte}`);
      }
    } else if (compares > 0) {
      console.log("   → les deux sources concordent partout où elles se recouvrent.");
    }
    if (compares === 0) {
      console.log("   → aucun recoupement trouvé (EDEN absent de la table ?).");
    }
    console.log();
  }

  /* ------------------------------------------------------- ecriture */

  if (!ECRIRE) {
    console.log(`Essai à blanc : ${aInjecter.length} lignes seraient écrites`);
    console.log(`sous provider="${PROVIDER}".`);
    console.log();
    console.log("Relancez avec --ecrire pour les injecter.");
    console.log(`Annulation : DELETE FROM economic_indicators WHERE provider = '${PROVIDER}'`);
    process.exit(0);
  }

  const LOT = 500;
  let ecrites = 0;
  for (const [dataset, lignes] of [
    [DATASET_MESURE, mesurees],
    [DATASET_PROJ, projetees],
  ]) {
    for (let i = 0; i < lignes.length; i += LOT) {
      const lot = lignes.slice(i, i + LOT).map((o) => ({
        provider: PROVIDER,
        dataset,
        seriesCode: o.seriesCode,
        seriesName: o.seriesName,
        country: o.country,
        period: o.period,
        value: o.value,
      }));
      const r = await prisma.economicIndicator.createMany({ data: lot, skipDuplicates: true });
      ecrites += r.count;
      process.stdout.write(`\r   écrites : ${ecrites} / ${aInjecter.length}`);
    }
  }
  console.log();
  console.log();

  const apres = await prisma.economicIndicator.groupBy({
    by: ["dataset"],
    where: { provider: PROVIDER },
    _count: { _all: true },
  });
  for (const a of apres) {
    console.log(`   ${String(a.dataset).padEnd(18)} ${a._count._all} lignes sous "${PROVIDER}"`);
  }
  const ignorees = aInjecter.length - ecrites;
  if (ignorees > 0) {
    console.log(`${ignorees} ignorée(s) : déjà présentes sous le même provider.`);
  }
  console.log();
  console.log(`Annulation : DELETE FROM economic_indicators WHERE provider = '${PROVIDER}'`);
} catch (error) {
  console.error();
  console.error("ÉCHEC :", sansSecret(error).slice(0, 400));
  process.exitCode = 1;
} finally {
  await prisma.$disconnect().catch(() => {});
}
