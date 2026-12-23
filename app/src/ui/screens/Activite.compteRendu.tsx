import { Fragment, type ReactNode, useMemo, useState } from 'react';
import type { DateISO, Mois } from '../../domain/types';
import { type DestinataireCra, type StatutCra, memeDestinataire, statutCra, suiviDe } from '../../domain/calculs/suiviCra';
import { dateDuJour } from '../../state/selecteurs';
import { joursDuMoisJusquA } from '../../state/selecteurs.activite.annee';
import { type DocumentPossible, documentChoisi, documentsDuMois } from '../../state/selecteurs.cra';
import { useFaits } from '../../state/store';
import type { Faits } from '../../state/schema';
import { enJours } from '../documents/modeleCra';
import { moisLong } from '../format';
import { UnEtatALaFois, type EtatDeListe, type Signe } from '../components/UnEtatALaFois';
import { useTelephone } from '../useTelephone';
import { clientsReunis } from './Activite.compteRendu.pour';
import { DocumentDuMois, jourCourt } from './Activite.compteRendu.document';
import styles from './Activite.compteRendu.module.css';

/**
 * L'onglet Compte rendu : les mois rangés par ce qu'ils demandent, le document
 * à côté (décision 58, maquettes `direction/planning.html` et, pour la
 * liste, `direction/listes-groupees.html`).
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
  readonly document: DocumentPossible | null;
  readonly etat: Etat;
  readonly quand: string;
}

/**
 * Un document par mois et par destinataire, et ce qu'il attend.
 *
 * Seuls figurent ceux qu'on envoie chaque mois, et ceux déjà partis : une
 * agence à trois clients finaux ferait sinon réclamer quatre documents quand
 * un seul est attendu.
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
    const documents = documentsDuMois(faits, mois);
    if (documents.length === 0 && mois === courant) lignes.push({ mois, document: null, etat: 'en_cours', quand: '' });
    for (const document of documents) {
      const suivi = suiviDe(faits.suiviCra, mois, document);
      if (!document.chaqueMois && suivi === undefined) continue;
      const statut: StatutCra = statutCra(suivi);
      const date = suivi?.archiveLe ?? suivi?.valideLe ?? suivi?.envoyeLe ?? null;
      lignes.push({
        mois, document,
        etat: statut === 'envoye' ? 'envoye' : statut !== 'a_envoyer' ? 'valide'
          : mois < courant ? 'a_envoyer' : mois === courant ? 'en_cours' : 'a_venir',
        quand: date === null ? '' : `${({ envoye: 'envoyé', valide: 'validé', archive: 'archivé', a_envoyer: '' })[statut]} le ${jourCourt(date)}`
      });
    }
  }
  return lignes;
}

/** En mois. Au-delà, les plus anciens se replient : quand rien n'a jamais été marqué envoyé, l'année entière est « à envoyer ». */
const VISIBLES = 3;
const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const moisDe = (ls: readonly Ligne[]): readonly Mois[] => [...new Set(ls.map((l) => l.mois))];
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
  const [choix, setChoix] = useState<{ readonly mois: Mois; readonly pour: DestinataireCra | null }>(() => {
    const l = lignes.find((x) => x.etat === 'a_envoyer')
      ?? lignes.find((x) => x.mois < aujourdhui.slice(0, 7)) ?? lignes.find((x) => x.etat === 'en_cours') ?? lignes[0];
    return moisVise !== null ? { mois: moisVise, pour: null }
      : { mois: l?.mois ?? aujourdhui.slice(0, 7) as Mois, pour: l?.document ?? null };
  });
  /* `null` : l'état du document affiché. Marqué envoyé, il change d'état, et la
     liste le suit au lieu de montrer ceux qu'on n'a pas touchés. */
  const [etatVu, setEtatVu] = useState<Etat | null>(null);
  const [pourQui, setPourQui] = useState(false);
  const montre = useMemo(() => documentChoisi(documentsDuMois(faits, choix.mois), choix.pour), [faits, choix]);
  const sansDestinataire = useMemo(() => lignes.every((l) => l.document === null)
    && Array.from({ length: 12 }, (_, i) => `${annee}-${String(i + 1).padStart(2, '0')}` as Mois)
      .some((m) => documentsDuMois(faits, m).length > 0), [lignes, faits, annee]);

  const groupe = (etat: Etat): readonly Ligne[] => lignes.filter((l) => l.etat === etat);
  const actuelle = (l: Ligne): boolean => l.mois === choix.mois
    && (l.document === null ? montre === null : montre !== null && memeDestinataire(l.document, montre));
  const rangee = (l: Ligne): ReactNode => {
    const d = l.document;
    return (
      <li key={d === null ? '' : `${d.clientFacture}\u0000${d.destinataire}`}>
        <button
          type="button" className={styles.mois} aria-current={(!etroit || ouvert) && actuelle(l)}
          onClick={() => { setChoix({ mois: l.mois, pour: d }); setEtatVu(null); setOuvert(true); }}
        >
          <span>
            <b>{d?.nom ?? majuscule(nomDuMois(l.mois))}</b>
            {d !== null && (
              <small>{d.genre === 'reuni' ? clientsReunis(d.clientsFinaux) : d.genre === 'final' ? `via ${d.clientFacture}` : 'en direct'}</small>
            )}
            {l.quand !== '' && <small>{l.quand}</small>}
          </span>
          <span>{d === null ? 'aucune journée' : enJours(d.jours)}</span>
        </button>
      </li>
    );
  };
  /* Le mois ne se redit pas à chaque ligne : une agence et ses clients finaux
     font quatre documents, et « Novembre » quatre fois cachait leurs noms. */
  const rangees = (ls: readonly Ligne[], tousLesMois = moisDe(ls)): ReactNode => moisDe(ls).map((m) => (
    <Fragment key={m}>
      {tousLesMois.length > 1 && <h3 className={styles.sousMois}>{majuscule(nomDuMois(m))}</h3>}
      <ul aria-label={majuscule(nomDuMois(m))}>{ls.filter((l) => l.mois === m).map(rangee)}</ul>
    </Fragment>
  ));

  const aEnvoyer = groupe('a_envoyer');
  const enCours = groupe('en_cours');
  const recents = moisDe(aEnvoyer).slice(0, VISIBLES);
  const montres = anciens ? aEnvoyer : aEnvoyer.filter((l) => recents.includes(l.mois));
  const caches = aEnvoyer.length - montres.length;
  const faitsCeMois = enCours.length === 0 ? 0 : joursDuMoisJusquA(faits, aujourdhui.slice(0, 7) as Mois, aujourdhui).travailles;

  const etatDe = (id: Etat, titre: string, signe: Signe, contenu: ReactNode, sous?: string): readonly EtatDeListe<Etat>[] => {
    const ls = groupe(id);
    if (ls.length === 0) return [];
    const mois = moisDe(ls);
    const n = ls.filter((l) => l.document !== null).length;
    return [{
      id, titre, signe, contenu,
      montant: n === 0 ? 'aucun' : <>{n} <small>{`document${n > 1 ? 's' : ''}`}</small></>,
      sous: sous ?? (mois.length > 1 ? `${mois.length} mois` : majuscule(nomDuMois(mois[0] as Mois)))
    }];
  };

  const liste = (
    <section className={styles.cote} aria-label={`Comptes rendus ${annee}`}>
      <header className={styles.annee}>
        <h2>Comptes rendus</h2>
        <div>
          <button type="button" onClick={() => setAnnee(annee - 1)} aria-label="Année précédente">‹</button>
          <span role="status" aria-label="Année affichée">{annee}</span>
          <button type="button" onClick={() => setAnnee(annee + 1)} aria-label="Année suivante">›</button>
        </div>
      </header>
      {(lignes.length === 0 || sansDestinataire) && (
        <p className={styles.vide}>
          {sansDestinataire
            ? `Personne ne reçoit de compte rendu en ${annee}. « Un autre destinataire » en choisit un.`
            : `Aucune journée travaillée en ${annee}. Le compte rendu se remplit depuis le planning, à partir du rythme de tes missions.`}
        </p>
      )}
      <UnEtatALaFois
        libelle="Où en sont tes comptes rendus" actif={etatVu ?? lignes.find(actuelle)?.etat} onActif={setEtatVu}
        etats={[
          ...etatDe('a_envoyer', 'À envoyer', 'envoyer', (
            <>
              {rangees(montres, moisDe(aEnvoyer))}
              {caches > 0 && (
                <button type="button" className={styles.lien} onClick={() => setAnciens(true)}>
                  Voir {caches === 1 ? 'le plus ancien' : `les ${caches} plus anciens`}
                </button>
              )}
            </>
          )),
          ...etatDe('envoye', 'Tu attends la validation', 'attente', rangees(groupe('envoye'))),
          ...etatDe('valide', 'Validés', 'fait', rangees(groupe('valide'))),
          ...etatDe('en_cours', 'En cours', 'neutre', rangees(enCours), `${majuscule(nomDuMois(aujourdhui.slice(0, 7) as Mois))}, ${enJours(faitsCeMois)} faits`),
          ...etatDe('a_venir', 'À venir', 'neutre', rangees(groupe('a_venir')))
        ]}
      />
      {documentsDuMois(faits, choix.mois).length > 0 && (
        <button type="button" className={styles.lien} onClick={() => { setChoix({ mois: choix.mois, pour: montre }); setOuvert(true); setPourQui(true); }}>
          + Un autre destinataire
        </button>
      )}
    </section>
  );
  const document = (
    <DocumentDuMois
      key={choix.mois} mois={choix.mois} choix={choix.pour} onChoix={(pour) => setChoix({ mois: choix.mois, pour })}
      pourQui={pourQui} onPourQui={setPourQui}
      onPreciser={onPreciser} onRetour={etroit ? () => setOuvert(false) : null}
    />
  );
  if (etroit) return ouvert ? document : liste;
  return <div className={styles.colonnes}>{liste}{document}</div>;
}
