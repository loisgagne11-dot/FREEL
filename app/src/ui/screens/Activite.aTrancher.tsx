import { useState } from 'react';
import type { CongeTravaille } from '../../state/selecteurs.activite';
import type { Changements } from '../../state/pinceau';
import { annulerAuPinceau, trancherCongeTravaille } from '../../state/ecritures.activite';
import { useToast } from '../components/Toasts';
import styles from './Activite.aTrancher.module.css';

const jourLong = (d: string): string => {
  const t = new Date(`${d}T00:00:00Z`).toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC'
  });
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/**
 * Les jours posés en congé ET travaillés, à trancher (décision 35, planche
 * `direction/conge-travaille.html`, validée le 12/12). Le propriétaire : « ne
 * pas pouvoir laisser la situation ainsi ». Le bandeau reste tant qu'un jour
 * n'est pas tranché ; chaque choix dit ce qu'il retire avant qu'on le fasse.
 */
export function CongesATrancher({ conflits }: { readonly conflits: readonly CongeTravaille[] }) {
  const [ouvert, setOuvert] = useState<string | null>(null);
  /* Le dernier geste, pour « Annuler » : trancher retire un fait (un congé ou
     une journée corrigée) — il se défait comme un coup de pinceau, au même
     format (`Changements`). Le lot 30 l'avait rendu possible sans l'offrir. */
  const [dernier, setDernier] = useState<{ readonly texte: string; readonly changements: Changements } | null>(null);
  const signaler = useToast();

  const trancher = (c: CongeTravaille, garder: 'travail' | 'conge'): void => {
    const changements = trancherCongeTravaille(c.date, garder);
    setOuvert(null);
    setDernier({
      texte: garder === 'travail'
        ? `${jourLong(c.date)} : congé retiré, la journée reste travaillée.`
        : `${jourLong(c.date)} : journée retirée, le congé reste posé.`,
      changements
    });
  };

  if (conflits.length === 0 && dernier === null) return null;

  const annonce = dernier === null ? null : (
    <div className={styles.conflit}>
      <p className={styles.texte} role="status">{dernier.texte}</p>
      <button type="button" className={styles.action} onClick={() => {
        annulerAuPinceau(dernier.changements);
        setDernier(null);
        signaler('Annulé : le jour est de nouveau à trancher.');
      }}>Annuler</button>
    </div>
  );

  return (
    <section className={styles.bandeau} aria-label="Congés à trancher">
      {annonce}
      {conflits.map((c) => {
        const chez = c.clients.length > 0 ? ` chez ${c.clients.join(', ')}` : '';
        return (
          <div key={c.date} className={styles.conflit}>
            <p className={styles.texte}>
              <b>{jourLong(c.date)} : congé posé et journée travaillée.</b>
              {' '}Le travail est compté en attendant que tu tranches.
            </p>
            {ouvert !== c.date
              ? <button type="button" className={styles.action} onClick={() => setOuvert(c.date)}>Trancher</button>
              : (
                <div className={styles.choix}>
                  <p className={styles.texte}>
                    Tu as posé ce jour en congé, puis saisi du travail{chez}. Les deux ne peuvent pas être vrais.
                  </p>
                  <div className={styles.option}>
                    <button type="button" className={`${styles.action} ${styles.plein}`} onClick={() => trancher(c, 'travail')}>
                      Garder le travail
                    </button>
                    <p className={styles.aide}>
                      Le congé est retiré{c.travail < 1 ? ' pour la part travaillée' : ''}. La journée reste au compte rendu et dans le brouillon de facture.
                    </p>
                  </div>
                  <div className={styles.option}>
                    <button type="button" className={styles.action} onClick={() => trancher(c, 'conge')}>
                      Garder le congé
                    </button>
                    <p className={styles.aide}>
                      La journée corrigée est retirée : le compte rendu et le brouillon du mois la perdent. Une facture déjà émise n’est pas touchée.
                    </p>
                  </div>
                </div>
              )}
          </div>
        );
      })}
    </section>
  );
}
