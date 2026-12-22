import { useId } from 'react';
import { useFaits } from '../../state/store';
import { controlerIban } from '../../domain/calculs/identifiants';
import { mentionsDuRegime } from '../../domain/calculs/facture';
import { emetteurDe, numeroSuivant } from '../../state/selecteurs.facture';
import { derniereDeLaSuite, lireNumero } from '../../domain/calculs/numerotation';
import { dateCourte } from '../format';
import { dateDuJour } from '../../state/selecteurs';
import type { DateISO } from '../../domain/types';
import type { ModeEmission } from '../../domain/calculs/emission';
import { Champ } from '../components/Champ';
import { Info } from '../components/Info';
import { AvecInfo } from '../components/Intitule';
import styles from './Config.module.css';
import fiscal from './Config.fiscal.module.css';

const MODES: readonly (readonly [ModeEmission, string])[] = [['freel', 'FREEL'], ['externe', 'Un autre logiciel']];

/**
 * Où te faire payer.
 *
 * `iban` existait au schéma et était même repris de l'ancienne application à
 * la migration — mais aucun écran ne le montrait et le document imprimé ne le
 * portait pas. Le client recevait une facture régulière sur laquelle rien
 * n'indiquait où envoyer l'argent.
 *
 * L'IBAN porte une clé mod-97 : une inversion de caractères se voit ici, et
 * non trois semaines plus tard en relançant un virement qui n'est jamais parti.
 */
export function Facturation() {
  const faits = useFaits((e) => e.faits);
  const entreprise = faits.entreprise;
  const modifier = useFaits((e) => e.modifierEntreprise);
  const idChamp = useId();
  const externe = entreprise.emissionFactures === 'externe';

  return (
    <>
    {/* La numérotation, carte à part au-dessus (planche, 1) : c'est le seul
        chiffre de la section, et un encadré dans la grille l'étirait sur six
        lignes. */}
    {!externe && <Numerotation />}
    <div className={styles.carte}>
      <div className={styles.formulaire}>
        {/* LE CHOIX D'ABORD (demandé le 22/11) : générer la facture, ou suivre
            celle d'un autre logiciel. Celui qui émet dans Tiime n'avait que
            deux mauvaises issues — émettre deux fois, sous deux numérotations
            qui finissent par se croiser, ou ne rien saisir et perdre le livre
            des recettes et les relances. Le même interrupteur que la
            périodicité des cotisations : deux positions, une seule tabulation. */}
        <div className={fiscal.periodicite}>
          <div>
            <p className={fiscal.periodiciteTitre}>
              <span id={`${idChamp}-emission`}>Tu émets tes factures avec</span>
              <Info libelle="Ce que ce choix change">
                {externe
                  ? <>Tu émets dans ton logiciel, et chaque facture s’enregistre dans Factures,
                    avec son numéro, ses dates, son PDF et son encaissement&nbsp;: FREEL ne lui
                    attribue aucun numéro. La numérotation et la conformité (mentions,
                    facturation électronique) relèvent alors de ce logiciel.</>
                  : <>Les mentions suivent ton régime de TVA&nbsp;: le taux des pénalités est
                    celui que la loi applique à défaut (L441-10 II), rien n’est à régler.</>}
              </Info>
            </p>
            <p className={fiscal.aide}>
              {externe ? 'Tu y émets, FREEL suit.' : 'FREEL rédige, numérote et produit le document.'}
            </p>
          </div>
          <div role="radiogroup" aria-labelledby={`${idChamp}-emission`} className={fiscal.interrupteur}>
            {MODES.map(([valeur, libelle]) => (
              <button key={valeur} type="button" role="radio"
                aria-checked={entreprise.emissionFactures === valeur}
                tabIndex={entreprise.emissionFactures === valeur ? 0 : -1}
                className={fiscal.position}
                onClick={() => modifier({ emissionFactures: valeur })}
                onKeyDown={(e) => {
                  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
                  e.preventDefault();
                  modifier({ emissionFactures: valeur === 'freel' ? 'externe' : 'freel' });
                  e.currentTarget.parentElement
                    ?.querySelector<HTMLElement>('button:not([aria-checked="true"])')?.focus();
                }}>
                {libelle}
              </button>
            ))}
          </div>
        </div>

        <Champ
          id={`${idChamp}-iban`}
          libelle="IBAN"
          aide={externe
            ? 'Ne sert qu’aux factures que FREEL produit : celles de ton logiciel portent l’IBAN que tu y as saisi.'
            : 'Figure sur tes factures, pour que le client sache où virer. Rien n’est envoyé nulle part.'}
          controle={controlerIban(entreprise.iban)}
        >
          <input id={`${idChamp}-iban`} autoComplete="off" spellCheck={false}
            value={entreprise.iban}
            onChange={(e) => modifier({ iban: e.target.value })} />
        </Champ>

        <Champ id={`${idChamp}-bic`} libelle="BIC" aide="Facultatif pour un virement SEPA.">
          <input id={`${idChamp}-bic`} autoComplete="off" spellCheck={false}
            value={entreprise.bic}
            onChange={(e) => modifier({ bic: e.target.value })} />
        </Champ>

        {/* LA PLATEFORME AGRÉÉE, UN FAIT (lot 46). Toute entreprise doit pouvoir
            RECEVOIR des factures électroniques depuis le 01/09/2026, par une
            plateforme agréée qu'elle choisit. Le rappel du Pilote ne savait pas
            si c'était fait : il se règle ici, et s'éteint. Le nom est le tien,
            saisi — l'application n'en propose aucune. */}
        <Champ id={`${idChamp}-plateforme`} libelle="Ma plateforme agréée"
          aide="Celle par laquelle tu reçois tes factures électroniques. Laisse vide si tu n’en as pas encore choisi.">
          <input id={`${idChamp}-plateforme`} autoComplete="off"
            value={entreprise.plateformeAgreee?.nom ?? ''}
            onChange={(e) => modifier({
              /* Le reste de la plateforme suit son nom : réécrire l'objet sans
                 lui perdait le jour de l'émission (schéma 38), et le rappel
                 de septembre 2027 revenait. */
              plateformeAgreee: e.target.value.trim() === ''
                ? null
                : { ...entreprise.plateformeAgreee, nom: e.target.value, depuis: entreprise.plateformeAgreee?.depuis ?? null }
            })} />
        </Champ>
        {entreprise.plateformeAgreee !== null && (
          <Champ id={`${idChamp}-plateforme-depuis`} libelle="Inscrit depuis le">
            <input id={`${idChamp}-plateforme-depuis`} type="date" max={dateDuJour()}
              value={entreprise.plateformeAgreee.depuis ?? ''}
              onChange={(e) => modifier({
                plateformeAgreee: {
                  ...entreprise.plateformeAgreee,
                  nom: entreprise.plateformeAgreee?.nom ?? '',
                  depuis: e.target.value === '' ? null : e.target.value as DateISO
                }
              })} />
          </Champ>
        )}
        {/* L'ÉMISSION, UN FAIT AUSSI (lot 73). Au 01/09/2027, une facture à
            une entreprise établie en France part par la plateforme : le jour
            de la première éteint le rappel, comme l'inscription éteint celui
            de la réception. */}
        {entreprise.plateformeAgreee !== null && (
          <Champ id={`${idChamp}-plateforme-emission`} libelle="Tes factures en partent depuis le"
            etat="Obligatoire au 1ᵉʳ septembre 2027."
            aide="Pour tes factures aux entreprises françaises. Laisse vide tant que ce n’est pas le cas.">
            <input id={`${idChamp}-plateforme-emission`} type="date" max={dateDuJour()}
              value={entreprise.plateformeAgreee.emetDepuis ?? ''}
              onChange={(e) => modifier({
                plateformeAgreee: {
                  ...entreprise.plateformeAgreee,
                  nom: entreprise.plateformeAgreee?.nom ?? '',
                  depuis: entreprise.plateformeAgreee?.depuis ?? null,
                  emetDepuis: e.target.value === '' ? null : e.target.value as DateISO
                }
              })} />
          </Champ>
        )}

        {/* L'option pour la TVA d'après les débits se porte sur la facture
            (réforme 2026-2027). Sans objet en franchise : sans TVA facturée,
            elle ne règle rien, et la proposer ferait croire le contraire. */}
        {!emetteurDe(faits).enFranchise && (
          <p className={styles.caseACocher}>
            <label>
              <input type="checkbox" checked={entreprise.optionTvaDebits}
                onChange={(e) => modifier({ optionTvaDebits: e.target.checked })} />
              {' '}J’ai opté pour le paiement de la TVA d’après les débits
            </label>
          </p>
        )}
      </div>

      {/* Le handoff montre ici la mention de franchise dans un champ. Elle
          n'est pas un réglage — la loi la dicte, et le régime la choisit —
          mais elle doit se LIRE : « posées d'office » ne disait pas lesquelles.
          Un client assujetti dans un autre État de l'Union reçoit la mention
          d'autoliquidation à la place ; elle se voit sur sa facture. */}
      {/* Avec un autre logiciel, ces mentions et cette numérotation ne sont
          plus celles de tes factures : les afficher laisserait croire que
          FREEL les garantit sur un document qu'il ne produit pas. */}
      {!externe && (
        <div className={styles.mentions}>
          <p className={styles.mentionsTitre}>
            Mentions portées sur chaque facture à un client en France
          </p>
          <ul>
            {mentionsDuRegime(
              emetteurDe(faits).enFranchise ? 'franchise' : 'tva_francaise',
              dateDuJour(),
              entreprise.optionTvaDebits
            ).map((m) => <li key={m}>{m}</li>)}
          </ul>
        </div>
      )}

      {/* Le handoff montre aussi un préfixe, un délai et un logo. Rien de cela
          n'existe dans les faits : afficher des champs qui n'écrivent nulle
          part laisserait croire à un réglage. */}
    </div>
    </>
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
    <div className={styles.carte}>
      <AvecInfo libelle="Comment la suite se déduit" info={<>
          Même forme, compteur suivant&nbsp;: FREEL continue la suite que porte ton livre, il
          n’en ouvre pas une autre.
          {datee && <> Daté ici d’aujourd’hui&nbsp;: une facture du planning porte le dernier jour du mois qu’elle facture.</>}
        </>}>
        <h3 className={styles.titreCarte}>Numérotation</h3>
      </AvecInfo>
      {suite.statut === 'refuse'
        ? <p className={fiscal.aide} role="alert">{suite.motif}</p>
        : <>
          <p className={fiscal.aide}>Ta prochaine facture portera</p>
          <p className={styles.prochainNumero}>{suite.valeur}</p>
          {derniere === null
            ? <p className={fiscal.aide}>Ta première facture&nbsp;: la suite commence ici.</p>
            : <p className={fiscal.aide}>après {derniere.numero}, ta dernière
              {derniere.emiseLe === null ? '' : <>, émise le {dateCourte(derniere.emiseLe)}</>}.</p>}
          {suite.statut === 'hypothese' && <p className={fiscal.aide}>Forme lue sur un seul numéro&nbsp;: vérifie-la.</p>}
        </>}
    </div>
  );
}
