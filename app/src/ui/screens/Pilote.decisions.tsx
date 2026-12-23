import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { estATraiter } from '../../domain/calculs/banque.etat';
import type { SujetATraiter } from '../../domain/calculs/aTraiter';
import { enBref } from '../../domain/calculs/aTraiter.enBref';
import { rangDUrgence } from '../../domain/calculs/aTraiter.urgence';
import type { DateISO, Mois } from '../../domain/types';
import { useFaits } from '../../state/store';
import { Info } from '../components/Info';
import { AvecMontants, Montant } from '../components/Montant';
import type { VuAuReleve } from '../questionsDuReleve';
import { useTelephone } from '../useTelephone';
import { douzeMois } from './Pilote.compte';
import { moisEtAnnee } from './Tresorerie.lecture';
import { Etat, Lien, type Ouvrir, Porte, Titre } from './Pilote.pieces';
import st from './Pilote.corps.module.css';
import p from './Pilote.pieces.module.css';

/** Téléchargé seulement quand le relevé pose une question : il apporte le rapprochement, 1 Ko de trop pour la page. */
const GroupeDuReleve = lazy(() => import('./Pilote.releve').then((m) => ({ default: m.GroupeDuReleve })));

/**
 * « À faire » : une ligne par décision, la plus urgente d'abord.
 *
 * La liste n'est pas filtrée par écran : c'est ce qui en fait la décision du
 * jour. Deux sujets seulement n'y sont plus (décision 43), parce que la page les
 * dit ailleurs avec leur montant : le seuil du régime micro, dans « Ton année »,
 * et l'encours sans retard, dans « Prochain paiement attendu ».
 */
export interface LigneAFaire {
  readonly cle: string;
  readonly rang: number;
  readonly gravite: 'retard' | 'a_faire' | 'information';
  readonly titre: string;
  readonly faits: readonly string[];
  readonly explication: string | null;
  readonly action: string;
  /** `null` : la ligne ouvre un volet du Pilote. */
  readonly href: string | null;
  /** L'échéance saisie qu'elle demande de payer, s'il n'y en a qu'une. */
  readonly echeance?: string | null;
}

/** Les lignes, comptées une fois : la salutation, la liste et le téléphone lisent celles-ci. */
export function lignesAFaire(
  sujets: readonly SujetATraiter[], passageTva: Mois | null, aujourdhui: DateISO
): readonly LigneAFaire[] {
  // Ce qui est en vigueur sans échéance passe après ce qui a une date devant soi.
  const lignes: LigneAFaire[] = sujets.filter((s) => s.id !== 'plafond-micro').map((s) => ({
    cle: s.id, rang: rangDUrgence(s) + (s.donnees['enVigueur'] === true ? 0.5 : 0), gravite: s.gravite, ...enBref(s, aujourdhui),
    href: adresseDuSujet(s.id, s.ecran, s.donnees),
    echeance: typeof s.donnees['echeance'] === 'string' ? s.donnees['echeance'] : null
  }));
  /* Le mois est celui où la TVA devient DUE, pas celui du franchissement : au
     seuil de base, elle n'est due qu'au 1ᵉʳ janvier suivant. */
  if (passageTva !== null) {
    lignes.push({
      cle: 'passage-tva', rang: 2, gravite: 'a_faire', titre: `TVA due dès ${moisEtAnnee(passageTva)}`,
      faits: ['si le planning se réalise'], action: 'Voir', href: '#/tresorerie',
      explication: 'Tes encaissements attendus passent le seuil de la franchise : tes factures porteront la TVA à partir de ce mois-là. Rien n’est encore dû.'
    });
  }
  if (aujourdhui.slice(5, 7) === '12') {
    lignes.push({
      cle: 'fin-d-annee', rang: 3, gravite: 'information', titre: 'Avant le 31 décembre',
      faits: ['quatre points à vérifier'], explication: null, action: 'Voir', href: null
    });
  }
  return lignes.map((l, i) => ({ l, i })).sort((a, b) => a.l.rang - b.l.rang || a.i - b.i).map((x) => x.l);
}

/** Payer deux fois la CFE le matin de son prélèvement, relancer un client qui vient de payer : c'est ce que la ligne demandait. */
const vue = (l: LigneAFaire, dit: VuAuReleve | undefined): LigneAFaire => (dit === undefined ? l : dit.regle
  ? { ...l, faits: [...l.faits.filter((f) => MONTANT.test(f)), dit.texte], action: 'Vérifier', href: '#/tresorerie/questions' }
  : { ...l, faits: [...l.faits, dit.texte] });
const MONTANT = /^[\d\s\u00a0\u202f]+€$/u;

/** Ce que le relevé répond déjà. Le rapprochement se télécharge après la page, et seulement s'il a quoi chercher. */
function useVusAuReleve(lignes: readonly LigneAFaire[] | null, aTrancher: number): ReadonlyMap<string, VuAuReleve> {
  const faits = useFaits((e) => e.faits);
  const [vus, setVus] = useState<ReadonlyMap<string, VuAuReleve>>(new Map());
  const utile = aTrancher > 0 && (lignes ?? []).length > 0;
  useEffect(() => {
    if (!utile) { setVus((x) => (x.size === 0 ? x : new Map())); return; }
    let vivant = true;
    void import('../questionsDuReleve').then((m) => { if (vivant) setVus(m.vusAuReleve(faits)); });
    return () => { vivant = false; };
  }, [faits, utile]);
  return vus;
}

/** Au bureau, la hauteur des deux cartes d'à côté ; au téléphone, un écran pour toute la page. */
const AU_BUREAU = 5;
const ERREURS_AU_TELEPHONE = 3;
const RETARDS_AU_TELEPHONE = 3;
const SANS_RETARD_AU_TELEPHONE = 2;
const TITRES_CITES = 3;

/**
 * Trois groupes, du plus pressé au moins pressé : en retard, à faire, à trancher
 * sur le relevé. L'état se dit une fois, en titre, au lieu d'être répété à
 * chaque ligne.
 */
export function AFaire({ sujets, aujourdhui, onOuvrir, onNombre, entiere = false }: {
  /** `null` : pas encore calculé. On ne dit pas « rien » de ce qu'on ne sait pas. */
  readonly sujets: readonly SujetATraiter[] | null;
  readonly aujourdhui: DateISO;
  readonly onOuvrir: Ouvrir;
  readonly onNombre?: ((nombre: number | null) => void) | undefined;
  /** Dans le volet du téléphone : la liste complète, sans cadre. */
  readonly entiere?: boolean;
}) {
  const faits = useFaits((e) => e.faits);
  const passage = useMemo(() => douzeMois(faits).passageTvaPrevu, [faits]);
  const brutes = useMemo(
    () => (sujets === null ? null : lignesAFaire(sujets, passage, aujourdhui)), [sujets, passage, aujourdhui]
  );
  /* Le relevé compte pour UNE chose à faire, quel que soit le nombre de ses questions. */
  const aTrancher = useMemo(() => faits.mouvementsBancaires.filter(estATraiter).length, [faits]);
  const vus = useVusAuReleve(brutes, aTrancher);
  const lignes = useMemo(() => brutes?.map((l) => vue(l, vus.get(l.echeance ?? l.cle))) ?? null, [brutes, vus]);
  const nombre = lignes === null ? null : lignes.length + (aTrancher > 0 ? 1 : 0);
  useEffect(() => { onNombre?.(nombre); }, [onNombre, nombre]);
  const court = useTelephone() && !entiere;
  const erreurs = lignes?.filter(estUnEcart) ?? [];
  const retards = lignes?.filter((l) => l.gravite === 'retard') ?? [];
  const autres = lignes?.filter((l) => l.gravite !== 'retard' && !estUnEcart(l)) ?? [];
  const enVue = court ? [...erreurs.slice(0, ERREURS_AU_TELEPHONE), ...(retards.length > 0 ? retards.slice(0, RETARDS_AU_TELEPHONE) : autres.slice(0, SANS_RETARD_AU_TELEPHONE))]
    : [...erreurs, ...retards, ...autres].slice(0, entiere ? undefined : AU_BUREAU);
  const visibles = (l: LigneAFaire): boolean => enVue.includes(l);
  const repliees = [...erreurs, ...retards, ...autres].filter((l) => !visibles(l));
  const Rangee = court ? LigneCourte : LigneEntiere;
  const groupe = (ton: 'mauvais' | 'attention', nom: string, toutes: readonly LigneAFaire[]) => toutes.some(visibles) && (
    <>
      <h3 className={st.groupe}><Etat ton={ton}>{nom}</Etat> <span>{toutes.length}</span></h3>
      <ul className={st.aFaire}>{toutes.filter(visibles).map((l) => <Rangee key={l.cle} l={l} onOuvrir={onOuvrir} />)}</ul>
    </>
  );
  return (
    <section className={entiere ? p.nue : `${p.carte} ${court ? p.serree : ''}`} aria-labelledby="titre-a-traiter" aria-busy={lignes === null}>
      <Titre id="titre-a-traiter" lien={<Lien href="#/obligations">Échéances</Lien>}>À faire</Titre>
      {nombre === 0 && <p className={st.rien}>Rien ne réclame ton attention aujourd’hui.</p>}
      {groupe('mauvais', 'Erreurs probables', erreurs)}
      {groupe('mauvais', 'En retard', retards)}
      {groupe('attention', 'À faire', autres)}
      {court && repliees.length > 0 && (
        <Porte onOuvrir={() => onOuvrir('aFaire')} valeur={repliees.length}
          nom={repliees.some((l) => l.gravite === 'retard') ? <Etat ton="mauvais">Le reste</Etat> : <Etat ton="attention">À faire</Etat>}
          note={<AvecMontants>{titresCites(repliees.map((l) => l.titre))}</AvecMontants>} />
      )}
      {!court && repliees.length > 0 && (
        <details className={st.repli}>
          <summary>{repliees.length === 1 ? 'Une autre décision' : `${repliees.length} autres décisions`}</summary>
          <ul className={st.aFaire}>{repliees.map((l) => <LigneEntiere key={l.cle} l={l} onOuvrir={onOuvrir} />)}</ul>
        </details>
      )}
      {lignes !== null && aTrancher > 0 && (
        <Suspense fallback={<div style={{ minHeight: court ? 52 : 60 + 32 * Math.min(aTrancher, 4) }} />}>
          <GroupeDuReleve court={court} />
        </Suspense>
      )}
    </section>
  );
}

/** « Impôt 2025 : 4 910 € réclamés en trop » (décision 73) : ni en retard, ni à faire, une erreur à lire sur ses courbes. */
const estUnEcart = (l: LigneAFaire): boolean => l.cle.startsWith('ecart-');

/** Cinq titres faisaient quatre lignes : trois, puis leur nombre. */
const titresCites = (titres: readonly string[]): string => (titres.length <= TITRES_CITES ? titres.join(', ')
  : `${titres.slice(0, TITRES_CITES - 1).join(', ')} et ${titres.length - TITRES_CITES + 1} autres`);

/** Ce qui n'est ni en retard ni à faire garde son mot : le titre du groupe dirait trop. */
function Faits({ l, faits }: { readonly l: LigneAFaire; readonly faits: readonly string[] }) {
  return (
    <>
      {l.gravite === 'information' && <><Etat ton="neutre">à savoir</Etat>{faits.length > 0 && ' · '}</>}
      {faits.map((f, i) => <span key={f}>{i > 0 && ' · '}{estUnEcart(l) ? <AvecMontants>{f}</AvecMontants> : <Montant>{f}</Montant>}</span>)}
    </>
  );
}

function Geste({ l, onOuvrir }: { readonly l: LigneAFaire; readonly onOuvrir: Ouvrir }) {
  const contenu = <>{l.action}<span aria-hidden="true">&nbsp;›</span></>;
  return l.href === null
    ? <button type="button" className={st.geste} aria-haspopup="dialog" onClick={() => onOuvrir('finDAnnee')}>{contenu}</button>
    : <a className={st.geste} href={l.href}>{contenu}</a>;
}

function LigneEntiere({ l, onOuvrir }: { readonly l: LigneAFaire; readonly onOuvrir: Ouvrir }) {
  // Le montant a sa colonne : il se compare d'une ligne à l'autre sans relire les phrases.
  const montant = l.faits.find((f) => MONTANT.test(f));
  return (
    <li className={st.sujet}>
      <div className={st.sujetTexte}>
        <div className={st.sujetTitre}>
          <span><AvecMontants>{l.titre}</AvecMontants></span>
          {l.explication !== null && <Info libelle={`Comprendre : ${l.titre}`}><Montant>{l.explication}</Montant></Info>}
        </div>
        <span className={st.sujetEtat}><Faits l={l} faits={l.faits.filter((f) => f !== montant)} /></span>
      </div>
      <span className={st.sujetMontant}>{montant !== undefined && <Montant>{montant}</Montant>}</span>
      <Geste l={l} onOuvrir={onOuvrir} />
    </li>
  );
}

/** Au téléphone, la ligne entière est la cible. */
function LigneCourte({ l, onOuvrir }: { readonly l: LigneAFaire; readonly onOuvrir: Ouvrir }) {
  const ligne = { nom: <AvecMontants>{l.titre}</AvecMontants>, note: <Faits l={l} faits={l.faits} />, geste: l.action };
  return <li>{l.href === null ? <Porte {...ligne} onOuvrir={() => onOuvrir('finDAnnee')} /> : <Porte {...ligne} href={l.href} />}</li>;
}

/**
 * Où mène l'action d'un sujet.
 *
 * L'écran du sujet, sauf quand le geste vit ailleurs que son compteur : le
 * rappel de la facturation électronique se compte sous Obligations, avec les
 * autres échéances, mais la plateforme se renseigne dans Réglages ›
 * Facturation — « Renseigner ma plateforme » qui ouvrirait Obligations
 * obligerait à chercher le réglage une seconde fois, le reproche fait aux
 * actions rapides. De même, un barème à vérifier s'ouvre sur la section qui le
 * porte, pas sur le profil, et une obligation sur son dossier.
 */
export function adresseDuSujet(id: string, ecran: string, donnees: SujetATraiter['donnees'] = {}): string {
  if (id === 'echeance-facturation-electronique-reception' || id === 'echeance-facturation-electronique-emission') {
    return '#/reglages/facturation';
  }
  if (id.startsWith('ecart-')) return `#/activite/ecarts-${String(donnees['suivi'])}`;
  if (id === 'bareme-a-verifier') return '#/reglages/fiscal';
  if (id === 'foyer-fiscal-incomplet') return '#/reglages/impot';
  // « Préparer la suite » ouvre la mission elle-même (lot 48), pas la liste.
  if (id.startsWith('fin-mission-') && typeof donnees['missionId'] === 'string') {
    return `#/activite/mission-${encodeURIComponent(donnees['missionId'])}`;
  }
  // Sous Obligations, le dossier de l'obligation, pas le haut de l'écran
  // (lot 53) : la première période à déclarer, la plus ancienne DES en
  // retard, l'obligation elle-même.
  if (ecran === 'obligations') {
    const cle = id.startsWith('echeance-') ? id.slice('echeance-'.length)
      : id === 'periodes-a-declarer' && typeof donnees['periode'] === 'string' ? `urssaf-${donnees['periode']}`
        : id === 'des-en-retard' && typeof donnees['depuis'] === 'string' ? `des-${donnees['depuis']}`
          : id === 'aucune-echeance' ? 'saisir'
          : id === 'paiement-urssaf-sans-periode' ? `saisie-${String(donnees['echeance'])}`
            : id === 'livre-recettes-incomplet' ? 'livre' : null;
    if (cle !== null) return `#/obligations/${encodeURIComponent(cle)}`;
  }
  return `#/${ecran}`;
}
