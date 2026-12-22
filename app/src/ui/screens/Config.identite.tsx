import { useFaits } from '../../state/store';
import { controlerSiret } from '../../domain/calculs/identifiants';
import { emetteurDe } from '../../state/selecteurs.facture';
import { Ligne, TitreSection, type Souci } from './Config.ligne';
import styles from './Config.module.css';

const A_SAISIR: Souci = { texte: 'À saisir', ton: 'ambre' };
const texte = (s: string): string | null => (s.trim() === '' ? null : s);

/**
 * Réglages › Identité : ce qui te nomme sur un document.
 *
 * Chaque champ écrit directement dans les faits, sans bouton « Enregistrer ».
 * L'ancienne version avait un formulaire à valider, et la moitié des champs
 * n'étaient jamais persistés faute de clic — l'utilisateur croyait avoir
 * renseigné son régime alors que les calculs tournaient encore sur le défaut.
 *
 * Le SIRET est contrôlé, pas seulement demandé : une mention erronée vaut
 * mention absente, à 15 € par mention et par facture, et la clé de Luhn voit la
 * faute de frappe hors ligne. L'avertissement ne bloque rien : une clé qui ne
 * tombe pas juste dit « improbable », jamais « faux ».
 */
export function Identite() {
  const faits = useFaits((e) => e.faits);
  const modifier = useFaits((e) => e.modifierEntreprise);
  const e = faits.entreprise;
  const siret = controlerSiret(e.siret);
  const sansAdresse = e.adresse.trim() === '' && e.ville.trim() === '' && e.codePostal.trim() === '';
  const lieu = `${e.codePostal} ${e.ville}`.trim();
  return (
    <section className={styles.carte}>
      <TitreSection titre="Identité" />
      <Ligne id="nom" libelle="Nom commercial" valeur={texte(e.nom)} souci={e.nom.trim() === '' ? A_SAISIR : null}
        aide="Celui que portent tes factures.">
        <input aria-label="Nom commercial" value={e.nom} onChange={(x) => modifier({ nom: x.target.value })} />
      </Ligne>

      <Ligne id="siret" libelle="SIRET" chiffre valeur={texte(e.siret)} controle={siret}
        souci={e.siret.trim() === '' ? A_SAISIR
          : siret.statut === 'suspect' ? { texte: 'La clé de contrôle ne tombe pas juste', ton: 'rouge' } : null}
        aide="Quatorze chiffres. Il figure sur toutes tes factures.">
        <input aria-label="SIRET" inputMode="numeric" value={e.siret}
          onChange={(x) => modifier({ siret: x.target.value })} />
      </Ligne>

      {/* Elle n'était saisissable nulle part alors que `etatFacture` bloque
          l'émission sans elle : une entreprise créée ici ne pouvait émettre
          aucune facture. */}
      <Ligne id="adresse" libelle="Adresse" valeur={sansAdresse ? null : texte(e.adresse) ?? lieu}
        {...(texte(e.adresse) === null || lieu === '' ? {} : { detail: lieu })}
        souci={e.adresse.trim() === '' || e.ville.trim() === '' ? (sansAdresse ? A_SAISIR : { texte: 'À compléter', ton: 'ambre' }) : null}
        aide="Obligatoire sur tes factures.">
        <input aria-label="Adresse" placeholder="Numéro et rue" autoComplete="street-address" value={e.adresse}
          onChange={(x) => modifier({ adresse: x.target.value })} />
        <input aria-label="Code postal" placeholder="Code postal" inputMode="numeric" autoComplete="postal-code"
          value={e.codePostal} onChange={(x) => modifier({ codePostal: x.target.value })} />
        <input aria-label="Ville" placeholder="Ville" autoComplete="address-level2" value={e.ville}
          onChange={(x) => modifier({ ville: x.target.value })} />
      </Ligne>

      {/* Même fait que celui que lit le dossier TVA, qui le demandait au
          dernier moment, le jour où la date de dépôt l'exigeait. */}
      <Ligne id="nom-famille" libelle="Nom de famille" valeur={texte(e.nomExploitant)} vide="facultatif"
        souci={e.nomExploitant.trim() === '' && !emetteurDe(faits).enFranchise ? A_SAISIR : null}
        aide="Son initiale fixe le jour de dépôt de ta CA3. L’enseigne ne compte pas.">
        <input aria-label="Nom de famille" autoComplete="family-name" value={e.nomExploitant}
          onChange={(x) => modifier({ nomExploitant: x.target.value })} />
      </Ligne>

      <Ligne id="prenom" libelle="Prénom" valeur={texte(e.prenom)} vide="facultatif"
        aide="Pour te saluer sur le Pilote. Il ne figure sur aucun document.">
        <input aria-label="Prénom" autoComplete="given-name" value={e.prenom}
          onChange={(x) => modifier({ prenom: x.target.value })} />
      </Ligne>
    </section>
  );
}
