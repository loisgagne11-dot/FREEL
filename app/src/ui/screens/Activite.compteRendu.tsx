import { type ReactNode, useMemo, useState } from 'react';
import type { DateISO, Mois } from '../../domain/types';
import { type StatutCra, statutCra, suiviDe } from '../../domain/calculs/suiviCra';
import { dateDuJour } from '../../state/selecteurs';
import { joursDuMoisJusquA } from '../../state/selecteurs.activite.annee';
import { destinatairesDuMois } from '../../state/selecteurs.cra';
import { useFaits } from '../../state/store';
import type { Faits } from '../../state/schema';
import { enJours } from '../documents/modeleCra';
import { moisLong } from '../format';
import { useTelephone } from '../useTelephone';
import { DocumentDuMois, jourCourt } from './Activite.compteRendu.document';
import styles from './Activite.compteRendu.module.css';

/**
 * L'onglet Compte rendu : les mois rangés par ce qu'ils demandent, le document
 * à côté (décision 57, maquette `direction/planning.html`).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * PLUS DE PORTE D'ENTRÉE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'onglet n'était qu'un bouton « Ouvrir le générateur » et la liste des quatre
 * derniers mois, qu'on ne pouvait pas toucher. Le document s'ouvrait dans un
 * panneau, sur un mois deviné, et rien ne disait lequel n'était pas encore
 * parti. Les étapes de l'envoi sont pourtant des faits enregistrés
 * (`suiviCra`) : ce sont elles qui rangent la liste.
 */
export interface ProprietesComptesRendus {
  readonly annee: number;
  /** Le mois que l'adresse, ou le planning, demande à voir. */
  readonly moisVise: Mois | null;
  /** Au téléphone : vrai pour arriver sur le document, faux sur la liste. */
  readonly ouvrir: boolean;
  readonly onPreciser: (mois: Mois, dates: readonly DateISO[]) => void;
}

type Etat = 'a_envoyer' | 'envoye' | 'valide' | 'en_cours' | 'a_venir';

interface Ligne {
  readonly mois: Mois;
  /** `null` : le mois en cours, encore sans journée. */
  readonly client: string | null;
  readonly jours: number;
  readonly etat: Etat;
  readonly quand: string;
}

/**
 * Un document par mois et par client, et ce qu'il attend.
 *
 * Un mois À VENIR n'est jamais « à envoyer » : le rythme remplit le planning
 * d'avance, et juillet porte déjà des journées le 10 juin. Les réclamer
 * demanderait d'attester un travail qui n'a pas eu lieu. Une étape datée
 * l'emporte sur le calendrier : un compte rendu parti le 30 est parti.
 */
export function comptesRendusDeLAnnee(faits: Faits, annee: number, aujourdhui: DateISO): readonly Ligne[] {
  const courant = aujourdhui.slice(0, 7);
  const lignes: Ligne[] = [];
  for (let n = 12; n >= 1; n -= 1) {
    const mois = `${annee}-${String(n).padStart(2, '0')}` as Mois;
    const clients = destinatairesDuMois(faits, mois);
    if (clients.length === 0 && mois === courant) lignes.push({ mois, client: null, jours: 0, etat: 'en_cours', quand: '' });
    for (const c of clients) {
      const suivi = suiviDe(faits.suiviCra, mois, c.nom);
      const statut: StatutCra = statutCra(suivi);
      const date = suivi?.archiveLe ?? suivi?.valideLe ?? suivi?.envoyeLe ?? null;
      lignes.push({
        mois, client: c.nom, jours: c.jours,
        etat: statut === 'envoye' ? 'envoye' : statut !== 'a_envoyer' ? 'valide'
          : mois < courant ? 'a_envoyer' : mois === courant ? 'en_cours' : 'a_venir',
        quand: date === null ? '' : `${({ envoye: 'envoyé', valide: 'validé', archive: 'archivé', a_envoyer: '' })[statut]} le ${jourCourt(date)}`
      });
    }
  }
  return lignes;
}

/** Au-delà, les plus anciens se replient : quand rien n'a jamais été marqué envoyé, l'année entière est « à envoyer ». */
const VISIBLES = 3;
const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const nomDuMois = (m: Mois): string => moisLong(m).split(' ')[0] ?? '';

export function OngletComptesRendus({ annee: anneeOuverte, moisVise, ouvrir, onPreciser }: ProprietesComptesRendus) {
  const faits = useFaits((e) => e.faits);
  const etroit = useTelephone();
  const aujourdhui = dateDuJour();
  const [annee, setAnnee] = useState(anneeOuverte);
  const [ouvert, setOuvert] = useState(ouvrir);
  const [anciens, setAnciens] = useState(false);
  const lignes = useMemo(() => comptesRendusDeLAnnee(faits, annee, aujourdhui), [faits, annee, aujourdhui]);

  /* Sans mois demandé : le plus récent à envoyer, sinon le dernier mois fini,
     sinon le mois en cours. Jamais un mois à venir tant qu'il y a mieux. */
  const [choix, setChoix] = useState<{ readonly mois: Mois; readonly client: string | null | undefined }>(() => {
    const l = lignes.find((x) => x.etat === 'a_envoyer')
      ?? lignes.find((x) => x.mois < aujourdhui.slice(0, 7)) ?? lignes.find((x) => x.etat === 'en_cours') ?? lignes[0];
    return moisVise !== null ? { mois: moisVise, client: undefined }
      : { mois: l?.mois ?? aujourdhui.slice(0, 7) as Mois, client: l?.client ?? undefined };
  });
  // `undefined` : le premier client du mois. `null` est un choix — tous clients.
  const client = choix.client === undefined ? (destinatairesDuMois(faits, choix.mois)[0]?.nom ?? '') : choix.client;

  const groupe = (etat: Etat): readonly Ligne[] => lignes.filter((l) => l.etat === etat);
  const rangee = (l: Ligne): ReactNode => (
    <li key={`${l.mois}${l.client ?? ''}`}>
      <button
        type="button" className={styles.mois} aria-current={(!etroit || ouvert) && l.mois === choix.mois && (l.client ?? '') === (client ?? '')}
        onClick={() => { setChoix({ mois: l.mois, client: l.client ?? undefined }); setOuvert(true); }}
      >
        <span><b>{majuscule(nomDuMois(l.mois))}</b>{l.client !== null && <small>{l.client}</small>}{l.quand !== '' && <small>{l.quand}</small>}</span>
        <span>{l.jours > 0 ? enJours(l.jours) : 'aucune journée'}</span>
      </button>
    </li>
  );

  const aEnvoyer = groupe('a_envoyer');
  const enCours = groupe('en_cours');
  const montres = anciens ? aEnvoyer : aEnvoyer.slice(0, VISIBLES);
  const faitsCeMois = enCours.length === 0 ? 0 : joursDuMoisJusquA(faits, aujourdhui.slice(0, 7) as Mois, aujourdhui).travailles;

  const liste = (
    <section className={styles.carte} aria-label={`Comptes rendus ${annee}`}>
      <header className={styles.annee}>
        <h2>Comptes rendus</h2>
        <div>
          <button type="button" onClick={() => setAnnee(annee - 1)} aria-label="Année précédente">‹</button>
          <span role="status" aria-label="Année affichée">{annee}</span>
          <button type="button" onClick={() => setAnnee(annee + 1)} aria-label="Année suivante">›</button>
        </div>
      </header>
      {lignes.length === 0 && (
        <p className={styles.vide}>
          Aucune journée travaillée en {annee}. Le compte rendu se remplit depuis le planning, à partir du rythme de tes missions.
        </p>
      )}
      <Groupe titre="À envoyer" lignes={aEnvoyer} ouvert ton={styles.manque}>
        <ul>{montres.map(rangee)}</ul>
        {aEnvoyer.length > montres.length && (
          <button type="button" className={styles.lien} onClick={() => setAnciens(true)}>
            Voir {aEnvoyer.length - VISIBLES === 1 ? 'le plus ancien' : `les ${aEnvoyer.length - VISIBLES} plus anciens`}
          </button>
        )}
      </Groupe>
      <Groupe titre="Tu attends la validation" lignes={groupe('envoye')} ouvert><ul>{groupe('envoye').map(rangee)}</ul></Groupe>
      <Groupe titre="Validés" lignes={groupe('valide')} ton={styles.fait} ouvert={groupe('valide').some((l) => l.mois === choix.mois)}>
        <ul>{groupe('valide').map(rangee)}</ul>
      </Groupe>
      <Groupe titre="En cours" lignes={enCours} ouvert sous={`${nomDuMois(aujourdhui.slice(0, 7) as Mois)}, ${enJours(faitsCeMois)} faits`}>
        <ul>{enCours.map(rangee)}</ul>
      </Groupe>
      <Groupe titre="À venir" lignes={groupe('a_venir')} ouvert={groupe('a_venir').some((l) => l.mois === choix.mois)}>
        <ul>{groupe('a_venir').map(rangee)}</ul>
      </Groupe>
    </section>
  );
  const document = (
    <DocumentDuMois
      key={choix.mois} mois={choix.mois} client={client} onClient={(nom) => setChoix({ mois: choix.mois, client: nom })}
      onPreciser={onPreciser} onRetour={etroit ? () => setOuvert(false) : null}
    />
  );
  if (etroit) return ouvert ? document : liste;
  return <div className={styles.colonnes}>{liste}{document}</div>;
}

function Groupe({ titre, lignes, ouvert, ton, sous, children }: {
  readonly titre: string; readonly lignes: readonly Ligne[]; readonly ouvert: boolean;
  readonly ton?: string | undefined; readonly sous?: string; readonly children: ReactNode;
}) {
  if (lignes.length === 0) return null;
  const nMois = new Set(lignes.map((l) => l.mois)).size;
  return (
    <details className={styles.groupe} open={ouvert}>
      <summary>
        <span>
          <b className={ton}>{titre}</b>
          <small>{sous ?? `${nMois} mois${lignes.length > nMois ? `, ${lignes.length} documents` : ''}`}</small>
        </span>
        <strong className={ton}>{enJours(lignes.reduce((t, l) => t + l.jours, 0))}</strong>
      </summary>
      {children}
    </details>
  );
}
