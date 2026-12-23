import type { DateISO, Mois } from '../../domain/types';
import type { Faits } from '../../state/schema';
import type { RapportDeSynthese } from '../../state/selecteurs.rapport';
import type { SeuilDeLAnnee } from '../../state/selecteurs.tresorerie';
import { eur, formaterJours } from '../format';
import { deMoisAMois, libellePeriode } from '../screens/Activite.analyse.lecture';
import { jourEtMoisLong } from '../screens/Activite.missions.titre';
import { signeDe } from '../screens/Obligations.lecture';
import { jourMoisAnnee, moisEtAnnee } from '../screens/Tresorerie.lecture';

/**
 * Le rapport de synthèse mis en mots (lot 66) : tout le texte du PDF, et
 * rien que lui. `rapportPdf` ne fait que le placer — comme le compte rendu,
 * la mise en page ne décide d'aucun mot, et un test relit le fichier contre
 * ce modèle.
 *
 * Deux marques, celles de l'écran : ≈ pour un montant estimé, ◇ pour ce qui
 * ne se calcule pas. Une ligne qui s'abstient le dit, avec sa raison ; elle
 * ne devient jamais un zéro (invariant 3).
 *
 * « Masquer les montants » ne s'applique pas (décision 30) : le rapport est
 * un papier qu'on se fait pour soi, et un papier masqué ne dit plus rien.
 */

export interface LigneRapport {
  readonly libelle: string;
  readonly valeur: string;
  /** La valeur est une abstention (◇) : elle se lit en gris italique. */
  readonly abstention?: boolean;
  readonly gras?: boolean;
  /** Les précisions sous la ligne, une par ligne de texte. */
  readonly notes?: readonly string[];
}

export interface BlocRapport {
  readonly titre: string;
  /** Sur quoi porte le bloc : la période, aujourd'hui, l'année civile. */
  readonly portee: string;
  readonly lignes: readonly LigneRapport[];
}

export interface ModeleRapport {
  readonly titre: string;
  readonly sousTitre: string;
  readonly blocs: readonly BlocRapport[];
  readonly pied: string;
  readonly morceauxDuNom: readonly string[];
}

const MOINS = '−';
/** Une balance se lit signée : « + 9 800 € », « − 1 200 € ». */
const signe = (n: number): string => (n < 0 ? `${MOINS} ${eur(-n)}` : `+ ${eur(n)}`);
const jjmmaaaa = (d: DateISO): string => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const factures = (n: number, montant: number): string => (n === 0 ? 'Aucune' : `${n} · ${eur(montant)}`);
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;

function quand(r: RapportDeSynthese): string {
  const { periode: p, bornes: b, aujourdhui } = r;
  if (b === null) return libellePeriode(p);
  const enCours = b.au === aujourdhui.slice(0, 7);
  const fin = enCours ? `, au ${jourEtMoisLong(aujourdhui, aujourdhui)}` : '';
  switch (p.pas) {
    case 'exercice': return `Exercice ${p.debut.slice(0, 4)}, ${deMoisAMois(b.du, b.au)}${fin}`;
    case 'creation': return `Depuis la création, ${deMoisAMois(b.du, b.au)}${fin}`;
    default: return `${libellePeriode(p)}${fin}`;
  }
}

function blocChiffre(r: RapportDeSynthese): BlocRapport {
  const titre = 'Ton chiffre d’affaires et ton bénéfice';
  if (r.bornes === null || r.balance === null) {
    return { titre, portee: 'période choisie', lignes: [{ libelle: 'Cette période', valeur: '◇ Aucune activité', abstention: true }] };
  }
  const b = r.benefice;
  /* Décision 38 (21/12) : le bénéfice avant impôt — l'encaissé moins les
     charges de l'entreprise —, puis après impôt sur le revenu, la ligne que
     la décision 30 demandait (« Bénéfice net après impôt »). Une seule ligne
     changeait de sens selon que l'impôt se calcule ou non.
     Décision 39 (« Après impôt en tête ») : un tableau garde l'ordre du
     calcul, l'avant-impôt d'abord ; c'est l'après-impôt qui porte le gras,
     comme il porte le grand chiffre des écrans. */
  const benefices: readonly LigneRapport[] = b.statut === 'refuse'
    ? [{ libelle: 'Bénéfice avant impôt', valeur: '◇ Non calculé', abstention: true, notes: [b.motif] }]
    : [
      {
        libelle: 'Bénéfice avant impôt — après cotisations, CFP, CFE et dépenses',
        valeur: eur(b.valeur.composition.beneficeAvantImpot),
        // Sans impôt calculable, l'avant-impôt est le dernier chiffre sûr : il garde le gras.
        ...(b.valeur.composition.impot === null ? { gras: true } : {})
      },
      b.valeur.composition.impot === null
        ? {
          libelle: 'Bénéfice après impôt sur le revenu', valeur: '◇ Non calculé', abstention: true,
          notes: [`◇ Impôt sur le revenu non calculé${b.valeur.avantImpot === null ? '' : ` : ${b.valeur.avantImpot}`}`]
        }
        : {
          libelle: 'Bénéfice après impôt sur le revenu',
          gras: true,
          // La règle du héros de l'Analyse, à l'identique : le montant reste nu,
          // et seul un trimestre ou un mois en hypothèse dit sa répartition.
          valeur: eur(b.valeur.composition.benefice),
          ...((r.periode.pas === 'trimestre' || r.periode.pas === 'mois') && b.statut === 'hypothese'
            ? { notes: [`◇ Réparti : l’impôt au barème et la CFE sont annuels ; sur un ${r.periode.pas === 'mois' ? 'mois' : 'trimestre'}, ils sont répartis au prorata de l’encaissé.`] }
            : {})
        }
    ];
  return {
    titre,
    portee: 'période choisie',
    lignes: [
      { libelle: 'Chiffre d’affaires réalisé', valeur: eur(r.realise) },
      { libelle: 'Chiffre d’affaires encaissé, hors taxes', valeur: eur(r.encaisse) },
      ...benefices,
      {
        libelle: 'Balance — entrées moins sorties du compte, TVA comprise',
        valeur: signe(r.balance.balance),
        notes: [`${eur(r.balance.entrees)} entrés, ${eur(r.balance.sorties)} sortis`]
      }
    ]
  };
}

function finDesJours(r: RapportDeSynthese): string {
  const v = r.activite.visibilite;
  switch (v.type) {
    case 'rien': return 'Rien de signé';
    case 'sans_fin': return 'Sans date de fin';
    case 'date': return `jusqu’au ${jjmmaaaa(v.date)}`;
  }
}

function blocActivite(r: RapportDeSynthese): BlocRapport {
  const o = r.activite.occupation;
  const date = jourEtMoisLong(r.aujourdhui, r.aujourdhui);
  return {
    titre: 'Ton activité',
    portee: 'période · aujourd’hui',
    lignes: [
      {
        libelle: `Taux d’occupation ${r.activite.annee}, au ${date}`,
        ...(o.taux === null
          ? { valeur: '◇ Aucun jour ouvré encore', abstention: true }
          : { valeur: `${Math.round(o.taux * 100)} %`, notes: [`${formaterJours(o.travailles)} j travaillés sur ${formaterJours(o.ouvrables)} j ouvrés`] })
      },
      { libelle: 'Clients qui t’ont payé sur la période', valeur: String(r.clients) },
      { libelle: 'Jours de travail signés', valeur: finDesJours(r) }
    ]
  };
}

function blocFactures(r: RapportDeSynthese): BlocRapport {
  const total = r.creances.reduce((t, x) => ({ n: t.n + x.nombre, m: t.m + x.montant }), { n: 0, m: 0 });
  const retard = r.creances.filter((x) => x.anciennete !== 'non_echue')
    .reduce((t, x) => ({ n: t.n + x.nombre, m: t.m + x.montant }), { n: 0, m: 0 });
  return {
    titre: 'Tes factures',
    portee: 'aujourd’hui',
    lignes: [
      { libelle: 'En attente de paiement', valeur: factures(total.n, total.m) },
      { libelle: 'Dont en retard', valeur: factures(retard.n, retard.m) }
    ]
  };
}

function blocObligations(r: RapportDeSynthese): BlocRapport {
  const enRetard = r.obligations.filter((o) => signeDe(o) === 'en_retard');
  const verser: LigneRapport = r.versable.statut === 'refuse'
    ? { libelle: 'Tu peux te verser', valeur: `◇ ${r.versable.motif}`, abstention: true }
    : r.disponible < 0
      ? { libelle: 'Tu peux te verser', valeur: 'Rien', notes: [`Ton disponible est négatif : le dû dépasse le solde de ${eur(-r.disponible)}.`] }
      : { libelle: 'Tu peux te verser', valeur: eur(r.versable.valeur), gras: true };
  return {
    titre: 'Tes obligations',
    portee: 'aujourd’hui',
    lignes: [
      {
        libelle: 'En retard',
        valeur: enRetard.length === 0 ? 'Aucune' : pluriel(enRetard.length, 'obligation'),
        notes: enRetard.map((o) => o.libelle)
      },
      { libelle: 'Reste à sortir — URSSAF, CFP, TVA, impôt, CFE', valeur: eur(r.resteASortir) },
      verser
    ]
  };
}

function noteDeSeuil(l: SeuilDeLAnnee, close: boolean): readonly string[] {
  if (l.encaisse >= l.seuil) return ['Seuil franchi.'];
  if (close) return [`Non franchi : ${eur(l.seuil - l.encaisse)} en dessous.`];
  const pipeline = l.parLePipeline.statut === 'prevu'
    ? `franchi en ${moisEtAnnee(l.parLePipeline.mois)}` : 'pas franchi d’ici le 31 décembre';
  const rythme = l.auRythme.statut === 'prevu' ? `vers ${moisEtAnnee(l.auRythme.mois as Mois)}`
    : l.auRythme.statut === 'hors_annee' ? 'pas cette année'
      : l.auRythme.statut === 'indeterminable' ? `pas de projection, ${l.auRythme.motif}` : 'déjà franchi';
  return [
    `Il reste ${eur(l.seuil - l.encaisse)} HT avant le seuil.`,
    `≈ Par ce qui est émis et signé : ${pipeline}. Au rythme de l’encaissé depuis janvier : ${rythme}.`
  ];
}

function blocSeuils(r: RapportDeSynthese, faits: Faits): BlocRapport {
  const s = r.seuils;
  const ligne = (nom: SeuilDeLAnnee['nom']): SeuilDeLAnnee | undefined => s.lignes.find((l) => l.nom === nom);
  const lignes: LigneRapport[] = [];
  const franchise = ligne('franchise');
  const majore = ligne('majore');
  const a = s.seuils.assujettissementTva;
  if (franchise === undefined) {
    lignes.push({
      libelle: 'Franchise de TVA', valeur: '◇ Non calculée', abstention: true,
      notes: s.seuils.franchiseTva.statut === 'refuse' ? [s.seuils.franchiseTva.motif] : []
    });
  } else {
    // Depuis quand collecter : la phrase de `Redevabilite`, sous la Trésorerie.
    const redevabilite = a.statut === 'refuse' ? `◇ ${a.motif}`
      : a.valeur.cas === 'sous_franchise' ? 'Tu restes en franchise : pas de TVA à collecter.'
        : a.valeur.cas === 'perte_franchise'
          ? `Franchise perdue à compter du 1er ${moisEtAnnee(a.valeur.depuis)} : l’encaissé a dépassé la franchise simple, sans atteindre le seuil majoré.`
          : `Redevable de la TVA depuis le ${jourMoisAnnee(a.valeur.depuisLe)}.`;
    lignes.push({
      libelle: `Franchise de TVA — ${eur(franchise.seuil)} HT`,
      valeur: `${eur(franchise.encaisse)} encaissés`,
      notes: [redevabilite, ...noteDeSeuil(franchise, r.anneeClose)]
    });
  }
  // Le seuil majoré a sa ligne, comme son anneau à l'écran : au-delà, la TVA
  // est due sur-le-champ, et « il reste 9 090 € » sous la franchise simple
  // laisserait croire que c'est elle qui est loin.
  if (majore !== undefined) {
    lignes.push({
      libelle: `Seuil majoré de TVA — ${eur(majore.seuil)} HT`,
      valeur: `${Math.round((majore.encaisse / majore.seuil) * 100)} % atteint`,
      notes: noteDeSeuil(majore, r.anneeClose)
    });
  }
  const plafond = ligne('plafond');
  const nomPlafond = `Plafond micro-${faits.entreprise.typeActivite === 'BNC' ? 'BNC' : 'BIC'}`;
  if (plafond === undefined) {
    lignes.push({
      libelle: nomPlafond, valeur: '◇ Non calculé', abstention: true,
      notes: s.seuils.plafondMicro.statut === 'refuse' ? [s.seuils.plafondMicro.motif] : []
    });
  } else {
    lignes.push({
      libelle: `${nomPlafond} — ${eur(plafond.seuil)} HT`,
      valeur: `${Math.round((plafond.encaisse / plafond.seuil) * 100)} % atteint`,
      notes: [
        ...noteDeSeuil(plafond, r.anneeClose),
        // L'avis face au plafond (décision 30), lu au CA projeté du Pilote :
        // encaissé de l'année plus factures envoyées et planning signé.
        ...(r.anneeClose ? [] : [`≈ ${eur(s.projete)} HT projetés sur l’année, ${s.projete > plafond.seuil ? 'au-dessus' : 'en dessous'} du plafond.`]),
        'Dépassé deux années de suite, il fait sortir du régime micro au 1er janvier suivant.'
      ]
    });
  }
  return { titre: 'Tes seuils de l’année', portee: `année civile ${s.annee}`, lignes };
}

export function modeleDuRapport(faits: Faits, r: RapportDeSynthese): ModeleRapport {
  const qui = [faits.entreprise.prenom, faits.entreprise.nom].map((x) => x.trim()).filter((x) => x !== '').join(' ');
  const sousTitre = [qui, quand(r), `édité le ${jjmmaaaa(r.aujourdhui)}`].filter((x) => x !== '').join(' · ');
  return {
    titre: 'Rapport de synthèse',
    sousTitre,
    blocs: [blocChiffre(r), blocActivite(r), blocFactures(r), blocObligations(r), blocSeuils(r, faits)],
    pied: 'Établi par FREEL à partir de tes saisies. ≈ estimé, ◇ non calculé.',
    morceauxDuNom: ['Rapport de synthèse', libellePeriode(r.periode)]
  };
}
