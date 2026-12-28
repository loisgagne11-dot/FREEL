import { limiteOptionReel } from '../../domain/bareme/optionReel';
import { comparerMicroEtReel } from '../../domain/calculs/comparateurReel';
import { euros } from '../../domain/types';
import type { Faits } from '../../state/schema';
import { prerempliDuComparateurReel } from '../../state/selecteurs.comparateurReel';
import { foyerDuComparateur, lireNombre, type RevenuDUneAnnee } from '../../state/selecteurs.simulateurs';
import { dateLongue } from '../format';
import { Euro, Ligne, LigneSaisie, NatureDuCa, nombre, Reponse, Seuil } from './Outils.pieces';
import s from './Outils.module.css';

export interface SaisiesReel { readonly frais?: string; readonly cfe?: string }

/**
 * Micro ou frais réels ? « Le réel gagne au-delà de 34 % de frais » est faux :
 * les frais y allègent aussi les cotisations et l'impôt, et le basculement
 * arrive bien avant. La barre pose donc les frais contre le VRAI seuil.
 */
export function SimulateurReel({ faits, revenu: r, cfeEstimee, saisies, onSaisies, maintenant, onRevenus, onCfe }: {
  readonly faits: Faits;
  readonly revenu: RevenuDUneAnnee;
  /** Le montant de l'onglet CFE, `null` quand il ne se calcule pas. */
  readonly cfeEstimee: number | null;
  readonly saisies: SaisiesReel;
  readonly onSaisies: (s: SaisiesReel) => void;
  readonly maintenant: Date;
  readonly onRevenus: () => void;
  readonly onCfe: () => void;
}) {
  const { annee } = r;
  const p = prerempliDuComparateurReel(faits, annee, maintenant);
  const limite = limiteOptionReel(annee);
  const frais = saisies.frais === undefined ? Number(p.frais) : lireNombre(saisies.frais) ?? 0;
  const cfeDesFaits = p.cfe === null ? cfeEstimee : Number(p.cfe);
  const cfe = saisies.cfe === undefined ? cfeDesFaits : lireNombre(saisies.cfe);
  /* L'ACRE n'est pas calculée au réel, et un seul de ses mois faisait taire
     l'année entière. L'option porte sur la durée : on compare sans l'ACRE dans
     les DEUX colonnes, et on le dit. */
  const comparaison = r.ca === null || r.ca <= 0 ? null : comparerMicroEtReel({
    ...p.contexte, sousAcre: false, foyer: foyerDuComparateur(r.entrees), foyerManquant: r.manquants,
    recettes: euros(r.ca), frais: euros(frais), cfe: euros(cfe ?? 0)
  });
  const question = `Les déclarer pour ${annee} ?`;
  const info = <>
    Au micro, l’abattement de 34&nbsp;% remplace tes frais. Au réel, tu déduis tes vrais frais, mais tes cotisations se calculent sur le
    revenu qui reste, et tu perds le micro-social et le versement libératoire. L’option vaut un an et se reconduit seule. Calculé sans
    l’ACRE, hors Cipav, et comme une fois les régularisations de cotisations passées. Il faut alors tenir une comptabilité et déposer une
    déclaration 2035. Un résultat serré se tranche avec un expert-comptable.
  </>;
  const jusquAu = limite.statut === 'refuse'
    ? `Choix ouvert jusqu’au dépôt de ta déclaration, en mai ${annee + 1}.`
    : `Choix ouvert jusqu’au ${dateLongue(limite.valeur)}.`;

  if (comparaison === null || comparaison.statut === 'refuse') {
    const foyer = comparaison !== null && r.manquants.length > 0;
    return (
      <Reponse question={question} info={info} verdict="On ne peut pas encore répondre."
        suite={<p>{comparaison === null ? <>Il manque ton chiffre d’affaires de {annee}. <button type="button" className={s.lien} onClick={onRevenus}>Le saisir</button></>
          : <>{comparaison.motif}{foyer && <> <a className={s.lien} href="#/reglages/impot">Renseigner ton foyer</a></>}</>}</p>} />
    );
  }
  const { micro, reel, fraisDEquilibre: equilibre, depasseLePlafond } = comparaison.valeur;
  const ecart = Math.round(comparaison.valeur.ecart);
  const achats = p.nombreDAchats === 0 ? `aucun achat payé en ${annee}`
    : `${p.nombreDAchats} achat${p.nombreDAchats > 1 ? 's' : ''} payé${p.nombreDAchats > 1 ? 's' : ''}, TVA récupérée déduite`;
  // Le plus grand au plus petit, au réel : la colonne qu'on vient découvrir.
  const lignes: readonly (readonly [string, number, number])[] = [
    ['Cotisations et CSG', micro.cotisations + micro.formation, reel.detail.total],
    ['Impôt de l’activité', micro.impot, reel.impot],
    ...(cfe === null ? [] : [['CFE', micro.cfe, reel.cfe] as const])
  ];
  return (
    <Reponse question={question} info={info}
      verdict={ecart === 0 ? <>Au choix&nbsp;: il te reste autant.</>
        : ecart < 0 ? <>Non, le micro te laisse ≈&nbsp;<Euro m={-ecart} /> de plus.</> : <>Oui, le réel te laisse ≈&nbsp;<Euro m={ecart} /> de plus.</>}
      suite={<>
        <p>{jusquAu}</p>
        {depasseLePlafond && <p>Ce chiffre d’affaires passe le plafond du micro&nbsp;: c’est la deuxième année de suite au-dessus qui en fait sortir.</p>}
      </>}>
      <LigneSaisie nom={`Tes frais de ${annee}`} precision={achats} valeur={saisies.frais ?? nombre(Math.round(p.frais))}
        modifie={saisies.frais !== undefined} onSaisie={(t) => onSaisies({ ...saisies, frais: t })} />
      <Seuil valeur={frais} seuil={equilibre} texte={equilibre === null ? 'le réel ne gagne jamais, même avec autant de frais que de recettes'
        : equilibre === 0 ? 'le réel gagne dès le premier euro' : <>le réel gagne à partir de <Euro m={equilibre} /></>} />
      <details className={s.detail}>
        <summary>Le calcul</summary>
        <table className={s.table}>
          <thead><tr><td /><th scope="col">micro</th><th scope="col">réel ◇</th></tr></thead>
          <tbody>
            <tr className={s.fortLigne}><th scope="row">Ce qui te reste</th><td><Euro m={micro.reste} /></td><td><Euro m={reel.reste} /></td></tr>
            {lignes.map(([nom, a, b]) => <tr key={nom}><th scope="row">{nom}</th><td><Euro m={a} /></td><td><Euro m={b} /></td></tr>)}
            <tr><th scope="row">Prélevé en tout</th><td><Euro m={micro.prelevements} /></td><td><Euro m={reel.prelevements} /></td></tr>
          </tbody>
        </table>
        <div className={s.lignes}>
          <Ligne nom="Chiffre d’affaires HT" precision={<><NatureDuCa r={r} />. <button type="button" className={s.lien} onClick={onRevenus}>Le changer</button></>}><Euro m={r.entrees.ca} /></Ligne>
          <Ligne nom="Bénéfice imposable au réel"><Euro m={reel.beneficeImposable} /></Ligne>
          <LigneSaisie nom={`CFE de ${annee}`} valeur={saisies.cfe ?? (cfeDesFaits === null ? '' : nombre(Math.round(cfeDesFaits)))}
            precision={saisies.cfe !== undefined ? undefined : p.cfe !== null ? 'ton avis'
              : cfeEstimee !== null ? 'estimée dans l’onglet CFE' : <>pas comptée. <button type="button" className={s.lien} onClick={onCfe}>La calculer</button></>}
            modifie={saisies.cfe !== undefined} onSaisie={(t) => onSaisies({ ...saisies, cfe: t })} />
        </div>
        <ul className={s.limites}>
          <li>Ajoute à tes frais le coût d’un comptable, si tu en prends un.</li>
          {p.achatsAuDelaDe500 > 0 && <li>{p.achatsAuDelaDe500 === 1 ? 'Un achat dépasse' : `${p.achatsAuDelaDe500} achats dépassent`}{' '}
            500&nbsp;€ HT&nbsp;: ce qui dure s’amortit au lieu de se déduire en une fois.</li>}
          {p.contexte.sousAcre && <li>Calculé sans l’ACRE, dont une partie de {annee} bénéficie au micro.</li>}
          <li>◇ Au réel, la retraite vient des circulaires de la Cnav, les autres cotisations d’un barème d’éditeur.</li>
        </ul>
      </details>
    </Reponse>
  );
}
