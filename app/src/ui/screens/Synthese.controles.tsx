import type { ReactNode } from 'react';
import type { SyntheseBanque } from '../../state/selecteurs.synthese.banque';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import { jourEtMois } from './Synthese.mots';

export interface Point { readonly cle: string; readonly titre: ReactNode; readonly suite?: ReactNode; readonly lien?: readonly [string, string] }

/** Un relevé plus vieux que cela ne dit plus la trésorerie du jour. */
const RELEVE_RECENT_JOURS = 35;

/**
 * Ce qui est à régler avant d'envoyer, et ce qui l'est déjà. Une banque écarte
 * un dossier pour une déclaration en retard que dix minutes auraient réglée.
 */
export function controlesDe(s: SyntheseBanque): { readonly regler: readonly Point[]; readonly bon: readonly Point[] } {
  const regler: Point[] = [];
  const bon: Point[] = [];
  for (const o of s.retards) {
    const etape = o.declaration?.etat === 'en_retard' ? o.declaration : o.paiement;
    const limite = etape?.limite;
    regler.push({
      cle: o.id, titre: o.libelle, lien: ['#/obligations', 'Régler dans Obligations'],
      suite: <>En retard{limite !== undefined && limite.statut !== 'refuse' && <> depuis le {jourEtMois(limite.valeur)}</>}{o.montant !== null && o.montant.statut !== 'refuse' && <>, <Montant>{eur(o.montant.valeur)}</Montant></>}</>
    });
  }
  if (s.declarations === null) {
    regler.push({ cle: 'declarations', titre: 'Une déclaration à vérifier', suite: 'On ne sait pas dire si elle est faite.', lien: ['#/obligations', 'Ouvrir Obligations'] });
  } else if (s.declarations.statut === 'a_jour') bon.push({ cle: 'declarations', titre: 'Déclarations à jour' });
  if (s.identite.manque.length > 0) {
    regler.push({ cle: 'identite', titre: 'En-tête à compléter', suite: `Il manque ${s.identite.manque.join(', ')}.`, lien: ['#/reglages', 'Ouvrir Réglages'] });
  } else bon.push({ cle: 'identite', titre: 'En-tête complet' });
  if (s.clients.enRetard > 0) {
    regler.push({ cle: 'factures', titre: 'Factures en retard', suite: <><Montant>{eur(s.clients.enRetard)}</Montant> à relancer</>, lien: ['#/factures', 'Ouvrir Factures'] });
  } else bon.push({ cle: 'factures', titre: 'Aucune facture en retard' });
  const releve = s.comptes.dernierReleve;
  const age = releve === null ? null : Math.round((Date.parse(s.aujourdhui) - Date.parse(releve)) / 86_400_000);
  if (releve === null || (age !== null && age > RELEVE_RECENT_JOURS)) {
    regler.push({
      cle: 'releve', titre: releve === null ? 'Aucun relevé importé' : 'Relevé bancaire à actualiser', lien: ['#/tresorerie/releve', 'Importer un relevé'],
      suite: releve === null ? 'Ta trésorerie est reconstituée de tes saisies.' : `Le dernier va jusqu’au ${jourEtMois(releve)}.`
    });
  } else bon.push({ cle: 'releve', titre: `Relevé bancaire à jour, ${jourEtMois(releve)}` });
  return { regler, bon };
}
