/**
 * Le chiffre d'affaires encaissé, client final par client final.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE AGENCE QUI PAIE NE DIT PAS POUR QUI TU TRAVAILLES
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `poidsParClientEntre` range l'encaissé par payeur : une agence à deux clients
 * finaux y pesait 97 %, et rien ne disait combien venait de chacun
 * (propriétaire, 28/12). Le partage se lit facture par facture, sur les jours du
 * mois qu'elle couvre, à leur VALEUR : à 400 € chez l'un et 600 € chez l'autre,
 * compter les jours donnerait la moitié à chacun.
 *
 * Une facture sans jour au planning ne se devine pas : en direct elle revient à
 * son client ; par une agence elle reste « Non réparti ».
 */

import { type Euros, type Mois, euros } from '../domain/types';
import { cleDuNom } from '../domain/calculs/lignesFacturation';
import { partsDe } from '../domain/calculs/tvaEnDedans';
import type { Faits } from './schema';
import { lignesDeFacturation, type LigneDuFacturier } from './selecteurs.lignes';
import { partsDuMois } from './selecteurs.brouillon';

export interface PartClientFinal {
  /** `null` : payé par une agence, sans jour pour dire chez qui. */
  readonly nom: string | null;
  /** Qui reçoit la facture ; `null` quand c'est le client lui-même. */
  readonly clientFacture: string | null;
  /** Hors taxes. */
  readonly montant: Euros;
  /** Les journées que ce montant paie, au tarif du planning ; zéro sans planning. */
  readonly jours: number;
  /** Sa part de l'encaissé, de 0 à 1. */
  readonly part: number;
}

interface Cumul { nom: string | null; clientFacture: string | null; montant: number; jours: number }

/** De la plus grosse part à la plus petite ; leur somme est l'encaissé, au centime. */
export function encaisseParClientFinal(
  faits: Faits, du: Mois, au: Mois, clientFacture: string | null = null, maintenant: Date = new Date()
): readonly PartClientFinal[] {
  const seulement = clientFacture === null ? null : cleDuNom(clientFacture);
  const recettes = faits.recettes.filter((r) => r.encaisseeLe !== null
    && r.encaisseeLe.slice(0, 7) >= du && r.encaisseeLe.slice(0, 7) <= au
    && (seulement === null || cleDuNom(r.clientNom) === seulement));

  // Un avoir est rangé sur la ligne de la facture qu'il annule : il en suit le partage.
  const lignesDe = new Map<string, LigneDuFacturier[]>();
  for (const l of lignesDeFacturation(faits, maintenant).lignes) {
    for (const f of [...l.factures, ...l.annulees]) lignesDe.set(f.recette.id, [...(lignesDe.get(f.recette.id) ?? []), l]);
  }
  const parMois = new Map<Mois, ReturnType<typeof partsDuMois>>();
  const partsDeLaLigne = (l: LigneDuFacturier) => {
    const duMois = parMois.get(l.mois) ?? partsDuMois(faits, l.mois);
    parMois.set(l.mois, duMois);
    return duMois.filter((p) => p.missionId === l.missionId && cleDuNom(p.payeur) === cleDuNom(l.payeur) && p.jours > 0);
  };

  const cumuls = new Map<string, Cumul>();
  const ajouter = (nom: string | null, payeur: string, montant: number, jours: number): void => {
    const direct = nom !== null && cleDuNom(nom) === cleDuNom(payeur);
    const cle = `${nom === null ? '' : cleDuNom(nom)}|${direct ? '' : cleDuNom(payeur)}`;
    const x = cumuls.get(cle) ?? { nom, clientFacture: direct ? null : payeur, montant: 0, jours: 0 };
    x.montant += montant; x.jours += jours;
    cumuls.set(cle, x);
  };

  let total = 0;
  for (const r of recettes) {
    const payeur = r.clientNom.trim() === '' ? 'Sans client' : r.clientNom.trim();
    const { ht } = partsDe(r);
    total += ht;
    const parts = (lignesDe.get(r.id) ?? []).flatMap(partsDeLaLigne);
    const valeur = parts.reduce((t, p) => t + p.montant, 0);
    const poids = (p: typeof parts[number]): number => (valeur > 0 ? p.montant : p.jours);
    const somme = parts.reduce((t, p) => t + poids(p), 0);
    if (somme <= 0) {
      const parAgence = faits.missions.some((m) => cleDuNom(m.clientNom) === cleDuNom(payeur)
        && m.entites.some((e) => e.nom.trim() !== '' && cleDuNom(e.nom) !== cleDuNom(payeur)));
      ajouter(parAgence ? null : payeur, payeur, ht, 0);
      continue;
    }
    for (const p of parts) {
      const montant = (ht * poids(p)) / somme;
      /* Les jours PAYÉS, pas les jours posés du mois : 1 jour de mai en face de
         2 400 € de facture faisait lire un tarif que personne ne pratique. */
      ajouter(p.entite.trim() === '' ? payeur : p.entite.trim(), payeur, montant, p.montant > 0 ? (montant * p.jours) / p.montant : 0);
    }
  }
  if (total <= 0) return [];

  // Une facture annulée et remboursée ne laisse rien : une part à zéro n'est pas une part.
  const rangees = [...cumuls.values()].map((x) => ({ ...x, montant: Math.round(x.montant * 100) / 100 }))
    .filter((x) => Math.abs(x.montant) >= 0.01)
    .map((x) => ({ ...x, jours: Math.max(0, Math.round(x.jours * 2) / 2) })).sort((a, b) => b.montant - a.montant);
  const reste = total - rangees.reduce((t, x) => t + x.montant, 0);
  return rangees.map((x, i) => {
    const montant = euros(i === 0 ? Math.round((x.montant + reste) * 100) / 100 : x.montant);
    return { ...x, montant, part: montant / total };
  });
}
