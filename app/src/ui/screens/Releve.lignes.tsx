import { useMemo, useState } from 'react';
import { ignorerMouvement, marquerSansContrepartie, rapprocherMouvement } from '../../state/ecritures.achats';
import { annulerClassement } from '../../state/ecritures.classement';
import type { EtatAchats } from '../../state/selecteurs.achats';
import { lecteurDeLignes } from '../../state/selecteurs.classement';
import { ecrituresRapprochables } from '../../state/selecteurs.rapprochement';
import type { Faits } from '../../state/schema';
import type { EcritureRapprochable, MouvementBancaire } from '../../domain/calculs/banque';
import { classeeSeule, estATraiter } from '../../domain/calculs/banque.etat';
import { partsDuVirement } from '../../domain/calculs/banque.virement';
import { LIBELLE_NATURE_MOUVEMENT, type MouvementDuCompte } from '../../domain/calculs/mouvementsCompte';
import type { Mois } from '../../domain/types';
import { libelleDuCompte } from '../../domain/calculs/comptes';
import { echeanceDite } from '../components/AvertirEcheance';
import { Montant } from '../components/Montant';
import { UnEtatALaFois } from '../components/UnEtatALaFois';
import { PartImpotDite, VirementAvecImpot } from '../components/VirementAvecImpot';
import { eur, eurExact } from '../format';
import { Ligne, LigneQuiAttend, Retirer, ecritureDite } from './Releve.question';
import { moisSeul } from './Tresorerie.lecture';
import styles from './Releve.module.css';

const majuscule = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);
const n = (x: number, un: string, plusieurs = `${un}s`): string => `${x} ${x > 1 ? plusieurs : un}`;

/**
 * Les lignes du relevé, rangées par ce qu'elles demandent : celles qui
 * t'attendent, de toutes les années — une question d'hier ne se perd pas parce
 * qu'on regarde 2026 —, puis celles qui sont réglées, mois par mois, dans
 * l'année choisie, avec ce que tu as noté à la main.
 */
export function LignesDuReleve({ faits, etat, an, toutes, depart }: {
  readonly faits: Faits; readonly etat: EtatAchats; readonly an: number;
  /** Aucun compte choisi : un mouvement noté à la main n'en a pas. */
  readonly toutes: boolean;
  /** La liste montrée à l'arrivée ; sinon, ce qui attend une réponse. */
  readonly depart?: 'reglees' | undefined;
}) {
  /* Une ligne à laquelle on vient de répondre reste à sa place : partie dans
     l'autre liste, il faudrait l'y chercher pour reprendre un clic malheureux. */
  const [repondues, setRepondues] = useState<ReadonlySet<string>>(new Set());
  const [retenu, setRetenu] = useState<string | null>(null);
  const lire = useMemo(() => lecteurDeLignes(faits), [faits]);
  const ecritures = useMemo(() => new Map(ecrituresRapprochables(faits).map((e) => [e.id, e])), [faits]);

  const repondre = (id: string, suite: string | null = null): void => {
    setRepondues((s) => new Set([...s, id]));
    setRetenu(suite);
  };
  const ecritureDe = (m: MouvementBancaire) => ({
    ecriture: m.rapprocheAvec === null ? null : ecritures.get(m.rapprocheAvec) ?? null,
    numero: faits.recettes.find((r) => r.id === m.rapprocheAvec)?.numero ?? ''
  });
  /* Le compte se dit quand il distingue : répété sur trente-sept lignes du même
     compte, il poussait la réponse à la ligne. */
  const plusieurs = useMemo(() => toutes && new Set(faits.mouvementsBancaires.map((m) => m.compteId)).size > 1, [toutes, faits]);
  const compteDe = (m: MouvementBancaire): string | null =>
    (plusieurs ? libelleDuCompte(faits.comptes, m.compteId) ?? 'Non précisé' : null);

  /* Une ligne classée qui a le montant d'une échéance compte peut-être deux
     fois : elle demande une réponse, pas un repli. */
  const enHaut = etat.mouvements.filter((m) =>
    estATraiter(m) || repondues.has(m.id) || (!classeeSeule(m) && etat.echeancesEnFace.has(m.id)));
  const enTete = new Set(enHaut.map((m) => m.id));
  const reglees = etat.mouvements.filter((m) => !enTete.has(m.id) && m.date.startsWith(String(an)));
  const notes = toutes ? faits.mouvementsDuCompte.filter((m) => m.date.startsWith(String(an))) : [];

  const tranchee = (m: MouvementBancaire) => (
    <LigneClassee key={m.id} mouvement={m} {...ecritureDe(m)} echeance={etat.echeancesEnFace.get(m.id) ?? null} compte={compteDe(m)}
      prendreLeFocus={repondues.has(m.id)} onRepondu={() => repondre(m.id)} />
  );
  const seule = (m: MouvementBancaire) => (
    <LigneSeule key={m.id} mouvement={m} {...ecritureDe(m)}
      compte={compteDe(m)} onAnnule={() => { annulerClassement(m.id); repondre(m.id); }} />
  );

  const lignes = [
    ...reglees.map((m) => ({ date: m.date, cle: m.id, rendu: classeeSeule(m) ? seule(m) : tranchee(m) })),
    ...notes.map((m) => ({ date: m.date, cle: m.id, rendu: <LigneNotee key={m.id} mouvement={m} /> }))
  ].sort((a, b) => b.date.localeCompare(a.date));
  const mois = [...new Set(lignes.map((l) => l.date.slice(0, 7) as Mois))];
  const attente = etat.mouvements.filter(estATraiter);
  const vide = etat.mouvements.length === 0 && faits.mouvementsDuCompte.length === 0;

  return (
    <>
      <UnEtatALaFois libelle="Lignes du relevé par état" depart={depart} etats={[
        ...(enHaut.length === 0 ? [] : [{
          id: 'questions', titre: 'À toi de dire', signe: 'question' as const,
          sous: attente.length === 0 ? 'tu as répondu à tout' : n(attente.length, 'question'),
          montant: <Montant>{eurExact(attente.reduce((s, m) => s + Math.abs(m.montant), 0))}</Montant>,
          contenu: (
            <ul className={styles.liste}>
              {enHaut.map((m) => (estATraiter(m)
                ? <LigneQuiAttend key={m.id} ligne={lire(m)} echeance={etat.echeancesEnFace.get(m.id) ?? null}
                  compte={compteDe(m)} onRepondu={(suite) => repondre(m.id, suite)} />
                : tranchee(m)))}
            </ul>
          )
        }]),
        ...(vide ? [] : [{
          id: 'reglees', titre: 'C’est rapproché', signe: 'fait' as const, montant: <>{lignes.length} <small>{lignes.length > 1 ? 'lignes' : 'ligne'}</small></>,
          sous: lignes.length === 0 ? `rien en ${an}` : compteRendu(reglees, notes.length),
          contenu: mois.map((m) => (
            <section key={m} aria-label={`${moisSeul(m)} ${an}`}>
              <h4 className={styles.moisTitre}>{majuscule(moisSeul(m))}</h4>
              <ul className={styles.liste}>{lignes.filter((l) => l.date.startsWith(m)).map((l) => l.rendu)}</ul>
            </section>
          ))
        }])
      ]} />
      <p role="status" className={styles.note}>
        {retenu ?? ''}
      </p>
    </>
  );
}

/** « 26 à une pièce, 11 versements, 0 classé seul » : chaque ligne une fois, et ce qui est écarté se dit. */
function compteRendu(reglees: readonly MouvementBancaire[], notes: number): string {
  const seules = reglees.filter(classeeSeule).length;
  const mien = reglees.filter((m) => !classeeSeule(m));
  const pieces = mien.filter((m) => m.rapprocheAvec !== null).length;
  const versements = mien.filter((m) => m.rapprocheAvec === null && m.sansContrepartie === 'remuneration').length;
  const ignorees = mien.filter((m) => m.rapprocheAvec === null && m.ignoree).length;
  const sans = mien.length - pieces - versements - ignorees;
  return [
    `${pieces} à une pièce`, n(versements, 'versement'), n(seules, 'classé seul', 'classés seuls'),
    ...(sans > 0 ? [`${sans} sans contrepartie`] : []), ...(ignorees > 0 ? [n(ignorees, 'ignorée')] : []), ...(notes > 0 ? [`${notes} noté${notes > 1 ? 's' : ''} par toi`] : [])
  ].join(', ');
}

/** Ce que tu as noté sans relevé : il compte dans ton solde, donc il se lit ici ; « Noter un mouvement » le corrige. */
function LigneNotee({ mouvement: m }: { readonly mouvement: MouvementDuCompte }) {
  return (
    <li className={styles.mouvement}>
      <span className={styles.jour}>{`${m.date.slice(8, 10)}/${m.date.slice(5, 7)}`}</span>
      <span className={styles.quoi}><b>{m.libelle || LIBELLE_NATURE_MOUVEMENT[m.nature]}</b><small>noté par toi</small></span>
      <span className={`${styles.ligneMontant} ${m.montant < 0 ? styles.debit : styles.credit}`}><Montant>{`${m.montant > 0 ? '+' : ''}${eurExact(m.montant)}`}</Montant></span>
    </li>
  );
}

function LigneSeule({ mouvement: m, ecriture, numero, compte, onAnnule }: {
  readonly mouvement: MouvementBancaire;
  readonly ecriture: EcritureRapprochable | null;
  /** Le numéro de la facture encaissée, vide sinon. */
  readonly numero: string;
  readonly compte: string | null;
  readonly onAnnule: () => void;
}) {
  const titre = ecriture === null
    ? m.ignoree ? 'Ignorée — ne compte pas dans ton solde' : 'Sans contrepartie'
    : ecritureDite(m, ecriture, numero);
  const signes = ecriture?.nature === 'echeance' ? 'montant et date de l’échéance'
    : ecriture?.nature === 'recette' ? 'montant TTC et date exacts' : 'montant et règle que tu as posée';
  return (
    <Ligne mouvement={m} titre={<><span className={styles.accent}>✓ classée seule</span> · {titre}</>} details={[signes]} compte={compte}
      gestes={(
        <button type="button" className={styles.lien} aria-label={`Annuler le classement de ${m.libelle || 'cette ligne'}`} onClick={onAnnule}>
          Annuler
        </button>
      )} />
  );
}

/** Une ligne que tu as tranchée : ce que tu en as dit, et de quoi le reprendre. */
function LigneClassee({ mouvement: m, ecriture, numero, echeance, compte, prendreLeFocus, onRepondu }: {
  readonly mouvement: MouvementBancaire;
  readonly ecriture: EcritureRapprochable | null;
  readonly numero: string;
  /** L'échéance que ce débit règle probablement : voir `echeanceDuDebit`. */
  readonly echeance: EcritureRapprochable | null;
  readonly compte: string | null;
  /** On vient d'y répondre : le bouton touché a disparu, le focus va à celui qui reprend. */
  readonly prendreLeFocus: boolean;
  readonly onRepondu: () => void;
}) {
  const [avecImpot, setAvecImpot] = useState(false);
  const [depliee, setDepliee] = useState(prendreLeFocus || echeance !== null);
  const versement = m.sansContrepartie === 'remuneration';
  const titre = m.rapprocheAvec !== null ? (ecriture === null ? 'Rapprochée' : ecritureDite(m, ecriture, numero))
    : versement
      ? m.impot == null ? 'Versé à toi'
        : <>Pour toi <Montant>{eur(partsDuVirement(m).pourToi)}</Montant>, et <PartImpotDite part={m.impot} /></>
      : m.ignoree ? 'Ignorée — ne compte pas dans ton solde' : 'Sans contrepartie';
  const reprendre = (): void => {
    onRepondu();
    if (m.rapprocheAvec !== null) rapprocherMouvement(m.id, null);
    else if (m.ignoree) ignorerMouvement(m.id, false);
    else marquerSansContrepartie(m.id, null);
  };
  return (
    <Ligne mouvement={m} titre={titre} details={[]} compte={compte} depliee={depliee} onDeplier={() => setDepliee(!depliee)}
      gestes={depliee && (
        <>
          {versement && m.montant < 0 && !avecImpot && (
            <button type="button" className={styles.aussi} onClick={() => setAvecImpot(true)}>
              {m.impot == null ? 'Il comprend de l’impôt' : 'Changer la part d’impôt'}
            </button>
          )}
          <button type="button" className={styles.lien} autoFocus={prendreLeFocus} onClick={reprendre}>{m.rapprocheAvec !== null ? 'Défaire' : 'Reprendre'}</button>
        </>
      )}
      suite={!depliee ? null : avecImpot
        ? <VirementAvecImpot mouvement={m} onFini={() => setAvecImpot(false)} />
        : (
          <>
            {/* Les lignes classées avant que les échéances soient proposées :
                rien d'autre ne dit qu'elles comptent en double. */}
            {echeance !== null && (
              <p className={styles.etat}>
                Même montant qu’une échéance ({echeanceDite(echeance)}). Si c’est elle, elle compte deux
                fois&nbsp;: reprends la ligne pour l’y rattacher.
              </p>
            )}
            <Retirer mouvement={m} />
          </>
        )} />
  );
}

