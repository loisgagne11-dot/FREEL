import { Suspense, lazy, type ReactNode } from 'react';
import type { EtatPilote } from '../../state/selecteurs.pilote';
import type { Euros } from '../../domain/types';
import { autonomieMois } from '../../domain/calculs/tresorerie';
import { BarreRepartition, type PartRepartition } from '../components/BarreRepartition';
import { Montant } from '../components/Montant';
import { eur, moisTexte } from '../format';
import styles from './Pilote.heros.module.css';

/* À la demande : ces deux-là ne s'affichent que si le foyer fiscal est
   incomplet, et l'entrée était à 80,01 / 80 Ko (lot 30) — le budget ne se
   relève pas, on sort ce que le premier rendu n'exige pas. */
const FoyerAIncompleter = lazy(() => import('../components/FoyerAIncompleter')
  .then((m) => ({ default: m.FoyerAIncompleter })));
const AlerteFoyerIncomplet = lazy(() => import('../components/FoyerAIncompleter')
  .then((m) => ({ default: m.AlerteFoyerIncomplet })));

/** Une provision se retranche : « −0 € » ne se lit pas, un zéro reste un zéro. */
const moins = (montant: number): number => (montant === 0 ? 0 : -montant);

/** Le nombre en grand et la devise en petit, comme `.e-big small` de la planche. */
export function Chiffre({ texte }: { readonly texte: string }) {
  /* La dernière espace, QUELLE QU'ELLE SOIT : `eur()` sépare le nombre du
     « € » par une espace insécable (U+00A0, voire fine U+202F). Chercher la
     seule espace ordinaire rendait −1, et le « € » s'affichait aussi grand
     que le nombre sur toutes les captures du Pilote (contrôle du lot 30). */
  const coupure = texte.search(/[\s\u00a0\u202f](?=\S*$)/u);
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
  /** `null` tant que la provision d'impôt est en route (voir `useEtatPilote`). */
  readonly etat: EtatPilote | null;
  readonly besoinMensuel: Euros;
  readonly onComposition: () => void;
  readonly droite: ReactNode;
}) {
  /* La colonne de droite reste à sa place pendant l'attente : changer de
     composant à l'arrivée du calcul la démonterait, et elle se rechargerait. */
  return (
    <section className={styles.heros} aria-labelledby="titre-heros" aria-busy={etat === null}>
      {etat === null
        ? <div className={`${styles.gauche} ${styles.attente}`}>
          <h2 id="titre-heros" className={styles.etiquette}>Disponible</h2>
          {/* Aucun montant, pas même zéro : « 0 € » se lirait comme un fait. */}
          <p className={styles.note}>Calcul en cours…</p>
        </div>
        : <Gauche etat={etat} besoinMensuel={besoinMensuel} onComposition={onComposition} />}
      <div className={styles.droite}>{droite}</div>
    </section>
  );
}

function Gauche({ etat, besoinMensuel, onComposition }: {
  readonly etat: EtatPilote;
  readonly besoinMensuel: Euros;
  readonly onComposition: () => void;
}) {
  const { solde, dispo, reserve, versable } = etat.tresorerie;
  const gardee = Math.min(reserve, Math.max(0, dispo));
  const n = etat.provisionsParNature;
  const parts: readonly PartRepartition[] = dispo < 0 ? [] : [
    // Foyer incomplet au barème : le versable s'abstient, sa part aussi.
    ...(etat.foyerIncomplet === null ? [{ cle: 'versable', montant: versable, teinte: 'vert' } as const] : []),
    { cle: 'reserve', montant: gardee, teinte: 'retrait' },
    { cle: 'impot', montant: n.impot, teinte: 'impot', court: 'Impôt' },
    { cle: 'urssaf', montant: n.urssaf + n.cfp, teinte: 'urssaf', court: 'URSSAF' },
    { cle: 'tva', montant: n.tva, teinte: 'tva', court: 'TVA' },
    { cle: 'cfe', montant: n.cfe, teinte: 'cfe', court: 'CFE' }
  ];
  const autonomie = autonomieMois(versable, besoinMensuel);
  return (
    <div className={styles.gauche}>
      <h2 id="titre-heros" className={styles.etiquette}>Disponible</h2>
      <a href="#/tresorerie" className={`${styles.chiffre} ${dispo < 0 ? styles.negatif : ''}`}
        aria-label={`${eur(dispo)} : ouvrir la Trésorerie`}>
        <Montant><Chiffre texte={eur(dispo)} /></Montant>
      </a>
      <BarreRepartition
        libelle="Ton solde : ce que tu peux te verser, ta réserve gardée, puis ce qui est dû"
        parts={parts}
        nommee
      />
      {/* Le disponible ne compte pas l'impôt qu'on ne sait pas calculer :
          le dire en alerte, avec le geste qui le corrige (invariant 3 ;
          propriétaire, 6/12). */}
      {etat.foyerIncomplet !== null && <Suspense fallback={null}><AlerteFoyerIncomplet manquants={etat.foyerIncomplet} /></Suspense>}
      {dispo < 0 && (
        <p className={styles.note}>
          Ton disponible est <strong>négatif</strong>&nbsp;: le dû dépasse le solde de{' '}
          <Montant>{eur(-dispo)}</Montant>. Il n’y a rien à te verser, et la réserve n’est pas constituée.
        </p>
      )}
      {/* Le découpage ENTIER, une ligne par provision même à zéro : un
          « Disponible » qui ne dirait pas ce qu'on lui a retranché serait
          un chiffre pris sur parole (décision 27). Une provision à zéro
          reste visible — c'est un « rien à mettre de côté », pas un oubli. */}
      <ul className={styles.legende}>
        <li><span>Solde du compte</span><b><Montant>{eur(solde)}</Montant></b></li>
        <li><span><i className={styles.pastille} style={{ ['--c' as string]: 'var(--c-impot)' }} />Impôt sur le revenu à mettre de côté</span>
          <b>{etat.foyerIncomplet === null ? <Montant>{eur(moins(n.impot))}</Montant> : '◇ à compléter'}</b></li>
        <li><span><i className={styles.pastille} style={{ ['--c' as string]: 'var(--c-urssaf)' }} />Cotisations URSSAF</span>
          <b><Montant>{eur(moins(n.urssaf + n.cfp))}</Montant></b></li>
        <li><span><i className={styles.pastille} style={{ ['--c' as string]: 'var(--c-tva)' }} />TVA à reverser</span>
          <b><Montant>{eur(moins(n.tva))}</Montant></b></li>
        <li><span><i className={styles.pastille} style={{ ['--c' as string]: 'var(--c-cfe)' }} />CFE</span>
          <b><Montant>{eur(moins(n.cfe))}</Montant></b></li>
        <li className={styles.total}><span>Disponible, à toi</span><b><Montant>{eur(dispo)}</Montant></b></li>
        <li><span><i className={styles.pastille} style={{ ['--c' as string]: 'var(--bar-soft)' }} />Dont réserve gardée</span>
          <b><Montant>{eur(gardee)}</Montant></b></li>
        <li><span><i className={styles.pastille} style={{ ['--c' as string]: 'var(--green)' }} />Tu peux te verser</span>
          <b>{etat.foyerIncomplet === null ? <Montant>{eur(versable)}</Montant> : <Suspense fallback={null}><FoyerAIncompleter manquants={etat.foyerIncomplet} /></Suspense>}</b></li>
      </ul>
      <button type="button" className={styles.composition} onClick={onComposition}>
        D’où vient ce que tu peux te verser
      </button>
      {dispo >= 0 && besoinMensuel > 0 && autonomie !== null && (
        <p className={`${styles.note} ${styles.besoin}`}>
          Ton besoin est de <Montant>{eur(besoinMensuel)}</Montant> par mois — de quoi tenir {moisTexte(autonomie)}.
        </p>
      )}
    </div>
  );
}
