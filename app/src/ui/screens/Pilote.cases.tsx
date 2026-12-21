import { Suspense, lazy, useMemo } from 'react';
import { useTelephone } from '../useTelephone';
import { enK, graduationsDe } from '../graduations';
import type { SujetATraiter } from '../../domain/calculs/aTraiter';
import type { Faits } from '../../state/schema';
import { type TresorerieDouzeMois, tresorerieDouzeMois } from '../../state/selecteurs.tresorerie';
import { type EtatEtape, clotureDuMois } from '../../state/selecteurs.cloture';
import { useFaits } from '../../state/store';
import { decalerMois } from '../../domain/calculs/periode';
import type { DateISO, Euros, Mois } from '../../domain/types';
import { dateDuJour } from '../../state/selecteurs';
import { cheminMonotone } from '../components/courbe';
import { Montant } from '../components/Montant';
import { VerserSurMonCompte } from '../components/VerserSurMonCompte';
import { sousRouteDeLaCloture } from '../adressePlanning';
import { eur, moisLong } from '../format';
import { MOIS_COURTS, rangDuMois } from './Activite.missions.titre';
import { moisEtAnnee, moisSeul } from './Tresorerie.lecture';
import { Chiffre } from './Pilote.heros';
import { FoyerAIncompleter } from '../components/FoyerAIncompleter';
import styles from './Pilote.cases.module.css';
import hs from './Pilote.heros.module.css';
import an from './Pilote.annee.module.css';
import { CaseSemaine } from './Pilote.semaine';

const ATraiter = lazy(() => import('./Pilote.decisions').then((m) => ({ default: m.ATraiter })));
/* « Ton année » tire le résultat net — la provision d'impôt, l'attendu de
   l'année : les autres cases ne l'attendent pas, et sa hauteur est réservée. */
const CaseTonAnnee = lazy(() => import('./Pilote.annee').then((m) => ({ default: m.CaseTonAnnee })));

/*
 * Un seul calcul des douze mois pour le héros ET pour la case : ils lisent le
 * même `tresorerieDouzeMois`, et le refaire deux fois refaisait deux fois le
 * planning de douze mois — deux versements tenables possibles pour les mêmes
 * faits (le défaut que la Trésorerie a déjà éprouvé).
 */
const memo = new WeakMap<Faits, TresorerieDouzeMois>();
function douzeMois(faits: Faits): TresorerieDouzeMois {
  const connu = memo.get(faits);
  if (connu !== undefined) return connu;
  const t = tresorerieDouzeMois(faits, new Date());
  memo.set(faits, t);
  return t;
}

/**
 * Le versement tenable en grand, et ce qui le borne. Ici, dans le morceau à la
 * demande, et non dans l'entrée : seul `ChiffreDuMois` le montre, une fois la
 * projection sur douze mois calculée.
 */
export function ChiffreTenable({ tenable, jusquA, foyerIncomplet }: {
  readonly tenable: Euros;
  /** Le mois qui limite, déjà mis en mots ; `null` : les douze mois tiennent. */
  readonly jusquA: string | null;
  readonly foyerIncomplet: readonly string[] | null;
}) {
  if (foyerIncomplet !== null) {
    return (
      <p className={hs.phrase}>
        L’impôt de ton foyer n’est pas encore calculable&nbsp;: rien ne s’affiche plutôt qu’un montant
        qui le compterait pour zéro. <FoyerAIncompleter manquants={foyerIncomplet} />
      </p>
    );
  }
  return (
    <>
      <a href="#/tresorerie" className={hs.chiffre} aria-label={`${eur(tenable)} par mois : ouvrir la Trésorerie`}>
        <Montant><Chiffre texte={eur(tenable)} /></Montant>
      </a>
      <p className={hs.phrase}>
        {tenable > 0
          ? <>tenable chaque mois{jusquA === null ? ', sur les douze à venir' : <>, jusqu’en {jusquA} — c’est ce mois-là qui limite</>}.</>
          : 'Rien n’est tenable chaque mois sur les douze à venir.'}
      </p>
    </>
  );
}

/**
 * Le versement tenable, en tête du héros (lot 74) : le chiffre sur lequel on
 * agit. Le même calcul que la case « douze mois » — un seul tenable.
 */
export function ChiffreDuMois() {
  const faits = useFaits((e) => e.faits);
  const t = useMemo(() => douzeMois(faits), [faits]);
  return (
    <ChiffreTenable tenable={t.versementTenable}
      jusquA={t.moisContraignant === null ? null : moisEtAnnee(t.moisContraignant)}
      foyerIncomplet={t.foyerIncomplet} />
  );
}

/**
 * « Verser sur mon compte », sous le héros. En second rang, cerné et non plein
 * (audit du 19/12) : bouton principal, il ouvrait un texte qui disait un autre
 * montant que la carte. Le plafond qu'il annonce est celui que le héros écrit.
 */
export function VerserDuMois() {
  const faits = useFaits((e) => e.faits);
  const t = useMemo(() => douzeMois(faits), [faits]);
  if (t.foyerIncomplet !== null) return null;
  return (
    <VerserSurMonCompte versable={t.tresorerie.versable} bouton={(ouvrir) => (
      <button type="button" className={hs.verser} onClick={ouvrir}>Verser sur mon compte</button>
    )} />
  );
}

/**
 * « À faire », en tête du Pilote (lot 74) : la liste unique des décisions.
 * Elle lit le passage à la TVA prévu sur la même projection que le héros.
 */
export function AFaireDuPilote({ sujets, onLignesAFaire }: {
  readonly sujets: readonly SujetATraiter[] | null;
  readonly onLignesAFaire?: (nombre: number | null) => void;
}) {
  const faits = useFaits((e) => e.faits);
  const t = useMemo(() => douzeMois(faits), [faits]);
  return (
    <Suspense fallback={<section className={styles.case} aria-busy="true" aria-label="À faire" />}>
      <ATraiter sujets={sujets} passageTvaPrevu={t.passageTvaPrevu} onNombre={onLignesAFaire} />
    </Suspense>
  );
}

/**
 * Sous « À faire » et le héros : vais-je tenir — douze mois devant —, où en est
 * le mois — la semaine, et la clôture du 25 au 5 —, puis ton année.
 *
 * « À déclarer, à payer » est parti (lot 74, audit du 19/12) : ses lignes
 * redisaient celles d'« À faire » — l'URSSAF en retard et la CFE y figuraient
 * deux fois. Ce qui est à faire est dans « À faire » ; ce qui vient, dans
 * Obligations, à un lien de l'en-tête.
 */
export function Cases() {
  const faits = useFaits((e) => e.faits);
  const t = useMemo(() => douzeMois(faits), [faits]);
  const telephone = useTelephone();
  const annee = (
    <Suspense fallback={<section className={`${styles.case} ${an.attente}`} aria-busy="true" aria-label="Ton année" />}>
      <CaseTonAnnee />
    </Suspense>
  );
  /* Rendu dans l'ordre de lecture — douze mois, la clôture du 25 au 5, la
     semaine, ton année —, et c'est cet ordre que suivent le Tab et le lecteur
     d'écran. Au bureau, deux colonnes : douze mois et la clôture à gauche, la
     semaine à droite — sous la courbe, la clôture comble la colonne la plus
     courte —, ton année en dessous, sur toute la largeur. */
  return (
    <div className={`${styles.grille} ${telephone ? '' : styles.grilleBureau}`}>
      <div className={`${styles.zDouze} ${styles.pile}`}>
        <CaseDouzeMois t={t} />
        <CaseCloture />
      </div>
      <div className={styles.zMois}><CaseSemaine /></div>
      <div className={`${styles.cellule} ${styles.zAnnee}`}>{annee}</div>
    </div>
  );
}

const LARGEUR = 520;
const HAUT = 120;

function CaseDouzeMois({ t }: { readonly t: TresorerieDouzeMois }) {
  const points = t.mois.flatMap((m, i) => (m.disponible === null ? [] : [{ i, nature: m.nature, v: Number(m.disponible) }]));
  const valeurs = points.map((p) => p.v);
  const reserve = Number(t.reserve);
  const bas = Math.min(0, reserve, ...valeurs);
  const haut = Math.max(reserve, ...valeurs, 1);
  const n = Math.max(1, t.mois.length - 1);
  const x = (i: number): number => 8 + (i / n) * (LARGEUR - 16);
  const y = (v: number): number => HAUT - 10 - ((v - bas) / Math.max(1, haut - bas)) * (HAUT - 24);
  const constates = points.filter((p) => p.nature === 'constate');
  const prevus = points.filter((p) => p.nature === 'prevu');
  const trace = (ps: typeof points): string => cheminMonotone(ps.map((p) => ({ x: x(p.i), y: y(p.v) })));
  const dernierConstate = constates[constates.length - 1];
  // Le tracé prévu part du dernier constaté : la courbe ne saute pas.
  const prevuDepuis = dernierConstate === undefined ? prevus : [dernierConstate, ...prevus];
  const tout = [...constates, ...prevus];
  const aplat = tout.length > 1
    ? `${trace(tout)} L${x(tout[tout.length - 1]?.i ?? 0)},${HAUT} L${x(tout[0]?.i ?? 0)},${HAUT} Z`
    : '';
  const iAuj = t.mois.findIndex((m) => m.mois === t.moisCourant);
  // « Aujourd'hui » se place à son jour DANS le mois : entre la fin du mois
  // dernier (constatée) et la fin de celui-ci (prévue), comme la Trésorerie.
  // Posé sur la fin du mois courant, il faisait croire que le trait plein
  // s'arrêtait un mois trop tôt.
  const jourDuMois = Number(t.aujourdhui.slice(8, 10));
  const joursDuMois = new Date(Number(t.moisCourant.slice(0, 4)), Number(t.moisCourant.slice(5, 7)), 0).getDate();
  const xAuj = iAuj < 0 ? 0 : x(iAuj - 1 + jourDuMois / joursDuMois);
  const posAuj = iAuj < 0 ? null : (xAuj / LARGEUR) * 100;
  // Le repère s'arrête à la réserve, ou plus bas si la courbe y descend autour
  // d'aujourd'hui : prolongé jusqu'au pied du graphe, il barrait l'étiquette
  // « réserve 2 470 € » au téléphone (contrôle du lot 70), sans rien montrer
  // sous la réserve qu'une courbe au-dessus n'atteint pas.
  const yAujBas = y(Math.min(reserve, dernierConstate?.v ?? reserve, prevus[0]?.v ?? reserve));
  const graduations = graduationsDe(bas, haut);
  return (
    <section className={styles.case} aria-labelledby="case-douze">
      <div className={styles.entete}>
        <h2 id="case-douze" className={styles.titre}>Ton disponible, douze mois devant</h2>
        <a className={styles.lien} href="#/tresorerie">Détail</a>
      </div>
      <p className={styles.texte}>
        {t.pointBas === null ? 'Pas de point bas sur les douze mois.' : (
          <>Point bas <Montant>{eur(t.pointBas.montant)}</Montant> en {moisSeul(t.pointBas.mois)}
            {t.versementTenable > 0 && <>, si tu te verses <Montant>{eur(t.versementTenable)}</Montant> par mois</>}.</>
        )}
        {t.foyerIncomplet !== null && <> ◇ Sans ton impôt sur le revenu, pas encore calculable.</>}
      </p>
      {/* Décorative : ses nombres sont dits au-dessus, et la Trésorerie porte
          le détail mois par mois. Une courbe sans axe ne se lit pas au lecteur
          d'écran — l'axe ci-dessous est donc dessiné pour l'œil seulement. */}
      <div className={styles.graphe} aria-hidden="true">
        <svg className={styles.courbe} viewBox={`0 0 ${LARGEUR} ${HAUT}`} preserveAspectRatio="none">
          {graduations.map((v) => (
            <line key={v} className={styles.grille3} x1="0" x2={LARGEUR} y1={y(v)} y2={y(v)} />
          ))}
          <path className={styles.aplat} d={aplat} />
          <line className={styles.reserve} x1="0" x2={LARGEUR} y1={y(reserve)} y2={y(reserve)} />
          {posAuj !== null && <line className={styles.auj} x1={xAuj} x2={xAuj} y1="0" y2={yAujBas} />}
          {constates.length > 1 && <path className={styles.constate} d={trace(constates)} />}
          {prevuDepuis.length > 1 && <path className={styles.prevu} d={trace(prevuDepuis)} />}
        </svg>
        {graduations.map((v) => (
          <span key={v} className={styles.graduation} style={{ top: `${(y(v) / HAUT) * 120}px` }}>{enK(v)}</span>
        ))}
        {posAuj !== null && <span className={styles.pastilleAuj} style={{ left: `${posAuj}%` }}>auj.</span>}
        <span className={styles.etiqReserve}>sécurité <Montant>{eur(t.reserve)}</Montant></span>
        {t.pointBas !== null && (
          <span className={styles.etiqBas}>point bas · <Montant>{eur(t.pointBas.montant)}</Montant> en {moisSeul(t.pointBas.mois)}</span>
        )}
        <div className={styles.axe} data-axe="">
          {t.mois.map((m, i) => (
            <span key={m.mois} className={i === iAuj ? styles.axeCourant : undefined}>
              {i % 3 === (iAuj < 0 ? 0 : iAuj % 3) ? MOIS_COURTS[rangDuMois(`${m.mois}-01`)] : ''}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * Le mois à clôturer, du 25 au 5 ; `null` le reste du temps.
 *
 * Du 25 à la fin du mois, le mois en cours : ses journées sont presque toutes
 * faites, ses factures se préparent. Du 1ᵉʳ au 5, le mois qui vient de finir :
 * c'est lui qui se facture et se déclare. Hors de cette fenêtre, la clôture
 * n'a rien à demander — une carte de plus sur le Pilote serait du bruit.
 */
export function moisACloturer(aujourdhui: DateISO): Mois | null {
  const jour = Number(aujourdhui.slice(8, 10));
  const courant = aujourdhui.slice(0, 7) as Mois;
  if (jour >= 25) return courant;
  if (jour <= 5) return decalerMois(courant, -1);
  return null;
}

const ETAPES_DE_CLOTURE = [
  ['journees', 'Journées'], ['comptesRendus', 'Comptes rendus'], ['factures', 'Factures'], ['declaration', 'Déclaration']
] as const;
/** Un signe et un mot, la couleur jamais seule (règle des états). */
const ETAT_DE_CLOTURE: Readonly<Record<EtatEtape, readonly [string, string]>> = {
  fait: ['✓', 'fait'], a_faire: ['◇', 'à faire'], a_venir: ['○', 'à venir'], en_retard: ['▲', 'en retard']
};

/**
 * LA CLÔTURE DU MOIS, SUR LE PILOTE, DU 25 AU 5 (lot 74, action 8 de l'audit).
 *
 * Le bon rituel était invisible : quatre étapes rangées dans un onglet
 * d'Activité, que rien ne rappelait au moment de les faire. La carte dit où
 * en est la clôture, étape par étape, et mène à l'onglet — sur le bon mois,
 * même du 1ᵉʳ au 5 (`sousRouteDeLaCloture`). Rien n'est stocké : les étapes se
 * lisent comme dans l'onglet (`clotureDuMois`), une seule règle.
 */
export function CaseCloture() {
  const faits = useFaits((e) => e.faits);
  const aujourdhui = dateDuJour();
  const m = moisACloturer(aujourdhui);
  const c = useMemo(() => (m === null ? null : clotureDuMois(faits, m, aujourdhui)), [faits, m, aujourdhui]);
  if (m === null || c === null) return null;
  const etats = ETAPES_DE_CLOTURE.map(([cle, nom]) => ({ cle, nom, etat: c[cle].etat }));
  return (
    <section className={`${styles.case} ${styles.caseCourte}`} aria-labelledby="case-cloture">
      <div className={styles.entete}>
        <h2 id="case-cloture" className={styles.titre}>Clôturer {moisLong(m)}</h2>
        <a className={styles.lien} href={`#/activite/${sousRouteDeLaCloture(m)}`}>Ouvrir</a>
      </div>
      <p className={styles.texte}>
        {c.faites === 4 ? 'Les quatre étapes sont faites.' : `${c.faites} étape${c.faites > 1 ? 's' : ''} sur 4.`}
      </p>
      <div className={styles.barre} aria-hidden="true">
        {etats.map((e) => <i key={e.cle} className={e.etat === 'fait' ? styles.fait : styles.vide} style={{ flex: 1 }} />)}
      </div>
      <ul className={styles.etapesCloture}>
        {etats.map((e) => {
          const [signe, mot] = ETAT_DE_CLOTURE[e.etat];
          return (
            <li key={e.cle} className={e.etat === 'en_retard' ? styles.etapeRetard : undefined}>
              <span aria-hidden="true">{signe} </span>{e.nom}<span className={styles.horsEcran}> : {mot}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Les gestes fréquents, sous le chiffre — au téléphone seulement
 * (`pilote-telephone.html`). Des liens, pas des boutons : une adresse se copie,
 * s'ouvre dans un autre onglet, se met en favori.
 *
 * Au bureau, « À faire » et « + Nouveau » portent les mêmes gestes ; une
 * rangée de plus au-dessus du chiffre le repousserait, et le chiffre décide.
 */
const GESTES = [
  { libelle: 'Ma journée', href: '#/activite' },
  { libelle: 'Achat en photo', href: '#/achats/photo' },
  { libelle: 'Compte rendu', href: '#/activite/compte-rendu' },
  { libelle: 'Facture du mois', href: '#/facture/nouvelle' }
] as const;

export function GestesDuTelephone() {
  return (
    <nav className={styles.gestes} aria-label="Gestes fréquents">
      {GESTES.map((g) => <a key={g.href} className={styles.geste} href={g.href}>{g.libelle}</a>)}
    </nav>
  );
}
