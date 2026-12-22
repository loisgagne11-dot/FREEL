import { Fragment, useState } from 'react';
import type { ReactNode } from 'react';
import {
  type Bilan, type ClientAuFiltre, type FiltreFactures, type Groupe, type Partie,
  AUCUN_FILTRE, SANS_MISSION
} from '../../domain/calculs/partiesDesFactures';
import type { Euros } from '../../domain/types';
import { euros } from '../../domain/types';
import type { Recette } from '../../state/schema';
import type { FactureDeLEcran } from '../../state/selecteurs.factures';
import { eur } from '../format';
import { nombreDe } from '../pluriel';
import { Chevron } from './Facturier.rangee';
import { Montant } from './Montant';
import styles from './Facturier.parties.module.css';

const NOMS: Readonly<Record<Partie, string>> = {
  souci: 'Un souci', attente: 'Tu attends le paiement', regle: 'C’est réglé', brouillon: 'Brouillon', annulee: 'Annulées'
};
const COMPTEES: readonly Partie[] = ['souci', 'attente', 'regle'];
const PARTIES: readonly Partie[] = [...COMPTEES, 'brouillon', 'annulee'];
const TONS: Readonly<Record<Partie, string | undefined>> = {
  souci: styles.souci, attente: styles.attente, regle: styles.regle, brouillon: styles.neutre, annulee: styles.neutre
};
const FONDS: Readonly<Partial<Record<Partie, string | undefined>>> = {
  souci: styles.fondSouci, attente: styles.fondAttente, regle: styles.fondRegle
};

/**
 * Combien de rangées on rend d'un coup, par partie.
 *
 * Trois ans d'activité font plus de quatre cents factures. Les rendre toutes
 * produisait sept mille nœuds et près de neuf cents millisecondes avant
 * l'affichage (`verifier:vitesse`). Les TOTAUX, eux, portent sur l'ensemble :
 * un « reste à rentrer » des seules rangées affichées serait faux, et faux dans
 * le sens rassurant.
 */
const PAR_PAGE = 50;

/** La barre des trois parties, et les trois nombres qui la lisent. */
export function Indicateurs({ bilan: b, info }: { readonly bilan: Bilan; readonly info: ReactNode }) {
  const reste = euros(b.facture - b.paye);
  return (
    <>
      {/* Décorative : chaque part est dite, nommée et chiffrée, par sa partie. */}
      <div className={styles.barre} aria-hidden="true">
        {COMPTEES.filter((p) => b.groupes[p].total > 0).map((p) => (
          <span key={p} className={FONDS[p]} style={{ flexGrow: b.groupes[p].total }} />
        ))}
      </div>
      <dl className={styles.indicateurs}>
        <div>
          <dt>Facturé {info}</dt>
          <dd><Montant>{eur(b.facture)}</Montant></dd>
          <dd className={styles.note}>HT, {nombreDe(b.nombre, 'facture')}</dd>
        </div>
        <div>
          <dt>Payé</dt>
          <dd><Montant>{eur(b.paye)}</Montant></dd>
          <dd className={styles.note}>
            {b.taux === null ? 'rien de facturé' : `${Math.round(b.taux * 100)} %`}
            {/* Sans retard, le reste EST la partie « Tu attends le paiement » :
                l'écrire ici redirait son montant. */}
            {b.enRetard.nombre > 0 && <>, reste <Montant>{eur(reste)}</Montant></>}
          </dd>
        </div>
        <div>
          <dt>Payé en</dt>
          <dd>{b.delai === null ? '—' : nombreDe(b.delai, 'jour')}</dd>
          <dd className={styles.note}>
            {b.delai === null ? 'aucun paiement daté'
              // La moyenne n'apprend qu'une chose, et seulement quand elle
              // s'écarte de la médiane : un dossier traîne.
              : b.delaiQuiTraine === null ? 'délai habituel' : `${b.delaiQuiTraine} j de moyenne, un dossier traîne`}
          </dd>
        </div>
      </dl>
    </>
  );
}

/** Ce que la partie recouvre : le nombre, et ce qui la met là. */
function SousTitre({ groupe: g, bilan: b }: { readonly groupe: Groupe; readonly bilan: Bilan }) {
  const n = g.factures.length;
  if (g.partie === 'regle') return <>{nombreDe(n, 'facture')}</>;
  if (g.partie === 'brouillon') return <>{nombreDe(n, 'facture')}, hors du total facturé</>;
  if (g.partie === 'annulee') {
    const k = g.factures.filter((x) => x.facture.statut === 'annulee').length;
    // Zéro : la facture est d'une période plus ancienne, seul son avoir est ici.
    return <>{k === 0 ? 'avoir d’une facture plus ancienne' : `${nombreDe(k, 'facture')} et ${k > 1 ? 'leurs avoirs' : 'son avoir'}`}, hors du total facturé</>;
  }
  if (g.partie === 'attente') {
    const aEnvoyer = g.factures.filter((x) => x.facture.statut === 'emise').length;
    return (
      <>
        {nombreDe(n, 'facture')}, {b.enRetard.nombre === 0 ? 'rien en retard' : 'à venir'}
        {aEnvoyer > 0 && <span>{aEnvoyer} pas encore {aEnvoyer > 1 ? 'envoyées' : 'envoyée'}</span>}
      </>
    );
  }
  const { enRetard: r, tvaDue: t, ecarts: e } = b;
  const seule = [r.nombre, t.nombre, e].filter((x) => x > 0).length === 1;
  const mot = (k: number): string => (seule ? nombreDe(k, 'facture') : String(k));
  return (
    <>
      {/* Le montant du retard n'est dit que s'il n'est pas déjà celui de la partie. */}
      {r.nombre > 0 && <span>{mot(r.nombre)} en retard{!seule && <>, <Montant>{eur(r.total)}</Montant></>}</span>}
      {t.nombre > 0 && (
        <>
          <span>{mot(t.nombre)} {t.nombre > 1 ? 'payées' : 'payée'} sans TVA</span>
          <span><Montant>{eur(t.total)}</Montant> à ta charge</span>
        </>
      )}
      {e > 0 && <span>{mot(e)} {e > 1 ? 'différentes' : 'différente'} du planning</span>}
    </>
  );
}

/** Les parties, pliables. La première qui demande quelque chose est ouverte. */
export function ListeDesParties(
  { bilan, filtre, rendre }: {
    readonly bilan: Bilan<Recette>;
    readonly filtre: boolean;
    readonly rendre: (x: FactureDeLEcran) => ReactNode;
  }
) {
  const presentes = PARTIES.filter((p) => bilan.groupes[p].factures.length > 0);
  // Filtrée, la liste est courte et choisie : tout s'ouvre, sauf ce qui est annulé.
  const ouverteDAbord = (p: Partie): boolean => (filtre ? p !== 'annulee' : p === presentes[0]);
  const [choix, setChoix] = useState<Readonly<Partial<Record<Partie, boolean>>>>({});
  return (
    <>
      {presentes.map((p) => {
        const ouverte = choix[p] ?? ouverteDAbord(p);
        return (
          <PartieDesFactures key={p} groupe={bilan.groupes[p] as Groupe<Recette>} bilan={bilan} ouverte={ouverte}
            onBascule={() => setChoix((c) => ({ ...c, [p]: !ouverte }))} rendre={rendre} />
        );
      })}
    </>
  );
}

function PartieDesFactures(
  { groupe: g, bilan, ouverte, onBascule, rendre }: {
    readonly groupe: Groupe<Recette>; readonly bilan: Bilan<Recette>; readonly ouverte: boolean;
    readonly onBascule: () => void; readonly rendre: (x: FactureDeLEcran) => ReactNode;
  }
) {
  const [limite, setLimite] = useState(PAR_PAGE);
  const restantes = g.factures.length - limite;
  return (
    <section className={styles.partie} aria-label={NOMS[g.partie]}>
      <h3 className={styles.enTetePartie}>
        <button type="button" className={TONS[g.partie]} aria-expanded={ouverte} onClick={onBascule}>
          <span className={styles.nomPartie}>{NOMS[g.partie]}</span>
          <span className={styles.sousPartie}><SousTitre groupe={g} bilan={bilan} /></span>
          <span className={styles.totalPartie}><Montant>{eur(g.total)}</Montant></span>
          <Chevron />
        </button>
      </h3>
      {ouverte && (
        <>
          {/* Les mots des colonnes, une fois : chaque valeur porte déjà le sien,
              qu'un lecteur d'écran lit et que le téléphone affiche. */}
          <div className={styles.colonnes} aria-hidden="true">
            <span /><span>Facture</span><span>Émise</span><span>Attendue</span>
            <span>{g.partie === 'annulee' ? 'Remboursée' : 'Payée'}</span><span>Montant HT</span>
          </div>
          <ul className={styles.rangees}>
            {g.factures.slice(0, limite).map((x) => <Fragment key={x.facture.recette.id}>{rendre(x as FactureDeLEcran)}</Fragment>)}
          </ul>
          {restantes > 0 && (
            <button type="button" className={styles.autre} onClick={() => setLimite((n) => n + PAR_PAGE)}>
              Voir {nombreDe(Math.min(restantes, PAR_PAGE), 'facture')} de plus
              {' '}({restantes} restante{restantes > 1 ? 's' : ''})
            </button>
          )}
        </>
      )}
    </section>
  );
}

interface ProprietesFiltre {
  readonly choix: readonly ClientAuFiltre[];
  readonly missions: ReadonlyMap<string, string>;
  readonly filtre: FiltreFactures;
  readonly onFiltre: (f: FiltreFactures) => void;
}

const nomMission = (id: string, missions: ReadonlyMap<string, string>): string =>
  id === SANS_MISSION ? 'Sans mission' : missions.get(id) ?? 'Mission supprimée';

/** Une seule réponse possible, « Sans mission » : elle ne distingue rien. */
const missionsUtiles = (c: ClientAuFiltre): ClientAuFiltre['missions'] =>
  (c.missions.length === 1 && c.missions[0]?.id === SANS_MISSION ? [] : c.missions);

/** Le filtre au bureau : deux listes, la seconde suivant la première. */
export function FiltreBureau({ choix, missions, filtre, onFiltre }: ProprietesFiltre) {
  const clients = filtre.client === null ? choix : choix.filter((c) => c.cle === filtre.client);
  const ids = new Map<string, number>();
  for (const c of clients) for (const m of missionsUtiles(c)) ids.set(m.id, (ids.get(m.id) ?? 0) + m.montant);
  const triees = [...ids].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  // Un choix venu d'une adresse, ou d'une autre période, reste affiché.
  const clientInconnu = filtre.client !== null && !choix.some((c) => c.cle === filtre.client);
  return (
    <div className={styles.listes}>
      <select aria-label="Filtrer par client" value={filtre.client ?? ''} data-actif={filtre.client !== null ? '' : undefined}
        onChange={(e) => onFiltre({ client: e.target.value === '' ? null : e.target.value, mission: null })}>
        <option value="">Tous les clients</option>
        {clientInconnu && <option value={filtre.client ?? ''}>{filtre.client}</option>}
        {choix.map((c) => <option key={c.cle} value={c.cle}>{c.nom}</option>)}
      </select>
      {(triees.length > 0 || filtre.mission !== null) && (
        <select aria-label="Filtrer par mission" value={filtre.mission ?? ''} data-actif={filtre.mission !== null ? '' : undefined}
          onChange={(e) => onFiltre({ ...filtre, mission: e.target.value === '' ? null : e.target.value })}>
          <option value="">Toutes les missions</option>
          {filtre.mission !== null && !triees.includes(filtre.mission)
            && <option value={filtre.mission}>{nomMission(filtre.mission, missions)}</option>}
          {triees.map((id) => <option key={id} value={id}>{nomMission(id, missions)}</option>)}
        </select>
      )}
    </div>
  );
}

/** Le bouton du téléphone : une icône, la liste s'ouvre dessous dans la page. */
export function BoutonFiltre({ ouvert, onBascule }: { readonly ouvert: boolean; readonly onBascule: () => void }) {
  return (
    <button type="button" className={styles.boutonFiltre} aria-label="Choisir un client ou une mission" aria-expanded={ouvert}
      onClick={onBascule}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
        strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4" /></svg>
    </button>
  );
}

/** Les choix au téléphone : chaque client et ses missions, avec leur montant. */
export function PanneauFiltre({ choix, missions, filtre, onFiltre, total }: ProprietesFiltre & { readonly total: Euros }) {
  const ligne = (nom: string, montant: number, f: FiltreFactures, sous = false): ReactNode => {
    const actif = f.client === filtre.client && f.mission === filtre.mission;
    return (
      <li key={`${f.client ?? ''}·${f.mission ?? ''}`}>
        <button type="button" className={sous ? styles.sousChoix : undefined} aria-pressed={actif} onClick={() => onFiltre(f)}>
          <span>{nom}{actif && <span aria-hidden="true"> ✓</span>}</span>
          <Montant>{eur(montant)}</Montant>
        </button>
      </li>
    );
  };
  return (
    <ul className={styles.panneauFiltre} aria-label="Clients et missions">
      {ligne('Tous les clients', total, AUCUN_FILTRE)}
      {choix.flatMap((c) => [
        ligne(c.nom, c.montant, { client: c.cle, mission: null }),
        ...missionsUtiles(c).map((m) => ligne(nomMission(m.id, missions), m.montant, { client: c.cle, mission: m.id }, true))
      ])}
    </ul>
  );
}

/** Le filtre en cours au téléphone, et de quoi le retirer. */
export function FiltreEnCours({ choix, missions, filtre, onFiltre }: ProprietesFiltre) {
  const client = choix.find((c) => c.cle === filtre.client)?.nom ?? filtre.client;
  const mission = filtre.mission === null ? null : nomMission(filtre.mission, missions);
  return (
    <button type="button" className={styles.enCours} onClick={() => onFiltre(AUCUN_FILTRE)}>
      <span>{[client, mission].filter((n) => n !== null).join(', ')}</span>
      <span aria-hidden="true">✕</span>
      <span className={styles.horsEcran}>Retirer le filtre</span>
    </button>
  );
}
