import type { DateISO, Euros, Mois } from '../domain/types';
import { euros } from '../domain/types';
import { joursFeries } from '../domain/calculs/activite';
import { lundiDeLaSemaine } from '../domain/calculs/planning';
import { ajouterJours } from '../domain/calculs/aTraiter';
import type { FactureSuivie } from '../domain/calculs/facturier';
import { type Faits, type Recette, zoneFeriesDe } from './schema';
import { journeesDuMois } from './selecteurs.cra';
import { facturesAEncaisser } from './selecteurs.aEncaisser';

/**
 * La semaine sur le Pilote (lot 44) : le « brief du lundi » du handoff, sans
 * courriel.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUI A UNE DATE CETTE SEMAINE, ET RIEN D'AUTRE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le Pilote dit déjà ce qui est à décider et ce qui est dû. La semaine range
 * les dates : où l'on travaille (le planning, lu par le même chemin que le
 * compte rendu, pour que les deux ne divergent pas), et les factures dont
 * l'échéance tombe entre lundi et vendredi. Une facture en retard n'y entre
 * pas : elle n'a plus de date à attendre, elle est dans « À faire ».
 *
 * Le samedi et le dimanche, c'est la semaine qui vient : celle qui s'achève
 * n'a plus rien à annoncer.
 */

export interface PlaceDuJour {
  readonly client: string;
  readonly quotite: number;
  readonly lieu: string | null;
}

export interface JourDeLaSemaine {
  readonly date: DateISO;
  readonly travail: readonly PlaceDuJour[];
  /** Quotité de congé posée, 0 sans congé. */
  readonly conge: number;
  readonly ferie: boolean;
  /** Avant aujourd'hui : la case l'estompe. */
  readonly passe: boolean;
  readonly aujourdhui: boolean;
}

export interface Semaine {
  readonly lundi: DateISO;
  readonly vendredi: DateISO;
  readonly jours: readonly JourDeLaSemaine[];
  /** Les factures dont l'échéance tombe dans la semaine, sans les retards. */
  readonly attendues: readonly FactureSuivie<Recette>[];
  readonly attendu: Euros;
}

/** Le lundi de la semaine à montrer : la courante, ou la suivante le week-end. */
export function lundiAMontrer(aujourdhui: DateISO): DateISO {
  const lundi = lundiDeLaSemaine(aujourdhui);
  return ajouterJours(lundi, 4) < aujourdhui ? ajouterJours(lundi, 7) : lundi;
}

export function semaineDuPilote(faits: Faits, aujourdhui: DateISO): Semaine {
  const lundi = lundiAMontrer(aujourdhui);
  const dates = [0, 1, 2, 3, 4].map((n) => ajouterJours(lundi, n));
  const vendredi = dates[4] as DateISO;

  // Une semaine peut chevaucher deux mois, voire deux années.
  const moisVus = [...new Set(dates.map((d) => d.slice(0, 7) as Mois))];
  const journees = moisVus.flatMap((m) => journeesDuMois(faits, m));
  const feries = new Set<string>([...new Set(dates.map((d) => Number(d.slice(0, 4))))].flatMap((a) => joursFeries(a, zoneFeriesDe(faits))));
  const conges = new Map(faits.conges.map((c) => [c.date as string, c.quotite]));

  const jours = dates.map((date): JourDeLaSemaine => ({
    date,
    travail: journees
      .filter((j) => j.date === date)
      .map((j) => ({ client: j.client, quotite: j.quotite, lieu: j.lieu ?? null })),
    conge: conges.get(date) ?? 0,
    ferie: feries.has(date),
    passe: date < aujourdhui,
    aujourdhui: date === aujourdhui
  }));

  // L'argent se compte du lundi au DIMANCHE, et le week-end dès aujourd'hui.
  // Contre-exemple : une facture à trente jours tombe un samedi deux fois sur
  // sept ; bornée au vendredi, elle n'était attendue dans aucune semaine — le
  // lundi suivant, elle était déjà en retard.
  const debut = lundi > aujourdhui ? aujourdhui : lundi;
  const dimanche = ajouterJours(lundi, 6);
  const attendues = facturesAEncaisser(faits, aujourdhui)
    .filter((f) => f.statut !== 'en_retard' && f.echeanceLe !== null && f.echeanceLe >= debut && f.echeanceLe <= dimanche);
  const attendu = euros(Math.round(attendues.reduce((s, f) => s + f.recette.montant, 0) * 100) / 100);
  return { lundi, vendredi, jours, attendues, attendu };
}
