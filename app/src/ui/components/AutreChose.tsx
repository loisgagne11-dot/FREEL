import { type ReactNode, useMemo, useState } from 'react';
import type { EcritureRapprochable } from '../../domain/calculs/banque';
import { estATraiter } from '../../domain/calculs/banque.etat';
import { cleDeLibelle } from '../../domain/calculs/banque.regles';
import { marquerSansContrepartie, rapprocherMouvement, retirerMouvement } from '../../state/ecritures.achats';
import { classerSansEcriture, peutDevenirRegle } from '../../state/ecritures.classement';
import { reglerEcheance } from '../../state/ecritures.regroupements';
import { echeancesAttendues } from '../../state/selecteurs.attendus';
import type { LigneATrancher } from '../../state/selecteurs.classement';
import { dateDuJour } from '../../state/selecteurs';
import { useFaits } from '../../state/store';
import { auCentime, dateCourte, eurExact } from '../format';
import { leJour } from '../screens/Pilote.pieces';
import { AutreCompte } from './AutreCompte';
import { AvertirEcheance } from './AvertirEcheance';
import { ConfirmationSurPlace } from './ConfirmationSurPlace';
import { DepenseQuiRevient } from './DepenseQuiRevient';
import { Montant } from './Montant';
import { Sheet } from './Sheet';
import { VirementAvecImpot } from './VirementAvecImpot';
import styles from './feuillesDuReleve.module.css';

export type EtapeDeReponse = 'choix' | 'echeance' | 'moi' | 'impot' | 'autre_compte' | 'revient' | 'suspens';

const TITRES: Readonly<Record<EtapeDeReponse, string>> = {
  choix: 'C’est quoi ?', echeance: 'Quelle échéance ?', moi: 'Un virement pour moi', impot: 'Un virement pour moi',
  autre_compte: 'Payé depuis ton autre compte', revient: 'Une dépense qui revient', suspens: 'Cette échéance ?'
};

/** Une réponse qui devient une règle : on dit laquelle, et ce qu'elle a déjà rangé. */
export const regleRetenue = (libelle: string, montant: number, ou: string, pareilles: number): string | null => (!peutDevenirRegle(libelle) ? null
  : `Retenu : « ${cleDeLibelle(libelle)?.toUpperCase()} » à ${eurExact(Math.abs(montant))} ira seul ${ou}.`
    + (pareilles === 0 ? '' : pareilles === 1 ? ' Une autre ligne en attente l’a suivi.' : ` ${pareilles} autres lignes en attente l’ont suivi.`));

function Reponse({ titre, sous, montant, onChoisir, href }: {
  readonly titre: ReactNode; readonly sous: ReactNode; readonly montant?: ReactNode; readonly onChoisir?: () => void; readonly href?: string;
}) {
  const contenu = (
    <>
      <span><b>{titre}</b>{' '}<small>{sous}</small></span>
      {montant === undefined ? <span /> : <b>{montant}</b>}
      <svg viewBox="0 0 10 16" aria-hidden="true"><path d="M2 2l6 6-6 6" /></svg>
    </>
  );
  return <li>{href !== undefined ? <a className={styles.reponse} href={href}>{contenu}</a>
    : <button type="button" className={styles.reponse} onClick={onChoisir}>{contenu}</button>}</li>;
}

/**
 * « C'est quoi ? » : toutes les réponses possibles à une ligne du relevé, en
 * mots simples (planche `rapprochement.html`, 3).
 *
 * « Sans contrepartie » et « Ignorer » disaient la mécanique, pas le cas : on
 * ne savait lequel prendre pour des frais de banque, et l'un des deux fausse le
 * solde. Chaque réponse dit maintenant ce qui s'est passé, et ce que ça compte.
 */
export function AutreChose({ ligne, echeance, depart = 'choix', virements, prelevements, onRepondu, onFermer }: {
  readonly ligne: LigneATrancher;
  /** Une échéance de même montant : la classer autrement compterait deux fois. */
  readonly echeance: EcritureRapprochable | null;
  readonly depart?: EtapeDeReponse;
  /** Ce que la proposition coche d'avance, dans « Payé depuis ton autre compte ». */
  readonly virements?: readonly string[] | undefined;
  readonly prelevements?: readonly string[] | undefined;
  readonly onRepondu: (suite: string | null) => void;
  readonly onFermer: () => void;
}) {
  const { mouvement: m } = ligne;
  const [etape, setEtape] = useState<EtapeDeReponse>(depart === 'impot' && echeance !== null ? 'suspens' : depart);
  const [refus, setRefus] = useState<string | null>(null);
  /* Le classement demandé, tenu en attente tant qu'on n'a pas répondu de
     l'échéance de même montant. */
  const [enSuspens, setEnSuspens] = useState<{ readonly faire: () => void } | null>(
    () => (depart === 'impot' && echeance !== null ? { faire: () => setEtape('impot') } : null)
  );
  const [cochees] = useState(() => [m.id]);
  const aujourdhui = dateDuJour();
  const debit = m.montant < 0;

  const saufEcheance = (faire: () => void): void => {
    if (echeance === null) { faire(); return; }
    setEnSuspens({ faire });
    setEtape('suspens');
  };
  const tenter = (motif: string | null): void => {
    setRefus(motif);
    if (motif === null) onRepondu(null);
  };
  const toutPourMoi = (): void => { marquerSansContrepartie(m.id, 'remuneration'); onRepondu(null); };
  /** Le formulaire se ferme pareil, enregistré ou annulé : la ligne dit lequel. */
  const impotFini = (): void => {
    const lue = useFaits.getState().faits.mouvementsBancaires.find((x) => x.id === m.id);
    if (lue !== undefined && estATraiter(lue)) onFermer(); else onRepondu(null);
  };
  const dansLeSolde = (): void => saufEcheance(() => onRepondu(regleRetenue(m.libelle, m.montant, 'dans ton solde, sans pièce', classerSansEcriture(m.id, 'autre'))));
  const horsActivite = (): void => onRepondu(regleRetenue(m.libelle, m.montant, 'hors de ton activité', classerSansEcriture(m.id, 'ignorer')));

  const retirer = (
    <div className={styles.retirer}>
      <ConfirmationSurPlace libelle="Retirer cette ligne du relevé" precision={`${m.libelle || 'sans libellé'}, ${dateCourte(m.date)}`}
        classeDeclencheur={styles.discret} libelleConfirmer="Retirer la ligne"
        consequence={<>Cette ligne quittera le relevé. Un nouvel import du même relevé la ramènerait.</>}
        onConfirmer={() => { retirerMouvement(m.id); onRepondu(null); }} />
      <p className={styles.ligneDite}>un doublon, par exemple</p>
    </div>
  );

  return (
    <Sheet ouvert titre={TITRES[etape]} onFermer={onFermer} variante={etape === 'autre_compte' ? 'atelier' : 'panneau'}>
      {/* Une fenêtre déjà remplie par la proposition n'a pas de « retour » : elle ne vient de nulle part. */}
      {etape !== 'choix' && depart === 'choix' && <button type="button" className={styles.retour} onClick={() => { setRefus(null); setEnSuspens(null); setEtape(etape === 'impot' ? 'moi' : 'choix'); }}>‹ Retour</button>}
      {etape !== 'autre_compte' && (
        <p className={styles.ligneDite}>{m.libelle || 'Sans libellé'}, le {leJour(m.date, aujourdhui)}, <Montant>{`${m.montant > 0 ? '+' : ''}${eurExact(m.montant)}`}</Montant></p>
      )}
      {etape === 'choix' && (
        <>
          <ul className={styles.choix}>
            {debit ? (
              <>
                <Reponse titre="Un achat" sous="repas, matériel, logiciel, billet…" href={`#/achats/depense:${encodeURIComponent(m.id)}`} />
                <Reponse titre="Une dépense qui revient" sous="assurance, abonnement" onChoisir={() => setEtape('revient')} />
                <Reponse titre="Une échéance" sous="impôt, URSSAF, TVA, CFE" onChoisir={() => setEtape('echeance')} />
                {/* Sur les DÉBITS seulement : un crédit ne peut pas être un virement qu'on s'est versé. */}
                <Reponse titre="Un virement pour moi" sous="avec ou sans part d’impôt" onChoisir={() => saufEcheance(() => setEtape('moi'))} />
                <Reponse titre="Un virement vers mon autre compte pro" sous="pour payer des prélèvements" onChoisir={() => setEtape('autre_compte')} />
                <Reponse titre="Des frais de banque, un remboursement" sous="compte dans ton solde" onChoisir={dansLeSolde} />
              </>
            ) : (
              <>
                <Reponse titre="Une facture" sous="ouvre tes factures, pour noter le paiement" href="#/factures" />
                <Reponse titre="Un remboursement, un apport" sous="compte dans ton solde, pas dans ton chiffre d’affaires" onChoisir={dansLeSolde} />
              </>
            )}
            <Reponse titre="Rien à voir avec mon activité" sous="ne compte nulle part" onChoisir={horsActivite} />
          </ul>
          {retirer}
        </>
      )}
      {etape === 'echeance' && <Echeances montant={-m.montant} aujourdhui={aujourdhui} onChoisir={(e) => tenter(reglerEcheance(m.id, e))} />}
      {etape === 'moi' && (
        <ul className={styles.choix}>
          <Reponse titre="Tout est pour moi" sous="ta rémunération" onChoisir={toutPourMoi} />
          <Reponse titre="Une part est pour l’impôt" sous="tu dis combien" onChoisir={() => setEtape('impot')} />
        </ul>
      )}
      {etape === 'impot' && <VirementAvecImpot mouvement={m} onFini={impotFini} />}
      {etape === 'autre_compte' && <AutreCompte virements={virements ?? cochees} prelevements={prelevements ?? RIEN} onFini={onRepondu} />}
      {etape === 'revient' && <DepenseQuiRevient ligne={m} onFini={onRepondu} />}
      {etape === 'suspens' && echeance !== null && enSuspens !== null && (
        <AvertirEcheance echeance={echeance} classes={{ cadre: styles.note, gestes: styles.choix, geste: styles.discret }}
          onPointer={() => tenter(rapprocherMouvement(m.id, echeance.id))}
          onQuandMeme={() => { setEnSuspens(null); enSuspens.faire(); }}
          onAnnuler={() => { if (depart !== 'choix') { onFermer(); return; } setEnSuspens(null); setEtape('choix'); }} />
      )}
      {refus !== null && <p role="alert" className={styles.refus}>{refus}</p>}
    </Sheet>
  );
}

const RIEN: readonly string[] = [];

/** Ce qui est à payer, le plus proche du montant débité d'abord : c'est probablement celle-là. */
function Echeances({ montant, aujourdhui, onChoisir }: { readonly montant: number; readonly aujourdhui: string; readonly onChoisir: (id: string) => void }) {
  const faits = useFaits((e) => e.faits);
  const liste = useMemo(() => echeancesAttendues(faits).filter((e) => e.reglable)
    .sort((a, b) => Math.abs(a.montant - montant) - Math.abs(b.montant - montant)), [faits, montant]);
  return (
    <>
      <ul className={styles.choix}>
        {liste.map((e) => (
          <Reponse key={e.id} titre={e.libelle} onChoisir={() => onChoisir(e.id)}
            sous={e.date === null ? 'à payer' : e.date < aujourdhui ? `en retard depuis le ${dateCourte(e.date)}` : `le ${dateCourte(e.date)}`}
            montant={e.montantConnu ? <Montant>{auCentime(e.montant)}</Montant> : undefined} />
        ))}
      </ul>
      <p className={styles.note}>
        {liste.length === 0 ? 'FREEL n’attend aucune échéance. ' : 'Celle que tu choisis est payée, au montant débité. '}
        Elle n’y est pas&nbsp;? <a href="#/obligations/saisir">Note-la dans Obligations</a>, puis reviens ici.
      </p>
    </>
  );
}
