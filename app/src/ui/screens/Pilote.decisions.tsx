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

/**
 * Une décision, en ligne compacte comme la maquette (`pilote-telephone.html`) :
 * l'intitulé, puis une sous-ligne qui commence par l'état — un signe et un
 * mot, la couleur seule n'excluant personne — et dit le contexte en entier,
 * puis l'action à droite.
 *
 * La tuile de gravité et la note « levier → » du handoff sont parties
 * (propriétaire, 6/12) : elles faisaient chaque ligne deux fois plus haute que
 * la maquette, et le levier, tronqué, ne se lisait pas au téléphone. Les trois
 * leviers qui étaient des conseils (seuil de TVA, plafond du micro, barème)
 * sont entrés dans le contexte ; les autres disaient ce que l'action ouvre.
 */
function Sujet({ sujet: s }: { readonly sujet: SujetATraiter }) {
  const { intitule, contexte, action } = formuler(s);
  const [signe, etat, ton] = s.gravite === 'retard' ? ['▲', 'en retard', styles.graviteRetard]
    : s.gravite === 'a_faire' ? ['◇', 'à faire', styles.graviteAFaire]
      : ['○', 'information', styles.graviteInfo];
  return (
    <li className={styles.sujet}>
      <div className={styles.sujetCorps}>
        <span className={styles.sujetIntitule}>{intitule}</span>
        {/* Le contexte n'est PAS tronqué : un essai coupait la règle de dépôt
            de la TVA par initiale (« de A à H, ou d… ») en plein milieu. */}
        <span className={styles.sujetContexte}>
          <span className={`${styles.sujetGravite} ${ton}`}><span aria-hidden="true">{signe} </span>{etat}</span>
          {contexte === '' ? null : <> · <Montant>{contexte}</Montant></>}
        </span>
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
  if (id === 'foyer-fiscal-incomplet') return '#/reglages/impot';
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
