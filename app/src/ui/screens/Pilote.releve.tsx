import { useMemo } from 'react';
import { fournisseurDepuisLibelle } from '../../state/selecteurs.achats.suivi';
import { useFaits } from '../../state/store';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { eurExact } from '../format';
import { questionsDuReleve, somme } from '../questionsDuReleve';
import { Etat, Porte } from './Pilote.pieces';
import st from './Pilote.corps.module.css';
import r from './Pilote.releve.module.css';

const EN_VUE = 3;
const REPONDRE = '#/tresorerie/questions';

/**
 * « À trancher sur ton relevé », dans « À faire » : les lignes que FREEL n'a pas su rapprocher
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
  if (court) {
    return (
      <Porte nom={<Etat ton="attention">À trancher</Etat>} href={REPONDRE} geste="Répondre"
        note={`${n} question${n > 1 ? 's' : ''} sur ton relevé · ${premiere.question.replace(/ \?$/u, '\u00a0?')}`} />
    );
  }
  return (
    <div role="group" aria-label="À trancher sur ton relevé">
      <div className={st.groupe}>
        <h3 className={st.titreGroupe}><Etat ton="attention">À trancher sur ton relevé</Etat> <span>{n}</span></h3>
        <Info libelle="Comprendre : À trancher sur ton relevé">
          FREEL n’a pas assez de signes pour ranger ces lignes à ta place, le reste est rapproché. Tu réponds dans Trésorerie, et elles quittent cette liste.
        </Info>
        <a className={st.geste} href={REPONDRE}>Répondre<span aria-hidden="true">&nbsp;›</span></a>
      </div>
      <ul className={r.lignes}>
        {questions.slice(0, EN_VUE).map(({ ligne: { mouvement: m }, groupe, question }) => {
          // Une question sur plusieurs lignes dit leur total, sinon elle semble n'en porter qu'une.
          const montant = groupe === null ? m.montant : somme(groupe.lignes);
          return <li key={m.id}>
            <span>{fournisseurDepuisLibelle(m.libelle) || 'Sans libellé'} <small>{question}</small></span>{' '}
            <b><Montant>{`${montant > 0 ? '+' : ''}${eurExact(montant)}`}</Montant></b>
          </li>;
        })}
        {n > EN_VUE && <li className={r.suite}>et {n - EN_VUE} autre{n > EN_VUE + 1 ? 's' : ''}</li>}
      </ul>
    </div>
  );
}
