import { useEffect, useId, useRef, useState } from 'react';
import { useFaits } from '../../state/store';
import { type ConfigSupabase, type Session, type StockageLocal, ecrireSession } from '../../infra/supabase';
import { supprimerCompte } from '../../infra/supabase.comptes';
import { type BilanAppareil, basesDuNavigateur, effacerCetAppareil } from '../../infra/appareil';
import { stockageIndexedDB, type StockageJustificatifs } from '../../infra/justificatifs';
import { ecrireBase } from '../../infra/synchro.appareil';
import { publierEtatSynchro } from '../../infra/synchro.etat';
import { Info } from '../components/Info';
import { useArchiveDAbord } from './archiveDAbord';
import { PanneauEffacerAppareil } from './EffacerAppareil';
import { MotDePasse } from './Compte.motDePasse';
import styles from './Compte.module.css';

export interface BilanSuppression {
  readonly dossierRelu: boolean;
  readonly identifiantRelu: boolean;
  /** Ce qu'a donné l'effacement de l'appareil, s'il était demandé. */
  readonly appareil: BilanAppareil | null;
}

/**
 * « Supprimer mon compte » (lot 122, planche `direction/invitations.html`).
 *
 * Effacer ses données laissait l'identifiant, et il fallait demander à
 * l'administrateur du projet de l'enlever : quelqu'un qui essaie FREEL doit
 * pouvoir en partir seul.
 */
export function SupprimerCompte(
  { config, session, local, desactive, onSupprime, stockage = stockageIndexedDB() }: {
    readonly config: ConfigSupabase;
    readonly session: Session;
    readonly local: StockageLocal;
    readonly desactive: boolean;
    readonly onSupprime: (bilan: BilanSuppression) => void;
    readonly stockage?: StockageJustificatifs;
  }
) {
  const id = useId();
  const faits = useFaits((e) => e.faits);
  const [ouvert, setOuvert] = useState(false);
  const [motDePasse, setMotDePasse] = useState('');
  const [appareilAussi, setAppareilAussi] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [refus, setRefus] = useState<string | null>(null);
  const { archive, archiver } = useArchiveDAbord(faits, stockage);
  const ouvrir = useRef<HTMLButtonElement>(null);

  function annuler(): void {
    setOuvert(false);
    setMotDePasse('');
    setRefus(null);
    // Le bouton revient au rendu suivant : sans cela, le clavier repart du haut de la page.
    setTimeout(() => ouvrir.current?.focus(), 0);
  }

  async function supprimer(): Promise<void> {
    setEnCours(true);
    setRefus(null);
    const r = await supprimerCompte(config, session, motDePasse);
    if (r.statut === 'refus') { setEnCours(false); setRefus(r.motif); return; }
    // Avant tout le reste : la synchronisation automatique ne doit plus
    // chercher un compte qui n'existe plus.
    ecrireSession(local, null);
    ecrireBase(local, null);
    publierEtatSynchro({ phase: 'inactif' });
    const appareil = appareilAussi ? await effacerCetAppareil(window.localStorage, basesDuNavigateur()) : null;
    onSupprime({ dossierRelu: r.dossierRelu, identifiantRelu: r.identifiantRelu, appareil });
  }

  return (
    <section className={styles.carte} aria-labelledby={`${id}-titre`}>
      <h3 id={`${id}-titre`} className={styles.titreCarte}>
        Supprimer mon compte
        <Info libelle="Ce que supprime ce geste">
          Tes autres appareils se déconnectent mais gardent leur copie&nbsp;: efface-les un par
          un. Pour revenir sur un compte FREEL, il faudra une nouvelle invitation.
        </Info>
      </h3>
      <p className={styles.explication}>
        Ton dossier, ses anciennes versions et ton identifiant sont effacés du serveur.
        {ouvert && <strong> C’est définitif.</strong>}
      </p>
      {!ouvert && (
        <button ref={ouvrir} type="button" className={`${styles.actionPrincipale} ${styles.pleineLargeur} ${styles.texteRouge}`}
          disabled={desactive} onClick={() => setOuvert(true)}>
          Supprimer mon compte…
        </button>
      )}
      {ouvert && (
        <form className={styles.formulaire} onSubmit={(e) => { e.preventDefault(); void supprimer(); }}>
          <div>
            <button type="button" className={`${styles.actionPrincipale} ${styles.pleineLargeur}`}
              disabled={archive.enCours || enCours} onClick={archiver}>
              {archive.enCours ? 'Archive en cours…' : 'Télécharger d’abord mon archive'}
            </button>
            {archive.texte === null
              ? <p className={styles.aide}>Tu dois garder tes factures, même sans FREEL.</p>
              : (
                <p role={archive.echec ? 'alert' : 'status'} className={archive.echec ? styles.echec : styles.succes}>
                  {archive.texte}
                </p>
              )}
          </div>
          {/* Le gestionnaire de mots de passe a besoin de savoir de quel compte il s'agit. */}
          <input type="email" autoComplete="username" value={session.email} readOnly hidden />
          <p className={styles.champ}>
            <label htmlFor={`${id}-mdp`}>Ton mot de passe</label>
            <MotDePasse id={`${id}-mdp`} autoComplete="current-password" required autoFocus
              value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} />
          </p>
          <label className={styles.case}>
            <input type="checkbox" checked={appareilAussi} onChange={(e) => setAppareilAussi(e.target.checked)} />
            Effacer aussi les données de cet appareil
          </label>
          {refus !== null && <p role="alert" className={styles.echec}>{refus}</p>}
          <button type="submit" className={`${styles.actionPrincipale} ${styles.actionRouge} ${styles.pleineLargeur}`}
            disabled={enCours || desactive}>
            {enCours ? 'Suppression…' : 'Supprimer mon compte'}
          </button>
          <button type="button" className={styles.lien} disabled={enCours} onClick={annuler}>Annuler</button>
        </form>
      )}
    </section>
  );
}

/** Une ligne n'est cochée que si la relecture l'a constatée. */
function Constat({ vu, fait, sinon }: { readonly vu: boolean; readonly fait: string; readonly sinon: string }) {
  return (
    <li className={styles.constat}>
      <span className={vu ? styles.signeOk : styles.signeAttente} aria-hidden="true">{vu ? '✓' : '!'}</span>
      {vu ? fait : sinon}
    </li>
  );
}

export function CompteSupprime({ bilan, onContinuer }: { readonly bilan: BilanSuppression; readonly onContinuer: () => void }) {
  const id = useId();
  const titre = useRef<HTMLHeadingElement>(null);
  const [effacer, setEffacer] = useState(false);
  // L'écran entier vient de changer : le lecteur d'écran doit l'apprendre.
  useEffect(() => { titre.current?.focus(); }, []);

  const { appareil } = bilan;
  const appareilVide = appareil !== null && appareil.clesRestantes.length === 0 && appareil.baseRestante !== true;

  return (
    <section className={styles.carte} aria-labelledby={`${id}-titre`}>
      <h3 ref={titre} id={`${id}-titre`} tabIndex={-1} className={styles.titreCarte}>Ton compte est supprimé</h3>
      <ul className={styles.constats}>
        <Constat vu={bilan.dossierRelu} fait="Dossier et anciennes versions effacés"
          sinon="Dossier effacé, mais la relecture n’a pas répondu" />
        <Constat vu={bilan.identifiantRelu} fait="Identifiant effacé : l’ancien mot de passe n’ouvre plus rien"
          sinon="Identifiant effacé, mais la vérification n’a pas répondu" />
        <Constat vu={appareilVide} fait="Cet appareil ne garde plus rien de FREEL"
          sinon={appareil === null ? 'Tes données restent sur cet appareil'
            : 'L’effacement de cet appareil est incomplet : ferme les autres onglets de FREEL, puis recommence'} />
      </ul>
      {effacer ? (
        <PanneauEffacerAppareil
          classes={{ action: styles.action, succes: styles.succes, echec: styles.echec }}
          onGarder={() => setEffacer(false)}
        />
      ) : (
        <div className={styles.choix}>
          {appareilVide ? (
            // Recharger, et non continuer : la mémoire de l'onglet porte encore
            // le dossier, et la première saisie le réécrirait en entier.
            <button type="button" className={`${styles.actionPrincipale} ${styles.actionVerte} ${styles.pleineLargeur}`}
              onClick={() => { window.location.replace(window.location.pathname); }}>
              Terminer
            </button>
          ) : (
            <>
              <button type="button" className={`${styles.actionPrincipale} ${styles.actionVerte} ${styles.pleineLargeur}`}
                onClick={onContinuer}>
                Continuer sans compte
              </button>
              <button type="button" className={`${styles.actionPrincipale} ${styles.pleineLargeur}`} onClick={() => setEffacer(true)}>
                Effacer cet appareil
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
