import { Suspense, lazy, type ReactNode } from 'react';
import type { EtatPilote } from '../../state/selecteurs.pilote';
import type { DateISO, Euros } from '../../domain/types';
import { joursEntre } from '../../domain/dates';
import { autonomieMois } from '../../domain/calculs/tresorerie';
import { BarreRepartition, type PartRepartition } from '../components/BarreRepartition';
import { Montant } from '../components/Montant';
import { dateLongue, eur, moisTexte } from '../format';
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
 * « TE VERSER, CE MOIS-CI » (lot 74, audit du 19/12) : le tenable, le plafond
 * du mois, et ce que contient le solde, replié.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE CHIFFRE HÉROS EST CELUI SUR LEQUEL ON AGIT
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le héros affichait le disponible — 13 750 € au jeu d'essai —, un montant
 * qu'on ne peut pas prendre : la réserve en fait partie. « Tu peux te verser »
 * venait en petit, le tenable à droite, et le bouton « Verser » ouvrait un
 * texte qui disait encore un autre montant. Trois chiffres pour une décision.
 * En tête désormais : le versement tenable chaque mois, puis le plafond de ce
 * mois-ci — le versable —, et le solde daté. L'équation entière (barre,
 * légende, composition) reste à un clic, repliée : rien n'est retiré.
 *
 * Chaque montant garde son nom (lot 70, P2) : « tenable chaque mois » pour le
 * flux, « tu peux te verser » pour le versable — celui de la Trésorerie, « Du
 * solde à ce que tu peux te verser ». Un titre « Ce mois-ci, tu peux te
 * verser » posé sur le tenable redonnait le même verbe à 1 927 € et à 7 527 €.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN DÛ QUI DÉPASSE LE SOLDE NE SE DESSINE PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le disponible négatif est le signal le plus fort de l'écran, et il se DIT :
 * la phrase donne le manque, hors du repli. Une barre qui déborderait de son
 * solde serait une image fausse ; l'équation ne se dessine que si le solde
 * couvre le dû. Le versable, lui, reste borné à zéro : on ne se verse pas une
 * dette.
 *
 * `chiffre` et `verser` arrivent à la demande : le tenable et le bouton lisent
 * la projection sur douze mois, que l'entrée n'a pas à porter.
 */
export function Heros({ etat, besoinMensuel, onComposition, chiffre, verser, releveDu, aujourdhui }: {
  /** `null` tant que la provision d'impôt est en route (voir `useEtatPilote`). */
  readonly etat: EtatPilote | null;
  readonly besoinMensuel: Euros;
  readonly onComposition: () => void;
  /** Le versement tenable et sa phrase. */
  readonly chiffre: ReactNode;
  /** Le geste de verser. */
  readonly verser: ReactNode;
  /** Le jour du dernier relevé importé ; `null` sans relevé. */
  readonly releveDu: DateISO | null;
  readonly aujourdhui: DateISO;
}) {
  return (
    <section className={styles.heros} aria-labelledby="titre-heros" aria-busy={etat === null}>
      <h2 id="titre-heros" className={styles.etiquette}>Te verser, ce mois-ci</h2>
      {chiffre}
      {etat === null
        // Aucun montant, pas même zéro : « 0 € » se lirait comme un fait.
        ? <p className={styles.note}>Calcul en cours…</p>
        : <Detail etat={etat} besoinMensuel={besoinMensuel} onComposition={onComposition}
          releveDu={releveDu} aujourdhui={aujourdhui} />}
      {verser}
    </section>
  );
}

/** La place du chiffre pendant que la projection arrive : la carte ne saute pas. Muette —
    « Calcul en cours… » se dit déjà, une fois, sous elle. */
export function AttenteDuChiffre() {
  return <div className={styles.attenteChiffre} aria-hidden="true" />;
}

/** Au-delà, un relevé ne dit plus le solde d'aujourd'hui : l'audit l'a vu à 18 jours. */
const RELEVE_A_JOUR_JOURS = 7;

function Detail({ etat, besoinMensuel, onComposition, releveDu, aujourdhui }: {
  readonly etat: EtatPilote;
  readonly besoinMensuel: Euros;
  readonly onComposition: () => void;
  readonly releveDu: DateISO | null;
  readonly aujourdhui: DateISO;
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
  const ancien = releveDu !== null && joursEntre(releveDu, aujourdhui) > RELEVE_A_JOUR_JOURS;
  return (
    <>
      {/* Le plafond de ce mois-ci : le versable, réserve gardée. Le tenable dit
          ce qu'on peut se verser CHAQUE mois ; ceci, ce qu'on peut prendre
          maintenant sans toucher à la réserve. */}
      {etat.foyerIncomplet === null && dispo >= 0 && (
        <p className={styles.plafond}>
          Tu peux te verser jusqu’à <Montant>{eur(versable)}</Montant> ce mois-ci, en gardant ta trésorerie de sécurité de <Montant>{eur(gardee)}</Montant>.
        </p>
      )}
      {/* Le solde se date (audit du 19/12) : il venait d'un relevé vieux de
          dix-huit jours, et rien ne le disait. Il n'est pas le solde de ce
          relevé : `solde` y ajoute ce qui a été noté depuis (`soldeDerive`) —
          « relevé du 4 juin » seul l'aurait fait croire figé au 4 juin. */}
      <p className={styles.solde}>
        Solde du compte <Montant>{eur(solde)}</Montant>
        {releveDu !== null && <>, d’après ton relevé du {dateLongue(releveDu)} et ce que tu as noté depuis</>}
        {ancien && <> · <a className={styles.lien} href="#/tresorerie/releve">à mettre à jour</a></>}
      </p>
      {/* Le disponible ne compte pas l'impôt qu'on ne sait pas calculer :
          le dire en alerte, avec le geste qui le corrige (invariant 3 ;
          propriétaire, 6/12). */}
      {etat.foyerIncomplet !== null && <Suspense fallback={null}><AlerteFoyerIncomplet manquants={etat.foyerIncomplet} /></Suspense>}
      {dispo < 0 && (
        <p className={styles.note}>
          Ton disponible est <strong>négatif</strong>&nbsp;: le dû dépasse le solde de{' '}
          <Montant>{eur(-dispo)}</Montant>. Il n’y a rien à te verser, et ta trésorerie de sécurité n’est pas constituée.
        </p>
      )}
      {/* L'équation, repliée et non retirée (décision 7 : aucune coupe). Son
          titre dit ce qu'elle montre — le solde découpé —, et non « d'où vient
          ce chiffre » : sous le tenable, « ce chiffre » se lisait 1 927 €,
          quand le repli explique les 7 527 € du plafond. Le
          découpage ENTIER, une ligne par provision même à zéro : un
          « disponible » qui ne dirait pas ce qu'on lui a retranché serait un
          chiffre pris sur parole (décision 27). */}
      <details className={styles.repli}>
        <summary className={styles.repliTitre}>Ce que contient ton solde</summary>
        <div className={styles.repliCorps}>
          <BarreRepartition
            libelle="Ton solde : ce que tu peux te verser, ta trésorerie de sécurité, puis ce qui est dû"
            parts={parts}
            nommee
          />
          <ul className={styles.legende}>
            <li><span>Solde du compte</span><b><Montant>{eur(solde)}</Montant></b></li>
            <li><span><i className={styles.pastille} style={{ ['--c' as string]: 'var(--c-impot)' }} />Impôt sur le revenu à mettre de côté</span>
              <b>{etat.foyerIncomplet === null ? <Montant>{eur(moins(n.impot))}</Montant> : '◇ à compléter'}</b></li>
            <li><span><i className={styles.pastille} style={{ ['--c' as string]: 'var(--c-urssaf)' }} />Cotisations URSSAF</span>
              <b><Montant>{eur(moins(n.urssaf + n.cfp))}</Montant></b></li>
            <li><span><i className={styles.pastille} style={{ ['--c' as string]: 'var(--c-tva)' }} />TVA due</span>
              <b><Montant>{eur(moins(n.tva))}</Montant></b></li>
            <li><span><i className={styles.pastille} style={{ ['--c' as string]: 'var(--c-cfe)' }} />CFE</span>
              <b><Montant>{eur(moins(n.cfe))}</Montant></b></li>
            <li className={styles.total}><span>Disponible, à toi</span><b><Montant>{eur(dispo)}</Montant></b></li>
            <li><span><i className={styles.pastille} style={{ ['--c' as string]: 'var(--bar-soft)' }} />Dont trésorerie de sécurité</span>
              <b><Montant>{eur(gardee)}</Montant></b></li>
            <li><span><i className={styles.pastille} style={{ ['--c' as string]: 'var(--green)' }} />Tu peux te verser</span>
              <b>{etat.foyerIncomplet === null ? <Montant>{eur(versable)}</Montant> : <Suspense fallback={null}><FoyerAIncompleter manquants={etat.foyerIncomplet} /></Suspense>}</b></li>
          </ul>
          <button type="button" className={styles.composition} onClick={onComposition}>
            Le détail, ligne à ligne
          </button>
          {dispo >= 0 && besoinMensuel > 0 && autonomie !== null && (
            <p className={styles.note}>
              Ton besoin est de <Montant>{eur(besoinMensuel)}</Montant> par mois — de quoi tenir {moisTexte(autonomie)}.
            </p>
          )}
        </div>
      </details>
    </>
  );
}
