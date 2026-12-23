import type { Faits } from './schema';
import { dateDuJour, moisCourant, vlAu } from './selecteurs';
import { emetteurDe } from './selecteurs.facture';
import { foyerDe } from './selecteurs.foyer';
import { controlerIban, controlerSiret } from '../domain/calculs/identifiants';
import { champsDuFoyerManquants } from '../domain/calculs/provisionImpotRevenu';

/**
 * « À régler », en tête des Réglages : ce qui, dans les réglages, empêche un
 * document d'être régulier ou un calcul de se faire.
 *
 * Dérivé des faits, jamais stocké. La liste ne juge pas un réglage qu'on a le
 * droit de laisser vide (BIC, objectif, prénom) : une liste qu'on ne peut pas
 * vider cesse d'être lue, et le SIRET faux s'y perdrait.
 */
export type GroupeARegler = 'souci' | 'completer' | 'conseil';
export interface ARegler {
  /** La ligne à ouvrir : `#/reglages/<section>/<ligne>`. */
  readonly ligne: string;
  readonly section: 'identite' | 'regime' | 'tva' | 'factures' | 'foyer' | 'tresorerie' | 'compte';
  readonly groupe: GroupeARegler;
  readonly titre: string;
  readonly raison: string;
  readonly geste: string;
}

/** Toute entreprise doit pouvoir RECEVOIR une facture électronique depuis ce jour. */
const RECEPTION_ELECTRONIQUE = '2026-09-01';

export function aRegler(faits: Faits, compteRelie: boolean): readonly ARegler[] {
  const e = faits.entreprise;
  const liste: ARegler[] = [];
  const ajouter = (
    si: boolean, groupe: GroupeARegler, section: ARegler['section'], ligne: string,
    titre: string, raison: string, geste = 'Saisir'
  ): void => { if (si) liste.push({ groupe, section, ligne, titre, raison, geste }); };
  const vide = (s: string): boolean => s.trim() === '';
  const emetFreel = e.emissionFactures !== 'externe';
  const avecTva = !emetteurDe(faits).enFranchise;

  ajouter(controlerSiret(e.siret).statut === 'suspect', 'souci', 'identite', 'siret',
    'SIRET', 'La clé de contrôle ne tombe pas juste', 'Corriger');
  ajouter(controlerIban(e.iban).statut === 'suspect', 'souci', 'factures', 'iban',
    'IBAN', 'La clé de contrôle ne tombe pas juste', 'Corriger');

  ajouter(vide(e.nom), 'completer', 'identite', 'nom', 'Nom commercial', 'Obligatoire sur tes factures');
  ajouter(vide(e.siret), 'completer', 'identite', 'siret', 'SIRET', 'Obligatoire sur tes factures');
  ajouter(vide(e.adresse) || vide(e.ville), 'completer', 'identite', 'adresse', 'Adresse', 'Obligatoire sur tes factures');
  ajouter(avecTva && vide(e.tvaIntracom), 'completer', 'tva', 'numero',
    'Numéro de TVA', 'Il manque sur tes factures');
  ajouter(emetFreel && vide(e.iban), 'completer', 'factures', 'iban',
    'IBAN', 'Tes factures ne disent pas où te payer');
  ajouter(e.plateformeAgreee === null && dateDuJour() >= RECEPTION_ELECTRONIQUE, 'completer', 'factures', 'plateforme',
    'Plateforme agréée', 'Obligatoire depuis le 1ᵉʳ septembre 2026', 'Choisir');
  ajouter(e.debutActivite === null, 'completer', 'regime', 'debut',
    'Début d’activité', 'Il fixe ton plafond et ton ACRE');
  ajouter(avecTva && vide(e.nomExploitant), 'completer', 'identite', 'nom-famille',
    'Nom de famille', 'Il fixe le jour de ta CA3');
  // Sous le versement libératoire, le foyer ne sert qu'au comparateur : rien à réclamer.
  const annee = Number(moisCourant().slice(0, 4));
  const foyer = foyerDe(faits, annee);
  const auBareme = !vlAu(faits, moisCourant());
  const manquants = auBareme ? champsDuFoyerManquants(foyer).length : 0;
  ajouter(manquants > 0, 'completer', 'foyer', '',
    'Foyer fiscal', `${manquants} réponse${manquants > 1 ? 's' : ''} à donner pour calculer ton impôt`, 'Compléter');
  // En janvier : l'impôt se calcule sur les réponses de l'an passé, et il faut le savoir.
  ajouter(auBareme && manquants === 0 && foyer.reprisDe !== null, 'conseil', 'foyer', '',
    `Foyer fiscal ${annee}`, `Repris de ${foyer.reprisDe ?? ''}, à confirmer`, 'Confirmer');

  ajouter(faits.soldeInitial !== 0 && faits.soldeInitialAu === null, 'conseil', 'tresorerie', 'solde',
    'Date de ton solde', 'Sans elle, rien ne s’ajoute au solde', 'Dater');
  ajouter(!compteRelie, 'conseil', 'compte', '',
    'Compte et synchronisation', 'Tes données sont sur cet appareil seulement', 'Relier');
  return liste;
}
