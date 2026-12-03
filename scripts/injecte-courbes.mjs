/**
 * Injecte la courbe des taux UMOA-Titres dans `sovereign_yields`.
 *
 *   node scripts/injecte-courbes.mjs <courbes.json> [chemin/backend]
 *   node scripts/injecte-courbes.mjs <courbes.json> [chemin/backend] --ecrire
 *
 * Sans `--ecrire`, rien n'est ecrit. La chaine de connexion est lue dans le
 * `.env` du backend, jamais affichee, masquee dans les erreurs de Prisma.
 *
 * Pourquoi maintenant, et pas avant
 * ---------------------------------
 * La courbe porte **deux** taux par maturite — le zero coupon tel que publie
 * et le taux apres lissage — et le proprietaire du produit a demande de
 * garder les deux : le site d'UMOA-Titres les affiche cote a cote et l'un ne
 * se deduit pas de l'autre. `sovereign_yields` ne pouvait en porter qu'un, et
 * c'est tout ce qui empechait cette courbe d'entrer en base. La colonne
 * `zero_coupon_rate` est arrivee le 2026-12-01 ; la voici remplie.
 *
 * Ce qui est injecte, et pourquoi si peu
 * --------------------------------------
 * Seul le **dernier releve**, soit 122 points sur 8 Etats. Les 402 releves
 * depuis 2018-12-31 font pres de 49 000 points, et `/markets/yields` rend la
 * table sans filtre ni pagination : les verser tous ferait voyager 49 000
 * lignes a chaque ouverture de la page Marches. L'historique reste dans le
 * JSON, et c'est la que le graphique le lira quand une route saura le
 * decouper. Meme raisonnement que pour les eurobonds, dont seul le dernier
 * trimestre est en base.
 *
 * Reconnaitre ses propres lignes sans emporter celles des autres
 * -------------------------------------------------------------
 * La table n'a **ni cle unique ni colonne de source**, donc l'idempotence ne
 * peut venir que d'une suppression prealable — et c'est la que ca devient
 * delicat. Elle contient trois familles :
 *
 *   · 22 eurobonds mesures, reconnaissables a leur ISIN `XS…`
 *   ·  4 taux etrangers fabriques, nommes « Rendement 10Y Allemagne »…
 *   · les 122 points de cette courbe, prefixes « UMOA-Titres »
 *
 * Le prefixe est ce qui rend la suppression sure. Un nettoyage sur
 * « Rendement » — le nom que le lecteur donnait avant — aurait efface les
 * quatre taux etrangers au passage. Le script compte donc les lignes avant
 * et apres, et refuse de continuer si le compte des survivantes ne tombe pas
 * juste.
 */
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

/** Le prefixe qui identifie les lignes de ce script, et elles seules. */
const PREFIXE = "UMOA-Titres ";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");

const args = process.argv.slice(2);
const ecrire = args.includes("--ecrire");
const positionnels = args.filter((a) => !a.startsWith("--"));
const fichier = positionnels[0];
const backend = resolve(positionnels[1] ?? resolve(root, "../../backend_tracker"));

if (!fichier) {
  console.error("Usage : node scripts/injecte-courbes.mjs <courbes.json> [backend] [--ecrire]");
  process.exit(2);
}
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
  console.error("Client Prisma introuvable dans le backend.");
  console.error("Depuis le dossier du backend :  npx prisma generate");
  process.exit(1);
}

/* ------------------------------------------------------------ le fichier */

const charge = JSON.parse(readFileSync(fichier, "utf8"));
const points = charge.courbe ?? [];

if (points.length === 0) {
  console.error("Le fichier ne porte aucun point de courbe.");
  process.exit(1);
}

const mauvais = points.filter((p) => !p.instrumentName?.startsWith(PREFIXE));
if (mauvais.length > 0) {
  console.error(`${mauvais.length} point(s) sans le prefixe « ${PREFIXE} » — le lecteur`);
  console.error("et cet injecteur ne sont plus d'accord sur le nom des lignes.");
  console.error(`Premier : ${mauvais[0].instrumentName}`);
  process.exit(1);
}

// La colonne `zero_coupon_rate` est la raison d'etre de cette injection : un
// point sans elle n'apporterait rien que la fixture ne donne deja.
const sansZc = points.filter((p) => p.zeroCoupon === null || p.zeroCoupon === undefined);

const periode = new Date(`${charge.arrete}T00:00:00Z`);

console.log(`\nsource      : ${charge.source ?? "?"}`);
console.log(`arrete      : ${charge.arrete}  (compare au ${charge.comparaison})`);
console.log(
  `points      : ${points.length} sur ${new Set(points.map((p) => p.countryCode)).size} Etats`
);
console.log(`maturites   : ${new Set(points.map((p) => p.maturity)).size} distinctes`);
console.log(`sans zero coupon : ${sansZc.length}`);
console.log(
  `variation nulle  : ${points.filter((p) => p.changeBps === 0).length} — maturites sans transaction cette semaine`
);

/* ------------------------------------------------------------------ base */

const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
const masque = (e) => String(e?.message ?? e).replaceAll(databaseUrl, "***");

try {
  const avant = await prisma.sovereignYield.findMany({
    select: { id: true, instrumentName: true, countryCode: true },
  });
  const miennes = avant.filter((r) => r.instrumentName.startsWith(PREFIXE));
  const autres = avant.filter((r) => !r.instrumentName.startsWith(PREFIXE));

  console.log(`\n=== etat de sovereign_yields : ${avant.length} ligne(s) ===`);
  console.log(`   ${miennes.length} de cette courbe (prefixe « ${PREFIXE} ») — a remplacer`);
  console.log(`   ${autres.length} d'autres origines — a ne pas toucher :`);
  const familles = new Map();
  for (const r of autres) {
    const f = /XS\d{10}/.test(r.instrumentName)
      ? "eurobonds mesures (ISIN XS)"
      : "taux etrangers fabriques";
    familles.set(f, (familles.get(f) ?? 0) + 1);
  }
  for (const [f, n] of familles) console.log(`      ${String(n).padStart(3)}  ${f}`);

  if (!ecrire) {
    console.log(
      `\nEssai a blanc. ${miennes.length} suppression(s) puis ${points.length} insertion(s).`
    );
    console.log("Ajoutez --ecrire pour appliquer.");
    process.exit(0);
  }

  /* --- suppression de ses propres lignes, et d'elles seules --- */
  if (miennes.length > 0) {
    const supprimees = await prisma.sovereignYield.deleteMany({
      where: { instrumentName: { startsWith: PREFIXE } },
    });
    console.log(`\n${supprimees.count} ancienne(s) ligne(s) de courbe supprimee(s).`);
  }

  const restantes = await prisma.sovereignYield.count();
  if (restantes !== autres.length) {
    console.error(`\nARRET : ${restantes} lignes survivantes au lieu de ${autres.length}.`);
    console.error("La suppression a emporte autre chose que ses propres lignes.");
    process.exit(1);
  }
  console.log(`${restantes} ligne(s) etrangere(s) intactes, comme attendu.`);

  /* --- insertion --- */
  const r = await prisma.sovereignYield.createMany({
    data: points.map((p) => ({
      countryCode: p.countryCode,
      instrumentName: p.instrumentName,
      maturity: p.maturity,
      yieldRate: p.yieldRate,
      zeroCouponRate: p.zeroCoupon,
      changeBps: p.changeBps,
      period: periode,
    })),
  });
  console.log(`${r.count} point(s) de courbe inseres.`);

  /* --- relecture : un compte juste ne prouve pas un contenu juste --- */
  const apres = await prisma.sovereignYield.findMany({
    where: { instrumentName: { startsWith: PREFIXE } },
  });
  const parNom = new Map(apres.map((l) => [l.instrumentName, l]));

  let ecarts = 0;
  const n = (v) => (v === null || v === undefined ? null : Number(v));
  for (const p of points) {
    const l = parNom.get(p.instrumentName);
    if (!l) {
      console.error(`   manquant en base : ${p.instrumentName}`);
      ecarts++;
      continue;
    }
    if (n(l.yieldRate) !== p.yieldRate) {
      console.error(`   ${p.instrumentName} : lisse ${n(l.yieldRate)} au lieu de ${p.yieldRate}`);
      ecarts++;
    }
    if (n(l.zeroCouponRate) !== p.zeroCoupon) {
      console.error(
        `   ${p.instrumentName} : zero coupon ${n(l.zeroCouponRate)} au lieu de ${p.zeroCoupon}`
      );
      ecarts++;
    }
    if (n(l.changeBps) !== p.changeBps) {
      console.error(`   ${p.instrumentName} : bps ${n(l.changeBps)} au lieu de ${p.changeBps}`);
      ecarts++;
    }
  }

  const total = await prisma.sovereignYield.count();
  const avecZc = await prisma.sovereignYield.count({
    where: { zeroCouponRate: { not: null } },
  });

  console.log(`\n=== verification ===`);
  console.log(`   ${apres.length} ligne(s) relues, ${ecarts} ecart(s)`);
  console.log(`   ${total} ligne(s) dans la table, dont ${avecZc} avec un taux zero coupon`);
  if (ecarts > 0) {
    console.error("\nDes valeurs en base ne correspondent pas au fichier.");
    process.exitCode = 1;
  } else {
    console.log("\nToutes les valeurs relues correspondent au fichier.");
    console.log(
      `Defaire :  DELETE FROM sovereign_yields WHERE instrument_name LIKE '${PREFIXE}%'`
    );
  }
} catch (e) {
  console.error("\nEchec :", masque(e));
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
