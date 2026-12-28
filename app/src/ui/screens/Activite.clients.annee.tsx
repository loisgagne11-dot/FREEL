import { type ReactNode, useMemo, useState } from 'react';
import { type AnneeDesClients as Annee, anneeDesClients } from '../../state/selecteurs.clients.annee';
import { type PartClientFinal, encaisseParClientFinal } from '../../state/selecteurs.clientsFinaux';
import { SANS_NOM, type VueClients } from '../../state/selecteurs.clients';
import { useFaits } from '../../state/store';
import { nombreFr } from '../../domain/nombres';
import type { Mois } from '../../domain/types';
import { AnneauEclate, fondDeLaPart } from '../components/AnneauEclate';
import segments from '../components/BarrePeriode.module.css';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import { motDuPaiement } from '../ponctualite';
import { Partie } from './Activite.clients.pieces';
import { combien, enJours, enPart } from './Activite.clients.lecture';
import { MOIS_COURTS, MOIS_LETTRES, dansNJours, jourEtMoisCourt } from './Activite.missions.lecture';
import { MOIS_LONGS, rangDuMois } from './Activite.missions.titre';
import boutons from './Activite.module.css';
import styles from './Activite.clients.module.css';
import s from './Activite.clients.annee.module.css';

/**
 * L'année, tous clients réunis : ce que la page ouvre (planche
 * `clients-annee.html`, validée le 28/12).
 *
 * Une carte au bureau, à côté de la liste ; au téléphone, une carte par sujet
 * sous elle, et les paiements repliés : la même suite de blocs, sans quoi les
 * deux finiraient par ne plus dire la même année.
 */
export function AnneeDesClients({ vue, annee, telephone }: {
  readonly vue: VueClients; readonly annee: number; readonly telephone: boolean;
}) {
  const a = useAnnee(annee);
  const factures = `${combien(a.nombre, 'facture')} ${a.nombre > 1 ? 'payées' : 'payée'}`;
  const clients = [...vue.actifs, ...vue.autres].filter((v) => v.nombre > 0).length;
  const mois = <MoisParMois a={a} telephone={telephone} />;
  const parts = <QuiTeFaitTravailler vue={vue} annee={annee} telephone={telephone} />;
  const paiements = <Paiements a={a} factures={a.nombre > RECUS ? factures : null} />;

  if (telephone) {
    const prochain = a.attendus[0];
    return (
      <>
        <section className={styles.carte} aria-label="Mois par mois"><h2 className={s.titre}>Mois par mois</h2>{mois}</section>
        {a.encaisse > 0 && <section className={styles.carte} aria-label="Qui te fait travailler">{parts}</section>}
        <div className={`${styles.carte} ${s.repliee}`}>
          <Partie titre="Paiements"
            sous={prochain === undefined ? 'rien à encaisser' : prochain.echeanceLe === null ? 'HT, à encaisser'
              : `HT, ${(prochain.dans ?? 0) < 0 ? 'en retard depuis le' : 'à encaisser dès le'} ${jourEtMoisCourt(prochain.echeanceLe, a.aujourdhui)}`}
            valeur={a.aEncaisser === 0 ? null : <b className={tonDu(a)}><Montant>{eur(a.aEncaisser)}</Montant></b>}>
            {paiements}
          </Partie>
        </div>
      </>
    );
  }
  return (
    <section data-fiche className={styles.carte} aria-label={`Tous tes clients en ${annee}`}>
      <header className={styles.tete}>
        <div>
          <h2 tabIndex={-1}>Tous tes clients, {annee}</h2>
          <p>{a.nombre === 0 ? 'Aucune facture payée' : `${combien(clients, 'client')} ${clients > 1 ? 'facturés' : 'facturé'}, ${factures}`}</p>
        </div>
        <a className={`${boutons.actionPrincipale} ${styles.bouton}`} href="#/factures">Voir les factures</a>
      </header>
      <dl className={styles.chiffres}>
        <div>
          <dt>En moyenne par mois</dt>
          <dd>{a.moyenne === null ? '—' : <Montant>{eur(a.moyenne.montant)}</Montant>}</dd>
          <dd>{a.moyenne === null ? 'aucun mois entier' : `HT, ${deMoisAMois(a.moyenne)}`}</dd>
        </div>
        <AEncaisser a={a} annee={annee} />
        <PayeEn a={a} />
      </dl>
      <div className={s.bloc}><h3>Mois par mois</h3>{mois}</div>
      <div className={`${styles.colonnes} ${s.deux} ${s.bloc}`}>
        {a.encaisse > 0 && <div>{parts}</div>}
        <div><h3>Paiements</h3>{paiements}</div>
      </div>
    </section>
  );
}

/** Au téléphone, l'attente et le délai sous le total : la liste ouvre l'écran, ils s'y lisent sans défiler. */
export function ResumeDeLAnnee({ annee }: { readonly annee: number }) {
  const a = useAnnee(annee);
  return <dl className={`${styles.chiffres} ${s.resume}`}><AEncaisser a={a} annee={annee} serre /><PayeEn a={a} /></dl>;
}

function useAnnee(annee: number): Annee {
  const faits = useFaits((e) => e.faits);
  return useMemo(() => anneeDesClients(faits, annee), [faits, annee]);
}

const tonDu = (a: Annee): string => (a.enRetard > 0 ? styles.souci : a.aEncaisser > 0 ? styles.attente : '') ?? '';

function AEncaisser({ a, annee, serre = false }: { readonly a: Annee; readonly annee: number; readonly serre?: boolean }) {
  const prochain = a.attendus.find((x) => x.dans !== null && x.dans >= 0);
  // Sur une année passée, le montant est celui d'aujourd'hui : il le dit.
  const passee = String(annee) !== a.aujourdhui.slice(0, 4);
  const quand = a.enRetard > 0 ? <>dont <Montant>{eur(a.enRetard)}</Montant> en retard</>
    : passee ? 'à ce jour'
      : prochain?.dans == null ? null
        : serre ? dansNJours(prochain.dans) : `rien en retard, prochaine échéance ${dansNJours(prochain.dans)}`;
  return (
    <div>
      <dt>À encaisser</dt>
      <dd className={tonDu(a)}><Montant>{eur(a.aEncaisser)}</Montant></dd>
      {a.aEncaisser === 0 ? <dd>tout est réglé</dd> : serre
        ? <dd>HT{quand !== null && <>, {quand}</>}</dd>
        : (
          <>
            <dd>HT{a.aEncaisserTtc !== null && <>, soit <Montant>{eur(a.aEncaisserTtc)}</Montant> TTC</>}</dd>
            {quand !== null && <dd>{quand}</dd>}
          </>
        )}
    </div>
  );
}

function PayeEn({ a }: { readonly a: Annee }) {
  return (
    <div>
      <dt>Payé en</dt>
      <dd>{a.delai === null ? '—' : enJours(a.delai)}</dd>
      <dd>{a.delai === null ? 'aucun paiement daté' : 'délai habituel'}</dd>
    </div>
  );
}

const nomDuMois = (m: Mois): string => MOIS_LONGS[rangDuMois(m)] ?? '';
const deMoisAMois = ({ du, au }: { readonly du: Mois; readonly au: Mois }): string =>
  (du === au ? `en ${nomDuMois(du)}` : `${/^[aeo]/u.test(nomDuMois(du)) ? 'd’' : 'de '}${nomDuMois(du)} à ${nomDuMois(au)}`);

/** « 7,2 » : l'unité est dans la légende, douze « k€ » ne tiendraient pas à 390 px. */
const UNE_DECIMALE = nombreFr({ maximumFractionDigits: 1 });
const etiquette = (n: number): string => UNE_DECIMALE(n / 1000);

function MoisParMois({ a, telephone }: { readonly a: Annee; readonly telephone: boolean }) {
  const haut = Math.max(1, ...a.mois.map((m) => Math.max(0, m.encaisse) + m.attendu));
  const attendu = a.mois.some((m) => m.attendu > 0);
  const rembourses = a.mois.filter((m) => m.rembourse > 0);
  if (a.mois.every((m) => m.encaisse === 0 && m.attendu === 0)) return <p className={styles.note}>Rien reçu cette année.</p>;
  return (
    <>
      <div className={s.mois} role="img" aria-label={`Encaissé par mois, HT : ${a.mois
        .filter((m) => m.encaisse !== 0 || m.attendu > 0).map((m) => nomDuMois(m.mois)).join(', ')}`}>
        {a.mois.map((m) => (
          <span key={m.mois}>
            <span className={s.zone}>
              {m.attendu > 0 && (
                <span className={s.attendu} style={{ height: `${m.attendu / haut * 100}%` }}>
                  <b><Montant>{etiquette(m.attendu)}</Montant></b>
                </span>
              )}
              {m.encaisse !== 0 && (
                <span className={`${s.recu} ${m.attendu > 0 ? s.dessous : ''}`} style={{ height: `${Math.max(0, m.encaisse) / haut * 100}%` }}>
                  <b><Montant>{etiquette(m.encaisse)}</Montant></b>
                </span>
              )}
            </span>
            <small data-axe>{telephone ? MOIS_LETTRES[rangDuMois(m.mois)] : (MOIS_COURTS[rangDuMois(m.mois)] ?? '').replace('.', '')}</small>
          </span>
        ))}
      </div>
      <p className={styles.legende} aria-hidden="true">
        <span><i className={styles.cleBarre} />encaissé, en milliers d’euros HT</span>
        {attendu && <span><i className={s.cleAttendu} />attendu</span>}
      </p>
      {rembourses.map((m) => (
        <p key={m.mois} className={styles.note}>
          <span className={s.capitale}>{nomDuMois(m.mois)}</span>&nbsp;: <Montant>{eur(m.encaisse + m.rembourse)}</Montant> reçus,{' '}
          <Montant>{eur(m.rembourse)}</Montant> remboursés.
        </p>
      ))}
    </>
  );
}

export function PourquoiLesJours() {
  return (
    <Info libelle="Comment la part d’un client final se calcule">
      Une facture d’agence couvre un mois, pas un client. Son montant est partagé
      selon les jours de ton planning ce mois-là, à leur tarif. Sans jours au
      planning, il reste «&nbsp;Non réparti&nbsp;».
    </Info>
  );
}

function QuiTeFaitTravailler({ vue, annee, telephone }: {
  readonly vue: VueClients; readonly annee: number; readonly telephone: boolean;
}) {
  const faits = useFaits((e) => e.faits);
  const [final, setFinal] = useState(true);
  const finaux = useMemo(() => partsFinales(encaisseParClientFinal(faits, `${annee}-01` as Mois, `${annee}-12` as Mois)), [faits, annee]);
  const factures = useMemo((): readonly PartDite[] => [
    ...[...vue.actifs, ...vue.autres].map((v) => ({ cle: v.cle, nom: v.nom, montant: v.encaisse, part: v.part ?? 0, sous: combien(v.nombre, 'facture') })),
    { cle: 'avant', nom: 'Encaissé avant FREEL', montant: vue.avantFreel, part: vue.encaisse > 0 ? vue.avantFreel / vue.encaisse : 0, sous: '' }
  ].filter((p) => p.montant !== 0).sort((a, b) => b.montant - a.montant), [vue]);
  // Sans agence, les deux listes sont la même : le choix n'apprendrait rien.
  const parAgence = finaux.some((p) => p.agence);
  const choix = [[true, 'Client final'], [false, 'Client facturé']] as const;
  const Titre = telephone ? 'h2' : 'h3';
  return (
    <>
      <div className={s.enTete}>
        <Titre className={s.titre}>Qui te fait travailler{parAgence && <> <PourquoiLesJours /></>}</Titre>
        {parAgence && (
          <div className={segments.segments} role="group" aria-label="Ranger par">
            {choix.map(([valeur, nom]) => (
              <button key={nom} type="button" aria-pressed={final === valeur}
                className={`${segments.segment} ${final === valeur ? segments.actif : ''}`} onClick={() => setFinal(valeur)}>{nom}</button>
            ))}
          </div>
        )}
      </div>
      <Repartition parts={parAgence && final ? finaux : factures} taille={telephone ? 120 : 150}
        libelle={parAgence && final ? 'Encaissé par client final' : 'Encaissé par client facturé'} />
    </>
  );
}

interface PartDite {
  readonly cle: string; readonly nom: string; readonly montant: number; readonly part: number;
  readonly sous: string; readonly agence?: boolean;
}

function partsFinales(parts: readonly PartClientFinal[], seule = false): readonly PartDite[] {
  return parts.map((p) => ({
    cle: `${p.nom ?? ''}|${p.clientFacture ?? ''}`,
    nom: p.nom === null ? 'Non réparti' : p.nom === 'Sans client' ? SANS_NOM : p.nom,
    montant: p.montant, part: p.part, agence: p.clientFacture !== null,
    sous: [p.jours > 0 ? enJours(p.jours) : p.nom === null ? 'sans jour au planning' : '',
      seule ? '' : p.clientFacture ?? 'en direct'].filter((x) => x !== '').join(', ')
  }));
}

/** Les clients finaux d'une agence, sur sa fiche ; `null` quand un seul, ou aucun, la paie. */
export function useClientsFinauxDe(nom: string, annee: number): readonly PartDite[] | null {
  const faits = useFaits((e) => e.faits);
  return useMemo(() => {
    const parts = partsFinales(encaisseParClientFinal(faits, `${annee}-01` as Mois, `${annee}-12` as Mois, nom), true);
    // Un seul client final : l'anneau plein répéterait l'encaissé écrit au-dessus.
    return parts.length > 1 ? parts : null;
  }, [faits, annee, nom]);
}

export function Repartition({ parts, taille, libelle }: {
  readonly parts: readonly PartDite[]; readonly taille: number; readonly libelle: string;
}) {
  const fond = (p: PartDite, i: number): string => (p.nom === 'Non réparti' ? 'var(--muted-2)' : fondDeLaPart(i));
  return (
    <div className={s.repartition}>
      <AnneauEclate taille={taille} libelle={libelle}
        parts={parts.map((p, i) => ({ cle: p.cle, nom: p.nom, montant: p.montant, fond: fond(p, i) }))} />
      <ul className={s.parts} aria-label={libelle}>
        {parts.map((p, i) => (
          <li key={p.cle}>
            <i style={{ background: fond(p, i) }} aria-hidden="true" />
            <Rangee gauche={p.nom} droite={<Montant>{eur(p.montant)}</Montant>} />
            <p><span>{p.sous}</span><span>{enPart(p.part)}</span></p>
          </li>
        ))}
      </ul>
    </div>
  );
}

const Rangee = ({ gauche, droite }: { readonly gauche: ReactNode; readonly droite: ReactNode }) => (
  <p className={styles.entete}><span>{gauche}</span><span>{droite}</span></p>
);

/** Les derniers paiements : au-delà, c'est la liste de l'onglet d'à côté. */
const RECUS = 3;

function Paiements({ a, factures }: { readonly a: Annee; readonly factures: string | null }) {
  const nom = (r: { readonly clientNom: string }): string => r.clientNom.trim() || SANS_NOM;
  const jour = (d: Annee['aujourdhui'] | null) => (d === null ? '' : jourEtMoisCourt(d, a.aujourdhui).replace(/ \d{4}$/u, ''));
  return (
    <div className={s.paiements}>
      {a.attendus.length > 0 && (
        <>
          <h4>Attendus</h4>
          <ul>
            {a.attendus.map(({ recette, echeanceLe, dans }) => (
              <li key={recette.id}>
                <span>{jour(echeanceLe)}</span>
                <div>
                  <Rangee gauche={nom(recette)} droite={<Montant>{eur(recette.montant)}</Montant>} />
                  {dans !== null && <p className={dans < 0 ? styles.souci : styles.attente}>{dans < 0 ? `en retard de ${enJours(-dans)}` : dansNJours(dans)}</p>}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {a.recus.length > 0 && (
        <>
          <h4>Reçus</h4>
          <ul>
            {a.recus.slice(0, RECUS).map(({ recette, le, montant, ecart }) => (
              <li key={recette.id}>
                <span>{jour(le)}</span>
                <div>
                  <Rangee gauche={nom(recette)} droite={<Montant>{eur(montant)}</Montant>} />
                  {ecart !== null && <p className={ecart > 0 ? styles.souci : styles.bien}>{motDuPaiement(ecart)}</p>}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {a.attendus.length + a.recus.length === 0 && <p className={styles.note}>Aucun paiement reçu ni attendu.</p>}
      <p className={styles.note}>Montants HT{factures !== null && <>. <a href="#/factures">Voir les {factures} ›</a></>}</p>
    </div>
  );
}
