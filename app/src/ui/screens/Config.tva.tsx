import { lazy, Suspense } from 'react';
import { useFaits } from '../../state/store';
import { debutTvaDuDe, moisCourant } from '../../state/selecteurs';
import { emetteurDe } from '../../state/selecteurs.facture';
import { seuilsTvaPourAnnee } from '../../domain/bareme';
import { estUtilisable, mois } from '../../domain/types';
import { eur, moisLong } from '../format';
import { jourMoisAnnee } from './Tresorerie.lecture';
import { Ligne, LigneLue, Segments, TitreSection } from './Config.ligne';
import styles from './Config.module.css';
import st from './Config.tva.passage.module.css';

/* Le graphe et les encaissements ne servent qu'à qui ouvre la ligne. */
const OrigineDeLaDate = lazy(() => import('./Config.tva.passage').then((m) => ({ default: m.OrigineDeLaDate })));

const NON_OUI = (oui: string) => [['non', 'Non'], ['oui', oui]] as const;

/**
 * Réglages › TVA. Elle était répartie sur trois sections : le numéro au Profil,
 * l'option et le régime aux Paramètres fiscaux, les débits à la Facturation. On
 * cherchait « ma TVA » et on n'en trouvait jamais qu'un tiers.
 *
 * En franchise, le régime, le rythme de 2027 et l'option pour les débits ne
 * règlent rien : les proposer ferait croire le contraire, ils se taisent. Le
 * numéro reste : une déclaration européenne de services le demande, franchise
 * comprise.
 */
export function Tva() {
  const faits = useFaits((e) => e.faits);
  const modifier = useFaits((e) => e.modifierEntreprise);
  const e = faits.entreprise;
  const due = debutTvaDuDe(faits);
  const { enFranchise } = emetteurDe(faits);
  const annee = moisCourant().slice(0, 4);
  const seuils = seuilsTvaPourAnnee(Number(annee), e.typeActivite, e.debutActivite);
  const parOption = e.tvaDepuis !== null && (due === null || e.tvaDepuis < due.mois);

  return (
    <section className={styles.carte}>
      <TitreSection titre="TVA" info={<>
        Le régime et le rythme se choisissent auprès de ton service des impôts&nbsp;: ici, tu dis ce que
        tu as choisi. Ils fixent les dates de tes déclarations dans Obligations.
      </>} />
      {enFranchise
        ? <LigneLue libelle="Tu la factures" valeur="Non, franchise en base"
          {...(estUtilisable(seuils) ? { detail: `jusqu’à ${eur(seuils.valeur.franchise)} HT encaissés par an` } : {})} />
        : <Ligne id="passage" libelle="Tu la factures depuis" large
          valeur={parOption || due === null ? moisLong(e.tvaDepuis ?? moisCourant()).toLowerCase() : `le ${jourMoisAnnee(due.le)}`}
          detail={<>
            {parOption || due === null ? 'tu as opté'
              : `seuil dépassé, sur tes prestations de ${moisLong(due.mois).toLowerCase()}`}
            <br /><span className={st.invite}>D’où vient cette date</span>
          </>}>
          <Suspense fallback={<p role="status">Chargement…</p>}><OrigineDeLaDate /></Suspense>
        </Ligne>}

      <Ligne id="numero" libelle="Numéro de TVA" chiffre valeur={e.tvaIntracom.trim() === '' ? null : e.tvaIntracom}
        vide="facultatif en franchise"
        souci={e.tvaIntracom.trim() === '' && !enFranchise ? { texte: 'À saisir, il manque sur tes factures', ton: 'ambre' } : null}
        aide="Ton numéro intracommunautaire, donné par ton service des impôts. Nécessaire aussi pour une déclaration européenne de services, y compris en franchise en base.">
        <input aria-label="Numéro de TVA" autoComplete="off" spellCheck={false} value={e.tvaIntracom}
          onChange={(x) => modifier({ tvaIntracom: x.target.value })} />
      </Ligne>

      {!enFranchise && (
        <>
          {/* « En 2026 » : le simplifié disparaît au 01/01/2027 (loi 2025-127, art. 38). */}
          <Ligne id="regime" libelle="Régime en 2026"
            valeur={e.regimeTva === 'reel_normal' ? 'Réel normal' : 'Réel simplifié'}
            detail={e.regimeTva === 'reel_normal' ? 'une CA3 chaque mois' : 'une CA12 au printemps 2027 pour 2026'}
            aide="Il se choisit auprès de ton service des impôts. Ici, tu dis ce que tu as choisi.">
            <Segments libelle="Régime de TVA en 2026" valeur={e.regimeTva}
              options={[['simplifie', 'Réel simplifié'], ['reel_normal', 'Réel normal, une CA3 par mois']]}
              onChange={(v) => modifier({ regimeTva: v })} />
          </Ligne>
          <Ligne id="ca3" libelle="À partir de 2027" valeur={e.ca3Mensuelle ? 'Chaque mois' : 'Chaque trimestre'}
            {...(e.ca3Mensuelle ? {} : { detail: 'le défaut' })}
            aide="Fixe les dates de ta CA3 dans Obligations.">
            <Segments libelle="Déclaration à partir de 2027" valeur={e.ca3Mensuelle ? 'mois' : 'trimestre'}
              options={[['trimestre', 'Chaque trimestre'], ['mois', 'Chaque mois']]}
              onChange={(v) => modifier({ ca3Mensuelle: v === 'mois' })} />
          </Ligne>
          <Ligne id="debits" libelle="TVA d’après les débits" valeur={e.optionTvaDebits ? 'Oui, tu as opté' : 'Non'}
            detail={e.optionTvaDebits ? 'tu la dois dès la facture' : 'tu la dois quand le client paie'}
            aide="L’option se porte sur chaque facture.">
            <Segments libelle="TVA d’après les débits" valeur={e.optionTvaDebits ? 'oui' : 'non'}
              options={NON_OUI('Oui, j’ai opté')} onChange={(v) => modifier({ optionTvaDebits: v === 'oui' })} />
          </Ligne>
        </>
      )}

      {/* Le franchissement des seuils se déduit des encaissements : ce champ ne
          sert qu'à l'OPTION, choisir la TVA avant d'y être tenu. Il décidait
          seul, et sans lui les factures partaient en franchise alors que la
          TVA était due. */}
      <Ligne id="option" libelle="Option avant le seuil"
        valeur={e.tvaDepuis === null ? 'Non' : `Depuis ${moisLong(e.tvaDepuis).toLowerCase()}`}
        aide={due === null
          ? 'Le franchissement des seuils est détecté d’après tes encaissements. Ne renseigne ce mois que si tu as choisi la TVA avant d’y être tenu.'
          : 'Le jour du dépassement vient de tes encaissements. Ne renseigne ce mois que pour une option antérieure.'}>
        <input aria-label="Option pour la TVA depuis" type="month" value={e.tvaDepuis ?? ''}
          onChange={(x) => modifier({
            tvaDepuis: /^\d{4}-(0[1-9]|1[0-2])$/.test(x.target.value) ? mois(x.target.value) : null
          })} />
      </Ligne>
    </section>
  );
}
