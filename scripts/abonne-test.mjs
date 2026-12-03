/**
 * Pose, retire ou affiche un abonnement — pour tester le niveau D.
 *
 *   node scripts/abonne-test.mjs                          liste les comptes
 *   node scripts/abonne-test.mjs <email> --ecrire         abonne PREMIUM 1 an
 *   node scripts/abonne-test.mjs <email> --retire --ecrire annule ses abonnements
 *
 * Pourquoi ce script existe
 * -------------------------
 * `subscriptions.controller.ts` n'expose que deux lectures, `GET me` et
 * `GET me/history`. Il n'y a **aucune route de creation**, donc aucun moyen
 * de rendre un compte payant par l'API. Un abonnement ne peut venir
 * aujourd'hui que de la base, et c'est ce que fait ce script.
 *
 * Ce n'est pas un contournement, c'est le constat a remonter au backend : il
 * manque une route d'administration, sinon personne ne pourra jamais vendre
 * un abonnement autrement qu'avec un acces direct a la base de production.
 *
 * Sans `--ecrire`, rien n'est ecrit. La chaine de connexion est lue dans le
 * `.env` du backend, jamais affichee, et masquee dans les erreurs de Prisma.
 */
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const backend = resolve(root, "../../backend_tracker");

const args = process.argv.slice(2);
const ecrire = args.includes("--ecrire");
const retire = args.includes("--retire");
const email = args.find((a) => !a.startsWith("--")) ?? null;

/* ------------------------------------------------- acces a la base */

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

const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
const masque = (e) => String(e?.message ?? e).replaceAll(databaseUrl, "***");

/* ------------------------------------------------------------ travail */

const jour = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "—");

try {
  if (!prisma.subscription) {
    console.error("Le client Prisma ne connait pas le modele Subscription.");
    console.error("Depuis le dossier du backend :  npx prisma generate");
    process.exit(1);
  }

  // --- affichage : toujours, avant toute ecriture ---
  const comptes = await prisma.user.findMany({
    select: { id: true, email: true, role: true, isActive: true },
    orderBy: { createdAt: "asc" },
  });
  const abos = await prisma.subscription.findMany({
    orderBy: { createdAt: "desc" },
  });

  console.log(`\n=== ${comptes.length} compte(s), ${abos.length} abonnement(s) ===`);
  for (const c of comptes) {
    const miens = abos.filter((a) => a.userId === c.id);
    const actif = miens.find(
      (a) =>
        a.status === "ACTIVE" &&
        a.plan !== "FREE" &&
        (!a.startDate || a.startDate <= new Date()) &&
        (!a.endDate || a.endDate >= new Date())
    );
    const niveau = actif
      ? `PRO (${actif.plan}, jusqu'au ${jour(actif.endDate)})`
      : c.role === "ADMIN" || c.role === "ANALYSTE"
        ? `pro par son role ${c.role}`
        : "gratuit";
    console.log(`   ${c.email.padEnd(34)} ${c.role.padEnd(9)} ${niveau}`);
    for (const a of miens) {
      console.log(
        `      · ${a.plan.padEnd(10)} ${a.status.padEnd(9)} ${jour(a.startDate)} -> ${jour(a.endDate)}`
      );
    }
  }

  if (!email) {
    console.log("\nPour abonner un compte :");
    console.log("   node scripts/abonne-test.mjs <email> --ecrire");
    process.exit(0);
  }

  const cible = comptes.find((c) => c.email.toLowerCase() === email.toLowerCase());
  if (!cible) {
    console.error(`\nAucun compte avec l'adresse « ${email} ».`);
    console.error("Creez-le d'abord par l'inscription publique, puis relancez.");
    process.exit(1);
  }

  /* --- retrait --- */
  if (retire) {
    const vises = abos.filter((a) => a.userId === cible.id && a.status === "ACTIVE");
    console.log(`\n=== retrait pour ${cible.email} ===`);
    if (vises.length === 0) {
      console.log("   aucun abonnement ACTIVE a retirer");
      process.exit(0);
    }
    for (const a of vises) {
      console.log(`   ${a.plan} ${jour(a.startDate)} -> ${jour(a.endDate)}  =>  CANCELED`);
    }
    if (!ecrire) {
      console.log("\nEssai a blanc. Ajoutez --ecrire pour appliquer.");
      process.exit(0);
    }
    const r = await prisma.subscription.updateMany({
      where: { userId: cible.id, status: "ACTIVE" },
      data: { status: "CANCELED" },
    });
    console.log(`\n${r.count} abonnement(s) annule(s).`);
    process.exit(0);
  }

  /* --- pose --- */
  const debut = new Date();
  const fin = new Date(debut);
  fin.setFullYear(fin.getFullYear() + 1);

  const dejaActif = abos.find(
    (a) => a.userId === cible.id && a.status === "ACTIVE" && a.plan !== "FREE"
  );
  console.log(`\n=== abonnement pour ${cible.email} ===`);
  if (dejaActif) {
    console.log(`   deja PRO (${dejaActif.plan} jusqu'au ${jour(dejaActif.endDate)}) — rien a faire`);
    process.exit(0);
  }
  console.log(`   PREMIUM  ACTIVE  ${jour(debut)} -> ${jour(fin)}`);

  if (!ecrire) {
    console.log("\nEssai a blanc. Ajoutez --ecrire pour appliquer.");
    console.log("Pour defaire ensuite :  node scripts/abonne-test.mjs " + cible.email + " --retire --ecrire");
    process.exit(0);
  }

  const cree = await prisma.subscription.create({
    data: {
      userId: cible.id,
      plan: "PREMIUM",
      status: "ACTIVE",
      startDate: debut,
      endDate: fin,
    },
  });
  console.log(`\nAbonnement cree : ${cree.id}`);
  console.log(`Pour defaire :  node scripts/abonne-test.mjs ${cible.email} --retire --ecrire`);
} catch (e) {
  console.error("\nEchec :", masque(e));
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
