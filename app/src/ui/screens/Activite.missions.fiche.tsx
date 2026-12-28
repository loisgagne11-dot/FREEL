import type { ReactNode } from 'react';
import { arretDuClient } from '../../domain/calculs/clientsOperationnels.lecture';
import { joursEntre } from '../../domain/dates';
import { cleDuNom } from '../../domain/calculs/lignesFacturation';
import { JOURS_SEMAINE, type Rythme } from '../../domain/calculs/planning';
import type { DateISO } from '../../domain/types';
import { modifierMission } from '../../state/ecritures.activite';
import type { Mission } from '../../state/schema';
import type { LigneDuCarnet, ResteDUneAnnee } from '../../state/selecteurs.carnet';
import { useFaits } from '../../state/store';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { useToast } from '../components/Toasts';
import { eur, formaterJours } from '../format';
import { enumeration, lendemain, nomDuClient, suiteDesClients } from './Activite.clientsMission.lecture';
import { enJours, etatEnMots } from './Activite.missions.etat';
import { teinteDuClient } from './Activite.missions.frise';
import { MOIS_COURTS, clientsFinaux, jourEtMoisCourt, jourEtMoisLong } from './Activite.missions.lecture';
import { jour, rangDuMois } from './Activite.missions.titre';
import styles from './Activite.missions.module.css';

/**
 * La fiche d'une mission : son état et le geste qu'il appelle, ce qui reste à
 * produire, chez qui et à quel rythme, puis ce qu'elle a rapporté.
 *
 * Le tarif à venir et le rythme ne se voyaient qu'en ouvrant le formulaire :
 * une hausse signée pour janvier restait invisible jusqu'à la facture.
 */
export function FicheMission({ ligne: l, aujourdhui, telephone, onRetour, onOuvrirMission }: {
  readonly ligne: LigneDuCarnet;
  readonly aujourdhui: DateISO;
  readonly telephone: boolean;
  readonly onRetour: () => void;
  readonly onOuvrirMission: (id: string | null, viser?: 'rythme') => void;
}) {
  const m = l.mission;
  const prospect = m.statut === 'prospect';
  const plusieurs = m.entites.length > 1;
  const finaux = clientsFinaux(m);
  const dit = etatEnMots(l, aujourdhui);
  // Un arrêt à venir se lit dans les périodes ; « jusqu'au 30 juin, puis Studio »
  // serait faux d'un client qui a commencé en janvier.
  const suite = m.entites.some((e) => (arretDuClient(m, e) ?? aujourdhui) < aujourdhui) ? suiteDesClients(m) : null;
  const seul = m.entites[0];
  const periodes = plusieurs || seul === undefined ? [] : periodesAVenir(seul.rythmes, aujourdhui);
  const rythmesDifferents = new Set(periodes.map((r) => cleDuRythme(r))).size > 1;
  const rythme = periodes[0] ?? seul?.rythmes.at(-1);
  const modifier = (
    <button type="button" className={telephone ? styles.lien : styles.petit} onClick={() => onOuvrirMission(m.id)}>Modifier</button>
  );

  return (
    <section data-fiche className={`${styles.carte} ${styles.fiche}`} aria-label={`Fiche de ${l.nom}`}>
      {telephone && (
        <div className={styles.retour}>
          <button type="button" className={styles.lien} onClick={onRetour}>‹ Toutes les missions</button>{modifier}
        </div>
      )}
      <header>
        <div>
          <h2 tabIndex={-1}>{l.nom}</h2>
          {!plusieurs && finaux.length > 0 && <p>Client final : {enumeration(finaux)}</p>}
          <p>{finaux.length > 0 ? 'Client facturé' : 'Client'} : {m.clientNom || 'non renseigné'}</p>
        </div>
        {!telephone && modifier}
      </header>

      <p className={`${styles.etat} ${styles[dit.ton]}`}>
        {dit.avant}{dit.montant !== undefined && <><Montant>{eur(dit.montant)}</Montant> {dit.apres}</>}{dit.suite}
      </p>
      {suite !== null && <p className={styles.note}>{suite}</p>}
      <Geste ligne={l} geste={dit.geste} onOuvrirMission={onOuvrirMission} />

      {l.reste?.statut === 'publie' && <Reste ligne={l} jours={l.reste.valeur} />}

      {plusieurs && !prospect && <ParClient ligne={l} aujourdhui={aujourdhui} />}
      {rythmesDifferents && <Periodes rythmes={periodes} mission={m} aujourdhui={aujourdhui} />}

      <dl className={styles.faits}>
        <Fait nom={plusieurs ? 'Tarif de la mission' : 'Tarif'}>
          {m.tjm > 0 ? <><Montant>{eur(m.tjm)}</Montant> HT / jour</> : <span className={styles.attente}>à renseigner</span>}
          {!plusieurs && <TarifAVenir mission={m} aujourdhui={aujourdhui} />}
        </Fait>
        {!plusieurs && !rythmesDifferents && rythme !== undefined && (
          <Fait nom="Rythme"><Semaine rythme={rythme} /></Fait>
        )}
        <Fait nom="Dates"><Dates ligne={l} aujourdhui={aujourdhui} /></Fait>
        {m.referenceCommande != null && m.referenceCommande.trim() !== '' && <Fait nom="Commande">{m.referenceCommande}</Fait>}
      </dl>
      {!prospect && m.statut !== 'perdue' && (
        <h3 className={styles.titreBloc}>Depuis le début{m.debut !== null && `, le ${avecAnnee(m.debut, aujourdhui)}`}</h3>
      )}
      <dl className={styles.faits}>
        {l.joursFaits !== null
          ? (
            <Fait nom="Jours faits">
              {l.joursCommandes === null ? enJours(l.joursFaits)
                : `${formaterJours(l.joursFaits)} sur ${formaterJours(l.joursCommandes)} commandés`}
              {l.joursCommandes !== null && l.joursFaits > l.joursCommandes && (
                <small className={styles.attente}>{enJours(l.joursFaits - l.joursCommandes)} de plus que la commande</small>
              )}
            </Fait>
          )
          : l.joursCommandes !== null && <Fait nom="Volume envisagé">{enJours(l.joursCommandes)}</Fait>}
        {!prospect && m.statut !== 'perdue' && <Argent ligne={l} />}
      </dl>

      <nav className={styles.liens} aria-label="Aller plus loin">
        {prospect
          ? <Signer mission={m} />
          : (
            <>
              <a href="#/activite">Planning ›</a>
              {m.clientNom.trim() !== '' && (
                <>
                  <a href={`#/factures/client-${encodeURIComponent(m.clientNom)}`}>Factures ›</a>
                  <LienClient mission={m} nom={finaux.length > 0 ? 'Client facturé' : 'Client'} />
                </>
              )}
            </>
          )}
      </nav>
    </section>
  );
}

/** `jourEtMoisLong` tait l'année en cours ; en décembre, « depuis le 1er juin » laisse deviner laquelle. */
const avecAnnee = (d: DateISO, aujourdhui: DateISO): string =>
  `${jourEtMoisLong(d, aujourdhui)}${d.slice(0, 4) === aujourdhui.slice(0, 4) ? ` ${d.slice(0, 4)}` : ''}`;

function Fait({ nom, children }: { readonly nom: ReactNode; readonly children: ReactNode }) {
  return <div><dt>{nom}</dt><dd>{children}</dd></div>;
}

/** Le geste que l'état appelle, et lui seul : une fiche sans rien à faire n'a pas de bouton. */
function Geste({ ligne: l, geste, onOuvrirMission }: {
  readonly ligne: LigneDuCarnet;
  readonly geste: ReturnType<typeof etatEnMots>['geste'];
  readonly onOuvrirMission: (id: string | null, viser?: 'rythme') => void;
}) {
  const signaler = useToast();
  if (geste === 'prolonger') {
    return (
      <button type="button" className={styles.petit} onClick={() => onOuvrirMission(l.mission.id, 'rythme')}>
        {l.dernierJour === null ? 'Donner un rythme' : 'Prolonger le rythme'}
      </button>
    );
  }
  // La page Factures et non un brouillon : elle sait si le mois est déjà facturé, ou commencé.
  if (geste === 'facturer') return <a className={styles.petit} href="#/factures">Préparer la facture</a>;
  if (geste !== 'clore') return null;
  return (
    <button type="button" className={styles.petit} onClick={() => {
      modifierMission(l.mission.id, { statut: 'terminee' });
      signaler('Mission terminée. « Modifier » la rouvre.');
    }}>
      Clore la mission
    </button>
  );
}

function Signer({ mission }: { readonly mission: Mission }) {
  const signaler = useToast();
  return (
    <button type="button" className={styles.lien} onClick={() => {
      // Comme le formulaire : une mission signée n'a plus de chances d'aboutir à estimer.
      modifierMission(mission.id, { statut: 'active', probabilite: null });
      signaler('Mission signée : elle entre au planning. « Modifier » revient en arrière.');
    }}>
      La mission est signée ›
    </button>
  );
}

function LienClient({ mission: m, nom }: { readonly mission: Mission; readonly nom: string }) {
  const clients = useFaits((e) => e.faits.clients);
  const fiche = clients.find((c) => c.id === m.clientId) ?? clients.find((c) => cleDuNom(c.nom) === cleDuNom(m.clientNom));
  return <a href={`#/factures/clients-${encodeURIComponent(fiche?.id ?? `nom:${m.clientNom}`)}`}>{nom} ›</a>;
}

function Reste({ ligne: l, jours }: { readonly ligne: LigneDuCarnet; readonly jours: number }) {
  const commandes = l.joursCommandes;
  const repos = useFaits((e) => e.faits.joursDeReposParAn);
  const poses = l.parAnnee.reduce((s, a) => s + a.congesPoses, 0);
  const conges = poses + l.parAnnee.reduce((s, a) => s + a.congesAPoser, 0);
  return (
    <div className={styles.reste}>
      <dl>
        <div><dt>Reste à produire <small className={styles.periode}>{commandes === null ? periodeDuReste(l.parAnnee) : 'sur la commande, moins les jours faits'}</small></dt>
          <dd>{l.mission.tjm <= 0 && l.valeurDuReste === 0 && jours > 0
            ? '—' : <><Montant>{eur(l.valeurDuReste ?? 0)}</Montant> <em>HT</em></>}</dd></div>
        <div><dt className={styles.horsEcran}>En jours</dt><dd>{formaterJours(jours)} <em>{jours >= 2 ? 'jours' : 'jour'}</em></dd></div>
      </dl>
      {commandes !== null && commandes > 0 && l.joursFaits !== null && (
        <span className={styles.avancement} aria-hidden="true">
          <i className={l.joursFaits > commandes ? styles.depasse : undefined}
            style={{ width: `${Math.min(100, (l.joursFaits / commandes) * 100)}%` }} />
        </span>
      )}
      {l.parAnnee.length > 1 && commandes === null && (
        <ul className={styles.annees} aria-label="Par année">
          {l.parAnnee.map((a) => (
            <li key={a.annee}><b>{a.annee}</b><span>{enJours(a.jours)}</span><span><Montant>{eur(a.valeur)}</Montant> HT</span></li>
          ))}
        </ul>
      )}
      {/* Le volume commandé reste dû en entier : aucun congé n'en est retiré. */}
      {commandes === null && conges >= 0.05 && (
        <p className={styles.conges}>
          <span>Congés déjà retirés <Info libelle="Comment les congés sont retirés">
            Tes {formaterJours(repos)} jours de repos par an, dans Réglages, sont ôtés des mois à venir, un douzième par mois.
            Un congé que tu poses au planning en prend la place&nbsp;: il ne compte pas deux fois. Les jours fériés sont ôtés aussi.
          </Info></span><b>{enJours(conges)}{poses > 0 && <small>dont {formaterJours(poses)} déjà posé{poses >= 2 ? 's' : ''}</small>}</b>
        </p>
      )}
    </div>
  );
}

/** « du 29 déc. 2026 au 31 déc. 2027 » : sans elle, rien ne disait sur quoi portaient les jours et le montant. */
export function periodeDuReste(annees: readonly ResteDUneAnnee[]): string {
  const du = annees.map((a) => a.du).sort()[0];
  const au = annees.map((a) => a.au).sort().at(-1);
  if (du === undefined || au === undefined) return '';
  const dire = (d: DateISO, an: boolean) => `${jour(d)} ${MOIS_COURTS[rangDuMois(d)] ?? ''}${an ? ` ${d.slice(0, 4)}` : ''}`;
  return `du ${dire(du, du.slice(0, 4) !== au.slice(0, 4))} au ${dire(au, true)}`;
}

function ParClient({ ligne: l, aujourdhui }: { readonly ligne: LigneDuCarnet; readonly aujourdhui: DateISO }) {
  const total = l.parClient.reduce((s, c) => s + c.jours, 0);
  const autreTotal = l.reste?.statut === 'publie' && Math.abs(total - l.reste.valeur) > 0.01;
  return (
    <div className={styles.clients}>
      {/* Avec un volume commandé, le reste se compte sur la commande et ceci sur le
          planning : sans le dire, deux sommes différentes se liraient comme une erreur. */}
      {autreTotal && <p className={styles.note}>Déjà posé au planning, par client final :</p>}
      {l.parClient.map(({ entite, jours, valeur }, i) => {
        const aVenir = periodesAVenir(entite.rythmes, aujourdhui);
        return (
          <section key={entite.id}>
            <h3>
              <span><i className={`${styles.point} ${styles[`k${teinteDuClient(i)}`]}`} aria-hidden="true" />{nomDuClient(entite, i, l.mission.clientNom)}</span>
              <small>{jours > 0 ? <><b><Montant>{eur(valeur)}</Montant></b> HT, {formaterJours(jours)} j</> : 'plus aucun jour prévu'}</small>
            </h3>
            {aVenir.length > 0 && <Periodes rythmes={aVenir} mission={l.mission} aujourdhui={aujourdhui} />}
          </section>
        );
      })}
    </div>
  );
}

/** « 31 mars » ; l'année seulement au-delà de douze mois, où le jour seul tromperait. */
const court = (d: DateISO, aujourdhui: DateISO): string => (joursEntre(aujourdhui, d) > 365
  ? jourEtMoisCourt(d, aujourdhui) : `${jour(d)} ${MOIS_COURTS[rangDuMois(d)] ?? ''}`);

function Periodes({ rythmes, mission, aujourdhui }: {
  readonly rythmes: readonly Rythme[]; readonly mission: Mission; readonly aujourdhui: DateISO;
}) {
  return (
    <ul className={styles.periodes} aria-label="Périodes à venir">
      {rythmes.map((r) => (
        <li key={r.du}>
          <span>{r.du <= aujourdhui ? `jusqu’au ${court(r.au, aujourdhui)}`
            : `${court(r.du, aujourdhui)} au ${court(r.au, aujourdhui)}`}</span>
          <Semaine rythme={r} />
          <span>{(r.tjm ?? mission.tjm) > 0 && <Montant>{eur(r.tjm ?? mission.tjm)}</Montant>}</span>
        </li>
      ))}
    </ul>
  );
}

const LONGS = { lun: 'lundi', mar: 'mardi', mer: 'mercredi', jeu: 'jeudi', ven: 'vendredi', sam: 'samedi', dim: 'dimanche' } as const;

/** La semaine en sept lettres au plus : plein, à moitié, vide. Le week-end ne paraît que s'il est travaillé. */
function Semaine({ rythme }: { readonly rythme: Rythme }) {
  const jours = JOURS_SEMAINE.filter((j, i) => i < 5 || (rythme.parJour[j] ?? 0) > 0);
  const dits = jours.flatMap((j) => {
    const q = rythme.parJour[j] ?? 0;
    return q <= 0 ? [] : [q < 1 ? `${LONGS[j]} à mi-temps` : LONGS[j]];
  });
  return (
    <span className={styles.semaine} role="img" aria-label={dits.length === 0 ? 'aucun jour' : enumeration(dits)}>
      {jours.map((j) => {
        const q = rythme.parJour[j] ?? 0;
        return <i key={j} className={q >= 1 ? styles.jour : q > 0 ? styles.demi : undefined}>{LONGS[j].charAt(0).toUpperCase()}</i>;
      })}
    </span>
  );
}

const cleDuRythme = (r: Rythme): string => JOURS_SEMAINE.map((j) => r.parJour[j] ?? 0).join();

/** Les périodes pas encore finies ; douze lignes « un mois par ligne » identiques n'en font qu'une. */
export function periodesAVenir(rythmes: readonly Rythme[], aujourdhui: DateISO): readonly Rythme[] {
  const unies: Rythme[] = [];
  for (const r of [...rythmes].sort((a, b) => a.du.localeCompare(b.du))) {
    if (r.au < aujourdhui || cleDuRythme(r) === '0,0,0,0,0,0,0') continue;
    const avant = unies.at(-1);
    if (avant !== undefined && lendemain(avant.au) === r.du && avant.tjm === r.tjm && cleDuRythme(avant) === cleDuRythme(r)) {
      unies[unies.length - 1] = { ...avant, au: r.au };
    } else unies.push(r);
  }
  return unies;
}

/** Le tarif déjà signé pour plus tard. */
function TarifAVenir({ mission: m, aujourdhui }: { readonly mission: Mission; readonly aujourdhui: DateISO }) {
  const suivant = m.entites.flatMap((e) => e.rythmes)
    .filter((r) => r.du > aujourdhui && r.tjm !== null && r.tjm !== m.tjm)
    .sort((a, b) => a.du.localeCompare(b.du))[0];
  return suivant?.tjm == null ? null
    : <small><Montant>{eur(suivant.tjm)}</Montant> dès le {jourEtMoisLong(suivant.du, aujourdhui)}</small>;
}

function Dates({ ligne: l, aujourdhui }: { readonly ligne: LigneDuCarnet; readonly aujourdhui: DateISO }) {
  const { debut, reconduction, preavisFinJours, statut } = l.mission;
  const fin = statut === 'active' ? l.echeance : l.mission.fin;
  const mois = reconduction?.dureeMois ?? 0;
  const jusqua = fin === null ? 'sans date de fin' : `au ${jourEtMoisLong(fin, aujourdhui)}`;
  return (
    <>
      {debut === null ? 'début à renseigner' : `du ${jourEtMoisLong(debut, aujourdhui)}`}
      <small>{jusqua}{mois >= 1 && `, reconduite ${mois === 1 ? 'tous les mois' : `tous les ${mois} mois`}`}</small>
      {preavisFinJours !== null && preavisFinJours !== undefined && statut === 'active' && (
        <small>préavis de {enJours(preavisFinJours)}</small>
      )}
    </>
  );
}

function Argent({ ligne: l }: { readonly ligne: LigneDuCarnet }) {
  return (
    <>
      <Fait nom={(
        <>
          Facturé
          <Info libelle="Comment les montants sont rattachés">
            Une facture revient à la mission dont elle porte la commande, sinon à
            celle qui courait dans sa période. Deux missions d’un même client
            menées en même temps ne se départagent pas&nbsp;: le montant est alors
            celui du client, et c’est écrit. Les jours faits viennent du planning,
            jusqu’à aujourd’hui inclus.
          </Info>
        </>
      )}>
        {l.facture !== 0 ? <><Montant>{eur(l.facture)}</Montant> HT</> : 'rien encore'}
        {l.missionsQuiPartagent > 1 && (
          <small>partagé avec {l.missionsQuiPartagent - 1} autre{l.missionsQuiPartagent > 2 ? 's' : ''} mission{l.missionsQuiPartagent > 2 ? 's' : ''}</small>
        )}
      </Fait>
      <Fait nom="Encaissé">
        {l.encaisse !== 0 ? <><Montant>{eur(l.encaisse)}</Montant> HT</> : 'rien encore'}
        {l.resteARentrer > 0 && <small className={styles.attente}>reste <Montant>{eur(l.resteARentrer)}</Montant> HT à encaisser</small>}
      </Fait>
    </>
  );
}
