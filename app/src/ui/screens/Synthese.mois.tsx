import type { SyntheseBanque } from '../../state/selecteurs.synthese.banque';
import type { MoisDExercice } from '../../state/selecteurs.synthese.exercices';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import { depuisMois, initiale, majuscule, milliers, moisEtAnnee, nomDuMois } from './Synthese.mots';
import { caMoyen } from './Synthese.points';
import st from './Synthese.banque.module.css';

/*
 * Le chiffre d'affaires de chaque mois et le bénéfice net qu'il contient, du
 * réalisé au prévisionnel (demande du propriétaire du 22/12).
 *
 * Chaque barre porte ses deux valeurs, et l'unité est écrite dans le cadre :
 * imprimé, un graphe ne se survole pas. Une moyenne par année, sur les mois
 * entiers — les mêmes montants que le tableau au-dessus.
 */

interface Annee { readonly annee: number; readonly mois: readonly MoisDExercice[]; readonly ca: number | null; readonly net: number | null }

/** Trois années au plus : au-delà de trente-six barres, les valeurs se touchent sur le papier. */
const ANNEES_TRACEES = 3;

function anneesTracees(s: SyntheseBanque): readonly Annee[] {
  return s.exercices.map((e) => ({
    annee: e.annee, mois: s.mois.filter((m) => m.mois.startsWith(String(e.annee))),
    ca: caMoyen(s, e), net: e.parMois.statut === 'refuse' ? null : e.parMois.valeur.parMois
  })).filter((a) => a.mois.length > 0).slice(-ANNEES_TRACEES);
}

export function GrapheDesMois({ s, largeur, hauteur }: { readonly s: SyntheseBanque; readonly largeur: number; readonly hauteur: number }) {
  const annees = anneesTracees(s);
  const mois = annees.flatMap((a) => a.mois);
  if (mois.length === 0) return <p className={st.no}>Pas encore un mois entier d’activité.</p>;
  /* Une colonne vide avant chaque année : elle reçoit la valeur des moyennes,
     qui tomberait sinon sur les barres. */
  const vide = largeur < 800 ? 1.5 : 1;
  const pas = (largeur - 4) / (mois.length + annees.length * vide);
  const bas = hauteur - 32;
  const haut = Math.max(1, ...mois.map((m) => m.chiffreDAffaires));
  const y = (v: number): number => (v / haut) * (bas - 40);
  const barre = pas * 0.86;
  const x = new Map(annees.flatMap((a, k) => {
    const avant = annees.slice(0, k).reduce((t, b) => t + b.mois.length, 0);
    return a.mois.map((m, i) => [m.mois, 4 + (avant + i + vide * (k + 1)) * pas] as const);
  }));
  const xDe = (m: MoisDExercice | undefined): number => (m === undefined ? 0 : x.get(m.mois) ?? 0);
  const prevu = mois.find((m) => m.prevu);
  const limite = prevu === undefined ? largeur : xDe(prevu) - pas * 0.15;
  const reel = mois.filter((m) => !m.prevu);
  return (
    <>
      <svg
        className={st.moisGraphe} viewBox={`0 0 ${largeur} ${hauteur}`} role="img"
        aria-label={`Chiffre d’affaires encaissé et bénéfice net après impôt de chaque mois, en milliers d’euros${reel[0] === undefined ? '' : `, réalisé ${depuisMois(moisEtAnnee(reel[0].mois))} à ${moisEtAnnee((reel.at(-1) ?? reel[0]).mois)}`}${prevu === undefined ? '' : `, prévisionnel ${depuisMois(moisEtAnnee(prevu.mois))} à ${moisEtAnnee((mois.at(-1) ?? prevu).mois)}`}.`}
      >
        {prevu !== undefined && <rect className={st.zonePrevue} x={limite} y={0} width={largeur - limite} height={bas} rx={6} />}
        <line className={st.base} x1={0} x2={largeur} y1={bas} y2={bas} />
        {reel.length > 0 && <text className={st.zoneNom} x={8} y={17}>Réalisé, en k€</text>}
        {prevu !== undefined && <text className={st.zoneNom} x={limite + 8} y={17}>Prévisionnel, en k€</text>}
        {mois.map((m) => (
          <g key={m.mois}>
            {m.chiffreDAffaires > 0 && <rect className={m.prevu ? st.barrePrevue : st.barreCa} x={xDe(m) + pas * 0.07} width={barre} y={bas - y(m.chiffreDAffaires)} height={y(m.chiffreDAffaires)} rx={1.5} />}
            {m.net !== null && m.net > 0 && <rect className={m.prevu ? st.barreNetPrevue : st.barreNet} x={xDe(m) + pas * 0.07} width={barre} y={bas - y(m.net)} height={y(m.net)} rx={1.5} />}
          </g>
        ))}
        {annees.map((a) => <Moyennes key={a.annee} a={a} de={xDe(a.mois[0])} a2={xDe(a.mois.at(-1)) + pas} bas={bas} y={y} />)}
        {mois.map((m) => {
          const c = xDe(m) + pas / 2;
          const perte = m.net !== null && m.net < -50;
          return (
            <g key={m.mois} textAnchor="middle">
              <text className={st.valeurCa} x={c} y={bas - y(m.chiffreDAffaires) - (perte ? 16 : 5)} data-montant="">{milliers(m.chiffreDAffaires)}</text>
              {m.net !== null && (m.net > 0 || perte) && <text className={st.valeurNet} x={c} y={bas - (perte ? 5 : 4)} data-montant="">{milliers(m.net)}</text>}
              <text x={c} y={bas + 13}>{initiale(m.mois)}</text>
            </g>
          );
        })}
        {annees.map((a) => <text key={a.annee} className={st.anneeNom} x={xDe(a.mois[0]) + 4} y={bas + 28}>{a.annee}</text>)}
      </svg>
      <LegendeDesMois moyennes />
    </>
  );
}

function Moyennes({ a, de, a2, bas, y }: {
  readonly a: Annee; readonly de: number; readonly a2: number; readonly bas: number; readonly y: (v: number) => number;
}) {
  // Deux moyennes proches se chevauchent : leurs valeurs s'écartent, pas leurs traits.
  const ecart = a.ca === null || a.net === null ? 0 : Math.max(0, 12 - (y(a.ca) - y(a.net))) / 2;
  const trait = (v: number | null, decalage: number, classe: string | undefined, texte: string | undefined) => (v === null ? null : (
    <>
      <line className={st.halo} x1={de} x2={a2} y1={bas - y(v)} y2={bas - y(v)} />
      <line className={classe} x1={de} x2={a2} y1={bas - y(v)} y2={bas - y(v)} />
      <text className={texte} textAnchor="end" x={de - 3} y={bas - y(v) + decalage + 3.5} data-montant="">{milliers(v)}</text>
    </>
  ));
  return <>{trait(a.ca, -ecart, st.traitCa, st.moyenneCa)}{trait(a.net, ecart, st.traitNet, st.moyenneNet)}</>;
}

function LegendeDesMois({ moyennes = false }: { readonly moyennes?: boolean }) {
  return (
    <p className={st.legende}>
      <span><i className={st.cleCa} />chiffre d’affaires HT</span>
      <span><i className={st.cleNet} />dont bénéfice net après impôt</span>
      {moyennes && <><span><i className={st.cleTraitCa} />CA moyen</span><span><i className={st.cleTraitNet} />bénéfice net moyen</span></>}
    </p>
  );
}

/** Le même graphe couché, une année à la fois : au téléphone, trente-trois barres debout ne se lisent pas. */
export function MoisDUneAnnee({ s, annee }: { readonly s: SyntheseBanque; readonly annee: number }) {
  const mois = s.mois.filter((m) => m.mois.startsWith(String(annee)));
  const haut = Math.max(1, ...s.mois.map((m) => m.chiffreDAffaires));
  const large = (v: number): string => `${(Math.max(0, v) / haut) * 100}%`;
  const premierPrevu = mois.find((m) => m.prevu)?.mois;
  return (
    <>
      <LegendeDesMois />
      <div className={st.moisListe}>
        {mois.map((m, i) => (
          <div key={m.mois}>
            {(i === 0 || m.mois === premierPrevu) && <p className={st.nature}>{m.prevu ? 'Prévisionnel' : 'Réalisé'}</p>}
            <div className={st.moisLigne}>
              <span>{majuscule(nomDuMois(m.mois))}</span>
              <span className={st.moisBarre} aria-hidden="true">
                <i className={m.prevu ? st.couchePrevue : st.coucheCa} style={{ width: large(m.chiffreDAffaires) }} />
                <i className={m.prevu ? st.coucheNetPrevue : st.coucheNet} style={{ width: large(m.net ?? 0) }} />
              </span>
              <span className={st.paire}><b><Montant>{eur(m.chiffreDAffaires)}</Montant></b><span>{m.net === null ? '—' : <Montant>{eur(m.net)}</Montant>}</span></span>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
