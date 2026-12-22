import { type ReactNode, useState } from 'react';
import type { Compte } from '../../domain/calculs/comptes';
import type { Granularite } from '../../domain/calculs/periode';
import { CATEGORIES_DEPENSE } from '../../domain/calculs/depenses.categories';
import { SANS_COMPTE, TOUS_LES_COMPTES } from '../../state/selecteurs.achats.compte';
import {
  type FiltrePoste, type PageAchats, type Poste, SANS_POSTE, TOUS_LES_POSTES, estFiltrePoste
} from '../../state/selecteurs.achats.page';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { eur, eurExact } from '../format';
import styles from './Achats.carte.module.css';

/**
 * La tête de la carte des achats (lot 102) : la période, les filtres, trois
 * chiffres et la répartition par poste. Planche `docs/design/direction/achats.html`.
 */

const MAILLES: readonly { readonly id: Granularite; readonly libelle: string; readonly court: string }[] = [
  { id: 'mois', libelle: 'Mois', court: 'Mois' },
  { id: 'trimestre', libelle: 'Trimestre', court: 'Trim.' },
  { id: 'annee', libelle: 'Année', court: 'Année' },
  { id: 'tout', libelle: 'Tout', court: 'Tout' }
];

/** Mois, trimestre, année, tout : à côté du titre, comme sur la page Factures. */
export function Mailles({ valeur, telephone, onChoisir }: {
  readonly valeur: Granularite;
  readonly telephone: boolean;
  readonly onChoisir: (g: Granularite) => void;
}) {
  return (
    <div className={styles.mailles} role="group" aria-label="Granularité de la période">
      {MAILLES.map((m) => (
        <button key={m.id} type="button" aria-pressed={valeur === m.id} aria-label={m.libelle} onClick={() => onChoisir(m.id)}>
          {telephone ? m.court : m.libelle}
        </button>
      ))}
    </div>
  );
}

export const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;

export const Trace = ({ d, taille = 18 }: { readonly d: string; readonly taille?: number }) => (
  <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.1}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
export const APPAREIL = 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7';

export interface Filtres {
  readonly compte: string;
  readonly poste: FiltrePoste;
  readonly comptes: readonly Compte[];
  /** « Non précisé » n'est offert que s'il reste des lignes sans compte. */
  readonly sansCompte: boolean;
  readonly onCompte: (compte: string) => void;
  readonly onPoste: (poste: FiltrePoste) => void;
}

export function TeteDeCarte({ page, filtres, telephone, onDecaler, onAjouter }: {
  readonly page: PageAchats;
  readonly filtres: Filtres;
  readonly telephone: boolean;
  readonly onDecaler: (pas: number) => void;
  /** Au téléphone, le bouton vit ici, sous le pouce ; au bureau, il est sur la ligne du titre. */
  readonly onAjouter: () => void;
}) {
  const [filtrer, setFiltrer] = useState(false);
  const { compte, poste, comptes } = filtres;
  const actifs: { readonly nom: string; readonly retirer: () => void }[] = [
    ...(compte === TOUS_LES_COMPTES ? []
      : [{ nom: comptes.find((c) => c.id === compte)?.libelle ?? 'Compte non précisé', retirer: () => filtres.onCompte(TOUS_LES_COMPTES) }]),
    ...(poste === TOUS_LES_POSTES ? []
      : [{ nom: nomDuPoste(poste === SANS_POSTE ? null : poste), retirer: () => filtres.onPoste(TOUS_LES_POSTES) }])
  ];
  const choix = <ChoixDesFiltres filtres={filtres} postes={page.postes} />;
  return (
    <>
      <div className={styles.tete}>
        <h2>{telephone ? 'Payés' : 'Achats payés'}</h2>
        <div className={styles.navigation}>
          {page.periode.granularite !== 'tout' && (
            <button type="button" aria-label="Période précédente" onClick={() => onDecaler(-1)}><span aria-hidden="true">‹</span></button>
          )}
          {/* Annoncée à chaque changement : sans cela, les flèches déplacent une vue
              dont on n'entend jamais l'état. */}
          <span role="status">{page.periode.granularite === 'tout' ? 'depuis le début' : page.periode.libelle}</span>
          {page.periode.granularite !== 'tout' && (
            <button type="button" aria-label="Période suivante" onClick={() => onDecaler(1)}><span aria-hidden="true">›</span></button>
          )}
        </div>
        <div className={styles.aDroite}>
          {telephone ? (
            <>
              <button type="button" className={styles.bouton} aria-label="Filtrer" aria-expanded={filtrer}
                onClick={() => setFiltrer((o) => !o)}><Trace d="M4 7h16M7 12h10M10 17h4" /></button>
              <button type="button" className={styles.bouton} aria-label="Ajouter un achat" onClick={onAjouter}>
                <Trace d={APPAREIL} />Ajouter
              </button>
            </>
          ) : choix}
        </div>
      </div>
      {telephone && filtrer && <div className={styles.filtres}>{choix}</div>}
      {/* Au téléphone, les listes sont repliées : le filtre posé doit se voir, sinon
          « 2 achats » se lit comme le total de l'année. */}
      {telephone && actifs.map((f) => (
        <button key={f.nom} type="button" className={styles.filtreActif} aria-label={`Retirer le filtre ${f.nom}`} onClick={f.retirer}>
          {f.nom}<span aria-hidden="true">✕</span>
        </button>
      ))}
    </>
  );
}

function ChoixDesFiltres({ filtres, postes }: { readonly filtres: Filtres; readonly postes: readonly Poste[] }) {
  const { compte, poste, comptes } = filtres;
  // Les postes de la période, plus celui qu'on a choisi : changer d'année ne doit
  // pas laisser une liste filtrée par un poste que le menu ne montre plus.
  const offerts = CATEGORIES_DEPENSE.filter((c) => c === poste || postes.some((p) => p.categorie === c));
  return (
    <>
      {comptes.length > 0 && (
        <select className={styles.choix} aria-label="Compte" value={compte} onChange={(e) => filtres.onCompte(e.target.value)}>
          <option value={TOUS_LES_COMPTES}>Tous les comptes</option>
          {comptes.map((c) => <option key={c.id} value={c.id}>{c.libelle}</option>)}
          {(filtres.sansCompte || compte === SANS_COMPTE) && <option value={SANS_COMPTE}>Non précisé</option>}
        </select>
      )}
      <select className={styles.choix} aria-label="Poste" value={poste}
        onChange={(e) => { if (estFiltrePoste(e.target.value)) filtres.onPoste(e.target.value); }}>
        <option value={TOUS_LES_POSTES}>Tous les postes</option>
        {offerts.map((c) => <option key={c} value={c}>{c}</option>)}
        {(poste === SANS_POSTE || postes.some((p) => p.categorie === null)) && <option value={SANS_POSTE}>Non classé</option>}
      </select>
    </>
  );
}

/** Les trois chiffres de la période : deux en franchise, où aucune TVA ne se récupère. */
export function Chiffres({ page, avecTva }: { readonly page: PageAchats; readonly avecTva: boolean }) {
  const { resume, nombre: n, sansPiece } = page;
  return (
    <dl className={styles.chiffres}>
      <Chiffre nom="Dépensé" sous={`TTC, ${pluriel(n, 'achat')}`}><Montant>{eur(resume.totalTtc)}</Montant></Chiffre>
      {avecTva && (
        <Chiffre nom="TVA récupérée" sous={<a href="#/obligations/tva">Ta TVA <span aria-hidden="true">›</span></a>}>
          <Montant>{eur(resume.tvaRecuperable)}</Montant>
        </Chiffre>
      )}
      <Chiffre
        nom="Sans pièce"
        sous={n === 0 ? 'rien à joindre' : sansPiece === 0 ? 'tout est justifié' : `sur ${pluriel(n, 'achat')}`}
        alerte={sansPiece > 0}
      >
        {sansPiece}
      </Chiffre>
    </dl>
  );
}

function Chiffre({ nom, sous, alerte = false, children }: {
  readonly nom: string; readonly sous: ReactNode; readonly alerte?: boolean; readonly children: ReactNode;
}) {
  return (
    <div>
      <dt>{nom}</dt>
      <dd className={alerte ? styles.rouge : undefined}>{children}</dd>
      <dd className={styles.sous}>{sous}</dd>
    </div>
  );
}

const nomDuPoste = (c: Poste['categorie']): string => c ?? 'Non classé';
/** Au-delà de quatre parts, une barre ne se lit plus : les petites se rangent en une seule. */
const PARTS_MAX = 4;

/** La répartition par poste, du plus gros au plus petit. Le filtre n'y change rien : on y lit le tout. */
export function Repartition({ postes, choisi }: { readonly postes: readonly Poste[]; readonly choisi: FiltrePoste }) {
  if (postes.length === 0) return null;
  const parts: { nom: string; montant: number; categorie?: Poste['categorie'] }[] = postes.length <= PARTS_MAX
    ? postes.map((p) => ({ nom: nomDuPoste(p.categorie), ...p }))
    : [
      ...postes.slice(0, PARTS_MAX - 1).map((p) => ({ nom: nomDuPoste(p.categorie), ...p })),
      {
        nom: `${postes.length - PARTS_MAX + 1} autres postes`,
        montant: postes.slice(PARTS_MAX - 1).reduce((s, p) => s + p.montant, 0)
      }
    ];
  const total = parts.reduce((s, p) => s + p.montant, 0);
  const efface = (p: (typeof parts)[number]): boolean => choisi !== TOUS_LES_POSTES
    && (p.categorie === undefined || (p.categorie ?? SANS_POSTE) !== choisi);
  return (
    <div className={styles.repartition}>
      <div className={styles.barre} aria-hidden="true">
        {parts.map((p) => <i key={p.nom} data-efface={efface(p)} style={{ flexGrow: total > 0 ? p.montant / total : 1 }} />)}
      </div>
      <ul className={styles.legende} aria-label="Dépensé par poste">
        {parts.map((p) => (
          <li key={p.nom} data-efface={efface(p)}><i aria-hidden="true" />{p.nom}<b><Montant>{eur(p.montant)}</Montant></b></li>
        ))}
      </ul>
    </div>
  );
}

/** Ce qui porte sur toute la période, sous les groupes : chaque ligne n'existe que si elle a quelque chose à dire. */
export function PiedDeCarte({ page, children }: { readonly page: PageAchats; readonly children?: ReactNode }) {
  return (
    <div className={styles.pied}>
      {page.tvaDueSansDeduction > 0 && (
        <p>
          <strong><Montant>{eurExact(page.tvaDueSansDeduction)}</Montant></strong> de TVA à autoliquider sur des achats hors de France.
          <Info libelle="Explication de l’autoliquidation">
            Sur un service acheté à un prestataire étranger, c’est l’acheteur qui déclare et paie la TVA française.
            En franchise en base, elle est due <em>et</em> non déductible&nbsp;: elle coûte réellement. Elle suppose un
            numéro de TVA intracommunautaire et une déclaration à part.
          </Info>
        </p>
      )}
      {page.tvaDueEtDeduite > 0 && (
        <p>
          <strong><Montant>{eurExact(page.tvaDueEtDeduite)}</Montant></strong> de TVA à autoliquider sur des achats hors de
          France, dus et déduits.
          <Info libelle="Explication de l’autoliquidation">
            Le prestataire étranger facture hors taxe. Tu déclares la TVA française, 20&nbsp;% du montant facturé, et
            tu la déduis sur la même déclaration&nbsp;: elle ne te coûte rien, mais elle doit y figurer.
          </Info>
        </p>
      )}
      {page.recurrentTtc > 0 && (
        <p><span aria-hidden="true">↻ </span><strong><Montant>{eur(page.recurrentTtc)}</Montant></strong> de dépenses récurrentes sur la période</p>
      )}
      {!page.banqueReliee && page.nombre > 0 && (
        <p>
          Aucun relevé bancaire importé&nbsp;: rien n’est vérifié en banque.{' '}
          <a href="#/tresorerie/releve">Importer un relevé <span aria-hidden="true">›</span></a>
        </p>
      )}
      {children}
    </div>
  );
}
