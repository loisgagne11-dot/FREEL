import { useEffect, useId, useRef, useState } from 'react';
import { nombreDe } from '../pluriel';
import { VERSION_SCHEMA, type Faits } from '../../state/schema';
import { completerFaits } from '../../state/schema.migrations';
import type { BaseSynchro } from '../../infra/synchro.appareil';
import type { EtatSynchroAppareil } from '../../infra/synchro.etat';
import { nomSauvegarde, telecharger } from '../../infra/telechargement';
import { dateDuJour } from '../../state/selecteurs';
import { quandSynchro } from '../synchro.affichage';
import styles from './Compte.module.css';

/**
 * Réglages › Compte, quand l'appareil se synchronise tout seul (lot 42) : la
 * phrase sous « Sauvegardé », et la carte « À choisir ».
 */

type Phase = EtatSynchroAppareil['phase'];

/**
 * « Dernière synchronisation à 9 h 41 », puis ce que l'état veut dire pour
 * la suite. L'heure en gras, comme la maquette : c'est la réponse à « est-ce
 * parti ? ». Elle vient de cet appareil (`BaseSynchro.le`) et non du compte :
 * l'heure écrite par un autre appareil dirait quand LUI a envoyé, pas quand
 * celui-ci s'est mis d'accord avec le compte.
 */
export function PhraseAutomatique({ etat, base }: { readonly etat: EtatSynchroAppareil; readonly base: BaseSynchro }) {
  const quand = quandSynchro(etat.phase === 'a-jour' ? etat.le : base.le);
  const suite: Readonly<Record<Phase, string>> = {
    inactif: 'Tes autres appareils reçoivent ce qui change ici à leur prochaine ouverture, ou quand tu y reviens.',
    'a-jour': 'Tes autres appareils reçoivent ce qui change ici à leur prochaine ouverture, ou quand tu y reviens.',
    envoi: 'Tes dernières modifications partent vers le compte.',
    'attente-saisie': 'Le compte a changé depuis un autre appareil : FREEL le prendra quand le formulaire '
      + 'ouvert sera fermé, pour ne rien changer sous tes doigts.',
    'hors-ligne': etat.phase === 'hors-ligne' && etat.aEnvoyer
      ? 'Hors ligne : tes modifications sont enregistrées ici et partiront au retour du réseau.'
      : 'Hors ligne : FREEL regardera le compte au retour du réseau.',
    'a-choisir': 'Choisis ci-dessus lequel garder.',
    erreur: `Le serveur n’a pas accepté la synchronisation${etat.phase === 'erreur' ? ` (${etat.motif})` : ''}. `
      + 'Nouvel essai dans quelques minutes ; rien n’est perdu ici.',
    reconnecter: 'La session a été refusée par le serveur. Tes données restent sur cet appareil, rien n’est '
      + 'perdu : « Me déconnecter », puis reconnecte-toi.',
    'mettre-a-jour': `Le compte a été enregistré par une version plus récente de FREEL (schéma `
      + `${etat.phase === 'mettre-a-jour' ? etat.schema : '?'}, connu ici : ${VERSION_SCHEMA}). Recharge la `
      + 'page pour mettre FREEL à jour : d’ici là, rien n’est envoyé ni reçu.',
    anomalie: 'Choisis ci-dessus ce qui reste.',
    demonstration: 'Cet appareil montre la démonstration : rien n’est envoyé ni reçu. « Charger le compte sur '
      + 'cet appareil » reprend tes données.'
  };
  const alerte = ['a-choisir', 'erreur', 'reconnecter', 'mettre-a-jour', 'anomalie'].includes(etat.phase);
  return (
    <p className={alerte ? styles.avertissement : styles.explication}>
      Dernière synchronisation <strong>{quand.long}</strong>. {suite[etat.phase]}
    </p>
  );
}

const ANOMALIES: Readonly<Record<Extract<EtatSynchroAppareil, { phase: 'anomalie' }>['pourquoi'], string>> = {
  'compte-efface': 'Le compte ne contient plus rien : il a sans doute été effacé depuis un autre appareil. '
    + 'FREEL n’y remet rien tout seul.',
  'version-anterieure': 'Le compte est revenu à un état plus ancien que celui que cet appareil a vu — recréé, '
    + 'ou restauré ailleurs. FREEL n’envoie rien tout seul.',
  'compte-illisible': 'Le contenu du compte ne se lit pas ici. FREEL n’y touche pas tout seul.'
};

/**
 * Le compte n'est plus celui qu'on croit : la même question que « À choisir »,
 * avec les seules réponses qui ont un sens. D'un compte vide ou illisible, il
 * n'y a rien à prendre — proposer « Prendre celui du compte » viderait
 * l'appareil. Les deux gestes passent par les parcours de « Dans un sens
 * précis », leurs confirmations comprises : pas une seconde règle.
 */
export function CompteADecider(
  { pourquoi, ici, desactive, envoiPossible, onGarder, onPrendre }: {
    readonly pourquoi: Extract<EtatSynchroAppareil, { phase: 'anomalie' }>['pourquoi'];
    readonly ici: Faits;
    readonly desactive: boolean;
    readonly envoiPossible: boolean;
    readonly onGarder: () => void;
    readonly onPrendre: () => void;
  }
) {
  const id = useId();
  return (
    <section className={styles.carte} aria-labelledby={`${id}-titre`}>
      <h3 id={`${id}-titre`} className={styles.titreCarte}>À choisir</h3>
      <p className={styles.explication}>{ANOMALIES[pourquoi]}</p>
      <div className={styles.cotes}>
        <button type="button" className={styles.cote} disabled={desactive || !envoiPossible} onClick={onGarder}>
          <b>Garder ce que j’ai ici</b>
          <small>{resume(ici)}</small>
          <small>Le compte prendra ce qu’il y a sur cet appareil.</small>
        </button>
        {pourquoi === 'version-anterieure' && (
          <button type="button" className={styles.cote} disabled={desactive} onClick={onPrendre}>
            <b>Prendre celui du compte</b>
            <small>Son contenu t’est montré avant de remplacer cet appareil.</small>
          </button>
        )}
      </div>
    </section>
  );
}

const resume = (f: Faits) => `${nombreDe(f.recettes.length, 'recette')}, ${nombreDe(f.depenses.length, 'dépense')}, ${nombreDe(f.clients.length, 'client')}`;

/**
 * Les deux côtés ont changé depuis la dernière synchronisation — ou cet
 * appareil a été vidé. AUCUNE FUSION SILENCIEUSE : FREEL demande lequel
 * garder, avec les dates, et propose d'abord de télécharger celui qu'on
 * écarte. Les vingt états précédents du serveur restent le filet, et
 * l'appareil garde une copie de ce qu'il remplace.
 *
 * Les dates disent QUAND, pas QUI a raison : deux horloges d'appareils
 * divergent, et c'est pour cela que la décision revient à une personne.
 */
export function AChoisir(
  { etat, ici, desactive, onTrancher }: {
    readonly etat: Extract<EtatSynchroAppareil, { phase: 'a-choisir' }>;
    readonly ici: Faits;
    readonly desactive: boolean;
    readonly onTrancher: (choix: 'garder-ici' | 'prendre-compte') => Promise<void>;
  }
) {
  const id = useId();
  const [choix, setChoix] = useState<'garder-ici' | 'prendre-compte' | null>(null);
  const confirmation = useRef<HTMLDivElement>(null);
  // La confirmation vient à l'écran, et le clavier avec elle : sur téléphone,
  // elle s'ouvrait sous le pli, et le geste semblait sans effet.
  useEffect(() => {
    if (choix === null) return;
    confirmation.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    confirmation.current?.focus({ preventScroll: true });
  }, [choix]);

  const compte = completerFaits(etat.distant.faits);
  const modifieIci = etat.modifieLe === null ? 'depuis la dernière synchronisation' : quandSynchro(etat.modifieLe).long;
  const modifieLaBas = etat.distant.majLe === null ? '' : ` ${quandSynchro(etat.distant.majLe).long}`;
  const vide = etat.pourquoi === 'appareil-vide';

  function telechargerEcartee(): void {
    if (choix === null) return;
    const jour = dateDuJour();
    // Garder ici écarte le COMPTE ; prendre le compte écarte CET APPAREIL. Le
    // fichier est une sauvegarde ordinaire : Données › « Choisir un fichier »
    // la restaure.
    if (choix === 'garder-ici') {
      telecharger(nomSauvegarde(`${ici.entreprise.nom} compte`, jour),
        JSON.stringify(etat.distant.faits, null, 2), 'application/json;charset=utf-8');
    } else {
      telecharger(nomSauvegarde(`${ici.entreprise.nom} appareil`, jour),
        JSON.stringify(ici, null, 2), 'application/json;charset=utf-8');
    }
  }

  return (
    <section className={styles.carte} aria-labelledby={`${id}-titre`}>
      <h3 id={`${id}-titre`} className={styles.titreCarte}>À choisir</h3>
      <p className={styles.explication}>
        {vide
          ? <>Cet appareil a été vidé, et le compte porte encore tes données.</>
          : <>Cet appareil et le compte ont été modifiés chacun de leur côté.</>}
        {' '}FREEL ne mélange pas les deux&nbsp;: choisis lequel garder.
      </p>
      <div className={styles.cotes}>
        <button type="button" className={styles.cote} aria-pressed={choix === 'garder-ici'} disabled={desactive}
          onClick={() => setChoix(choix === 'garder-ici' ? null : 'garder-ici')}>
          <b>Garder ce que j’ai ici</b>
          <span>{vide ? 'vidé' : 'modifié'} {modifieIci}</span>
          <small>{vide ? 'vide' : resume(ici)}</small>
        </button>
        <button type="button" className={styles.cote} aria-pressed={choix === 'prendre-compte'} disabled={desactive}
          onClick={() => setChoix(choix === 'prendre-compte' ? null : 'prendre-compte')}>
          <b>Prendre celui du compte</b>
          <span>modifié{modifieLaBas}, depuis un autre appareil</span>
          <small>{resume(compte)}</small>
        </button>
      </div>

      {choix !== null && (
        <div ref={confirmation} tabIndex={-1} className={styles.suiteChoix} role="group"
          aria-label={choix === 'garder-ici' ? 'Garder ce que j’ai ici' : 'Prendre celui du compte'}>
          <p className={styles.explication}>
            {choix === 'garder-ici'
              ? <>Le compte prendra ce qu’il y a sur cet appareil{vide ? <>&nbsp;: <strong>il sera vidé lui aussi</strong></> : null}.
                Sa version actuelle part dans ses états précédents, d’où elle se récupère.</>
              : <>Cet appareil prendra ce qu’il y a sur le compte. Ce qu’il y a ici est mis de côté
                dans Données, «&nbsp;Revenir à l’état d’avant&nbsp;».</>}
          </p>
          <div className={styles.actions}>
            <button type="button" className={`${styles.actionPrincipale} ${styles.actionVerte}`} disabled={desactive}
              onClick={() => { void onTrancher(choix).then(() => setChoix(null)); }}>
              {choix === 'garder-ici' ? 'Garder ce que j’ai ici' : 'Prendre celui du compte'}
            </button>
            <button type="button" className={styles.actionPrincipale} onClick={telechargerEcartee}>
              Télécharger la version que tu écartes
            </button>
            <button type="button" className={styles.actionPrincipale} disabled={desactive} onClick={() => setChoix(null)}>
              Revenir
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
