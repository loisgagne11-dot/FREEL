import { useCallback, useRef, useState } from 'react';
import { useFaits } from '../../state/store';
import { type Faits, VERSION_SCHEMA } from '../../state/schema';
import { type ConfigSupabase, type Session, type StockageLocal, pousserFaits } from '../../infra/supabase';
import { noterSynchronisation } from '../../infra/synchro.appareil';
import { publierEtatSynchro } from '../../infra/synchro.etat';
import { moteurPour } from '../../infra/synchro.moteur';
import { nombreDe } from '../pluriel';
import { useTelephone } from '../useTelephone';
import { Sheet } from './Sheet';
import { Statut } from './Statut';
import { remettreAPlusTard } from './premierEnvoi.regle';
import styles from './PremierEnvoi.module.css';

/** Ce qui partirait, sans les zéros : « 0 facture » se lirait comme un manque. */
function contenu(f: Faits): string {
  const parts = ([[f.missions.length, 'mission'], [f.recettes.length, 'facture'], [f.depenses.length, 'dépense']] as const)
    .filter(([n]) => n > 0).map(([n, mot]) => nombreDe(n, mot));
  return parts.length === 0 ? 'les informations de ton entreprise' : parts.join(', ');
}

/**
 * « Sauvegarder tes données sur ton compte ? » (lot 135, planche
 * `direction/premier-envoi.html`).
 *
 * Qui commence sans compte puis en crée un arrivait sur un compte vide, avec
 * « Synchroniser maintenant » parmi dix autres gestes. Il se croyait
 * sauvegardé, et rien ne partait avant qu'il l'ait trouvé.
 *
 * L'envoi n'écrit que sur un compte VIDE (version attendue : aucune). Si un
 * autre appareil a écrit entre-temps, le serveur refuse, et c'est l'écran du
 * compte qui fait choisir.
 */
export function PremierEnvoi({ config, session, local, onFermer }: {
  readonly config: ConfigSupabase;
  readonly session: Session;
  readonly local: StockageLocal;
  readonly onFermer: () => void;
}) {
  const faits = useFaits((e) => e.faits);
  const telephone = useTelephone();
  const [etat, setEtat] = useState<'question' | 'envoi' | 'fait' | 'occupe'>('question');
  const [refus, setRefus] = useState<string | null>(null);
  // Un double appui partirait deux fois : le second reviendrait en conflit.
  const enCours = useRef(false);

  const fermer = useCallback((): void => {
    if (enCours.current) return;
    remettreAPlusTard(session.utilisateurId);
    onFermer();
  }, [session.utilisateurId, onFermer]);

  async function sauvegarder(): Promise<void> {
    if (enCours.current) return;
    enCours.current = true;
    setEtat('envoi');
    setRefus(null);
    const envoyes = useFaits.getState().faits;
    const r = await pousserFaits(config, session, envoyes, VERSION_SCHEMA, null);
    enCours.current = false;
    if (r.statut === 'erreur') { setRefus(r.motif); setEtat('question'); return; }
    if (r.statut === 'conflit') { setEtat('occupe'); return; }
    const base = noterSynchronisation(local, session.utilisateurId, r.instantane.version, envoyes);
    publierEtatSynchro({ phase: 'a-jour', le: base.le });
    moteurPour(local).demarrer();
    setEtat('fait');
  }

  function voirLeCompte(): void {
    fermer();
    // L'écran du compte ne se lit qu'à l'ouverture : déjà dessus, il montrerait l'état d'avant.
    if (window.location.hash.startsWith('#/reglages/compte')) window.location.reload();
    else window.location.hash = '#/reglages/compte';
  }

  const titre = etat === 'fait' ? 'C’est sauvegardé'
    : etat === 'occupe' ? 'Ton compte a déjà des données' : 'Sauvegarder tes données sur ton compte ?';

  return (
    <Sheet ouvert titre={titre} variante={telephone ? 'volet' : 'fenetre'} onFermer={fermer}
      fermer={etat === 'question' || etat === 'envoi' ? 'Plus tard' : 'Fermer'}>
      <div className={styles.corps} aria-live="polite">
        {/* Le volet du téléphone garde son titre pour les lecteurs d'écran : on l'écrit ici. */}
        {telephone && <p className={styles.titre} aria-hidden="true">{titre}</p>}
        {etat === 'fait' ? (
          <>
            <p className={styles.texte}><Statut libelle="à jour" ton="ok" /></p>
            <p className={styles.texte}>
              Tes données sont sur ton compte. Connecte-toi avec le même courriel
              sur ton téléphone ou ton PC pour les y retrouver.
            </p>
            <button type="button" className={styles.principal} onClick={fermer}>Continuer</button>
          </>
        ) : etat === 'occupe' ? (
          <>
            <p className={styles.texte}>
              Un autre appareil vient d’y écrire. Rien n’a été remplacé&nbsp;: choisis
              ce que tu gardes.
            </p>
            <button type="button" className={styles.principal} onClick={voirLeCompte}>Choisir</button>
          </>
        ) : (
          <>
            <p className={styles.texte}>
              Ton compte est créé, mais il est encore vide. Tes données ne sont
              que sur cet appareil.
            </p>
            <p className={styles.ligne}><span>À envoyer</span><strong>{contenu(faits)}</strong></p>
            {refus !== null && <p role="alert" className={styles.refus}>{refus}</p>}
            <button type="button" className={styles.principal} disabled={etat === 'envoi'} onClick={() => void sauvegarder()}>
              {etat === 'envoi' ? 'Envoi…' : 'Sauvegarder maintenant'}
            </button>
            <button type="button" className={styles.second} disabled={etat === 'envoi'} onClick={fermer}>Plus tard</button>
            <p className={styles.note}>
              Ensuite, tout se synchronise seul. Les photos et PDF de factures
              restent sur cet appareil.
            </p>
          </>
        )}
      </div>
    </Sheet>
  );
}
