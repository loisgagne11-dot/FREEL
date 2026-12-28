import { nombreDe } from './pluriel';

/**
 * « 4 jours en avance », « le jour prévu » : le mot de l'écart d'un paiement
 * (`ecartDePaiement`). À part de la rangée du facturier : la page Clients le dit
 * aussi, et aurait chargé toute la rangée pour une phrase.
 */
export const motDuPaiement = (ecart: number): string => (ecart === 0 ? 'le jour prévu'
  : `${nombreDe(Math.abs(ecart), 'jour')} en ${ecart < 0 ? 'avance' : 'retard'}`);
