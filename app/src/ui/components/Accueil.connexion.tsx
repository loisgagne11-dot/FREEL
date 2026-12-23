import { configEffective, ecrireSession } from '../../infra/supabase';
import { TonCompte } from '../screens/Compte.connexion';
import styles from './Accueil.module.css';

/**
 * La connexion, dans l'accueil : courriel et mot de passe, rien d'autre.
 *
 * C'est le formulaire de Réglages › Compte, pas une copie : deux formulaires
 * de connexion finiraient par ne plus dire la même chose. La session écrite,
 * l'écran du compte prend la suite — il charge le dossier sur un appareil vide.
 *
 * Un projet choisi sur ce poste passe devant celui de FREEL, comme partout :
 * l'accueil aurait sinon ouvert une session que l'écran du compte présente
 * ensuite à un autre projet.
 */
export function ConnexionAccueil({ onConnecte }: { readonly onConnecte: () => void }) {
  const config = configEffective(window.localStorage);
  if (config === null) return null;
  return (
    <TonCompte
      titre="Retrouve ton dossier"
      config={config}
      stockage={window.localStorage}
      entete={<p className={styles.entete}>Tes données reviennent dès que tu es connecté.</p>}
      onSession={(session) => {
        ecrireSession(window.localStorage, session);
        onConnecte();
      }}
    />
  );
}
