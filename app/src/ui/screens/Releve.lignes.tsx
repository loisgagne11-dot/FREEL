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
import { libelleDuCompte } from '../../domain/calculs/comptes';
import { echeanceDite } from '../components/AvertirEcheance';
import { Montant } from '../components/Montant';
import { PartImpotDite, VirementAvecImpot } from '../components/VirementAvecImpot';
import { eur } from '../format';
import { Ligne, LigneQuiAttend, Retirer, ecritureDite } from './Releve.question';
import styles from './Releve.module.css';

/** Au-delà, les lignes classées seules plus anciennes se replient. */
const RECENTES = 8;

/**
 * Les lignes du relevé, rangées par ce qu'elles demandent (planche
 * `mouvements.html`, 1) : celles qui t'attendent, celles que FREEL a classées
 * seul — visibles, et annulables d'un geste —, puis celles que tu as déjà
 * tranchées, repliées.
 */
export function LignesDuReleve({ faits, etat }: { readonly faits: Faits; readonly etat: EtatAchats }) {
  /* Une ligne à laquelle on vient de répondre reste à sa place : partie dans le
     repli du bas, il faudrait l'y chercher pour reprendre un clic malheureux. */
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
  const compteDe = (m: MouvementBancaire): string | null =>
    (faits.comptes.length === 0 ? null : libelleDuCompte(faits.comptes, m.compteId) ?? 'Non précisé');

  /* Une ligne classée qui a le montant d'une échéance compte peut-être deux
     fois : elle demande une réponse, pas un repli. */
  const enHaut = etat.mouvements.filter((m) =>
    estATraiter(m) || repondues.has(m.id) || (!classeeSeule(m) && etat.echeancesEnFace.has(m.id)));
  const seules = etat.mouvements.filter((m) => classeeSeule(m) && !repondues.has(m.id));
  const places = new Set([...enHaut, ...seules].map((m) => m.id));
  const deja = etat.mouvements.filter((m) => !places.has(m.id));

  const tranchee = (m: MouvementBancaire) => (
    <LigneClassee key={m.id} mouvement={m} {...ecritureDe(m)} echeance={etat.echeancesEnFace.get(m.id) ?? null} compte={compteDe(m)}
      prendreLeFocus={repondues.has(m.id)} onRepondu={() => repondre(m.id)} />
  );
  const seule = (m: MouvementBancaire) => (
    <LigneSeule key={m.id} mouvement={m} {...ecritureDe(m)}
      compte={compteDe(m)} onAnnule={() => { annulerClassement(m.id); repondre(m.id); }} />
  );

  return (
    <>
      {enHaut.length > 0 && (
        <section aria-label="À toi de dire">
          <p className={styles.groupe}><span className={styles.pastilleAttend}>à toi de dire</span></p>
          <ul className={styles.liste}>
            {enHaut.map((m) => (estATraiter(m)
              ? <LigneQuiAttend key={m.id} ligne={lire(m)} echeance={etat.echeancesEnFace.get(m.id) ?? null}
                compte={compteDe(m)} onRepondu={(suite) => repondre(m.id, suite)} />
              : tranchee(m)))}
          </ul>
        </section>
      )}
      <p role="status" className={styles.note}>
        {retenu ?? (enHaut.some(estATraiter)
          ? 'Ta réponse devient une règle quand le même libellé revient au même montant. Tes règles se relisent et s’effacent dans Réglages, Trésorerie & versements.'
          : '')}
      </p>

      {seules.length > 0 && (
        <section aria-label="Classées seules">
          <p className={styles.groupe}><span className={styles.pastilleSure}>✓ classées seules</span></p>
          <ul className={styles.liste}>{seules.slice(0, RECENTES).map(seule)}</ul>
          {seules.length > RECENTES && (
            <details className={styles.repli}>
              <summary>Les {seules.length - RECENTES} précédentes</summary>
              <ul className={styles.liste}>{seules.slice(RECENTES).map(seule)}</ul>
            </details>
          )}
          <p className={styles.note}>
            « Sûre » veut dire deux signes à la fois&nbsp;: le montant au centime, et la date de
            l’échéance ou une règle que tu as posée. Un seul signe&nbsp;: FREEL te demande.
          </p>
        </section>
      )}

      {deja.length > 0 && (
        <details className={styles.repli}>
          <summary>{deja.length} déjà classée{deja.length > 1 ? 's' : ''} par toi</summary>
          <ul className={styles.liste}>{deja.map(tranchee)}</ul>
        </details>
      )}
    </>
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
    <Ligne mouvement={m} titre={titre} details={[signes]} compte={compte}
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
  const versement = m.sansContrepartie === 'remuneration';
  const titre = m.rapprocheAvec !== null ? (ecriture === null ? 'Rapprochée' : ecritureDite(m, ecriture, numero))
    : versement
      ? m.impot == null ? 'Rémunération versée'
        : <>Pour toi <Montant>{eur(partsDuVirement(m).pourToi)}</Montant>, et <PartImpotDite part={m.impot} /></>
      : m.ignoree ? 'Ignorée — ne compte pas dans ton solde' : 'Sans contrepartie';
  const reprendre = (): void => {
    onRepondu();
    if (m.rapprocheAvec !== null) rapprocherMouvement(m.id, null);
    else if (m.ignoree) ignorerMouvement(m.id, false);
    else marquerSansContrepartie(m.id, null);
  };
  return (
    <Ligne mouvement={m} titre={titre} details={[]} compte={compte}
      gestes={(
        <>
          {versement && m.montant < 0 && !avecImpot && (
            <button type="button" className={styles.aussi} onClick={() => setAvecImpot(true)}>
              {m.impot == null ? 'Il comprend de l’impôt' : 'Changer la part d’impôt'}
            </button>
          )}
          <button type="button" className={styles.lien} autoFocus={prendreLeFocus} onClick={reprendre}>{m.rapprocheAvec !== null ? 'Défaire' : 'Reprendre'}</button>
        </>
      )}
      suite={avecImpot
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

