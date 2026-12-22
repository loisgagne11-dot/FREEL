import { Suspense, lazy, useEffect, useMemo } from 'react';
import { estATraiter } from '../../domain/calculs/banque.etat';
import type { SujetATraiter } from '../../domain/calculs/aTraiter';
import { enBref } from '../../domain/calculs/aTraiter.enBref';
import { rangDUrgence } from '../../domain/calculs/aTraiter.urgence';
import type { DateISO, Mois } from '../../domain/types';
import { useFaits } from '../../state/store';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { useTelephone } from '../useTelephone';
import { douzeMois } from './Pilote.compte';
import { moisEtAnnee } from './Tresorerie.lecture';
import { Etat, Lien, type Ouvrir, Titre } from './Pilote.pieces';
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
}

/** Les lignes, comptées une fois : la salutation, la liste et le téléphone lisent celles-ci. */
export function lignesAFaire(
  sujets: readonly SujetATraiter[], passageTva: Mois | null, aujourdhui: DateISO
): readonly LigneAFaire[] {
  // Ce qui est en vigueur sans échéance passe après ce qui a une date devant soi.
  const lignes: LigneAFaire[] = sujets.filter((s) => s.id !== 'plafond-micro').map((s) => ({
    cle: s.id, rang: rangDUrgence(s) + (s.donnees['enVigueur'] === true ? 0.5 : 0), gravite: s.gravite, ...enBref(s, aujourdhui),
    href: adresseDuSujet(s.id, s.ecran, s.donnees)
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

const ETAT = { retard: ['mauvais', 'en retard'], a_faire: ['attention', 'à faire'], information: ['neutre', 'à savoir'] } as const;

/** Au bureau, la hauteur du chiffre à côté ; au téléphone, un écran pour toute la page. */
const AU_BUREAU = 4;
const AU_TELEPHONE = 2;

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
  const lignes = useMemo(
    () => (sujets === null ? null : lignesAFaire(sujets, passage, aujourdhui)), [sujets, passage, aujourdhui]
  );
  /* Le relevé compte pour UNE chose à faire, quel que soit le nombre de ses questions. */
  const aTrancher = useMemo(() => faits.mouvementsBancaires.filter(estATraiter).length, [faits]);
  const nombre = lignes === null ? null : lignes.length + (aTrancher > 0 ? 1 : 0);
  useEffect(() => { onNombre?.(nombre); }, [onNombre, nombre]);
  const court = useTelephone() && !entiere;
  const echeances = <Lien href="#/obligations">Échéances</Lien>;
  const visibles = lignes?.slice(0, court ? AU_TELEPHONE : entiere ? undefined : AU_BUREAU) ?? [];
  const autres = lignes?.slice(visibles.length) ?? [];
  return (
    <section className={entiere ? p.nue : `${p.carte} ${court ? p.serree : ''}`} aria-labelledby="titre-a-traiter" aria-busy={lignes === null}>
      <Titre id="titre-a-traiter" lien={court && autres.length > 0
        ? <button type="button" className={p.lienBouton} aria-haspopup="dialog" onClick={() => onOuvrir('aFaire')}>Les {nombre} <span aria-hidden="true">&nbsp;›</span></button>
        : echeances}>À faire</Titre>
      {nombre === 0 && <p className={st.rien}>Rien ne réclame ton attention aujourd’hui.</p>}
      {visibles.length > 0 && (
        <ul className={st.aFaire}>
          {visibles.map((l) => (court ? <LigneCourte key={l.cle} l={l} onOuvrir={onOuvrir} /> : <LigneEntiere key={l.cle} l={l} onOuvrir={onOuvrir} />))}
        </ul>
      )}
      {!court && autres.length > 0 && (
        <details className={st.repli}>
          <summary>{autres.length === 1 ? 'Une autre décision' : `${autres.length} autres décisions`}</summary>
          <ul className={st.aFaire}>{autres.map((l) => <LigneEntiere key={l.cle} l={l} onOuvrir={onOuvrir} />)}</ul>
        </details>
      )}
      {lignes !== null && aTrancher > 0 && (
        <Suspense fallback={<div style={{ minHeight: court ? 52 : 90 + 30 * Math.min(aTrancher, 4) }} />}>
          <GroupeDuReleve court={court} />
        </Suspense>
      )}
    </section>
  );
}

function EtatDeLaLigne({ l, faits }: { readonly l: LigneAFaire; readonly faits: readonly string[] }) {
  const [ton, mot] = ETAT[l.gravite];
  return <><Etat ton={ton}>{mot}</Etat>{faits.map((f) => <span key={f}> · <Montant>{f}</Montant></span>)}</>;
}

function LigneEntiere({ l, onOuvrir }: { readonly l: LigneAFaire; readonly onOuvrir: Ouvrir }) {
  return (
    <li className={st.sujet}>
      <div className={st.sujetTexte}>
        <div className={st.sujetTitre}>
          <span>{l.titre}</span>
          {l.explication !== null && <Info libelle={`Comprendre : ${l.titre}`}><Montant>{l.explication}</Montant></Info>}
        </div>
        <span className={st.sujetEtat}><EtatDeLaLigne l={l} faits={l.faits} /></span>
      </div>
      {l.href === null
        ? <button type="button" className={st.geste} aria-haspopup="dialog" onClick={() => onOuvrir('finDAnnee')}>{l.action}</button>
        : <a className={st.geste} href={l.href}>{l.action}</a>}
    </li>
  );
}

/** Au téléphone, la ligne entière est la cible : l'état, un fait, le geste. */
function LigneCourte({ l, onOuvrir }: { readonly l: LigneAFaire; readonly onOuvrir: Ouvrir }) {
  const contenu = (
    <>
      <span>{l.titre}<small><EtatDeLaLigne l={l} faits={l.faits.slice(0, 1)} /></small></span>{' '}
      <b>{l.action}</b><i aria-hidden="true">›</i>
    </>
  );
  return (
    <li>
      {l.href === null
        ? <button type="button" className={st.court} aria-haspopup="dialog" onClick={() => onOuvrir('finDAnnee')}>{contenu}</button>
        : <a className={st.court} href={l.href}>{contenu}</a>}
    </li>
  );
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
