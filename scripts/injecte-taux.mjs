/**
 * Injecte les taux du marche monetaire et les taux directeurs dans
 * `economic_indicators`.
 *
 *   node scripts/injecte-taux.mjs <taux-umoa.json> [chemin/backend]
 *   node scripts/injecte-taux.mjs <taux-umoa.json> [chemin/backend] --ecrire
 *
 * Sans `--ecrire`, rien n'est ecrit. Chaine de connexion lue dans le `.env`
 * du backend, jamais affichee, masquee dans les erreurs de Prisma.
 *
 * Un taux administre se decrit par ses paliers, pas par ses jours
 * ---------------------------------------------------------------
 * Le taux objectif des Federal Funds a 1 016 valeurs quotidiennes et **sept**
 * niveaux. Les 1 009 autres lignes repetent la precedente : elles ne portent
 * aucune information, et elles coutent trois choses — le poids en base, le
 * poids de la requete qui les rapportera, et le temps de la page qui les
 * attendra depuis l'Afrique de l'Ouest.
 *
 * On n'injecte donc que les **changements de valeur** des series
 * administrees. Ce n'est pas un echantillonnage : une fonction en escalier
 * est entierement decrite par ses marches, et la date de chaque marche est
 * precisement la date de la decision — le 18/09/2024 pour la Fed, le
 * 12/06/2024 pour la BCE. Lire la serie, c'est tenir la derniere valeur
 * jusqu'a la suivante.
 *
 * Les series **de marche**, elles, partent entieres : elles changent presque
 * chaque semaine, et c'est leur variation qui est l'information.
 *
 * Ce que ce jeu ne contient pas, et qu'il faut dire
 * ------------------------------------------------
 * **Le taux directeur annonce de la BCEAO n'y est pas.** Les exports portent
 * le marche monetaire de l'Union, pas la decision du Comite de politique
 * monetaire. Ce qu'on en tire de decide, c'est le plafond du corridor —
 * `SF3207H0AP`, le taux maximum de soumission, qui est le guichet de pret
 * marginal : 5,50 % jusqu'a la semaine 22 de 2025, puis 5,25 %, puis 5,00 %.
 * Toute page qui affichera « taux directeur BCEAO » devra le prendre
 * ailleurs, ou dire lequel elle montre.
 *
 * Deux formes de periode dans un meme dataset
 * -------------------------------------------
 * `2026-W34` pour l'hebdomadaire, `2026-09-16` pour le quotidien. Elles se
 * distinguent sans ambiguite — et la frequence est de toute facon le 7e
 * caractere du suffixe du code, selon la regle EDEN. Les melanger dans une
 * meme serie serait une faute ; dans un meme dataset, non.
 */

import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const PROVIDER = "BCEAO-EDEN";
const DATASET = "EDEN-TAUX";

/**
 * Alpha-2 quand il existe un pays, `null` pour une zone — la convention des
 * lignes deja presentes, ou l'agregat de l'Union porte `country = null`.
 * La zone reste lisible dans `seriesName`.
 */
const PAYS = { USA: "US", JPN: "JP", EMU: null, CEMAC: null, UMOA: null };

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const ECRIRE = process.argv.includes("--ecrire");

if (args.length === 0) {
  console.error("Usage : node scripts/injecte-taux.mjs <taux-umoa.json> [backend] [--ecrire]");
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

/* ---------------------------------------------------- lecture et reduction */

const charge = JSON.parse(readFileSync(fichier, "utf8"));
const meta = new Map(charge.series.map((s) => [s.seriesCode, s]));

const parSerie = new Map();
for (const o of charge.observations) {
  if (!parSerie.has(o.seriesCode)) parSerie.set(o.seriesCode, []);
  parSerie.get(o.seriesCode).push(o);
}

const aEcrire = [];
let gardeesTelles = 0;
let reduites = 0;
let economisees = 0;

for (const [code, points] of parSerie) {
  const s = meta.get(code);
  if (!s) {
    console.error(`Série ${code} sans métadonnée dans le fichier.`);
    process.exit(1);
  }
  points.sort((a, b) => a.period.localeCompare(b.period));

  let retenus = points;
  if (s.administre) {
    // Le premier point, puis chaque changement de valeur. La derniere
    // valeur vaut jusqu'a nouvel ordre.
    retenus = points.filter((p, i) => i === 0 || points[i - 1].value !== p.value);
    reduites += 1;
    economisees += points.length - retenus.length;
  } else {
    gardeesTelles += 1;
  }

  for (const p of retenus) {
    aEcrire.push({
      seriesCode: code,
      seriesName: `${s.libelle} — ${s.zone}`,
      country: PAYS[s.zone] ?? null,
      period: p.period,
      value: p.value,
    });
  }
}

// La cle d'unicite est (provider, dataset, seriesCode, period) : une periode
// en double ferait perdre une valeur en silence.
const vues = new Set();
for (const o of aEcrire) {
  const k = `${o.seriesCode}|${o.period}`;
  if (vues.has(k)) {
    console.error(`Clé en double : ${k} — rien n'est écrit.`);
    process.exit(1);
  }
  vues.add(k);
}

console.log(`fichier      : ${fichier}`);
console.log(`séries       : ${parSerie.size}  (${reduites} administrées, ${gardeesTelles} de marché)`);
console.log(`observations : ${charge.observations.length} lues`);
console.log();
console.log("Réduction des taux administrés à leurs paliers :");
console.log(`   ${economisees} ligne(s) répétant la précédente, écartées`);
console.log(`   ${aEcrire.length} ligne(s) à écrire`);
console.log();
console.log("Paliers des taux administrés :");
for (const s of charge.series) {
  if (!s.administre) continue;
  const pts = aEcrire.filter((o) => o.seriesCode === s.seriesCode);
  const suite = pts.slice(-3).map((p) => `${p.value} % (${p.period})`).join(", ");
  console.log(`   ${s.zone.padEnd(6)} ${s.libelle.slice(0, 42).padEnd(42)} ${pts.length} paliers · ${suite}`);
}
console.log();
console.log(`mode         : ${ECRIRE ? "ÉCRITURE" : "examen — rien ne sera écrit"}`);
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
  for (const p of parProvider) {
    console.log(
      `   ${String(p.provider).padEnd(16)} ${String(p.dataset).padEnd(18)} ${p._count._all} lignes`
    );
  }
  console.log();

  // Ces codes sont-ils deja presents sous un autre dataset ? Ce serait deux
  // valeurs pour la meme serie au meme instant, et l'ecran en choisirait une.
  const codes = [...parSerie.keys()];
  const ailleurs = await prisma.economicIndicator.findMany({
    where: { seriesCode: { in: codes }, NOT: { dataset: DATASET } },
    select: { provider: true, dataset: true, seriesCode: true },
    take: 20,
  });
  if (ailleurs.length) {
    console.log("⚠ Ces séries existent déjà sous un autre dataset :");
    for (const a of ailleurs.slice(0, 8)) {
      console.log(`   ${a.provider} / ${a.dataset} : ${a.seriesCode}`);
    }
    console.log("   Deux réponses pour la même série : à trancher avant d'écrire.");
    console.log();
  } else {
    console.log("Aucune de ces séries n'est déjà en base sous un autre dataset.");
    console.log();
  }

  if (!ECRIRE) {
    console.log(`Essai à blanc : ${aEcrire.length} lignes seraient écrites`);
    console.log(`sous provider="${PROVIDER}", dataset="${DATASET}".`);
    console.log();
    console.log("Relancez avec --ecrire pour les injecter.");
    console.log(`Annulation : DELETE FROM economic_indicators WHERE dataset = '${DATASET}'`);
    process.exit(0);
  }

  const LOT = 500;
  let ecrites = 0;
  for (let i = 0; i < aEcrire.length; i += LOT) {
    const lot = aEcrire.slice(i, i + LOT).map((o) => ({
      provider: PROVIDER,
      dataset: DATASET,
      seriesCode: o.seriesCode,
      seriesName: o.seriesName,
      country: o.country,
      period: o.period,
      value: o.value,
    }));
    const r = await prisma.economicIndicator.createMany({ data: lot, skipDuplicates: true });
    ecrites += r.count;
    process.stdout.write(`\r   écrites : ${ecrites} / ${aEcrire.length}`);
  }
  console.log();
  console.log();

  const apres = await prisma.economicIndicator.count({ where: { dataset: DATASET } });
  console.log(`${apres} ligne(s) sous dataset="${DATASET}".`);
  const ignorees = aEcrire.length - ecrites;
  if (ignorees > 0) {
    console.log(`${ignorees} ignorée(s) : déjà présentes.`);
  }
  console.log();
  console.log(`Annulation : DELETE FROM economic_indicators WHERE dataset = '${DATASET}'`);
} catch (error) {
  console.error();
  console.error("ÉCHEC :", sansSecret(error).slice(0, 400));
  process.exitCode = 1;
} finally {
  await prisma.$disconnect().catch(() => {});
}
