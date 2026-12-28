import { comparerRegimes } from '../../domain/calculs/comparateurVl';
import { detailImpotFoyer } from '../../domain/calculs/impotDuFoyer.detail';
import { optionVlOuverte, plafondRfrVersementLiberatoire } from '../../domain/bareme/plafondVl';
import { type DateISO, euros } from '../../domain/types';
import type { Faits } from '../../state/schema';
import { moisCourant, vlAu } from '../../state/selecteurs';
import { foyerDuComparateur, type RevenuDUneAnnee } from '../../state/selecteurs.simulateurs';
import { dateLongue } from '../format';
import { Euro, Ligne, NatureDuCa, pourcent, Reponse, Seuil } from './Outils.pieces';
import s from './Outils.module.css';

/**
 * « Si t'es éligible tu le prends, sinon non » (propriétaire, 22/12) : l'écran
 * répond oui ou non. Le droit vient du revenu de N−2, le gain de l'année en
 * cours — les deux déjà remplis dans l'onglet Impôt, où ils se changent.
 */
export function SimulateurVl({ faits, revenu, maintenant, aujourdhui, onRevenus }: {
  readonly faits: Faits;
  /** Le revenu d'une année, essais de l'onglet Impôt compris. */
  readonly revenu: (annee: number) => RevenuDUneAnnee;
  readonly maintenant: Date;
  readonly aujourdhui: DateISO;
  readonly onRevenus: (annee: number) => void;
}) {
  const courante = maintenant.getFullYear();
  const { annee: option, limite } = optionVlOuverte(aujourdhui, faits.entreprise.debutActivite);
  const anneeDuDroit = option - 2;
  const droit = revenu(anneeDuDroit);
  const ici = revenu(courante);
  const deja = vlAu(faits, moisCourant(maintenant));
  const question = `${deja ? 'Le garder' : 'L’avoir'} en ${option} ?`;

  const detail = detailImpotFoyer(droit.entrees, droit.mois, droit.type);
  const plafond = plafondRfrVersementLiberatoire(option, droit.entrees.parts);
  const comparaison = comparerRegimes(euros(ici.entrees.ca), ici.mois, ici.type, foyerDuComparateur(ici.entrees));
  const info = <>
    Le versement libératoire remplace l’impôt de ton activité par un pourcentage de ton chiffre d’affaires. Pour {option}, c’est le
    revenu fiscal de référence de {anneeDuDroit} qui compte, en première page de ton avis de {anneeDuDroit + 1}&nbsp;: ton revenu
    imposable, versements PER rajoutés. Le plafond est le haut de la deuxième tranche, par part{plafond.statut === 'hypothese'
      && ', estimé au dernier barème publié'}. Tes autres revenus restent imposés, au taux calculé avec ton activité.
    {option > courante + 1 && <> Pour {courante + 1}, la demande est close depuis le 30&nbsp;septembre.</>} Un écart serré ne se
    tranche pas ici&nbsp;: le simulateur d’impots.gouv.fr reste l’arbitre.
  </>;
  const changer = (
    <button type="button" className={s.lien} onClick={() => onRevenus(anneeDuDroit)}>Changer tes revenus de {anneeDuDroit}</button>
  );

  const refus = detail.statut === 'refuse' ? detail.motif : plafond.statut === 'refuse' ? plafond.motif
    : comparaison.statut === 'refuse' ? comparaison.motif : null;
  const inconnu = droit.foyer.partsFiscales === null || droit.foyer.autresRevenusFoyer === null;
  if (refus !== null || inconnu || ici.ca === null || detail.statut === 'refuse' || plafond.statut === 'refuse' || comparaison.statut === 'refuse') {
    return (
      <Reponse question={question} info={info} verdict="On ne peut pas encore répondre."
        suite={<p>{refus ?? (inconnu
          ? <>Il manque tes parts ou les autres revenus de ton foyer. <a className={s.lien} href="#/reglages/impot">Les renseigner</a></>
          : <>Il manque ton chiffre d’affaires de {courante}.</>)}</p>}>
        {refus === null && !inconnu && <button type="button" className={s.lien} onClick={() => onRevenus(courante)}>Le saisir</button>}
      </Reponse>
    );
  }

  /* L'euro inférieur pour le plafond, l'euro entier pour le revenu, comme sur
     l'avis : 73 287,50 € arrondis à 73 288 € diraient « ouvert » à qui le
     dépasse d'un euro. */
  const rfr = Math.round(detail.valeur.revenuFiscalDeReference);
  const seuil = Math.floor(plafond.valeur);
  const c = comparaison.valeur;
  const ecart = Math.round(c.ecart);
  const eligible = rfr <= seuil;
  const verdict = !eligible ? <>Non, <Euro m={rfr - seuil} /> au‑dessus du plafond.</>
    : ecart < 0 ? <>Oui, <Euro m={-ecart} /> d’impôt en moins.</>
      : ecart > 0 ? <>Non, tu paierais <Euro m={ecart} /> de plus.</>
        : <>Au choix&nbsp;: l’impôt est le même.</>;
  const suite = deja
    ? eligible ? (ecart > 0 ? `Tu l’as aujourd’hui : à quitter au plus tard le ${dateLongue(limite)}.` : 'Rien à redemander : l’option se reconduit.')
      : `Tu l’as aujourd’hui : elle s’arrêterait le 1ᵉʳ janvier ${option}.`
    : !eligible ? `Prochaine demande au plus tard le ${dateLongue(limite)}.`
      : ecart < 0 ? `À demander à l’Urssaf au plus tard le ${dateLongue(limite)}.`
        : `Tu y as droit, sans y gagner. Demande possible jusqu’au ${dateLongue(limite)}.`;
  const versement = { m: c.versementLiberatoire, nom: 'à l’Urssaf' };
  const autres = { m: c.autresRevenusAvecVersement, nom: 'sur tes autres revenus' };
  const [grand, petit] = versement.m >= autres.m ? [versement, autres] : [autres, versement];
  const lignes = [
    <Ligne key="bareme" nom="Au barème"><Euro m={c.foyerAuBareme} /></Ligne>,
    <Ligne key="vl" nom="Avec le versement libératoire" precision={petit.m >= 0.5
      ? <><Euro m={grand.m} /> {grand.nom}, <Euro m={petit.m} /> {petit.nom}</>
      : `${pourcent(c.tauxVl)} de ton chiffre d’affaires`}><Euro m={c.foyerAvecVersement} /></Ligne>
  ];
  return (
    <Reponse question={question} info={info} verdict={verdict} suite={<p>{suite}</p>}>
      <Ligne nom={`Revenu de ton foyer en ${anneeDuDroit}`}><Euro m={rfr} /></Ligne>
      <Seuil valeur={rfr} seuil={seuil} depassementRouge
        texte={<>plafond{plafond.statut === 'hypothese' && ' estimé'} <Euro m={seuil} /></>} />
      <details className={s.detail}>
        <summary>Le calcul</summary>
        <p className={s.source}>L’impôt de ton foyer en {courante}, au chiffre d’affaires HT de <Euro m={ici.entrees.ca} />, <NatureDuCa r={ici} />.</p>
        <div className={s.lignes}>{ecart > 0 ? lignes.reverse() : lignes}</div>
        {c.situationDecisive && <p className={s.note} role="status">Seul ou en couple, le montant change&nbsp;: le plus élevé est retenu.</p>}
      </details>
      <div className={s.liens}>{changer}</div>
    </Reponse>
  );
}
