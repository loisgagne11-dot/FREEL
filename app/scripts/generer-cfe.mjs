/**
 * Fabrique `public/cfe/<préfixe de code postal>.json` : le taux de CFE et la
 * base minimum votée de chaque commune, tels que l'administration les publie.
 *
 * Pourquoi des fichiers servis avec l'application, et pas un appel à
 * data.economie.gouv.fr : la règle « rien d'externe à l'exécution » — et
 * l'adresse du siège n'a pas à partir chez un tiers. Un fichier par préfixe,
 * pour n'en charger qu'un (une dizaine de Ko) et ne rien dire de plus précis
 * que le département à l'hébergeur.
 *
 * Trois sources, Licence Ouverte 2.0, à retélécharger chaque année en juillet :
 *   taux.csv       data.economie.gouv.fr « Fiscalité locale des professionnels »,
 *                  exercice 2025 (le dernier publié au 22/12/2026) ;
 *   communes.csv   « Délibérations de fiscalité directe locale des communes 2026 (hors taux) » ;
 *   groupements.csv  la même, des groupements à fiscalité propre ;
 *   geo.json       geo.api.gouv.fr/communes?fields=nom,code,codesPostaux.
 *
 * QUI FIXE LA BASE (BOI-IF-CFE-20-20-40-10, § 300-320) : l'intercommunalité à
 * fiscalité professionnelle unique, sinon la commune. Dans la métropole du
 * Grand Paris, c'est l'établissement territorial, que ces fichiers ne relient
 * pas à ses communes : la base y reste absente, sauf à Paris, qui vote la
 * sienne. Une base absente se dit à l'écran ; elle ne se devine pas.
 *
 * Usage : node scripts/generer-cfe.mjs <dossier des quatre fichiers>
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dossier = process.argv[2];
if (dossier === undefined) {
  console.error('Usage : node scripts/generer-cfe.mjs <dossier des fichiers téléchargés>');
  process.exit(1);
}
const SORTIE = join(dirname(fileURLToPath(import.meta.url)), '../public/cfe');
const GRAND_PARIS = '200054781';
const PARIS = '75056';

/** Un CSV à points-virgules, guillemets doublés compris. */
function lireCsv(nom) {
  const texte = readFileSync(join(dossier, nom), 'utf8').replace(/^\uFEFF/u, '');
  const lignes = texte.split(/\r?\n/u).filter((l) => l !== '').map((l) =>
    [...l.matchAll(/(?:^|;)(?:"((?:[^"]|"")*)"|([^;]*))/gu)].map((m) => (m[1]?.replaceAll('""', '"') ?? m[2] ?? '')));
  const entete = lignes.shift();
  return lignes.map((l) => Object.fromEntries(entete.map((c, i) => [c, l[i] ?? ''])));
}

/** Les six montants votés, de « jusqu'à 10 000 € » à « plus de 500 000 € » ; 0 = pas publié. */
const bases = (r) => (r === undefined ? null
  : [1, 2, 3, 4, 5, 6].map((n) => Math.round(Number(r[`BAZMINCFE${n}MT`] || 0))));
const vide = (b) => b === null || b.every((x) => x === 0);

const taux = lireCsv('taux.csv');
const communes = new Map(lireCsv('communes.csv').map((r) => [r.DEPCOM.padStart(5, '0'), r]));
const groupements = new Map();
// Un groupement à cheval sur deux départements a deux lignes, dont une vide.
for (const r of lireCsv('groupements.csv')) {
  if (!groupements.has(r.SIREPCI) || !vide(bases(r))) groupements.set(r.SIREPCI, r);
}
const geo = new Map(JSON.parse(readFileSync(join(dossier, 'geo.json'), 'utf8')).map((c) => [c.code, c]));

const fichiers = new Map();
let sansNom = 0;
let avecBase = 0;
for (const t of taux) {
  const g = geo.get(t.insee_com);
  if (g === undefined || g.codesPostaux.length === 0) { sansNom += 1; continue; }
  const unique = t.optepci === 'FPU' && !(t.sirepci === GRAND_PARIS && t.insee_com === PARIS);
  const votees = bases(unique ? groupements.get(t.sirepci) : communes.get(t.insee_com));
  if (!vide(votees)) avecBase += 1;
  const parPrefixe = Map.groupBy(g.codesPostaux, (cp) => (cp.startsWith('97') ? cp.slice(0, 3) : cp.slice(0, 2)));
  for (const [prefixe, codes] of parPrefixe) {
    const f = fichiers.get(prefixe) ?? { grilles: [], communes: [] };
    fichiers.set(prefixe, f);
    let rang = -1;
    if (!vide(votees)) {
      const cle = votees.join();
      rang = f.grilles.findIndex((b) => b.join() === cle);
      if (rang < 0) rang = f.grilles.push(votees) - 1;
    }
    f.communes.push([g.nom, codes.join(' '), Number(t.taux_global_cfe_hz), rang]);
  }
}

rmSync(SORTIE, { recursive: true, force: true });
mkdirSync(SORTIE, { recursive: true });
for (const [prefixe, f] of fichiers) {
  f.communes.sort((a, b) => a[0].localeCompare(b[0], 'fr'));
  writeFileSync(join(SORTIE, `${prefixe}.json`), JSON.stringify({ taux: 2025, bases: 2026, ...f }));
}
console.log(`${taux.length - sansNom} communes, dont ${avecBase} avec une base votée ; ${sansNom} sans nom ; ${fichiers.size} fichiers.`);
