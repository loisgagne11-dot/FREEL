import { useMemo } from 'react';
import { fournisseurDepuisLibelle } from '../../state/selecteurs.achats.suivi';
import { useFaits } from '../../state/store';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { eurExact } from '../format';
import { questionsDuReleve } from '../questionsDuReleve';
import { Etat } from './Pilote.pieces';
import st from './Pilote.corps.module.css';
import r from './Pilote.releve.module.css';

const EN_VUE = 3;
const REPONDRE = '#/tresorerie/questions';

/**
 * « Ton relevé », dans « À faire » : les lignes que FREEL n'a pas su rapprocher
 * seul (planche `pilote-releve-a-trancher.html`, demande du 22/12).
 *
 * On ne répond pas ici : la question, la réponse probable et ses règles vivent au
 * relevé, et le propriétaire refuse qu'un écran en redise un autre.
 */
export function GroupeDuReleve({ court }: { readonly court: boolean }) {
  const faits = useFaits((e) => e.faits);
  const questions = useMemo(() => questionsDuReleve(faits), [faits]);
  const premiere = questions[0];
  if (premiere === undefined) return null;
  const n = questions.length;
  const nombre = <Etat ton="attention">{n} question{n > 1 ? 's' : ''}</Etat>;
  if (court) {
    return (
      <a className={st.court} href={REPONDRE}>
        <span>Ton relevé<small>{nombre} · {premiere.question}{n > 1 && ` et ${n - 1} autre${n > 2 ? 's' : ''}`}</small></span>{' '}
        <b>Répondre</b><i aria-hidden="true">›</i>
      </a>
    );
  }
  return (
    <div className={r.groupe} role="group" aria-label="Ton relevé">
      <div className={r.tete}>
        <div className={st.sujetTexte}>
          <div className={st.sujetTitre}>
            <span>Ton relevé</span>
            <Info libelle="Comprendre : Ton relevé">
              FREEL n’a pas assez de signes pour ranger ces lignes à ta place. Tu réponds dans Trésorerie, et elles quittent cette liste.
            </Info>
          </div>
          <span className={st.sujetEtat}>{nombre} · le reste est rapproché</span>
        </div>
        <a className={st.geste} href={REPONDRE}>Répondre</a>
      </div>
      <ul className={r.lignes}>
        {questions.slice(0, EN_VUE).map(({ ligne: { mouvement: m }, question }) => (
          <li key={m.id}>
            <span>{fournisseurDepuisLibelle(m.libelle) || 'Sans libellé'} <small>{question}</small></span>{' '}
            <b><Montant>{`${m.montant > 0 ? '+' : ''}${eurExact(m.montant)}`}</Montant></b>
          </li>
        ))}
        {n > EN_VUE && <li className={r.suite}>et {n - EN_VUE} autre{n > EN_VUE + 1 ? 's' : ''}</li>}
      </ul>
    </div>
  );
}
