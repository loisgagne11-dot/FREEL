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
 * aucune CFE n'est due (CGI 1478) : rien.
 *
 * Sans avis de l'an passé, l'estimation du simulateur le remplace (lot 115) :
 * la base et le taux que l'administration publie pour la commune du siège. La
 * deuxième année d'activité restait à zéro jusqu'en novembre, quand l'écran
 * Simulateurs donnait déjà le montant. Commune inconnue, ou base pas publiée :
 * rien, et l'écran le dit.
 *
 * Ce n'est pas la répartition de l'Analyse (CFE au prorata de l'encaissé d'un
 * trimestre ou d'un mois) : là, la CHARGE d'une période ; ici, ce qu'il faut
 * avoir de côté AUJOURD'HUI. Deux grandeurs, deux règles.
 */
import { type MontantCfe, cfeDue, montantCfe, paiementCfe, regimeCfe } from '../domain/bareme/cfe';
import { baseVotee } from '../domain/calculs/communeCfe';
import { type DateISO, type Euros, euros } from '../domain/types';
import type { CommuneDuSiege, Faits } from './schema';
import { caEncaisseAnnee, moisCourant } from './selecteurs';

/** Le chiffre d'affaires qui situe la base minimum d'une année. */
export interface ReferenceCfe {
  /** Ramené à douze mois. */
  readonly ca: Euros;
  readonly annee: number;
  /** Tel qu'encaissé, sur `mois` mois. */
  readonly encaisse: Euros;
  readonly mois: number;
}

/**
 * La référence de la CFE d'une année : le chiffre d'affaires de N−2, ou de N−1
 * pour une création en N−1, ramené à douze mois (impots.gouv.fr, « je suis
 * micro-entrepreneur, suis-je redevable de la CFE ? », relevé le 22/12/2026).
 *
 * Trois écrans lisaient N−2 tel quel. Contre-exemple : 3 900 € encaissés de
 * juillet à décembre font 7 800 € sur douze mois — la CFE est due, et ils
 * concluaient « rien à payer ».
 *
 * `null` sans date de début ; et pour une création en N−1 sans aucune recette
 * saisie : un dossier qui commence n'a souvent pas repris son passé, et zéro y
 * dispenserait à tort.
 */
export function caDeReferenceCfe(faits: Faits, annee: number): ReferenceCfe | null {
  const debut = faits.entreprise.debutActivite;
  if (debut === null) return null;
  const creation = Number(debut.slice(0, 4));
  if (creation >= annee) return null;
  const reference = creation === annee - 1 ? annee - 1 : annee - 2;
  const encaisse = caEncaisseAnnee(faits, reference);
  if (reference === annee - 1 && encaisse <= 0) return null;
  const mois = creation === reference ? 13 - Number(debut.slice(5, 7)) : 12;
  return { ca: euros(encaisse * 12 / mois), annee: reference, encaisse, mois };
}

/** La commune du siège, tant qu'elle est encore celle de l'adresse : le taux d'une autre ne vaut rien. */
export function communeDuSiege(faits: Faits): CommuneDuSiege['commune'] | null {
  const c = faits.communeCfe;
  return c !== undefined && c.codePostal === faits.entreprise.codePostal && c.ville === faits.entreprise.ville ? c.commune : null;
}

/**
 * La CFE d'une année d'après la commune du siège, par le calcul du simulateur
 * (`montantCfe`). `null` : pas due, ou pas estimable.
 */
export function cfeEstimee(faits: Faits, annee: number): (MontantCfe & { readonly commune: string }) | null {
  const commune = communeDuSiege(faits);
  const reference = caDeReferenceCfe(faits, annee);
  if (commune === null || reference === null
    || !cfeDue(regimeCfe(faits.entreprise.debutActivite, annee, reference.ca))) return null;
  const base = baseVotee(commune, annee, reference.ca);
  return base === null ? null : { ...montantCfe(base, commune.taux / 100), commune: commune.nom };
}

export interface CfeAuDouzieme {
  readonly montant: Euros;
  /** Le jour où elle se paie : le 15 décembre, reporté au jour ouvré. */
  readonly le: DateISO;
  /** Le montant dont partent les douzièmes : l'avis de l'an passé, ou l'estimation. */
  readonly reference: Euros;
  /** Estimée d'après cette commune ; `null` quand un avis de l'an passé la donne. */
  readonly commune: string | null;
  /** Les douzièmes comptés : le rang du mois courant. */
  readonly douziemes: number;
}

/**
 * La CFE est due cette année, son avis n'est pas saisi, l'an passé n'en donne
 * aucun, et la commune ne permet pas de l'estimer : rien ne se met de côté, et l'écran doit le dire au lieu de
 * « rien à garder » — la deuxième année d'activité, elle est due.
 */
export function cfeDueSansReference(faits: Faits, maintenant: Date = new Date()): boolean {
  const annee = Number(moisCourant(maintenant).slice(0, 4));
  const cfe = faits.echeances.filter((e) => e.nature === 'cfe');
  if (cfe.some((e) => e.echeanceLe.startsWith(String(annee)))) return false;
  const debut = faits.entreprise.debutActivite;
  const caReference = caDeReferenceCfe(faits, annee)?.ca ?? null;
  return cfeDue(regimeCfe(debut, annee, caReference)) && cfeAuDouzieme(faits, maintenant) === null;
}

/** `null` quand rien n'est à provisionner : avis de l'année saisi, année de création, ou ni avis ni commune pour l'estimer. */
export function cfeAuDouzieme(faits: Faits, maintenant: Date = new Date()): CfeAuDouzieme | null {
  const m = moisCourant(maintenant);
  const annee = Number(m.slice(0, 4));
  const cfe = faits.echeances.filter((e) => e.nature === 'cfe');
  if (cfe.some((e) => e.echeanceLe.startsWith(String(annee)))) return null;
  const debut = faits.entreprise.debutActivite;
  const caReference = caDeReferenceCfe(faits, annee)?.ca ?? null;
  if (regimeCfe(debut, annee, caReference).type === 'exonere-creation') return null;
  const avis = cfe
    .filter((e) => e.echeanceLe.startsWith(String(annee - 1)))
    .reduce((t, e) => t + (e.montantPaye ?? e.montant), 0);
  const estimee = avis > 0 ? null : cfeEstimee(faits, annee);
  const reference = estimee?.total ?? avis;
  if (reference <= 0) return null;
  const douziemes = Number(m.slice(5, 7));
  return { montant: euros(reference * douziemes / 12), le: paiementCfe(annee).date, reference: euros(reference), commune: estimee?.commune ?? null, douziemes };
}
