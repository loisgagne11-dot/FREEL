import { type ReactNode, useState } from 'react';
import type { Compte } from '../../domain/calculs/comptes';
import type { Granularite } from '../../domain/calculs/periode';
import { SANS_COMPTE, TOUS_LES_COMPTES } from '../../state/selecteurs.achats.compte';
import { type FiltrePoste, type PageAchats, SANS_POSTE, TOUS_LES_POSTES } from '../../state/selecteurs.achats.page';
import { nomDeCategorie } from '../../domain/calculs/depenses.categories';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { eur, eurExact } from '../format';
import styles from './Achats.carte.module.css';

/**
 * La tête de la carte des achats (lot 102) : la période, les filtres, les
 * chiffres (lot 135 : ce qui revient, ce qui est ponctuel). Planche
 * `docs/design/direction/achats-categories.html`.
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

export const nomDuPoste = (p: FiltrePoste | null): string =>
  (p === null || p === SANS_POSTE ? 'À classer' : p === TOUS_LES_POSTES ? 'Toutes les catégories' : nomDeCategorie(p));

export const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;

export const Trace = ({ d, taille = 18 }: { readonly d: string; readonly taille?: number }) => (
  <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.1}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
export const APPAREIL = 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7';

export interface Filtres {
  readonly compte: string;
  readonly comptes: readonly Compte[];
  /** « Non précisé » n'est offert que s'il reste des lignes sans compte. */
  readonly sansCompte: boolean;
  readonly onCompte: (compte: string) => void;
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
  const { compte, comptes } = filtres;
  const actifs: { readonly nom: string; readonly retirer: () => void }[] = [
    ...(compte === TOUS_LES_COMPTES ? []
      : [{ nom: comptes.find((c) => c.id === compte)?.libelle ?? 'Compte non précisé', retirer: () => filtres.onCompte(TOUS_LES_COMPTES) }])
  ];
  const choix = comptes.length === 0 ? null : <ChoixDuCompte filtres={filtres} />;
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
              {choix !== null && (
                <button type="button" className={styles.bouton} aria-label="Filtrer" aria-expanded={filtrer}
                  onClick={() => setFiltrer((o) => !o)}><Trace d="M4 7h16M7 12h10M10 17h4" /></button>
              )}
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

function ChoixDuCompte({ filtres: { compte, comptes, sansCompte, onCompte } }: { readonly filtres: Filtres }) {
  return (
    <select className={styles.choix} aria-label="Compte" value={compte} onChange={(e) => onCompte(e.target.value)}>
      <option value={TOUS_LES_COMPTES}>Tous les comptes</option>
      {comptes.map((c) => <option key={c.id} value={c.id}>{c.libelle}</option>)}
      {(sansCompte || compte === SANS_COMPTE) && <option value={SANS_COMPTE}>Non précisé</option>}
    </select>
  );
}

/** Les chiffres de la période ; en franchise, sans la TVA, qui ne se récupère pas. */
export function Chiffres({ page, avecTva, telephone }: { readonly telephone: boolean; readonly page: PageAchats; readonly avecTva: boolean }) {
  const { resume, nombre: n, sansPiece, recurrentTtc, nombreRecurrents } = page;
  const parMois = page.reviennent.reduce((s, r) => s + r.parAn, 0) / 12;
  return (
    <dl className={styles.chiffres}>
      <Chiffre nom="Dépensé" sous={`TTC, ${pluriel(n, 'achat')}`}><Montant>{eur(resume.totalTtc)}</Montant></Chiffre>
      <Chiffre nom="Ce qui revient" couleur="revient" sous={parMois > 0 ? <><Montant>{eur(parMois)}</Montant>{telephone ? ' par mois' : ' par mois en ce moment'}</> : 'rien en ce moment'}>
        <Montant>{eur(recurrentTtc)}</Montant>
      </Chiffre>
      <Chiffre nom="Ponctuel" couleur="ponctuel" sous={pluriel(n - nombreRecurrents, 'achat')}>
        <Montant>{eur(resume.totalTtc - recurrentTtc)}</Montant>
      </Chiffre>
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

function Chiffre({ nom, sous, alerte = false, couleur, children }: {
  readonly couleur?: 'revient' | 'ponctuel';
  readonly nom: string; readonly sous: ReactNode; readonly alerte?: boolean; readonly children: ReactNode;
}) {
  return (
    <div>
      <dt>{couleur !== undefined && <i className={styles.puce} data-part={couleur} aria-hidden="true" />}{nom}</dt>
      <dd className={alerte ? styles.rouge : undefined}>{children}</dd>
      <dd className={styles.sous}>{sous}</dd>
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
