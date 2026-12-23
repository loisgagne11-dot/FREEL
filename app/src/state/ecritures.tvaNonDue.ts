/**
 * Répondre « la TVA n'était pas due » (lot 107), puis revenir dessus. Planche
 * `docs/design/direction/tva-due-ou-pas.html`, validée le 23/12.
 *
 * La réponse n'est écrite que si elle SUFFIT : un travail fini après le passage
 * doit la TVA, et noter sa date sans rien changer ferait croire à une réponse
 * acceptée. Avoir été payé hors taxes n'est pas une raison — c'est la question.
 */
import type { TvaNonDue } from '../domain/calculs/tvaNonDue';
import { estTvaNonDue } from '../domain/calculs/tvaNonDue';
import type { DateISO, Mois } from '../domain/types';
import type { Faits, Recette } from './schema';
import { ecrireFaits, useFaits } from './store';
import { dateDuJour, tvaDueNonPortee } from './selecteurs';

export type ReponseNonDue =
  | { readonly raison: 'mois'; readonly mois: Mois }
  | { readonly raison: 'acheve'; readonly acheveLe: DateISO }
  | { readonly raison: 'exoneree'; readonly texte: string }
  /** Le pays du client, en deux lettres : écrit sur SA fiche, il vaut pour toutes ses factures. */
  | { readonly raison: 'hors_france'; readonly pays: string };

const avec = (f: Faits, id: string, tvaNonDue: TvaNonDue): Faits =>
  ({ ...f, recettes: f.recettes.map((r) => (r.id === id ? { ...r, tvaNonDue } : r)) });

export function noterTvaNonDue(id: string, reponse: ReponseNonDue, le: DateISO = dateDuJour()): string | null {
  const actuel = useFaits.getState().faits;
  const r = actuel.recettes.find((x) => x.id === id);
  if (r === undefined) return 'Facture introuvable.';
  if (!tvaDueNonPortee(actuel)(r)) return 'Rien n’est réclamé sur cette facture : il n’y a rien à répondre.';
  const suivant = reponse.raison === 'hors_france' ? avecLePays(actuel, r, reponse.pays) : (() => {
    const note = reponse.raison === 'exoneree' ? { ...reponse, texte: reponse.texte.trim(), le } : { ...reponse, le };
    if (estTvaNonDue(note)) return avec(actuel, id, note);
    return reponse.raison === 'exoneree' ? 'Indique le texte qui exonère cette activité.'
      : reponse.raison === 'mois' ? 'Indique le mois du travail.' : 'Indique le jour où le travail a été terminé.';
  })();
  if (typeof suivant === 'string') return suivant;
  const apres = suivant.recettes.find((x) => x.id === id) as Recette;
  if (tvaDueNonPortee(suivant)(apres)) {
    return `Ce ${reponse.raison === 'mois' ? 'mois' : 'jour'} n’est pas avant ton passage à la TVA : elle est due sur ce travail.`;
  }
  ecrireFaits(suivant);
  return null;
}

function avecLePays(f: Faits, r: Recette, saisi: string): Faits | string {
  const pays = saisi.trim().toUpperCase();
  if (!/^[A-Z]{2}$/u.test(pays)) return 'Indique le pays en deux lettres, par exemple BE.';
  if (pays === 'FR') return 'FR, c’est la France : la TVA y est due.';
  if (!f.clients.some((c) => c.nom === r.clientNom)) {
    return `${r.clientNom || 'Ce client'} n’a pas de fiche dans ton carnet : ajoute-la, avec son pays.`;
  }
  return { ...f, clients: f.clients.map((c) => (c.nom === r.clientNom ? { ...c, pays } : c)) };
}

/** Reprend la réponse : la question se repose si la TVA est due sur cette facture. */
export function revenirSurTvaNonDue(id: string): string | null {
  const actuel = useFaits.getState().faits;
  const r = actuel.recettes.find((x) => x.id === id);
  if (r?.tvaNonDue == null) return 'Aucune réponse n’est notée sur cette facture.';
  if (actuel.recettes.some((x) => x.annuleEcriture === id)) {
    return 'Cette facture est annulée par un avoir : la réponse ne se reprend plus.';
  }
  ecrireFaits({
    ...actuel,
    recettes: actuel.recettes.map((x) => {
      if (x.id !== id) return x;
      const { tvaNonDue: _, ...reste } = x;
      return reste;
    })
  });
  return null;
}
