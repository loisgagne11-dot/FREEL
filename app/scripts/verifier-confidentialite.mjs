/**
 * Vérification du mode confidentialité.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN FLOU PARTIEL EST PIRE QU'AUCUN FLOU
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le mode confidentialité floute les montants pour qu'on puisse partager son
 * écran. Si un seul montant y échappait, l'utilisateur se croirait couvert
 * sans l'être — et c'est la promesse elle-même qui deviendrait le danger.
 *
 * La complétude ne peut donc pas être AFFIRMÉE : elle se constate. Ce script
 * charge les sept écrans dans un navigateur réel, avec des données, cherche
 * tout texte qui ressemble à un montant, et vérifie que chacun est
 * effectivement flouté — en lisant le style CALCULÉ, pas le balisage.
 *
 * C'est le seul contrôle du projet dont l'échec révèle une fuite de données
 * plutôt qu'un défaut d'affichage.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE LEXIQUE DE L'ARGENT, AU PASSAGE (lot 51)
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Il parcourt déjà chaque écran du rail et chacun de ses onglets, cartes
 * dépliées puis repliées : il lit aussi le texte rendu, et refuse les mots que
 * la règle des cinq mots a retirés (`AUDIT-PRODUIT-ET-INTERFACE.md`, E3 et
 * §8.7) — solde, dû, disponible, réserve, à te verser, et rien d'autre. Deux
 * grandeurs portaient six noms ; un ancien libellé qui revient, et l'écran
 * recommence à dire la même chose de deux façons.
 *
 * Usage : node scripts/verifier-confidentialite.mjs
 */

import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { ouvrirFinDAnnee } from './ouvrir-fin-d-annee.mjs';

const RACINE = new URL('../dist/', import.meta.url).pathname;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json'
};

// Les adresses du lot 51 : une ancienne n'est plus qu'une redirection, et
// mesurer à travers elle ne prouverait rien de plus sur l'écran d'arrivée.
// L'Analyse d'Activité porte le chiffre d'affaires venu d'Argent : un onglet
// que l'écran n'ouvre pas d'emblée, donc une adresse à part.
const ECRANS = [
  'pilote', 'activite', 'activite/analyse', 'activite/analyse/versements', 'activite/analyse/journees',
  'factures', 'tresorerie', 'obligations', 'achats',
  'simulateurs', 'simulateurs/liberatoire', 'simulateurs/frais-reels', 'simulateurs/cfe', 'reglages', 'synthese', 'synthese/banque'
];

/**
 * Des faits qui produisent des montants sur TOUS les écrans.
 *
 * Un écran vide n'affiche aucun montant, et passerait donc le contrôle sans
 * rien prouver. Les valeurs sont synthétiques — aucune donnée réelle n'entre
 * dans le dépôt.
 */
const FAITS = {
  version: 1,
  entreprise: {
    nom: 'Entreprise de démonstration', siret: '', debutActivite: '2024-01-01',
    typeActivite: 'BNC', acre: false, versementLiberatoire: false,
    tvaDepuis: null, tvaIntracom: '', iban: '', bic: '',
    adresse: '1 rue Exemple', codePostal: '75001', ville: 'Paris', codeApe: '',
    email: '', telephone: '', urssafPeriodicite: 'trimestriel', onboardingFait: true
  },
  clients: [{
    id: 'c1', nom: 'Client de démonstration', adresse: '2 rue Exemple', siret: '',
    email: '', delaiPaiementJours: 30, pays: 'FR', tvaIntracom: ''
  }],
  missions: [{
    id: 'm1', clientId: 'c1', clientNom: 'Client de démonstration',
    description: 'Mission de démonstration', tjm: 500,
    debut: '2026-01-01', fin: '2026-12-31', statut: 'active',
    /*
     * UN PLANNING, SANS QUOI LA CARTE DU CA CIBLE S'ABSTIENT (lot 79).
     *
     * Sa jauge écrivait encore « ton résultat net par mois » au lot 77 : le
     * contrôle ne l'a pas vu, faute de planning elle ne se rendait pas. Le
     * témoin plus bas exige qu'elle se rende.
     */
    entites: [{
      id: 'e1', nom: 'Client de démonstration', couleur: '#22c55e', adresse: '', contact: '',
      email: '', telephone: '',
      rythmes: [{
        du: '2026-01-01', au: '2027-12-31', parJour: { lun: 1, mar: 1, mer: 1, jeu: 1 },
        tjm: null, facturerA: null
      }],
      ajustements: {}
    }]
  }],
  recettes: [
    {
      id: 'r1', clientNom: 'Client de démonstration', libelle: 'Prestation',
      montant: 8400, emiseLe: '2026-08-01', encaisseeLe: '2026-08-05',
      modeReglement: 'virement', numero: '2026-001'
    },
    {
      id: 'r2', clientNom: 'Client de démonstration', libelle: 'Prestation',
      montant: 5250, emiseLe: '2026-06-01', encaisseeLe: null,
      modeReglement: null, numero: '2026-002'
    }
  ],
  depenses: [{
    id: 'd1', libelle: 'Abonnement logiciel', fournisseur: 'Fournisseur',
    montantTtc: 1200, tauxTva: 0.2, payeeLe: '2026-08-03',
    justificatifId: null, rapprochement: 'a_rapprocher', categorie: 'logiciel',
    provenance: 'france'
  }],
  /*
   * ÉCHÉANCES ET MOUVEMENTS : SANS EUX, DEUX CARTES NE MONTRENT RIEN.
   *
   * Le contrôle replie les cartes pour inspecter leur synthèse. Encore faut-il
   * que cette synthèse porte des montants. Sans échéance, l'échéancier retombe
   * sur « aucune échéance en attente » ; sans mouvement, la carte de
   * rapprochement n'est pas rendue du tout.
   *
   * Le contrôle passait donc au vert sur ces deux cartes sans les avoir
   * regardées — le même défaut, d'un cran plus loin, que celui qu'il venait de
   * réparer. Un jeu de faits trop pauvre est une façon silencieuse de ne rien
   * vérifier.
   */
  echeances: [{
    id: 'e1', nature: 'urssaf', montant: 2480, echeanceLe: '2026-10-31',
    payeeLe: null, montantPaye: null
  }],
  mouvementsBancaires: [
    {
      id: 'm1', date: '2026-08-04', libelle: 'Virement client', montant: 4300,
      compte: 'pro', rapprocheAvec: null, sansContrepartie: null
    },
    {
      id: 'm2', date: '2026-08-06', libelle: 'Achat fourniture', montant: -260,
      compte: 'pro', rapprocheAvec: null, sansContrepartie: null
    }
  ],
  conges: [], periodesUrssafAjoutees: [],
  soldeInitial: 24500, reserve: 3000, besoinMensuel: 2200,
  periodesDeclarees: [], configImpotBrute: {}
};

/**
 * Ce qui ressemble à un montant.
 *
 * Volontairement large : le symbole « € », ou un nombre à séparateur de
 * milliers. Un motif trop étroit laisserait passer précisément ce qu'on
 * cherche à trouver.
 *
 * Le `(?!\d)` final n'est pas un assouplissement mais une correction : un
 * groupe de milliers fait EXACTEMENT trois chiffres. Sans cette borne, « T3
 * 2026 » se lisait comme « 3 202 » suivi d'un 6 égaré, et le vérificateur
 * réclamait le floutage d'un libellé de trimestre. Un contrôle qui signale ce
 * qui n'est pas une fuite finit par être contourné plutôt que corrigé.
 */
const MOTIF_MONTANT = /(\d[\d  \s]*[,.]?\d*\s*€)|(\d{1,3}(?:[  \s]\d{3})+(?!\d))/u;

function servir() {
  const serveur = createServer(async (requete, reponse) => {
    const chemin = (requete.url ?? '/').split('?')[0];
    const relatif = chemin === '/' ? 'index.html' : normalize(chemin).replace(/^([/\\])+/, '');
    try {
      const contenu = await readFile(join(RACINE, relatif));
      reponse.writeHead(200, { 'Content-Type': TYPES[extname(relatif)] ?? 'application/octet-stream' });
      reponse.end(contenu);
    } catch {
      reponse.writeHead(404).end('introuvable');
    }
  });
  return new Promise((ok) => {
    serveur.listen(0, '127.0.0.1', () => ok({ serveur, port: serveur.address().port }));
  });
}

const echecs = [];
const constate = (ok, message) => {
  console.log(`  ${ok ? '✅' : '❌'} ${message}`);
  if (!ok) echecs.push(message);
};

const { serveur, port } = await servir();
const base = `http://127.0.0.1:${port}/`;
// Le lien stable, pas le dossier versionné : « chromium-1194 » a disparu de
// l'image le 13/11, et ce contrôle tombait avant d'avoir rien vérifié.
const BIN = '/opt/pw-browsers/chromium';
const navigateur = await chromium.launch(existsSync(BIN) ? { executablePath: BIN } : {});

const contexte = await navigateur.newContext({ viewport: { width: 1440, height: 900 } });
await contexte.addInitScript(([faits, cle]) => {
  window.localStorage.setItem('freel.faits.v1', JSON.stringify(faits));
  window.localStorage.setItem(cle, 'oui');
}, [FAITS, 'freel.confidentialite.v1']);

/**
 * Replie toutes les cartes pliables de l'écran courant.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI C'EST INDISPENSABLE, ET POURQUOI ON CLIQUE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Une carte repliée affiche sa SYNTHÈSE — « n achats · X € TTC · TVA
 * déductible Y € ». Des montants, donc, qui doivent être masqués comme les
 * autres. Mais les cartes s'ouvrent DÉPLIÉES : la synthèse n'est pas dans le
 * DOM, et le contrôle passait au vert sans jamais l'avoir regardée. C'est
 * arrivé — la première version de `CartePliable` rendait ses montants en clair.
 *
 * On CLIQUE plutôt que de poser des clés de stockage. Une liste d'identifiants
 * de cartes écrite ici vieillirait en silence : chaque carte pliable ajoutée
 * échapperait au contrôle sans que rien ne le signale, ce qui est exactement le
 * défaut qu'on répare. Cliquer sur ce qui est déplié n'a rien à savoir des
 * identifiants.
 */
async function replierLesCartes(page) {
  let replies = 0;
  const echecs = [];
  const boutons = page.locator('button[aria-expanded="true"][aria-controls]');
  for (let i = await boutons.count(); i > 0; i--) {
    // Toujours le premier : replier réordonne le DOM, et un index figé
    // désignerait un bouton déjà traité.
    const bouton = page.locator('button[aria-expanded="true"][aria-controls]').first();
    if (await bouton.count() === 0) break;
    const nom = (await bouton.textContent().catch(() => '')) ?? '';
    try {
      await bouton.click({ timeout: 2000 });
      replies++;
    } catch (e) {
      // Un échec de repli était avalé en silence : une carte impossible à
      // replier n'était jamais inspectée, et rien ne le disait.
      echecs.push(`${nom.trim().slice(0, 40)} — ${String(e).slice(0, 60)}`);
    }
  }
  return { replies, echecs };
}

/**
 * Parcourt les onglets de l'écran, replie les cartes de chacun, ET MESURE À
 * CHAQUE ÉTAPE.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * MESURER À LA FIN NE MESURE QUE LE DERNIER ONGLET
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `PanneauOnglet` rend `null` quand son onglet est inactif : les cartes d'un
 * onglet qu'on a quitté ne sont plus dans le DOM. Une première version
 * parcourait bien les onglets, puis mesurait une seule fois — c'est-à-dire sur
 * le dernier onglet visité, les précédents ayant été démontés en chemin.
 *
 * Vérifié par mutation : l'échéancier d'Argent, démarqué exprès, ne produisait
 * aucune fuite. Parcourir sans mesurer à chaque pas donne l'illusion d'une
 * couverture qu'on n'a pas.
 */
async function parcourirEtMesurer(page, mesurer) {
  const echecs = [];
  const exposes = [];
  const mots = new Set();
  let replies = 0;

  /* Le lexique se lit AVANT le repli — le corps des cartes n'existe que
     déplié — et après, quand seuls les résumés restent. */
  async function passe() {
    for (const m of await motsRetires(page)) mots.add(m);
    const r = await replierLesCartes(page);
    replies += r.replies;
    echecs.push(...r.echecs);
    await page.waitForTimeout(60);
    exposes.push(...await mesurer());
    for (const m of await motsRetires(page)) mots.add(m);
  }

  await passe();

  const onglets = page.locator('[role="tab"]');
  for (let i = 0; i < await onglets.count(); i++) {
    const onglet = page.locator('[role="tab"]').nth(i);
    await onglet.click({ timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(120);
    await passe();
  }
  return { replies, echecs, exposes, mots: [...mots] };
}

/**
 * Les mots que la règle des cinq mots a retirés du texte visible.
 *
 * Chacun avec ce qu'il remplaçait : « provisions » et « reste à sortir »
 * disaient le DÛ, « versable » ce qui est À TE VERSER, « matelas » la
 * RÉSERVE. « Versable » est revenu le 22/12, au seul onglet « Ce que tu te
 * verses » : le propriétaire y a choisi « moyenne versable par mois », ce qu'un
 * mois laisse une fois tout payé. Ailleurs, il se confondrait avec « tu peux te
 * verser », qui lit le compte et la trésorerie de sécurité. Les motifs sont des mots entiers : « provisionné » dans un nom de
 * classe ne compte pas, et le texte lu est celui du document — infobulles
 * repliées comprises —, plus les noms accessibles et les titres.
 *
 * Décision 38 (21/12, les termes comptables) : la réserve devient la
 * TRÉSORERIE DE SÉCURITÉ, le carnet signé le CARNET DE COMMANDES, la TVA à
 * reverser la TVA DUE, et le « résultat net » — qui désignait tantôt
 * l'avant-impôt, tantôt l'après — le BÉNÉFICE AVANT IMPÔT, l'après-impôt
 * dessous. « réserve » seul est un mot entier : « réservé », « réserver »,
 * « préserve » ne comptent pas ; « sous réserve » non plus.
 */
const MOTS_RETIRES = [
  ['versable', /\bversables?\b/iu],
  ['provision(s)', /\bprovisions?\b/iu],
  ['matelas', /\bmatelas\b/iu],
  ['reste à sortir', /reste à sortir/iu],
  ['hors provisions', /hors provisions/iu],
  ['réserve', /(?<!sous )\bréserves?\b/iu],
  ['carnet signé', /carnet signé/iu],
  ['TVA à reverser', /TVA à reverser/iu],
  ['résultat net', /résultat net/iu]
];

async function motsRetires(page) {
  return page.evaluate((motifs) => {
    const morceaux = [];
    const parcours = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = parcours.nextNode(); n !== null; n = parcours.nextNode()) {
      const parent = n.parentElement;
      if (parent === null || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(parent.tagName)) continue;
      morceaux.push(n.textContent ?? '');
    }
    for (const e of document.body.querySelectorAll('[aria-label], [title], [placeholder]')) {
      for (const a of ['aria-label', 'title', 'placeholder']) {
        const v = e.getAttribute(a);
        if (v) morceaux.push(v);
      }
    }
    const texte = morceaux.join(' ').replace(/\s+/gu, ' ');
    const trouves = [];
    for (const [nom, source] of motifs) {
      // L'exception du 22/12, et elle seule : la moyenne versable, à l'Analyse.
      if (nom === 'versable' && window.location.hash.startsWith('#/activite/analyse/versements')) continue;
      // Et « provisions », à la Trésorerie : « cest pas "à provisionner" c'est
      // "provisionné" » (propriétaire, 22/12), un mot qu'il lit part par part.
      if (nom === 'provision(s)' && window.location.hash.startsWith('#/tresorerie')) continue;
      // Et au Pilote, la seule locution « encore versable », sur la facture
      // reçue (planche validée le 22/12) : « versable » nu y reste refusé.
      const lu = nom === 'versable' && window.location.hash.startsWith('#/pilote')
        ? texte.replace(/encore versables?/giu, '') : texte;
      const m = new RegExp(source, 'iu').exec(lu);
      if (m) trouves.push(`${nom} : « …${lu.slice(Math.max(0, m.index - 40), m.index + m[0].length + 30).trim()}… »`);
    }
    return trouves;
  }, MOTS_RETIRES.map(([nom, motif]) => [nom, motif.source]));
}

/** Le texte qu'un écran doit montrer pour que le contrôle prouve quelque chose. */
const TEMOINS = {
  'activite/analyse': 'Cotisations et CFP', 'activite/analyse/versements': 'Versable par mois', 'activite/analyse/journees': 'par mois suffi'
};

const page = await contexte.newPage();

/**
 * Les exceptions non rattrapées de l'application.
 *
 * Sans ce relevé, un écran qui tombe se manifeste par une attente de titre qui
 * expire — un message qui décrit le symptôme et jamais la cause. Le coût a été
 * payé une fois : l'écran Activité tombait sur des missions au schéma 1, et le
 * script ne disait rien de plus que « timeout ».
 */
const plantages = [];
page.on('pageerror', (erreur) => { plantages.push(erreur.message); });

/**
 * Cherche les montants LISIBLES.
 *
 * On descend jusqu'aux éléments qui portent eux-mêmes le texte, puis on
 * remonte leurs ancêtres à la recherche d'un filtre de flou. Se contenter de
 * vérifier la présence de `data-montant` ne prouverait rien : l'attribut peut
 * être là sans que la règle CSS s'applique.
 */
async function montantsLisibles() {
  return page.evaluate((source) => {
    const motif = new RegExp(source, 'u');
    const exposes = [];

    for (const el of document.querySelectorAll('#contenu-principal *')) {
      // Seulement les éléments qui portent le texte, pas leurs conteneurs :
      // sinon chaque section remonterait le texte de tous ses enfants.
      const propre = [...el.childNodes]
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent ?? '')
        .join('');
      if (!motif.test(propre)) continue;
      if (el.closest('[aria-hidden="true"]') !== null) continue;

      let flou = false;
      for (let a = el; a !== null; a = a.parentElement) {
        const f = getComputedStyle(a).filter;
        if (f && f !== 'none' && f.includes('blur')) { flou = true; break; }
      }
      if (!flou) {
        exposes.push({
          texte: propre.trim().slice(0, 60),
          balise: el.tagName.toLowerCase(),
          marque: el.closest('[data-montant]') !== null
        });
      }
    }
    return exposes;
  }, MOTIF_MONTANT.source);
}

console.log('\n🔒 mode confidentialité actif — aucun montant ne doit rester lisible');
for (const ecran of ECRANS) {
  plantages.length = 0;
  await page.goto(`${base}#/${ecran}`, { waitUntil: 'networkidle' });
  // `h1:visible` : un changement de hash ne recharge pas le document, et
  // pendant la suspension du chunk suivant React garde l'écran précédent monté
  // en `display: none`. Attendre un `h1` quelconque, c'est attendre ce titre-là.
  let monte = true;
  try {
    await page.waitForSelector('h1:visible', { timeout: 10000 });
  } catch {
    monte = false;
  }
  await page.waitForTimeout(150);

  // Un écran qui ne se monte pas n'affiche aucun montant : il passerait le
  // contrôle en ne prouvant rien. On le compte donc comme un échec, en citant
  // l'exception plutôt que l'attente qui a expiré.
  if (!monte) {
    constate(false, `#/${ecran} — l’écran ne s’est pas monté`
      + (plantages.length > 0 ? ` : ${plantages[0]}` : ''));
    continue;
  }

  // Un témoin par carte qui s'abstient sans données : absente, son texte
  // échappait au lexique sans que rien ne le dise (lot 77, la jauge du CA cible).
  const temoin = TEMOINS[ecran];
  if (temoin !== undefined) {
    const texte = await page.locator('#contenu-principal').innerText();
    constate(texte.includes(temoin), `#/${ecran} — la carte témoin est rendue (« ${temoin} »)`);
  }

  const passe = await parcourirEtMesurer(page, montantsLisibles);
  if (passe.echecs.length > 0) {
    constate(false, `#/${ecran} — carte impossible à replier : ${passe.echecs[0]}`);
  }
  constate(
    passe.mots.length === 0,
    `#/${ecran} — lexique de l’argent : aucun mot retiré`
      + (passe.mots.length > 0 ? ` (${passe.mots.join(' ; ')})` : '')
  );
  const exposes = passe.exposes;
  constate(
    exposes.length === 0,
    `#/${ecran} — aucun montant lisible`
      + (exposes.length > 0
        ? ` (${exposes.length} exposé(s) : ${exposes.slice(0, 4).map((e) => `« ${e.texte} »`).join(', ')})`
        : '')
  );
}

/* ── Les sections des Réglages : le lexique seul ─────────────────────── */

/* Elles ne sont pas des onglets — une liste de boutons qui change l'adresse —,
   et la boucle ci-dessus n'ouvre que la première. Le lexique y passe aussi ; la
   confidentialité, non : les plafonds et seuils du barème sont des montants
   publics, pas des données du dossier. */
console.log('\n📖 lexique de l’argent — les sections des Réglages');
for (const section of [
  'identite', 'regime/periodes', 'tva', 'factures/mentions', 'foyer', 'objectifs/besoin', 'tresorerie/securite',
  'compte', 'donnees', 'affichage'
]) {
  await page.goto(`${base}#/reglages/${section}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('h1:visible', { timeout: 10000 }).catch(() => {});
  // D'une section à l'autre, React garde l'ancienne dans le document le temps de
  // charger la suivante : à 250 ms, le contrôle relisait la section d'avant.
  await page.waitForTimeout(900);
  const mots = await motsRetires(page);
  constate(
    mots.length === 0,
    `#/reglages/${section} — lexique de l’argent : aucun mot retiré`
      + (mots.length > 0 ? ` (${mots.join(' ; ')})` : '')
  );
}

/* ── Ce qui ne paraît qu'en décembre ─────────────────────────────────── */

/* « Avant le 31 décembre » (lot 80) : lancé en mars, ce contrôle passerait au
   vert sans l'avoir vue, montants compris. L'horloge est donc figée, et la
   carte exigée — comme les témoins plus haut. */
console.log('\n🗓 le Pilote au 15 décembre — la liste de fin d’année');
{
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00'));
  await page.goto(`${base}#/pilote`, { waitUntil: 'networkidle' });
  await page.reload({ waitUntil: 'networkidle' });
  const rendue = await ouvrirFinDAnnee(page);
  constate(rendue, '#/pilote en décembre — la liste de fin d’année est rendue');
  const passe = await parcourirEtMesurer(page, montantsLisibles);
  constate(passe.mots.length === 0, '#/pilote en décembre — lexique de l’argent : aucun mot retiré'
    + (passe.mots.length > 0 ? ` (${passe.mots.join(' ; ')})` : ''));
  constate(passe.exposes.length === 0, '#/pilote en décembre — aucun montant lisible'
    + (passe.exposes.length > 0 ? ` (${passe.exposes.slice(0, 4).map((e) => `« ${e.texte} »`).join(', ')})` : ''));
}

/* ── Le mode inactif ne doit rien flouter ──────────────────────────────── */

console.log('\n👁 mode inactif — les montants doivent redevenir lisibles');
{
  const propre = await navigateur.newContext({ viewport: { width: 1440, height: 900 } });
  await propre.addInitScript((faits) => {
    window.localStorage.setItem('freel.faits.v1', JSON.stringify(faits));
  }, FAITS);
  const p2 = await propre.newPage();
  await p2.goto(`${base}#/pilote`, { waitUntil: 'networkidle' });
  await p2.waitForSelector('h1', { timeout: 10000 });

  const flous = await p2.evaluate(() =>
    [...document.querySelectorAll('[data-montant]')]
      .filter((el) => getComputedStyle(el).filter.includes('blur')).length
  );
  const marques = await p2.evaluate(() => document.querySelectorAll('[data-montant]').length);

  constate(flous === 0, `aucun flou quand le mode est inactif (${flous})`);
  // Sans montant marqué, le contrôle précédent passerait pour de mauvaises
  // raisons : il n'aurait simplement rien à vérifier.
  constate(marques > 0, `des montants sont bien marqués sur le Pilote (${marques})`);

  await propre.close();
}

await navigateur.close();
serveur.close();

console.log(`\n${'═'.repeat(52)}`);
if (echecs.length === 0) {
  console.log('✅ confidentialité : aucun montant ne fuit, aucun mot retiré ne reparaît');
} else {
  console.log(`❌ ${echecs.length} échec(s) — fuite ou mot retiré :`);
  echecs.forEach((e) => console.log(`   · ${e}`));
}
console.log('═'.repeat(52));
process.exit(echecs.length > 0 ? 1 : 0);
