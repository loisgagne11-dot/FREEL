import { useMemo, useState } from 'react';
import { enregistrerLesRangees } from '../../state/ecritures.rangement';
import { fournisseurDepuisLibelle } from '../../state/selecteurs.achats.suivi';
import { dateDuJour } from '../../state/selecteurs';
import { useFaits } from '../../state/store';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { eurExact } from '../format';
import { type FactureTrouvee, facturesTrouvees, somme, vueDesQuestions } from '../questionsDuReleve';
import { Etat, Porte, leJour } from './Pilote.pieces';
import st from './Pilote.corps.module.css';
import r from './Pilote.releve.module.css';

const EN_VUE = 3;
const REPONDRE = '#/tresorerie/questions';
const n = (x: number, un: string, plusieurs = `${un}s`): string => `${x} ${x > 1 ? plusieurs : un}`;

/**
 * Ce que le relevé apporte à « À faire » : les factures qu'il montre payées, à
 * confirmer d'un clic (demande du 23/12), puis les lignes que FREEL n'a pas su
 * ranger (planche `pilote-releve-a-trancher.html`) et celles qui attendent
 * leur rapprochement.
 *
 * Seules les factures se confirment d'ici : le reste se lit au relevé avant
 * d'être écrit, et le propriétaire refuse qu'un écran en redise un autre.
 */
export function GroupeDuReleve({ court }: { readonly court: boolean }) {
  const faits = useFaits((e) => e.faits);
  const { nombre, questions, rangees } = useMemo(() => vueDesQuestions(faits, new Date(), EN_VUE), [faits]);
  const factures = useMemo(() => facturesTrouvees(faits, rangees), [faits, rangees]);
  const [fait, setFait] = useState<string | null>(null);
  const marquer = (f: FactureTrouvee): void => {
    const { refus } = enregistrerLesRangees(new Set([f.mouvementId]));
    setFait(refus[0] ?? `${f.titre} marquée${f.plusieurs ? 's' : ''} payée${f.plusieurs ? 's' : ''}. Ça se défait dans ton relevé.`);
  };
  const aEcrire = rangees.filter((x) => !x.ecritures.some((e) => e.nature === 'recette' && e.aPayer === true)).length;
  const premiere = questions[0];
  const payees = (factures.length > 0 || fait !== null) && (
    <div role="group" aria-label="Payées d’après ton relevé">
      {factures.length > 0 && (
        <>
          <h3 className={`${st.groupe} ${st.titreGroupe}`}><Etat ton="bon">Payée{factures.length > 1 ? 's' : ''} d’après ton relevé</Etat> <span>{factures.length}</span></h3>
          <ul className={`${r.lignes} ${r.factures}`}>
            {factures.slice(0, EN_VUE).map((f) => (
              <li key={f.mouvementId}>
                <span>{f.titre} <small>{f.client}, reçu le {leJour(f.le, dateDuJour())}, <Montant>{eurExact(f.montant)}</Montant> TTC</small></span>{' '}
                <button type="button" className={r.marquer} aria-label={`Marquer payée${f.plusieurs ? 's' : ''}, ${f.titre}`} onClick={() => marquer(f)}>Marquer payée{f.plusieurs ? 's' : ''}</button>
              </li>
            ))}
            {factures.length > EN_VUE && <li className={r.suite}><a href={REPONDRE}>et {n(factures.length - EN_VUE, 'autre')}</a></li>}
          </ul>
        </>
      )}
      <p role="status" className={r.fait}>{fait ?? ''}</p>
    </div>
  );
  if (court) {
    return (
      <>
        {payees}
        {(nombre > 0 || aEcrire > 0) && (
          <Porte nom={<Etat ton="attention">{nombre > 0 ? 'À trancher' : 'Ton relevé'}</Etat>} href={REPONDRE} geste={nombre > 0 ? 'Répondre' : 'Rapprocher'}
            note={[
              ...(premiere === undefined ? [] : [`${n(nombre, 'question')} sur ton relevé · ${premiere.question.replace(/ \?$/u, '\u00a0?')}`]),
              ...(aEcrire > 0 ? [n(aEcrire, 'ligne reconnue, à rapprocher', 'lignes reconnues, à rapprocher')] : [])
            ].join(' · ')} />
        )}
      </>
    );
  }
  return (
    <>
      {payees}
      {nombre > 0 && (
        <div role="group" aria-label="À trancher sur ton relevé">
          <div className={st.groupe}>
            <h3 className={st.titreGroupe}><Etat ton="attention">À trancher sur ton relevé</Etat> <span>{nombre}</span></h3>
            <Info libelle="Comprendre : À trancher sur ton relevé">
              FREEL n’a pas assez de signes pour ranger ces lignes à ta place. Tu réponds dans Trésorerie, et elles quittent cette liste.
            </Info>
            <a className={st.geste} href={REPONDRE}>Répondre<span aria-hidden="true">&nbsp;›</span></a>
          </div>
          <ul className={r.lignes}>
            {questions.map(({ ligne: { mouvement: m }, groupe, question }) => {
              // Une question sur plusieurs lignes dit leur total, sinon elle semble n'en porter qu'une.
              const montant = groupe === null ? m.montant : somme(groupe.lignes);
              return <li key={m.id}>
                <span>{fournisseurDepuisLibelle(m.libelle) || 'Sans libellé'} <small>{question}</small></span>{' '}
                <b><Montant>{`${montant > 0 ? '+' : ''}${eurExact(montant)}`}</Montant></b>
              </li>;
            })}
            {nombre > EN_VUE && <li className={r.suite}>et {n(nombre - EN_VUE, 'autre')}</li>}
          </ul>
        </div>
      )}
      {aEcrire > 0 && (
        <div className={st.groupe} role="group" aria-label="Reconnues, à rapprocher">
          <h3 className={st.titreGroupe}><Etat ton="attention">{n(aEcrire, 'ligne reconnue, à rapprocher', 'lignes reconnues, à rapprocher')}</Etat></h3>
          <a className={st.geste} href={REPONDRE}>Rapprocher<span aria-hidden="true">&nbsp;›</span></a>
        </div>
      )}
    </>
  );
}
