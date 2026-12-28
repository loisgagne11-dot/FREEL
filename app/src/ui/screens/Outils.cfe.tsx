import { cfeDue, CA_SANS_COTISATION_MINIMUM, declaration1447C, montantCfe, type MontantCfe, paiementCfe, type RegimeCfe, regimeCfe } from '../../domain/bareme/cfe';
import { fourchetteBaseCfe, revalorisationBaseCfe } from '../../domain/bareme/cfe.base';
import { baseVotee } from '../../domain/calculs/communeCfe';
import { euros } from '../../domain/types';
import type { Faits } from '../../state/schema';
import { caDeReferenceCfe, type ReferenceCfe } from '../../state/selecteurs.cfe';
import { lireNombre } from '../../state/selecteurs.simulateurs';
import { dateLongue } from '../format';
import type { RechercheCommune } from '../useCommuneCfe';
import { Euro, Ligne, LigneSaisie, nombre, Titre, Total } from './Outils.pieces';
import s from './Outils.module.css';

export interface SaisiesCfe { readonly base?: string; readonly taux?: string }

export interface EstimationCfe {
  readonly annee: number;
  readonly regime: RegimeCfe;
  readonly reference: ReferenceCfe | null;
  readonly base: number | null;
  /** En pour cent, comme sur l'avis. */
  readonly taux: number | null;
  readonly montant: MontantCfe | null;
}

/**
 * La CFE d'une année d'après les règles en vigueur : l'année de création, le
 * chiffre d'affaires de référence, la base votée et le taux de la commune du
 * siège — ou ce qu'on a recopié de son avis, qui l'emporte.
 */
export function estimerCfe(faits: Faits, annee: number, recherche: RechercheCommune, saisies: SaisiesCfe): EstimationCfe {
  const reference = caDeReferenceCfe(faits, annee);
  const regime = regimeCfe(faits.entreprise.debutActivite, annee, reference?.ca ?? null);
  const commune = recherche.etat === 'trouvee' ? recherche.commune : null;
  const base = saisies.base !== undefined ? lireNombre(saisies.base)
    : commune === null || reference === null ? null : baseVotee(commune, annee, reference.ca);
  const taux = saisies.taux !== undefined ? lireNombre(saisies.taux) : commune?.taux ?? null;
  const montant = !cfeDue(regime) ? { cotisation: euros(0), fraisDeGestion: euros(0), total: euros(0) }
    : base === null || taux === null ? null : montantCfe(euros(base), taux / 100);
  return { annee, regime, reference, base, taux, montant };
}

const precisionReference = (r: ReferenceCfe) => r.mois === 12 ? undefined
  : <><Euro m={r.encaisse} /> en {r.mois}&nbsp;mois, ramenés à 12</>;

export function SimulateurCfe({ faits, annee, recherche, saisies, onSaisies }: {
  readonly faits: Faits; readonly annee: number; readonly recherche: RechercheCommune;
  readonly saisies: SaisiesCfe; readonly onSaisies: (s: SaisiesCfe) => void;
}) {
  const e = estimerCfe(faits, annee, recherche, saisies);
  const due = cfeDue(e.regime);
  const commune = recherche.etat === 'trouvee' ? recherche.commune : null;
  const fourchette = e.reference === null ? null : fourchetteBaseCfe(annee, e.reference.ca);
  const hors = fourchette !== null && e.base !== null && (e.base < fourchette.min || e.base > fourchette.max);
  const avis = faits.echeances.filter((x) => x.nature === 'cfe');
  const avisDe = (a: number) => avis.filter((x) => x.echeanceLe.startsWith(String(a)));
  const montantAvis = (a: number) => avisDe(a).reduce((t, x) => t + (x.montantPaye ?? x.montant), 0);
  const dejaSaisie = avisDe(annee).length > 0;

  /* L'an prochain : la base votée, si la commune en publie une ; sinon la même
     base, relevée d'office. La référence, elle, peut changer de tranche. */
  const suivante = estimerCfe(faits, annee + 1, recherche, {
    ...saisies, ...(saisies.base === undefined ? {} : { base: String((e.base ?? 0) * (1 + (revalorisationBaseCfe(annee + 1) ?? 0))) })
  });
  const hausse = revalorisationBaseCfe(annee + 1);
  const avant = regimeCfe(faits.entreprise.debutActivite, annee - 1, caDeReferenceCfe(faits, annee - 1)?.ca ?? null);

  const precisionBase = hors && fourchette !== null
    ? <span className={s.non}>hors de la fourchette&nbsp;: de <Euro m={fourchette.min} /> à <Euro m={fourchette.max} /></span>
    : saisies.base === undefined && e.base !== null && commune !== null ? `votée pour ${annee}`
      : fourchette !== null ? <>{saisies.base === undefined && commune !== null && 'non publiée pour ta commune : '}de <Euro m={fourchette.min} /> à <Euro m={fourchette.max} /></>
        : 'sur ton avis';
  const precisionTaux = saisies.taux === undefined && commune !== null ? `total de ${commune.anneeTaux}, le dernier publié` : 'le total de ton avis';

  return (
    <section className={`${s.carte} ${s.calcul}`}>
      <div>
        <Titre info={<>
          Ton chiffre d’affaires place ta base minimum dans une fourchette nationale&nbsp;; ta commune, ou son intercommunalité, y choisit
          le montant et vote le taux. Ils viennent de l’adresse de ton siège et des fichiers publics de l’administration, un an en retard
          pour le taux. Recopie ceux de ton avis, en novembre dans ton espace professionnel des impôts, pour le montant exact. Avec un
          local, c’est sa valeur locative qui sert de base si elle dépasse ce minimum.
        </>}>Ce qui fait ta CFE</Titre>
        <div className={s.lignes}>
          {/* La commune fait le montant : elle a sa ligne. Écrite en gris sous la
              base (« votée pour… »), le propriétaire ne l'a pas vue et a demandé
              si la valeur était fiable (28/12). */}
          {due && (commune !== null || recherche.etat === 'cherche') && (
            <Ligne nom="Commune du siège" precision={<a className={s.lien} href="#/reglages/profil">Voir l’adresse</a>}>
              <span className={s.commune}>{commune?.nom ?? '…'}</span>
            </Ligne>
          )}
          {e.reference !== null
            ? <Ligne nom={`Chiffre d’affaires HT encaissé en ${e.reference.annee}`} precision={precisionReference(e.reference)}><Euro m={e.reference.ca} /></Ligne>
            : e.regime.type !== 'exonere-creation' && <Ligne nom="Chiffre d’affaires de référence">pas saisi</Ligne>}
          {e.regime.type === 'exonere-creation' && <Ligne nom="Année de création">{annee}</Ligne>}
          {due && <>
            <LigneSaisie nom="Base minimum" precision={precisionBase} valeur={saisies.base ?? (e.base === null ? '' : nombre(e.base))}
              modifie={saisies.base !== undefined} onSaisie={(t) => onSaisies({ ...saisies, base: t })} />
            <LigneSaisie nom="Taux" precision={precisionTaux} unite="%" valeur={saisies.taux ?? (e.taux === null ? '' : nombre(e.taux))}
              modifie={saisies.taux !== undefined} onSaisie={(t) => onSaisies({ ...saisies, taux: t })} />
          </>}
        </div>
        {due && Object.keys(saisies).length > 0 && commune !== null && (
          <div className={s.liens}><button type="button" className={s.lien} onClick={() => onSaisies({})}>Revenir aux valeurs de ta commune</button></div>
        )}
        {due && recherche.etat === 'sans-adresse' && (
          <p className={s.note}>Avec l’adresse de ton siège, ta commune se remplit seule. <a className={s.lien} href="#/reglages/profil">La renseigner</a></p>
        )}
        {due && recherche.etat === 'introuvable' && (
          <p className={s.note} role="status">Ta commune n’a pas été trouvée d’après ton code postal et ta ville. Recopie les deux valeurs de ton avis.</p>
        )}
      </div>

      <div>
        <Titre info={<>
          Jusqu’à <Euro m={CA_SANS_COTISATION_MINIMUM} /> de chiffre d’affaires sur douze mois, rien n’est dû&nbsp;: un euro au-dessus, tout
          l’est. L’année de création est exonérée. La base minimum n’est pas réduite la première année&nbsp;: la réduction de moitié ne joue
          que sur la valeur d’un local. La taxe des chambres de commerce ne concerne pas une activité uniquement libérale. À partir
          de <Euro m={3000} /> de CFE, un acompte de moitié se paie le 15&nbsp;juin suivant.
        </>}>{`Ta CFE de ${annee}`}</Titre>
        {!due && (
          <div className={s.seul} {...(e.regime.type === 'sous-le-seuil-de-cotisation-minimum' ? { 'data-montant': '' } : {})}>
            <Total nom="Rien à payer" montant={0}>
              <small>{e.regime.type === 'exonere-creation' ? 'l’année de création est exonérée' : '5 000 € de chiffre d’affaires ou moins'}</small>
            </Total>
          </div>
        )}
        {due && e.montant === null && (
          <p className={s.note} role="status">{recherche.etat === 'cherche' ? 'On cherche ta commune…'
            : `Il manque ${e.base === null ? (e.taux === null ? 'la base et le taux' : 'la base minimum') : 'le taux'} : recopie-${e.base === null && e.taux === null ? 'les' : e.base === null ? 'la' : 'le'} depuis ton avis.`}</p>
        )}
        {due && e.montant !== null && e.base !== null && e.taux !== null && <>
          <Ligne nom="Base × taux" precision={<><Euro m={e.base} /> × {nombre(e.taux)}&nbsp;%</>}><Euro m={e.montant.cotisation} /></Ligne>
          <div className={`${s.barre} ${s.barreCfe}`} aria-hidden="true"><i style={{ width: `${Math.min(100, e.taux)}%` }} /></div>
          <Ligne nom="Frais de gestion" precision="3 %, pour l’État"><Euro m={e.montant.fraisDeGestion} signe /></Ligne>
          <Total nom="À payer" montant={e.montant.total} estime={saisies.taux === undefined || saisies.base === undefined}>
            <small>au plus tard le {dateLongue(paiementCfe(annee).date)}</small>
          </Total>
        </>}
        <div className={s.annees}>
          {avant.type === 'exonere-creation'
            ? <Ligne nom={String(annee - 1)} precision="année de création"><Euro m={0} /></Ligne>
            : avisDe(annee - 1).length > 0 && <Ligne nom={String(annee - 1)} precision="ton avis"><Euro m={montantAvis(annee - 1)} /></Ligne>}
          {dejaSaisie && <Ligne nom={String(annee)} precision={avisDe(annee).every((x) => x.payeeLe !== null) ? 'ton avis, payé' : 'ton avis, compté dans le dû'}><Euro m={montantAvis(annee)} /></Ligne>}
          {suivante.montant !== null && (
            <Ligne nom={String(annee + 1)} precision={!cfeDue(suivante.regime) ? 'rien à payer' : hausse === null ? 'même base, même taux' : `base relevée de ${nombre(hausse * 100)} %, même taux`}>
              {cfeDue(suivante.regime) && '≈ '}<Euro m={suivante.montant.total} />
            </Ligne>
          )}
        </div>
        {due && !dejaSaisie && (
          <p className={s.note}>L’avis paraît en novembre. <a className={s.lien} href={`#/obligations/cfe-paiement-${annee}`}>Saisir l’avis</a> pour remplacer l’estimation.</p>
        )}
        {e.regime.type === 'exonere-creation' && <Declaration1447C faits={faits} annee={annee} />}
      </div>
    </section>
  );
}

/** Ce que l'année de création oblige à faire : sans elle, l'administration n'a pas de base à imposer. */
function Declaration1447C({ faits, annee }: { readonly faits: Faits; readonly annee: number }) {
  const d = declaration1447C(faits.entreprise.debutActivite, annee);
  return d === null ? null
    : <p className={s.note}>Dépose la déclaration 1447-C au plus tard le {dateLongue(d.date)}. <a className={s.lien} href="#/obligations">La voir</a></p>;
}
