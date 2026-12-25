/**
 * Clavier et arbre d'accessibilité, mesurés (lot 30, ligne 7).
 *
 * Le contrôle visuel regarde des images : il ne voit ni un bouton-icône sans
 * nom (« bouton » est tout ce qu'un lecteur d'écran en dirait), ni un graphe
 * que rien ne décrit, ni un focus que le clavier fait disparaître. Ces trois
 * défauts ne se trouvent qu'en les cherchant dans le document, écran par
 * écran, sur l'application construite et la démonstration chargée — un écran
 * vide n'a ni graphe ni ligne de tableau, et passe tout.
 *
 * Ce qu'il constate, à 1 440 et à 390 px :
 *  1. chaque contrôle (bouton, lien, champ, liste) a un nom accessible ;
 *  2. chaque graphe SVG est soit décrit (`role="img"` + nom), soit masqué
 *     (`aria-hidden`) parce que son contenu est dit à côté ;
 *  3. un seul `main`, un seul `h1`, une navigation nommée ; aucun texte
 *     sous 10 px (la plus petite taille des maquettes) ;
 *  4. au Tab : chaque arrêt est visible, porte un indicateur de focus (contour
 *     ou ombre), et le parcours avance — aucun piège.
 *
 * Ce qu'il NE constate pas : la voix réelle de NVDA ou de VoiceOver, ni
 * l'ordre de lecture ressenti. Le nom calculé ici suit l'ordre de la
 * spécification (aria-labelledby, aria-label, contenu, étiquette, title) sans
 * la reproduire entière : un nom vide ici est vide partout, l'inverse n'est
 * pas garanti.
 *
 * Usage : npm run build && node scripts/verifier-accessibilite.mjs
 */
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ouvrirFinDAnnee } from './ouvrir-fin-d-annee.mjs';

const ICI = dirname(fileURLToPath(import.meta.url));
const DIST = join(ICI, '..', 'dist');
const JEU = JSON.parse(readFileSync(join(ICI, '../public/jeu-de-demonstration.json'), 'utf8'));
const CHROMIUM_FOURNI = '/opt/pw-browsers/chromium';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json'
};

const ECRANS = [
  '#/pilote', '#/activite', '#/activite/analyse', '#/activite/analyse/versements',
  '#/activite/analyse/journees', '#/activite/ecarts', '#/factures', '#/factures/clients',
  '#/facture/nouvelle', '#/tresorerie', '#/obligations', '#/achats', '#/simulateurs', '#/simulateurs/liberatoire', '#/simulateurs/frais-reels', '#/simulateurs/cfe',
  '#/reglages', '#/reglages/regime/periodes', '#/reglages/factures/plateforme', '#/reglages/foyer', '#/reglages/donnees', '#/synthese',
  '#/synthese/emprunter', '#/synthese/resultats', '#/synthese/projet', '#/synthese/situation'
];
/* « Avant le 31 décembre » (lot 80) ne paraît qu'en décembre, et l'horloge de
   ce contrôle est figée en juin : sans ce passage, la carte et ses replis au
   téléphone n'auraient jamais été parcourus au clavier. En dernier : il change
   l'horloge. */
const EN_DECEMBRE = '#/pilote en décembre';
const LARGEURS = [1440, 390];
/* Au-delà, le parcours a fait le tour d'un écran chargé ; un écran qui en
   demande davantage se lit déjà mal au clavier. */
const ARRETS_MAX = 250;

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

/** Exécuté dans la page : les constats statiques d'un écran. */
function constatsStatiques() {
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  const decrire = (el) => {
    const id = el.id ? `#${el.id}` : '';
    const cls = typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/)[0]}` : '';
    return `${el.tagName.toLowerCase()}${id}${cls}`;
  };
  const nom = (el) => {
    const parIds = el.getAttribute('aria-labelledby');
    if (parIds) {
      const t = parIds.split(/\s+/).map((i) => document.getElementById(i)?.textContent ?? '').join(' ').trim();
      if (t) return t;
    }
    const aria = el.getAttribute('aria-label')?.trim();
    if (aria) return aria;
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)) {
      if (el.type === 'hidden') return 'caché';
      if (['submit', 'button', 'reset'].includes(el.type) && el.value) return el.value;
      const etiquettes = el.labels ? [...el.labels].map((l) => l.textContent.trim()).join(' ').trim() : '';
      if (etiquettes) return etiquettes;
    } else {
      /* Le contenu compte, y compris le nom d'une image ou d'un SVG décrits. */
      let t = el.textContent.trim();
      if (!t) t = [...el.querySelectorAll('img[alt], [aria-label]')].map((x) => x.getAttribute('alt') || x.getAttribute('aria-label')).join(' ').trim();
      if (t) return t;
    }
    return el.getAttribute('title')?.trim() || el.getAttribute('placeholder')?.trim() || '';
  };

  const sansNom = [];
  for (const el of document.querySelectorAll('button, a[href], input, select, textarea, [role="button"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"]')) {
    if (!visible(el) || el.closest('[aria-hidden="true"]')) continue;
    if (!nom(el)) sansNom.push(decrire(el));
  }

  const graphesMuets = [];
  for (const svg of document.querySelectorAll('svg')) {
    const r = svg.getBoundingClientRect();
    /* Une icône (moins de 40 px) vit dans un contrôle qui porte le nom. */
    if (r.width < 40 || r.height < 40 || !visible(svg)) continue;
    if (svg.closest('[aria-hidden="true"]')) continue;
    const decrit = ['img', 'figure', 'group', 'list'].includes(svg.getAttribute('role') ?? '')
      && (svg.getAttribute('aria-label') || svg.getAttribute('aria-labelledby') || svg.querySelector(':scope > title'));
    const dansFigure = svg.closest('figure, [role="img"][aria-label], [role="figure"]');
    if (!decrit && !dansFigure) graphesMuets.push(`${decrire(svg)} ${Math.round(r.width)}×${Math.round(r.height)}`);
  }

  const mains = document.querySelectorAll('main, [role="main"]').length;
  /* L'aperçu d'une facture est le document lui-même (`[data-papier]`) : son
     « Facture » en h1 est celui du fichier téléchargé, tiré de ce même DOM,
     où il est le seul titre. Il vit dans un `article` nommé ; on ne le
     compte pas comme second titre de l'écran. */
  const h1 = [...document.querySelectorAll('h1')].filter((h) => visible(h) && !h.closest('[data-papier]')).length;
  const navs = [...document.querySelectorAll('nav, [role="navigation"]')].filter(visible);
  const navsSansNom = navs.filter((n) => !n.getAttribute('aria-label') && !n.getAttribute('aria-labelledby')).length;
  /* Plancher de 10 px, la plus petite taille des maquettes : le lot 30 a
     trouvé au planning des textes à 8 et 9 px, illisibles au téléphone.
     Le texte des SVG a son propre contrôle (`verifier:graphes`), à l'échelle
     du dessin ; l'aperçu d'un document suit la feuille imprimée. */
  const minuscules = [];
  const marche = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = marche.nextNode(); n; n = marche.nextNode()) {
    const el = n.parentElement;
    if (!el || !n.textContent.trim() || el.closest('svg, [data-papier], [aria-hidden="true"]') || !visible(el)) continue;
    const taille = parseFloat(getComputedStyle(el).fontSize);
    if (taille < 10) minuscules.push(`${decrire(el)} ${taille}px « ${n.textContent.trim().slice(0, 20)} »`);
  }
  return { sansNom, graphesMuets, mains, h1, navs: navs.length, navsSansNom, minuscules };
}

/** Exécuté dans la page après chaque Tab : où est le focus, et se voit-il. */
function arretCourant() {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  const r = el.getBoundingClientRect();
  const s = getComputedStyle(el);
  const contour = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0;
  const ombre = s.boxShadow !== 'none';
  const id = el.id ? `#${el.id}` : '';
  const cls = typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/)[0]}` : '';
  const texte = (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30);
  /* Un champ inclus dans un libellé stylé montre son focus sur le parent
     (`:focus-within`) : on accepte le parent immédiat. */
  const parent = el.parentElement ? getComputedStyle(el.parentElement) : null;
  const parentMarque = parent ? (parent.outlineStyle !== 'none' && parseFloat(parent.outlineWidth) > 0) || parent.boxShadow !== 'none' : false;
  return {
    cle: `${el.tagName.toLowerCase()}${id}${cls}|${texte}|${Math.round(r.x)},${Math.round(r.y + window.scrollY)}`,
    visible: r.width > 0 && r.height > 0 && s.visibility !== 'hidden',
    segmente: el.tagName === 'INPUT' && ['date', 'time', 'datetime-local', 'month', 'week'].includes(el.type),
    marque: contour || ombre || parentMarque
  };
}

const echecs = [];
const constate = (ok, message, detail = '') => {
  if (!ok) {
    console.log(`  ❌ ${message}${detail ? ` — ${detail}` : ''}`);
    echecs.push(message);
  }
};

const { serveur, port } = await servir(DIST);
const base = `http://127.0.0.1:${port}/`;
const navigateur = await chromium.launch(existsSync(CHROMIUM_FOURNI) ? { executablePath: CHROMIUM_FOURNI } : {});

try {
  for (const largeur of LARGEURS) {
    const contexte = await navigateur.newContext({
      viewport: { width: largeur, height: largeur < 761 ? 844 : 900 }, locale: 'fr-FR', timezoneId: 'Europe/Paris'
    });
    await contexte.addInitScript(({ faits }) => {
      window.localStorage.setItem('freel-v111-theme', 'calme');
      window.localStorage.setItem('freel.faits.v1', JSON.stringify(faits));
      /* L'horloge de la démonstration, comme les captures : les mêmes lignes
         et les mêmes graphes que ceux que le contrôle visuel a regardés. */
      const fixe = new Date(window.sessionStorage.getItem('horloge') ?? '2026-06-10T09:00:00Z').getTime();
      const Vraie = Date;
      // eslint-disable-next-line no-global-assign
      window.Date = class extends Vraie {
        constructor(...a) { if (a.length === 0) super(fixe); else super(...a); }
        static now() { return fixe; }
      };
    }, { faits: JEU });
    const page = await contexte.newPage();

    for (const ecran of [...ECRANS, EN_DECEMBRE]) {
      const ou = `${ecran} à ${largeur}`;
      await page.goto(`${base}${ecran.split(' ')[0]}`, { waitUntil: 'networkidle' });
      if (ecran === EN_DECEMBRE) {
        await page.evaluate(() => window.sessionStorage.setItem('horloge', '2026-12-15T09:00:00Z'));
        await page.reload({ waitUntil: 'networkidle' });
        constate(await ouvrirFinDAnnee(page),
          `${ou} : la liste de fin d’année est rendue`, 'absente');
      }
      await page.waitForSelector('main h1', { timeout: 5000 }).catch(() => {});
      const s = await page.evaluate(constatsStatiques);
      console.log(`\n♿ ${ou}`);
      constate(s.sansNom.length === 0, `${ou} : contrôle sans nom accessible`, [...new Set(s.sansNom)].slice(0, 6).join(', '));
      constate(s.graphesMuets.length === 0, `${ou} : graphe que rien ne décrit`, s.graphesMuets.slice(0, 4).join(', '));
      constate(s.minuscules.length === 0, `${ou} : texte sous 10 px`, [...new Set(s.minuscules)].slice(0, 4).join(', '));
      constate(s.mains === 1, `${ou} : un seul main`, `${s.mains}`);
      constate(s.h1 === 1, `${ou} : un seul h1 visible`, `${s.h1}`);
      constate(s.navs >= 1 && s.navsSansNom === 0, `${ou} : navigation présente et nommée`, `${s.navs} nav, ${s.navsSansNom} sans nom`);

      /* Le parcours au Tab part du haut de la page, focus remis à zéro. */
      await page.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo(0, 0); });
      const vus = new Set();
      const invisibles = [];
      const sansMarque = [];
      let repetes = 0;
      let serie = 0;
      let precedent = null;
      let arrets = 0;
      for (; arrets < ARRETS_MAX; arrets++) {
        await page.keyboard.press('Tab');
        const a = await page.evaluate(arretCourant);
        if (a === null) break; // revenu au document : le tour est fait
        /* Un champ de date natif prend un arrêt par segment (jour, mois,
           année, puis le bouton du calendrier) sans que le focus quitte
           l'élément : constaté sur les champs « du » et « date » d'Activité
           et de la facture. Ailleurs, un arrêt rendu deux fois de suite veut
           dire que Tab ne fait plus rien : c'est un piège. */
        serie = a.cle === precedent ? serie + 1 : 1;
        if (serie > (a.segmente ? 5 : 1)) repetes++;
        if (a.cle === precedent) continue;
        precedent = a.cle;
        if (vus.has(a.cle)) break; // le tour est bouclé
        vus.add(a.cle);
        if (!a.visible) invisibles.push(a.cle.split('|').slice(0, 2).join(' '));
        else if (!a.marque) sansMarque.push(a.cle.split('|').slice(0, 2).join(' '));
      }
      /* Un écran ouvre parfois une fenêtre modale (atelier, aide) : le focus
         y tourne, c'est voulu. Un piège, c'est le même arrêt rendu deux fois
         de suite — Tab ne fait plus rien. */
      constate(repetes === 0, `${ou} : Tab reste sur place (piège)`, `${repetes} arrêt(s) de trop`);
      constate(arrets < ARRETS_MAX, `${ou} : parcours sans fin`, `${arrets} arrêts`);
      constate(invisibles.length === 0, `${ou} : focus sur un élément invisible`, invisibles.slice(0, 4).join(', '));
      constate(sansMarque.length === 0, `${ou} : focus sans indicateur visible`, [...new Set(sansMarque)].slice(0, 6).join(', '));
      console.log(`  ${arrets} arrêt(s) au clavier`);
    }
    await contexte.close();
  }
} finally {
  await navigateur.close();
  serveur.close();
}

console.log('');
if (echecs.length > 0) {
  console.log(`❌ accessibilité : ${echecs.length} constat(s) en échec`);
  process.exit(1);
}
console.log('✅ accessibilité : contrôles nommés, graphes décrits, repères uniques, focus visible et sans piège');
