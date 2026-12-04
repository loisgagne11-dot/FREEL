/**
 * Les quatre couleurs de charges se distinguent-elles pour un lecteur daltonien ?
 *
 * LE DÉFAUT QUE CE SCRIPT REND IMPOSSIBLE
 * Les quatre teintes d'origine (impôt, URSSAF, TVA, CFE) se confondaient pour un
 * lecteur daltonien — TVA et impôt surtout —, et `verifier-contraste.mjs` ne le
 * voyait pas : un contraste de 3:1 contre la carte dit qu'une couleur se lit sur
 * son fond, jamais qu'elle se distingue de sa voisine. Les teintes ont été
 * corrigées au lot 51 « au validateur » ; rien ne gardait cette preuve. Un
 * changement de teinte dans tokens.css la défaisait sans bruit.
 *
 * MESURE (même formule que le validateur de la compétence dataviz)
 * Distance euclidienne dans OKLab ×100, après simulation de la protanopie et de
 * la déutéranopie (Machado, Oliveira, Fernandes 2009, sévérité 1,0).
 *  · voisines dans l'ordre d'empilement (impôt, URSSAF, TVA, CFE) : ≥ 8 en
 *    daltonisme ; en deçà, 6 est un plancher qui n'est légal qu'avec un second
 *    codage (le nom à côté de la teinte, toujours présent ici) — il est signalé ;
 *  · les paires NON voisines (impôt/TVA, impôt/CFE…) ne sont qu'avertissées : le
 *    mesurer a montré (4/12) qu'impôt et TVA se confondent en protanopie
 *    (ΔE 1,9 en sombre, 3,8 en calme) — la promesse de DIRECTION-VISUELLE ne
 *    portait que sur l'ordre d'empilement. C'est ce que le script GARDE (dur) ;
 *    ce n'est PAS ce que l'écran montre : une barre empilée dont l'URSSAF est à
 *    zéro pose impôt contre TVA, et la barre du héros du Pilote dessine des
 *    segments violet et bleu que sa légende (« Dû à l'URSSAF et au fisc », un
 *    seul point ambre) ne nomme pas. Écart OUVERT, à trancher avec le
 *    propriétaire (re-nuancer une teinte change un jeton de chaque écran) ;
 *  · voisines : ≥ 15 en vision normale, plancher dur ;
 *  · chaque teinte contre la carte de SON thème : le contraste reste dans
 *    `verifier-contraste.mjs`, qui l'a déjà.
 *
 * Usage : node scripts/verifier-palette.mjs
 */
import { readFile } from 'node:fs/promises';

const FICHIER = new URL('../src/styles/tokens.css', import.meta.url);
const CHARGES = ['--c-impot', '--c-urssaf', '--c-tva', '--c-cfe'];
const THEMES = ['sombre', 'nuit', 'clair', 'calme'];
const CIBLE_DALTONIEN = 8;
const PLANCHER_DALTONIEN = 6;
const PLANCHER_NORMAL = 15;

const MACHADO = {
  protanopie: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopie: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]]
};

export function lireThemes(css) {
  const themes = {};
  for (const [, selecteur, corps] of css.matchAll(/([^{}]+)\{([^{}]*(?:\/\*[\s\S]*?\*\/[^{}]*)*)\}/g)) {
    const nom = /data-theme="(\w+)"/.exec(selecteur)?.[1];
    if (!nom) continue;
    themes[nom] = {};
    for (const [, cle, valeur] of corps.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
      themes[nom][cle] = valeur.trim();
    }
  }
  return themes;
}

const lineaire = (hex) => [0, 2, 4].map((i) => {
  const c = parseInt(hex.slice(1 + i, 3 + i), 16) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const borne = (v) => Math.max(0, Math.min(1, v));
const simule = (hex, M) => {
  const [r, g, b] = lineaire(hex);
  return M.map(([x, y, z]) => borne(x * r + y * g + z * b));
};
function oklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  ];
}
const distance = (a, b, M) => {
  const x = oklab(M ? simule(a, M) : lineaire(a));
  const y = oklab(M ? simule(b, M) : lineaire(b));
  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
};

/** Renvoie { echecs, avertissements } pour les quatre charges d'un thème. */
export function juger(nom, jetons) {
  const echecs = [];
  const avertissements = [];
  const couleurs = CHARGES.map((c) => jetons[c]);
  if (couleurs.some((c) => !/^#[0-9a-f]{6}$/i.test(c ?? ''))) {
    return { echecs: [`${nom} : une couleur de charge n'est pas #rrggbb — le calcul ne peut pas la lire.`], avertissements };
  }
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      const paire = `${CHARGES[i]} / ${CHARGES[j]}`;
      const voisines = j === i + 1;
      const normal = distance(couleurs[i], couleurs[j]);
      if (normal < PLANCHER_NORMAL) {
        (voisines ? echecs : avertissements).push(`${nom} : ${paire} se confondent en vision normale (ΔE ${normal.toFixed(1)} < ${PLANCHER_NORMAL}).`);
      }
      for (const [type, M] of Object.entries(MACHADO)) {
        const d = distance(couleurs[i], couleurs[j], M);
        const cible = voisines ? CIBLE_DALTONIEN : PLANCHER_DALTONIEN;
        if (d < PLANCHER_DALTONIEN && voisines) echecs.push(`${nom} : ${paire} se confondent en ${type} (ΔE ${d.toFixed(1)} < ${PLANCHER_DALTONIEN}).`);
        else if (d < cible || d < PLANCHER_DALTONIEN) avertissements.push(`${nom} : ${paire} en ${type} : ΔE ${d.toFixed(1)} (cible ${cible}) — le nom doit rester écrit à côté de la teinte.`);
      }
    }
  }
  return { echecs, avertissements };
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  const themes = lireThemes(await readFile(FICHIER, 'utf8'));
  const echecs = [];
  for (const nom of THEMES) {
    if (!themes[nom]) { echecs.push(`thème « ${nom} » introuvable dans tokens.css.`); continue; }
    const r = juger(nom, themes[nom]);
    echecs.push(...r.echecs);
    for (const a of r.avertissements) console.warn('  ⚠ ' + a);
  }
  if (echecs.length) {
    console.error('Palette des charges — échec :\n' + echecs.map((e) => '  ✗ ' + e).join('\n'));
    process.exit(1);
  }
  console.log('Palette des charges : voisines distinctes dans les quatre thèmes (les paires non voisines : avertissements ci-dessus).');
}
