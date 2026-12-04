import type { SujetATraiter } from '../../domain/calculs/aTraiter';
import { formuler } from '../../domain/calculs/aTraiter.libelles';
import { Montant } from '../components/Montant';
import styles from './Pilote.module.css';

/**
 * Les décisions du jour, chargées juste après le premier rendu.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI CETTE CARTE VOYAGE À PART
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Elle tire la mise en mots des sujets « à traiter » — dix kilo-octets de
 * phrases françaises. Le Pilote étant le seul écran du paquet d'entrée, ces
 * phrases partaient chez tout le monde à chaque ouverture, avant même que
 * quoi que ce soit ne s'affiche.
 *
 * Elle est SOUS la ligne de flottaison : le flux du mois et la santé passent
 * avant elle. Son chargement différé ne se voit donc pas comme un écran vide
 * qu'on attend, mais comme un bas de page qui se remplit — ce qui est le seul
 * cas où différer est légitime.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * SUR PILOTE, LA LISTE N'EST PAS FILTRÉE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Elle montre tous les sujets, quel que soit l'écran qui les règle. C'est la
 * règle du design, et c'est ce qui fait de cet écran la décision du jour
 * plutôt qu'un écran parmi six.
 *
 * Une liste vide n'est pas un vide à masquer : c'est une information, et la
 * meilleure qu'on puisse donner.
 */
export function ATraiter({ sujets }: { sujets: readonly SujetATraiter[] | null }) {
  // `null` : le calcul n'est pas chargé. Ni liste ni « Rien ne réclame ton
  // attention » — on ne sait pas encore, et dire le contraire serait faux.
  if (sujets === null) {
    return (
      <section className={`${styles.carte} ${styles.decisions}`} aria-labelledby="titre-a-traiter" aria-busy="true">
        <h2 id="titre-a-traiter" className={styles.titreCarte}>À faire</h2>
      </section>
    );
  }

  return (
    <section className={`${styles.carte} ${styles.decisions}`} aria-labelledby="titre-a-traiter">
      <h2 id="titre-a-traiter" className={styles.titreCarte}>
        À faire
        {sujets.length > 0 && <span className={styles.compteur}>{sujets.length} à traiter</span>}
      </h2>

      {sujets.length === 0 ? (
        <p className={styles.aideCarte}>Rien ne réclame ton attention aujourd’hui.</p>
      ) : (
        <ul className={styles.sujets}>
          {sujets.map((s) => <Sujet key={s.id} sujet={s} />)}
        </ul>
      )}
    </section>
  );
}

/** Une décision : sa gravité, son intitulé, son contexte, son action. */
function Sujet({ sujet: s }: { readonly sujet: SujetATraiter }) {
  const { intitule, contexte, action, levier } = formuler(s);
  return (
    <li className={`${styles.sujet} ${s.gravite === 'retard' ? styles.sujetRetard : ''}`}>
      <span
        className={`${styles.puce} ${
          s.gravite === 'retard' ? styles.puceRetard
          : s.gravite === 'a_faire' ? styles.puceAFaire
          : styles.puceInfo
        }`}
        aria-hidden="true"
      />
      <div className={styles.sujetCorps}>
        <span className={styles.sujetIntitule}>
          {intitule}
          {/* Le libellé porte déjà la quantité quand elle compte ; on
              n'affiche pas « 1 » qui n'apprendrait rien. */}
          <span className={`${styles.sujetGravite} ${
            s.gravite === 'retard' ? styles.graviteRetard
            : s.gravite === 'a_faire' ? styles.graviteAFaire : styles.graviteInfo}`}>
            {s.gravite === 'retard' ? 'En retard'
              : s.gravite === 'a_faire' ? 'À faire' : 'Information'}
          </span>
        </span>
        {/* Le contexte d'un sujet porte des montants dans sa phrase
            (« 5 250 € impayés, dont 43 jours de retard »). La phrase
            entière est donc masquée : y découper le montant
            demanderait au domaine de séparer prose et chiffres, ce
            qui n'est pas son rôle. Le survol la révèle. */}
        <span className={styles.sujetContexte} title={contexte}>
          <Montant>{contexte}</Montant>
        </span>
        {/* Ce que l'application a déjà préparé pour agir — la ligne
            « levier → » du handoff. */}
        {levier !== null && <span className={styles.sujetLevier} title={levier}>levier → {levier}</span>}
      </div>
      <a className={styles.sujetAction} href={adresseDuSujet(s.id, s.ecran, s.donnees)}>{action}</a>
    </li>
  );
}

/**
 * Où mène l'action d'un sujet.
 *
 * L'écran du sujet, sauf quand le geste vit ailleurs que son compteur : le
 * rappel de la facturation électronique se compte sous Obligations, avec les
 * autres échéances, mais la plateforme se renseigne dans Réglages ›
 * Facturation — « Renseigner ma plateforme » qui ouvrirait Obligations
 * obligerait à chercher le réglage une seconde fois, le reproche fait aux
 * actions rapides. De même, un barème à vérifier s'ouvre sur la section qui le
 * porte, pas sur le profil, et une obligation sur son dossier.
 */
export function adresseDuSujet(id: string, ecran: string, donnees: SujetATraiter['donnees'] = {}): string {
  if (id === 'echeance-facturation-electronique-reception') return '#/reglages/facturation';
  if (id === 'bareme-a-verifier') return '#/reglages/fiscal';
  // « Préparer la suite » ouvre la mission elle-même (lot 48), pas la liste.
  if (id.startsWith('fin-mission-') && typeof donnees['missionId'] === 'string') {
    return `#/activite/mission-${encodeURIComponent(donnees['missionId'])}`;
  }
  // Sous Obligations, le dossier de l'obligation, pas le haut de l'écran
  // (lot 53) : la première période à déclarer, la plus ancienne DES en
  // retard, l'obligation elle-même.
  if (ecran === 'obligations') {
    const cle = id.startsWith('echeance-') ? id.slice('echeance-'.length)
      : id === 'periodes-a-declarer' && typeof donnees['periode'] === 'string' ? `urssaf-${donnees['periode']}`
        : id === 'des-en-retard' && typeof donnees['depuis'] === 'string' ? `des-${donnees['depuis']}`
          : id === 'livre-recettes-incomplet' ? 'livre' : null;
    if (cle !== null) return `#/obligations/${encodeURIComponent(cle)}`;
  }
  return `#/${ecran}`;
}
