import { type ReactNode, Suspense, lazy, useId, useState } from 'react';
import type { DateISO } from '../../domain/types';
import { dateISO } from '../../domain/types';
import { joursEntre } from '../../domain/dates';
import { type FactureSuivie, montantsDeLaFacture } from '../../domain/calculs/facturier';
import { consignerRelance } from '../../state/ecritures.recettes';
import type { Client, Mission, Recette } from '../../state/schema';
import { useFaits } from '../../state/store';
import { type LigneDuCarnet, etatDuCarnet } from '../../state/selecteurs.carnet';
import { type FactureDue, type PaiementDuClient, SANS_NOM, type VueClient } from '../../state/selecteurs.clients';
import { sousRouteNouvellePour } from '../adresseBrouillon';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toasts';
import { eur, initiales } from '../format';
import { combien, delaiPrevu, enJours, enPart, libellePays, verdictDesPaiements } from './Activite.clients.lecture';
import {
  MOIS_COURTS, clientsFinaux, dansNJours, jourEtMoisLong, pastilleDeLEtat
} from './Activite.missions.lecture';
import { enumeration } from './Activite.clientsMission.lecture';
import { MOIS_LONGS, rangDuMois } from './Activite.missions.titre';
import boutons from './Activite.module.css';
import styles from './Activite.clients.module.css';

const PanneauRelance = lazy(() => import('../components/Facturier.relance')
  .then((m) => ({ default: m.PanneauRelance })));

/** Au bureau et au téléphone : au-delà, les barres ne se lisent plus. */
const BARRES = { bureau: 12, telephone: 10 } as const;

/**
 * La fiche d'un client : ce qu'il pèse, ce qu'il doit, comment il paie.
 *
 * Le bureau montre tout ; le téléphone replie chaque partie sous le nombre qui
 * la résume. Les deux rendent les MÊMES morceaux : deux versions du contenu
 * finiraient par ne plus dire la même chose.
 */
export function FicheClient({ vue, annee, aujourdhui, telephone, onRetour, onOuvrirClient }: {
  readonly vue: VueClient;
  readonly annee: number;
  readonly aujourdhui: DateISO;
  readonly telephone: boolean;
  readonly onRetour: () => void;
  readonly onOuvrirClient: (id: string | null, nomPropose?: string) => void;
}) {
  const [aRelancer, setARelancer] = useState<FactureSuivie<Recette> | null>(null);
  const signaler = useToast();
  // Des factures sans nom de client ne sont pas un client : rien à créer, un nom à remettre.
  const anonyme = vue.fiche === null && vue.nom === SANS_NOM;
  const ouvrir = () => (vue.fiche === null ? onOuvrirClient(null, vue.nom) : onOuvrirClient(vue.fiche.id));
  const modifier = anonyme ? null : (
    <button type="button" className={telephone ? styles.lien : boutons.actionPrincipale} onClick={ouvrir}>
      {vue.fiche === null ? 'Créer sa fiche' : 'Modifier'}
    </button>
  );
  const nouvelle = anonyme ? null : (
    <a className={`${boutons.actionPrincipale} ${styles.bouton}`} href={`#/facture/${sousRouteNouvellePour(vue.nom)}`}>
      Nouvelle facture
    </a>
  );

  const part = vue.part !== null && vue.part > 0 ? `HT, ${enPart(vue.part)} du total` : 'HT';
  const payees = `${combien(vue.nombre, 'facture')} ${vue.nombre > 1 ? 'payées' : 'payée'}`;
  const doit = vue.du === 0 ? 'tout est réglé'
    : vue.duTtc === null ? 'HT' : <>HT, soit <Montant>{eur(vue.duTtc)}</Montant> TTC</>;
  const median = vue.delai?.delaiMedian ?? null;
  const tonDu = vue.enRetard > 0 ? styles.souci : vue.du > 0 ? styles.attente : styles.bien;
  const prevu = vue.fiche === null ? '' : delaiPrevu(vue.fiche.delaiPaiement);

  const attentes = <Attentes vue={vue} aujourdhui={aujourdhui} onRelancer={setARelancer} />;
  const paiements = <Paiements paiements={vue.paiements} barres={telephone ? BARRES.telephone : BARRES.bureau} />;
  const missions = <Missions vue={vue} aujourdhui={aujourdhui} />;
  const coordonnees = vue.fiche === null
    ? <p className={styles.note}>{anonyme
      ? 'Le nom du client manque sur ces factures.'
      : 'Pas encore de fiche : son adresse, son SIRET et son délai de paiement manquent.'}</p>
    : <Coordonnees client={vue.fiche} manqueTva={vue.tvaIntracomManquante} />;

  return (
    <section data-fiche className={styles.carte} aria-label={`Fiche de ${vue.nom}`}>
      {telephone && (
        <div className={styles.retour}>
          <button type="button" className={styles.lien} onClick={onRetour}>‹ Tous les clients</button>
          {modifier}
        </div>
      )}
      <header className={styles.tete}>
        <span className={styles.pastille} aria-hidden="true">{initiales(vue.nom)}</span>
        <div>
          <h2 tabIndex={-1}>{vue.nom}</h2>
          <p>{vue.premiereFacture === null ? 'Pas encore de facture' : `Client depuis ${moisEtAnnee(vue.premiereFacture)}`}</p>
        </div>
        {!telephone && <>{modifier}{nouvelle}</>}
      </header>

      <Soucis vue={vue} onSaisirTva={ouvrir} />

      {telephone ? (
        <>
          <a className={styles.rangee} href={lienFactures(vue.nom)}>
            <span>
              <strong>Encaissé en {annee}</strong>
              <small>{part}, {payees}</small>
            </span>
            <b><Montant>{eur(vue.encaisse)}</Montant></b>
            <span aria-hidden="true">›</span>
          </a>
          <Partie titre="Il te doit" sous={doit} ouverte
            valeur={<b className={tonDu}><Montant>{eur(vue.du)}</Montant></b>}>{attentes}</Partie>
          <Partie titre="Il paie en" sous={prevu === '' ? null : `prévu : ${prevu}`}
            valeur={<b>{median === null ? '—' : enJours(median)}</b>}>{paiements}
            <p className={styles.note}>Comment ce délai se calcule <PourquoiLaMediane /></p></Partie>
          <Partie titre="Ses missions" sous={null} valeur={<b>{vue.missions.length}</b>}>{missions}</Partie>
          <Partie titre="Ses coordonnées" sous={completude(vue)} valeur={null}>
            {coordonnees}
            <p className={styles.note}>Pourquoi son pays compte <PourquoiLePays /></p>
          </Partie>
          {nouvelle}
        </>
      ) : (
        <>
          <dl className={styles.chiffres}>
            <div>
              <dt>Encaissé en {annee}</dt>
              <dd><Montant>{eur(vue.encaisse)}</Montant></dd>
              <dd>{part}</dd>
              {vue.nombre > 0 && <dd><a href={lienFactures(vue.nom)}>{payees} ›</a></dd>}
            </div>
            <div>
              <dt>Il te doit</dt>
              <dd className={vue.du > 0 ? tonDu : ''}><Montant>{eur(vue.du)}</Montant></dd>
              <dd>{doit}</dd>
            </div>
            <div>
              <dt>Il paie en</dt>
              <dd>{median === null ? '—' : enJours(median)}</dd>
              <dd>{median === null ? 'pas encore mesurable' : 'd’habitude'}{prevu !== '' && `, prévu ${prevu}`}</dd>
            </div>
          </dl>
          <div className={styles.colonnes}>
            <div>
              <section><h3>En attente de paiement</h3>{attentes}</section>
              <section><h3>Ses coordonnées <PourquoiLePays /></h3>{coordonnees}</section>
            </div>
            <div>
              <section><h3>Ses paiements <PourquoiLaMediane /></h3>{paiements}</section>
              <section><h3>Ses missions</h3>{missions}</section>
            </div>
          </div>
        </>
      )}

      <Sheet ouvert={aRelancer !== null} titre="Relancer ce client" onFermer={() => setARelancer(null)}>
        {aRelancer !== null && (
          <Suspense fallback={<p role="status">Chargement…</p>}>
            <PanneauRelance facture={aRelancer} onConsigner={() => {
              consignerRelance(aRelancer.recette.id, dateISO(aujourdhui));
              signaler('Relance consignée.');
              setARelancer(null);
            }} />
          </Suspense>
        )}
      </Sheet>
    </section>
  );
}

/** Ses factures, toutes périodes : la liste filtrée de l'onglet d'à côté. */
const lienFactures = (nom: string): string => `#/factures/client-${encodeURIComponent(nom)}`;

const moisEtAnnee = (d: DateISO): string => `${MOIS_LONGS[rangDuMois(d)] ?? ''} ${d.slice(0, 4)}`;

function completude({ fiche, tvaIntracomManquante }: VueClient): string {
  if (fiche === null) return 'pas de fiche';
  const complete = fiche.email !== '' && fiche.adresse !== '' && fiche.pays !== '' && !tvaIntracomManquante
    && (fiche.siret !== '' || !estFrancais(fiche));
  return complete ? 'complètes' : 'à compléter';
}

const estFrancais = (c: Client): boolean => c.pays === '' || c.pays.toUpperCase() === 'FR';

function Partie({ titre, sous, valeur, ouverte = false, children }: {
  readonly titre: string;
  readonly sous: ReactNode;
  readonly valeur: ReactNode;
  readonly ouverte?: boolean;
  readonly children: ReactNode;
}) {
  const [depliee, setDepliee] = useState(ouverte);
  const id = useId();
  return (
    <section>
      <h3 className={styles.titrePli}>
        <button type="button" className={styles.rangee} aria-expanded={depliee} aria-controls={id}
          onClick={() => setDepliee(!depliee)}>
          <span><strong>{titre}</strong>{sous !== null && <small>{sous}</small>}</span>
          {valeur ?? <span />}
          <Chevron ouvert={depliee} />
        </button>
      </h3>
      <div id={id} className={styles.contenuPli} hidden={!depliee}>{children}</div>
    </section>
  );
}

export function Chevron({ ouvert }: { readonly ouvert: boolean }) {
  return (
    <svg className={styles.chevron} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path d={ouvert ? 'M3 10l5-5 5 5' : 'M3 6l5 5 5-5'} />
    </svg>
  );
}

function Soucis({ vue, onSaisirTva }: { readonly vue: VueClient; readonly onSaisirTva: () => void }) {
  const n = vue.sansTva.length;
  return (
    <>
      {n > 0 && (
        <p className={styles.ligneSouci}>
          <span className={styles.souci}>
            <strong>{combien(n, 'facture')} sans TVA</strong>, <Montant>{eur(vue.tvaACharge)}</Montant> à ta charge
          </span>
          {/* Une seule : droit à elle, là où la TVA se règle. */}
          <a href={n === 1 ? `#/factures/tva-${encodeURIComponent(vue.sansTva[0]?.id ?? '')}` : lienFactures(vue.nom)}>
            {n === 1 ? 'Voir la facture ›' : 'Voir les factures ›'}
          </a>
        </p>
      )}
      {vue.tvaIntracomManquante && (
        <p className={styles.ligneSouci}>
          <span className={styles.souci}>
            <strong>N° de TVA manquant</strong>, la déclaration européenne ne peut pas partir
          </span>
          <button type="button" className={styles.lien} onClick={onSaisirTva}>Le saisir ›</button>
        </p>
      )}
    </>
  );
}

function Attentes({ vue, aujourdhui, onRelancer }: {
  readonly vue: VueClient;
  readonly aujourdhui: DateISO;
  readonly onRelancer: (f: FactureSuivie<Recette>) => void;
}) {
  if (vue.dues.length === 0) return <p className={styles.note}>Rien, tout est réglé.</p>;
  return (
    <ul className={styles.elements}>
      {vue.dues.map((d) => (
        <li key={d.facture.recette.id}>
          <Attente due={d} habitude={vue.delai?.delaiMedian ?? null} aujourdhui={aujourdhui} onRelancer={onRelancer} />
        </li>
      ))}
    </ul>
  );
}

function Attente({ due, habitude, aujourdhui, onRelancer }: {
  readonly due: FactureDue;
  readonly habitude: number | null;
  readonly aujourdhui: DateISO;
  readonly onRelancer: (f: FactureSuivie<Recette>) => void;
}) {
  const { facture, depuis, probableLe, plusQueDHabitude } = due;
  const { recette, echeanceLe, joursDeRetard, statut } = facture;
  const enRetard = statut === 'en_retard';
  const { ttc } = montantsDeLaFacture(recette);
  const relances = recette.relancesLe?.length ?? 0;
  return (
    <>
      <p className={styles.entete}>
        <span>{recette.libelle || 'Facture'}</span>
        <Montant>{eur(recette.montant)}</Montant>
      </p>
      <p>
        {recette.numero ? `n° ${recette.numero}, é` : 'É'}mise le {jourEtMoisLong(recette.emiseLe as DateISO, aujourdhui)}
        {ttc !== null && <>, <Montant>{eur(ttc)}</Montant> TTC</>}
      </p>
      {echeanceLe !== null && (
        <p className={enRetard ? styles.souci : styles.attente}>
          Attendue le {jourEtMoisLong(echeanceLe, aujourdhui)}, {enRetard
            ? `en retard de ${enJours(joursDeRetard)}`
            : dansNJours(joursEntre(aujourdhui, echeanceLe))}
        </p>
      )}
      {statut === 'emise' && <p>Pas encore envoyée</p>}
      {probableLe !== null && <p>À son habitude, il paierait vers le {jourEtMoisLong(probableLe, aujourdhui)}.</p>}
      {plusQueDHabitude && habitude !== null && (
        <p className={styles.attente}>
          Elle attend depuis {enJours(depuis)}, plus que d’habitude ({enJours(habitude)}).
        </p>
      )}
      {relances > 0 && <p>Relancée {relances === 1 ? 'une fois' : `${relances} fois`}</p>}
      {enRetard && (
        <button type="button" className={boutons.actionPrincipale} onClick={() => onRelancer(facture)}>Relancer</button>
      )}
    </>
  );
}

function PourquoiLaMediane() {
  return (
    <Info libelle="Pourquoi la médiane plutôt que la moyenne">
      Le délai habituel est une médiane. Un client qui paie à 30 jours neuf fois
      et à 300 jours une fois n’est pas un client à 57 jours&nbsp;: la moyenne
      décrit un client qui n’existe pas. Le délai prévu est une intention,
      celui-ci est un constat.
    </Info>
  );
}

function PourquoiLePays() {
  return (
    <Info libelle="Pourquoi le pays du client compte">
      Une prestation vendue à un professionnel d’un autre État membre doit
      figurer dans la déclaration européenne de services, dès le premier euro et
      même en franchise en base. Sans le pays et le numéro de TVA du client,
      cette obligation reste invisible.
    </Info>
  );
}

function Paiements({ paiements, barres }: { readonly paiements: readonly PaiementDuClient[]; readonly barres: number }) {
  const verdict = verdictDesPaiements(paiements);
  if (verdict === null) return <p className={styles.note}>Aucune facture réglée, son délai n’est pas encore mesurable.</p>;
  const vus = paiements.slice(-barres);
  const haut = Math.max(1, ...vus.flatMap((p) => [p.jours, p.prevus]));
  const long = Math.max(...paiements.map((p) => p.jours));
  return (
    <>
      <p className={`${styles.verdict} ${styles[verdict.ton]}`}>{verdict.texte}</p>
      <div className={styles.graphe} role="img" aria-label={vus.map((p) =>
        `${moisEtAnnee(p.recette.emiseLe as DateISO)} : ${enJours(p.jours)}, prévu ${p.prevus}`).join(' ; ')}>
        {vus.map((p, i) => <Barre key={p.recette.id} paiement={p} haut={haut} avant={vus[i - 1]} />)}
      </div>
      <p className={styles.legende} aria-hidden="true">
        <span><i className={styles.cleBarre} />jours pour payer</span>
        {vus.some((p) => p.jours > p.prevus) && <span><i className={`${styles.cleBarre} ${styles.tardive}`} />en retard</span>}
        <span><i className={styles.cleDate} />date prévue</span>
      </p>
      <p className={styles.note}>
        {paiements.length > vus.length
          ? `Les ${vus.length} dernières des ${paiements.length} factures réglées`
          : `${combien(paiements.length, 'facture')} ${paiements.length > 1 ? 'réglées' : 'réglée'}`}, par mois
        d’émission. Le plus long&nbsp;: {enJours(long)}.
      </p>
    </>
  );
}

function Barre({ paiement, haut, avant }: {
  readonly paiement: PaiementDuClient;
  readonly haut: number;
  readonly avant: PaiementDuClient | undefined;
}) {
  const emise = paiement.recette.emiseLe as DateISO;
  const an = emise.slice(0, 4);
  const part = paiement.jours / haut;
  return (
    <span>
      <span className={styles.zone}>
        {/* Sous un quart de la hauteur, le nombre ne tient plus dans sa barre. */}
        <span className={`${styles.barre} ${paiement.jours > paiement.prevus ? styles.tardive : ''} ${part < 0.25 ? styles.basse : ''}`}
          style={{ height: `${part * 100}%` }}>
          <b>{paiement.jours}</b>
        </span>
        <span className={styles.prevue} style={{ bottom: `${paiement.prevus / haut * 100}%` }} />
      </span>
      <small data-axe>{(MOIS_COURTS[rangDuMois(emise)] ?? '').replace('.', '')}</small>
      {avant?.recette.emiseLe?.slice(0, 4) !== an && <small data-axe><b>{an}</b></small>}
    </span>
  );
}

function Missions({ vue, aujourdhui }: { readonly vue: VueClient; readonly aujourdhui: DateISO }) {
  const faits = useFaits((e) => e.faits);
  if (vue.missions.length === 0) {
    return <p className={styles.note}>Aucune mission. <a href="#/activite/missions">Ajouter une mission ›</a></p>;
  }
  // Le carnet de commandes juge l'état : le statut seul dirait « en cours » d'une mission finie hier.
  const lignes = etatDuCarnet(faits, new Date(`${aujourdhui}T12:00:00`)).lignes
    .filter((l) => vue.missions.some((m) => m.id === l.mission.id));
  return (
    <ul className={styles.elements}>
      {lignes.map((l) => <li key={l.mission.id}><UneMission ligne={l} aujourdhui={aujourdhui} /></li>)}
    </ul>
  );
}

function UneMission({ ligne, aujourdhui }: { readonly ligne: LigneDuCarnet; readonly aujourdhui: DateISO }) {
  const { mission, nom, etat } = ligne;
  const finaux = clientsFinaux(mission);
  const nouveau = prochainTarif(mission, aujourdhui);
  const pastille = pastilleDeLEtat(etat, aujourdhui);
  return (
    <>
      <p className={styles.entete}>
        <a href={`#/activite/missions-${encodeURIComponent(mission.id)}`}>{nom} ›</a>
        {mission.tjm > 0 && <span><Montant>{eur(mission.tjm)}</Montant> <small>/ jour</small></span>}
      </p>
      {finaux.length > 0 && <p>Pour {enumeration(finaux)}</p>}
      <p>{periode(mission, aujourdhui)}</p>
      {nouveau !== null && <p><Montant>{eur(nouveau.tjm)}</Montant> / jour dès le {jourEtMoisLong(nouveau.du, aujourdhui)}</p>}
      <p className={pastille.ton === 'ok' ? styles.bien : pastille.ton === 'attention' ? styles.attente : ''}>
        {pastille.texte.replace(/^[●◇○×] ?/u, '')}
        {pastille.montant !== undefined && <> <Montant>{eur(pastille.montant)}</Montant> {pastille.suite}</>}
      </p>
    </>
  );
}

function periode({ debut, fin }: Mission, aujourdhui: DateISO): string {
  if (debut === null) return fin === null ? 'Sans date' : `Jusqu’au ${jourEtMoisLong(fin, aujourdhui)}`;
  return fin === null
    ? `Depuis le ${jourEtMoisLong(debut, aujourdhui)}, sans date de fin`
    : `Du ${jourEtMoisLong(debut, aujourdhui)} au ${jourEtMoisLong(fin, aujourdhui)}`;
}

/** Le tarif déjà signé pour plus tard : le TJM affiché ne le dirait pas. */
function prochainTarif(m: Mission, aujourdhui: DateISO): { readonly du: DateISO; readonly tjm: number } | null {
  const suivants = m.entites.flatMap((e) => e.rythmes)
    .flatMap((r) => (r.du !== null && r.du > aujourdhui && typeof r.tjm === 'number' && r.tjm !== m.tjm
      ? [{ du: r.du, tjm: r.tjm }] : []))
    .sort((a, b) => a.du.localeCompare(b.du));
  return suivants[0] ?? null;
}

const LIEU = { teletravail: 'Télétravail', sur_site: 'Sur site' } as const;

function Coordonnees({ client, manqueTva }: { readonly client: Client; readonly manqueTva: boolean }) {
  const etranger = !estFrancais(client);
  const lignes: readonly (readonly [string, string, string])[] = [
    ['Courriel', client.email, 'à compléter'],
    ['Adresse', client.adresse, 'à compléter'],
    ['SIRET', client.siret, etranger ? '' : 'à compléter'],
    ['Pays', libellePays(client.pays), 'non renseigné'],
    ['N° de TVA', client.tvaIntracom, manqueTva ? 'manquant' : ''],
    ['Délai prévu', delaiPrevu(client.delaiPaiement), ''],
    ['Lieu habituel', client.lieuParDefaut == null ? '' : LIEU[client.lieuParDefaut as keyof typeof LIEU] ?? '', 'non précisé']
  ];
  return (
    <dl className={styles.coordonnees}>
      {lignes.filter(([, valeur, sinon]) => valeur !== '' || sinon !== '').map(([nom, valeur, sinon]) => (
        <div key={nom}>
          <dt>{nom}</dt>
          <dd className={valeur !== '' || nom === 'Lieu habituel' ? '' : sinon === 'manquant' ? styles.souci : styles.attente}>
            {valeur || sinon}
          </dd>
        </div>
      ))}
    </dl>
  );
}
