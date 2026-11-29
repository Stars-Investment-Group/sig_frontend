/**
 * Injecte les Eurobonds des bulletins dans `sovereign_yields`.
 *
 *   node scripts/injecte-eurobonds.mjs <bulletins.json> [backend]
 *   node scripts/injecte-eurobonds.mjs <bulletins.json> [backend] --ecrire
 *
 * Sans `--ecrire`, rien n'est ecrit : le script dit ce qu'il ferait.
 *
 * Ce qui entre, et ce qui reste dehors
 * ------------------------------------
 * **Le dernier trimestre seulement.** Les 309 cotations couvrent seize
 * trimestres, et `/markets/yields` rend la table entiere sans filtre ni
 * pagination : tout injecter afficherait 309 lignes sur un bloc concu
 * pour en montrer cinq. L'historique reste dans le JSON, pret pour le
 * jour ou la page saura filtrer sur une periode.
 *
 * **Les ISIN internationaux seulement.** Un Eurobond se negocie sous un
 * ISIN `XS`. Les bulletins listent aussi les encours domestiques, sous
 * des ISIN `CI0000…`, `TG0000…` : ce sont des titres du marche regional,
 * pas des Eurobonds, et le lecteur en avait ramasse trente au passage.
 *
 * Idempotence sans cle d'unicite
 * ------------------------------
 * `sovereign_yields` n'a ni contrainte d'unicite ni colonne de source :
 * relancer empilerait les lignes. Le script retire donc d'abord **ses
 * propres lignes**, reconnaissables a l'ISIN `XS` inscrit dans
 * `instrument_name`, et n'y touche a rien d'autre. Les cinq lignes de
 * maquette posees par `seed-neon` ne sont pas concernees.
 */

import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const ECRIRE = process.argv.includes("--ecrire");

if (args.length === 0) {
  console.error("Usage : node scripts/injecte-eurobonds.mjs <bulletins.json> [backend] [--ecrire]");
  process.exit(2);
}

const fichier = resolve(args[0]);
const backend = resolve(args[1] ?? resolve(root, "../../backend_tracker"));

for (const [chemin, quoi] of [[fichier, "Fichier"], [backend, "Backend"]]) {
  if (!existsSync(chemin)) {
    console.error(`${quoi} introuvable : ${chemin}`);
    process.exit(1);
  }
}

const envPath = resolve(backend, ".env");
if (!existsSync(envPath)) {
  console.error(`Pas de .env dans ${backend}.`);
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
} catch {
  console.error("Client Prisma introuvable. Dans le backend :  npx prisma generate");
  process.exit(1);
}

/* ------------------------------------------------------- preparation */

// Le sigle d'emetteur du libelle est plus fiable que la colonne
// « Emetteur » : celle-ci est vide sur trente lignes et s'ecrit de quatre
// facons differentes pour la Cote d'Ivoire selon l'annee du bulletin.
const EMETTEUR = { CI: "CIV", SN: "SEN", BJ: "BEN", BE: "BEN" };

/** Fin du trimestre : « 2026-Q3 » -> 2026-09-30. */
function finDeTrimestre(t) {
  const m = /^(\d{4})-Q([1-4])$/.exec(t);
  if (!m) return null;
  const mois = Number(m[2]) * 3;
  return new Date(Date.UTC(Number(m[1]), mois, 0));
}

const charge = JSON.parse(readFileSync(fichier, "utf8"));
const tous = charge.eurobonds.filter((e) => /^XS[A-Z0-9]{9}\d$/.test(e.isin));
const domestiques = charge.eurobonds.length - tous.length;

const trimestres = [...new Set(tous.map((e) => e.trimestre))].sort();
const dernier = trimestres[trimestres.length - 1];
const precedent = trimestres[trimestres.length - 2];

const courants = tous.filter((e) => e.trimestre === dernier && e.yieldToMaturity != null);
const avant = new Map(
  tous.filter((e) => e.trimestre === precedent).map((e) => [e.isin, e.yieldToMaturity])
);

console.log(`fichier          : ${fichier}`);
console.log(`cotations lues   : ${charge.eurobonds.length}`);
console.log(`dont domestiques : ${domestiques} (ISIN non XS — écartées, ce ne sont pas des Eurobonds)`);
console.log(`trimestres       : ${trimestres.length}, du ${trimestres[0]} au ${dernier}`);
console.log(`à injecter       : ${courants.length} obligations du ${dernier}`);
console.log(`variation calculée contre ${precedent}`);
console.log(`mode             : ${ECRIRE ? "ÉCRITURE" : "examen — rien ne sera écrit"}`);
console.log();

const periode = finDeTrimestre(dernier);
const lignes = [];
const sansPays = [];

for (const e of courants) {
  const sigle = (/^([A-Z]+)/.exec(e.libelle ?? "") ?? [])[1] ?? "";
  const pays = EMETTEUR[sigle.slice(0, 2)] ?? null;
  if (!pays) {
    sansPays.push(`${e.isin} « ${e.libelle ?? ""} »`);
    continue;
  }
  const echeance = (/(\d{4})\s*$/.exec(e.libelle ?? "") ?? [])[1] ?? null;
  const ancien = avant.get(e.isin);
  lignes.push({
    countryCode: pays,
    // L'ISIN est inscrit dans le nom : la table n'a pas de colonne pour
    // lui, et c'est la seule chose qui rende la ligne tracable jusqu'au
    // bulletin — et reconnaissable par ce script au prochain passage.
    instrumentName: `${e.libelle ?? e.isin} · ${e.isin}`,
    maturity: echeance,
    yieldRate: e.yieldToMaturity,
    // Variation **trimestrielle**, pas hebdomadaire : les bulletins
    // paraissent tous les trois mois. Confondre les deux cadences
    // donnerait des mouvements dix fois trop grands pour ce qu'ils
    // pretendent mesurer.
    changeBps: ancien == null ? null : Math.round((e.yieldToMaturity - ancien) * 100),
    period: periode,
  });
}

if (sansPays.length) {
  console.log(`⚠ ${sansPays.length} obligation(s) sans émetteur reconnu, ignorées :`);
  for (const s of sansPays.slice(0, 5)) console.log(`   ${s}`);
  console.log();
}

const parPays = lignes.reduce((a, l) => ((a[l.countryCode] = (a[l.countryCode] ?? 0) + 1), a), {});
console.log("Par émetteur :", Object.entries(parPays).map(([p, n]) => `${p}=${n}`).join("  "));
const avecVar = lignes.filter((l) => l.changeBps != null).length;
console.log(`Avec une variation trimestrielle : ${avecVar} sur ${lignes.length}`);
console.log();

const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
const sansSecret = (e) => String(e?.message ?? e).replaceAll(databaseUrl, "***");

try {
  const existantes = await prisma.sovereignYield.findMany({
    select: { id: true, countryCode: true, instrumentName: true, yieldRate: true },
  });
  const miennes = existantes.filter((r) => /XS[A-Z0-9]{9}\d/.test(r.instrumentName ?? ""));
  const autres = existantes.filter((r) => !/XS[A-Z0-9]{9}\d/.test(r.instrumentName ?? ""));

  console.log(`Déjà en base : ${existantes.length} lignes — ${miennes.length} des miennes, ${autres.length} autres`);
  for (const r of autres) {
    console.log(`   garde : ${String(r.countryCode).padEnd(4)} ${r.instrumentName} (${r.yieldRate})`);
  }
  console.log();

  if (!ECRIRE) {
    console.log(`Essai à blanc : ${miennes.length} ligne(s) seraient remplacées par ${lignes.length}.`);
    console.log("Relancez avec --ecrire.");
    process.exit(0);
  }

  if (miennes.length) {
    const r = await prisma.sovereignYield.deleteMany({
      where: { id: { in: miennes.map((m) => m.id) } },
    });
    console.log(`${r.count} ancienne(s) ligne(s) retirée(s).`);
  }
  const r = await prisma.sovereignYield.createMany({ data: lignes });
  console.log(`${r.count} ligne(s) insérée(s).`);

  const total = await prisma.sovereignYield.count();
  console.log(`\n${total} lignes dans sovereign_yields.`);
} catch (error) {
  console.error("\nÉCHEC :", sansSecret(error).slice(0, 400));
  process.exitCode = 1;
} finally {
  await prisma.$disconnect().catch(() => {});
}
