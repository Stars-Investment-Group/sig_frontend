/**
 * Injecte les observations EDEN dans `economic_indicators`.
 *
 *   node scripts/injecte-eden.mjs <eden.json> [chemin/backend]        # examen
 *   node scripts/injecte-eden.mjs <eden.json> [chemin/backend] --ecrire
 *
 * Sans `--ecrire`, **rien n'est ecrit** : le script compare le fichier a la
 * base et dit ce qu'il ferait. C'est le mode par defaut parce que la base
 * est partagee avec l'equipe backend et qu'on y regarde avant d'y toucher.
 *
 * La chaine de connexion
 * ----------------------
 * Lue dans le `.env` du backend, jamais affichee, et masquee dans les
 * messages d'erreur de Prisma — qui la recrachent volontiers en entier.
 * Meme precaution que `seed-neon.mjs`.
 *
 * Le telescopage avec DBnomics
 * ----------------------------
 * La table contient deja ~4 991 observations BCEAO venues de DBnomics, et
 * EDEN republie les memes grandeurs. La cle d'unicite etant
 * `(provider, dataset, seriesCode, period)`, un `provider` different
 * suffirait a eviter l'erreur d'ecriture — et c'est precisement le piege :
 * on se retrouverait avec **deux valeurs pour la meme serie au meme mois**,
 * sans aucune erreur, et l'ecran en choisirait une au hasard.
 *
 * Le script compare donc les deux sources avant d'ecrire quoi que ce soit,
 * et dit combien de couples (serie, periode) existent des deux cotes, et
 * sur combien les valeurs different.
 */

import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const PROVIDER = "BCEAO-EDEN";

/**
 * Le `dataset` est parametrable, et c'est ce qui evite un injecteur de plus.
 * Les sous-indices de prix, les taux ou tout autre jeu EDEN hors cadrage ont
 * exactement la meme forme de fichier ; seul leur cloisonnement en base
 * change. Un dataset par jeu garde les requetes des cartes independantes :
 * `?provider=BCEAO-EDEN` seul rend deja 825 Ko.
 *
 *   --dataset=EDEN-PRIX
 */
const DATASET = (process.argv.find((a) => a.startsWith("--dataset=")) ?? "")
  .split("=")[1] || "EDEN";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const ECRIRE = process.argv.includes("--ecrire");

if (args.length === 0) {
  console.error("Usage : node scripts/injecte-eden.mjs <eden.json> [backend] [--ecrire]");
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
  console.error('Passez son chemin :  node scripts/injecte-eden.mjs eden.json "C:/.../backend_tracker"');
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
  return line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "");
})();

if (!databaseUrl) {
  console.error("DATABASE_URL absent du .env du backend.");
  process.exit(1);
}

let PrismaClient;
try {
  const requireFromBackend = createRequire(resolve(backend, "package.json"));
  ({ PrismaClient } = requireFromBackend("@prisma/client"));
} catch (error) {
  console.error("Client Prisma introuvable dans le backend.");
  console.error("Depuis le dossier du backend :  npx prisma generate");
  process.exit(1);
}

/* ------------------------------------------------------------ le fichier */

const charge = JSON.parse(readFileSync(fichier, "utf8"));
const series = new Map(charge.series.map((s) => [s.seriesCode, s]));
const observations = charge.observations;

console.log(`fichier      : ${fichier}`);
console.log(`séries       : ${series.size}`);
console.log(`observations : ${observations.length}`);
console.log(`mode         : ${ECRIRE ? "ÉCRITURE" : "examen — rien ne sera écrit"}`);
console.log();

const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });

/** Prisma met la chaine de connexion dans ses erreurs. Jamais a l'ecran. */
function sansSecret(error) {
  return String(error?.message ?? error).replaceAll(databaseUrl, "***");
}

try {
  /* ------------------------------------------------- etat de la table */

  const parProvider = await prisma.economicIndicator.groupBy({
    by: ["provider", "dataset"],
    _count: { _all: true },
  });

  console.log("Déjà en base :");
  if (parProvider.length === 0) {
    console.log("   (table vide)");
  }
  for (const p of parProvider) {
    console.log(`   ${String(p.provider).padEnd(16)} ${String(p.dataset).padEnd(18)} ${p._count._all} lignes`);
  }
  console.log();

  /* ------------------------------- telescopage avec les autres sources */

  const codes = [...new Set(observations.map((o) => o.seriesCode))];
  const existantes = await prisma.economicIndicator.findMany({
    where: { seriesCode: { in: codes } },
    select: { provider: true, seriesCode: true, period: true, value: true },
  });

  const parCle = new Map();
  for (const e of existantes) {
    parCle.set(`${e.seriesCode}|${e.period}`, e);
  }

  let communes = 0;
  let divergentes = 0;
  // Un ecart de 0,1 sur -2 982 est un arrondi ; un ecart de 87 sur -479
  // est une revision. Les confondre dans un seul total de 317 transforme
  // une information en alarme, et une alarme en bruit qu'on finit par
  // ignorer. On les separe a 0,5 %.
  let arrondis = 0;
  let revisions = 0;
  const exemples = [];
  const aEcrire = [];

  for (const o of observations) {
    const cle = `${o.seriesCode}|${o.period}`;
    const deja = parCle.get(cle);
    if (deja && deja.provider !== PROVIDER) {
      communes += 1;
      const ecart = Math.abs(Number(deja.value) - o.value);
      if (ecart > 1e-6) {
        divergentes += 1;
        const base = Math.max(Math.abs(Number(deja.value)), 1e-9);
        if (ecart / base < 0.005) {
          arrondis += 1;
        } else {
          revisions += 1;
          if (exemples.length < 8) {
            const pct = ((ecart / base) * 100).toFixed(1);
            exemples.push(`${o.seriesCode} ${o.period} : ${deja.provider}=${deja.value} → EDEN=${o.value}  (${pct} %)`);
          }
        }
      }
    }
    aEcrire.push(o);
  }

  console.log("Recoupement avec les sources déjà présentes :");
  console.log(`   couples (série, période) communs : ${communes}`);
  console.log(`   dont valeurs différentes          : ${divergentes}`);
  console.log(`      · écarts d'arrondi (< 0,5 %)   : ${arrondis}`);
  console.log(`      · révisions réelles (≥ 0,5 %)  : ${revisions}`);
  if (exemples.length) {
    console.log();
    console.log("   Révisions — EDEN est la source de la Banque, donc la plus à jour :");
    for (const e of exemples) console.log(`      ${e}`);
  }
  if (communes > 0 && divergentes === 0) {
    console.log("   → les deux sources concordent partout où elles se recouvrent.");
  }
  console.log();

  /* --------------------------------------------------------- ecriture */

  if (!ECRIRE) {
    console.log(`Essai à blanc : ${aEcrire.length} lignes seraient écrites`);
    console.log(`sous provider="${PROVIDER}", dataset="${DATASET}".`);
    console.log();
    console.log("Relancez avec --ecrire pour les injecter.");
    process.exit(0);
  }

  // `createMany` avec `skipDuplicates` plutot qu'un `upsert` ligne a ligne :
  // 5 000 allers-retours vers Neon depuis l'Afrique de l'Ouest, a 0,5 s le
  // trajet, prendraient une demi-heure. Les lots de 500 tiennent largement
  // sous la limite de parametres de Postgres.
  const LOT = 500;
  let ecrites = 0;
  for (let i = 0; i < aEcrire.length; i += LOT) {
    const lot = aEcrire.slice(i, i + LOT).map((o) => ({
      provider: PROVIDER,
      dataset: DATASET,
      seriesCode: o.seriesCode,
      seriesName: series.get(o.seriesCode)?.libelleCadrage
        ?? series.get(o.seriesCode)?.libelle
        ?? o.seriesCode,
      // L'agregat de l'Union n'est pas un pays : sa colonne reste nulle,
      // comme pour les 4 991 observations deja presentes.
      country: o.countryAlpha2 ?? null,
      period: o.period,
      value: o.value,
    }));
    const r = await prisma.economicIndicator.createMany({
      data: lot,
      skipDuplicates: true,
    });
    ecrites += r.count;
    process.stdout.write(`\r   écrites : ${ecrites} / ${aEcrire.length}`);
  }
  console.log();
  console.log();

  const apres = await prisma.economicIndicator.count({ where: { provider: PROVIDER } });
  console.log(`${ecrites} ligne(s) insérée(s) — ${apres} au total sous "${PROVIDER}".`);
  const ignorees = aEcrire.length - ecrites;
  if (ignorees > 0) {
    console.log(`${ignorees} ignorée(s) : déjà présentes sous le même provider.`);
  }
} catch (error) {
  console.error();
  console.error("ÉCHEC :", sansSecret(error).slice(0, 400));
  process.exitCode = 1;
} finally {
  await prisma.$disconnect().catch(() => {});
}
