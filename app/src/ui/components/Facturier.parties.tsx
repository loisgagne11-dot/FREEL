import { Fragment, useState } from 'react';
import type { ReactNode } from 'react';
import {
  type Bilan, type ClientAuFiltre, type FiltreFactures, type Groupe, type Partie,
  AUCUN_FILTRE, SANS_MISSION, ponctualiteDe
} from '../../domain/calculs/partiesDesFactures';
import { type Periode, dansLaPeriode } from '../../domain/calculs/periode';
import { dateDuJour } from '../../state/selecteurs';
import type { Recette } from '../../state/schema';
import type { FactureDeLEcran } from '../../state/selecteurs.factures';
import { dateCourte, eur } from '../format';
import { nombreDe } from '../pluriel';
import { Montant } from './Montant';
import { type Signe, UnEtatALaFois } from './UnEtatALaFois';
import styles from './Facturier.parties.module.css';

const NOMS: Readonly<Record<Partie, string>> = {
  souci: 'Un souci', attente: 'Tu attends le paiement', regle: 'C’est réglé', brouillon: 'Brouillon', annulee: 'Annulées'
};
const COMPTEES: readonly Partie[] = ['souci', 'attente', 'regle'];
const PARTIES: readonly Partie[] = [...COMPTEES, 'brouillon', 'annulee'];
const SIGNES: Readonly<Record<Partie, Signe>> = {
  souci: 'souci', attente: 'attente', regle: 'fait', brouillon: 'neutre', annulee: 'neutre'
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
export function Indicateurs(
  { bilan: b, periode }: { readonly bilan: Bilan; readonly periode: Periode }
) {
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
          {/* Le mois et le trimestre se lisent déjà dans l'en-tête, juste au-dessus. */}
          <dt>Encaissé{periode.granularite === 'annee' && ` en ${periode.libelle}`}</dt>
          <dd><Montant>{eur(b.encaisse.total)}</Montant></dd>
          <dd className={styles.note}>HT, {b.encaisse.nombre === 0 ? 'aucune facture' : nombreDe(b.encaisse.nombre, 'facture')}</dd>
        </div>
        <div>
          <dt>À encaisser</dt>
          <dd><Montant>{eur(b.aEncaisser.total)}</Montant></dd>
          <dd className={styles.note}>
            {/* Sur une année passée, le montant est celui d'aujourd'hui : il le dit. */}
            HT, {b.enRetard.nombre > 0 ? <>dont <Montant>{eur(b.enRetard.total)}</Montant> en retard</>
              : dansLaPeriode(dateDuJour(), periode) ? 'rien en retard' : 'aujourd’hui'}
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

/** « en 2026 », « en décembre 2026 », « au T4 2026 » ; rien quand tout est montré. */
const pendant = (p: Periode): string => (p.granularite === 'tout' ? ''
  : p.granularite === 'trimestre' ? ` au ${p.libelle}` : ` en ${p.libelle.toLowerCase()}`);

/** Ce que la partie recouvre : le nombre, et ce qui la met là. */
function SousTitre(
  { groupe: g, bilan: b, periode }: { readonly groupe: Groupe; readonly bilan: Bilan; readonly periode: Periode }
) {
  const n = g.factures.length;
  if (g.partie === 'regle') {
    const { enAvance, leJourPrevu, enRetard } = ponctualiteDe(g.factures);
    const dits = ([
      [enAvance, 'en avance', styles.regle], [leJourPrevu, 'le jour prévu', styles.regle], [enRetard, 'en retard', styles.souci]
    ] as const).filter(([k]) => k > 0);
    return (
      <>
        {nombreDe(n, 'facture')} {n > 1 ? 'payées' : 'payée'}{pendant(periode)}
        {/* Du plus fréquent au plus rare : la règle de tous les détails. Une seule
            facture : sa rangée, juste dessous, le dit déjà. */}
        {n > 1 && [...dits].sort((a, b) => b[0] - a[0]).map(([k, mot, ton], i) => (
          <Fragment key={mot}>{i === 0 ? ' : ' : ', '}<b className={`${styles.ponctualite} ${ton}`}>{k} {mot}</b></Fragment>
        ))}
      </>
    );
  }
  if (g.partie === 'brouillon') return <>{nombreDe(n, 'facture')}, hors des totaux</>;
  if (g.partie === 'annulee') {
    const k = g.factures.filter((x) => x.facture.statut === 'annulee').length;
    // Zéro : la facture est d'une période plus ancienne, seul son avoir est ici.
    return <>{k === 0 ? 'avoir d’une facture plus ancienne' : `${nombreDe(k, 'facture')} et ${k > 1 ? 'leurs avoirs' : 'son avoir'}`}, hors des totaux</>;
  }
  if (g.partie === 'attente') {
    // Rangées par échéance : la première est la prochaine rentrée.
    const echeance = g.factures[0]?.facture.echeanceLe;
    const aEnvoyer = g.factures.filter((x) => x.facture.statut === 'emise').length;
    return (
      <>
        {nombreDe(n, 'facture')}, {echeance == null ? 'à venir' : `${n > 1 ? 'la prochaine ' : ''}attendue le ${dateCourte(echeance)}`}
        {aEnvoyer > 0 && <span>{aEnvoyer} pas encore {aEnvoyer > 1 ? 'envoyées' : 'envoyée'}</span>}
      </>
    );
  }
  const { enRetard: r, tvaDue: t, ecarts: e } = b;
  const seule = [r.nombre, t.nombre, e, b.sansEmission].filter((x) => x > 0).length === 1;
  const mot = (k: number): string => (seule ? nombreDe(k, 'facture') : String(k));
  return (
    <>
      {/* Le montant du retard n'est dit que s'il n'est pas déjà celui de la partie. */}
      {r.nombre > 0 && <span>{mot(r.nombre)} en retard{!seule && <>, <Montant>{eur(r.total)}</Montant></>}</span>}
      {t.nombre > 0 && (
        <>
          <span>{mot(t.nombre)} {t.nombre > 1 ? 'payées' : 'payée'} sans TVA</span>
          <span><Montant>{eur(t.total)}</Montant> de TVA à vérifier</span>
        </>
      )}
      {b.sansEmission > 0 && <span>{mot(b.sansEmission)} {b.sansEmission > 1 ? 'payées' : 'payée'} sans date d’émission</span>}
      {e > 0 && <span>{mot(e)} {e > 1 ? 'différentes' : 'différente'} du planning</span>}
    </>
  );
}

/** Les parties, une à la fois. La première qui demande quelque chose s'affiche. */
export function ListeDesParties(
  { bilan, periode, rendre }: {
    readonly bilan: Bilan<Recette>; readonly periode: Periode; readonly rendre: (x: FactureDeLEcran) => ReactNode;
  }
) {
  return (
    <UnEtatALaFois libelle="Factures par état" etats={PARTIES.filter((p) => bilan.groupes[p].factures.length > 0).map((p) => ({
      id: p, titre: NOMS[p], signe: SIGNES[p],
      montant: <><Montant>{eur(bilan.groupes[p].total)}</Montant> <small>HT</small></>,
      sous: <div className={styles.sousPartie}><SousTitre groupe={bilan.groupes[p]} bilan={bilan} periode={periode} /></div>,
      contenu: <FacturesDeLaPartie groupe={bilan.groupes[p] as Groupe<Recette>} rendre={rendre} />
    }))} />
  );
}

function FacturesDeLaPartie(
  { groupe: g, rendre }: { readonly groupe: Groupe<Recette>; readonly rendre: (x: FactureDeLEcran) => ReactNode }
) {
  const [limite, setLimite] = useState(PAR_PAGE);
  const restantes = g.factures.length - limite;
  return (
    <>
      {/* Les mots des colonnes, une fois : chaque valeur porte déjà le sien,
          qu'un lecteur d'écran lit et que le téléphone affiche. */}
      <div className={styles.colonnes} data-partie={g.partie} aria-hidden="true">
        <span /><span>Facture</span>
        {/* Réglées, elles sont rangées par paiement : sa date vient en premier. */}
        {(g.partie === 'regle' ? ['Payée', 'Émise', 'Attendue'] : ['Émise', 'Attendue', g.partie === 'annulee' ? 'Remboursée' : 'Payée'])
          .map((c) => <span key={c}>{c}</span>)}
        <span>Montant HT</span>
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
  );
}

export interface ProprietesFiltre {
  readonly choix: readonly ClientAuFiltre[];
  readonly missions: ReadonlyMap<string, string>;
  readonly filtre: FiltreFactures;
  readonly onFiltre: (f: FiltreFactures) => void;
}

export const nomMission = (id: string, missions: ReadonlyMap<string, string>): string =>
  id === SANS_MISSION ? 'Sans mission' : missions.get(id) ?? 'Mission supprimée';

/** Une seule réponse possible, « Sans mission » : elle ne distingue rien. */
export const missionsUtiles = (c: ClientAuFiltre): ClientAuFiltre['missions'] =>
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
