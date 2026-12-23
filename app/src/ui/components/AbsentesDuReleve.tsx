import { retirerDepenses } from '../../state/ecritures.absentes';
import type { SaisiesAbsentes } from '../../state/selecteurs.absentes';
import { dateDuJour } from '../../state/selecteurs';
import { auCentime } from '../format';
import { leJour } from '../screens/Pilote.pieces';
import { ConfirmationSurPlace } from './ConfirmationSurPlace';
import { Montant } from './Montant';
import s from './cartesDuReleve.module.css';

const EN_VUE = 3;

/**
 * Les dépenses notées payées que le relevé n'a pas vues : la part de l'écart
 * qu'aucune question n'explique. « Une saisie absente du relevé » le disait sans
 * dire laquelle, et il fallait les retirer une par une dans Achats.
 */
export function AbsentesDuReleve({ absentes, onFait }: { readonly absentes: readonly SaisiesAbsentes[]; readonly onFait: (dit: string) => void }) {
  if (absentes.length === 0) return null;
  const total = absentes.reduce((x, a) => x + a.total, 0);
  return (
    <section className={s.bloc} aria-labelledby="absentes">
      <h3 id="absentes">Pas sur ton relevé <span><Montant>{auCentime(total)}</Montant></span></h3>
      <p>Notées payées, donc retirées de ton solde, mais ta banque ne les a jamais vues.</p>
      <ul>
        {absentes.slice(0, EN_VUE).map((a) => {
          const n = a.ids.length;
          const ids = new Set(a.ids);
          const nom = `${a.libelle}, ${auCentime(a.total)}`;
          return (
            <li key={a.cle}>
              <div className={s.quoi}><b>{a.libelle}</b> <small>{n > 1 && `${n} fois, `}le {leJour(a.le, dateDuJour())}</small></div>
              <b className={s.montant}><Montant>{auCentime(a.total)}</Montant></b>
              <div className={s.gestes}>
                {a.sansPiece && (
                  <ConfirmationSurPlace libelle={n > 1 ? `Retirer les ${n}` : 'Retirer'} precision={nom} classeDeclencheur={s.geste}
                    consequence={<>{n > 1 ? `Ces ${n} dépenses quitteront` : 'Cette dépense quittera'} tes achats, et ton solde remontera de <Montant>{auCentime(a.total)}</Montant>.</>}
                    libelleConfirmer={n > 1 ? `Retirer les ${n}` : 'Retirer la dépense'}
                    onConfirmer={() => { retirerDepenses(ids); onFait(`${n > 1 ? `${n} dépenses retirées` : 'Dépense retirée'} de tes achats.`); }} />
                )}
                <a className={s.geste} href="#/achats" aria-label={`Voir dans tes achats, ${nom}`}>Voir dans tes achats</a>
              </div>
            </li>
          );
        })}
        {absentes.length > EN_VUE && <li className={s.suite}><a href="#/achats">et {absentes.length - EN_VUE} autre{absentes.length > EN_VUE + 1 ? 's' : ''}, dans tes achats</a></li>}
      </ul>
    </section>
  );
}
