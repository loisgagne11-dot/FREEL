/**
 * Les fonctions auxquelles le propriétaire tient, de bout en bout.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI CE CONTRÔLE, QUAND TOUT EST DÉJÀ TESTÉ MORCEAU PAR MORCEAU
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Onze pages ont été redessinées en même temps, chacune par sa branche. Une
 * page peut perdre le bouton qui importait le relevé, et tous les tests rester
 * verts : ceux de la page partie sont partis avec elle, ceux du magasin
 * appellent l'écriture directement. Demande du propriétaire (22/12) : « je
 * tiens à ce que les fonctions les plus importantes n'aient pas été perdues ».
 *
 * Ce script fait donc ce qu'il fait, lui, avec la souris : importer l'export
 * de son compte, répondre aux lignes incertaines, voir le dû baisser d'autant,
 * encaisser une facture, sortir un compte rendu, et tout retrouver sur son
 * téléphone. Puis il relit les mêmes montants sur plusieurs écrans : un nombre
 * qui porte le même nom à deux endroits doit être le même nombre.
 *
 * Un libellé change avec une planche validée : on met alors à jour le libellé
 * ICI, jamais en retirant l'étape. Une étape qui ne trouve plus son geste est
 * une fonction perdue tant qu'on n'a pas montré où elle est passée.
 *
 * Données factices (jeu d'essai, 15 décembre 2026), serveur factice : aucun
 * projet réel n'est touché.
 *
 * Usage : npm run build && node scripts/verifier-fonctions-cles.mjs
 */
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ICI = dirname(fileURLToPath(import.meta.url));
const DIST = join(ICI, '..', 'dist');
const CHROMIUM_FOURNI = '/opt/pw-browsers/chromium';
const PROJET = 'https://essai-fonctions.supabase.co';
const COMPTE = '00000000-0000-0000-0000-000000000001';
const MAINTENANT = '2026-12-15T09:00:00Z';
const JEU = JSON.parse(readFileSync(join(ICI, '../src/test/jeu-d-essai.json'), 'utf8'));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml'
};

/**
 * L'export de la banque : des lignes nouvelles, et une déjà au relevé — un
 * export recouvre toujours le précédent, et la recompter doublerait le solde.
 */
const EXPORT = [
  'Date;Libellé;Montant',
  '26/11/2026;VIR RECU AGENCE DEMO CONSEIL;8640,00',
  '14/12/2026;PRLV URSSAF DEMO;-4597,56',
  '14/12/2026;VIR RECU SOCIETE DEMO DIRECT;2160,00',
  '14/12/2026;VIR VERS COMPTE PERSONNEL DEMO;-1000,00'
].join('\n');

const echecs = [];
const constate = (ok, message, detail = '') => {
  console.log(`  ${ok ? '✅' : '❌'} ${message}${detail ? ` — ${detail}` : ''}`);
  if (!ok) echecs.push(message);
};

function servir(racine) {
  const serveur = createServer(async (rq, rp) => {
    let chemin = decodeURIComponent((rq.url ?? '/').split('?')[0] ?? '/');
    if (chemin.endsWith('/')) chemin += 'index.html';
    const rel = normalize(chemin).replace(/^([/\\])+/, '');
    try {
      const c = await readFile(join(racine, rel));
      rp.writeHead(200, { 'Content-Type': TYPES[extname(rel)] ?? 'application/octet-stream' }).end(c);
    } catch {
      rp.writeHead(404).end();
    }
  });
  return new Promise((r) => serveur.listen(0, '127.0.0.1', () => r({ serveur, port: serveur.address().port })));
}

/**
 * Le compte distant : une ligne, sa version, et la même règle que le vrai —
 * une écriture qui n'annonce pas la version en place n'atteint rien.
 */
const compte = { version: 1, schema: JEU.version, faits: JEU, maj_le: MAINTENANT };

async function appareil(navigateur, largeur) {
  const contexte = await navigateur.newContext({
    viewport: { width: largeur, height: 1000 }, acceptDownloads: true, reducedMotion: 'reduce'
  });
  await contexte.route(`${PROJET}/**`, async (route) => {
    const rq = route.request();
    const url = new URL(rq.url());
    const headers = {
      'content-type': 'application/json', 'access-control-allow-origin': '*',
      'access-control-allow-headers': '*', 'access-control-allow-methods': '*'
    };
    if (rq.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (!url.pathname.endsWith('/freel_faits')) return route.fulfill({ status: 200, headers, body: '[]' });
    if (rq.method() === 'PATCH') {
      if (url.searchParams.get('version') !== `eq.${compte.version}`) {
        return route.fulfill({ status: 200, headers, body: '[]' });
      }
      Object.assign(compte, JSON.parse(rq.postData() ?? '{}'));
    }
    return route.fulfill({ status: 200, headers, body: JSON.stringify([compte]) });
  });
  const page = await contexte.newPage();
  await page.clock.setFixedTime(new Date(MAINTENANT));
  await page.addInitScript(({ faits, projet, utilisateurId }) => {
    // Une fois : un rechargement doit retrouver ce que l'appareil a écrit.
    if (localStorage.getItem('freel.faits.v1') !== null) return;
    localStorage.setItem('freel.faits.v1', JSON.stringify(faits));
    localStorage.setItem('freel.config.supabase.v1', JSON.stringify({ url: projet, cleAnon: 'cle-publique-factice' }));
    localStorage.setItem('freel.session.supabase.v1', JSON.stringify({
      jeton: 'jeton-factice', jetonRafraichissement: 'renouv-factice', expireLe: Date.now() + 86_400_000,
      utilisateurId, email: 'demo@exemple.test'
    }));
    localStorage.setItem('freel.synchro.appareil.v1', JSON.stringify({
      compte: utilisateurId, version: 1, le: '2026-12-15T08:00:00.000Z', empreinte: 'essai', modifieLe: null
    }));
  }, { faits: JEU, projet: PROJET, utilisateurId: COMPTE });
  return page;
}

/** Un écran, attendu jusqu'à ce que plus rien n'y charge. */
async function ouvrir(page, base, adresse) {
  await page.goto('about:blank');
  await page.goto(`${base}#/${adresse}`);
  await page.waitForFunction(
    () => document.querySelector('main') !== null && !document.body.innerText.includes('Chargement…'), null, { timeout: 15_000 }
  );
  // Les cartes arrivent l'une après l'autre : on lit quand le texte ne bouge plus.
  let vu = '';
  for (let i = 0; i < 20; i += 1) {
    await page.waitForTimeout(300);
    const texte = await page.locator('main').innerText();
    if (texte === vu) return;
    vu = texte;
  }
}

const lire = async (page) => (await page.locator('main').innerText()).replace(/[\u202f\u00a0]/g, ' ').replace(/\n+/g, '|');

/**
 * Le premier montant en euros qui suit un de ces noms ; `null` si l'écran ne le
 * dit pas. Le nom est seul sur sa ligne : « Disponible : le solde moins… », dans
 * une explication, aurait donné la trésorerie de sécurité citée plus loin.
 */
function montant(texte, ...noms) {
  for (const nom of noms) {
    const m = new RegExp(`(?:^|\\|)${nom}\\|[^€]*?(-?\\d[\\d ]*(?:,\\d+)?) ?€`, 'i').exec(texte);
    if (m) return Number(m[1].replace(/ /g, '').replace(',', '.'));
  }
  return null;
}

const nombre = (brut) => (brut === undefined ? null : Number(brut.replace(/ /g, '').replace(',', '.')));

/** Le montant écrit juste AVANT ce texte : « 20 945 € provisionnés ». */
const montantAvant = (texte, suite) => nombre(new RegExp(`([\\d ]+) ?€[| ]${suite}`).exec(texte)?.[1]);

/**
 * Le même montant, lu sur chaque écran qui le montre. Un écran qui ne le dit
 * plus est un échec aussi : c'est soit une perte, soit un nom qui a changé d'un
 * seul côté — les deux choses que ce contrôle existe pour voir.
 */
function accord(quoi, lus, ecart = 2) {
  const valeurs = Object.values(lus);
  const ok = valeurs.every((x) => x !== null && Number.isFinite(x)) && Math.max(...valeurs) - Math.min(...valeurs) <= ecart;
  constate(ok, `${quoi}, partout le même`, Object.entries(lus).map(([e, x]) => `${e} ${x ?? 'introuvable'}`).join(' · '));
}

const faitsDe = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('freel.faits.v1') ?? '{}'));

/** Le geste existe et se touche — sinon la fonction est perdue, et on dit laquelle. */
async function toucher(cible, quoi) {
  try {
    await cible.first().click({ timeout: 5000 });
    return true;
  } catch {
    constate(false, quoi, 'le geste est introuvable');
    return false;
  }
}

/** Le solde, la trésorerie nette et chaque provision, lus à la Trésorerie. */
async function compteLu(page, base) {
  await ouvrir(page, base, 'tresorerie');
  const t = await lire(page);
  const parts = {};
  for (const nom of ['Trésorerie nette', 'Impôt', 'URSSAF', 'TVA', 'CFE']) parts[nom] = montant(t, nom) ?? 0;
  const solde = Number(/([\d ]+) €\|(?:le [^|]*, )?relevé du/.exec(t)?.[1].replace(/ /g, '') ?? NaN);
  return { solde, ...parts, du: parts['Impôt'] + parts.URSSAF + parts.TVA + parts.CFE };
}

const proche = (a, b, ecart = 2) => a !== null && b !== null && Math.abs(a - b) <= ecart;

const { serveur, port } = await servir(DIST);
const base = `http://127.0.0.1:${port}/`;
const navigateur = await chromium.launch(existsSync(CHROMIUM_FOURNI) ? { executablePath: CHROMIUM_FOURNI } : {});

try {
  const [bureau, telephone] = await Promise.all([appareil(navigateur, 1440), appareil(navigateur, 390)]);
  await Promise.all([ouvrir(bureau, base, 'tresorerie'), ouvrir(telephone, base, 'tresorerie')]);
  await bureau.waitForTimeout(2500);

  console.log('\n📱 L’import, au téléphone');
  /* Le propriétaire le cherchait sans le trouver, et le toucher n'avait aucun
     effet (23/12) : le formulaire s'ouvrait au-dessus de ce que l'écran montrait.
     Un test sans mise en page ne voit ni l'un ni l'autre. */
  const hauteur = telephone.viewportSize().height;
  const enVue = async (cible) => {
    const b = await cible.boundingBox({ timeout: 5000 }).catch(() => null);
    return b !== null && b.y >= 0 && b.y + b.height <= hauteur;
  };
  const enTete = telephone.getByRole('button', { name: 'Importer un relevé' });
  constate(await enVue(enTete), 'le bouton se voit sans défiler, un relevé déjà importé');
  const champFichier = telephone.locator('[role="dialog"] input[type="file"]');
  if (await toucher(enTete, 'ouvrir l’import')) {
    await champFichier.waitFor({ timeout: 5000 }).catch(() => {});
    constate(await enVue(champFichier), 'il ouvre le choix du fichier');
    /* L'ouvrir a rapproché ce qui était sûr. « Annuler » rend tout : l'ordinateur
       part des mêmes lignes, et le téléphone rouvert ne recommence pas. */
    constate(/rapprochées automatiquement/.test(await telephone.locator('[role="dialog"]').innerText()), 'le relevé dit ce qu’il a rapproché seul');
    await toucher(telephone.locator('[role="dialog"]').getByRole('button', { name: 'Annuler', exact: true }), 'reprendre ce qui s’est rapproché seul');
    await telephone.keyboard.press('Escape');
  }
  if (await toucher(telephone.getByRole('tab', { name: /^C’est rapproché/ }), 'déplier ce qui est rapproché')
    && await toucher(telephone.getByRole('button', { name: /Tout le relevé/ }), 'ouvrir tout le relevé')) {
    const dernier = telephone.locator('[role="dialog"]').getByRole('button', { name: 'Noter un mouvement à la main' });
    await dernier.scrollIntoViewIfNeeded({ timeout: 5000 });
    await toucher(telephone.getByRole('button', { name: 'Importer', exact: true }), 'importer depuis le bas de la liste');
    await telephone.waitForTimeout(300);
    constate(await enVue(champFichier), 'depuis le bas de la liste, le choix du fichier vient à l’écran');
  }

  constate((await faitsDe(telephone)).mouvementsBancaires.every((m, i) => m.rapprocheAvec === JEU.mouvementsBancaires[i].rapprocheAvec), 'le relevé rouvert ne recommence pas ce qu’on a repris');
  // Une demi-heure plus tard : à la seconde de sa dernière lecture, un appareil ne redemande rien au compte.
  await telephone.waitForTimeout(4000);
  await bureau.clock.setFixedTime(new Date('2026-12-15T09:30:00Z'));
  await ouvrir(bureau, base, 'tresorerie');

  console.log('\n🏦 L’export du compte bancaire');
  const avant = await compteLu(bureau, base);
  // Vu AVANT de payer : une alerte qu'on ne saurait plus reconnaître « disparaîtrait » toujours.
  const alerteT3 = /Déclarer l’URSSAF T3/;
  await ouvrir(bureau, base, 'obligations');
  const signaleAvant = alerteT3.test(await lire(bureau));
  await ouvrir(bureau, base, 'pilote');
  constate(signaleAvant && alerteT3.test(await lire(bureau)), 'le T3 en retard est signalé, au Pilote et à Obligations');
  /* Lu AVANT d'ouvrir le relevé : l'ouvrir rapproche déjà les lignes sûres. */
  const avantDOuvrir = await faitsDe(bureau);
  await ouvrir(bureau, base, 'tresorerie/releve');
  const nAvant = (await faitsDe(bureau)).mouvementsBancaires.length;
  const volet = bureau.locator('[role="dialog"]').first();
  await volet.locator('select').first().selectOption({ label: 'Compte pro démo' });
  await volet.locator('input[type="file"]').setInputFiles({ name: 'export.csv', mimeType: 'text/csv', buffer: Buffer.from(EXPORT, 'utf8') });
  await volet.getByText(/opération\(s\) ajoutée/).waitFor({ timeout: 5000 }).catch(() => {});
  const nApres = (await faitsDe(bureau)).mouvementsBancaires.length;
  constate(nApres === nAvant + 3, 'les lignes nouvelles entrent, celle déjà connue ne double pas', `${nApres - nAvant} ajoutée(s) sur 4`);

  console.log('\n🗂️  Les lignes rapprochées seules, et ce qui reste à dire');
  const texteDuVolet = (await volet.innerText()).replace(/\s+/g, ' ');
  constate(/Facture 2026-014 : payée d’après ce relevé/.test(texteDuVolet), 'l’import dit la facture que ce relevé montre payée');
  constate((await faitsDe(bureau)).recettes.find((r) => r.numero === '2026-014')?.encaisseeLe === null, 'mais ne l’encaisse pas : elle entrerait au livre des recettes sans ton clic');
  // Sa remarque du 23/12 : « ya pas de rapprochement automatique ». Le reste s'écrit donc à l'import.
  constate(/rapprochée\(s\) seule\(s\)/.test(texteDuVolet), 'l’import dit combien de lignes se sont rapprochées seules');
  // Le geste demandé le 23/12 : la facture, d'un clic, au Pilote, et elle seule.
  await ouvrir(bureau, base, 'pilote');
  await toucher(bureau.getByRole('button', { name: 'Marquer payée, Facture 2026-014' }), 'marquer la facture payée depuis le Pilote');
  const auPilote = await faitsDe(bureau);
  constate(auPilote.recettes.find((r) => r.numero === '2026-014')?.encaisseeLe === '2026-12-14'
    && auPilote.recettes.filter((r) => r.encaisseeLe !== null).length === avantDOuvrir.recettes.filter((r) => r.encaisseeLe !== null).length + 1,
    'le Pilote n’écrit que cette facture');
  const attend = (m) => m.rapprocheAvec === null && m.sansContrepartie === null && !m.ignoree;
  const encore = new Set(auPilote.mouvementsBancaires.filter(attend).map((m) => m.id));
  const f = auPilote;
  constate(f.periodesDeclarees.some((p) => p.periode === '2026-09') && f.echeances.some((e) => e.nature === 'urssaf' && e.periode === '2026-T3' && e.payeeLe === '2026-12-14'),
    'le T3 est déclaré et payé, à la date du débit');
  constate(f.recettes.find((r) => r.numero === '2026-014')?.encaisseeLe === '2026-12-14', 'la facture est encaissée, à la date du virement');
  constate(f.echeances.some((e) => e.nature === 'cfe' && e.payeeLe === '2026-12-15'), 'la CFE est payée');

  const apres = await compteLu(bureau, base);
  /* Les lignes du jeu qui attendaient se rapprochent à l'ouverture : un achat noté
     sort du solde ; une échéance déjà notée payée en était déjà sortie. */
  const payeesAvant = new Set(avantDOuvrir.echeances.filter((e) => e.payeeLe !== null).map((e) => e.id));
  const autres = avantDOuvrir.mouvementsBancaires.filter(attend).filter((m) => !encore.has(m.id) && !/URSSAF|COMPTE PERSONNEL|CFE/.test(m.libelle)
    && !payeesAvant.has(f.mouvementsBancaires.find((x) => x.id === m.id)?.rapprocheAvec)).reduce((t, m) => t + m.montant, 0);
  const bouge = -4597.56 + 2160 - 1000 - 214 + autres;
  constate(proche(apres.solde, avant.solde + bouge), 'le solde bouge des seules lignes nouvelles', `${avant.solde} → ${apres.solde} €`);
  constate(apres.CFE === 0, 'la CFE payée quitte les provisions', `${avant.CFE} → ${apres.CFE} €`);
  constate(apres.URSSAF < avant.URSSAF - 4000, 'le trimestre payé quitte les provisions', `${avant.URSSAF} → ${apres.URSSAF} €`);
  constate(proche(apres.solde, apres['Trésorerie nette'] + apres.du, 4), 'le solde est la somme de ses parts', `${apres['Trésorerie nette']} + ${apres.du} = ${apres.solde} €`);

  console.log('\n🔔 Les alertes suivent');
  await ouvrir(bureau, base, 'obligations');
  constate(!alerteT3.test(await lire(bureau)), 'le retard URSSAF disparaît d’Obligations une fois payé');
  await ouvrir(bureau, base, 'pilote');
  const pilote = await lire(bureau);
  constate(!alerteT3.test(pilote), 'et du Pilote');
  constate(/sans TVA/.test(pilote), 'ce qui n’est pas réglé reste signalé : les factures sans TVA');

  console.log('\n🟰 Un même montant, d’un écran à l’autre');
  const textes = { pilote };
  for (const adresse of ['activite/analyse', 'activite/analyse/versements', 'factures', 'synthese']) {
    await ouvrir(bureau, base, adresse);
    textes[adresse] = await lire(bureau);
  }
  const { pilote: p, 'activite/analyse': a, 'activite/analyse/versements': v, factures: fa, synthese: s } = textes;
  accord('la trésorerie nette', {
    Trésorerie: apres['Trésorerie nette'],
    Pilote: montant(p, 'Disponible') ?? montantAvant(p, 'de trésorerie nette, sur'),
    Analyse: montant(v, 'Disponible', 'Trésorerie nette'),
    Synthèse: montant(s, 'Disponible', 'Trésorerie nette', 'Trésorerie disponible')
  });
  accord('ce qui est provisionné', {
    Trésorerie: apres.du,
    Pilote: montant(p, 'Dû') ?? montantAvant(p, 'provisionnés'),
    Analyse: nombre(/, reste ([\d ]+) €/.exec(a)?.[1])
  }, 4);
  accord('le bénéfice après impôt', {
    // Sous « Ton année » : en tête de page, le même nom dit la facture reçue.
    Pilote: montant(p.slice(p.indexOf('Ton année')), 'Bénéfice après impôt'),
    Analyse: montant(a, 'Bénéfice après impôt'),
    // Au tableau « année par année », c'est la troisième colonne de l'année en cours, à ce jour.
    Synthèse: montant(s, 'Bénéfice après impôt') ?? nombre(/2026 au 15 décembre(?:\s+[\d ]+ €){2}\s+([\d ]+) €/.exec(s)?.[1])
  });
  accord('le chiffre d’affaires encaissé', {
    Pilote: montant(p, 'Chiffre d’affaires encaissé(?:, HT)?'),
    Analyse: montant(a, 'Chiffre d’affaires encaissé') ?? nombre(/Où vont tes ([\d ]+) €/.exec(a)?.[1]),
    Synthèse: montant(s, 'CA fait à ce jour', 'Chiffre d’affaires encaissé en 2026, hors taxes')
  });
  accord('ce qui reste à encaisser', {
    // Un retard s'ajoute à l'attente : la page le dit alors sous « Payé », « reste X € ».
    Factures: nombre(/%, reste ([\d ]+) €/.exec(fa)?.[1]) ?? montant(fa, 'Tu attends le paiement'),
    Analyse: montant(v, 'À encaisser(?:, HT)?'),
    // Le bouton « Clients » le porte (lot 109) ; « à encaisser » n'est écrit que dans sa liste.
    Synthèse: montant(s, 'Clients')
  });

  console.log('\n🧾 Factures');
  await ouvrir(bureau, base, 'factures');
  // L'état ne montre d'abord que son montant : on l'ouvre, comme la personne le ferait.
  await toucher(bureau.getByRole('tab', { name: /^Tu attends le paiement/ }), 'ouvrir les factures en attente');
  if (await toucher(bureau.getByRole('button', { name: /Noter le paiement/ }), 'enregistrer le règlement d’une facture')) {
    await toucher(bureau.getByRole('button', { name: /Porter au livre des recettes|Confirmer le règlement/ }), 'valider le règlement');
    constate((await faitsDe(bureau)).recettes.find((r) => r.numero === '2026-011')?.encaisseeLe !== null, 'la facture de novembre est encaissée');
  }

  console.log('\n📄 Le compte rendu d’activité');
  await ouvrir(bureau, base, 'activite/compte-rendu');
  const attendu = bureau.waitForEvent('download', { timeout: 10_000 }).catch(() => null);
  if (await toucher(bureau.getByRole('button', { name: /Télécharger le PDF/ }), 'télécharger le compte rendu')) {
    const pdf = await attendu;
    const octets = pdf === null ? null : await readFile(await pdf.path());
    constate(octets?.subarray(0, 5).toString() === '%PDF-', 'le PDF se télécharge', pdf?.suggestedFilename() ?? 'aucun fichier');
  }
  // L'agence demande tous ses clients finaux : un document à son nom, qui les nomme.
  await toucher(bureau.getByRole('button', { name: /^Pour / }), 'choisir à qui va le compte rendu');
  if (await toucher(bureau.getByRole('button', { name: /^Agence Démo Conseil/ }), 'réunir les clients finaux de l’agence')) {
    const papier = await bureau.locator('[data-papier]').textContent();
    constate(/Agence Démo Conseil/.test(papier ?? '') && /Client Final Démo/.test(papier ?? ''), 'le compte rendu réuni nomme l’agence et son client final');
  }

  console.log('\n☁️  La synchronisation');
  for (let i = 0; i < 20 && JSON.stringify(compte.faits.recettes) !== JSON.stringify((await faitsDe(bureau)).recettes); i += 1) await bureau.waitForTimeout(500);
  constate(compte.version > 1, 'l’ordinateur a envoyé ses changements au compte', `version ${compte.version}`);
  // Une heure plus tard : à la seconde de sa dernière lecture, un appareil ne redemande rien au compte.
  await telephone.clock.setFixedTime(new Date('2026-12-15T10:00:00Z'));
  await ouvrir(telephone, base, 'tresorerie');
  for (let i = 0; i < 20 && (await faitsDe(telephone)).mouvementsBancaires.length !== nApres; i += 1) await telephone.waitForTimeout(500);
  const [ici, la] = await Promise.all([faitsDe(bureau), faitsDe(telephone)]);
  // Clés triées : l'appareil qui reçoit relit par le schéma, qui range les champs à sa façon.
  const trie = (x) => (Array.isArray(x) ? x.map(trie) : x !== null && typeof x === 'object'
    ? Object.fromEntries(Object.keys(x).sort().map((c) => [c, trie(x[c])])) : x);
  const differents = Object.keys({ ...ici, ...la }).filter((c) => JSON.stringify(trie(la[c])) !== JSON.stringify(trie(ici[c])));
  constate(differents.length === 0, 'le téléphone retrouve exactement les mêmes faits', differents.join(', '));
} finally {
  await navigateur.close();
  serveur.close();
}

if (echecs.length > 0) {
  console.error(`\n❌ ${echecs.length} constat(s) en échec :\n${echecs.map((e) => `   · ${e}`).join('\n')}`);
  process.exit(1);
}
console.log('\n✅ Les fonctions clés répondent, et les montants s’accordent.');
