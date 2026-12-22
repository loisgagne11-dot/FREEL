import { classementsSurs } from '../domain/calculs/banque.sure';
import { type RegleClassement, type SuiteRegle, cleDeLibelle, estPrelevementPublic, regleDe } from '../domain/calculs/banque.regles';
import { type MouvementBancaire, candidatsPour } from '../domain/calculs/banque';
import { estATraiter } from '../domain/calculs/banque.etat';
import { validerPaiement } from '../domain/calculs/paiement';
import { euros, ratio } from '../domain/types';
import type { Depense, Faits } from './schema';
import { identifiantDepense, rapprocherMouvement } from './ecritures.achats';
import { declarerUrssaf } from './ecritures.echeances';
import { dateDuJour } from './selecteurs';
import { periodeUrssafDuDebit } from './selecteurs.classement';
import { periodesARegler } from './selecteurs.obligations';
import { ecrituresRapprochables } from './selecteurs.rapprochement';
import { ecrireFaits, useFaits } from './store';

/**
 * Les écritures du classement (lot 84) : ce que FREEL range seul à l'import, ce
 * qu'une réponse en fait pour la suite, et le geste qui annule.
 *
 * Chargées avec le Relevé, jamais au premier rendu.
 */

const faitsCourants = (): Faits => useFaits.getState().faits;

const surLaLigne = (faits: Faits, id: string, champs: Partial<MouvementBancaire>): Faits => ({
  ...faits,
  mouvementsBancaires: faits.mouvementsBancaires.map((m) => (m.id === id ? { ...m, ...champs } : m))
});

const NEUVE = { rapprocheAvec: null, sansContrepartie: null, impot: null, ignoree: false } as const;

/** Ce que la suite d'une règle fait d'une ligne. Pur : une série s'écrit en une fois. */
function appliquer(faits: Faits, m: MouvementBancaire, suite: SuiteRegle, classement: 'seule' | null): Faits {
  if (suite.type !== 'depense') {
    return surLaLigne(faits, m.id, {
      ...NEUVE, classement, ...(suite.type === 'autre' ? { sansContrepartie: 'autre' as const } : { ignoree: true })
    });
  }
  const depense: Depense = {
    id: identifiantDepense(faits.depenses),
    libelle: suite.libelle, fournisseur: suite.fournisseur, provenance: suite.provenance,
    montantTtc: euros(-m.montant), tauxTva: suite.tauxTva, payeeLe: m.date,
    // Sans pièce, et le registre la réclame : une règle ne justifie rien.
    justificatifId: null, rapprochement: 'rapproche', compteId: m.compteId ?? null, categorie: suite.categorie
  };
  return surLaLigne({ ...faits, depenses: [...faits.depenses, depense] }, m.id, { ...NEUVE, classement, rapprocheAvec: depense.id });
}

/**
 * Classe ce qui est sûr parmi les lignes qui viennent d'entrer, et rend leur nombre.
 *
 * Les NOUVELLES seulement : une ligne d'un import passé que l'utilisateur a
 * laissée, ou reprise, ne change pas d'état parce qu'il importe un autre mois.
 */
export function classerLesSures(nouvelles: readonly string[], aujourdhui: string = dateDuJour()): number {
  const actuel = faitsCourants();
  const sures = classementsSurs(
    new Set(nouvelles), actuel.mouvementsBancaires, ecrituresRapprochables(actuel), actuel.reglesClassement
  );
  let faits = actuel;
  let classees = 0;
  for (const s of sures) {
    const m = faits.mouvementsBancaires.find((x) => x.id === s.mouvementId);
    if (m === undefined) continue;
    if (s.type === 'regle') { faits = appliquer(faits, m, s.regle.suite, 'seule'); classees += 1; continue; }
    const { ecriture } = s;
    if (ecriture.aPayer === true) {
      const paiement = validerPaiement(m.date, String(-m.montant), ecriture.montant, aujourdhui);
      if (!paiement.ok) continue;
      faits = {
        ...faits,
        echeances: faits.echeances.map((e) => (e.id === ecriture.id
          ? { ...e, payeeLe: paiement.payeeLe, montantPaye: paiement.montantPaye } : e))
      };
    }
    faits = surLaLigne(faits, m.id, {
      ...NEUVE, rapprocheAvec: ecriture.id, classement: ecriture.aPayer === true ? 'seule_payee' : 'seule'
    });
    classees += 1;
  }
  if (classees > 0) ecrireFaits(faits);
  return classees;
}

/**
 * Annule un classement fait seul : la ligne revient à traiter, et tout ce que
 * FREEL avait écrit avec elle s'en va — le paiement de l'échéance s'il l'avait
 * posé, la dépense qu'une règle avait créée.
 *
 * Une dépense à laquelle une pièce ou un lien a été joint depuis reste au
 * registre, « en attente » de son opération : la supprimer jetterait le travail
 * de l'utilisateur. Elle se reproposera sur cette même ligne.
 */
export function annulerClassement(mouvementId: string): void {
  const actuel = faitsCourants();
  const m = actuel.mouvementsBancaires.find((x) => x.id === mouvementId);
  if (m === undefined || (m.classement !== 'seule' && m.classement !== 'seule_payee')) return;
  const garnie = (d: Depense): boolean => d.justificatifId !== null || (d.lienPiece ?? null) !== null;
  ecrireFaits(surLaLigne({
    ...actuel,
    echeances: m.classement !== 'seule_payee' ? actuel.echeances : actuel.echeances.map((e) =>
      (e.id === m.rapprocheAvec ? { ...e, payeeLe: null, montantPaye: null } : e)),
    depenses: actuel.depenses.flatMap((d) =>
      (d.id !== m.rapprocheAvec ? [d] : garnie(d) ? [{ ...d, rapprochement: 'en_attente' as const }] : []))
  }, mouvementId, { ...NEUVE, classement: 'annulee' }));
}

/** Une règle peut-elle naître de cette ligne ? Ni un libellé qui ne nomme personne, ni un prélèvement public. */
export const peutDevenirRegle = (libelle: string): boolean =>
  cleDeLibelle(libelle) !== null && !estPrelevementPublic(libelle);

/**
 * La réponse devient une règle, et les lignes identiques qui attendent encore la
 * suivent — sauf celles que l'utilisateur a reprises. Rend le nombre de ces
 * lignes.
 *
 * Une nouvelle réponse sur le même libellé et le même montant REMPLACE la
 * précédente : deux règles contraires se départageraient par leur ordre.
 */
export function poserRegle(mouvementId: string, suite: SuiteRegle): number {
  const actuel = faitsCourants();
  const m = actuel.mouvementsBancaires.find((x) => x.id === mouvementId);
  const cle = m === undefined ? null : cleDeLibelle(m.libelle);
  if (m === undefined || cle === null || !peutDevenirRegle(m.libelle)) return 0;
  const regle: RegleClassement = {
    id: `reg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    cle, montant: m.montant, suite, poseeLe: dateDuJour()
  };
  const ecritures = ecrituresRapprochables(actuel);
  let faits: Faits = {
    ...actuel,
    reglesClassement: [...actuel.reglesClassement
      .filter((r) => r.cle !== cle || Math.abs(r.montant - m.montant) >= 0.005), regle]
  };
  const pareilles = actuel.mouvementsBancaires.filter((x) => x.id !== mouvementId && estATraiter(x)
    && x.classement !== 'annulee' && regleDe(x, [regle]) !== null && candidatsPour(x, ecritures).length === 0);
  for (const x of pareilles) faits = appliquer(faits, x, suite, 'seule');
  ecrireFaits(faits);
  return pareilles.length;
}

export function retirerRegle(id: string): void {
  const actuel = faitsCourants();
  ecrireFaits({ ...actuel, reglesClassement: actuel.reglesClassement.filter((r) => r.id !== id) });
}

/**
 * « Assurance RC Pro » d'un clic : la dépense, et la règle.
 *
 * Taux nul : une opération d'assurance est exonérée de TVA (CGI, art. 261 C,
 * 2°) ; ce qu'elle porte est la taxe sur les conventions d'assurance, qui ne se
 * récupère pas.
 */
export function classerEnAssurance(mouvementId: string, fournisseur: string): number {
  const actuel = faitsCourants();
  const m = actuel.mouvementsBancaires.find((x) => x.id === mouvementId);
  if (m === undefined || !(m.montant < 0)) return 0;
  const suite: SuiteRegle = {
    type: 'depense', categorie: 'Assurance RC Pro', libelle: 'Assurance RC Pro', fournisseur, tauxTva: ratio(0), provenance: 'france'
  };
  ecrireFaits(appliquer(actuel, m, suite, null));
  return poserRegle(mouvementId, suite);
}

/** « Sans contrepartie » ou « Ignorer », et la règle qui va avec. */
export function classerSansEcriture(mouvementId: string, type: 'autre' | 'ignorer'): number {
  const actuel = faitsCourants();
  const m = actuel.mouvementsBancaires.find((x) => x.id === mouvementId);
  if (m === undefined) return 0;
  ecrireFaits(appliquer(actuel, m, { type }, null));
  return poserRegle(mouvementId, { type });
}

/**
 * « C'est ma cotisation du 3ᵉ trimestre » : la période est déclarée et payée,
 * d'une réponse. Le montant débité est celui que l'Urssaf a calculé ; la date
 * de la déclaration, elle, n'est pas au relevé : elle reste à compléter dans
 * Obligations, jamais devinée. `choisie` : l'utilisateur a dit une autre période
 * que celle proposée. Rend le motif du refus, ou `null`.
 */
export function payerCotisation(mouvementId: string, choisie?: string): string | null {
  const actuel = faitsCourants();
  const m = actuel.mouvementsBancaires.find((x) => x.id === mouvementId);
  if (m === undefined) return 'Cette ligne n’est plus au relevé.';
  const periode = choisie === undefined ? periodeUrssafDuDebit(actuel, m.date, -m.montant)
    : periodesARegler(actuel, m.date).find((p) => p.id === choisie) ?? null;
  if (periode === null) return 'Aucune période à déclarer ne correspond à cette date.';
  const appel = declarerUrssaf(periode, null, euros(-m.montant));
  return appel === null ? 'Cette période porte déjà un appel.' : rapprocherMouvement(mouvementId, appel);
}
