import { useRef } from 'react';
import type { DateISO } from '../../domain/types';
import { joursEntre } from '../../domain/dates';
import type { Mouvement, SuiviDesPaiements } from '../../state/selecteurs.ecartsPaiement';
import { enEuros } from '../../state/selecteurs.ecartsPaiement.libelles';
import { enK as graduation, graduationsDe } from '../graduations';
import { useLargeur } from '../useLargeur';
import { MOIS_COURTS, rangDuMois } from './Activite.missions.titre';
import s from './Activite.ecarts.module.css';

/** Un endroit où ça ne colle pas, posé sur la courbe avec son numéro. */
export interface Repere {
  readonly cle: string;
  readonly date: DateISO;
  readonly ton: 'mauvais' | 'attention';
  readonly texte: string;
  /** Il manque de l'argent : le repère se pose sous le payé, la place est là. */
  readonly dessous: boolean;
}

const plusJours = (d: DateISO, n: number): DateISO => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10) as DateISO;
const cumul = (l: readonly Mouvement[], jour: DateISO): number => l.reduce((t, x) => (x.date <= jour ? t + x.montant : t), 0);

/**
 * Les deux cumuls en ESCALIER : l'argent part un jour donné. Une ligne en biais
 * entre deux prélèvements aurait fait croire qu'on paie un peu chaque jour, et
 * croisé l'autre courbe là où rien ne se passe.
 */
export function CourbesDesPaiements({ x, reperes, telephone, aujourdhui }: {
  readonly x: SuiviDesPaiements; readonly reperes: readonly Repere[]; readonly telephone: boolean; readonly aujourdhui: DateISO;
}) {
  const cadre = useRef<HTMLDivElement>(null);
  const L = useLargeur(cadre) ?? (telephone ? 320 : 1000);
  const H = telephone ? 230 : 300;
  const dates = [...x.dus, ...x.payes, ...x.prevus].map((m) => m.date).sort();
  const debut = plusJours(dates[0] ?? aujourdhui, -15);
  const fin = plusJours([dates.at(-1) ?? aujourdhui, aujourdhui].sort().at(-1) as DateISO, telephone ? 8 : 14);
  // L'année suivante, une année passée ne se lit pas jusqu'à ce jour : sa fin suffit.
  const lendemain = joursEntre(dates.at(-1) ?? aujourdhui, aujourdhui) > 60;
  const bout = lendemain ? plusJours(dates.at(-1) as DateISO, 20) : fin;
  const present = lendemain ? bout : aujourdhui;
  const avis = x.avis?.avis == null ? null : x.avis.avis.impot + x.avis.avis.prelevementsSociaux;
  const total = (l: readonly Mouvement[]): number => l.reduce((t, m) => t + m.montant, 0);
  const max = Math.max(1, total(x.dus), total(x.payes) + total(x.prevus), avis ?? 0, ...x.payes.map((m) => cumul(x.payes, m.date))) * 1.12;

  const gauche = telephone ? 34 : 50;
  const bas = H - 28;
  const px = (d: DateISO): number => gauche + (joursEntre(debut, d) / joursEntre(debut, bout)) * (L - gauche - 6);
  const py = (v: number): number => bas - (v / max) * (bas - 26);
  const escalier = (l: readonly Mouvement[], de: DateISO, a: DateISO, base = 0): string => {
    let p = `M${px(de)} ${py(base + cumul(l, de))}`;
    for (const m of l) if (m.date > de && m.date <= a) p += `H${px(m.date)}V${py(base + cumul(l, m.date))}`;
    return `${p}H${px(a)}`;
  };
  const marches = [...new Set([debut, ...[...x.dus, ...x.payes].map((m) => m.date).filter((d) => d < present), present])].sort() as DateISO[];
  const du = cumul(x.dus, present);
  const paye = cumul(x.payes, present);
  const ecart = Math.round(paye - du);
  const couleur = `var(--c-${x.charge})`;
  const mois: DateISO[] = [];
  for (let m = `${debut.slice(0, 7)}-01` as DateISO; m <= bout; m = `${plusJours(m, 32).slice(0, 7)}-01` as DateISO) if (m >= debut) mois.push(m);
  const pas = Math.max(1, Math.ceil(mois.length / Math.floor((L - gauche) / 46)));
  const xJour = Math.min(px(present), L - 36);

  // Deux repères au même endroit se poussent : « 1 » sous « 2 » ne se lisait plus.
  const poses: { readonly r: Repere; readonly X: number; readonly Y: number }[] = [];
  for (const r of reperes) {
    const X = Math.min(Math.max(px(r.date), gauche + 12), L - 14);
    const v = r.dessous ? Math.min(cumul(x.payes, r.date), cumul(x.dus, r.date)) : Math.max(cumul(x.payes, r.date), cumul(x.dus, r.date));
    let Y = Math.min(bas - 13, Math.max(38, py(v) + (r.dessous ? 24 : -20)));
    while (poses.some((p) => Math.abs(p.X - X) < 26 && Math.abs(p.Y - Y) < 24) && Y > 38) Y -= 25;
    poses.push({ r, X, Y });
  }
  /* Le texte à côté du numéro seulement s'il a la place : avec cinq erreurs,
     « mars, il manque 258 € » passait sous le repère d'avril. Le tableau, dessous, le redit. */
  const occupes: { readonly de: number; readonly a: number; readonly Y: number }[] = poses.map((p) => ({ de: p.X - 13, a: p.X + 13, Y: p.Y }));
  /** Une des deux courbes passe-t-elle dans cette boîte ? À plat, ou par une montée. */
  const croise = (b: { readonly de: number; readonly a: number; readonly Y: number }): boolean => [x.payes, x.dus].some((l) =>
    marches.slice(0, -1).some((d, i) => {
      const [de, a, y] = [px(d), px(marches[i + 1] as DateISO), py(cumul(l, d))];
      const suivant = py(cumul(l, marches[i + 1] as DateISO));
      return (b.de < a && b.a > de && Math.abs(y - b.Y) < 11) || (a > b.de && a < b.a && suivant < b.Y + 9 && y > b.Y - 9);
    }));
  const cotes = new Map<string, 'start' | 'end'>();
  for (const { r, X, Y } of poses) {
    const large = r.texte.length * 7.4 + 20;
    const [gaucheDuRepere, droite] = [{ de: X - large, a: X - 14, Y }, { de: X + 14, a: X + large, Y }];
    if (telephone) continue;
    // Les courbes montent : sous elles la place est à droite, au-dessus elle est à gauche.
    for (const boite of r.dessous ? [droite, gaucheDuRepere] : [gaucheDuRepere, droite]) {
      if (boite.de < gauche || boite.a > L || croise(boite) || occupes.some((b) => Math.abs(b.Y - Y) < 20 && b.de < boite.a && b.a > boite.de)) continue;
      occupes.push(boite);
      cotes.set(r.cle, boite === droite ? 'start' : 'end');
      break;
    }
  }
  /* L'écart du jour : entre les deux courbes s'il y a la place, sinon sous la plus
     basse — 774 € sur 11 000 ne laissent que 14 px. Au téléphone il tomberait sur
     les marches : le grand chiffre, au-dessus, le dit déjà. */
  const dit = `${ecart > 0 ? '+' : '−'}${enEuros(Math.abs(ecart))}`;
  const yEcart = Math.abs(py(paye) - py(du)) > 22 ? (py(paye) + py(du)) / 2 + 5 : Math.max(py(paye), py(du)) + 22;
  return (
    <div ref={cadre} className={s.graphe}>
      <svg width={L} height={H} viewBox={`0 0 ${L} ${H}`} role="img" aria-label={`À ce jour, ${enEuros(x.du)} à payer et ${enEuros(x.paye)} vraiment payés${reperes.length === 0 ? '' : `. ${reperes.map((r, i) => `${i + 1}, ${r.texte}`).join('. ')}`}.`}>
        {[0, ...graduationsDe(0, max)].map((v) => (
          <g key={v}>
            <path d={`M${gauche} ${py(v)}H${L}`} className={v === 0 ? s.socle : s.regle} />
            <text x={gauche - 8} y={py(v) + 4} textAnchor="end" data-montant="">{telephone || v === 0 ? graduation(v) : `${graduation(v).replace('k', '\u00a0k')}${v < 1000 ? '\u00a0' : ''}€`}</text>
          </g>
        ))}
        {mois.map((m, i) => i % pas === 0 && px(m) < L - 26 && <text key={m} x={px(m)} y={H - 6} data-axe="">{MOIS_COURTS[rangDuMois(m)]}</text>)}
        {marches.slice(0, -1).map((d, i) => {
          const [a, b] = [cumul(x.payes, d), cumul(x.dus, d)];
          const apres = marches[i + 1] as DateISO;
          return Math.abs(a - b) > 1 && (
            <rect key={d} className={a > b ? s.zoneTrop : s.zoneManque} x={px(d)} y={py(Math.max(a, b))} width={px(apres) - px(d)} height={Math.abs(py(a) - py(b))} />
          );
        })}
        {avis !== null && (<>
          <path d={`M${gauche} ${py(avis)}H${L}`} stroke={couleur} strokeWidth="1.5" strokeDasharray="6 5" fill="none" />
          <text className={s.fort} x={gauche + 6} y={py(avis) - 7}>Ton avis réclame <tspan data-montant="">{enEuros(avis)}</tspan></text>
        </>)}
        <path d={`M${px(present)} 20V${bas}`} className={s.jour} />
        <path d={escalier(x.payes, debut, present)} stroke={couleur} strokeWidth="3.5" strokeLinejoin="round" fill="none" />
        {x.prevus.length > 0 && !lendemain && <path d={escalier(x.prevus, present, bout, paye)} stroke={couleur} strokeWidth="2.5" strokeDasharray="1 5" strokeLinecap="round" fill="none" />}
        <path d={escalier(x.dus, debut, present)} className={s.du} />
        {!lendemain && <path d={escalier(x.dus, present, bout)} className={s.duAVenir} />}
        <circle cx={px(present)} cy={py(paye)} r="5" fill={couleur} className={s.point} />
        <circle cx={px(present)} cy={py(du)} r="4.5" className={`${s.point} ${s.pointDu}`} />
        {!lendemain && (<>
          <rect x={xJour - 34} y="0" width="68" height="20" rx="10" className={s.pastille} />
          <text className={s.pastilleTexte} x={xJour} y="14.5" textAnchor="middle">{Number(present.slice(8, 10))} {MOIS_COURTS[rangDuMois(present)]}</text>
        </>)}
        {Math.abs(ecart) > 5 && !croise({ de: px(present) - 13 - dit.length * 9, a: px(present) - 11, Y: yEcart - 5 }) && (
          <text className={ecart > 0 ? s.ecartTrop : s.ecartManque} x={px(present) - 11} y={yEcart} textAnchor="end" data-montant="">{dit}</text>
        )}
        {poses.map(({ r, X, Y }, i) => {
          const cote = cotes.get(r.cle);
          return (
            <g key={r.cle}>
              <circle cx={X} cy={Y} r="11" className={r.ton === 'mauvais' ? s.repere : s.repereAttention} />
              <text className={s.repereTexte} x={X} y={Y + 4.5} textAnchor="middle">{i + 1}</text>
              {cote !== undefined && <text className={s.fort} x={cote === 'end' ? X - 18 : X + 18} y={Y + 4.5} textAnchor={cote} data-montant="">{r.texte}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
