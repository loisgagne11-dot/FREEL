import type { ReactNode } from 'react';
import type { EcritureRapprochable, MouvementBancaire } from '../domain/calculs/banque';
import { classeeSeule } from '../domain/calculs/banque.etat';
import { regleDe } from '../domain/calculs/banque.regles';
import { type Regroupement, regroupementDe } from '../domain/calculs/banque.regroupements';
import type { DateISO } from '../domain/types';
import type { Faits } from '../state/schema';
import { ecrituresRapprochables } from '../state/selecteurs.rapprochement';
import { Montant } from './components/Montant';
import { PartImpotDite } from './components/VirementAvecImpot';
import { auCentime, dateCourte } from './format';
import { enumerer, somme } from './questionsDuReleve';

/**
 * Ce qu'une ligne réglée du relevé a réglé, en clair. La carte du compte et la
 * fenêtre du relevé la disent pareil : elles en portaient deux versions, et la
 * même ligne était « ignorée » d'un côté, « hors de ton solde » de l'autre.
 *
 * Un regroupement se lit d'un bloc : deux virements et trois prélèvements en
 * deux lignes séparées, on ne savait plus lequel avait payé quoi.
 */
export interface LigneReglee {
  readonly cle: string;
  readonly date: DateISO;
  readonly montant: number;
  /** Vide : une échéance payée avec ce qui restait sur l'autre compte. */
  readonly lignes: readonly MouvementBancaire[];
  readonly groupe: Regroupement | null;
  readonly titre: string;
  readonly banque: string;
  readonly details: readonly ReactNode[];
  /** L'achat rapproché dont la facture manque encore : elle s'ajoute d'ici. */
  readonly sansPiece: string | null;
}

const jourCourt = (d: DateISO | null): string => dateCourte(d).replace(/\s\d{4}$/u, '');

export function lignesReglees(faits: Faits, mouvements: readonly MouvementBancaire[], sansLigne = false): readonly LigneReglee[] {
  const ecritures = new Map(ecrituresRapprochables(faits).map((e) => [e.id, e]));
  const paye = new Map(faits.echeances.map((e) => [e.id, e.montantPaye ?? e.montant]));
  const seules: LigneReglee[] = [];
  const groupes = new Map<string, MouvementBancaire[]>();
  for (const m of mouvements) {
    const g = regroupementDe(m, faits.regroupements);
    if (g === null) seules.push(uneSeule(faits, m, m.rapprocheAvec === null ? null : ecritures.get(m.rapprocheAvec) ?? null));
    else groupes.set(g.id, [...(groupes.get(g.id) ?? []), m]);
  }
  const reunies = faits.regroupements.flatMap((g): readonly LigneReglee[] => {
    const lignes = (groupes.get(g.id) ?? []).sort((a, b) => a.date.localeCompare(b.date));
    if (lignes.length === 0 && (!sansLigne || faits.mouvementsBancaires.some((m) => m.rapprocheAvec === g.id))) return [];
    const siennes = g.ecritures.flatMap((id) => ecritures.get(id) ?? []);
    const date = lignes.at(-1)?.date ?? siennes.reduce<DateISO | null>((d, e) => (e.date !== null && (d === null || e.date > d) ? e.date : d), null);
    if (date === null) return [];
    const montants = siennes.map((e) => ({ libelle: e.libelle, montant: paye.get(e.id) ?? Math.abs(e.montant) }));
    const detail = siennes.length === 0 ? null : <Montant key="m">{montants.map((x) => `${x.libelle} ${auCentime(x.montant)}`).join(', ')}</Montant>;
    return [{
      cle: g.id, date, lignes, groupe: g, sansPiece: null,
      montant: lignes.length === 0 ? -somme(montants) : somme(lignes),
      titre: titreDuGroupe(faits, g, siennes, lignes.length),
      banque: lignes[0]?.libelle ?? 'avec ce qui y restait',
      details: [lignes.length > 1 ? `${lignes.length} ${g.nature === 'autre_compte' ? 'virements' : 'lignes'}, ${enumerer(lignes.map((m) => jourCourt(m.date)))}` : null, detail].filter((x) => x !== null)
    }];
  });
  return [...seules, ...reunies].sort((a, b) => b.date.localeCompare(a.date));
}

function titreDuGroupe(faits: Faits, g: Regroupement, ecritures: readonly EcritureRapprochable[], lignes: number): string {
  if (g.nature === 'autre_compte') return ecritures.length === 0 ? 'Viré vers ton autre compte' : 'Payé depuis ton autre compte';
  const noms = ecritures.map((e) => faits.recettes.find((r) => r.id === e.id)?.numero || e.libelle);
  if (ecritures[0]?.nature === 'recette') return `Factures ${enumerer(noms)}, encaissées`;
  return lignes > 1 ? `${enumerer(noms)}, payé en ${lignes} fois` : `${enumerer([...new Set(noms)])}, payés`;
}

function uneSeule(faits: Faits, m: MouvementBancaire, e: EcritureRapprochable | null): LigneReglee {
  const depense = e?.nature === 'depense' ? faits.depenses.find((d) => d.id === e.id) : undefined;
  const numero = e?.nature === 'recette' ? faits.recettes.find((r) => r.id === e.id)?.numero ?? '' : '';
  const versement = m.rapprocheAvec === null && m.sansContrepartie === 'remuneration';
  const titre = m.rapprocheAvec !== null
    ? e === null ? 'Rapprochée' : e.nature === 'echeance' ? `${e.libelle}, échéance payée`
      : e.nature === 'recette' && m.montant > 0 ? `${numero ? `Facture ${numero}` : e.libelle}, encaissée` : e.libelle || 'Rapprochée'
    : versement ? 'Versé sur ton compte perso' : m.ignoree ? 'Rien à voir avec ton activité' : m.montant < 0 ? 'Frais ou remboursement' : 'Remboursement ou apport';
  const detail = versement ? m.impot == null ? null : <>dont <PartImpotDite part={m.impot} /></>
    : m.rapprocheAvec !== null ? null : m.ignoree ? 'ne compte nulle part' : 'compte dans ton solde';
  const signes = !classeeSeule(m) ? null
    // Le même fait, que FREEL ait reconnu l'achat ou que l'utilisateur ait touché « Matériel » : « rapprochée seule » mentait une fois sur deux.
    : depense !== undefined && depense.recurrenteId == null && m.classement !== 'seule_notee' && regleDe(m, faits.reglesClassement) === null ? 'noté dans tes achats'
    : `rapprochée seule : ${e?.nature === 'echeance' ? 'montant et date de l’échéance'
    : e?.nature === 'recette' ? 'montant TTC et date exacts'
      : m.classement === 'seule_notee' ? 'montant et date de l’achat que tu avais noté'
        : depense?.recurrenteId != null ? 'dépense qui revient'
          : regleDe(m, faits.reglesClassement) !== null ? 'montant et règle que tu as posée' : 'd’après son libellé'}`;
  return {
    cle: m.id, date: m.date, montant: m.montant, lignes: [m], groupe: null, titre, banque: m.libelle,
    details: [detail, signes].filter((x) => x !== null),
    sansPiece: depense !== undefined && depense.justificatifId === null && (depense.lienPiece ?? null) === null ? depense.id : null
  };
}
