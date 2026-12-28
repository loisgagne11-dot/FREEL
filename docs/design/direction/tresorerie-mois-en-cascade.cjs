/* Dessin (pas de code applicatif) : le volet du mois, sur la vraie page Trésorerie du 28/12, avant le lot 138.
   node planche.cjs <dossier de sortie> — demande `vite preview --port 4599` et /tmp/faits.json (jeu d'essai au 30/11). */
const { chromium } = require('playwright'); const fs = require('fs');
const OUT = process.argv[2]; const FAITS = fs.readFileSync('/tmp/faits.json', 'utf8');
const MOIS = {
  '2026-11': { titre: 'Novembre', avant: 'octobre', prec: '2026-10', balance: 3601, note: 'aujourd’hui, réel',
    compte: [['Rentrées', 6840, 'in'], ['Versé sur ton compte perso', -2400], ['Impôts et cotisations', -750], ['À vérifier au relevé', -89, 'q']],
    provisions: [-2791, '3 541 € de côté, 750 € payés'], net: [810, '14 262 € en tout'] },
  '2026-07': { titre: 'Juillet', avant: 'juin', prec: '2026-06', balance: -1341, note: 'fin de mois, réel',
    compte: [['Rentrées', 8640, 'in'], ['Impôts et cotisations', -6021], ['Versé sur ton compte perso', -3000], ['Dépenses', -960]],
    provisions: [1970, '4 051 € de côté, 6 021 € payés'], net: [629, '11 798 € en tout'] },
  '2026-12': { titre: 'Décembre', avant: 'novembre', prec: '2026-11', balance: -18, note: 'prévu au 31', prevu: true,
    compte: [['Rentrées', 8640, 'in'], ['Impôts et cotisations', -4812, 'retard'], ['Versé sur ton compte perso', -3600], ['Dépenses', -246]],
    provisions: [494, '4 317 € de côté, 4 812 € à payer'], net: [476, '14 738 € en tout'] }
};
const CSS = `
.r-titre{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin:14px 0 2px;font-size:14px;font-weight:650;color:var(--text)}
.r-titre small{font-size:12.5px;font-weight:400;color:var(--muted)}
.r-l{display:grid;grid-template-columns:minmax(0,190px) minmax(60px,1fr) auto 12px;align-items:center;gap:10px;width:100%;min-height:var(--rh,36px);padding:0;border:0;background:none;font:inherit;font-size:14px;color:var(--text);text-align:left}
.r-l .n small{display:block;font-size:12.5px;color:var(--red);line-height:1.3}
.r-l .m{font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;text-align:right;min-width:72px}
.r-l svg.c{width:12px;fill:none;stroke:var(--muted);stroke-width:1.6;stroke-linecap:round}
.r-b{position:relative;height:16px}.r-b i{position:absolute;top:0;bottom:0;border-radius:4px;min-width:2px}
.r-b u{position:absolute;top:-11px;bottom:-11px;width:1px;background:var(--line-2)}
.r-in{background:var(--green)}.r-out{background:var(--muted-2);opacity:.55}.r-pin{background:var(--r-prov)}.r-bal{background:var(--text)}.r-q{background:var(--amber)}
.r-hach .r-in{background:repeating-linear-gradient(135deg,var(--green) 0 2px,transparent 2px 5px);border:1.4px solid var(--green)}
.r-hach .r-out{background:repeating-linear-gradient(135deg,var(--muted-2) 0 2px,transparent 2px 5px);border:1.4px solid var(--muted-2);opacity:.8}
.r-hach .r-pin{background:repeating-linear-gradient(135deg,var(--r-prov) 0 2px,transparent 2px 5px);border:1.4px solid var(--r-prov)}
.r-fin{border-top:1px solid var(--line);font-weight:650}.r-fin .m{font-size:16px;font-weight:700}
.r-plus{color:var(--green)}
.r-det{margin:0 0 6px;padding:0;list-style:none}.r-det li{display:flex;gap:10px;align-items:baseline;padding:6px 22px 6px 0;font-size:13.5px;color:var(--muted)}.r-det li span:nth-child(2){flex:1;color:var(--text)}.r-det time{font-family:var(--mono);font-size:12px}
.r-l .n small.g{color:var(--muted)}.r-fin{margin-top:2px}.r-l.r-fin{width:100%}.r-fin .n{font-weight:650}
.r-net .n,.r-net .m{color:var(--green)}.r-net .n small{font-weight:400}.r-net .m{font-size:19px}.r-net{min-height:52px!important}
.r-vers{background:var(--r-prov)}.r-nete{background:var(--green)}
.r-hach .r-vers{background:repeating-linear-gradient(135deg,var(--r-prov) 0 2px,transparent 2px 5px);border:1.4px solid var(--r-prov)}
.r-hach .r-nete{background:repeating-linear-gradient(135deg,var(--green) 0 2px,transparent 2px 5px);border:1.4px solid var(--green)}
.r-det i{flex:0 0 10px;height:10px;border-radius:3px;align-self:center}.r-det b{font-weight:600;color:var(--text);font-variant-numeric:tabular-nums}
.r-prov{display:flex;flex-wrap:wrap;gap:4px 18px;margin-top:12px;padding-top:12px;border-top:1px solid var(--line);font-size:13.5px;color:var(--muted)}
.r-prov span{display:flex;align-items:center;gap:7px;white-space:nowrap}.r-prov i{width:10px;height:10px;border-radius:3px}.r-prov b{color:var(--text);font-weight:650;font-variant-numeric:tabular-nums}
.r-prov .tt{flex:1 0 100%;justify-content:space-between;color:var(--text);font-weight:650;font-size:14px}
[class*="_graphe_"] text.r-seg{font-weight:700;stroke:none;font-size:12px}
.r-tel .r-l{--rh:44px;grid-template-columns:minmax(0,132px) minmax(50px,1fr) auto 12px;gap:8px;line-height:1.25}.r-tel .r-l .m{min-width:66px}
.r-tel-p .r-prov{display:grid;grid-template-columns:1fr 1fr;gap:6px 22px}.r-tel-p .r-prov .tt{grid-column:1/-1}.r-tel-p .r-prov b{margin-left:auto}.r-tel{margin-top:10px;padding-top:14px;border-top:1px solid var(--line)}
`;
function dessiner({ d, tel, ouverte, parts, avant, mois }) {
  const eur = (n, s) => (n < 0 ? '−' : s && n > 0 ? '+' : '') + Math.abs(n).toLocaleString('fr-FR').replace(/\u202f/g, ' ') + ' €';
  const chev = (o) => `<svg class="c" viewBox="0 0 12 8" aria-hidden="true"><path d="${o ? 'M1 6.5l5-5 5 5' : 'M1 1.5l5 5 5-5'}"/></svg>`;
  const de = (m) => (/^[aeiouyàâéèêëîïôùûü]/i.test(m) ? 'd’' : 'de ') + m.toLowerCase();
  // Une seule cascade : ce qui bouge sur le compte, sa balance, la part des provisions, et ce qui reste.
  let x = 0; const pas = d.compte.map(([n, v, k]) => { const a = x; x += v; return { n, v, k, a, b: x }; });
  const bouts = [0, ...pas.map((p) => p.b), d.balance, d.net[0]]; const min = Math.min(...bouts), w = Math.max(...bouts) - min;
  const seg = (a, b, c) => `<span class="r-b"><u style="left:${-min / w * 100}%"></u><i class="${c}" style="left:${(Math.min(a, b) - min) / w * 100}%;width:${Math.abs(b - a) / w * 100}%"></i></span>`;
  const rang = (cle, n, note, s, m, plus, cls = '') => `<button class="r-l ${cls}"><span class="n">${n}${note}</span>${s}<span class="m ${plus ? 'r-plus' : ''}">${m}</span>${chev(ouverte === cle)}</button>`;
  const detail = `<ul class="r-det">${parts.map((p) => ({ ...p, bouge: p.v - (avant.find((q) => q.n === p.n)?.v ?? 0) })).sort((a, b) => Math.abs(b.bouge) - Math.abs(a.bouge)).map((p) => `<li><i style="background:${p.c}"></i><span>${p.n}</span><b>${eur(-p.bouge, true)}</b></li>`).join('')}</ul>`;
  const impots = '<ul class="r-det"><li><time>27/11</time><span>Viré sur ton compte perso pour l’impôt</span>−600 €</li><li><time>16/11</time><span>Impôt sur le revenu, acompte</span>−150 €</li></ul>';
  const el = document.querySelector('[class*="_detail_"]');
  const tete = el.querySelector('[class*="_detailTete_"]').cloneNode(true); tete.querySelector('small').textContent = d.note;
  el.innerHTML = `${tete.outerHTML}<div class="${d.prevu ? 'r-hach' : ''}"><div class="r-titre">Les mouvements du mois <small>${tel ? 'TTC' : 'TTC, comme à ta banque'}</small></div>${
    pas.map((p) => rang(p.n, p.n, p.k === 'retard' ? '<small>▲ dont 4 598 € en retard</small>' : '', seg(p.a, p.b, p.k === 'in' ? 'r-in' : p.k === 'q' ? 'r-q' : 'r-out'), eur(p.v, true), p.v > 0) + (ouverte === p.n ? impots : '')).join('')
    }<div class="r-l r-fin"><span class="n">Balance ${de(d.titre)}</span>${seg(0, d.balance, 'r-bal')}<span class="m">${eur(d.balance, true)}</span><span></span></div>${
    rang('prov', d.provisions[0] < 0 ? 'Mis en provisions' : 'Pris sur tes provisions', `<small class="g">${d.provisions[1]}</small>`, seg(d.balance, d.net[0], 'r-vers'), eur(d.provisions[0], true))}${ouverte === 'prov' ? detail : ''}${
    rang('net', 'Trésorerie nette', `<small class="g">${d.net[1]}</small>`, seg(0, d.net[0], 'r-nete'), eur(d.net[0], true), false, 'r-fin r-net')}</div>`;
  const total = parts.reduce((s, p) => s + p.v, 0);
  const g = document.querySelector('[class*="_graphe_"]');
  const l = document.createElement('div'); l.className = 'r-prov';
  l.innerHTML = `<span class="tt"><span>Provisions ${d.prevu ? 'prévues fin ' + d.titre.toLowerCase() : de(d.titre)}</span><b>${eur(total)}</b></span>${parts.map((p) => `<span><i style="background:${p.c}"></i>${p.n} <b>${eur(p.v)}</b></span>`).join('')}`;
  g.after(l); if (tel) { el.classList.add('r-tel'); g.parentElement.classList.add('r-tel-p'); }
  // La barre choisie s'élargit dans sa colonne et porte le montant de chaque provision, en k€.
  const svg = g.querySelector('svg'); const barre = svg.querySelector(`[data-mois="${mois}"]`);
  const formes = [...barre.children].filter((e) => e.tagName !== 'text'); const bb = formes.map((e) => e.getBBox());
  const cx = bb[0].x + bb[0].width / 2, k = tel ? 1.35 : 1.6;
  formes.forEach((e) => { e.setAttribute('transform', `translate(${cx} 0) scale(${k} 1) translate(${-cx} 0)`); });
  const hautes = formes.map((e, i) => ({ c: e.getAttribute('data-c') ?? e.outerHTML, b: bb[i] })).filter((f) => /--c-/.test(f.c));
  const vus = new Set();
  hautes.forEach((f) => { const cle = /--c-(\w+)/.exec(f.c)[1]; if (vus.has(cle)) return; vus.add(cle);
    const p = parts.find((q) => q.c.includes(cle)); if (!p || f.b.height < 15) return;
    const t = document.createElementNS('http://www.w3.org/2000/svg', 'text'); t.setAttribute('class', 'r-seg'); t.setAttribute('x', cx); t.setAttribute('y', f.b.y + f.b.height / 2 + 4.2); t.setAttribute('text-anchor', 'middle');
    t.textContent = tel ? Math.round(p.v / 1000) : (p.v / 1000).toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    t.style.cssText = d.prevu ? 'fill:var(--text);stroke:var(--card-a);stroke-width:4px' : `fill:${cle === 'urssaf' ? '#1d1a12' : '#fff'};stroke:none`; svg.append(t); });
  svg.querySelectorAll('text').forEach((q) => { if (q.textContent === 'trésorerie nette') q.textContent = 'nette'; });
  document.activeElement?.blur();
}
(async () => {
  const b = await chromium.launch();
  for (const [nom, mois, w, ouverte] of [['bureau', '2026-11', 1440], ['bureau-ouvert', '2026-11', 1440, 'prov'], ['bureau-juillet', '2026-07', 1440], ['bureau-decembre', '2026-12', 1440], ['tel-novembre', '2026-11', 390], ['tel-decembre', '2026-12', 390]]) {
    const tel = w < 761;
    const c = await b.newContext({ viewport: { width: w, height: tel ? 2400 : 1700 }, deviceScaleFactor: 2, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
    await c.addInitScript((j) => { localStorage.setItem('freel.faits.v1', j); localStorage.setItem('freel-v111-theme', 'calme'); const f = new Date('2026-11-30T09:00:00Z').getTime(); const V = Date; window.Date = class extends V { constructor(...a) { a.length ? super(...a) : super(f); } static now() { return f; } }; }, FAITS);
    const p = await c.newPage(); await p.goto('http://localhost:4599/#/tresorerie', { waitUntil: 'networkidle' });
    if (tel) await p.getByRole('button', { name: 'Par mois' }).click();
    await p.waitForSelector('h2:has-text("Mois par mois")'); await p.addStyleTag({ content: CSS });
    const choisir = async (m) => { const g = p.locator(`[data-mois="${m}"]`).first(); const r = await g.boundingBox(); const s = await p.locator('[class*="_graphe_"] svg').boundingBox(); await p.mouse.click(r.x + r.width / 2, s.y + 6); await p.waitForTimeout(250); };
    const lire = async (m) => { await choisir(m); const b = p.locator('section[aria-label="Provisions"] > button'); if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click(); await p.waitForTimeout(150);
      return p.evaluate(() => [...document.querySelectorAll('section[aria-label="Provisions"] li')].map((l) => ({ n: l.querySelector('[class*="_nom_"]').firstChild.textContent, v: Number([...l.querySelectorAll('[class*="_montant_"]')].at(-1).textContent.replace(/[^0-9]/g, '')), c: l.querySelector('i').style.background }))); };
    const avant = await lire(MOIS[mois].prec); const parts = (await lire(mois)).filter((q) => q.v > 0); console.log(JSON.stringify(parts));
    await p.evaluate(() => { const t = document.querySelector('[class*="_graphe_"]'); const s = getComputedStyle(document.documentElement); document.body.style.setProperty('--r-prov', [...t.querySelectorAll('svg [fill]')].map((e) => e.getAttribute('fill')).find((f) => /soft|provision/.test(f)) || s.getPropertyValue('--bar-soft')); });
    await p.evaluate(dessiner, { d: MOIS[mois], tel, ouverte, parts, avant, mois }); await p.waitForTimeout(300);
    console.log(nom, await p.evaluate(() => [document.documentElement.scrollWidth, document.querySelector('[class*="_detailTete_"]').textContent, [...document.querySelectorAll('.r-l .n')].filter((e) => e.scrollWidth > e.clientWidth + 1).length]));
    const cartes = p.locator('section:has(h2:has-text("Mois par mois"))').last();
    if (tel) { await p.addStyleTag({ content: 'nav[aria-label="Navigation principale"]{display:none!important}' }); const h = await p.evaluate(() => Math.max(...[...document.querySelectorAll('main [class*="_carte_"], main section, main button')].map((e) => e.getBoundingClientRect().bottom)) + 20); await p.screenshot({ path: `${OUT}/${nom}.png`, clip: { x: 0, y: 0, width: 390, height: Math.min(h, 2400) } }); }
    if (!tel) await cartes.screenshot({ path: `${OUT}/${nom}-carte.png` });
    await c.close();
  }
  await b.close();
})();
