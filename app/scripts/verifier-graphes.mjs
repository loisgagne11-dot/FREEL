/**
 * Un graphique se lit à 390 px : aucun texte sous 12 px, hors étiquettes d'axe.
 *
 * LE DÉFAUT QUE CE SCRIPT REND IMPOSSIBLE
 * Chercher `font-size: 11px` dans les feuilles ne voit pas le texte d'un SVG :
 * un `fontSize={11}` posé dans un `viewBox` de 560 de large s'affiche à 7 px
 * quand le graphe se réduit à 390. Seul le rendu le dit — corps calculé fois
 * l'échelle de l'élément (CTM) pour le SVG, corps calculé pour le HTML des
 * graphes (étiquettes de valeur, légendes, repères).
 *
 * L'EXCEPTION EST ÉCRITE, PAS DEVINÉE
 * Les étiquettes d'axe (mois, repères du bas) portent `data-axe` : c'est le seul
 * texte que le lot 54 autorise sous 12 px. Un texte de graphique qui n'est pas
 * un axe et qui passe sous 12 px fait échouer le contrôle, nommé par son écran.
 * Le calendrier du planning, les listes et les chips d'état relèvent du lot 30
 * (contrôle visuel final) : ils ne sont pas des graphiques et ne sont pas lus.
 *
 * Usage : node scripts/verifier-graphes.mjs   (après `npm run build`)
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const RACINE = new URL('../dist/', import.meta.url).pathname;
const PLANCHER = 11.95; // 12 px à l'arrondi d'affichage près
const ECRANS = [
  // Le dernier champ : ce que l'écran doit avoir rendu avant qu'on le mesure (ses cartes
  // arrivent à la demande). Sans l'attendre, l'Analyse se mesurait vide et « passait ».
  ['#/pilote', 'pilote', null], ['#/activite', 'activite', null],
  ['#/activite/analyse', 'analyse', 'h2:has-text("Il te reste")'],
  ['#/activite/analyse/versements', 'analyse-versements', 'h2:has-text("Ce qui entre et ce qui sort")'],
  ['#/activite/analyse/journees', 'analyse-journees', 'h2:has-text("en k€")'],
  ['#/activite/ecarts', 'ecarts', 'h1:has-text("Prévu et payé")'],
  // Le téléphone ouvre sur la liste (lot 110) : le graphe est derrière « Par mois ».
  ['#/activite/missions', 'missions', '[role=img][aria-label^="Carnet de"]', 'Par mois'],
  // Le téléphone n'en montre qu'une vue à la fois (lot 101) : l'anneau, puis les barres.
  ['#/tresorerie', 'tresorerie', 'h2:has-text("Sur ton compte")'],
  ['#/tresorerie', 'tresorerie-par-mois', 'h2:has-text("Mois par mois")', 'Par mois'],
  ['#/factures/clients', 'clients', '[role=img][aria-label^="Encaissé par mois"]'],
  // Achats (lot 136) : au téléphone, le graphe est derrière « Ce qui revient ».
  ['#/achats', 'achats', '[aria-label="Mois par mois"]', 'Ce qui revient'],
  ['#/obligations', 'obligations', null],
  ['#/synthese', 'synthese', 'text=Prochaine déclaration'],
  ['#/synthese/emprunter', 'synthese-emprunter', 'h2:has-text("Synthèse globale")'],
  ['#/synthese/resultats', 'synthese-resultats', 'h2:has-text("Compte de résultat")']
];
/** Les conteneurs de graphe dont le HTML est lu : leurs classes disent ce qu'ils sont. */
const GRAPHE = '[class*=graph],[class*=legende],[class*=frise],[class*=courbe],[class*=Repart],[class*=barre],[class*=charge]';
/** Le calendrier du planning (légende, pinceau) n'est pas un graphique : lot 30. */
const PLANNING = '[class*=legendeEntree],[data-hors-graphe],[class*=rond]';
/** Les écrans dont un graphe en SVG doit être rendu : sinon la mesure est vide. */
const MESURE_ATTENDUE = new Set(['analyse', 'clients', 'missions', 'tresorerie', 'tresorerie-par-mois', 'analyse-versements', 'analyse-journees', 'ecarts']);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };

const serveur = createServer(async (q, r) => {
  const c = (q.url ?? '/').split('?')[0];
  const rel = c === '/' ? 'index.html' : normalize(c).replace(/^([/\\])+/, '');
  try {
    r.writeHead(200, { 'Content-Type': TYPES[extname(rel)] ?? 'application/octet-stream' });
    r.end(await readFile(join(RACINE, rel)));
  } catch { r.writeHead(404).end(); }
});
await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${serveur.address().port}/`;
const JEU = JSON.parse(await readFile(new URL('../public/jeu-de-demonstration.json', import.meta.url), 'utf8'));
const CHROMIUM = '/opt/pw-browsers/chromium';
const navigateur = await chromium.launch(existsSync(CHROMIUM) ? { executablePath: CHROMIUM } : {});
const echecs = [];

for (const theme of ['calme', 'nuit']) {
  const contexte = await navigateur.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  // L'horloge est figée : la démonstration est datée, et un graphe change avec le jour.
  await contexte.addInitScript(({ t, faits }) => {
    localStorage.setItem('freel-v111-theme', t);
    localStorage.setItem('freel.faits.v1', JSON.stringify(faits));
    // 2026 : l'année de la démonstration et des captures. 2025 la rendait en retard d'un an.
    const fixe = new Date('2026-06-10T10:00:00').getTime();
    const Vraie = Date;
    window.Date = class extends Vraie {
      constructor(...a) { if (a.length === 0) super(fixe); else super(...a); }
      static now() { return fixe; }
    };
  }, { t: theme, faits: JEU });
  const page = await contexte.newPage();
  for (const [hash, nom, attendre, bouton] of ECRANS) {
    await page.goto(base + hash, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1:visible', { timeout: 10000 });
    if (bouton) await page.getByRole('button', { name: bouton }).click();
    if (attendre) await page.waitForSelector(attendre, { timeout: 10000 });
    await page.waitForTimeout(800);
    const largeurs = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    // Un écran qui déborde à 390 px sur la démonstration : la responsive du dépôt, à compte
    // vide, ne le voit pas (pastille des seuils en nowrap, 32 px, vu sur une capture).
    if (largeurs[0] > largeurs[1]) echecs.push(`${theme} ${nom} : la page déborde (${largeurs[0]} px pour ${largeurs[1]})`);
    const { trop, mesures } = await page.evaluate(({ plancher, graphe, PLANNING }) => {
      const sortie = [];
      let mesures = 0;
      const visible = (cs) => cs.display !== 'none' && cs.visibility !== 'hidden';
      for (const t of document.querySelectorAll('svg text')) {
        if (t.closest('[data-axe]') || !visible(getComputedStyle(t))) continue;
        // Le dossier imprimé d'« Emprunter » vit caché dans la page : `display: none` posé sur un
        // parent ne se lit pas sur le texte, et ses corps en points de papier passaient pour des pixels.
        if (t.getClientRects().length === 0) continue;
        mesures++;
        const m = t.getScreenCTM();
        const corps = parseFloat(getComputedStyle(t).fontSize) * (m ? Math.hypot(m.a, m.b) : 1);
        if (corps < plancher) sortie.push(`SVG « ${(t.textContent ?? '').trim().slice(0, 24)} » à ${corps.toFixed(1)} px`);
      }
      for (const e of document.querySelectorAll('main *')) {
        if (e.closest('svg') || e.closest('[data-axe]') || !e.closest(graphe) || e.closest(PLANNING)) continue;
        if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
        const cs = getComputedStyle(e);
        // Un graphe sans SVG (les jours de chaque mois, lot 110) se mesure aussi.
        if (visible(cs) && e.closest('[role=img]')) mesures++;
        if (!visible(cs) || parseFloat(cs.fontSize) >= plancher) continue;
        sortie.push(`HTML « ${(e.textContent ?? '').trim().slice(0, 24)} » à ${cs.fontSize} (${String(e.className).split(' ')[0]})`);
      }
      return { trop: [...new Set(sortie)], mesures };
    }, { plancher: PLANCHER, graphe: GRAPHE, PLANNING });
    // Un écran où rien n'a été mesuré n'a rien prouvé : il échoue, il ne passe pas.
    if (MESURE_ATTENDUE.has(nom) && mesures === 0) echecs.push(`${theme} ${nom} : aucun texte de graphique mesuré (écran non rendu ?)`);
    for (const t of trop) echecs.push(`${theme} ${nom} : ${t}`);
    console.log(`  ${trop.length ? '❌' : '✅'} ${theme} ${nom}`);
  }
  await contexte.close();
}
await navigateur.close();
serveur.close();
if (echecs.length) {
  console.error('\nTexte de graphique sous 12 px à 390 px (hors `data-axe`) :\n' + echecs.map((e) => '  ✗ ' + e).join('\n'));
  process.exit(1);
}
console.log('Graphiques : aucun texte sous 12 px à 390 px, hors étiquettes d’axe.');
