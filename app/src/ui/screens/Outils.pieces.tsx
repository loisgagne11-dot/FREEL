import { type ReactNode, useId } from 'react';
import { AvecInfo } from '../components/Intitule';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import type { RevenuDUneAnnee } from '../../state/selecteurs.simulateurs';
import s from './Outils.module.css';

/** Un montant à l'euro ; le vrai moins, et jamais « −0 € ». */
export const Euro = ({ m, signe = false }: { readonly m: number; readonly signe?: boolean }) => {
  const n = Math.round(m) === 0 ? 0 : m;
  return <Montant>{signe && Math.round(n) > 0 ? '+' : ''}{eur(n).replace('-', '−')}</Montant>;
};

export const pourcent = (r: number, decimales = 1): string =>
  `${(r * 100).toLocaleString('fr-FR', { maximumFractionDigits: decimales })}\u00a0%`;

export const nombre = (n: number): string => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

/** Le titre d'une moitié de carte, et son « i ». */
export function Titre({ children, info, question = false }: {
  readonly children: string; readonly info: ReactNode; readonly question?: boolean;
}) {
  return <AvecInfo libelle={`Explication : ${children}`} info={info}><h2 className={question ? s.question : s.titre}>{children}</h2></AvecInfo>;
}

/** Une ligne du calcul : son nom, une précision dessous, sa valeur à droite. */
export function Ligne({ nom, precision, total = false, children }: {
  readonly nom: ReactNode; readonly precision?: ReactNode; readonly total?: boolean; readonly children: ReactNode;
}) {
  return (
    <div className={`${s.ligne} ${total ? s.total : ''}`}>
      <span className={s.nom}>{nom}{precision !== undefined && <small>{precision}</small>}</span>
      <span className={s.valeur}>{children}</span>
    </div>
  );
}

/** La même ligne, dont la valeur se change. Un champ modifié a le bord foncé. */
export function LigneSaisie({ nom, precision, valeur, unite = '€', modifie = false, onSaisie }: {
  readonly nom: string; readonly precision?: ReactNode; readonly valeur: string; readonly unite?: string;
  readonly modifie?: boolean; readonly onSaisie: (texte: string) => void;
}) {
  const id = useId();
  return (
    <div className={s.ligne}>
      <span className={s.nom}>
        <label htmlFor={id}>{nom}</label>
        {precision !== undefined && <small id={`${id}-p`}>{precision}</small>}
      </span>
      {/* La marque des montants entoure le champ : flouté au repos, net au survol et à la saisie. */}
      <span className={`${s.champ} ${modifie ? s.modifie : ''}`} {...(unite === '€' ? { 'data-montant': '' } : {})}>
        <input id={id} inputMode="decimal" autoComplete="off" value={valeur} onChange={(e) => onSaisie(e.target.value)}
          {...(precision === undefined ? {} : { 'aria-describedby': `${id}-p` })} />
        <i aria-hidden="true">{unite}</i>
      </span>
    </div>
  );
}

/**
 * Encaissé ou projeté : à côté de CHAQUE chiffre d'affaires d'un simulateur
 * (demande du propriétaire, 28/12). 79 680 € se lisait comme un acquis, avec
 * une facture de l'année pas encore payée dedans.
 */
export function NatureDuCa({ r }: { readonly r: Pick<RevenuDUneAnnee, 'caEncaisse' | 'caPrevu' | 'natureDuCa'> }) {
  switch (r.natureDuCa) {
    case 'essai': return <>ton essai</>;
    case 'clos': return <>encaissé dans l’année</>;
    case 'encaisse': return <>encaissé à ce jour</>;
    case 'projete': return <>projeté au 31 décembre&nbsp;: <Euro m={r.caEncaisse} /> encaissés, <Euro m={r.caPrevu} /> attendus</>;
  }
}

/** Une question, sa réponse en une phrase ; à droite, l'image qui la justifie. */
export function Reponse({ question, info, verdict, suite, children }: {
  readonly question: string; readonly info: ReactNode; readonly verdict: ReactNode; readonly suite?: ReactNode; readonly children?: ReactNode;
}) {
  return (
    <section className={`${s.carte} ${s.reponse}`}>
      <div>
        <Titre question info={info}>{question}</Titre>
        <p className={s.verdict} role="status">{verdict}</p>
        {suite !== undefined && <div className={s.suite}>{suite}</div>}
      </div>
      <div>{children}</div>
    </section>
  );
}

/**
 * La même image pour « y as-tu droit » et « tes frais suffisent-ils » : une
 * barre, un seuil. Le dépassement n'est rouge que là où il ferme un droit.
 */
export function Seuil({ valeur, seuil, texte, depassementRouge = false }: {
  readonly valeur: number; readonly seuil: number | null; readonly texte: ReactNode; readonly depassementRouge?: boolean;
}) {
  const max = Math.max(valeur * 1.08, (seuil ?? 0) * 1.5, 1);
  const x = seuil === null ? 0 : (seuil / max) * 100;
  const plein = depassementRouge && seuil !== null ? Math.min(valeur, seuil) : valeur;
  return (
    <>
      <div className={s.barre} aria-hidden="true">
        {plein > 0 && <i style={{ width: `${(plein / max) * 100}%` }} />}
        {depassementRouge && seuil !== null && valeur > seuil && <b style={{ left: `${x}%`, width: `${((valeur - seuil) / max) * 100}%` }} />}
        {seuil !== null && <u style={{ left: `${x}%` }} />}
      </div>
      <p className={s.repere}><span style={seuil === null ? {} : { left: `${x}%`, transform: `translateX(-${x}%)` }}>{texte}</span></p>
    </>
  );
}

/** Le grand nombre d'une carte. */
export function Total({ nom, montant, estime = false, children }: {
  readonly nom: string; readonly montant: number; readonly estime?: boolean; readonly children?: ReactNode;
}) {
  return (
    <div className={s.fin}>
      <div className={s.nom}>{nom}{children}</div>
      <strong className={s.gros}><Montant>{estime && <small>≈ </small>}{eur(montant).replace('-', '−')}</Montant></strong>
    </div>
  );
}
