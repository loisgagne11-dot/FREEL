import type { Rythme } from '../domain/calculs/depenses.prevues';

/** Le rythme en toutes lettres, partout le même. À part du formulaire : la liste du relevé le dit sans le télécharger. */
export const TOUS_LES: Readonly<Record<Rythme, string>> = { mois: 'chaque mois', trimestre: 'chaque trimestre', an: 'chaque année' };
