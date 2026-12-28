import { useFaits } from '../../state/store';
import { soldeEstSuivi } from '../../state/selecteurs';
import { euros } from '../../domain/types';
import { dateLongue, eur, eurExact } from '../format';
import { Montant } from '../components/Montant';
import { DateDuSolde } from './Config.ancrage';
import { Ligne, TitreSection } from './Config.ligne';
import { ClasseToutSeul, DepensesQuiReviennent } from './Config.regles';
import styles from './Config.module.css';

/**
 * Réglages › Trésorerie : ton plancher, le point de départ du solde et sa date.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DEUX FAITS QUI N'AVAIENT AUCUNE PORTE D'ENTRÉE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `soldeInitial` et `besoinMensuel` existaient dans le schéma et dans le
 * magasin, mais aucun écran ne les écrivait. Un utilisateur venu de
 * l'ancienne application héritait donc d'un solde qu'il ne pouvait pas
 * corriger, et d'une autonomie bloquée à zéro mois faute de besoin déclaré.
 * Un fait qu'on ne peut pas saisir est un fait qui restera faux.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN SOLDE N'EST UN POINT DE DÉPART QUE S'IL EST DATÉ
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Ce champ s'appelait « Solde du compte aujourd'hui », et c'était le bug : ce
 * montant contient DÉJÀ tous les encaissements et paiements passés, exactement
 * comme n'importe quel solde bancaire. L'application dérivait pourtant le
 * solde affiché en y rajoutant les recettes encaissées et les dépenses payées
 * — une seconde fois le même euro, dans le sens le plus dangereux : un solde
 * plus haut qu'il ne l'est, qui invite à se verser de l'argent déjà sorti.
 *
 * Le champ demande maintenant deux choses : le montant, ET la date à laquelle
 * il était vrai. Sans elle, l'application ne peut pas savoir ce qu'il contient
 * déjà et S'ABSTIENT de rien y ajouter (voir `domain/calculs/solde.ts`,
 * `ProvenanceSolde['sansDate']`) — le comportement d'avant que le solde ne se
 * dérive des faits. Avec elle, seuls les faits STRICTEMENT postérieurs
 * s'ajoutent : une recette encaissée hier, saisie après coup, ne s'y rajoute
 * pas ; une recette encaissée demain, si.
 */
export function Tresorerie() {
  const faits = useFaits((e) => e.faits);
  const definirSoldeInitial = useFaits((e) => e.definirSoldeInitial);
  const suivi = soldeEstSuivi(faits);
  const regles = faits.reglesClassement.length;
  const actives = [...faits.depensesRecurrentes].filter((d) => d.jusquAu === null).sort((a, b) => b.montantTtc - a.montantTtc);
  return (
    <section className={styles.carte}>
      <TitreSection titre="Trésorerie" info={<>
        Le solde de cette application vient de ta <strong>banque</strong>, pas d’un calcul. Tu indiques ici le
        point de départ&nbsp;; les mouvements d’un relevé importé, et les faits enregistrés APRÈS la date que tu
        poses, s’y ajoutent ensuite.
      </>} />
      <Securite />
      <Ligne id="solde" libelle="Solde de départ" chiffre sansOk valeur={<Montant>{eurExact(faits.soldeInitial)}</Montant>}
        detail={faits.soldeInitialAu === null ? 'sans date : rien ne s’y ajoute'
          : `le ${dateLongue(faits.soldeInitialAu)}${suivi ? ', avant ton relevé' : ''}`}
        aide={suivi
          ? <>Un relevé est importé&nbsp;: ce montant est le point de départ auquel ses mouvements s’ajoutent. <strong>Le modifier décale tout le solde.</strong></>
          : 'Le montant que tu relèves sur ton compte, à la date que tu indiques à côté.'}>
        <input aria-label={suivi ? 'Solde avant le premier mouvement importé' : 'Solde de ton compte'}
          type="number" inputMode="decimal" step="0.01" value={faits.soldeInitial}
          onChange={(e) => definirSoldeInitial(euros(Number(e.target.value) || 0))} />
        <DateDuSolde />
      </Ligne>
      <Ligne id="recurrentes" libelle="Dépenses qui reviennent" large
        valeur={actives.length === 0 ? null : `${actives.length} dépense${actives.length > 1 ? 's' : ''}`} vide="aucune"
        detail={actives.length === 0 ? undefined : actives.slice(0, 2).map((d) => d.libelle).join(', ') + (actives.length > 2 ? '…' : '')}>
        <DepensesQuiReviennent />
      </Ligne>
      <Ligne id="regles" libelle="Ce que FREEL classe tout seul" large
        valeur={regles === 0 ? null : `${regles} ligne${regles > 1 ? 's' : ''}`} vide="rien pour l’instant"
        detail={regles === 0 ? undefined : 'd’après tes réponses'}>
        <ClasseToutSeul />
      </Ligne>
    </section>
  );
}

/**
 * La trésorerie de sécurité — le seul réglage de prudence depuis le schéma 28 (décision 24).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN PLANCHER EN EUROS, ET PLUS DE PART EN POURCENTAGE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La RÉSERVE est un montant absolu : la ligne sous laquelle le compte ne
 * descend pas (D4, fait `reserve`). Une « part gardée à chaque versement » se
 * réglait à côté, au curseur, et faisait un second « à te verser » sous le
 * même nom, égal au premier seulement à 0 %. Elle s'est fondue dans la
 * réserve : qui veut garder plus relève le plancher, et l'écran ne porte plus
 * qu'un montant à se verser.
 *
 * Elle reste un plancher, jamais un pourcentage du disponible : un plancher
 * qui descend à mesure qu'on vide le compte laisserait le versement tenable
 * tout autoriser.
 */
function Securite() {
  const reserve = useFaits((e) => e.faits.reserve);
  const definirReserve = useFaits((e) => e.definirReserve);
  // Un CHAMP et non un curseur : une plage a besoin d'une borne haute, et la
  // seule disponible ici est le solde. Qui a 8 000 € en banque mais n'a pas
  // encore saisi son solde de départ ne pourrait pas se fixer 5 000 €.
  return (
    <Ligne id="securite" libelle="Trésorerie de sécurité" chiffre valeur={<Montant>{eur(reserve)}</Montant>}
      detail="jamais proposée au versement"
      aide="Le montant que tu gardes sur le compte quoi qu’il arrive. Il est retiré du disponible pour obtenir ce que tu peux te verser, et c’est le plancher tracé sur tes courbes. Pour garder plus à chaque versement, relève-le.">
      <input aria-label="Trésorerie de sécurité" type="number" inputMode="decimal" step="50" min="0" value={reserve}
        onChange={(e) => definirReserve(euros(Math.max(0, Number(e.target.value) || 0)))} />
    </Ligne>
  );
}
