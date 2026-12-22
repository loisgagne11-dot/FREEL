import { type FormuleDelai } from '../../domain/calculs/delaiPaiement';
import { libelleDelai } from '../../domain/calculs/delaiPaiement.libelles';
import type { PaiementDuClient, VueClient } from '../../state/selecteurs.clients';
import type { DateISO } from '../../domain/types';
import { formaterJours } from '../format';
import { jourEtMoisCourt } from './Activite.missions.lecture';

/**
 * Ce que la page Clients DIT — états, verdict, délai —, sans React.
 *
 * Les nombres viennent de `selecteurs.clients` ; ici, seulement leur mise en
 * mots. Le montant est à part : lui seul se masque en mode confidentiel.
 */
export type Ton = 'souci' | 'attente' | 'bien' | 'neutre';

export interface EtatDit {
  readonly ton: Ton;
  readonly montant?: number;
  readonly texte: string;
}

export const enJours = (n: number): string => `${formaterJours(n)} jour${n >= 2 ? 's' : ''}`;
/** Une part se compare d'un coup d'œil : « 95 % », pas « 94,56 % ». */
export const enPart = (p: number): string =>
  (p > 0 && p < 0.01 ? 'moins de 1\u00a0%' : `${Math.round(p * 100)}\u00a0%`);
export const combien = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** « prévu 30 jours fin de mois », « prévu à réception ». */
export const delaiPrevu = (f: FormuleDelai): string => {
  if (f === 'reception') return 'à réception';
  const l = libelleDelai(f);
  return l.charAt(0).toLowerCase() + l.slice(1);
};

/** Du plus grave au plus calme : un souci se lit avant ce qu'on attend. */
export function etatsDuClient(v: VueClient, aujourdhui: DateISO): readonly EtatDit[] {
  const dits: EtatDit[] = [];
  if (v.enRetard > 0) dits.push({ ton: 'souci', montant: v.enRetard, texte: `en retard de ${enJours(v.joursDeRetard)}` });
  if (v.tvaIntracomManquante) dits.push({ ton: 'souci', texte: 'N° de TVA manquant' });
  if (v.tvaACharge > 0) dits.push({ ton: 'souci', montant: v.tvaACharge, texte: 'de TVA à ta charge' });

  const attendues = v.dues.filter((d) => d.facture.statut !== 'en_retard');
  const tardive = attendues.find((d) => d.plusQueDHabitude);
  const premiere = attendues[0]?.facture.echeanceLe ?? null;
  if (attendues.length > 0) {
    const plusieurs = attendues.some((d) => d.facture.echeanceLe !== premiere);
    dits.push({
      ton: 'attente',
      montant: attendues.reduce((t, d) => t + d.facture.recette.montant, 0),
      texte: premiere === null ? 'attendus'
        : `attendus ${plusieurs ? 'à partir du' : 'le'} ${jourEtMoisCourt(premiere, aujourdhui)}`
    });
  }
  if (tardive !== undefined) dits.push({ ton: 'attente', texte: 'Plus long que d’habitude' });
  if (v.fiche === null) dits.push({ ton: 'attente', texte: 'Pas de fiche' });
  if (dits.length > 0) return dits;
  return v.premiereFacture === null
    ? [{ ton: 'neutre', texte: 'Pas encore de facture' }]
    : [{ ton: 'bien', texte: 'Tout est réglé' }];
}

/** Tient-il ses dates ? Jugé sur l'échéance de chaque facture, pas sur une moyenne. */
export function verdictDesPaiements(paiements: readonly PaiementDuClient[]): EtatDit | null {
  if (paiements.length === 0) return null;
  const tardifs = paiements.filter((p) => p.jours > p.prevus).map((p) => p.jours - p.prevus);
  if (tardifs.length === 0) return { ton: 'bien', texte: 'Il n’a jamais dépassé la date prévue.' };
  const pire = Math.max(...tardifs);
  return {
    ton: tardifs.length * 2 > paiements.length ? 'souci' : 'attente',
    texte: tardifs.length === 1
      ? `Il a dépassé la date prévue une fois, de ${enJours(pire)}.`
      : `Il a dépassé la date prévue ${tardifs.length} fois sur ${paiements.length}, de ${enJours(pire)} au plus.`
  };
}

/** Le nom du pays, à partir de son code ISO. */
export function libellePays(code: string): string {
  if (code === '') return '';
  try {
    return new Intl.DisplayNames(['fr'], { type: 'region' }).of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}
