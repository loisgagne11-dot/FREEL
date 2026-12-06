/**
 * La CFE provisionnée au douzième (lot fiscal, planche du tour 2, (c),
 * validée : « La CFE provisionnée au douzième sur le dernier avis »).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ELLE TOMBAIT D'UN BLOC
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La CFE n'entrait dans le dû qu'à la saisie de l'avis, en novembre : onze mois
 * de « tu peux te verser » qui l'ignoraient, puis 500 € de moins d'un coup, un
 * mois avant de la payer. Désormais, au mois m, m/12 du dernier avis connu est
 * de côté — 100 % au 15 décembre, son échéance —, en hypothèse : l'avis de
 * l'année peut différer.
 *
 * Une fois l'avis de l'année saisi, il est au volet 1 (une échéance) : la
 * provision tombe à zéro, sinon il compterait deux fois. L'année de création,
 * aucune CFE n'est due (CGI 1478) : rien. Sans avis de l'an passé, aucune base
 * ne se reconstitue : rien, et l'écran le dit.
 *
 * Ce n'est pas la répartition de l'Analyse (CFE au prorata de l'encaissé d'un
 * trimestre ou d'un mois) : là, la CHARGE d'une période ; ici, ce qu'il faut
 * avoir de côté AUJOURD'HUI. Deux grandeurs, deux règles.
 */
import { cfeDue, paiementCfe, regimeCfe } from '../domain/bareme/cfe';
import { type DateISO, type Euros, euros } from '../domain/types';
import type { Faits } from './schema';
import { caEncaisseAnnee, moisCourant } from './selecteurs';

export interface CfeAuDouzieme {
  readonly montant: Euros;
  /** Le jour où elle se paie : le 15 décembre, reporté au jour ouvré. */
  readonly le: DateISO;
  /** L'avis de l'an passé, la base du douzième. */
  readonly reference: Euros;
  /** Les douzièmes comptés : le rang du mois courant. */
  readonly douziemes: number;
}

/**
 * La CFE est due cette année, son avis n'est pas saisi, et l'an passé n'en
 * donne aucun : rien ne se met de côté, et l'écran doit le dire au lieu de
 * « rien à garder » — la deuxième année d'activité, elle est due (base réduite).
 */
export function cfeDueSansReference(faits: Faits, maintenant: Date = new Date()): boolean {
  const annee = Number(moisCourant(maintenant).slice(0, 4));
  const cfe = faits.echeances.filter((e) => e.nature === 'cfe');
  if (cfe.some((e) => e.echeanceLe.startsWith(String(annee)))) return false;
  const debut = faits.entreprise.debutActivite;
  const caReference = debut !== null && Number(debut.slice(0, 4)) <= annee - 2 ? caEncaisseAnnee(faits, annee - 2) : null;
  return cfeDue(regimeCfe(debut, annee, caReference)) && cfeAuDouzieme(faits, maintenant) === null;
}

/** `null` quand rien n'est à provisionner : avis de l'année saisi, année de création, ou aucun avis de référence. */
export function cfeAuDouzieme(faits: Faits, maintenant: Date = new Date()): CfeAuDouzieme | null {
  const m = moisCourant(maintenant);
  const annee = Number(m.slice(0, 4));
  const cfe = faits.echeances.filter((e) => e.nature === 'cfe');
  if (cfe.some((e) => e.echeanceLe.startsWith(String(annee)))) return null;
  const debut = faits.entreprise.debutActivite;
  const caReference = debut !== null && Number(debut.slice(0, 4)) <= annee - 2 ? caEncaisseAnnee(faits, annee - 2) : null;
  if (regimeCfe(debut, annee, caReference).type === 'exonere-creation') return null;
  const reference = cfe
    .filter((e) => e.echeanceLe.startsWith(String(annee - 1)))
    .reduce((t, e) => t + (e.montantPaye ?? e.montant), 0);
  if (reference <= 0) return null;
  const douziemes = Number(m.slice(5, 7));
  return { montant: euros(reference * douziemes / 12), le: paiementCfe(annee).date, reference: euros(reference), douziemes };
}
