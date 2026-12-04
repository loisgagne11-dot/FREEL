import { type ReactNode, useState } from 'react';
import type { Euros } from '../../domain/types';
import { eur } from '../format';
import { useRoute } from '../useRoute';
import { Montant } from './Montant';
import { Sheet } from './Sheet';
import styles from './VerserSurMonCompte.module.css';

/**
 * « Verser sur mon compte » : le bouton, et le dialogue qui dit où le geste se
 * fait. Commun au Pilote et à la Trésorerie (lot 52) — deux copies du texte
 * auraient fini par ne pas dire la même chose du même geste.
 *
 * LE BOUTON NE CRÉE PAS DE FAIT. Se verser n'est pas une écriture en micro : le
 * virement figure déjà au relevé, le saisir ici le compterait deux fois. Le
 * libellé de la maquette promet « verser », l'aide dit comment.
 */
export function VerserSurMonCompte({ versable, bouton }: {
  readonly versable: Euros;
  /** Le bouton déclencheur : chaque écran garde le sien (taille, largeur). */
  readonly bouton: (ouvrir: () => void) => ReactNode;
}) {
  const [ouvert, setOuvert] = useState(false);
  const { naviguerVers } = useRoute();
  return (
    <>
      {bouton(() => setOuvert(true))}
      <Sheet ouvert={ouvert} titre="Verser sur mon compte" onFermer={() => setOuvert(false)}>
        {ouvert && (
          <>
            <p className={styles.texte}>
              Fais le virement depuis ta banque&nbsp;: <Montant>{eur(versable)}</Montant> au plus aujourd’hui.
              Le virement figurera ensuite sur ton relevé&nbsp;: il n’y a rien à saisir, il n’y a qu’à le
              nommer. Le saisir ici le compterait deux fois.
            </p>
            <div className={styles.pied}>
              <button type="button" className={styles.bouton}
                onClick={() => { setOuvert(false); naviguerVers('tresorerie', 'releve'); }}>
                Pointer le versement au relevé
              </button>
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}
