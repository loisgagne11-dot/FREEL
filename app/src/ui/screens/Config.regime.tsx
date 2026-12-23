import { useState, type ReactNode } from 'react';
import { useFaits } from '../../state/store';
import { dateDuJour, moisCourant, periodesUrssafEffectives, vlAu } from '../../state/selecteurs';
import { finAcreDe } from '../../state/selecteurs.reglages';
import {
  type Mois, type Resolution, type TypeActivite, dateISO, estUtilisable, moisDe
} from '../../domain/types';
import {
  MINIMUM_ABATTEMENT, exonerationAcre, moisSousAcre, plafondMicro, seuilsTvaPourAnnee,
  tauxAbattement, tauxCfp, tauxCotisations, tauxVersementLiberatoire
} from '../../domain/bareme';
import { optionVlOuverte } from '../../domain/bareme/plafondVl';
import { finDuMois } from '../../domain/calculs/periode';
import {
  type DepuisQuand, changerOptionVl, prochainChangementVl
} from '../../domain/calculs/optionVl.changement';
import { dateCourte, dateLongue, eur, moisLong, pct } from '../format';
import { BlocConfirmation } from '../components/ConfirmationSurPlace';
import { Bareme } from './Config.bareme';
import { Ligne, Repli, Segments, SousTitre, TitreSection } from './Config.ligne';
import styles from './Config.module.css';

const eurHt = (v: number): string => `${eur(v)} HT`;

const TYPES_ACTIVITE: readonly { readonly id: TypeActivite; readonly libelle: string }[] = [
  { id: 'BNC', libelle: 'BNC, prestations libérales' },
  { id: 'BIC_service', libelle: 'BIC, prestations de services' },
  { id: 'BIC_vente', libelle: 'BIC, vente de marchandises' }
];

/**
 * Réglages › Régime et cotisations : ce qui décide de tes taux, puis les taux.
 *
 * Le type d'activité, la caisse et l'ACRE vivaient au Profil, la périodicité et
 * le barème aux Paramètres fiscaux : on changeait la cause sur un écran et on
 * lisait l'effet sur un autre. Le barème reste en dernier, replié : on n'y
 * touche que quand un taux officiel change.
 */
export function Regime() {
  const entreprise = useFaits((e) => e.faits.entreprise);
  const modifier = useFaits((e) => e.modifierEntreprise);
  return (
    <section className={styles.carte}>
      <TitreSection titre="Régime et cotisations" />
      <Ligne id="type" libelle="Type d’activité"
        valeur={TYPES_ACTIVITE.find((t) => t.id === entreprise.typeActivite)?.libelle}
        aide="Détermine le taux de cotisations, l’abattement et le plafond.">
        <select aria-label="Type d’activité" value={entreprise.typeActivite}
          onChange={(e) => modifier({ typeActivite: e.target.value as TypeActivite })}>
          {TYPES_ACTIVITE.map((t) => <option key={t.id} value={t.id}>{t.libelle}</option>)}
        </select>
      </Ligne>

      <Ligne id="debut" libelle="Début d’activité"
        valeur={entreprise.debutActivite === null ? null : dateLongue(entreprise.debutActivite)}
        souci={entreprise.debutActivite === null ? { texte: 'À saisir', ton: 'ambre' } : null}
        aide="La date de ton affiliation. Elle fixe la durée de l’ACRE et le plafond de ta première année.">
        <input aria-label="Début d’activité" type="date" value={entreprise.debutActivite ?? ''}
          onChange={(e) => modifier({
            debutActivite: /^\d{4}-\d{2}-\d{2}$/.test(e.target.value) ? dateISO(e.target.value) : null
          })} />
      </Ligne>

      {/* En BNC seulement : la Cipav n'affilie que des libéraux, et une activité
          BIC relève de la SSI quoi qu'on choisisse ici — un choix montré sans
          effet se croirait appliqué. Aucune liste de professions : c'est
          l'attestation qui le dit. */}
      {entreprise.typeActivite === 'BNC' && (
        <Ligne id="caisse" libelle="Caisse de retraite"
          valeur={entreprise.caisseRetraite === 'cipav' ? 'Cipav' : 'Sécurité sociale des indépendants'}
          aide="Indiquée sur ton attestation d’affiliation. La Cipav ne concerne que certaines professions libérales réglementées.">
          <select aria-label="Caisse de retraite" value={entreprise.caisseRetraite}
            onChange={(e) => modifier({ caisseRetraite: e.target.value === 'cipav' ? 'cipav' : 'ssi' })}>
            <option value="ssi">Sécurité sociale des indépendants</option>
            <option value="cipav">Cipav</option>
          </select>
        </Ligne>
      )}

      <Ligne id="periodicite" libelle="Déclaration URSSAF"
        valeur={entreprise.urssafPeriodicite === 'mensuel' ? 'Chaque mois' : 'Chaque trimestre'}
        aide="Règle l’échéancier et ce que le Pilote te demande de déclarer.">
        <Segments libelle="Déclaration URSSAF" valeur={entreprise.urssafPeriodicite}
          options={[['mensuel', 'Chaque mois'], ['trimestriel', 'Chaque trimestre']]}
          onChange={(v) => modifier({ urssafPeriodicite: v })} />
      </Ligne>

      <Acre />
      <OptionVl />
      <BaremesEnVigueur />
      <Repli id="periodes" titre="Cotisations par période" resume="les taux appliqués, leurs sources, et l’ajout d’un taux">
        <Bareme />
      </Repli>
    </section>
  );
}

/**
 * L'ACRE, son taux et sa fin, lus sur la ligne.
 *
 * L'explication vivait dans une bulle : on activait l'ACRE sans voir ni son
 * taux ni sa date de fin, alors que les deux dépendent de la date de création
 * (50 % avant le 1er juillet 2026, 25 % après). « Terminée le » dès que le mois
 * est passé : la liste des sections annonçait encore « ACRE » neuf mois après
 * sa fin. Rien n'est écrit quand la règle s'abstient : un taux inventé serait cru.
 */
function Acre() {
  const faits = useFaits((e) => e.faits);
  const modifier = useFaits((e) => e.modifierEntreprise);
  const { acre, debutActivite } = faits.entreprise;
  const taux = exonerationAcre(debutActivite);
  const fin = finAcreDe(faits);
  const connue = fin !== null && fin.statut !== 'refuse' ? fin.valeur : null;
  const finie = connue !== null && connue < moisCourant();
  const part = taux.statut === 'refuse' ? null : `${Math.round(taux.valeur * 100)} % de cotisations en moins`;
  return (
    <Ligne id="acre" libelle="ACRE"
      valeur={!acre ? 'Non' : connue === null ? 'Oui' : `${finie ? 'Terminée le' : 'Jusqu’au'} ${dateLongue(finDuMois(connue))}`}
      {...(!acre ? {} : { detail: part === null || connue === null
        ? 'Renseigne le début d’activité pour connaître le taux et la fin.'
        : finie ? `${part} jusque-là` : part })}
      aide={!acre
        ? <>Exonération partielle des cotisations les premiers trimestres, sur demande à l’URSSAF.</>
        : <FenetreAcre />}>
      <Segments libelle="ACRE" valeur={acre ? 'oui' : 'non'}
        options={[['non', 'Je ne l’ai pas eue'], ['oui', 'Je l’ai eue']]}
        onChange={(v) => modifier({ acre: v === 'oui' })} />
    </Ligne>
  );
}

/**
 * L'option pour le versement libératoire, et DEPUIS QUAND.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE CASE NE DISAIT PAS SI L'ON CORRIGE OU SI L'ON CHANGE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Décocher la case en 2026 réécrivait 2025 : la déclaration des revenus
 * passait en 5HQ, et un solde d'impôt 2025 apparaissait, que le versement
 * libératoire avait déjà payé. Or décocher veut dire deux choses : « je n'ai
 * jamais opté » — corriger, tout se recalcule — ou « je renonce » — ce qui ne
 * vaut qu'au 1er janvier suivant. La question se pose sur place, à la bascule ;
 * rien n'est écrit avant la réponse.
 *
 * Le geste qui ne réécrit rien passe devant ; la correction, qui réécrit les
 * années passées, reste possible en second. L'année de création, seule la
 * correction a un sens : l'option demandée dans les trois mois vaut dès le
 * début.
 *
 * La ligne montre la dernière option choisie ; tant qu'elle ne vaut pas
 * encore, le détail dit à partir de quand.
 */
function OptionVl() {
  const entreprise = useFaits((e) => e.faits.entreprise);
  const modifier = useFaits((e) => e.modifierEntreprise);
  const [demande, setDemande] = useState<boolean | null>(null);
  const courant = moisCourant();
  const annee = Number(courant.slice(0, 4));
  const actuelle = { versementLiberatoire: entreprise.versementLiberatoire, historiqueVl: entreprise.historiqueVl };
  const creation = entreprise.debutActivite?.startsWith(String(annee)) === true;
  // Passé le 30 septembre, un changement demandé maintenant ne vaut qu'au
  // 1ᵉʳ janvier de l'année d'après : proposer « 1ᵉʳ janvier prochain » en
  // novembre faisait noter une option que l'administration n'appliquera pas.
  // Celui qui enregistre une option demandée à temps garde ce choix-là.
  // L'année ouverte se lit à la même règle que le comparateur et la liste de
  // fin d'année ; la création a son propre choix, plus haut.
  const anneeDeFin = optionVlOuverte(dateDuJour(), null).annee - 1;
  const tardif = anneeDeFin > annee;

  /** `fin` : la dernière année qui garde l'ancienne option. */
  function choisir(depuis: DepuisQuand, fin: number = annee): void {
    if (demande !== null) modifier(changerOptionVl(actuelle, demande, depuis, fin));
    setDemande(null);
  }

  const taux = tauxVersementLiberatoire(courant, entreprise.typeActivite);
  const oui = taux.statut === 'refuse' ? 'Oui' : `Oui, ${pct(taux.valeur)} du CA`;
  const prochain = prochainChangementVl(actuelle, courant);

  return (
    <Ligne id="vl" libelle="Versement libératoire de l’impôt"
      valeur={entreprise.versementLiberatoire ? oui : 'Non, impôt au barème'}
      {...(prochain === null ? {} : { detail: <ResumeVl type={entreprise.typeActivite} prochain={prochain} /> })}
      aide={
        <>
          Avec lui, l’impôt est payé à chaque déclaration et rien n’est dû au barème
          progressif. C’est l’un ou l’autre, jamais les deux.
        </>
      }>
      <Segments libelle="Versement libératoire de l’impôt"
        valeur={(demande ?? entreprise.versementLiberatoire) ? 'oui' : 'non'}
        options={[['non', 'Non, au barème'], ['oui', oui]]}
        onChange={(v) => setDemande((v === 'oui') === entreprise.versementLiberatoire ? null : v === 'oui')} />
      {demande !== null && (
        <BlocConfirmation
          ton="prudence"
          consequence={<>Depuis quand&nbsp;?</>}
          complement={creation
            ? <>L’année de création, l’option demandée dans les trois mois qui suivent vaut dès le début de l’activité.</>
            : tardif
              ? (
                <>
                  Tu optes ou tu renonces au plus tard le 30&nbsp;septembre&nbsp;: demandé
                  maintenant, le changement prend effet au 1<sup>er</sup>&nbsp;janvier {annee + 2}.{' '}
                  <button type="button" className={styles.lienBouton} onClick={() => choisir('janvier', annee)}>
                    Demandé avant le 30&nbsp;septembre&nbsp;: à partir du 1<sup>er</sup>&nbsp;janvier {annee + 1}
                  </button>
                </>
              )
              : <>Tu optes ou tu renonces au plus tard le 30&nbsp;septembre&nbsp;; le changement prend effet au 1<sup>er</sup>&nbsp;janvier suivant.</>}
          {...(creation ? {} : {
            aLaPlace: {
              libelle: `À partir du 1ᵉʳ janvier ${anneeDeFin + 1} (je change d’option)`,
              onChoisir: () => choisir('janvier', anneeDeFin)
            }
          })}
          libelleConfirmer="Depuis le début de mon activité (je corrige une erreur)"
          libelleGarder="Annuler"
          onConfirmer={() => choisir('debut')}
          onGarder={() => setDemande(null)}
        />
      )}
    </Ligne>
  );
}

/** Une option choisie qui ne vaut pas encore : ce qui change, et à partir de quand. */
function ResumeVl(
  { type, prochain }: {
    readonly type: TypeActivite;
    readonly prochain: { readonly le: Mois; readonly actif: boolean };
  }
) {
  const taux = tauxVersementLiberatoire(moisCourant(), type);
  const part = taux.statut !== 'refuse' && <> ({pct(taux.valeur)} du chiffre d’affaires)</>;
  const le = `1ᵉʳ ${moisLong(prochain.le)}`;
  return prochain.actif
    ? <>À partir du {le}, impôt payé à chaque déclaration{part}&nbsp;; d’ici là, au barème.</>
    : <>À partir du {le}, impôt au barème&nbsp;; d’ici là, payé à chaque déclaration{part}.</>;
}

/**
 * La fenêtre d'ACRE, écrite en clair.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE DATE SE RECOUPE, UN BOOLÉEN NE SE RECOUPE PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La durée d'exonération était calculée sans jamais être montrée : personne
 * ne pouvait voir qu'elle courait un trimestre de trop, et un mois d'ACRE en
 * trop, c'est la moitié des cotisations de ce mois-là qui n'est pas
 * provisionnée. Affichée, elle se compare à l'attestation URSSAF en un coup
 * d'œil.
 *
 * Rien n'est écrit quand la règle refuse : une date inventée serait recoupée
 * puis crue.
 */
function FenetreAcre() {
  const faits = useFaits((e) => e.faits);
  const fin = finAcreDe(faits);
  if (fin === null || fin.statut === 'refuse') return null;

  return (
    <>
      Exonération jusqu’au <strong>{jourNumerique(finDuMois(fin.valeur))}</strong>{' '}
      inclus, puis taux plein — jusqu’à la fin du 3<sup>e</sup> trimestre civil suivant
      celui de l’affiliation. À recouper avec ton attestation URSSAF.
      {fin.statut === 'hypothese' && ' Règle extrapolée, non publiée pour cette période.'}
    </>
  );
}

/**
 * « 30/09/2026 » : la forme de l'attestation URSSAF, avec laquelle la date se
 * recoupe — « 30 sept. 2026 » obligerait à traduire avant de comparer.
 */
function jourNumerique(d: string): string {
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
}

/** Une valeur du barème, en lecture seule : un fait publié, pas un réglage. */
function ValeurBareme(
  { libelle, resolution, formater, aide }: {
    libelle: string;
    resolution: Resolution<number>;
    formater: (v: number) => string;
    aide: ReactNode;
  }
) {
  return (
    <div className={styles.valeurBareme}>
      <dt>{libelle}</dt>
      {/* Un refus se dit : « — » et le motif, jamais un zéro qui passerait
          pour un taux nul. */}
      <dd className={styles.chiffreBareme}>{estUtilisable(resolution) ? formater(resolution.valeur) : '—'}</dd>
      <dd className={styles.aide}>
        {resolution.statut === 'refuse' ? resolution.motif : aide}
        {resolution.statut === 'hypothese' ? ' (hypothèse)' : ''}
      </dd>
    </div>
  );
}

/**
 * Les valeurs du barème en vigueur ce mois-ci.
 *
 * Aucun bouton « Mettre à jour » : les barèmes sont dans le code, et un bouton
 * sans effet ferait croire qu'on les rafraîchit depuis une source en ligne.
 * La carte relit les mêmes fonctions que les calculs — une seconde lecture
 * du barème finirait par afficher un taux que l'application n'applique pas.
 */
function BaremesEnVigueur() {
  const faits = useFaits((e) => e.faits);
  const { typeActivite, debutActivite, acre } = faits.entreprise;
  const courant = moisCourant();
  const versementLiberatoire = vlAu(faits, courant);
  const periodes = periodesUrssafEffectives(faits);

  const sousAcre = acre && debutActivite !== null
    && moisSousAcre(moisDe(debutActivite), courant);
  const tauxPlein = tauxCotisations(courant, typeActivite, false, periodes, debutActivite);
  const tauxEffectif = sousAcre
    ? tauxCotisations(courant, typeActivite, true, periodes, debutActivite)
    : tauxPlein;

  const abattement = tauxAbattement(courant, typeActivite);
  const plafond = plafondMicro(courant, typeActivite, debutActivite);
  const plafondPlein = plafondMicro(courant, typeActivite, null);
  const proratise = estUtilisable(plafond) && estUtilisable(plafondPlein)
    && plafond.valeur !== plafondPlein.valeur;
  const seuils = seuilsTvaPourAnnee(Number(courant.slice(0, 4)), typeActivite, debutActivite);
  const franchise: Resolution<number> = estUtilisable(seuils)
    ? { ...seuils, valeur: seuils.valeur.franchise }
    : seuils;

  const verifieLe = estUtilisable(tauxPlein) ? tauxPlein.verifieLe : null;

  return (
    <>
      <SousTitre
        info={<>Abattement, cotisations, plafonds, seuil de TVA&nbsp;: tirés des textes publiés, avec leurs sources dans « Cotisations par période ».</>}
        {...(verifieLe === null ? {} : { cote: <>vérifiés le {dateCourte(verifieLe)}</> })}>
        Taux et seuils en {courant.slice(0, 4)}
      </SousTitre>
      <dl className={styles.grilleBareme}>
        <ValeurBareme libelle="Abattement forfaitaire" resolution={abattement}
          formater={pct}
          aide={`Minimum ${eur(MINIMUM_ABATTEMENT)}. Le reste est ta base imposable.`} />
        <ValeurBareme libelle="Taux de cotisations" resolution={tauxEffectif}
          formater={pct}
          aide={sousAcre && estUtilisable(tauxPlein) && estUtilisable(tauxEffectif)
            ? `Taux plein ${pct(tauxPlein.valeur)} → ${pct(tauxEffectif.valeur)} avec l’ACRE`
            : 'Taux plein, hors ACRE'} />
        <ValeurBareme libelle="Versement libératoire"
          resolution={tauxVersementLiberatoire(courant, typeActivite)} formater={pct}
          aide={versementLiberatoire
            ? 'Tu as opté : prélevé à chaque déclaration'
            : 'Seulement si tu as opté ci-dessus'} />
        <ValeurBareme libelle="Formation professionnelle (CFP)"
          resolution={tauxCfp(courant, typeActivite)} formater={pct}
          aide="Contribution due avec les cotisations." />
        <ValeurBareme libelle="Plafond micro" resolution={plafond} formater={eurHt}
          aide={proratise
            ? 'Proratisé sur ta première année d’activité'
            : 'Chiffre d’affaires annuel hors taxes à ne pas dépasser.'} />
        <ValeurBareme libelle="Seuil de franchise de TVA" resolution={franchise}
          formater={eurHt}
          aide="Au-delà, la TVA s’applique ; l’application te prévient en approchant." />
      </dl>
    </>
  );
}
