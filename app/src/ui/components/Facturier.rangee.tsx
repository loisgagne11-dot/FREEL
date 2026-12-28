import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { type RecetteSuivie, montantsDeLaFacture } from '../../domain/calculs/facturier';
import { type EcartAvecLePlanning, cleDuNom } from '../../domain/calculs/lignesFacturation';
import { emiseParFreel } from '../../domain/calculs/emission';
import { ecartDePaiement, horsTaxesDe, sansEmission } from '../../domain/calculs/partiesDesFactures';
import { partsDe } from '../../domain/calculs/tvaEnDedans';
import type { TvaNonDue } from '../../domain/calculs/tvaNonDue';
import { joursEntre } from '../../domain/dates';
import type { DateISO, Mois } from '../../domain/types';
import { dateDuJour } from '../../state/selecteurs';
import type { FactureDeLEcran } from '../../state/selecteurs.factures';
import { sousRouteDuPlanning } from '../adressePlanning';
import { eur, eurExact, formaterJours, moisLong } from '../format';
import { nombreDe } from '../pluriel';
import { ConfirmationSurPlace } from './ConfirmationSurPlace';
import { ConsequenceAvoir } from './ConsequenceAvoir';
import { Montant } from './Montant';
import styles from './Facturier.parties.module.css';

/** Ce que la rangée sait faire de sa facture. Absent : le geste ne s'offre pas. */
export interface GestesDeFacture {
  readonly encaisser: () => void;
  readonly annuler: () => void;
  readonly jeter: () => void;
  readonly relancer: () => void;
  readonly envoyer: () => void;
  readonly justifier: () => void;
  readonly payerLaTva: () => void;
  /** Donner la date d'émission d'une facture payée qui n'en a pas. */
  readonly dater: () => void;
  readonly defaireLaTva: () => void;
  readonly revenirSurLaTva: () => void;
  readonly revoir?: (() => void) | undefined;
  readonly reprendre?: (() => void) | undefined;
  readonly ouvrirPiece?: (() => void) | undefined;
  readonly corriger?: (() => void) | undefined;
  /** Une seconde facture pour le mois : seulement avec un autre logiciel. */
  readonly completer?: (() => void) | undefined;
}

/** « 30 sept. », et l'année seulement quand ce n'est pas celle du mois affiché à gauche. */
function jourCourt(d: DateISO | null, annee: string): string {
  if (d === null) return '—';
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric', month: 'short', ...(d.slice(0, 4) === annee ? {} : { year: 'numeric' as const })
  }).format(new Date(`${d}T00:00:00`));
}

const moisSeul = (m: Mois, forme: 'short' | 'long'): string =>
  new Intl.DateTimeFormat('fr-FR', { month: forme, timeZone: 'UTC' }).format(new Date(`${m}-01T00:00:00Z`));

/** Au centime quand l'un des trois nombres en a : « 4 200 €, 0 € de plus » dirait qu'il n'y a rien. */
const formateurDe = (e: EcartAvecLePlanning): (n: number) => string =>
  [e.facture, e.planning, e.montant].every((n) => Number.isInteger(Math.round(n * 100) / 100)) ? eur : eurExact;

/**
 * Le nom de la rangée : la mission, sans le mois déjà écrit à gauche.
 *
 * « Conseil — septembre 2026 » à côté de « sept. 2026 » se lisait deux fois.
 * Avec un autre logiciel, le nom que FREEL donne à la ligne passe devant le
 * libellé recopié : une reprise s'appelle « Prestation ».
 */
function nomDe(x: FactureDeLEcran, missions: ReadonlyMap<string, string>, parMission: boolean): string {
  const r = x.facture.recette;
  if (parMission && x.missions.length > 0) return x.missions.map((m) => missions.get(m) ?? '').join(', ');
  const suffixe = x.mois === null ? '' : ` — ${moisLong(x.mois)}`;
  const nom = suffixe !== '' && r.libelle.endsWith(suffixe) ? r.libelle.slice(0, -suffixe.length) : r.libelle;
  return nom || 'Sans désignation';
}

type Ton = 'souci' | 'attente' | 'regle' | 'neutre';

/** L'état en mots, et s'il se dit aussi au bureau, où les colonnes portent déjà les dates. */
interface EtatDit { readonly ton: Ton; readonly texte: ReactNode; readonly partout: boolean; readonly point?: boolean }

function etatDe(x: FactureDeLEcran, annee: string, liee: string | null): EtatDit {
  const { recette: r, statut, echeanceLe, joursDeRetard } = x.facture;
  if (sansEmission(r)) return { ton: 'souci', texte: 'payée, sans date d’émission', partout: true };
  if (statut === 'brouillon') return { ton: 'neutre', texte: 'pas encore émise', partout: false };
  if (statut === 'annulation') return { ton: 'neutre', texte: `avoir de la facture ${liee ?? 'annulée'}`, partout: true };
  if (statut === 'annulee') return { ton: 'neutre', texte: `annulée par ${liee === null ? 'un avoir' : `l’avoir ${liee}`}`, partout: true };
  if (statut === 'en_retard') {
    // Jamais partie, elle ressemblait trait pour trait à une facture envoyée :
    // on relançait un client qui n'avait rien reçu.
    return {
      ton: 'souci', partout: true,
      texte: `${nombreDe(joursDeRetard, 'jour')} de retard${r.envoyeeLe == null ? ', jamais marquée envoyée' : ''}`
    };
  }
  if (x.tvaDue !== null) {
    return { ton: 'souci', partout: true, texte: <><Montant>{eur(x.tvaDue)}</Montant> de TVA à vérifier</> };
  }
  if (x.ecart !== null && x.ecart.montant !== 0) return { ton: 'souci', partout: true, texte: <EcartDit ecart={x.ecart} /> };
  if (statut === 'encaissee') {
    const ecart = ecartDePaiement(x.facture);
    return {
      ton: ecart === null ? 'regle' : tonDuPaiement(ecart), partout: r.tvaEnDedans != null, point: ecart !== null,
      texte: (
        <>
          payée le {jourCourt(r.encaisseeLe, annee)}
          {ecart !== null && <span className={styles.telephone}>, <span className={styles.ponctualite}>{motDuPaiement(ecart)}</span></span>}
          {r.tvaEnDedans != null && ', TVA à ta charge fixée'}
        </>
      )
    };
  }
  if (statut === 'emise') return { ton: 'attente', texte: 'pas encore envoyée', partout: true };
  return { ton: 'attente', texte: `attendue le ${jourCourt(echeanceLe, annee)}, ${dansCombien(echeanceLe)}`, partout: false };
}

/** L'ambre se confondait avec le vert sur une ligne de texte : payée en retard se dit en rouge. */
const tonDuPaiement = (ecart: number): Ton => (ecart > 0 ? 'souci' : 'regle');

const motDuPaiement = (ecart: number): string => (ecart === 0 ? 'le jour prévu'
  : `${nombreDe(Math.abs(ecart), 'jour')} en ${ecart < 0 ? 'avance' : 'retard'}`);

function dansCombien(echeance: DateISO | null): string {
  if (echeance === null) return 'sans échéance';
  const n = joursEntre(dateDuJour(), echeance);
  return n <= 0 ? 'aujourd’hui' : `dans ${nombreDe(n, 'jour')}`;
}

/** « 1 200 € de moins que le planning, soit 2 j » : le signe porte le conseil, il se dit en mots. */
function EcartDit({ ecart }: { readonly ecart: EcartAvecLePlanning }) {
  return (
    <>
      <Montant>{formateurDe(ecart)(Math.abs(ecart.montant))}</Montant>
      {' '}de {ecart.montant > 0 ? 'plus' : 'moins'} que le planning
      {ecart.enJours !== null
        && `, soit ${ecart.enJours.exact ? '' : 'environ '}${formaterJours(Math.abs(ecart.enJours.jours))}\u00a0j`}
    </>
  );
}

/**
 * La rangée d'une facture.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE SEULE RANGÉE POUR LES DEUX FORMATS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Au bureau, tout est en colonnes. Au téléphone, trois lignes — le mois et le
 * montant, la mission et le client, l'état —, et le reste au toucher : sept
 * informations dans 358 px ne se lisaient pas. C'est la feuille de style qui
 * range, jamais deux arbres : une date corrigée d'un côté et pas de l'autre
 * serait un défaut qu'aucune capture ne montre.
 *
 * Un geste visible, celui que l'état appelle (lot 55) ; les autres au clic.
 */
export function RangeeFacture(
  { x, missions, gestes, avecAnnee, liee, parMission }: {
    readonly x: FactureDeLEcran;
    readonly missions: ReadonlyMap<string, string>;
    readonly gestes: GestesDeFacture;
    /** Au téléphone, l'année du mois : quand la période ne la dit pas déjà. */
    readonly avecAnnee: boolean;
    /** Le numéro de l'avoir d'une facture annulée, ou de la facture d'un avoir. */
    readonly liee: string | null;
    /** Avec un autre logiciel : la rangée prend le nom de la mission. */
    readonly parMission: boolean;
  }
) {
  const { recette: r, statut, echeanceLe } = x.facture;
  const [ouverte, setOuverte] = useState(false);
  const idDetail = useId();
  const annee = x.mois?.slice(0, 4) ?? dateDuJour().slice(0, 4);
  const etat = etatDe(x, annee, liee);
  const numero = r.numero || 'sans numéro';
  const brouillon = x.partie === 'brouillon';
  const enAttente = statut === 'emise' || statut === 'envoyee';
  const aPayer = enAttente || statut === 'en_retard';

  const ecartPaye = ecartDePaiement(x.facture);
  const payee = (
    <Champ libelle={statut === 'annulation' ? 'Remboursée le' : 'Payée le'} vide={r.encaisseeLe === null && !aPayer}>
      {r.encaisseeLe !== null ? jourCourt(r.encaisseeLe, annee) : aPayer ? 'pas encore' : '—'}
      {ecartPaye !== null && (
        /* Réglée, la rangée le dit déjà au téléphone, juste au-dessus. */
        <span className={`${styles.sous} ${x.partie === 'regle' ? styles.bureau : ''} ${styles.ponctualite} ${styles.point} ${styles[tonDuPaiement(ecartPaye)]}`}>
          {motDuPaiement(ecartPaye)}
        </span>
      )}
    </Champ>
  );

  return (
    <li className={styles.rangee} data-partie={x.partie} data-ouverte={ouverte ? '' : undefined}>
      <span className={styles.mois}>
        {x.mois === null ? 'Sans mois' : (
          <>
            <span className={styles.bureau}>{moisSeul(x.mois, 'short')}</span>
            <span className={styles.telephone}>{moisSeul(x.mois, 'long')}</span>
            <span className={`${styles.annee} ${avecAnnee ? '' : styles.bureau}`}>{' '}{annee}</span>
          </>
        )}
      </span>

      <div className={styles.qui}>
        <span className={styles.nom}>
          <b>{nomDe(x, missions, parMission)}</b>
          <span className={styles.virgule}>, </span>
          <span className={styles.client}>{r.clientNom || 'Client non renseigné'}</span>
        </span>
        <Champ libelle="Numéro" classe={styles.numero}>
          {r.numero === '' ? 'sans numéro' : <><span className={styles.bureau}>n° </span>{r.numero}</>}
        </Champ>
        <span className={`${styles.etat} ${styles[etat.ton]} ${etat.partout ? '' : styles.telephone} ${etat.point === true ? styles.point : ''}`}>{etat.texte}</span>
      </div>

      {x.partie === 'regle' && payee}
      <Champ libelle="Émise le" vide={r.emiseLe === null}>{jourCourt(r.emiseLe, annee)}</Champ>
      <Champ libelle="Attendue le" vide={brouillon || echeanceLe === null}>
        {brouillon ? '—' : jourCourt(echeanceLe, annee)}
        {enAttente && <span className={`${styles.sous} ${styles.bureau} ${styles.ponctualite} ${styles.attente}`}>{dansCombien(echeanceLe)}</span>}
      </Champ>
      {x.partie !== 'regle' && payee}

      <div className={styles.montants}>
        <span className={styles.montant}><Montant>{eur(horsTaxesDe(r))}</Montant><span className={styles.horsEcran}> hors taxes</span></span>
        <AutreMontant recette={r} />
      </div>

      <GestePrincipal x={x} gestes={gestes} classe={styles.geste} />

      <button type="button" className={styles.plus} aria-expanded={ouverte} aria-controls={idDetail}
        aria-label={`${ouverte ? 'Masquer' : 'Voir'} le détail de la facture ${numero}`}
        onClick={() => setOuverte((o) => !o)}>
        <Chevron />
      </button>

      {ouverte && (
        <div id={idDetail} className={styles.detail}>
          <Complement x={x} missions={missions} annee={annee} />
          <div className={styles.gestes}><AutresGestes x={x} gestes={gestes} /></div>
        </div>
      )}
    </li>
  );
}

export const Chevron = () => (
  <svg className={styles.chevron} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
);

/** Une colonne au bureau, une ligne « libellé, valeur » au téléphone. */
function Champ(
  { libelle, vide = false, classe = '', children }: {
    readonly libelle: string; readonly vide?: boolean; readonly classe?: string | undefined; readonly children: ReactNode;
  }
) {
  return (
    <span className={`${styles.champ} ${classe}`} {...(vide ? { 'data-vide': '' } : {})}>
      <span className={styles.libelle}>{libelle} </span>
      <span className={styles.valeur}>{children}</span>
    </span>
  );
}

/**
 * Sous le hors-taxes, ce que le client vire : le TTC, à comparer au relevé.
 *
 * « Sans TVA » et « TTC inconnu » ne se confondent pas : la TVA d'une facture
 * d'avant le schéma 9 n'est pas nulle, elle n'est pas connue.
 */
function AutreMontant({ recette: r }: { readonly recette: RecetteSuivie }) {
  if (r.tvaEnDedans != null) return <Champ libelle="Reçu" classe={styles.ttc}><span className={styles.bureau}>reçu </span><Montant>{eur(r.montant)}</Montant></Champ>;
  const m = montantsDeLaFacture(r);
  return (
    <Champ libelle="Montant TTC" classe={styles.ttc}>
      {m.ttc === null ? <><span className={styles.bureau}>TTC </span>inconnu</>
        : m.sansTva ? 'sans TVA'
          : <><Montant>{eur(m.ttc)}</Montant><span className={styles.bureau}> TTC</span></>}
    </Champ>
  );
}

function GestePrincipal(
  { x, gestes: g, classe }: { readonly x: FactureDeLEcran; readonly gestes: GestesDeFacture; readonly classe: string | undefined }
) {
  const { statut } = x.facture;
  const [libelle, faire] = sansEmission(x.facture.recette) ? ['Ajouter la date', g.dater] as const
    : statut === 'brouillon' ? ['Reprendre le brouillon', g.reprendre] as const
    // « Émise » n'est pas partie : la marquer envoyée précède le paiement.
    : statut === 'emise' ? ['Marquer envoyée', g.envoyer] as const
      : statut === 'envoyee' ? ['Noter le paiement', g.encaisser] as const
        : statut === 'en_retard' ? ['Relancer', g.relancer] as const
          : x.tvaDue !== null ? ['Vérifier la TVA', g.payerLaTva] as const
            : x.partie === 'souci' ? ['Corriger la facture', g.corriger] as const
              : ['', undefined] as const;
  if (faire === undefined) return null;
  return <button type="button" className={classe} onClick={faire}>{libelle}</button>;
}

/** Ce que les colonnes ne disent pas : l'envoi, la TVA fixée, la mission, le planning. */
function Complement(
  { x, missions, annee }: {
    readonly x: FactureDeLEcran; readonly missions: ReadonlyMap<string, string>; readonly annee: string;
  }
) {
  const { recette: r, statut } = x.facture;
  const parts = r.tvaEnDedans != null ? partsDe(r) : null;
  const noms = x.missions.map((m) => missions.get(m) ?? '').filter((n) => n !== '');
  const ligne = x.lignes[0];
  const ailleurs = !emiseParFreel(r);
  // Le payeur d'une ligne n'est pas toujours celui dont la facture porte le nom :
  // une reprise au nom du client final, sur la ligne de l'intermédiaire qui paie.
  const payeur = ligne !== undefined && cleDuNom(ligne.payeur) !== cleDuNom(r.clientNom) ? ligne.payeur : null;
  const chez = [...new Set(x.lignes.flatMap((l) => l.entites))]
    .filter((e) => e !== '' && cleDuNom(e) !== cleDuNom(r.clientNom));
  const somme = x.ecart === null ? eur : formateurDe(x.ecart);
  return (
    <div className={styles.complement}>
      {statut !== 'brouillon' && statut !== 'annulation' && (
        <Champ libelle="Envoyée le">{r.envoyeeLe == null ? 'pas noté' : jourCourt(r.envoyeeLe, annee)}</Champ>
      )}
      {parts !== null && r.tvaEnDedans != null && (
        <Champ libelle="Dont TVA à ta charge">
          <Montant>{eurExact(parts.tva ?? 0)}</Montant>, fixée le {jourCourt(r.tvaEnDedans.le, annee)}
        </Champ>
      )}
      {r.tvaNonDue != null && <Champ libelle="TVA non due">{raisonDite(r.tvaNonDue, annee)}</Champ>}
      {statut !== 'annulation' && (statut !== 'brouillon' || noms.length > 0) && (
        <Champ libelle="Mission">{noms.length === 0 ? 'aucune ne la reconnaît' : noms.join(', ')}</Champ>
      )}
      {chez.length > 0 && <Champ libelle="Chez">{chez.join(', ')}</Champ>}
      {payeur !== null && <Champ libelle="Client facturé">{payeur}</Champ>}
      {ailleurs && ligne !== undefined && x.ecart !== null && (
        <Champ libelle="Au planning">
          <Montant>{somme(x.ecart.planning)}</Montant>, {formaterJours(ligne.jours)} j
          {/* Une facture pour deux missions se compare à leurs deux plannings. */}
          {x.ecart.lignes > 1 && `, pour ${x.ecart.lignes} missions`}
        </Champ>
      )}
      {ailleurs && <Champ libelle="Document">émis dans ton logiciel</Champ>}
    </div>
  );
}

const raisonDite = (n: TvaNonDue, annee: string): string => (n.raison === 'mois' ? `travail de ${moisLong(n.mois).toLowerCase()}`
  : n.raison === 'acheve' ? `travail terminé le ${jourCourt(n.acheveLe, annee)}` : `activité exonérée, ${n.texte}`);

function AutresGestes({ x, gestes: g }: { readonly x: FactureDeLEcran; readonly gestes: GestesDeFacture }) {
  const { recette: r, statut } = x.facture;
  const designation = `${r.numero || 'sans numéro'}, ${r.clientNom || 'client non renseigné'}`;
  const ailleurs = !emiseParFreel(r);
  const enEcart = x.ecart !== null && x.ecart.montant !== 0;
  const vivante = statut === 'emise' || statut === 'envoyee' || statut === 'en_retard' || statut === 'encaissee';
  const geste = (libelle: string, faire: (() => void) | undefined): ReactNode => (faire === undefined ? null
    : <button type="button" className={styles.autre} onClick={faire}>{libelle}</button>);
  return (
    <>
      {/* LE CHEMIN DE RETOUR : sans lui, plus moyen de renvoyer la facture à un
          client qui dit ne pas l'avoir reçue. Un brouillon n'a pas de document. */}
      {statut !== 'brouillon' && geste(statut === 'annulation' ? 'Revoir l’avoir' : 'Revoir la facture', g.revoir)}
      {statut === 'en_retard' && r.envoyeeLe == null && geste('Marquer envoyée', g.envoyer)}
      {/* Partie, elle se corrige tant qu'elle attend son règlement : c'est la
          date que relit la relance. */}
      {(statut === 'envoyee' || (statut === 'en_retard' && r.envoyeeLe != null)) && geste('Corriger la date d’envoi', g.envoyer)}
      {(statut === 'emise' || statut === 'en_retard') && geste('Noter le paiement', g.encaisser)}
      {r.tvaEnDedans != null && geste('Défaire la TVA à ta charge', g.defaireLaTva)}
      {vivante && r.tvaNonDue != null && geste('Revenir sur « TVA non due »', g.revenirSurLaTva)}
      {/* Pas encore payée, l'alerte la compte aussi : sans ce geste, rien ne la levait. */}
      {x.tvaARepondre && geste('La TVA n’est pas due', g.payerLaTva)}
      {geste('Ouvrir la pièce', g.ouvrirPiece)}
      {geste(ailleurs ? (r.justificatifId != null ? 'Remplacer le PDF' : 'Joindre le PDF')
        : (r.justificatifId != null ? 'Pièce jointe' : 'Joindre une pièce'), g.justifier)}
      {/* « Si j'ai un écart, j'ai soit une erreur dans ma facture, soit une
          erreur à corriger dans le planning » (29/11) : les deux s'ouvrent d'ici. */}
      {enEcart && x.mois !== null && (
        <a className={styles.autre} href={`#/activite/${sousRouteDuPlanning(x.mois)}`}>Voir le planning de {moisLong(x.mois)}</a>
      )}
      {!(x.partie === 'souci' && statut === 'encaissee' && x.tvaDue === null) && geste('Corriger la facture', g.corriger)}
      {vivante && geste('Ajouter une facture complémentaire pour ce mois', g.completer)}
      {/* Une facture émise ne se supprime pas : elle a circulé, et retirer son
          numéro laisserait un trou. Elle s'annule par un avoir, confirmé. */}
      {vivante && (
        <ConfirmationSurPlace
          libelle="Annuler par un avoir"
          precision={designation}
          classeDeclencheur={styles.autre}
          consequence={<ConsequenceAvoir recette={r} aujourdhui={dateDuJour()} />}
          libelleConfirmer="Émettre l’avoir"
          libelleGarder="Garder la facture"
          onConfirmer={g.annuler}
        />
      )}
      {x.partie === 'brouillon' && (
        <ConfirmationSurPlace
          libelle="Supprimer le brouillon"
          precision={designation}
          classeDeclencheur={styles.autre}
          consequence={(
            <>
              Le brouillon de <Montant>{eur(r.montant)}</Montant> pour
              {' '}{r.clientNom || 'un client non renseigné'} disparaît
              {r.numero !== '' && <>&nbsp;; son numéro {r.numero} redevient libre</>}.
            </>
          )}
          libelleConfirmer="Supprimer le brouillon"
          onConfirmer={g.jeter}
        />
      )}
    </>
  );
}
