import { useMemo, useState } from 'react';
import { ignorerMouvement, marquerSansContrepartie, rapprocherMouvement } from '../../state/ecritures.achats';
import { annulerClassement } from '../../state/ecritures.classement';
import { defaireRegroupement } from '../../state/ecritures.regroupements';
import type { EtatAchats } from '../../state/selecteurs.achats';
import { attendus } from '../../state/selecteurs.attendus';
import type { Faits } from '../../state/schema';
import type { EcritureRapprochable, MouvementBancaire } from '../../domain/calculs/banque';
import { classeeSeule, estATraiter } from '../../domain/calculs/banque.etat';
import { LIBELLE_NATURE_MOUVEMENT, type MouvementDuCompte } from '../../domain/calculs/mouvementsCompte';
import type { Mois } from '../../domain/types';
import { libelleDuCompte } from '../../domain/calculs/comptes';
import { echeanceDite } from '../components/AvertirEcheance';
import { Montant } from '../components/Montant';
import { UnEtatALaFois } from '../components/UnEtatALaFois';
import { VirementAvecImpot } from '../components/VirementAvecImpot';
import { eurExact } from '../format';
import { type LigneReglee, lignesReglees } from '../lignesReglees';
import { vueDesQuestions } from '../questionsDuReleve';
import { Attendus } from './Releve.attendus';
import { Ligne, LigneQuiAttend, Retirer } from './Releve.question';
import { moisSeul } from './Tresorerie.lecture';
import styles from './Releve.module.css';

const majuscule = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);
/** Du plus grand au plus petit, répondue ou non : la ligne ne saute pas sous le doigt. */
const poids = (l: readonly MouvementBancaire[]): number => l.reduce((s, m) => s + Math.abs(m.montant), 0);
const n = (x: number, un: string, plusieurs = `${un}s`): string => `${x} ${x > 1 ? plusieurs : un}`;

/**
 * Le relevé en trois temps (décision 63) : ce qui t'attend, de toutes les
 * années — une question d'hier ne se perd pas parce qu'on regarde 2026 —, ce
 * que FREEL attend encore de voir passer, et ce qui est réglé, mois par mois,
 * dans l'année choisie, avec ce que tu as noté à la main.
 */
export function LignesDuReleve({ faits, etat, an, toutes, depart }: {
  readonly faits: Faits; readonly etat: EtatAchats; readonly an: number;
  /** Aucun compte choisi : un mouvement noté à la main n'en a pas. */
  readonly toutes: boolean;
  /** La liste montrée à l'arrivée ; sinon, ce qui attend une réponse. */
  readonly depart?: 'reglees' | 'attendus' | undefined;
}) {
  /* Une ligne à laquelle on vient de répondre reste à sa place : partie dans
     l'autre liste, il faudrait l'y chercher pour reprendre un clic malheureux. */
  const [repondues, setRepondues] = useState<ReadonlySet<string>>(new Set());
  const [retenu, setRetenu] = useState<string | null>(null);
  const duCompte = useMemo(() => new Set(etat.mouvements.map((m) => m.id)), [etat]);
  /* Les propositions se cherchent sur tout le relevé, puis se montrent si le
     compte choisi en porte une ligne : deux virements partis de deux comptes
     paient ensemble la même échéance. */
  const questions = useMemo(() => vueDesQuestions(faits).questions
    .filter((q) => (q.groupe?.lignes ?? [q.ligne.mouvement]).some((m) => duCompte.has(m.id))), [faits, duCompte]);
  const attente = useMemo(() => attendus(faits).length, [faits]);

  const repondre = (ids: readonly string[], suite: string | null = null): void => {
    setRepondues((s) => new Set([...s, ...ids]));
    setRetenu(suite);
  };
  /* Le compte se dit quand il distingue : répété sur trente-sept lignes du même
     compte, il poussait la réponse à la ligne. */
  const plusieurs = useMemo(() => toutes && new Set(faits.mouvementsBancaires.map((m) => m.compteId)).size > 1, [toutes, faits]);
  const compteDe = (m: MouvementBancaire | undefined): string | null =>
    (plusieurs && m !== undefined ? libelleDuCompte(faits.comptes, m.compteId) ?? 'Non précisé' : null);

  /* Une ligne classée qui a le montant d'une échéance compte peut-être deux
     fois : elle demande une réponse, pas un repli. */
  const enHaut = new Set(etat.mouvements.filter((m) => !estATraiter(m)
    && (repondues.has(m.id) || (!classeeSeule(m) && etat.echeancesEnFace.has(m.id)))).map((m) => m.id));
  const reglees = useMemo(() => lignesReglees(faits, etat.mouvements.filter((m) => !estATraiter(m)), toutes), [faits, etat, toutes]);
  const estEnHaut = (r: LigneReglee): boolean => r.lignes.some((m) => enHaut.has(m.id));
  const enTete = reglees.filter(estEnHaut);
  const lAnnee = reglees.filter((r) => !estEnHaut(r) && r.date.startsWith(String(an)));
  const notes = toutes ? faits.mouvementsDuCompte.filter((m) => m.date.startsWith(String(an))) : [];

  const tranchee = (r: LigneReglee) => (
    <LigneTranchee key={r.cle} ligne={r} echeance={r.lignes.map((m) => etat.echeancesEnFace.get(m.id)).find((e) => e !== undefined) ?? null}
      compte={compteDe(r.lignes[0])} prendreLeFocus={r.lignes.some((m) => repondues.has(m.id))}
      onRepondu={() => repondre(r.lignes.map((m) => m.id))} onRefus={setRetenu} />
  );
  const lignes = [
    ...lAnnee.map((r) => ({ date: r.date, combien: Math.max(1, r.lignes.length), rendu: tranchee(r) })),
    ...notes.map((m) => ({ date: m.date, combien: 1, rendu: <LigneNotee key={m.id} mouvement={m} /> }))
  ].sort((a, b) => b.date.localeCompare(a.date));
  const nombre = lignes.reduce((s, l) => s + l.combien, 0);
  const mois = [...new Set(lignes.map((l) => l.date.slice(0, 7) as Mois))];
  const vide = etat.mouvements.length === 0 && faits.mouvementsDuCompte.length === 0;
  const aExpliquer = questions.reduce((s, q) => s + poids(q.groupe?.lignes ?? [q.ligne.mouvement]), 0);

  return (
    <>
      <UnEtatALaFois serre libelle="Lignes du relevé par état" depart={depart ?? (questions.length === 0 && enTete.length === 0 && nombre > 0 ? 'reglees' : undefined)} etats={[
        ...(questions.length === 0 && enTete.length === 0 ? [] : [{
          id: 'questions', titre: 'À toi de dire', signe: 'question' as const, montant: questions.length,
          sous: questions.length === 0 ? 'Tu as répondu à tout.' : <>{n(questions.length, 'question')}, <Montant>{eurExact(aExpliquer)}</Montant> à expliquer</>,
          contenu: (
            <ul className={styles.liste}>
              {[
                ...questions.map(({ ligne, groupe }) => ({
                  poids: poids(groupe?.lignes ?? [ligne.mouvement]), date: ligne.mouvement.date,
                  rendu: (
                    <LigneQuiAttend key={ligne.mouvement.id} ligne={ligne} groupe={groupe} echeance={groupe === null ? etat.echeancesEnFace.get(ligne.mouvement.id) ?? null : null}
                      compte={compteDe(ligne.mouvement)} onRepondu={(suite) => repondre((groupe?.lignes ?? [ligne.mouvement]).map((m) => m.id), suite)} />
                  )
                })),
                ...enTete.map((r) => ({ poids: poids(r.lignes), date: r.date, rendu: tranchee(r) }))
              ].sort((a, b) => b.poids - a.poids || b.date.localeCompare(a.date)).map((x) => x.rendu)}
            </ul>
          )
        }]),
        ...(attente === 0 && vide ? [] : [{
          id: 'attendus', titre: 'Pas encore passé', signe: 'plus_tard' as const, montant: attente,
          contenu: <Attendus faits={faits} onDit={setRetenu} />
        }]),
        ...(vide ? [] : [{
          id: 'reglees', titre: 'C’est rapproché', signe: 'fait' as const, montant: nombre,
          sous: nombre === 0 ? `Rien en ${an}.` : compteRendu(lAnnee, notes.length),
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

/** « 26 à une pièce, 11 versements, 0 rangé seul » : chaque ligne une fois, et ce qui est écarté se dit. */
function compteRendu(reglees: readonly LigneReglee[], notes: number): string {
  const groupees = reglees.filter((r) => r.groupe !== null).reduce((s, r) => s + Math.max(1, r.lignes.length), 0);
  const lignes = reglees.filter((r) => r.groupe === null).flatMap((r) => r.lignes);
  const seules = lignes.filter(classeeSeule).length;
  const mien = lignes.filter((m) => !classeeSeule(m));
  const pieces = mien.filter((m) => m.rapprocheAvec !== null).length;
  const versements = mien.filter((m) => m.rapprocheAvec === null && m.sansContrepartie === 'remuneration').length;
  const ignorees = mien.filter((m) => m.rapprocheAvec === null && m.ignoree).length;
  const sans = mien.length - pieces - versements - ignorees;
  return [
    `${pieces + groupees} à une pièce`, n(versements, 'versement'), n(seules, 'rangée seule', 'rangées seules'),
    ...(sans > 0 ? [`${sans} sans pièce`] : []), ...(ignorees > 0 ? [`${ignorees} hors activité`] : []), ...(notes > 0 ? [`${notes} noté${notes > 1 ? 's' : ''} par toi`] : [])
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

/** Une ligne réglée, seule ou à plusieurs : ce qu'elle a réglé, et de quoi la reprendre. */
function LigneTranchee({ ligne: r, echeance, compte, prendreLeFocus, onRepondu, onRefus }: {
  readonly ligne: LigneReglee;
  /** L'échéance que ce débit règle probablement : voir `echeanceDuDebit`. */
  readonly echeance: EcritureRapprochable | null;
  readonly compte: string | null;
  /** On vient d'y répondre : le bouton touché a disparu, le focus va à celui qui reprend. */
  readonly prendreLeFocus: boolean;
  readonly onRepondu: () => void;
  readonly onRefus: (motif: string) => void;
}) {
  const m = r.groupe === null ? r.lignes[0] : undefined;
  const seule = m !== undefined && classeeSeule(m);
  const versement = m !== undefined && m.rapprocheAvec === null && m.sansContrepartie === 'remuneration';
  const [avecImpot, setAvecImpot] = useState(false);
  const [depliee, setDepliee] = useState(prendreLeFocus || echeance !== null);
  const reprendre = (): void => {
    const motif = r.groupe !== null ? defaireRegroupement(r.groupe.id)
      : m !== undefined && !seule && m.rapprocheAvec !== null ? rapprocherMouvement(m.id, null) : null;
    if (motif !== null) { onRefus(motif); return; }
    if (seule) annulerClassement(m.id);
    else if (m?.ignoree === true) ignorerMouvement(m.id, false);
    else if (m !== undefined && m.rapprocheAvec === null) marquerSansContrepartie(m.id, null);
    onRepondu();
  };
  const mot = seule ? 'Annuler' : r.groupe !== null || m?.rapprocheAvec != null ? 'Défaire' : 'Reprendre';
  return (
    <Ligne date={r.date} montant={r.montant} titre={r.titre} banque={r.banque} details={r.details} compte={compte}
      depliee={depliee} onDeplier={() => setDepliee(!depliee)}
      gestes={depliee && (
        <>
          {r.sansPiece !== null && <a className={styles.oui} href={`#/achats/piece:${encodeURIComponent(r.sansPiece)}`}>Ajouter la facture</a>}
          {versement && m.montant < 0 && !avecImpot && (
            <button type="button" className={styles.aussi} onClick={() => setAvecImpot(true)}>
              {m.impot == null ? 'Il comprend de l’impôt' : 'Changer la part d’impôt'}
            </button>
          )}
          <button type="button" className={styles.lien} autoFocus={prendreLeFocus} aria-label={`${mot}, ${r.titre}`} onClick={reprendre}>{mot}</button>
        </>
      )}
      suite={!depliee ? null : avecImpot && m !== undefined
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
            {/* À plusieurs, on défait d'abord : retirer un seul des deux virements
                laisserait payées des échéances que l'autre ne couvre plus. */}
            {m !== undefined && <Retirer mouvement={m} />}
          </>
        )} />
  );
}
