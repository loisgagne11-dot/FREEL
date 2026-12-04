import type { ReactNode } from 'react';
import type { EtatPilote } from '../../state/selecteurs';
import type { Euros } from '../../domain/types';
import { autonomieMois } from '../../domain/calculs/tresorerie';
import { BarreRepartition, type PartRepartition } from '../components/BarreRepartition';
import { Montant } from '../components/Montant';
import { eur, moisTexte } from '../format';
import styles from './Pilote.heros.module.css';

/** Le nombre en grand et la devise en petit, comme `.e-big small` de la planche. */
function Chiffre({ texte }: { readonly texte: string }) {
  const coupure = texte.lastIndexOf(' ');
  if (coupure < 0) return <>{texte}</>;
  return <>{texte.slice(0, coupure)}<small className={styles.devise}>{texte.slice(coupure + 1)}</small></>;
}

/**
 * Le héros : ce que tu peux te verser, seul en tête, et l'équation du solde en
 * une barre — à te verser, réserve gardée, dû (par charge), dont la somme est
 * le solde du compte (`AUDIT-PRODUIT-ET-INTERFACE` §8.2).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN DÛ QUI DÉPASSE LE SOLDE NE SE DESSINE PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le disponible négatif est le signal le plus fort de l'écran, et il se DIT :
 * le chiffre passe au rouge et la phrase donne le manque. Une barre qui
 * déborderait de son solde serait une image fausse ; l'équation ne se
 * dessine que si le solde couvre le dû, la barre n'ayant alors plus de sens.
 * Le versable, lui, reste borné à zéro : on ne se verse pas une dette.
 *
 * Le chiffre ouvre sa composition (d'où il vient, ligne à ligne) : un nombre
 * qui engage ne se prend pas sur parole (décision 27).
 *
 * `droite` arrive à la demande — versement tenable et bouton « Verser » lisent
 * la projection sur douze mois, que l'entrée n'a pas à porter.
 */
export function Heros({ etat, besoinMensuel, onComposition, droite }: {
  readonly etat: EtatPilote;
  readonly besoinMensuel: Euros;
  readonly onComposition: () => void;
  readonly droite: ReactNode;
}) {
  const { solde, provisions, dispo, reserve, versable } = etat.tresorerie;
  const gardee = Math.min(reserve, Math.max(0, dispo));
  const n = etat.provisionsParNature;
  const parts: readonly PartRepartition[] = dispo < 0 ? [] : [
    { cle: 'versable', montant: versable, teinte: 'vert' },
    { cle: 'reserve', montant: gardee, teinte: 'retrait' },
    { cle: 'impot', montant: n.impot, teinte: 'impot' },
    { cle: 'urssaf', montant: n.urssaf + n.cfp, teinte: 'urssaf' },
    { cle: 'tva', montant: n.tva, teinte: 'tva' },
    { cle: 'cfe', montant: n.cfe, teinte: 'cfe' }
  ];
  const autonomie = autonomieMois(versable, besoinMensuel);
  return (
    <section className={styles.heros} aria-labelledby="titre-heros">
      <div className={styles.gauche}>
        <h2 id="titre-heros" className={styles.etiquette}>Tu peux te verser</h2>
        <button type="button" className={`${styles.chiffre} ${dispo < 0 ? styles.negatif : ''}`}
          onClick={onComposition} aria-label={`${eur(versable)} : d’où vient ce chiffre`}>
          <Montant><Chiffre texte={eur(versable)} /></Montant>
        </button>
        <BarreRepartition
          libelle="Ton solde : ce que tu peux te verser, ta réserve gardée, puis ce qui est dû"
          parts={parts}
        />
        {dispo < 0 && (
          <p className={styles.note}>
            Ton disponible est <strong>négatif</strong>&nbsp;: le dû dépasse le solde de{' '}
            <Montant>{eur(-dispo)}</Montant>. Il n’y a rien à te verser, et la réserve n’est pas constituée.
          </p>
        )}
        <ul className={styles.legende}>
          <li><span><i className={styles.pastille} style={{ ['--c' as string]: 'var(--green)' }} />À te verser</span>
            <b><Montant>{eur(versable)}</Montant></b></li>
          <li><span><i className={styles.pastille} style={{ ['--c' as string]: 'var(--bar-soft)' }} />Réserve gardée</span>
            <b><Montant>{eur(gardee)}</Montant></b></li>
          <li><span><i className={styles.pastille} style={{ ['--c' as string]: 'var(--c-urssaf)' }} />Dû à l’URSSAF et au fisc</span>
            <b><Montant>{eur(provisions)}</Montant></b></li>
          <li><span>Solde du compte</span><b><Montant>{eur(solde)}</Montant></b></li>
        </ul>
        {dispo >= 0 && besoinMensuel > 0 && autonomie !== null && (
          <p className={`${styles.note} ${styles.besoin}`}>
            Ton besoin est de <Montant>{eur(besoinMensuel)}</Montant> par mois — de quoi tenir {moisTexte(autonomie)}.
          </p>
        )}
      </div>
      <div className={styles.droite}>{droite}</div>
    </section>
  );
}
