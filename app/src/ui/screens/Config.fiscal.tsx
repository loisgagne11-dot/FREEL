import { useId, type ReactNode } from 'react';
import { useFaits } from '../../state/store';
import {
  moisCourant, periodesUrssafEffectives, debutTvaDuDe, vlAu
} from '../../state/selecteurs';
import { estUtilisable, mois, moisDe, type Resolution } from '../../domain/types';
import {
  MINIMUM_ABATTEMENT, moisSousAcre, plafondMicro, seuilsTvaPourAnnee,
  tauxAbattement, tauxCfp, tauxCotisations, tauxVersementLiberatoire
} from '../../domain/bareme';
import { dateCourte, eur, moisLong, pct } from '../format';
import { jourMoisAnnee } from './Tresorerie.lecture';
import { Champ } from '../components/Champ';
import { emetteurDe } from '../../state/selecteurs.facture';
import { Bareme } from './Config.bareme';
import { Info } from '../components/Info';
import { AvecInfo } from '../components/Intitule';
import styles from './Config.module.css';
import fiscal from './Config.fiscal.module.css';

/**
 * Le contenu de la section « Paramètres fiscaux » : le régime déclaratif, le
 * foyer, puis la table du barème.
 *
 * Le barème arrive en dernier : c'est la plus longue pièce, et on n'y touche
 * que quand un taux officiel change, alors que la périodicité et le foyer se
 * règlent à l'ouverture du compte.
 */
export function Fiscal() {
  return (
    <>
      <BaremesEnVigueur />
      <Declaration />
      <TaTva />
      <Bareme />
    </>
  );
}

function Declaration() {
  const entreprise = useFaits((e) => e.faits.entreprise);
  const faits = useFaits((e) => e.faits);
  const modifier = useFaits((e) => e.modifierEntreprise);
  const tvaDue = debutTvaDuDe(faits)?.mois ?? null;
  const idChamp = useId();

  return (
    <div className={styles.carte}>
      <div className={styles.formulaire}>
        <div className={fiscal.periodicite}>
          <div>
            <p className={fiscal.periodiciteTitre}>
              <span id={`${idChamp}-periodicite`}>Périodicité des cotisations</span>
              <Info libelle="Ce que règle la périodicité">
                Rythme de déclaration URSSAF — elle règle l’échéancier et ce que le
                Pilote te demande de déclarer.
              </Info>
            </p>
          </div>
          <div role="radiogroup" aria-labelledby={`${idChamp}-periodicite`}
            className={fiscal.interrupteur}>
            {([['mensuel', 'Mensuelle'], ['trimestriel', 'Trimestrielle']] as const).map(([valeur, libelle]) => (
              <button key={valeur} type="button" role="radio"
                aria-checked={entreprise.urssafPeriodicite === valeur}
                // Une seule position est dans l'ordre de tabulation, comme un
                // groupe radio natif : les flèches choisissent l'autre.
                tabIndex={entreprise.urssafPeriodicite === valeur ? 0 : -1}
                className={fiscal.position}
                onClick={() => modifier({ urssafPeriodicite: valeur })}
                onKeyDown={(e) => {
                  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
                    e.preventDefault();
                    modifier({
                      urssafPeriodicite: valeur === 'mensuel' ? 'trimestriel' : 'mensuel'
                    });
                    const autre = e.currentTarget.parentElement?.querySelector<HTMLElement>(
                      `button:not([aria-checked="true"])`
                    );
                    autre?.focus();
                  }
                }}>
                {libelle}
              </button>
            ))}
          </div>
        </div>

        {/* Le franchissement des seuils se déduit des encaissements : ce champ
            ne sert plus qu'à l'OPTION — choisir la TVA avant d'y être tenu. Il
            décidait seul, et sans lui les factures partaient en franchise
            alors que la TVA était due. */}
        <Champ
          id={`${idChamp}-tva`}
          libelle="Option pour la TVA depuis (facultatif)"
          aide={tvaDue === null
            ? 'Le franchissement des seuils est détecté d’après tes encaissements. Ne renseigne ce mois que si tu as choisi la TVA avant d’y être tenu.'
            : `C’est le jour du dépassement, d’après tes encaissements : tes factures portent la TVA depuis les prestations de ${moisLong(tvaDue).toLowerCase()}. Ne renseigne ce mois que pour une option antérieure.`}
          {...(tvaDue === null ? {} : { etat: `TVA due depuis le ${jourMoisAnnee(debutTvaDuDe(faits)?.le ?? `${tvaDue}-01`)}.` })}
        >
          <input id={`${idChamp}-tva`} type="month" value={entreprise.tvaDepuis ?? ''}
            onChange={(e) => modifier({
              tvaDepuis: /^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value)
                ? mois(e.target.value)
                : null
            })} />
        </Champ>

      </div>
    </div>
  );
}

/**
 * Ta TVA : le régime de 2026 et l'option CA3 mensuelle, dans leur carte.
 *
 * LE RÉGIME ET L'OPTION EXISTAIENT DANS LES FAITS (schéma 25), SANS
 * ÉCRAN : la frise datait la CA12 ou la CA3 d'après un défaut que
 * personne ne pouvait corriger. Masqués en franchise : sans TVA
 * facturée, ils ne règlent rien, et les proposer ferait croire le
 * contraire. Le choix se fait auprès du service des impôts : ici, on
 * dit ce qu'on a choisi.
 */
function TaTva() {
  const entreprise = useFaits((e) => e.faits.entreprise);
  const faits = useFaits((e) => e.faits);
  const modifier = useFaits((e) => e.modifierEntreprise);
  const tvaDue = debutTvaDuDe(faits)?.mois ?? null;
  const idChamp = useId();
  if (emetteurDe(faits).enFranchise) return null;
  return (
    <div className={styles.carte}>
      <AvecInfo libelle="Ce que règlent ces choix" info={<>
          Ces choix fixent les dates de ta frise d’obligations. Ils se font auprès de ton
          service des impôts&nbsp;: ici, tu dis ce que tu as choisi.
        </>}>
        <h3 className={styles.titreCarte}>Ta TVA</h3>
      </AvecInfo>
      <div className={styles.formulaire}>
        {/* Une liste, pas un interrupteur : chaque régime dit ce qu'il fait
            déclarer (planche `reglages-facturation`, 3). « En 2026 » : le
            simplifié disparaît au 01/01/2027 (loi 2025-127, art. 38). */}
        <fieldset className={styles.regimes}>
          {/* Nommé pour le lecteur d'écran seulement : le titre « Ta TVA » le
              dit déjà à l'œil, et la planche n'en porte pas d'autre. */}
          <legend className={styles.pourLecteur}>Ton régime de TVA en 2026</legend>
          {(tvaDue ?? entreprise.tvaDepuis) !== null && (
            <p className={fiscal.aide}>Tu factures la TVA depuis {moisLong(tvaDue ?? entreprise.tvaDepuis ?? mois('2026-01')).toLowerCase()}.</p>
          )}
          {([
            ['simplifie', 'Réel simplifié', 'une CA12 au printemps 2027 pour 2026'],
            ['reel_normal', 'Réel normal', 'une CA3 chaque mois']
          ] as const).map(([valeur, libelle, detail]) => (
            <label key={valeur}>
              <input type="radio" name={`${idChamp}-regime`} checked={entreprise.regimeTva === valeur}
                onChange={() => modifier({ regimeTva: valeur })} />
              <span>{libelle}<small>{detail}</small></span>
            </label>
          ))}
        </fieldset>
        {/* L'interrupteur de la planche, comme l'ACRE au Profil : on lit ce
            que l'option change avant de la basculer. */}
        <div className={`${styles.interrupteur} ${styles.pleineLargeur}`}>
          <span className={styles.interrupteurTexte}>
            <label htmlFor={`${idChamp}-ca3`} className={styles.interrupteurLibelle}>
              À partir de 2027, déclarer chaque mois
            </label>
            <span className={styles.interrupteurResume}>sinon chaque trimestre, le défaut</span>
          </span>
          <span className={styles.basculeEtEtat}>
            <input id={`${idChamp}-ca3`} type="checkbox" role="switch" checked={entreprise.ca3Mensuelle}
              onChange={(e) => modifier({ ca3Mensuelle: e.target.checked })} />
            {/* L'état en clair, comme la planche : une bascule seule ne dit pas
                laquelle de ses deux positions vaut « oui ». */}
            <span className={styles.etatInterrupteur} aria-hidden="true">{entreprise.ca3Mensuelle ? 'Oui' : 'Non'}</span>
          </span>
        </div>
      </div>
    </div>
  );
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
    <div className={fiscal.valeur}>
      <dt>{libelle}</dt>
      {/* Un refus se dit : « — » et le motif, jamais un zéro qui passerait
          pour un taux nul. */}
      <dd className={fiscal.chiffre}>
        {estUtilisable(resolution) ? formater(resolution.valeur) : '—'}
      </dd>
      <dd className={fiscal.aide}>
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
    <section className={fiscal.baremes} aria-labelledby="baremes-vigueur">
      <header className={fiscal.bandeau}>
        <AvecInfo libelle="D’où viennent ces barèmes" info={<>
            Abattement, cotisations, plafonds, seuil TVA — tirés des textes publiés,
            sources dans la table des cotisations ci-dessous.
          </>}>
        <h3 id="baremes-vigueur" className={fiscal.bandeauTitre}>Barèmes {courant.slice(0, 4)} en vigueur</h3>
      </AvecInfo>
        {verifieLe !== null && <p className={fiscal.aide}>Vérifiés le {dateCourte(verifieLe)}.</p>}
      </header>
      <dl className={fiscal.grille}>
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
            : 'Seulement si tu as opté (Profil & statut)'} />
        <ValeurBareme libelle="Formation professionnelle (CFP)"
          resolution={tauxCfp(courant, typeActivite)} formater={pct}
          aide="Contribution due avec les cotisations." />
        <ValeurBareme libelle="Plafond micro" resolution={plafond} formater={eur}
          aide={proratise
            ? 'Proratisé sur ta première année d’activité'
            : 'Chiffre d’affaires annuel à ne pas dépasser.'} />
        <ValeurBareme libelle="Seuil de franchise de TVA" resolution={franchise}
          formater={eur}
          aide="Au-delà, la TVA s’applique ; l’application te prévient en approchant." />
      </dl>
    </section>
  );
}
