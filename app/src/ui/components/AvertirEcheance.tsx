import type { EcritureRapprochable } from '../../domain/calculs/banque';
import { dateCourte } from '../format';

/** « CFE, échéance du 15 déc. » ou « CFE, échéance payée le 15 déc. » : ce qui dit si le geste paie aussi. */
export const echeanceDite = (e: EcritureRapprochable): string =>
  `${e.libelle}, échéance ${e.aPayer === true ? 'du' : 'payée le'} ${dateCourte(e.date)}`;

/**
 * Avant de classer autrement un débit qui a le montant d'une échéance.
 *
 * Classé « versement » ou « sans contrepartie », le prélèvement s'ajoute à
 * l'échéance, qui compte déjà : 2 000 € d'URSSAF sortaient deux fois du solde.
 * On avertit sans interdire — un virement à soi peut valoir, au centime, le
 * montant d'une cotisation —, et la réponse probable vient en premier.
 *
 * Il n'écrit rien : l'appelant porte les deux gestes, comme `FormulairePaiement`.
 */
export function AvertirEcheance(
  { echeance, classes, onPointer, onQuandMeme, onAnnuler }: {
    readonly echeance: EcritureRapprochable;
    readonly classes: { readonly cadre?: string | undefined; readonly gestes?: string | undefined; readonly geste?: string | undefined };
    readonly onPointer: () => void;
    readonly onQuandMeme: () => void;
    readonly onAnnuler: () => void;
  }
) {
  return (
    <div className={classes.cadre} role="group" aria-label="Ce débit a le montant d’une échéance">
      Même montant qu’une échéance&nbsp;: {echeanceDite(echeance)}. Classé autrement, ce débit compterait deux fois.
      <span className={classes.gestes}>
        <button type="button" className={classes.geste} onClick={onPointer}>C’est cette échéance</button>
        <button type="button" className={classes.geste} onClick={onQuandMeme}>Non, autre chose</button>
        {/* Le bouton touché vient de disparaître : le focus va au choix sans
            conséquence (même règle que `ConfirmationSurPlace`). */}
        <button type="button" className={classes.geste} autoFocus onClick={onAnnuler}>Annuler</button>
      </span>
    </div>
  );
}
