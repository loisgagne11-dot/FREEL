import { useFaits } from '../../state/store';
import { controlerIban } from '../../domain/calculs/identifiants';
import { mentionsDuRegime } from '../../domain/calculs/facture';
import { emetteurDe, numeroSuivant } from '../../state/selecteurs.facture';
import { derniereDeLaSuite, lireNumero } from '../../domain/calculs/numerotation';
import { dateLongue } from '../format';
import { dateDuJour } from '../../state/selecteurs';
import type { DateISO } from '../../domain/types';
import type { Entreprise } from '../../state/schema';
import { Info } from '../components/Info';
import { Ligne, LigneLue, Segments, TitreSection } from './Config.ligne';
import styles from './Config.module.css';

type Plateforme = NonNullable<Entreprise['plateformeAgreee']>;
const jour = (v: string): DateISO | null => (v === '' ? null : v as DateISO);

/**
 * Réglages › Factures : qui les émet, où te payer, par où elles passent.
 *
 * `iban` existait au schéma et était même repris de l'ancienne application à
 * la migration — mais aucun écran ne le montrait et le document imprimé ne le
 * portait pas. Le client recevait une facture régulière sur laquelle rien
 * n'indiquait où envoyer l'argent. L'IBAN porte une clé mod-97 : une inversion
 * de caractères se voit ici, et non trois semaines plus tard en relançant un
 * virement qui n'est jamais parti.
 */
export function Factures() {
  const faits = useFaits((e) => e.faits);
  const e = faits.entreprise;
  const modifier = useFaits((x) => x.modifierEntreprise);
  const externe = e.emissionFactures === 'externe';
  const iban = controlerIban(e.iban);
  const pa = e.plateformeAgreee;
  const mentions = mentionsDuRegime(emetteurDe(faits).enFranchise ? 'franchise' : 'tva_francaise', dateDuJour(), e.optionTvaDebits);
  /* Le reste de la plateforme suit son nom : réécrire l'objet sans lui perdait
     le jour de l'émission (schéma 38), et le rappel de septembre 2027 revenait. */
  const noter = (champ: Partial<Plateforme>): void => modifier({
    plateformeAgreee: { ...pa, nom: pa?.nom ?? '', depuis: pa?.depuis ?? null, ...champ }
  });

  return (
    <section className={styles.carte}>
      <TitreSection titre="Factures" />
      {!externe && <Numerotation />}

      {/* Générer la facture, ou suivre celle d'un autre logiciel. Celui qui
          émet ailleurs n'avait que deux mauvaises issues : émettre deux fois,
          sous deux numérotations qui finissent par se croiser, ou ne rien
          saisir et perdre le livre des recettes et les relances. */}
      <Ligne id="emission" libelle="Émises avec" valeur={externe ? 'Un autre logiciel' : 'FREEL'}
        detail={externe ? 'tu y émets, FREEL suit' : 'FREEL rédige, numérote et produit le document'}
        aide={externe
          ? <>Tu émets dans ton logiciel, et chaque facture s’enregistre dans Factures, avec son numéro, ses
            dates, son PDF et son encaissement&nbsp;: FREEL ne lui attribue aucun numéro. La numérotation et la
            conformité (mentions, facturation électronique) relèvent alors de ce logiciel.</>
          : <>Les mentions suivent ton régime de TVA&nbsp;: le taux des pénalités est celui que la loi applique à
            défaut (L441-10 II), rien n’est à régler. Avec un autre logiciel, FREEL suit tes factures sans leur
            donner de numéro.</>}>
        <Segments libelle="Tu émets tes factures avec" valeur={e.emissionFactures === 'externe' ? 'externe' : 'freel'}
          options={[['freel', 'FREEL'], ['externe', 'Un autre logiciel']]}
          onChange={(v) => modifier({ emissionFactures: v })} />
      </Ligne>

      <Ligne id="iban" libelle="IBAN" chiffre valeur={e.iban.trim() === '' ? null : e.iban} controle={iban}
        vide="facultatif"
        souci={iban.statut === 'suspect' ? { texte: 'La clé de contrôle ne tombe pas juste', ton: 'rouge' }
          : e.iban.trim() === '' && !externe ? { texte: 'À saisir', ton: 'ambre' } : null}
        aide={externe
          ? 'Ne sert qu’aux factures que FREEL produit : celles de ton logiciel portent l’IBAN que tu y as saisi.'
          : 'Figure sur tes factures, pour que le client sache où virer. Rien n’est envoyé nulle part.'}>
        <input aria-label="IBAN" autoComplete="off" spellCheck={false} value={e.iban}
          onChange={(x) => modifier({ iban: x.target.value })} />
      </Ligne>

      <Ligne id="bic" libelle="BIC" chiffre valeur={e.bic.trim() === '' ? null : e.bic} vide="facultatif"
        aide="Facultatif pour un virement SEPA.">
        <input aria-label="BIC" autoComplete="off" spellCheck={false} value={e.bic}
          onChange={(x) => modifier({ bic: x.target.value })} />
      </Ligne>

      {/* LA PLATEFORME AGRÉÉE, UN FAIT (lot 46). Toute entreprise doit pouvoir
          RECEVOIR des factures électroniques depuis le 01/09/2026. Le nom est
          le tien, saisi : l'application n'en propose aucune. L'ÉMISSION EN EST
          UN AUSSI (lot 73) : le jour de la première éteint le rappel de 2027. */}
      <Ligne id="plateforme" libelle="Plateforme agréée" valeur={pa === null || pa.nom.trim() === '' ? null : pa.nom}
        {...(pa === null ? {} : { detail: <>
          {pa.depuis === null ? 'date d’inscription à noter' : `inscrit depuis le ${dateLongue(pa.depuis)}`}
          {'\u00a0; '}
          {pa.emetDepuis == null ? 'émission obligatoire au 1ᵉʳ septembre 2027' : `tes factures en partent depuis le ${dateLongue(pa.emetDepuis)}`}
        </> })}
        souci={pa === null ? { texte: 'À choisir, obligatoire depuis le 1ᵉʳ septembre 2026', ton: 'ambre' } : null}
        aide="Celle par laquelle tu reçois tes factures électroniques. Laisse le nom vide si tu n’en as pas encore choisi. Tes factures aux entreprises françaises devront en partir au 1ᵉʳ septembre 2027.">
        <input aria-label="Ma plateforme agréée" placeholder="Son nom" autoComplete="off" value={pa?.nom ?? ''}
          onChange={(x) => {
            if (x.target.value.trim() === '') modifier({ plateformeAgreee: null });
            else noter({ nom: x.target.value });
          }} />
        {pa !== null && (
          <>
            <label className={styles.champDate}>Inscrit depuis le
              <input type="date" max={dateDuJour()} value={pa.depuis ?? ''}
                onChange={(x) => noter({ depuis: jour(x.target.value) })} />
            </label>
            <label className={styles.champDate}>Tes factures en partent depuis le
              <input type="date" max={dateDuJour()} value={pa.emetDepuis ?? ''}
                onChange={(x) => noter({ emetDepuis: jour(x.target.value) })} />
            </label>
          </>
        )}
      </Ligne>

      {/* Pas un réglage — la loi les dicte, et le régime les choisit — mais elles
          doivent se LIRE. Un client assujetti dans un autre État de l'Union
          reçoit l'autoliquidation à la place ; elle se voit sur sa facture.
          Avec un autre logiciel, elles ne sont plus celles de tes factures :
          les afficher laisserait croire que FREEL les garantit. */}
      {!externe && (
        <Ligne id="mentions" libelle="Mentions sur chaque facture" large
          valeur={`${mentions.length} mention${mentions.length > 1 ? 's' : ''}`} detail="client en France">
          <ul className={styles.mentions}>{mentions.map((m) => <li key={m}>{m}</li>)}</ul>
        </Ligne>
      )}
    </section>
  );
}

/**
 * Le prochain numéro, LU — il ne se saisit pas.
 *
 * Le handoff le laissait modifier : un numéro tapé à la main crée un trou ou
 * un doublon, et ni l'un ni l'autre ne se rattrape une fois la facture partie.
 * Il se déduit de la dernière facture de la suite (`numerotation.ts`), et la
 * nommer permet de le vérifier sans ouvrir le livre.
 */
function Numerotation() {
  const faits = useFaits((e) => e.faits);
  const suite = numeroSuivant(faits, { emiseLe: dateDuJour() });
  const derniere = derniereDeLaSuite(faits.recettes);
  /* Une forme datée porte, pour une facture du planning, le dernier jour du
     mois facturé : le numéro montré, daté d'aujourd'hui, n'en serait pas un
     que la facture portera. On le dit plutôt que d'annoncer un numéro faux. */
  const datee = suite.statut !== 'refuse' && lireNumero(suite.valeur)?.forme.gabarit !== 'annee';
  return (
    <LigneLue chiffre
      libelle={<>Prochain numéro <Info libelle="Comment la suite se déduit">
        Même forme, compteur suivant&nbsp;: FREEL continue la suite que porte ton livre, il n’en ouvre pas une autre.
        {datee && <> Daté ici d’aujourd’hui&nbsp;: une facture du planning porte le dernier jour du mois qu’elle facture.</>}
      </Info></>}
      valeur={suite.statut === 'refuse' ? <span role="alert">{suite.motif}</span> : suite.valeur}
      {...(suite.statut === 'refuse' ? {} : { detail: <>
        {derniere === null
          ? 'ta première facture : la suite commence ici'
          : `après ${derniere.numero}${derniere.emiseLe === null ? '' : `, émise le ${dateLongue(derniere.emiseLe)}`}`}
        {suite.statut === 'hypothese' && '. Forme lue sur un seul numéro : vérifie-la.'}
      </> })} />
  );
}
