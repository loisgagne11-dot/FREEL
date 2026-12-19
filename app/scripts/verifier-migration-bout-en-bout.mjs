/**
 * Vérification de bout en bout de la migration.
 *
 * C'est la démonstration attendue du jalon J2 : l'application s'ouvre sur les
 * données réelles de l'utilisateur, reprises de l'ancienne version, sans perte
 * et sans double décompte. Les tests unitaires vérifient la fonction de
 * migration ; ce script vérifie la chaîne complète, dans un vrai navigateur,
 * avec un vrai localStorage.
 *
 * Ce qui est contrôlé :
 *   1. les données de l'ancien format sont reprises et affichées ;
 *   2. l'instantané d'avant-migration est bien écrit ;
 *   3. les clés de l'ancienne application ne sont PAS supprimées ;
 *   4. un rechargement ne duplique rien (idempotence) ;
 *   5. les provisions reflètent le volet 2 — la dette née à l'encaissement.
 *
 * Usage : node scripts/verifier-migration-bout-en-bout.mjs
 */

import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const RACINE = new URL('../dist/', import.meta.url).pathname;
// Le lien stable, pas le dossier versionné : « chromium-1194 » a disparu de
// l'image le 13/11, et ce contrôle tombait avant d'avoir rien vérifié.
const CHROMIUM_FOURNI = '/opt/pw-browsers/chromium';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8'
};

/**
 * Données au format de l'ancienne application. Volontairement synthétiques :
 * aucune donnée personnelle réelle dans le dépôt (invariant n°6).
 *
 * Le solde de 20 000 € et la recette encaissée de 10 000 € sont choisis pour
 * que le volet 2 des provisions soit visible : la période n'étant pas
 * déclarée, la charge doit être provisionnée.
 */
const BUNDLE_LEGACY = {
  c: {
    nom: 'Entreprise de test', siret: '', debut: '2023-01-02',
    typeActivite: 'BNC', acre: false, prelevementLiberatoire: false,
    tvaDepuis: '', tvaIntracom: '', iban: '', bic: '',
    adresse: '', codeApe: '', urssafPeriodicite: 'mensuel', onboardingDone: true
  },
  m: [{
    id: 'MIS1', client: 'ClientTest', description: 'Mission de test', tjm: 400,
    debut: '2026-01-05', fin: null, statut: 'active',
    // ⚠️ Noms de champs RELEVÉS de `index.html`, jamais supposés. Ce jeu
    // employait `montant`, `date`, `datePaiement` et `payee` : des noms
    // plausibles, tous absents du legacy, et identiques à ceux que le code de
    // migration cherchait alors. Le contrôle validait donc sa propre
    // supposition — il passait sur des données que l'application n'aurait
    // jamais rencontrées.
    factures: [
      {
        id: 'F1', numero: '2026-001', ht: 10000, ttc: 10000, jours: 25,
        mois: '2026-06', dateEnvoi: '2026-06-30', status: 'payée',
        datePaiementReel: '2026-07-10', modeReglement: 'virement'
      },
      {
        id: 'F2', numero: '2026-002', ht: 4000, ttc: 4000, jours: 10,
        mois: '2026-07', dateEnvoi: '2026-07-31', status: 'envoyée'
      }
    ]
  }],
  cl: [{
    id: 'CLI1', nom: 'ClientTest', adresse: '', siret: '', contact: '', notes: '',
    email: '', delaiPaiement: 30, jourPaiement: 15
  }],
  t: { soldeInitial: 20000, salaireEstime: 2500, reserveCompte: 1500, mouvements: [], paidCharges: {}, conges: {} },
  ir: {},
  _ts: Date.now()
};

function servir() {
  const serveur = createServer(async (rq, rp) => {
    const chemin = (rq.url ?? '/').split('?')[0];
    const rel = chemin === '/' ? 'index.html' : normalize(chemin).replace(/^([/\\])+/, '');
    try {
      const c = await readFile(join(RACINE, rel));
      rp.writeHead(200, { 'Content-Type': TYPES[extname(rel)] ?? 'application/octet-stream' });
      rp.end(c);
    } catch {
      rp.writeHead(404).end('introuvable');
    }
  });
  return new Promise((r) => serveur.listen(0, '127.0.0.1', () => r({ serveur, port: serveur.address().port })));
}

const echecs = [];
const constate = (ok, message, detail = '') => {
  console.log(`  ${ok ? '✅' : '❌'} ${message}${detail ? ` — ${detail}` : ''}`);
  if (!ok) echecs.push(message);
};

const { serveur, port } = await servir();
const base = `http://127.0.0.1:${port}/`;
const navigateur = await chromium.launch(
  existsSync(CHROMIUM_FOURNI) ? { executablePath: CHROMIUM_FOURNI } : {}
);

const contexte = await navigateur.newContext({ viewport: { width: 1440, height: 900 } });
// Les données de l'ancienne version sont posées AVANT le premier chargement,
// exactement comme elles le seraient chez un utilisateur existant.
await contexte.addInitScript((bundle) => {
  window.localStorage.setItem('freel_v50_bundle', JSON.stringify(bundle));
  window.localStorage.setItem('freel_ts', String(Date.now()));
  window.localStorage.setItem('freel_theme', 'sombre');
}, BUNDLE_LEGACY);

const page = await contexte.newPage();
const erreurs = [];
page.on('pageerror', (e) => erreurs.push(String(e).slice(0, 120)));

console.log('\n📦 Premier chargement, sur données de l\'ancienne version');
await page.goto(base, { waitUntil: 'networkidle' });

constate(erreurs.length === 0, 'aucune erreur de page', erreurs.join(' | '));

const apres = await page.evaluate(() => {
  const faits = JSON.parse(window.localStorage.getItem('freel.faits.v1') ?? 'null');
  return {
    faits,
    instantane: window.localStorage.getItem('freel.instantane.avant-migration.v1') !== null,
    legacyIntact: window.localStorage.getItem('freel_v50_bundle') !== null,
    texte: document.body.innerText
  };
});

constate(apres.faits !== null, 'les faits migrés sont écrits en stockage');
constate(apres.instantane, 'l\'instantané d\'avant-migration est archivé');
// Le legacy doit rester lisible : c'est la condition de sa cohabitation.
constate(apres.legacyIntact, 'les clés de l\'ancienne application ne sont pas supprimées');

if (apres.faits) {
  constate(apres.faits.soldeInitial === 20000, 'le solde initial est repris', `${apres.faits.soldeInitial}`);
  constate(apres.faits.reserve === 1500, 'la réserve est reprise (D4 : source unique)', `${apres.faits.reserve}`);
  constate(apres.faits.besoinMensuel === 2500, 'le besoin mensuel est repris', `${apres.faits.besoinMensuel}`);
  constate(apres.faits.recettes.length === 2, 'les deux factures deviennent des recettes', `${apres.faits.recettes.length}`);
  // Le contrôle qui manquait. Compter les recettes ne dit rien de leur
  // contenu : elles arrivaient à zéro euro et jamais encaissées, et ce script
  // passait quand même parce qu'il n'en vérifiait que le nombre.
  const encaissee = apres.faits.recettes.find((r) => r.numero === '2026-001');
  constate(encaissee?.montant === 10000, 'la recette porte son montant HT', `${encaissee?.montant}`);
  constate(encaissee?.encaisseeLe === '2026-07-10', 'l\'encaissement est reconnu', `${encaissee?.encaisseeLe}`);
  constate(encaissee?.emiseLe === '2026-06-30', 'la date d\'émission est reprise', `${encaissee?.emiseLe}`);
  const impayee = apres.faits.recettes.find((r) => r.numero === '2026-002');
  constate(impayee?.encaisseeLe === null, 'une facture envoyée n\'est pas réputée encaissée');
  constate(apres.faits.clients.length === 1, 'le client est repris');
  constate(apres.faits.missions[0]?.clientId === 'CLI1', 'la mission est rattachée à son client');
}

console.log('\n💰 Affichage : les montants viennent des données, pas de constantes');
const affichage = await page.evaluate(() => {
  // Lot 74 : l'équation du solde est repliée sous « Ce que contient ton solde »,
  // pas retirée. La déplier avant de lire : le contrôle porte sur les montants
  // que l'écran tient, pas sur ce qu'il montre sans un clic.
  document.querySelectorAll('details').forEach((d) => { d.open = true; });
  const texte = document.body.innerText;
  const nombres = [...texte.matchAll(/([\d  \s]+)\s*€/g)]
    .map((m) => Number(m[1].replace(/[  \s]/g, '')))
    .filter((n) => Number.isFinite(n));
  return { texte, nombres };
});

if (process.env.DIAGNOSTIC === '1') {
  console.log('  ↳ nombres affichés :', affichage.nombres.join(', '));
}
// LE SOLDE N'EST PLUS LE SOLDE INITIAL, ET C'EST LA CORRECTION.
//
// Ce contrôle attendait 20 000 € — le solde initial de l'ancienne
// application, affiché tel quel. Un dossier réel a montré ce que cela
// donnait : après reprise, le solde restait au montant de départ et n'en
// bougeait plus, quoi que le dossier contienne. Disponible négatif,
// provisions annoncées à découvert, versable à zéro.
//
// Le solde se DÉRIVE désormais des faits postérieurs à sa date, et la
// migration date ce point de départ de la veille du premier mouvement. Le
// solde affiché vaut donc le solde initial PLUS l'encaissement de juillet.
// On le calcule ici plutôt que de le figer : écrire 30 000 en dur rendrait ce
// contrôle muet le jour où le jeu d'essai change.
const soldeAttendu = 20000 + 10000;
constate(
  affichage.nombres.includes(soldeAttendu),
  'le solde dérivé des faits est affiché',
  `${soldeAttendu} €`
);
constate(affichage.nombres.includes(1500), 'la réserve migrée est affichée', '1 500 €');

// Volet 2 : la recette de 10 000 € encaissée en juillet 2026, période non
// déclarée, doit être provisionnée. Au taux en vigueur depuis janvier 2026
// (25,6 %) plus la CFP (0,2 %), cela fait 2 580 €.
//
// Ce contrôle attendait 2 630 €, au taux de 26,1 % : celui-ci avait été
// programmé pour juillet 2026, puis annulé par le décret n° 2025-943 du
// 8 septembre 2025. Le script figeait donc l'erreur au même titre que les
// tests unitaires.
const provisionAttendue = Math.round(10000 * (0.256 + 0.002));
constate(
  affichage.nombres.includes(provisionAttendue),
  'la charge sur recette encaissée est provisionnée (volet 2 de D3)',
  `${provisionAttendue} €`
);
// Et le versable en découle, sans être écrit en dur : solde dérivé
// − provision − 1 500. Le calculer à partir des deux autres plutôt que de le
// figer évite qu'une correction en laisse un à jour et pas l'autre.
//
// LOT FISCAL (6/12) : ce dossier est au barème, et l'ancienne application ne
// portait pas le foyer fiscal. Le versable comptait alors l'impôt pour zéro
// — 25 920 € affichés. Sur décision du propriétaire, il S'ABSTIENT tant que le
// foyer est incomplet : on constate l'abstention, et que le montant d'avant
// n'est plus présenté comme versable.
const versableSansImpot = soldeAttendu - provisionAttendue - 1500;
constate(
  /À compléter\s*: ton foyer fiscal/u.test(affichage.texte),
  'le versable s’abstient tant que le foyer fiscal manque (barème)',
  '« À compléter : ton foyer fiscal »'
);
constate(
  !affichage.nombres.includes(versableSansImpot),
  'le versable qui compterait l’impôt pour zéro n’est plus affiché',
  `${versableSansImpot} € absent`
);

console.log('\n🔁 Rechargement : rien ne doit être dupliqué');
await page.reload({ waitUntil: 'networkidle' });
const recharge = await page.evaluate(() => {
  const f = JSON.parse(window.localStorage.getItem('freel.faits.v1') ?? 'null');
  return { recettes: f?.recettes?.length ?? -1, clients: f?.clients?.length ?? -1 };
});
constate(recharge.recettes === 2, 'les recettes ne sont pas dupliquées', `${recharge.recettes}`);
constate(recharge.clients === 1, 'les clients ne sont pas dupliqués', `${recharge.clients}`);
constate(erreurs.length === 0, 'toujours aucune erreur de page après rechargement', erreurs.join(' | '));

await navigateur.close();
serveur.close();

console.log(`\n${'═'.repeat(52)}`);
if (echecs.length === 0) {
  console.log('✅ migration de bout en bout : conforme');
} else {
  console.log(`❌ ${echecs.length} échec(s) :`);
  echecs.forEach((e) => console.log(`   · ${e}`));
}
console.log('═'.repeat(52));
process.exit(echecs.length > 0 ? 1 : 0);
