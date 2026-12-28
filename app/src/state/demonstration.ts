import { type DateISO, dateISO, euros, type Mois } from '../domain/types';
import { joursFeries } from '../domain/calculs/calendrier';
import { ordreDesDeclarees } from '../domain/calculs/declarations';
import type { PeriodeDeclaree } from '../domain/calculs/declarations.declarees';
import { dateDeLEtape, finDuMois } from '../domain/calculs/obligations';
import type { Echeance } from '../domain/calculs/provisions';
import { type Client, type Depense, type Faits, type Mission, type Recette, faitsVides } from './schema';
import { completerFaits } from './schema.migrations';
import { obligationsEntre } from './selecteurs.obligations';

/**
 * Le dossier du mode démo : 100 000 € HT encaissés par an, en dix factures de
 * 10 000 € (lot 142, demande du 28/12 : « simple à comprendre »).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CONSTRUIT POUR LE JOUR OÙ ON L'OUVRE, ET NON DÉCALÉ
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le fichier d'avant, écrit au 10 juin, s'avançait par semaines. Ses totaux
 * changeaient donc avec la date, et le 28 décembre il accueillait un inconnu
 * par « sept choses à faire », dont une erreur d'URSSAF qui n'en était pas une.
 *
 * Seize jours par mois à 625 €, sauf en août et en novembre ; la facture part
 * à la fin du mois, l'argent arrive le 3 suivant. Fin juin, 60 000 €
 * encaissés ; fin décembre, 100 000 € : cela se vérifie de tête.
 *
 * 100 000 € dépasse le plafond du micro-BNC (83 600 € en 2026) : choix du
 * propriétaire, prévenu, le 29/12. L'an passé reste donc à 54 000 €, sous le
 * plafond : deux années de suite au-dessus feraient sortir du régime que la
 * démonstration affiche.
 *
 * Les déclarations et leurs paiements ne sont pas écrits ici : ils reprennent
 * ce que l'application calcule, sinon ils cesseraient de tomber juste au
 * premier changement de taux.
 */
const JOURS_PAR_MOIS = 16;
const MOIS_SANS_MISSION = new Set([8, 11]);

const iso = (a: number, m: number, j: number): DateISO =>
  dateISO(new Date(Date.UTC(a, m - 1, j)).toISOString().slice(0, 10));
const decaler = (d: DateISO, jours: number): DateISO =>
  dateISO(new Date(Date.parse(d) + jours * 86_400_000).toISOString().slice(0, 10));

/** Du lundi au jeudi, puis les vendredis s'il en manque : un mai plein de fériés garde ses seize jours. */
function joursTravailles(annee: number, m: number): DateISO[] {
  const feries = new Set<string>(joursFeries(annee));
  const ouvres: DateISO[] = [];
  for (let j = 1; j <= 31; j += 1) {
    const d = iso(annee, m, j);
    const jour = new Date(d).getUTCDay();
    if (d.slice(5, 7) === String(m).padStart(2, '0') && jour >= 1 && jour <= 5 && !feries.has(d)) ouvres.push(d);
  }
  const vendredi = (d: DateISO): number => (new Date(d).getUTCDay() === 5 ? 1 : 0);
  return [...ouvres].sort((a, b) => vendredi(a) - vendredi(b) || a.localeCompare(b)).slice(0, JOURS_PAR_MOIS).sort();
}

interface Contrat {
  readonly cle: string; readonly client: string; readonly adresse: string; readonly objet: string;
  readonly tjm: number; readonly debut: DateISO; readonly fin: DateISO | null; readonly couleur: string;
}

export function dossierDemonstration(aujourdhui: DateISO): Faits {
  const annee = Number(aujourdhui.slice(0, 4));
  const creation = iso(annee - 1, 1, 1);
  const contrats: readonly Contrat[] = [
    { cle: 'novak', client: 'Atelier Novak', adresse: '12 rue des Arts, 69002 Lyon', objet: 'Identité de marque',
      tjm: 375, debut: creation, fin: iso(annee - 1, 10, 31), couleur: '#38bdf8' },
    { cle: 'lumen', client: 'Studio Lumen', adresse: '8 quai de Seine, 75019 Paris', objet: 'Refonte du site',
      tjm: 625, debut: iso(annee - 1, 12, 1), fin: null, couleur: '#22c55e' }
  ];

  const recettes: Record<string, unknown>[] = [];
  const mouvements: Record<string, unknown>[] = [];
  const mouvement = (id: string, date: DateISO, libelle: string, montant: number, avec: string | null, sans: string | null = null): void => {
    mouvements.push({
      id: `mv-${id}`, date, libelle, montant: euros(montant), rapprocheAvec: avec, sansContrepartie: sans,
      ignoree: false, compteId: 'cpt-pro-demo', impot: null
    });
  };
  const depenses: Record<string, unknown>[] = [];
  const compteurs = new Map<string, number>();
  const ajustements: Record<string, Record<string, unknown>> = { novak: {}, lumen: {} };

  for (let a = annee - 1; a <= annee + 1; a += 1) {
    for (let m = 1; m <= 12; m += 1) {
      const cle = `${a}-${String(m).padStart(2, '0')}` as Mois;
      const premier = iso(a, m, 1);
      const contrat = contrats.find((c) => c.debut <= premier && (c.fin === null || premier <= c.fin));
      if (contrat !== undefined && !MOIS_SANS_MISSION.has(m)) {
        joursTravailles(a, m).forEach((d, i) => {
          (ajustements[contrat.cle] as Record<string, unknown>)[d] =
            { quotite: 1, creneaux: ['matin', 'apresMidi'], lieu: i % 4 < 2 ? 'sur_site' : 'teletravail' };
        });
        const emise = finDuMois(cle);
        if (emise < aujourdhui) {
          const n = (compteurs.get(emise.slice(0, 4)) ?? 0) + 1;
          compteurs.set(emise.slice(0, 4), n);
          const ht = JOURS_PAR_MOIS * contrat.tjm;
          const paye = iso(a, m + 1, 3);
          const id = `rec-${cle}`;
          recettes.push({
            id, clientNom: contrat.client, libelle: contrat.objet, montant: euros(ht), tvaCollectee: euros(ht * 0.2),
            emiseLe: emise, envoyeeLe: emise, encaisseeLe: paye <= aujourdhui ? paye : null,
            modeReglement: paye <= aujourdhui ? 'virement' : null, numero: `${emise.slice(0, 4)}-${String(n).padStart(3, '0')}`,
            echeanceLe: finDuMois(iso(a, m + 1, 1).slice(0, 7) as Mois), relancesLe: [], justificatifId: null,
            lignes: [{ designation: contrat.objet, quantite: JOURS_PAR_MOIS, prixUnitaireHt: contrat.tjm, tauxTva: 0.2 }],
            emisePar: 'freel', moisFacture: cle, missionId: `mis-${contrat.cle}`
          });
          if (paye <= aujourdhui) mouvement(id, paye, `VIR SEPA ${contrat.client.toUpperCase()}`, ht * 1.2, id);
        }
      }
      const abonnement = iso(a, m, 5);
      if (abonnement <= aujourdhui) {
        const id = `dep-logiciel-${cle}`;
        depenses.push({
          id, libelle: 'Logiciel de création', fournisseur: 'Éditeur Démo', provenance: 'france', montantTtc: 60, tauxTva: 0.2,
          payeeLe: abonnement, justificatifId: null, rapprochement: 'rapproche', compteId: 'cpt-pro-demo', categorie: 'Logiciels'
        });
        mouvement(id, abonnement, 'PRLV EDITEUR DEMO', -60, id);
      }
      const remuneration = iso(a, m, 6);
      if (remuneration <= aujourdhui && remuneration > iso(annee - 1, 2, 1)) {
        mouvement(`remuneration-${cle}`, remuneration, 'VIR VERS COMPTE PERSONNEL DEMO', -3000, null, 'remuneration');
      }
    }
  }

  const missions = contrats.map((c) => ({
    id: `mis-${c.cle}`, clientId: `cl-${c.cle}`, clientNom: c.client, description: c.objet, tjm: euros(c.tjm),
    debut: c.debut, fin: c.fin, statut: c.fin === null ? 'active' : 'terminee', delaiPaiement: null, facturation: 'commune',
    joursCommandes: null, preavisFinJours: null, reconduction: null, probabilite: null,
    entites: [{
      id: `mis-${c.cle}-co1`, nom: c.client, couleur: c.couleur, adresse: c.adresse, contact: '', email: '', telephone: '',
      rythmes: [], ajustements: ajustements[c.cle]
    }]
  }));

  const vides = faitsVides();
  const sansDeclarations = completerFaits({
    ...vides,
    entreprise: {
      ...vides.entreprise,
      nom: 'Atelier de démonstration', prenom: 'Camille', siret: '000 000 000 00000', debutActivite: creation,
      typeActivite: 'BNC', acre: false, versementLiberatoire: true, tvaDepuis: creation, regimeTva: 'reel_normal', ca3Mensuelle: true,
      tvaIntracom: 'FR00000000000', iban: 'FR00 0000 0000 0000 0000 0000 000', adresse: '1 rue de la Démonstration',
      codePostal: '75010', ville: 'Paris', codeApe: '74.10Z', email: 'contact@atelier-demo.fr',
      urssafPeriodicite: 'trimestriel', onboardingFait: true, emissionFactures: 'freel',
      plateformeAgreee: { nom: 'Plateforme Démo', depuis: creation, emetDepuis: creation }
    },
    clients: contrats.map((c, i) => ({
      id: `cl-${c.cle}`, nom: c.client, adresse: c.adresse, siret: `000 000 000 0000${i + 1}`, email: `compta@${c.cle}.demo`,
      delaiPaiement: 'fdm_30', pays: 'FR', tvaIntracom: '', lieuParDefaut: null
    })) as unknown as readonly Client[],
    missions: missions as unknown as readonly Mission[],
    recettes: recettes as unknown as readonly Recette[],
    depenses: depenses as unknown as readonly Depense[],
    mouvementsBancaires: mouvements as never,
    comptes: [{ id: 'cpt-pro-demo', libelle: 'Compte pro démo' }] as never,
    soldeInitial: euros(5000), soldeInitialAu: decaler(creation, -1), reserve: euros(5000), besoinMensuel: euros(3000),
    objectifCaAnnuel: euros(100_000)
  });
  return declarerEtPayer(sansDeclarations, creation, aujourdhui);
}

/** Chaque obligation passée, déclarée et payée deux jours avant sa limite, au montant que FREEL calcule. */
function declarerEtPayer(faits: Faits, debut: DateISO, aujourdhui: DateISO): Faits {
  const declarees: PeriodeDeclaree[] = [];
  const echeances: Echeance[] = [];
  const veille = decaler(aujourdhui, -1);
  const mouvements = [...faits.mouvementsBancaires];

  function payer(e: Omit<Echeance, 'payeeLe' | 'montantPaye'>, le: DateISO): void {
    echeances.push({ ...e, payeeLe: le, montantPaye: e.montant });
    mouvements.push({
      id: `mv-${e.id}`, date: le, libelle: `PRLV ${e.nature.toUpperCase()} DEMO`, montant: euros(-e.montant), rapprocheAvec: e.id,
      sansContrepartie: null, ignoree: false, compteId: 'cpt-pro-demo', impot: null
    } as never);
  }

  const natures: Partial<Record<string, PeriodeDeclaree['nature']>> = { tva: 'ca3', revenus: 'revenus', cfe: 'cfe_1447c' };
  for (const o of obligationsEntre(faits, debut, decaler(aujourdhui, 45), aujourdhui)) {
    const etape = o.declaration;
    const nature = o.dossier === 'urssaf' ? 'urssaf' : natures[o.dossier];
    if (etape === undefined || nature === undefined || etape.etat === 'a_venir') continue;
    const limite = dateDeLEtape(etape);
    const le = limite < aujourdhui ? decaler(limite, -2) : veille;
    if (nature === 'urssaf') {
      const t = /^(\d{4})-T(\d)$/.exec(o.periode);
      const mois = t === null ? [o.periode]
        : [2, 1, 0].map((k) => `${t[1]}-${String(Number(t[2]) * 3 - k).padStart(2, '0')}`);
      declarees.push(...mois.map((periode) => ({ nature: 'urssaf' as const, periode, declareeLe: le })));
    } else {
      declarees.push({ nature, periode: o.periode, declareeLe: le });
    }
    const montant = o.montant === null || o.montant.statut === 'refuse' ? 0 : o.montant.valeur;
    if (montant <= 0 || (o.dossier !== 'urssaf' && o.dossier !== 'tva')) continue;
    payer({
      id: `ech-${o.id}`, nature: o.dossier === 'tva' ? 'tva' : 'urssaf', montant: euros(montant), echeanceLe: limite,
      ...(o.dossier === 'tva' ? { obligation: o.id } : { periode: o.periode })
    } as Omit<Echeance, 'payeeLe' | 'montantPaye'>, le);
  }

  // L'avis de CFE paraît en novembre ; la première année en est exonérée.
  const annee = Number(aujourdhui.slice(0, 4));
  if (aujourdhui >= iso(annee, 11, 15)) {
    const limite = iso(annee, 12, 15);
    const e = { id: `ech-cfe-${annee}`, nature: 'cfe' as const, montant: euros(300), echeanceLe: limite };
    if (aujourdhui > iso(annee, 12, 12)) payer(e, iso(annee, 12, 12));
    else echeances.push({ ...e, payeeLe: null, montantPaye: null });
  }

  return { ...faits, periodesDeclarees: declarees.sort(ordreDesDeclarees), echeances, mouvementsBancaires: mouvements };
}
