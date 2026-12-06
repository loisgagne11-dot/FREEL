import { useId, useMemo, useRef, useState } from 'react';
import { useFaits } from '../../state/store';
import { dateDuJour } from '../../state/selecteurs';
import { type MoisRealiseEncaisse, type RealiseEtEncaisse, realiseEtEncaisse } from '../../state/selecteurs.analyse';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import { useConfidentialite } from '../useConfidentialite';
import { useLargeur } from '../useLargeur';
import { MOIS_COURTS, MOIS_LETTRES, rangDuMois } from './Activite.missions.titre';
import { deMoisAMois, etiquettePeriode, jourEtMoisLong, moisSeul } from './Activite.analyse.lecture';
import { type Periode, moisDessines } from '../../state/selecteurs.periode';
import { type Mois, euros } from '../../domain/types';
import { enMilliers, graduations, useMoisLu } from './Tresorerie.survol';
import st from './Activite.analyse.module.css';

/**
 * Réalisé et encaissé, mois par mois — les deux notions du propriétaire
 * (décision 27) : « le réalisé (produit sur le mois) et l'encaissé (reçu sur
 * le compte bancaire sur le mois) ».
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DES PAIRES, ET LE PRÉVU EN POINTILLÉ
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Une paire par mois, réalisé en retrait, encaissé en vert : l'écart entre
 * les deux est le délai de paiement, et c'est ce qu'on vient y lire — le
 * réalisé de juin arrive en juillet et en août. Ce qui n'est pas encore
 * arrivé (factures envoyées, planning signé, à leur échéance) est en
 * pointillé, comme une courbe prévue : jamais du même trait qu'un fait.
 *
 * Douze mois de l'année en cours, toujours : la commande d'année gouverne le
 * bénéfice, pas ce graphe — sept colonnes vides après juillet disent « rien de
 * signé », et c'est une information.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE CIBLE, PAS VINGT-QUATRE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le graphe entier est focusable : la souris ou le doigt lit le mois le plus
 * proche, les flèches passent au suivant (`useMoisLu`, la règle des graphes
 * de la Trésorerie). Sa phrase de résumé est son `aria-label`, et ses nombres
 * existent en texte dessous — et en tableau, à la demande.
 */
export function CarteMois({ telephone, periode }: { readonly telephone: boolean; readonly periode: Periode }) {
  const faits = useFaits((e) => e.faits);
  /* Les mois de la période, mois à venir compris (lot 52 quater) ; depuis la
     création, une barre par exercice — vingt-quatre paires ne se liraient plus. */
  const r = useMemo(() => {
    const m = moisDessines(faits, periode) ?? null;
    const brut = realiseEtEncaisse(faits, new Date(), m);
    return periode.pas === 'creation' ? parExercice(brut) : brut;
  }, [faits, periode]);
  const parAn = periode.pas === 'creation';
  const [tableau, setTableau] = useState(false);
  const id = useId();
  const aujourdhui = dateDuJour();
  const premier = r.mois[0]?.mois ?? r.moisCourant;
  const dernier = r.mois[r.mois.length - 1]?.mois ?? r.moisCourant;
  // Une période passée finit à son dernier mois ; une période en cours, au mois courant.
  const close = !parAn && dernier < r.moisCourant;
  const finLue = close ? dernier : r.moisCourant;

  return (
    <section className={`${st.carte} ${st.colonne}`} aria-labelledby={`${id}-titre`}>
      <div className={st.entete}>
        <h2 id={`${id}-titre`} className={st.titreCarte}>
          {/* Le titre du tour 2, validé. Le corps garde « réalisé » : la série est la
              valeur du planning (`moisEnChiffres.realise`), pas la somme des factures —
              29 040 € de réalisé contre 24 430 € facturés sur la démonstration, de
              janvier à juin. Écart signalé au propriétaire. */}
          {telephone ? 'CA facturé et encaissé' : 'Chiffre d’affaires facturé et encaissé'}
        </h2>
        <p className={st.legende}>
          <span><i className={`${st.point} ${st.retrait}`} aria-hidden="true" />réalisé</span>
          <span><i className={`${st.point} ${st.vert}`} aria-hidden="true" />encaissé</span>
          <span><i className={st.pastillePrevue} aria-hidden="true" />prévu</span>
        </p>
      </div>
      <p className={st.portee}>{etiquettePeriode(periode)}</p>

      <Graphe r={r} telephone={telephone} parAn={parAn} />

      <dl className={st.leg}>
        <div>
          <dt>Réalisé, {parAn ? `depuis ${premier.slice(0, 4)}` : premier === finLue ? moisSeul(premier) : `${moisSeul(premier)} à ${moisSeul(finLue)}`}</dt>
          <dd><Montant>{eur(r.realiseADate)}</Montant></dd>
        </div>
        <div>
          {/* Une période close se dit par ses mois, pas « au 15 décembre ». */}
          <dt>Encaissé, {close ? (premier === dernier ? `en ${moisSeul(premier)}` : deMoisAMois(premier, dernier)) : `au ${jourEtMoisLong(aujourdhui, aujourdhui)}`}</dt>
          <dd><Montant>{eur(r.encaisseADate)}</Montant></dd>
        </div>
        {!close && (
          <div>
            <dt>À encaisser d’ici décembre</dt>
            <dd><Montant>{eur(r.aEncaisser)}</Montant></dd>
          </div>
        )}
      </dl>

      <div className={st.pied}>
        <p className={st.indication}>
          Le réalisé d’un mois arrive sur ton compte au délai de paiement de chaque client&nbsp;: l’écart entre
          les deux barres d’un mois, c’est lui.
        </p>
        <button type="button" className={st.plus} aria-expanded={tableau} onClick={() => setTableau((v) => !v)}>
          {tableau ? 'Masquer le tableau' : 'Voir en tableau'}
        </button>
      </div>

      {tableau && <Tableau r={r} parAn={parAn} />}
    </section>
  );
}

/** Les mêmes nombres, en tableau : le graphe n'en est jamais la seule place. */
function Tableau({ r, parAn }: { readonly r: RealiseEtEncaisse; readonly parAn: boolean }) {
  return (
    <div className={st.defile}>
      <table className={`${st.tableau} ${st.serre}`} style={{ marginTop: 12 }}>
        <caption className={st.horsEcran}>Réalisé, encaissé et à encaisser, {parAn ? 'exercice par exercice' : `mois par mois, ${r.annee}`}</caption>
        <thead>
          <tr><th scope="col">{parAn ? 'Exercice' : 'Mois'}</th><th scope="col" className={st.d}>Réalisé</th>
            <th scope="col" className={st.d}>Encaissé</th><th scope="col" className={st.d}>À encaisser</th></tr>
        </thead>
        <tbody>
          {r.mois.map((m) => (
            <tr key={m.mois} className={m.realisePrevu ? st.prevu : undefined}>
              <th scope="row">{parAn ? m.mois.slice(0, 4) : moisSeul(m.mois)}{m.mois === r.moisCourant ? ', en cours' : m.realisePrevu ? ', prévu' : ''}</th>
              <td className={`${st.d} ${st.m}`}><Montant>{eur(m.realise)}</Montant></td>
              <td className={`${st.d} ${st.m}`}>{m.realisePrevu ? '—' : <Montant>{eur(m.encaisse)}</Montant>}</td>
              <td className={`${st.d} ${st.m}`}>{m.attendu > 0 ? <Montant>{eur(m.attendu)}</Montant> : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const HAUT = 20;

/** Le graphe : douze paires de barres, le mois courant sur un fond teinté. */
function Graphe(
  { r, telephone, parAn }: { readonly r: RealiseEtEncaisse; readonly telephone: boolean; readonly parAn: boolean }
) {
  const cadre = useRef<HTMLDivElement>(null);
  const largeur = useLargeur(cadre) ?? (telephone ? 322 : 596);
  const [confidentiel] = useConfidentialite();
  // Autant de colonnes que la période en compte : douze, trois, une, ou une par exercice.
  const n = Math.max(1, r.mois.length);
  const lu = useMoisLu(n);
  const nom = (m: Mois): string => (parAn ? m.slice(0, 4) : moisSeul(m));

  const hauteur = telephone ? 204 : 272;
  const gauche = telephone ? 30 : 44;
  const bas = telephone ? 34 : 36;
  const yBase = hauteur - bas;
  const largeurBarre = telephone ? 8 : 14;
  const ecart = telephone ? 2 : 4;
  const pas = (largeur - gauche) / n;
  const centre = (i: number): number => gauche + pas * (i + 0.5);

  const max = Math.max(1, ...r.mois.map((m) => Math.max(m.realise, m.encaisse + m.attendu)));
  const ticks = graduations(max);
  const haut = Math.max(ticks[2] ?? 0, max);
  const y = (v: number): number => yBase - (v / haut) * (yBase - HAUT);
  const courant = r.mois.findIndex((m) => m.mois === r.moisCourant);

  /* Le mois le plus attendu porte une carte ; les mois vides qui suivent le
     dernier signé se disent « rien de signé » — deux annotations au plus. */
  const futurs = r.mois.map((m, i) => ({ m, i })).filter(({ m }) => m.realisePrevu);
  const pic = futurs.reduce<{ m: MoisRealiseEncaisse; i: number } | null>(
    (best, x) => (x.m.attendu > 0 && (best === null || x.m.attendu > best.m.attendu) ? x : best), null
  );
  /* « Signé » se lit sur le réalisé — le planning, ou ce qui a été facturé :
     l'encaissé d'août n'est que le travail de juin qui arrive. Le texte se
     pose après le dernier mois qui porte encore quelque chose, pour ne pas
     recouvrir sa barre pointillée. */
  const dernierSigne = r.mois.reduce((d, m, i) => (m.realise > 0 ? i : d), -1);
  const dernierPorte = r.mois.reduce((d, m, i) => (m.realise > 0 || m.attendu > 0 || m.encaisse > 0 ? i : d), -1);
  const videApres = !parAn && n === 12 && dernierSigne >= courant && dernierPorte < 10 ? dernierSigne : null;

  const barre = (x: number, v: number, classe: string | undefined) => {
    if (v <= 0) return null;
    const h = Math.max(2, (v / haut) * (yBase - HAUT));
    return <rect className={classe} x={x} y={yBase - h} width={largeurBarre} height={h} rx={Math.min(largeurBarre / 2, h / 2)} />;
  };
  const pointille = (x: number, depuis: number, v: number, classe: string | undefined) => {
    if (v <= 0) return null;
    const h = Math.max(4, (v / haut) * (yBase - HAUT));
    return <rect className={classe} x={x + 0.75} y={depuis - h - 0.75} width={largeurBarre - 1.5} height={h - 1.5}
      rx={(largeurBarre - 1.5) / 2} />;
  };

  const bornes = r.mois.length === 0 ? '' : parAn ? `, exercice par exercice depuis ${r.mois[0]?.mois.slice(0, 4)}`
    : `, ${deMoisAMois(r.mois[0]?.mois ?? r.moisCourant, r.mois[r.mois.length - 1]?.mois ?? r.moisCourant)} ${r.mois[0]?.mois.slice(0, 4)}`;
  const phrase = `Réalisé et encaissé hors taxes${bornes}`
    + (confidentiel ? '' : `. Réalisé : ${r.mois.filter((m) => m.realise > 0)
      .map((m) => `${nom(m.mois)} ${eur(m.realise)}${m.realisePrevu ? ' prévus' : ''}`).join(', ') || 'rien'}`
      + `. Encaissé : ${r.mois.filter((m) => m.encaisse > 0 || m.attendu > 0)
        .map((m) => `${nom(m.mois)} ${m.encaisse > 0 ? eur(m.encaisse) : ''}${m.encaisse > 0 && m.attendu > 0 ? ' et ' : ''}`
          + `${m.attendu > 0 ? `${eur(m.attendu)} attendus` : ''}`).join(', ') || 'rien'}`)
    + (videApres === null ? '' : `, rien de signé après ${moisSeul(r.mois[videApres]?.mois ?? r.moisCourant)}`)
    + (parAn ? '. Les flèches lisent chaque exercice.' : '. Les flèches lisent chaque mois.');
  const actif = lu.actif === null ? null : r.mois[lu.actif] ?? null;

  return (
    <div className={st.cadre} ref={cadre}>
      <svg
        className={st.graphe}
        viewBox={`0 0 ${largeur} ${hauteur}`}
        width={largeur}
        height={hauteur}
        role="img"
        aria-label={phrase}
        tabIndex={0}
        onPointerMove={(e) => lu.auPointeur(e, centre, largeur)}
        onPointerDown={(e) => lu.auPointeur(e, centre, largeur)}
        onPointerLeave={() => lu.choisir(null)}
        onKeyDown={lu.auClavier}
        onBlur={() => lu.choisir(null)}
      >
        {courant >= 0 && (
          <rect className={st.bande} x={centre(courant) - pas * 0.45} y={6} width={pas * 0.9} height={yBase - 4}
            rx={telephone ? 8 : 12} />
        )}
        {lu.actif !== null && lu.actif !== courant && (
          <rect className={st.repereActif} x={centre(lu.actif) - pas * 0.45} y={6} width={pas * 0.9} height={yBase - 4}
            rx={telephone ? 8 : 12} />
        )}
        {ticks.map((v) => (
          <g key={v}>
            <line className={st.graduation} x1={gauche} x2={largeur} y1={y(v)} y2={y(v)} />
            <text className={st.texteAxe} x={gauche - 8} y={y(v) + 4} textAnchor="end" data-montant="">{enMilliers(v)}</text>
          </g>
        ))}
        <line className={st.axe} x1={gauche} x2={largeur} y1={yBase} y2={yBase} />

        <g className={st.trace}>
          {r.mois.map((m, i) => {
            const xr = centre(i) - ecart / 2 - largeurBarre;
            const xe = centre(i) + ecart / 2;
            const hautEncaisse = m.encaisse > 0 ? y(m.encaisse) : yBase;
            return (
              <g key={m.mois}>
                {m.realisePrevu
                  ? pointille(xr, yBase, m.realise, st.barreRealisePrevue)
                  : barre(xr, m.realise, st.barreRealise)}
                {barre(xe, m.encaisse, i === courant ? st.barreEncaisseCourant : st.barreEncaisse)}
                {pointille(xe, m.encaisse > 0 ? hautEncaisse - 4 : yBase, m.attendu, st.barrePrevue)}
              </g>
            );
          })}
        </g>

        {courant >= 0 && !telephone && (
          <text className={st.texteFort} x={centre(courant)} y={Math.max(14, y(r.mois[courant]?.realise ?? 0) - 12)}
            textAnchor="middle">en cours</text>
        )}

        {pic !== null && (
          <Annotation
            x={centre(pic.i)} y={y(pic.m.attendu)} largeur={largeur} telephone={telephone}
            haut={`${nom(pic.m.mois)}, à encaisser`} valeur={pic.m.attendu}
          />
        )}

        {videApres !== null && (
          <text className={st.texteMuet} x={(centre(dernierPorte + 1) + centre(n - 1)) / 2} y={yBase - 12} textAnchor="middle">
            {telephone ? 'rien de signé' : `rien de signé après ${moisSeul(r.mois[videApres]?.mois ?? r.moisCourant)}`}
          </text>
        )}

        {r.mois.map((m, i) => (
          <text
            key={m.mois}
            className={i === courant ? `${st.texteAxe} ${st.texteAxeCourant}` : st.texteAxe}
            x={centre(i)}
            y={hauteur - 10}
            textAnchor="middle"
          >
            {parAn ? m.mois.slice(0, 4) : (telephone && n > 6 ? MOIS_LETTRES : MOIS_COURTS)[rangDuMois(m.mois)]}
          </text>
        ))}
      </svg>

      <div aria-live="polite" className={actif === null ? st.horsEcran : undefined}>
        {actif !== null && lu.actif !== null && (
          <div className={st.bulle} style={{ left: `${(centre(lu.actif) / largeur) * 100}%`, top: 8 }}>
            <strong>
              {parAn ? actif.mois.slice(0, 4) : `${moisSeul(actif.mois)} ${actif.mois.slice(0, 4)}`}
              {actif.mois === r.moisCourant ? ', en cours' : actif.realisePrevu ? ', prévu' : ''}
            </strong>
            <span>réalisé <Montant>{eur(actif.realise)}</Montant></span>
            {!actif.realisePrevu && <span>encaissé <Montant>{eur(actif.encaisse)}</Montant></span>}
            {actif.attendu > 0 && <span>à encaisser <Montant>{eur(actif.attendu)}</Montant></span>}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Depuis la création : les mois regroupés par exercice, sous la forme des mois
 * (`mois` = janvier de l'exercice) pour que le graphe et le tableau les lisent
 * sans seconde implémentation. L'exercice en cours est « le mois courant ».
 */
function parExercice(r: RealiseEtEncaisse): RealiseEtEncaisse {
  const parAnnee = new Map<string, { realise: number; encaisse: number; attendu: number; prevu: boolean }>();
  for (const m of r.mois) {
    const a = m.mois.slice(0, 4);
    const acc = parAnnee.get(a) ?? { realise: 0, encaisse: 0, attendu: 0, prevu: true };
    acc.realise += m.realise;
    acc.encaisse += m.encaisse;
    acc.attendu += m.attendu;
    acc.prevu &&= m.realisePrevu;
    parAnnee.set(a, acc);
  }
  return {
    ...r,
    moisCourant: `${r.moisCourant.slice(0, 4)}-01` as Mois,
    mois: [...parAnnee.entries()].map(([a, v]) => ({
      mois: `${a}-01` as Mois, realise: euros(v.realise), realisePrevu: v.prevu, encaisse: euros(v.encaisse), attendu: euros(v.attendu)
    }))
  };
}

/** La petite carte posée près du mois le plus attendu (`DIRECTION-VISUELLE.md` : deux points nommés au plus). */
function Annotation(
  { x, y, largeur, telephone, haut, valeur }: {
    readonly x: number; readonly y: number; readonly largeur: number; readonly telephone: boolean;
    readonly haut: string; readonly valeur: number;
  }
) {
  if (telephone) {
    return (
      <text className={st.texteFort} x={x} y={Math.max(12, y - 10)} textAnchor="middle" data-montant="">
        {enMilliers(valeur)}
      </text>
    );
  }
  const l = 140;
  const gauche = x + 18 + l <= largeur ? x + 18 : x - 18 - l;
  const sommet = Math.max(4, y - 12);
  return (
    <g style={{ filter: 'drop-shadow(0 8px 12px rgba(0, 0, 0, 0.14))' }}>
      <rect className={st.etiquetteFond} x={gauche} y={sommet} width={l} height={48} rx={13} />
      <text className={st.etiquetteMuet} x={gauche + 13} y={sommet + 19}>{haut}</text>
      <text className={st.etiquetteFort} x={gauche + 13} y={sommet + 38} data-montant="">{eur(valeur)}</text>
    </g>
  );
}
