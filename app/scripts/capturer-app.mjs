/**
 * Capture NOS écrans, sous les mêmes noms que ceux du handoff.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI DEUX DOSSIERS DE CAPTURES ET PAS UN
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `docs/design/captures/` dit ce que le design VEUT.
 * `docs/design/captures-app/` dit ce que l'application FAIT.
 *
 * Deux images côte à côte se comparent ; deux descriptions, non. Trois
 * décisions de conception ont été prises « d'après le handoff » en le lisant au
 * lieu de le regarder, et les trois étaient fausses — un donut pris pour une
 * barre, un graphe combiné pris pour deux, un découpage mensuel pris pour des
 * plages libres. Les tests étaient verts à chaque fois.
 *
 * Depuis le lot 51, une capture porte le nom de l'ÉCRAN de l'application —
 * `tresorerie`, `factures-clients` — et non plus celui du handoff, dont la
 * navigation a été refaite : `argent-performance` désignait un pilier qui
 * n'existe plus. La paire n'est pas perdue pour autant : la vue dit son
 * homonyme du handoff (`handoff`), et `INDEX.md` l'écrit en regard. C'est ce
 * qui permet à `controleur-visuel` d'ouvrir la paire sans deviner.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE MÊME JEU DE DONNÉES DES DEUX CÔTÉS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `docs/design/jeu-de-demonstration.json` reprend les clients, missions,
 * factures et échéances du handoff. Sans lui, notre capture montrerait des
 * écrans vides et la comparaison ne dirait rien : un écran vide est conforme à
 * tout.
 *
 * L'horloge est figée au 10 juin 2026, date du handoff. Un « aujourd'hui » qui
 * bouge ferait bouger la moitié des chiffres d'une capture à l'autre, et on ne
 * saurait plus distinguer une régression d'un jour qui passe.
 *
 * Usage : node scripts/capturer-app.mjs [--theme=calme|nuit|clair|sombre] [--ecran=tresorerie]
 *                                        [--jeu=essai] [--largeur=390] [--port=4174]
 *
 * Sans `--theme`, Calme et Nuit : la direction retenue le 13/11, et le thème
 * par défaut d'un nouvel utilisateur depuis le lot 51. Les deux autres se
 * demandent un par un.
 *
 * `--largeur` photographie à une autre largeur (téléphone : 390). Le contrôle
 * responsive charge les écrans VIDES : un tableau qui ne s'affiche qu'avec des
 * données (le registre d'Achats) ne s'y voit jamais. Le fichier porte alors la
 * largeur dans son nom, pour ne pas écraser la capture de référence.
 *
 * `--jeu=essai` charge `src/test/jeu-d-essai.json` (horloge au 15 décembre
 * 2026) et écrit dans `docs/design/captures-app/essai/`. Sans l'option, rien
 * ne change.
 */

import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const RACINE = resolve(import.meta.dirname, '../..');

const argument = (nom) =>
  (process.argv.find((a) => a.startsWith(`--${nom}=`)) ?? '').split('=')[1];

/* Deux jeux, deux horloges, deux dossiers.
   Le jeu de démonstration est celui du handoff : il se compare aux captures de
   design, d'où son horloge au 10 juin. Le jeu d'essai (`--jeu=essai`) est un
   compte de FORME RÉELLE — ACRE éteinte, TVA franchie, avoir, foyer à deux
   parts — qui ne se compare à aucune capture : il sert à regarder les écrans
   sur des données qui ont l'épaisseur d'un vrai compte, là où le jeu de
   démonstration est trop propre pour révéler un champ vide, un libellé qui
   déborde ou un graphe aplati. Il a son propre dossier : le mélanger aux
   captures appariées au handoff ferait comparer, sans que rien l'avertisse,
   deux écrans qui ne montrent pas le même compte. */
const jeuDemande = argument('jeu');
if (jeuDemande !== undefined && jeuDemande !== '' && jeuDemande !== 'essai') {
  console.error(`Jeu inconnu : « ${jeuDemande} » (attendu : essai, ou rien pour la démonstration).`);
  process.exit(1);
}
const JEU_ESSAI = jeuDemande === 'essai';
const LARGEUR = Number(argument('largeur') ?? 1440) || 1440;

const SORTIE = join(RACINE, 'docs/design/captures-app', JEU_ESSAI ? 'essai' : '');
/* Le jeu de démonstration vient de `app/public/`, d'où l'application elle-même
   le charge — et non d'une copie dans `docs/`. Le script pointait vers
   `docs/design/`, où rien ne se trouve : il levait avant d'ouvrir un
   navigateur, et personne ne l'a vu parce qu'aucune capture manquante ne fait
   échouer `npm run verifier`. Une seconde copie du jeu aurait de toute façon
   fini par diverger de celle que l'application sert. */
const JEU = JSON.parse(readFileSync(
  JEU_ESSAI
    ? join(RACINE, 'app/src/test/jeu-d-essai.json')
    : join(RACINE, 'app/public/jeu-de-demonstration.json'),
  'utf8'
));
const PORT = Number(argument('port') ?? 4174) || 4174;

/** Le 10 juin 2026, comme le handoff. Voir l'en-tête. Le jeu d'essai, lui, est
    daté du 15 décembre 2026 : rien n'y est postérieur, et le CFE, le troisième
    trimestre à déclarer et les factures de novembre y sont tous visibles. */
const AUJOURDHUI = JEU_ESSAI ? '2026-12-15T09:00:00Z' : '2026-06-10T09:00:00Z';

/**
 * Les vues, nommées comme celles du handoff.
 *
 * `ouvrir` est une suite de libellés à cliquer. Un nom qui n'existe pas encore
 * dans notre application est normal tant que le lot correspondant n'est pas
 * fait : le script le signale au lieu d'échouer, et la capture manquante est
 * elle-même l'information.
 *
 * `attendre` est un sélecteur qui DOIT être là avant la photo. À réserver aux
 * vues qui ouvrent un module différé : sans lui, le script capture l'écran
 * pendant que le fragment arrive encore, et rend une image qui a l'air normale.
 */
const VUES = [
  /* La page arrive d'un morceau, à la demande : sans attendre sa première carte,
     la capture photographierait sa place réservée. */
  { hash: '#/pilote', nom: 'pilote', handoff: 'pilote', attendre: '#facture-recue' },
  /* L'écran s'ouvre sur le MOIS (décision 58). La semaine se demande par sa
     bascule, et les fériés se voient en mai : le 1ᵉʳ, le 8, l'Ascension et
     Pentecôte — juin, le mois de l'horloge, n'en a aucun. `recharger` : le mois
     affiché survit à un changement d'adresse. */
  { hash: '#/activite', nom: 'activite-mois', handoff: 'activite-mois' },
  { hash: '#/activite', nom: 'activite-planning', handoff: 'activite-plan-de-charge', ouvrir: ['Semaine'] },
  { hash: '#/activite/planning-2026-05', nom: 'activite-mois-ferie', recharger: true },
  /* Un jour choisi, puis ce qu'on vient d'en faire : le panneau et son
     « Annuler » n'existent qu'au clic, et aucune autre capture ne les verrait. */
  { hash: '#/activite', nom: 'activite-jours-choisis', recharger: true,
    avantDOuvrir: '[data-date="2026-06-09"]', clic: '[data-date="2026-06-09"]',
    apres: '[aria-label="Jours choisis"]' },
  /* Le carnet de commandes (lot 48) arrive avec son onglet, à la demande :
     sans l'attendre, la photo pouvait montrer « Chargement… ». */
  { hash: '#/activite', nom: 'activite-missions', handoff: 'activite-missions', ouvrir: ['Missions'],
    attendre: '[aria-label="Tes missions"] [data-mission]' },
  /* La fiche d'une mission, et son formulaire (lot 110) : au téléphone, la fiche
     prend la place de la liste, et aucune autre vue ne la montrerait. */
  { hash: '#/activite/missions-mis-refonte', nom: 'activite-mission-fiche', recharger: true,
    attendre: '[data-fiche]', hauteurAuTelephone: 1300 },
  { hash: '#/activite/mission-mis-refonte', nom: 'activite-mission-formulaire', cadre: true,
    attendre: 'text=+ Ajouter une période', hauteur: 2200, hauteurAuTelephone: 2600 },
  /* Le compte rendu : la liste des mois par état et le document à côté ; au
     téléphone, la liste seule. L'adresse d'un mois ouvre son document. */
  { hash: '#/activite', nom: 'activite-compte-rendu', handoff: 'outils-cra', ouvrir: ['Compte rendu'] },
  /* L'Analyse en trois onglets (lot 85) : sa référence est la planche
     `direction/analyse-propositions.html` (22/12). Chaque onglet a son adresse, et
     chaque ligne ouvre un volet : un détail qui ne s'ouvre qu'au clic
     n'apparaît sur aucune autre capture. `recharger` : la même adresse ne
     recharge rien, et le volet de la vue d'avant, resté ouvert, recouvrait la
     ligne à toucher. */
  { hash: '#/activite/analyse', nom: 'activite-analyse', handoff: 'argent-performance', attendre: 'h3:has-text("Où vont tes")' },
  { hash: '#/activite/analyse/versements', nom: 'activite-analyse-versements', recharger: true, attendre: 'h2:has-text("Ce qui entre et ce qui sort")' },
  { hash: '#/activite/analyse/versements', nom: 'activite-analyse-balance-cumulee', recharger: true,
    avantDOuvrir: 'h2:has-text("Ce qui entre et ce qui sort")', ouvrir: ['Cumulé'], attendre: 'dt:has-text("Depuis ")' },
  { hash: '#/activite/analyse/journees', nom: 'activite-analyse-journees', recharger: true, attendre: 'h2:has-text("en k€")' },
  { hash: '#/activite/analyse/journees', nom: 'activite-analyse-journees-realise', recharger: true,
    avantDOuvrir: 'h2:has-text("en k€")', ouvrir: ['Réalisé'], attendre: 'button[aria-pressed="true"]:has-text("Réalisé")' },
  ...[
    ['depenses', '', 'Dépenses', 'li'],
    /* Lot 77 (décision 38) : le bénéfice en équation — les charges, le bénéfice
       avant impôt, l'impôt sur le revenu, ce qui reste. */
    ['benefice', '', 'Bénéfice après impôt', 'dl'],
    ['disponible', '/versements', 'Trésorerie nette', 'svg'], ['encaisser', '/versements', 'À encaisser', 'li'],
    ['seuil', '/journees', 'Avant le seuil de CA', 'dl, ul'], ['tjm', '/journees', 'Sur une journée', 'table, li'],
    ['clients', '/journees', 'Détail', 'li'], ['prevu-compose', '/journees', 'D’où vient le prévu', 'dl']
  ].map(([nom, onglet, ligne, attendu]) => ({
    hash: `#/activite/analyse${onglet}`, nom: `activite-analyse-${nom}`, recharger: true,
    avantDOuvrir: `button:has-text("${ligne}")`, ouvrir: [ligne], attendre: `[role="dialog"] :is(${attendu})`, cadre: true
  })),
  /* Leur nom commence par un nombre ou un article : on les vise par leur texte. */
  { hash: '#/activite/analyse', nom: 'activite-analyse-projete', recharger: true, attendre: 'h3:has-text("Où vont tes")',
    clic: 'button[aria-label*="projeté au 31 décembre"]', apres: '[role="dialog"] dl', cadre: true },
  { hash: '#/activite/analyse/journees', nom: 'activite-analyse-besoin', recharger: true, attendre: 'button:has-text("par mois suffi")',
    clic: 'button:has-text("par mois suffi")', apres: '[role="dialog"] svg', cadre: true },
  /* Une part ouvre d'abord ce qui en est payé, puis « comment c'est calculé ». */
  { hash: '#/activite/analyse', nom: 'activite-analyse-charges-cotisations', recharger: true, attendre: 'h3:has-text("Où vont tes")',
    clic: 'button[aria-haspopup="dialog"]:has-text("Cotisations")', apres: '[role="dialog"] table', cadre: true },
  { hash: '#/activite/analyse', nom: 'activite-analyse-charges-suite', recharger: true, attendre: 'h3:has-text("Où vont tes")',
    clic: 'button[aria-haspopup="dialog"]:has-text("ici le 31 déc")', apres: '[role="dialog"] table', cadre: true },
  /* Le détail d'un mois (lot 70, T2) : mai, que le relevé de la démonstration
     couvre — son versable en équation, ses versements, ses débits à trancher. */
  { hash: '#/activite/analyse/versements', nom: 'activite-analyse-un-mois', recharger: true, attendre: 'h2:has-text("Ce que tu pouvais te verser")',
    clic: 'button[aria-haspopup="dialog"]:has-text("mai :")', apres: '[role="dialog"]' },
  /* Le rapport de synthèse (lot 66, planche `rapport-synthese.html`) : sa
     fenêtre de période, qui ne s'ouvre qu'au clic sur « Rapport PDF ». */
  { hash: '#/activite/analyse', nom: 'activite-analyse-rapport', recharger: true,
    avantDOuvrir: 'h2:has-text("Il te reste")', ouvrir: ['Rapport PDF'],
    attendre: '[role="dialog"] select', cadre: true },
  { hash: '#/activite/compte-rendu-2026-05', nom: 'activite-compte-rendu-document', handoff: 'pilote-cra', recharger: true,
    avantDOuvrir: 'button:has-text("Aperçu")', ouvrir: ['Aperçu'], attendre: '[data-papier]' },
  { hash: '#/activite/cloture', nom: 'activite-cloture', recharger: true, attendre: 'h2:has-text("Pour boucler le mois")' },
  { hash: '#/factures', nom: 'factures', handoff: 'activite-factures', attendre: 'h2:has-text("Factures")' },
  /* Un autre état que celui de l'arrivée (lot 109) : sans ce clic, rien ne
     photographierait les rangées réglées. */
  { hash: '#/factures', nom: 'factures-parties', recharger: true, avantDOuvrir: 'h2:has-text("Factures")',
    ouvrir: ['C’est réglé'], attendre: '[role="tab"][aria-selected="true"]:has-text("C’est réglé")' },
  /* Le filtre par client et par mission : un panneau au téléphone, deux listes
     au bureau. L'adresse est celle que la fiche d'un client ouvre. */
  { hash: '#/factures/client-Studio%20Lumen', nom: 'factures-filtre', attendre: 'text=Studio Lumen' },
  /* La rangée du détail dépliée (lot 55) : la maquette la montre sous une
     facture encaissée, et rien d'autre ne la photographie — elle ne s'ouvre
     qu'au clic. */
  { hash: '#/factures', nom: 'factures-detail', recharger: true, avantDOuvrir: 'h2:has-text("Factures")',
    ouvrir: ['C’est réglé', 'Voir le détail de la facture 2026-004'], attendre: 'button:has-text("Annuler par un avoir")' },
  /* Les factures émises dans un autre logiciel (22/11, refondu le 28/11) : le
     même compte, le mode changé au profil, et le cas qui a produit des
     doublons — voir `faitsExternes`. Sans ces vues, aucune capture ne
     montrerait les lignes, ni les volets « Émise » et « Corriger », qui ne
     s'ouvrent qu'au clic. */
  { hash: '#/factures', nom: 'factures-externe', externe: true, attendre: 'h2:has-text("À facturer")' },
  /* Le volet « Émise » ne s'ouvre que sur une ligne À ÉMETTRE. Depuis le lot 70,
     2026-008 couvre mai (`moisFacture`) : plus aucune ligne de la démonstration
     n'attend sa facture, et la vue se disait manquée. Elle retire 2026-008 de
     SES faits, pour retrouver la Refonte de mai à émettre — les autres vues
     « autre logiciel » gardent l'écart qu'elles photographient. */
  { hash: '#/factures', nom: 'factures-externe-enregistrer', externe: true,
    faits: () => { const f = faitsExternes(); return { ...f, recettes: f.recettes.filter((r) => r.id !== 'rec-026') }; },
    avantDOuvrir: 'h2:has-text("À facturer")', ouvrir: ['Émise : Refonte du site — mai 2026, Studio Lumen'],
    attendre: '[role="dialog"] label:has-text("Numéro de la facture")', cadre: true, hauteur: 1500 },
  /* « Corriger la facture » depuis l'écart avec le planning (29/11) : le volet
     porte le montant, la TVA selon le régime et le planning de la ligne. */
  /* La fiche d'une facture rangée ailleurs (lot 40 bis) : le geste « Joindre le
     PDF » est derrière « Voir le détail », d'où deux clics — la vue
     avait échoué faute du premier. */
  { hash: '#/factures', nom: 'factures-piece', externe: true, recharger: true,
    avantDOuvrir: 'h2:has-text("À facturer")', ouvrir: ['Voir le détail de la facture F-2026-0007', 'Joindre le PDF'],
    attendre: 'text=Lien vers la facture', cadre: true, hauteur: 1300 },
  { hash: '#/factures', nom: 'factures-externe-corriger', externe: true, recharger: true,
    avantDOuvrir: 'h2:has-text("À facturer")', ouvrir: ['Voir le détail de la facture F-2026-0007', 'Corriger la facture'],
    attendre: '[role="dialog"] label:has-text("Montant HT")', cadre: true, hauteur: 1300 },
  { hash: '#/reglages/factures/emission', nom: 'reglages-factures-externe', externe: true,
    attendre: 'text=relèvent alors de ce logiciel' },
  /* La TVA à ta charge (lot 69 bis) : la scène du dossier refusé porte une
     prestation d'après le passage encaissée sans TVA ; le panneau ne s'ouvre
     qu'au clic. */
  { hash: '#/factures', nom: 'factures-tva-due', scene: 'declarerRefus', attendre: 'text=de TVA à vérifier' },
  { hash: '#/factures', nom: 'factures-tva-fixee', scene: 'tvaFixee',
    avantDOuvrir: 'h2:has-text("Factures")', ouvrir: ['C’est réglé', 'Voir le détail de la facture 2026-003'],
    attendre: 'button:has-text("Défaire la TVA à ta charge")' },
  { hash: '#/factures', nom: 'factures-tva-a-charge', scene: 'declarerRefus', recharger: true,
    avantDOuvrir: 'h2:has-text("Factures")', ouvrir: ['Voir le détail de la facture 2026-003', 'Vérifier la TVA', 'Oui, je la paie moi-même'],
    attendre: '[role="dialog"] button:has-text("Fixer")', cadre: true, hauteur: 1300 },
  /* « Due ou pas ? » (lot 107, planche `tva-due-ou-pas`) : la question, la
     réponse « non », et les encaissements qui ont fait dépasser le seuil. */
  { hash: '#/factures', nom: 'factures-tva-due-ou-pas', scene: 'declarerRefus', recharger: true,
    avantDOuvrir: 'h2:has-text("Factures")', ouvrir: ['Voir le détail de la facture 2026-003', 'Vérifier la TVA'],
    attendre: 'text=La TVA était-elle due', cadre: true, hauteur: 1300 },
  { hash: '#/factures', nom: 'factures-tva-non-due', scene: 'declarerRefus', recharger: true,
    avantDOuvrir: 'h2:has-text("Factures")', ouvrir: ['Voir le détail de la facture 2026-003', 'Vérifier la TVA', 'Non, elle n’était pas due'],
    attendre: 'button:has-text("TVA non due")', cadre: true, hauteur: 1300 },
  { hash: '#/reglages/tva/passage', nom: 'reglages-tva-passage', attendre: 'text=Cumul HT' },
  { hash: '#/factures/clients', nom: 'factures-clients', handoff: 'activite-clients', attendre: 'text=Encaissé en' },
  /* La rédaction, avec son aperçu vivant : elle s'apparie à
     `pilote-nouvelle-facture` du handoff. L'écran n'est pas une modale chez
     nous, mais c'est le même atelier : saisie à gauche, document à droite. */
  { hash: '#/facture/nouvelle', nom: 'facture-nouvelle', handoff: 'pilote-nouvelle-facture' },
  /* Le Pilote se compare aux trois images `direction/captures/pilote-v2-*.png`
     (validées le 22/12), dessinées sur le jeu d'essai au 30 novembre, 600 € d'impôt compris dans le
     virement du 27 : la scène `pilote` les remet. Puis ce qui ne s'ouvre qu'au
     clic — un détail que rien ne photographie n'est regardé par personne. */
  { hash: '#/pilote', nom: 'pilote-planche', scene: 'pilote', attendre: '#facture-recue' },
  { hash: '#/pilote', nom: 'pilote-facture-attendue', scene: 'factureAttendue', attendre: '#facture-recue' },
  { hash: '#/pilote', nom: 'pilote-factures-recues', scene: 'facturesRecues', attendre: '#facture-recue' },
  { hash: '#/pilote', nom: 'pilote-compte-trop-bas', scene: 'compteTropBas', attendre: '#facture-recue' },
  { hash: '#/pilote', nom: 'pilote-depassement', scene: 'depassement', attendre: '#facture-recue' },
  ...[
    ['facture', 'reçus le', null], ['impot', 'provisionné', 'Ton compte'], ['paiements', 'Prochain paiement', 'Cette semaine'],
    ['cloture', 'Clôturer', 'Cette semaine'], ['benefice', 'Bénéfice', 'Ton année'], ['ca', 'affaires encaissé', 'Ton année'],
    ['seuil', 'Seuil de CA', 'Ton année'], ['depassement-detail', 'fait dépasser', 'Ton année']
  ].map(([nom, ligne, carte]) => ({
    hash: '#/pilote', nom: `pilote-${nom}`, scene: nom === 'depassement-detail' ? 'depassement' : 'pilote', recharger: true, cadre: true,
    // Au téléphone, la carte s'ouvre d'abord : le détail est dans son volet.
    clics: [...(LARGEUR < 761 && carte !== null ? [`button[aria-haspopup="dialog"]:has-text("${carte}")`] : []),
      `${LARGEUR < 761 && carte !== null ? '[role="dialog"] ' : ''}button[aria-haspopup="dialog"]:has-text("${ligne}")`],
    apres: '[role="dialog"] dl'
  })),
  ...(LARGEUR < 761 ? [['a-faire', 'À faire'], ['compte', 'Ton compte'], ['semaine', 'Cette semaine'], ['annee', 'Ton année']] : []).map(([nom, ligne]) => ({
    hash: '#/pilote', nom: `pilote-${nom}`, scene: 'pilote', recharger: true, cadre: true,
    clics: [`button[aria-haspopup="dialog"]:has-text("${ligne}")`], apres: '[role="dialog"] section'
  })),
  /* « Avant le 31 décembre » (lot 80) : au jeu d'essai seulement, daté du 15 décembre. */
  { hash: '#/pilote', nom: 'pilote-fin-d-annee', recharger: true, cadre: true, deplier: true,
    clics: [...(LARGEUR < 761 ? ['button[aria-haspopup="dialog"]:has-text("À faire")'] : []),
      `${LARGEUR < 761 ? '[role="dialog"] ' : ''}li:has-text("Avant le 31 décembre") button`], apres: '#fin-d-annee' },
  /* Le panneau s'ouvre par son adresse, comme l'action rapide et « + Nouveau »
     l'ouvrent : c'est le chemin que prend l'utilisateur, et il ne dépend pas de
     la présence d'une facture en retard dans la démo. Sans rechargement : le
     panneau ouvert, l'adresse redevient `#/pilote`, et recharger CELLE-LÀ le
     refermait — à 390 px, la vue n'était jamais prise (vu au lot 74, déjà vrai
     au lot 73). */
  { hash: '#/pilote/encaissements', nom: 'pilote-encaissements', handoff: 'pilote-encaissements', attendre: 'text=Reste à encaisser' },
  /* La Trésorerie se compare à `direction/tresorerie-ton-compte.html`
     (lot 101). Son contenu arrive à la demande : on attend la dernière carte. */
  { hash: '#/tresorerie', nom: 'tresorerie', handoff: 'argent-tresorerie', scene: 'pilote', recharger: true, attendre: LARGEUR < 761 ? 'text=C’est rapproché' : 'text=Jour le plus bas' },
  ...[['a-qui', 'à qui est cet argent'], ['part-a-toi', 'Trésorerie nette'], ['part-impot', 'Impôt'], ['part-urssaf', 'URSSAF'], ['part-tva', 'TVA'], ['part-cfe', 'CFE'],
  ].map(([nom, bouton]) => ({
    hash: '#/tresorerie', nom: `tresorerie-${nom}`, scene: 'pilote', recharger: true, cadre: true,
    clics: [`button[aria-haspopup="dialog"]:has-text("${bouton}")`], apres: '[role="dialog"]'
  })),
  /* Un mois à venir, ses quatre groupes, puis l'année suivante et « Et si ? ». Au
     téléphone, la vue « Par mois » s'ouvre d'abord. */
  ...[['par-mois', []], ['mois-a-venir', ['button:has-text("Jour le plus bas")', 'button:has-text("Impôts et cotisations")']],
    ['mois-a-toi', ['button:has-text("Jour le plus bas")']],
    ['annee-suivante', ['button[aria-label="Année suivante"]', 'button:has-text("Et si")']]
  ].filter(([nom]) => LARGEUR < 761 || nom !== 'par-mois').map(([nom, clics]) => ({
    hash: '#/tresorerie', nom: `tresorerie-${nom}`, scene: 'pilote', recharger: true,
    clics: [...(LARGEUR < 761 ? ['button:has-text("Par mois")'] : []), ...clics], apres: 'text=Jour le plus bas'
  })),
  { hash: '#/tresorerie', nom: 'tresorerie-verifier', scene: 'pilote', recharger: true, cadre: true, clics: ['button:has-text("pas encore vérifié")'], apres: '[role="dialog"]' },
  { hash: '#/tresorerie', nom: 'tresorerie-ecart-banque', scene: 'soldeEcart', recharger: true, cadre: true, clics: ['button:has-text("que ta banque")'], apres: '[role="dialog"]' },
  { hash: '#/tresorerie', nom: 'tresorerie-ecarts-provisions', scene: 'pilote', recharger: true,
    clics: [...(LARGEUR < 761 ? ['button:has-text("Par mois")'] : []), '[data-etape="toi"] button', 'summary:has-text("Écarts de provisions")'], apres: 'text=Écarts de provisions' },
  { hash: '#/tresorerie/questions', nom: 'tresorerie-questions', scene: 'pilote', recharger: true, attendre: '[role="dialog"] >> text=À vérifier' },
  /* Le relevé n'avait pas de capture : un écran que rien ne photographie ne
     se compare à rien, et c'est sur lui que le lot 28 a posé « ignorée ». Il
     vit sous la Trésorerie depuis le lot 51, en plan de travail. */
  { hash: '#/tresorerie/releve', nom: 'tresorerie-releve', attendre: '[role="dialog"] h3:has-text("Importer un relevé")' },
  /* « Retirer » et sa confirmation, dans « Tes comptes » (lot 40 quinquies). La démonstration n'a pas de compte : la vue n'existe qu'au
     jeu d'essai (`--jeu=essai`), elle se dit manquée sinon. */
  /* Un virement perso qui comprend de l'impôt (lot 83, planche `mouvements.html`,
     2) : la part de 600 € est inventée pour la planche, elle ne vit qu'ici. */
  { hash: '#/tresorerie/releve', nom: 'tresorerie-releve-impot', scene: 'virementImpot', recharger: true,
    clics: ['[role="dialog"] button[aria-expanded]:has-text("Rémunération")', '[role="dialog"] li:has-text("d’impôt (revenus") button[aria-expanded]', '[role="dialog"] button:has-text("Changer la part d’impôt")'], apres: 'text=Ton dû baisse de' },
  /* Ce qui attend, ce qui s'est classé seul (lot 84) ; puis « Autre » ouvert,
     le ticket d'un repas, et les règles dans Réglages. */
  { hash: '#/tresorerie/releve', nom: 'tresorerie-releve-classement', scene: 'classement', recharger: true,
    clics: ['[role="dialog"] button[aria-expanded]:has-text("Impôt")', '[role="dialog"] button[aria-expanded]:has-text("Autres dépenses")'], apres: 'text=rapprochée seule', hauteurAuTelephone: 2600 },
  { hash: '#/tresorerie/releve', nom: 'tresorerie-releve-autre-chose', scene: 'classement', recharger: true,
    // Dans le volet : la page derrière pose les mêmes questions, et son bouton est masqué.
    clics: ['[role="dialog"] li button:text-is("Autre")'], apres: '[role="dialog"] button:has-text("Dépense qui revient")', hauteurAuTelephone: 2600 },
  { hash: '#/achats/repas:mv-repas-11', nom: 'achats-repas', scene: 'classement', recharger: true, attendre: 'text=ton nom et ton adresse', hauteurAuTelephone: 1500 },
  { hash: '#/reglages/tresorerie/regles', nom: 'reglages-regles', scene: 'classement', recharger: true, attendre: '[data-ligne="regles"] li', hauteurAuTelephone: 2000 },
  { hash: '#/pilote', nom: 'barre-theme', clic: 'button[title="Changer de thème"]', apres: '[role="group"][aria-label="Thème"]' },
  { hash: '#/tresorerie/releve', nom: 'tresorerie-releve-retirer', clics: ['[role="dialog"] button:has-text("Tes comptes")', 'button:has-text("Retirer « Compte perso démo »")'],
    apres: 'button:has-text("Retirer le compte")', hauteurAuTelephone: 2000 },
  /* Obligations n'a pas d'homonyme au handoff : sa référence est la maquette
     `docs/design/direction/obligations-trois-vues.html`. */
  /* La Synthèse en une page se compare à `direction/synthese-une-page.html` :
     « Ton activité », puis les quatre onglets d'« Emprunter », qui arrivent à la
     demande. */
  { hash: '#/synthese', nom: 'synthese', attendre: 'text=Prochaine déclaration' },
  { hash: '#/synthese/emprunter', nom: 'synthese-emprunter', attendre: 'h2:has-text("Synthèse globale")' },
  { hash: '#/synthese/resultats', nom: 'synthese-resultats', attendre: 'h2:has-text("Compte de résultat")' },
  { hash: '#/synthese/projet', nom: 'synthese-projet', attendre: 'h2:has-text("Projet et financement")' },
  { hash: '#/synthese/situation', nom: 'synthese-situation', attendre: 'text=Pièces à joindre' },
  /* Les trois vues du lot 93 : une adresse chacune, une seule à l'écran. */
  { hash: '#/obligations', nom: 'obligations', attendre: 'text=Que risques-tu en cas de retard' },
  { hash: '#/obligations/roadmap', nom: 'obligations-roadmap', attendre: 'section[aria-label="Roadmap"]' },
  { hash: '#/obligations/documents', nom: 'obligations-documents', attendre: 'text=Une autre pièce' },
  /* Un dossier ouvert par son adresse, comme le flux du Pilote l'ouvre : au
     bureau, à droite de la liste ; au téléphone (`--largeur=390`), en volet
     — un panneau que la capture de l'écran ne montre jamais. */
  { hash: '#/obligations/urssaf-2026-T2', nom: 'obligations-dossier', attendre: 'text=/FREEL le relie|encaissés à ce jour|Payée le/', cadreAuTelephone: true },
  /* « En cours » (29/11) : une déclaration faite dont le prélèvement est
     attendu. La démonstration, figée au 10 juin, n'en porte aucune — son
     deuxième trimestre se déclare en juillet. Ces deux vues la mettent en
     scène (`faitsEnCours`, horloge au 20 juillet) sans toucher au jeu
     partagé : la liste, puis le dossier — au
     téléphone, le volet. */
  { hash: '#/obligations', nom: 'obligations-en-cours', enCours: true, attendre: 'text=Paiement attendu' },
  { hash: '#/obligations/urssaf-2026-T2', nom: 'obligations-en-cours-dossier', enCours: true,
    attendre: 'text=FREEL le relie', cadreAuTelephone: true },
  /* La valeur à déclarer, case par case (lot 68, `design/direction/declarer.html`) :
     les lignes de la CA12 estimée, puis refusée ; l'acompte en trois lignes ;
     la CFE au douzième. Au téléphone, le dossier en volet. */
  { hash: '#/obligations/tva', nom: 'declarer-ca12', scene: 'declarer', attendre: 'text=Base des acomptes de l’exercice suivant',
    hauteur: 2200, hauteurAuTelephone: 3200 },
  { hash: '#/obligations/tva', nom: 'declarer-ca12-refusee', scene: 'declarerRefus', attendre: 'text=Tout ce qui en découle',
    hauteur: 1600, hauteurAuTelephone: 2400 },
  { hash: '#/obligations/tva-acompte-2026-12', nom: 'declarer-acompte', scene: 'declarer', attendre: 'text=Part de décembre', cadreAuTelephone: true },
  { hash: '#/obligations/cfe-paiement-2027', nom: 'declarer-cfe', scene: 'declarerCfe', attendre: 'text=De côté aujourd’hui', cadreAuTelephone: true },
  /* La bande « Poids de tes frais » est chargée à la demande : sans attente,
     la photo partait avant elle (contrôle du lot 30). */
  { hash: '#/achats', nom: 'achats', handoff: 'achats', attendre: '[aria-label="Poids de tes frais"]' },
  { hash: '#/achats', nom: 'achats-categories', clics: ['button:text-matches("^(Par catégorie|Catégories)$")'], apres: 'text=Coworking' },
  { hash: '#/achats', nom: 'achats-revient', clics: ['button:text-is("Ce qui revient")'], apres: 'text=par an' },
  /* Le détail d'une dépense : « Déposer une pièce » et « Photographier la pièce »
     côte à côte (lot 39). `recharger` : la vue d'avant laissait la page sur
     « Ce qui revient », où l'achat à ouvrir n'est pas. */
  { hash: '#/achats', nom: 'achats-detail', recharger: true, clics: ['button[aria-expanded="false"]:has-text("Fnac Pro")', 'button:has-text("Tout le détail")'], apres: 'text=Photographier la pièce', cadre: true,
    hauteur: 1500, hauteurAuTelephone: 1900 },
  { hash: '#/achats/photo', nom: 'achats-ajout-photo', attendre: 'text=Photo de la pièce', cadre: true },
  /* Lot 30, rapatrié de 40 quinquies (4) : la démonstration n'a aucune pièce
     déposée, ces vues-là restaient vides. `pieces` dépose trois fichiers
     factices dans la base du navigateur — un joint au clavier, un remplacé,
     un d'une dépense effacée — et les retire après la photo. */
  { hash: '#/achats', nom: 'achats-detail-avec-piece', pieces: true,
    clics: ['button[aria-expanded="false"]:has-text("Fnac Pro")', 'button:has-text("Tout le détail")'],
    apres: 'text=Remplacer la pièce', photo: true, cadre: true, hauteur: 1500, hauteurAuTelephone: 1900 },
  { hash: '#/reglages/donnees', nom: 'reglages-donnees-pieces-sans-fait', pieces: true,
    attendre: 'text=Pièces que plus rien ne désigne' },
  /* Lot 94 : un simulateur à la fois. La scène remplit le foyer et l'adresse de
     valeurs factices ; sans elle, la démonstration ne montre que des
     abstentions — c'est la première vue, et c'est voulu. */
  { hash: '#/simulateurs', nom: 'simulateurs', handoff: 'outils-impot' },
  { hash: '#/simulateurs', nom: 'simulateurs-impot', scene: 'simulateurs' },
  { hash: '#/simulateurs/liberatoire', nom: 'simulateurs-liberatoire', scene: 'simulateurs', ouvrir: ['Le calcul'] },
  { hash: '#/simulateurs/frais-reels', nom: 'simulateurs-frais-reels', scene: 'simulateurs', ouvrir: ['Le calcul'] },
  { hash: '#/simulateurs/cfe', nom: 'simulateurs-cfe', scene: 'simulateurs', attendre: 'text=Base × taux' },
  // Sans section : « À régler » au bureau, la liste seule au téléphone.
  { hash: '#/reglages', nom: 'reglages', handoff: 'config-profil', attendre: 'nav[aria-label="Sections des réglages"]' },
  /* Les autres sections des Réglages (lot 9), chacune appariée à sa capture
     du handoff. Chacune arrive à la demande : sans `attendre`, la photo
     montrait « Chargement… » et le contrôle visuel ne pouvait rien juger. */
  { hash: '#/reglages/identite', nom: 'reglages-identite', attendre: '[data-ligne="siret"]' },
  { hash: '#/reglages/identite/siret', nom: 'reglages-identite-ligne-ouverte', attendre: '[data-ligne="siret"] input' },
  { hash: '#/reglages/regime', nom: 'reglages-regime', handoff: 'config-fiscal', attendre: '[data-ligne="acre"]' },
  { hash: '#/reglages/regime/periodes', nom: 'reglages-regime-periodes', attendre: 'text=Ajouter une période' },
  { hash: '#/reglages/tva', nom: 'reglages-tva', attendre: '[data-ligne="numero"]' },
  { hash: '#/reglages/factures', nom: 'reglages-factures', handoff: 'config-facturation', attendre: '[data-ligne="iban"]' },
  { hash: '#/reglages/foyer', nom: 'reglages-foyer', attendre: 'text=Ce qui réduit l’impôt' },
  { hash: '#/reglages/objectifs', nom: 'reglages-objectifs', attendre: '[data-ligne="repos"]' },
  { hash: '#/reglages/tresorerie/solde', nom: 'reglages-tresorerie', handoff: 'config-reserve', attendre: '[data-ligne="solde"] input' },
  // Lot 73 : le jour de l'émission électronique, sous la plateforme agréée.
  { hash: '#/reglages/factures/plateforme', nom: 'reglages-factures-plateforme', scene: 'plateforme',
    attendre: 'label:has-text("Tes factures en partent depuis le")' },
  // Lot 73 : l'avoir sous son propre numéro, réédité en facture d'avoir.
  { hash: '#/facture/2026-010', nom: 'facture-avoir', scene: 'avoir', attendre: 'text=Facture d’avoir' },
  { hash: '#/reglages/donnees', nom: 'reglages-donnees', handoff: 'config-donnees', attendre: 'text=Archive complète (ZIP)' },
  /* Compte et synchronisation (22/11) : la maquette `direction/compte.html` en
     est la référence, état par état. Rien n'est relié ; le fil des étapes ;
     « Vérifier » qui dit où ça coince ; ton compte ; fermer les inscriptions ;
     relié. Chaque état part d'un appareil préparé (`compte`, voir
     `preparerCompte`) et d'un faux projet qui répond comme Supabase
     (`repondreCommeLeProjet`) : aucune requête ne sort. */
  { hash: '#/reglages/compte', nom: 'reglages-compte', handoff: 'config-cloud', attendre: 'text=Tes données sont sur cet appareil' },
  { hash: '#/reglages/compte', nom: 'reglages-compte-guide', compte: { guide: 2 }, attendre: 'text=Relier FREEL en cinq étapes' },
  { hash: '#/reglages/compte', nom: 'reglages-compte-verifier', compte: { guide: 3, projet: 'base-absente' },
    remplir: [['Adresse du projet', 'https://projet-demo.supabase.co/rest/v1/'], ['Clé publique (anon)', 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.factice']],
    ouvrir: ['Vérifier'], attendre: 'text=Base pas encore préparée' },
  { hash: '#/reglages/compte', nom: 'reglages-compte-ton-compte', compte: { guide: 4, relie: true }, attendre: 'text=4. Ton compte' },
  { hash: '#/reglages/compte', nom: 'reglages-compte-deconnecte', compte: { relie: true }, attendre: 'text=tout va bien, vérifié' },
  { hash: '#/reglages/compte', nom: 'reglages-compte-inscriptions', compte: { guide: 5, relie: true, connecte: true, projet: 'inscriptions-ouvertes' },
    attendre: 'text=Inscriptions encore ouvertes' },
  { hash: '#/reglages/compte', nom: 'reglages-compte-relie', compte: { relie: true, connecte: true, aJour: true }, attendre: 'text=tout va bien, vérifié' },
  { hash: '#/reglages/compte/sante', nom: 'reglages-compte-sante', compte: { relie: true, connecte: true, aJour: true }, attendre: 'text=Un inconnu ne lit rien' },
  { hash: '#/reglages/compte/rare', nom: 'reglages-compte-rare', compte: { relie: true, connecte: true, aJour: true }, attendre: 'text=Effacer mes données du compte' },
  /* Inviter, supprimer son compte (lot 122) : la planche `invitations.html`. */
  { hash: '#/reglages/compte', nom: 'reglages-compte-invites', compte: { relie: true, connecte: true, aJour: true, projet: 'proprietaire' },
    attendre: 'text=lou@exemple.test' },
  { hash: '#/reglages/compte', nom: 'reglages-compte-supprimer', compte: { relie: true, connecte: true, aJour: true },
    avantDOuvrir: 'button:has-text("Supprimer mon compte…"):enabled', ouvrir: ['Supprimer mon compte….*'], attendre: 'text=Ton mot de passe' },
  { hash: '#/reglages/compte', nom: 'reglages-compte-non-invite', compte: { relie: true },
    remplir: [['Courriel', 'zoe@exemple.test'], ['Mot de passe', 'factice-demo']],
    clics: ['[role="tab"]:has-text("Créer mon compte")', 'form button:has-text("Créer mon compte")'],
    apres: 'text=Cette adresse n’est pas invitée.' },
  /* Le premier envoi (lot 137) : la planche `premier-envoi.html`. */
  { hash: '#/pilote', nom: 'premier-envoi', compte: { relie: true, connecte: true, aJour: true, projet: 'compte-vide' }, cadre: true,
    attendre: '[role="dialog"] button:has-text("Sauvegarder maintenant")' },
  /* La synchronisation automatique (lot 42) : la pastille du haut dans ses
     états, et « À choisir ». Rien n'est simulé dans la page : c'est le VRAI
     moteur, face au faux projet, qui produit chaque état — l'appareil a déjà
     synchronisé (`base`), et le projet répond selon `projet`. */
  { hash: '#/pilote', nom: 'synchro-a-jour', compte: { relie: true, connecte: true, aJour: true, base: true },
    attendre: '[data-etat="a-jour"]' },
  { hash: '#/pilote', nom: 'synchro-envoi', compte: { relie: true, connecte: true, aJour: true, base: true, projet: 'envoi-lent' },
    attendre: '[data-etat="envoi"]', reseauEnSuspens: true },
  { hash: '#/pilote', nom: 'synchro-hors-ligne', compte: { relie: true, connecte: true, aJour: true, base: true, projet: 'coupe' },
    attendre: '[data-etat="hors-ligne"]' },
  { hash: '#/pilote', nom: 'synchro-a-choisir', compte: { relie: true, connecte: true, aJour: true, base: true, projet: 'conflit' },
    attendre: '[data-etat="a-choisir"]' },
  { hash: '#/pilote', nom: 'synchro-reconnecte-toi',
    compte: { relie: true, connecte: true, expiree: true, aJour: true, base: true, projet: 'refus-session' },
    attendre: '[data-etat="reconnecter"]' },
  { hash: '#/reglages/compte', nom: 'reglages-compte-a-choisir',
    compte: { relie: true, connecte: true, aJour: true, base: true, projet: 'conflit' }, attendre: 'h3:has-text("À choisir")' },
  /* La question posée : avant de trancher, télécharger ce qu'on écarte. */
  { hash: '#/reglages/compte', nom: 'reglages-compte-a-choisir-garder',
    compte: { relie: true, connecte: true, aJour: true, base: true, projet: 'conflit' },
    avantDOuvrir: 'h3:has-text("À choisir")', ouvrir: ['Garder ce que j’ai ici'],
    attendre: 'text=Télécharger la version que tu écartes' },
  /* Les écarts de paiement (lot 123) : la planche `ecarts-de-paiement.html`. Le
     cas de la planche, puis un compte qui les réunit tous. */
  { hash: '#/pilote', nom: 'pilote-erreurs-probables', scene: 'ecarts', recharger: true, attendre: 'h3:has-text("Erreurs probables")' },
  { hash: '#/activite/ecarts-urssaf-2026', nom: 'ecarts-urssaf', scene: 'ecarts', recharger: true, attendre: 'main svg[role="img"]' },
  { hash: '#/activite/ecarts-impot-2025', nom: 'ecarts-impot', scene: 'ecarts', recharger: true, attendre: 'main svg[role="img"]' },
  { hash: '#/activite/ecarts-urssaf-2026', nom: 'ecarts-urssaf-tous-les-cas', scene: 'ecartsUrssaf', recharger: true, attendre: 'main svg[role="img"]' },
  { hash: '#/activite/ecarts-urssaf-2026', nom: 'ecarts-remboursement', scene: 'ecarts', recharger: true, attendre: 'main svg[role="img"]', ouvrir: ['.*Juillet', 'Demander le remboursement'] },
  /* Le démarrage guidé (lot 121) : la planche `demarrage.html`. */
  ...['entreprise', 'regime', 'mission', 'annee', 'foyer'].map((e) => ({
    hash: `#/pilote/demarrage-${e}`, nom: `demarrage-${e}`, scene: 'demarrage', recharger: true, cadre: true, attendre: '[role="dialog"] h3',
    ...(e === 'mission' ? { remplir: [['Client', 'Client Démo'], ['Tarif par jour HT', '400'], ['Début', '2026-12-01'], ['Fin si tu la connais', '2027-04-30']] } : {}),
    ...(e === 'annee' ? { ouvrir: ['.*Écrire un total par mois.*'] } : {})
  })),
  { hash: '#/pilote', nom: 'demarrage-reste', scene: 'demarrageFini', recharger: true, attendre: '#a-renseigner' },
  /* Affichage (lot 51) : la maquette `navigation.html` en est la référence. */
  { hash: '#/reglages/affichage', nom: 'reglages-affichage', attendre: 'text=Le thème choisi reste mémorisé' },
  /* Raccourcis clavier (lot 45) : la planche `raccourcis.html`. L'écouteur est
     posé au repos : on attend le rendu de l'écran avant de taper « ? ». */
  { hash: '#/pilote', nom: 'raccourcis-aide', attendre: 'main h1', frappe: '?',
    apres: '[role="dialog"][aria-modal="true"]', cadre: true, bureauSeul: true }
];

/**
 * Le compte de démonstration, ses factures émises dans un autre logiciel.
 *
 * Le cas qui a produit des doublons chez le propriétaire (28/11), en noms de
 * démonstration : l'identité de marque d'Atelier Novak passe par un
 * intermédiaire qui paie, et sa facture de mars est une REPRISE de l'ancienne
 * version — au nom du client final, numérotée `AAAA-MM-JJ-NNNNNN`, datée du
 * premier du mois suivant. Sans ce cas, la capture ne montrerait ni une
 * facture rangée sous un autre nom que celui du payeur, ni « Corriger », que
 * n'a aucune facture de la suite de FREEL — et ce sont les deux choses que ce
 * lot change.
 *
 * L'ÉCART AVEC LE PLANNING (29/11). Les factures de la démonstration viennent
 * du handoff, pas du planning : en mode « autre logiciel », huit lignes sur
 * neuf signalaient un écart, et le signal ne se lisait plus. Ici, comme en
 * régie, chaque facture vaut ses journées au tarif — les montants ci-dessous
 * sont ceux du planning de la démonstration, relus sur la capture —, sauf UNE :
 * la facture de mai de l'identité de marque, recopiée de l'autre logiciel avec
 * une journée de trop (5,5 j facturés, 4,5 au planning). C'est le cas qui a
 * montré l'écart chez le propriétaire, et la seule ligne qui le porte.
 */
const MONTANTS_DU_PLANNING = new Map([
  ['rec-001', 3380], ['rec-002', 2600], ['rec-004', 3380], ['rec-005', 3120], // Lancement de marque, oct. → janv.
  ['rec-022', 3360], // Identité de marque, avril
  ['rec-026', 5460] // Refonte du site : la 2026-008, émise le 4 juin, couvre juin à défaut de mois dit
]);

function faitsExternes() {
  return {
    ...JEU,
    entreprise: { ...JEU.entreprise, emissionFactures: 'externe' },
    missions: JEU.missions.map((m) => (m.id === 'mis-identite' ? { ...m, clientNom: 'Intermédiaire Démo', clientId: null } : m)),
    recettes: [...JEU.recettes.map((r) => {
      if (r.id === 'rec-025') {
        return { ...r, numero: 'F-2026-0007', emisePar: 'externe', moisFacture: '2026-05', montant: 2640 };
      }
      return MONTANTS_DU_PLANNING.has(r.id) ? { ...r, montant: MONTANTS_DU_PLANNING.get(r.id) } : r;
    }), {
      id: 'rec-reprise-mars', clientNom: 'Atelier Novak', libelle: 'Identité de marque', montant: 2880,
      emiseLe: '2026-04-01', envoyeeLe: '2026-04-01', encaisseeLe: '2026-04-27', modeReglement: 'virement',
      numero: '2026-03-31-000001', tvaCollectee: 0, relancesLe: [], echeanceLe: '2026-05-01',
      justificatifId: null, lignes: null, emisePar: 'freel', moisFacture: null
    }]
  };
}

/**
 * La démonstration au 20 juillet 2026, son deuxième trimestre déclaré le 15 :
 * l'appel que le geste « Je l'ai déclarée le… » aurait créé, sous son
 * identifiant (`idAppelDeDeclaration` — sans lui, « Annuler la déclaration »
 * ne le retrouverait pas), à la limite du 31 juillet, pas encore payé. Son
 * montant est celui que `montantDeclaration` calcule sur les encaissements
 * d'avril à juin de la démonstration, relevé le 29/11 par un essai jetable et
 * relu sur la capture (le dossier montre le même total) : il ne suivra pas un
 * changement du jeu de démonstration.
 */
const MAINTENANT_EN_COURS = '2026-07-20T09:00:00Z';
const APPEL_T2_DEMONSTRATION = 1969.92;

function faitsEnCours() {
  return {
    ...JEU,
    periodesDeclarees: [
      ...JEU.periodesDeclarees,
      ...['2026-04', '2026-05', '2026-06'].map((periode) => ({ nature: 'urssaf', periode, declareeLe: '2026-07-15' }))
    ],
    echeances: [...JEU.echeances, {
      id: 'ech-declaration-urssaf-2026-T2', nature: 'urssaf', montant: APPEL_T2_DEMONSTRATION,
      echeanceLe: '2026-07-31', payeeLe: null, montantPaye: null, periode: '2026-T2'
    }]
  };
}

/**
 * La valeur à déclarer, case par case (lot 68) : la démonstration est en
 * franchise et figée au 10 juin, sa CA12 n'existe pas. Ces scènes la passent
 * à la TVA dès son premier encaissement (novembre 2025), toutes factures à
 * 20 %, horloge au 11 décembre 2026 : la CA12 2026 estimée, avec l'acompte de
 * juillet payé et celui de décembre dû. La variante refusée retire la TVA
 * d'une facture de 2026. La CFE se photographie au 31 mars 2027, sur un avis
 * 2026 fictif de 312 € : trois douzièmes.
 */
function faitsDeclarer({ refus = false, fixee = false } = {}) {
  const avecTva = JEU.recettes.map((r) => (r.encaisseeLe === null ? r : {
    ...r,
    tvaCollectee: refus && r.encaisseeLe.startsWith('2026-04') ? null : Math.round(r.montant * 20) / 100,
    // Le geste fait (lot 69 bis) : la même pièce, TVA à ta charge fixée.
    ...(fixee && r.encaisseeLe.startsWith('2026-04') ? { tvaEnDedans: { taux: 0.2, le: '2026-12-11' } } : {}),
    lignes: (r.lignes ?? []).map((l) => ({ ...l, tauxTva: 0.2 }))
  }));
  return {
    ...JEU,
    entreprise: { ...JEU.entreprise, tvaDepuis: '2025-11-01', nomExploitant: 'Exemple' },
    recettes: avecTva,
    echeances: [
      ...JEU.echeances,
      { id: 'ech-tva-acompte-2026-07', nature: 'tva', montant: 1000, echeanceLe: '2026-07-24', payeeLe: '2026-07-20', montantPaye: null },
      { id: 'ech-cfe-2026', nature: 'cfe', montant: 312, echeanceLe: '2026-12-15', payeeLe: '2026-12-14', montantPaye: null }
    ]
  };
}

/** Les faits de la vue `pieces` : le clavier désigne sa pièce. */
const faitsPieces = () => ({
  ...JEU,
  depenses: JEU.depenses.map((d) => (d.id === 'dep-clavier' ? { ...d, justificatifId: 'pj-clavier' } : d))
});

/** Exécuté dans la page : trois pièces factices dans la base des justificatifs. */
async function deposerPiecesFactices() {
  const base = await new Promise((ok, ko) => {
    const rq = indexedDB.open('freel-justificatifs', 2);
    rq.onupgradeneeded = () => {
      if (!rq.result.objectStoreNames.contains('pieces')) rq.result.createObjectStore('pieces', { keyPath: 'id' });
    };
    rq.onsuccess = () => ok(rq.result);
    rq.onerror = () => ko(rq.error);
  });
  const piece = (id, nomFichier, deposeLe, fait) => ({
    id, nomFichier, typeMime: 'application/pdf', taille: 18,
    empreinte: '0'.repeat(64), deposeLe, fait, contenu: new Blob(['%PDF-1.4 factice'], { type: 'application/pdf' })
  });
  await new Promise((ok, ko) => {
    const t = base.transaction('pieces', 'readwrite');
    const m = t.objectStore('pieces');
    m.put(piece('pj-clavier', 'facture-clavier-exemple.pdf', '2026-06-08T09:00:00.000Z', { nature: 'depense', id: 'dep-clavier' }));
    m.put(piece('pj-clavier-ancienne', 'facture-clavier-premiere-photo.pdf', '2026-06-07T18:00:00.000Z', { nature: 'depense', id: 'dep-clavier' }));
    m.put(piece('pj-depense-effacee', 'ticket-exemple-efface.pdf', '2026-03-02T12:00:00.000Z', { nature: 'depense', id: 'dep-effacee-exemple' }));
    t.oncomplete = ok;
    t.onerror = () => ko(t.error);
  });
  base.close();
}

/** Le comparateur chiffré : sans ACRE, un foyer d'une part, rien d'autre. */
function faitsSimulateurs() {
  const essai = JSON.parse(readFileSync(join(RACINE, 'app/src/test/jeu-d-essai.json'), 'utf8'));
  return { ...essai, entreprise: { ...essai.entreprise, codePostal: '75011', ville: 'Paris' } };
}

/**
 * L'avoir du lot 73 : la facture 2026-006, annulée le 9 juin. Il porte le
 * numéro que `annulerRecette` lui donnerait — le suivant de la suite, après
 * le brouillon que la démonstration numérote 2026-009 — et la date du jour.
 */
function faitsAvoir() {
  const origine = JEU.recettes.find((r) => r.id === 'rec-024');
  return {
    ...JEU,
    recettes: [...JEU.recettes, {
      id: 'rec-024-annulation', clientNom: origine.clientNom, libelle: `Annulation — ${origine.libelle}`,
      montant: -origine.montant, tvaCollectee: 0, emiseLe: '2026-06-09', encaisseeLe: '2026-06-09',
      modeReglement: origine.modeReglement, numero: '2026-010', annuleEcriture: 'rec-024'
    }]
  };
}

/** Une plateforme agréée inscrite : le champ de l'émission électronique s'affiche sous elle. */
const faitsPlateforme = () => ({
  ...JEU,
  entreprise: { ...JEU.entreprise, plateformeAgreee: { nom: 'Plateforme démo', depuis: '2026-05-20' } }
});

/** Le jeu d'essai tel qu'il était ce jour-là : rien d'émis, d'encaissé ni de débité après. */
function essaiAu(jour) {
  const jeu = JSON.parse(readFileSync(join(RACINE, 'app/src/test/jeu-d-essai.json'), 'utf8'));
  const apres = (d) => typeof d === 'string' && d > jour;
  return {
    ...jeu,
    recettes: jeu.recettes.filter((r) => !apres(r.emiseLe))
      .map((r) => (apres(r.encaisseeLe) ? { ...r, encaisseeLe: null, modeReglement: null } : r)),
    depenses: jeu.depenses.map((d) => (apres(d.payeeLe) ? { ...d, payeeLe: null } : d)),
    echeances: jeu.echeances.map((e) => (apres(e.payeeLe) ? { ...e, payeeLe: null } : e)),
    mouvementsBancaires: jeu.mouvementsBancaires.filter((m) => !apres(m.date))
  };
}

/** Le 30 novembre, un virement de 3 000 € qui comprend 600 € d'impôt : inventés pour les planches. */
const essaiDuPilote = () => {
  const faits = essaiAu('2026-11-30');
  return { ...faits, mouvementsBancaires: faits.mouvementsBancaires.map((m) => (
    m.id === 'mv-remuneration-2026-11' ? { ...m, impot: { montant: 600, exercice: 2026 } } : m)) };
};

function faitsEcarts(tousLesCas = false) {
  const jour = (mois, d = '20') => `2026-${mois}-${d}`;
  const recette = (id, montant, le) => ({
    id: `rec-${id}`, clientNom: 'Studio Démo', libelle: 'Prestation', numero: id, montant, emiseLe: le, envoyeeLe: le, encaisseeLe: le,
    modeReglement: 'virement', tvaCollectee: 0, relancesLe: [], echeanceLe: le, justificatifId: null, lignes: null, emisePar: 'freel', moisFacture: null
  });
  const appel = (mois, montant, le) => ({ id: `u-${mois}`, nature: 'urssaf', montant, echeanceLe: le, payeeLe: le, montantPaye: null, periode: `2026-${mois}` });
  const debit = (id, date, montant) => ({ id, date, libelle: 'PRLV URSSAF DEMO', montant, rapprocheAvec: null, sansContrepartie: 'autre', ignoree: false });
  const encaisses = { '01': 4000, '02': 4000, '03': 6000, '04': 4000, '05': 5000, '06': 4000, '07': 6000, '09': 5000, 10: 4000, 11: 5000 };
  const payes = [['01', 1032, '2026-03-02'], ['02', 1032, '2026-03-31'], ['03', tousLesCas ? 1290 : 1548, '2026-04-30'], ['04', 1032, '2026-06-18'], ['05', 1290, '2026-06-30'],
    ['06', 1032, '2026-07-31'], ['07', 1548, '2026-10-02'], ['09', 1290, '2026-11-02'], ['10', 1032, '2026-11-30']];
  return {
    ...JEU, clients: JEU.clients.slice(0, 1).map((c) => ({ ...c, nom: 'Studio Démo' })), missions: [], depenses: [], conges: [], aRenseigner: [],
    entreprise: { ...JEU.entreprise, debutActivite: '2025-01-02', urssafPeriodicite: 'mensuel', acre: false, versementLiberatoire: false },
    recettes: [recette('2025-001', 40000, '2025-06-30'), ...Object.entries(encaisses).sort().map(([m, n], i) => recette(`2026-${String(i + 1).padStart(3, '0')}`, n, jour(m)))],
    periodesDeclarees: Array.from({ length: 12 }, (_, i) => ({ nature: 'urssaf', periode: `2025-${String(i + 1).padStart(2, '0')}`, declareeLe: null })),
    echeances: [...payes.filter(([m]) => !(tousLesCas && m === '09')).map((p) => appel(...p)),
      ...['2026-09-25', '2026-10-26', '2026-11-25'].map((d) => ({ id: `i-${d}`, nature: 'impot', montant: 1595, echeanceLe: d, payeeLe: d, montantPaye: null, exercice: 2025 }))],
    mouvementsBancaires: [debit('m-trop', '2026-08-31', -774), ...(tousLesCas ? [debit('m-seul', '2026-05-15', -516)] : [])],
    avisImpot: [{ annee: 2025, impot: 1468, prelevementsSociaux: 4910 }],
    partsFiscales: 1, impositionCommune: false, autresRevenusFoyer: 0, versementPerDeductible: 0, pensionsAlimentaires: 0, reductionsImpot: 0, creditsImpot: 0
  };
}

function faitsDemarrage() {
  return {
    version: JEU.version,
    entreprise: { ...JEU.entreprise, iban: '', bic: '', debutActivite: '2025-09-01', urssafPeriodicite: 'trimestriel', acre: true, tvaDepuis: null, versementLiberatoire: false },
    aRenseigner: ['mission', 'annee', 'foyer', 'iban']
  };
}

const SCENES = {
  avoir: () => ({ faits: faitsAvoir(), maintenant: '2026-06-10T09:00:00Z' }),
  plateforme: () => ({ faits: faitsPlateforme(), maintenant: '2026-06-10T09:00:00Z' }),
  pilote: () => ({ faits: essaiDuPilote(), maintenant: '2026-11-30T09:00:00Z' }),
  /* Le solde face à la banque (planche `solde-cale-sur-le-releve.html`) : le relevé
     dit un montant, FREEL un autre. */
  soldeEcart: () => {
    const faits = essaiDuPilote();
    const le = faits.mouvementsBancaires.map((m) => m.date).sort().at(-1);
    return { faits: { ...faits, soldeConstate: { le, montant: 36000 } }, maintenant: '2026-11-30T09:00:00Z' };
  },
  // Tout versé, tout dû : le compte ne couvre plus ce qui te revient.
  compteTropBas: () => ({
    faits: { ...essaiDuPilote(), reserve: 13950 }, maintenant: '2026-11-30T09:00:00Z'
  }),
  // Le 15 décembre : rien reçu encore, le reste de novembre, et la CFE déjà au relevé.
  factureAttendue: () => ({ faits: essaiAu('2026-12-15'), maintenant: '2026-12-15T09:00:00Z' }),
  // La facture 2026-012 de la planche : elle fait passer le seuil de chiffre d'affaires.
  depassement: () => {
    const faits = essaiDuPilote();
    const attendue = faits.recettes.find((r) => r.id === 'rec-2026-011');
    const deTrop = { ...attendue, id: 'rec-de-trop', numero: '2026-012', clientNom: 'Studio Démo', montant: 6320, tvaCollectee: 1264 };
    return { faits: { ...faits, recettes: [...faits.recettes, deTrop] }, maintenant: '2026-11-30T09:00:00Z' };
  },
  facturesRecues: () => {
    const faits = essaiAu('2026-11-30');
    const recue = faits.recettes.find((r) => r.id === 'rec-2026-010');
    const seconde = { ...recue, id: 'rec-seconde', numero: '2026-012', clientNom: 'Société Démo Direct', montant: 3000, tvaCollectee: 600, encaisseeLe: '2026-11-28' };
    return { faits: { ...faits, recettes: [...faits.recettes, seconde] }, maintenant: '2026-11-30T09:00:00Z' };
  },
  /* Le relevé tel que l'import le laisse (planche `mouvements.html`, 1) : trois
     lignes attendent, trois se sont classées seules, sur leurs deux signes. */
  classement: () => {
    const faits = essaiAu('2026-11-30');
    const seules = new Set(['mv-rec-2026-010', 'mv-ech-impot-acompte-11', 'mv-ech-tva-2026-t3']);
    return {
      faits: {
        ...faits,
        mouvementsBancaires: faits.mouvementsBancaires.map((m) => (seules.has(m.id) ? { ...m, classement: 'seule' }
          : m.id === 'mv-remuneration-2026-11' ? { ...m, sansContrepartie: null } : m)),
        reglesClassement: [{ id: 'reg-1', cle: 'frais tenue compte demo', montant: -4.5, poseeLe: '2026-11-03', suite: { type: 'autre' } },
          { id: 'reg-2', cle: 'vir livret epargne demo', montant: -300, poseeLe: '2026-10-04', suite: { type: 'ignorer' } }]
      },
      maintenant: '2026-11-30T09:00:00Z'
    };
  },
  /* Le démarrage guidé (planche `demarrage.html`) : un dossier commencé, son
     entreprise et son régime dits ; `demarrageFini`, ce qui reste sur le Pilote. */
  ecarts: () => ({ faits: faitsEcarts(), maintenant: '2026-12-23T09:00:00Z' }),
  ecartsUrssaf: () => ({ faits: faitsEcarts(true), maintenant: '2026-12-23T09:00:00Z' }),
  demarrage: () => ({ faits: faitsDemarrage(), maintenant: '2026-12-23T09:00:00Z' }),
  demarrageFini: () => ({ faits: { ...faitsDemarrage(), aRenseigner: ['annee', 'iban'], partsFiscales: 1, impositionCommune: false,
    missions: JEU.missions.slice(0, 1).map((m) => ({ ...m, statut: 'active', fin: '2027-04-30' })) }, maintenant: '2026-12-23T09:00:00Z' }),
  virementImpot: () => ({ faits: essaiDuPilote(), maintenant: '2026-11-30T09:00:00Z' }),
  simulateurs: () => ({ faits: faitsSimulateurs(), maintenant: '2026-11-30T09:00:00Z' }),
  enCours: () => ({ faits: faitsEnCours(), maintenant: MAINTENANT_EN_COURS }),
  declarer: () => ({ faits: faitsDeclarer(), maintenant: '2026-12-11T09:00:00Z' }),
  declarerRefus: () => ({ faits: faitsDeclarer({ refus: true }), maintenant: '2026-12-11T09:00:00Z' }),
  tvaFixee: () => ({ faits: faitsDeclarer({ refus: true, fixee: true }), maintenant: '2026-12-11T09:00:00Z' }),
  declarerCfe: () => ({ faits: faitsDeclarer(), maintenant: '2027-03-31T09:00:00Z' })
};
/** La mise en scène d'une vue, ou `null` : `enCours: true` est la plus ancienne. */
const sceneDe = (vue) => (vue.enCours === true ? SCENES.enCours() : vue.scene === undefined ? null : SCENES[vue.scene]());

/* ── Le Compte : un appareil préparé, un projet factice ─────────────────── */

/** Un projet qui n'existe pas : le navigateur n'en sort jamais, `route` répond. */
const PROJET_FACTICE = 'https://projet-demo.supabase.co';
let projetCourant = 'pret';

/**
 * Pose, dans la page, ce qu'un appareil porte à cet état du parcours : l'étape
 * du guide (stockage de l'onglet), le projet relié, une session valable, et
 * des faits qui ne sont PAS la démonstration — reconnue, elle ne compte pas
 * comme des données, et l'écran relié dirait « rien à sauvegarder ».
 */
function preparerCompte({ guide, relie, connecte, expiree, aJour, base, jeu, projet }) {
  if (guide !== undefined) sessionStorage.setItem('freel.compte.guide', String(guide));
  if (relie) localStorage.setItem('freel.config.supabase.v1', JSON.stringify({ url: projet, cleAnon: 'eyJ.factice.anon' }));
  if (connecte) {
    localStorage.setItem('freel.session.supabase.v1', JSON.stringify({
      jeton: 'jeton-factice', jetonRafraichissement: 'renouv-factice',
      expireLe: expiree ? Date.now() - 1000 : Date.now() + 3_600_000,
      utilisateurId: '00000000-0000-0000-0000-000000000001', email: 'camille@exemple.test'
    }));
  }
  if (aJour) {
    sessionStorage.setItem('capture.faits', '1');
    localStorage.setItem('freel.faits.v1', JSON.stringify({ ...jeu, entreprise: { ...jeu.entreprise, nom: 'Atelier Exemple' } }));
  }
  /* Déjà synchronisé à la version 3, à 9 h 41. L'empreinte ne correspond à
     rien : le dossier compte comme « modifié depuis », ce qui fait envoyer,
     choisir ou attendre le réseau selon le projet — et, face à un compte
     identique, aligner sans rien écrire (« Synchronisé »). */
  if (base) {
    localStorage.setItem('freel.synchro.appareil.v1', JSON.stringify({
      compte: '00000000-0000-0000-0000-000000000001', version: 3, le: '2026-06-10T07:41:00.000Z',
      empreinte: 'capture', modifieLe: null
    }));
  }
}

function oublierCompte() {
  sessionStorage.clear();
  localStorage.removeItem('freel.config.supabase.v1');
  localStorage.removeItem('freel.session.supabase.v1');
  localStorage.removeItem('freel.synchro.appareil.v1');
}

/**
 * Le faux projet : ses réglages d'authentification, ses tables comptées à zéro
 * (ou absentes, pour l'état « base pas encore préparée »), et la ligne du
 * compte — les faits mêmes de l'appareil, d'où « à jour ».
 */
async function repondreCommeLeProjet(route, page) {
  const requete = route.request();
  const url = requete.url();
  const entetes = {
    'content-type': 'application/json', 'access-control-allow-origin': '*',
    'access-control-expose-headers': 'Content-Range'
  };
  if (requete.method() === 'OPTIONS') {
    return route.fulfill({ status: 204, headers: { ...entetes, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
  }
  // Lot 42 : un renouvellement refusé (jeton révoqué) — « Reconnecte-toi ».
  if (url.includes('/auth/v1/token') && projetCourant === 'refus-session') {
    return route.fulfill({ status: 400, headers: entetes, body: JSON.stringify({ error_description: 'Invalid Refresh Token' }) });
  }
  // Lot 42 : le réseau coupé, pour les faits seulement — « Hors ligne ».
  if (url.includes('/rest/v1/freel_faits?') && projetCourant === 'coupe') return route.abort('internetdisconnected');
  // Lot 137 : un compte neuf, où rien n'a encore été écrit.
  if (url.includes('/rest/v1/freel_faits?') && projetCourant === 'compte-vide') {
    return route.fulfill({ status: 200, headers: entetes, body: '[]' });
  }
  // Lot 42 : un envoi qui n'arrive pas avant la photo — « Envoi… ».
  if (url.includes('/rest/v1/freel_faits?') && requete.method() === 'PATCH' && projetCourant === 'envoi-lent') return undefined;
  if (url.includes('/auth/v1/settings')) {
    return route.fulfill({ status: 200, headers: entetes, body: JSON.stringify({
      disable_signup: projetCourant !== 'inscriptions-ouvertes', mailer_autoconfirm: false
    }) });
  }
  // Lot 122 : chez qui invite, et face à une adresse qui ne l'est pas.
  if (url.endsWith('/rpc/freel_invites')) {
    return route.fulfill({ status: 200, headers: entetes, body: projetCourant !== 'proprietaire' ? 'null' : JSON.stringify([
      { courriel: 'lou@exemple.test', inviteLe: '2026-06-09T08:00:00Z', creeLe: null, confirmeLe: null },
      { courriel: 'sacha@exemple.test', inviteLe: '2026-06-08T08:00:00Z', creeLe: '2026-06-09T08:00:00Z', confirmeLe: null },
      { courriel: 'alex@exemple.test', inviteLe: '2026-06-05T08:00:00Z', creeLe: '2026-06-06T08:00:00Z', confirmeLe: '2026-06-06T08:05:00Z' }
    ]) });
  }
  if (url.includes('/auth/v1/signup')) {
    return route.fulfill({ status: 403, headers: entetes, body: JSON.stringify({ code: 403, msg: 'freel_non_invite' }) });
  }
  if (requete.method() === 'HEAD') {
    const absente = projetCourant === 'base-absente' || url.includes('/user_data');
    return route.fulfill({ status: absente ? 404 : 200, headers: { ...entetes, 'content-range': '*/0' } });
  }
  if (url.includes('/rest/v1/freel_faits?') && requete.method() === 'GET') {
    /* La page peut naviguer pendant la requête (rechargement d'une vue) : la
       lecture échouait alors hors de toute attente, et le rejet non tenu
       arrêtait tout le script au milieu des vues Nuit (constaté au lot 30,
       à 390 et à 760 px). La page qui recharge refera sa requête. */
    const brut = await page.evaluate(() => localStorage.getItem('freel.faits.v1')).catch(() => null);
    const faits = JSON.parse(brut ?? 'null');
    /* Lot 42 : « conflit », le compte a avancé (version 4) avec un client
       saisi ailleurs ; « envoi-lent », il n'a pas bougé mais ne porte pas la
       même chose — l'appareil, modifié, envoie. */
    const ailleurs = faits === null ? null
      : { ...faits, clients: [...(faits.clients ?? []), { id: 'capture-ailleurs', nom: 'Client saisi au téléphone' }] };
    const ligne = projetCourant === 'conflit'
      ? { version: 4, faits: ailleurs }
      : projetCourant === 'envoi-lent' ? { version: 3, faits: ailleurs } : { version: 3, faits };
    return route.fulfill({ status: 200, headers: entetes, body: JSON.stringify(
      faits === null ? [] : [{ ...ligne, schema: faits.version, maj_le: '2026-06-10T07:41:00Z' }]
    ) });
  }
  return route.fulfill({ status: 200, headers: entetes, body: '[]' });
}

const themeDemande = argument('theme');
const PALETTES = ['calme', 'nuit', 'clair', 'sombre'];
if (themeDemande !== undefined && themeDemande !== '' && !PALETTES.includes(themeDemande)) {
  console.error(`Thème inconnu : « ${themeDemande} » (attendu : ${PALETTES.join(', ')}).`);
  process.exit(1);
}
const THEMES = themeDemande ? [themeDemande] : ['calme', 'nuit'];
const ecranDemande = argument('ecran');
/* La mise en scène « en cours » ajoute à la DÉMONSTRATION son deuxième
   trimestre déclaré : posée sur le jeu d'essai, qui l'a déjà déclaré et payé,
   elle y aurait ajouté un second appel — une dette qui n'existe pas. */
const vues = (ecranDemande ? VUES.filter((v) => v.nom.includes(ecranDemande)) : VUES)
  .filter((v) => !(JEU_ESSAI && (v.enCours === true || v.scene !== undefined)));

if (vues.length === 0) {
  console.error(`Aucune vue ne correspond à « ${ecranDemande} ».`);
  process.exit(1);
}

/* La capture porte sur le BUILD, pas sur le serveur de développement : c'est
   la version que verra l'utilisateur, chargement différé des écrans compris.
   Un écran qui ne s'affiche qu'en développement est un écran cassé. */
/* `--sans-build` : le build vient d'être fait. Bureau et téléphone se
   photographient alors en même temps, sans que l'un réécrive `dist/` sous l'autre. */
if (!process.argv.includes('--sans-build')) await new Promise((resoudre, rejeter) => {
  const build = spawn('npm', ['run', 'build'], { cwd: join(RACINE, 'app'), stdio: 'inherit' });
  build.on('exit', (code) => (code === 0 ? resoudre() : rejeter(new Error(`build : ${code}`))));
});

const base = `http://127.0.0.1:${PORT}/`;
/*
 * LE PORT PRIS PAR UN AUTRE APERÇU. Avec `--strictPort`, notre aperçu meurt
 * aussitôt ; l'attente ci-dessous trouvait alors le serveur DÉJÀ là — celui
 * d'une autre copie du dépôt — et photographiait son build sans un mot : au
 * lot 42, la pastille capturée disait « Compte relié », le code d'avant.
 * On s'arrête, et `--port=` en choisit un autre.
 */
const occupe = await fetch(base).then(() => true, () => false);
if (occupe) {
  console.error(`Le port ${PORT} répond déjà : un autre aperçu l’occupe. Relance avec --port=<libre>.`);
  process.exit(1);
}
const apercu = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'],
  { cwd: join(RACINE, 'app'), stdio: 'ignore', detached: true });
// On attend que le serveur réponde plutôt que de dormir une durée choisie au
// hasard : trop courte elle rend le script instable, trop longue elle le rend
// pénible, et aucune des deux n'est juste sur toutes les machines.
for (let essai = 0; essai < 60; essai += 1) {
  try {
    const r = await fetch(base);
    if (r.ok) break;
  } catch { /* pas encore prêt */ }
  await new Promise((r) => setTimeout(r, 500));
}

mkdirSync(SORTIE, { recursive: true });

/* La langue du navigateur, pas seulement celle du contexte : le format d'un
   champ de date suit la langue du processus (`LANG`), et `locale` seul le
   laissait en « 04/28/2026 ». Essayé : `--lang=fr-FR` ne suffit pas. */
const navigateur = await chromium.launch({
  executablePath: '/opt/pw-browsers/chromium',
  args: ['--lang=fr'],
  env: { ...process.env, LANG: 'fr_FR.UTF-8', LANGUAGE: 'fr' }
});
const manquees = [];
let capturees = 0;

for (const theme of THEMES) {
  /* En français : le navigateur du bac à sable est en anglais, et les champs
     de date s'y photographiaient « mm/dd/yyyy » — ce que l'utilisateur ne
     voit jamais. Une capture qui ne montre pas l'écran réel ne prouve rien.
     Voir aussi le lancement, plus haut. */
  const contexte = await navigateur.newContext({
    viewport: { width: LARGEUR, height: 960 }, locale: 'fr-FR', timezoneId: 'Europe/Paris'
  });
  await contexte.addInitScript(
    ({ palette, faits, cle, maintenant }) => {
      window.localStorage.setItem('freel-v111-theme', palette);
      // Une vue du Compte pose ses propres faits (`preparerCompte`) et recharge :
      // les écraser ici les effacerait au rechargement.
      if (window.sessionStorage.getItem('capture.faits') === null) {
        window.localStorage.setItem(cle, JSON.stringify(faits));
      }
      /* L'horloge est figée AVANT tout script de la page : `Date.now()` et
         `new Date()` sans argument rendent la date du handoff. Sans cela, la
         moitié des chiffres — retards, échéances à venir, allure sur l'année —
         changerait d'un jour à l'autre, et une capture différente ne voudrait
         plus rien dire. */
      /* Une vue mise en scène à une autre date (`enCours`) la pose dans le
         stockage de l'onglet, retiré après sa photo : l'horloge des autres
         vues reste celle du handoff. */
      const fixe = new Date(window.sessionStorage.getItem('capture.maintenant') ?? maintenant).getTime();
      const Vraie = Date;
      // eslint-disable-next-line no-global-assign
      window.Date = class extends Vraie {
        constructor(...args) {
          if (args.length === 0) super(fixe); else super(...args);
        }
        static now() { return fixe; }
      };
    },
    { palette: theme, faits: JEU, cle: 'freel.faits.v1', maintenant: AUJOURDHUI }
  );

  const page = await contexte.newPage();
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message.slice(0, 160)));
  await contexte.route(`${PROJET_FACTICE}/**`, (route) => repondreCommeLeProjet(route, page));

  for (const vue of vues) {
    /* `bureauSeul` : ce qui n'existe pas au téléphone (les raccourcis). */
    if (vue.bureauSeul === true && LARGEUR < 761) continue;
    erreurs.length = 0;
    projetCourant = vue.compte?.projet ?? 'pret';
    /* Un envoi qui ne finit pas (« Envoi… ») garde une requête ouverte :
       `networkidle` l'attendait jusqu'à ce que l'application l'abandonne, et
       la photo montrait « Hors ligne ». Cette vue-là n'attend que la page. */
    const jusqua = vue.reseauEnSuspens === true ? 'load' : 'networkidle';
    /* Le mode « autre logiciel » : les faits de la démonstration, le profil
       changé, posés comme ceux du Compte — et retirés après la photo, par un
       rechargement, pour que la vue suivante retrouve la démonstration. */
    /* `hauteurAuTelephone` : au téléphone seulement, une fenêtre aussi haute
       que la page — la barre basse, fixée à l'écran, tombait en pleine page au
       milieu de la liste, sur la ligne même que la vue doit montrer. */
    const hauteur = LARGEUR < 761 ? vue.hauteurAuTelephone ?? vue.hauteur : vue.hauteur;
    if (hauteur !== undefined) await page.setViewportSize({ width: LARGEUR, height: hauteur });
    if (vue.externe === true) {
      await page.goto(`${base}#/`, { waitUntil: 'networkidle' });
      await page.evaluate((faits) => {
        sessionStorage.setItem('capture.faits', '1');
        localStorage.setItem('freel.faits.v1', JSON.stringify(faits));
      }, vue.faits?.() ?? faitsExternes());
      await page.goto(base + vue.hash, { waitUntil: jusqua });
      await page.reload({ waitUntil: jusqua });
    }
    if (vue.pieces === true) {
      await page.goto(`${base}#/`, { waitUntil: 'networkidle' });
      await page.evaluate((faits) => {
        sessionStorage.setItem('capture.faits', '1');
        localStorage.setItem('freel.faits.v1', JSON.stringify(faits));
      }, faitsPieces());
      await page.evaluate(deposerPiecesFactices);
      await page.goto(base + vue.hash, { waitUntil: jusqua });
      await page.reload({ waitUntil: jusqua });
    }
    /* « En cours » : les faits ET l'horloge de la mise en scène, posés de la
       même façon, retirés de même après la photo. */
    const scene = sceneDe(vue);
    if (scene !== null) {
      await page.goto(`${base}#/`, { waitUntil: 'networkidle' });
      await page.evaluate(({ faits, maintenant }) => {
        sessionStorage.setItem('capture.faits', '1');
        sessionStorage.setItem('capture.maintenant', maintenant);
        localStorage.setItem('freel.faits.v1', JSON.stringify(faits));
      }, scene);
      await page.goto(base + vue.hash, { waitUntil: jusqua });
      await page.reload({ waitUntil: jusqua });
    }
    if (vue.compte !== undefined) {
      await page.goto(`${base}#/`, { waitUntil: 'networkidle' });
      await page.evaluate(preparerCompte, { ...vue.compte, jeu: JEU, projet: PROJET_FACTICE });
      await page.goto(base + vue.hash, { waitUntil: jusqua });
      await page.reload({ waitUntil: jusqua });
    }
    await page.goto(base + vue.hash, { waitUntil: jusqua });
    if (vue.recharger === true) await page.reload({ waitUntil: jusqua });
    // Les écrans sont chargés à la demande : on attend le titre, sinon on
    // capturerait l'écran d'attente. `h1:visible` parce qu'un changement de
    // hash laisse le précédent monté en `display: none` pendant la suspension.
    await page.waitForSelector('h1:visible', { timeout: 15000 }).catch(() => {});

    for (const [libelle, valeur] of vue.remplir ?? []) {
      const champ = page.getByLabel(libelle, { exact: true }).first();
      await champ.waitFor({ timeout: 15000 }).catch(() => {});
      await champ.fill(valeur).catch(() => {});
    }

    // Ce qui doit être là AVANT de cliquer : la carte « À choisir » n'apparaît
    // qu'une fois le compte lu, et le clic la cherchait trop tôt (lot 42).
    if (vue.avantDOuvrir) await page.waitForSelector(vue.avantDOuvrir, { timeout: 15000 }).catch(() => {});

    let ouverte = true;
    /* `deplier` (lot 74) : ouvre les replis (`<details>`) avant de chercher un
       bouton ou de photographier — l'équation de « Te verser, ce mois-ci » est repliée. */
    if (vue.deplier === true) {
      // Le repli naît avec le héros, qui attend la provision d'impôt.
      await page.waitForSelector('details', { state: 'attached', timeout: 8000 }).catch(() => undefined);
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
      await page.waitForTimeout(200);
    }
    for (const libelle of vue.ouvrir ?? []) {
      /*
       * LES ONGLETS PAR PRÉFIXE, LES BOUTONS PAR NOM EXACT D'ABORD.
       *
       * Le préfixe seul sur les boutons a fait capturer un écran FAUX sans que
       * rien ne le signale : `^Semaine` désigne aussi bien le segment
       * « Semaine » de la bascule que le bouton « Semaine précédente » de
       * l'en-tête — et celui-ci vient avant dans le document. Le script
       * reculait donc d'une semaine, et la capture montrait le 1ᵉʳ juin là où
       * l'horloge était au 10. Le contrôle visuel comparait deux semaines
       * différentes, sans que la capture ait l'air anormale.
       *
       * Les ONGLETS gardent le préfixe : leur libellé peut porter un compte à
       * la suite — « Missions 5 » dans le handoff — et l'égalité stricte ne les
       * trouverait plus le jour où on l'ajoutera.
       */
      const cible = page.getByRole('tab', { name: new RegExp(`^${libelle}`) }).first();
      const exact = page.getByRole('button', { name: new RegExp(`^${libelle}$`) }).first();
      const secours = page.getByRole('button', { name: new RegExp(`^${libelle}`) }).first();
      const choisie = await cible.count() > 0 ? cible
        : await exact.count() > 0 ? exact
          : secours;

      if (await choisie.count() === 0) { ouverte = false; break; }
      await choisie.click({ timeout: 5000 }).catch(() => { ouverte = false; });
      await page.waitForTimeout(500);
    }

    if (!ouverte) {
      manquees.push(`${theme}-${vue.nom} (libellé « ${(vue.ouvrir ?? []).join(' › ')} » introuvable)`);
      continue;
    }

    /*
     * ATTENDRE CE QUE LA VUE PROMET.
     *
     * `networkidle` puis `h1:visible` ne suffisent pas quand la vue ouvre un
     * module DIFFÉRÉ : le titre de l'écran est déjà là, le script photographie,
     * et le fragment arrive après. La capture du générateur de CRA a été prise
     * exactement comme ça — l'onglet bien ouvert, l'atelier absent, et rien
     * dans le rapport pour le dire.
     */
    if (vue.attendre) {
      const arrive = await page.waitForSelector(vue.attendre, { timeout: 15000 })
        .then(() => true).catch(() => false);
      if (!arrive) {
        const etat = await page.locator('[data-etat]').first().getAttribute('data-etat', { timeout: 1000 }).catch(() => null);
        if (process.env.CAPTURE_ECHEC) await page.screenshot({ path: process.env.CAPTURE_ECHEC });
        manquees.push(`${theme}-${vue.nom} (« ${vue.attendre} » n’est jamais apparu${etat === null ? '' : ` ; synchronisation : ${etat}`})`);
        // Manquée, la mise en scène s'en va quand même : sinon chaque vue
        // suivante aurait été photographiée au 20 juillet, sur ses faits.
        if (scene !== null) {
          await page.evaluate(() => { sessionStorage.removeItem('capture.faits'); sessionStorage.removeItem('capture.maintenant'); });
          await page.reload({ waitUntil: jusqua });
        }
        continue;
      }
      await page.waitForTimeout(400);
    }

    /* `clic` : un geste avant la photo, pour les panneaux qu'aucune adresse n'ouvre
       (le détail d'une dépense). Un clic sans cible est une capture manquée, pas
       une photo de l'écran d'avant. */
    /* `frappe` : une touche pressée sur la page, pour ce que seul le clavier
       ouvre (l'aide des raccourcis, « ? »). Même règle que `clic` : rien
       d'arrivé, c'est une capture manquée. */
    if (vue.frappe) {
      await page.locator('body').click({ position: { x: 1, y: 1 } }).catch(() => {});
      await page.keyboard.press(vue.frappe);
      const arrive = await page.waitForSelector(vue.apres, { timeout: 8000 }).then(() => true).catch(() => false);
      if (!arrive) { manquees.push(`${theme}-${vue.nom} (la touche « ${vue.frappe} » n’a rien ouvert)`); continue; }
      await page.waitForTimeout(400);
    }

    if (vue.clics) {
      let rate = null;
      for (const c of vue.clics) {
        const clique = await page.locator(c).first().click({ timeout: 5000 }).then(() => true).catch(() => false);
        if (!clique) { rate = c; break; }
      }
      if (rate === null) await page.waitForSelector(vue.apres, { timeout: 8000 }).catch(() => { rate = vue.apres; });
      if (rate !== null) { manquees.push(`${theme}-${vue.nom} (« ${rate} » introuvable)`); continue; }
    }
    if (vue.clic) {
      const clique = await page.locator(vue.clic).first().click({ timeout: 5000 }).then(() => true).catch(() => false);
      if (!clique) { manquees.push(`${theme}-${vue.nom} (« ${vue.clic} » introuvable)`); continue; }
      if (vue.apres) await page.waitForSelector(vue.apres, { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(400);
    }

    /* `photo` : une photo prise, pour « Partager la photo… ». Chromium sans
       tête n'offre pas le partage de fichiers ; on le déclare présent, sans
       rien partager — la vue ne montre que le bouton. */
    if (vue.photo === true) {
      await page.evaluate(() => { navigator.canShare = () => true; navigator.share = async () => {}; });
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
      await page.locator('input[type="file"][capture]').first()
        .setInputFiles({ name: 'photo-exemple.png', mimeType: 'image/png', buffer: png }).catch(() => {});
      const arrive = await page.waitForSelector('text=Partager la photo', { timeout: 8000 }).then(() => true).catch(() => false);
      if (!arrive) manquees.push(`${theme}-${vue.nom} (« Partager la photo » absent)`);
      await page.waitForTimeout(400);
    }

    const suffixe = LARGEUR === 1440 ? '' : `-${LARGEUR}`;
    /* Un volet du téléphone est fixé à l'écran : photographié en pleine page,
       il flotte au milieu d'une image de trois écrans de haut. On prend alors
       ce que l'œil voit — l'écran, le volet ouvert dessus. */
    /* Un volet plus haut que l'écran (le formulaire d'une facture émise
       ailleurs) se photographie sur une fenêtre agrandie à sa hauteur
       (`hauteur`), et cadré (`cadre`) : en pleine page, seul son premier
       écran figurait, le dépôt du PDF et le bouton coupés. */
    const pleinePage = !((vue.cadreAuTelephone === true && LARGEUR < 761) || vue.cadre === true);
    /* UNE FENÊTRE AUSSI HAUTE QUE LA PAGE, PAS `fullPage`. Playwright
       photographie une page défilée en morceaux : le rail, la barre du haut et
       la barre basse — fixes ou collantes — s'y incrustaient au milieu de
       l'image et couvraient des chiffres (contrôle du lot 30 : tuiles de
       factures-detail, lignes de tva-fixee, toutes les vues à 390). Une
       fenêtre à la hauteur du contenu montre ce que montrerait un écran assez
       haut : rien n'est retouché. */
    if (pleinePage) {
      const hauteurPage = await page.evaluate(() => Math.ceil(document.documentElement.scrollHeight));
      const hauteurAvant = page.viewportSize()?.height ?? 960;
      if (hauteurPage > hauteurAvant) {
        await page.setViewportSize({ width: LARGEUR, height: Math.min(hauteurPage, 16000) });
        await page.waitForTimeout(300);
      }
      await page.screenshot({ path: join(SORTIE, `${theme}-${vue.nom}${suffixe}.png`) });
      if (hauteurPage > hauteurAvant) await page.setViewportSize({ width: LARGEUR, height: hauteurAvant });
    } else {
      await page.screenshot({ path: join(SORTIE, `${theme}-${vue.nom}${suffixe}.png`) });
    }
    capturees += 1;
    if (vue.compte !== undefined) await page.evaluate(oublierCompte);
    if (hauteur !== undefined) await page.setViewportSize({ width: LARGEUR, height: 960 });
    if (vue.pieces === true) {
      await page.evaluate(() => new Promise((ok) => {
        const rq = indexedDB.deleteDatabase('freel-justificatifs');
        rq.onsuccess = ok; rq.onerror = ok; rq.onblocked = ok;
      }));
    }
    if (vue.externe === true || scene !== null || vue.pieces === true) {
      await page.evaluate(() => {
        sessionStorage.removeItem('capture.faits');
        sessionStorage.removeItem('capture.maintenant');
      });
      await page.reload({ waitUntil: jusqua });
    }
    if (erreurs.length > 0) {
      manquees.push(`${theme}-${vue.nom} capturé MAIS erreur JS : ${erreurs[0]}`);
    }
  }

  await contexte.close();
}

await navigateur.close();
// Le groupe entier : `npx` tué seul laissait `vite preview` tenir le port —
// c'est ainsi qu'un aperçu d'une autre copie occupait 4174 (voir plus haut).
try { process.kill(-apercu.pid); } catch { apercu.kill(); }

writeFileSync(join(SORTIE, 'INDEX.md'),
  '# Captures de l’application\n\n'
  + (JEU_ESSAI
    ? 'Générées par `app/scripts/capturer-app.mjs --jeu=essai` sur\n'
      + '`app/src/test/jeu-d-essai.json`, horloge figée au 15 décembre 2026.\n\n'
      + 'Ce compte est fictif mais de forme réelle : il ne se compare à aucune capture du\n'
      + 'handoff, il se REGARDE — champs vides, libellés qui débordent, graphes aplatis.\n\n'
    : 'Générées par `app/scripts/capturer-app.mjs` sur\n'
      + '`docs/design/jeu-de-demonstration.json`, horloge figée au 10 juin 2026.\n\n')
  + 'Les captures portent le nom de l’écran de l’application (lot 51). La colonne\n'
  + '« Handoff » donne son homonyme dans `docs/design/captures/` : c’est la paire\n'
  + 'que `controleur-visuel` compare. Sans homonyme, la référence est la maquette\n'
  + 'de `docs/design/direction/`.\n\n'
  + '**Ne pas retoucher à la main.**\n\n'
  + '| Capture | Écran | Handoff |\n|---|---|---|\n'
  + VUES.map((v) => `| \`${v.nom}\` | ${v.hash}${v.ouvrir ? ` › ${v.ouvrir.join(' › ')}` : ''} | `
    + `${v.handoff ? `\`${v.handoff}\`` : '—'} |`).join('\n')
  + '\n');

console.log(`\n${capturees} captures dans ${SORTIE}`);
if (manquees.length > 0) {
  console.log('À signaler :');
  for (const m of manquees) console.log(`  · ${m}`);
}
