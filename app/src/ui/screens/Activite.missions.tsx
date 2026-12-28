import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { type DateISO, type Mois, moisDe } from '../../domain/types';
import { useFaits } from '../../state/store';
import {
  type EtatDuCarnet, type LigneDuCarnet, type MoisDuCarnet, douzeMois, etatDuCarnet, totalDeLAnnee
} from '../../state/selecteurs.carnet';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { PasDAnnee } from '../components/PasDAnnee';
import { Vide } from '../components/Vide';
import { eur, formaterJours } from '../format';
import { useTelephone } from '../useTelephone';
import { enumeration, nomDuClient } from './Activite.clientsMission.lecture';
import { type EtatEnMots, dansCombien, enJours, etatEnMots, planningVideApres } from './Activite.missions.etat';
import { FicheMission, periodeDuReste } from './Activite.missions.fiche';
import {
  Axe, Barre, BarreDuClient, Charge, Legende, resumeDesDouzeMois, teinteDuClient
} from './Activite.missions.frise';
import { jourEtMoisLong } from './Activite.missions.lecture';
import styles from './Activite.missions.module.css';

/**
 * L'onglet Missions, d'après la planche `docs/design/direction/missions.html`
 * (validée le 23/12, décision 62).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE MISSION, UNE LIGNE, SA FICHE À CÔTÉ
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La page d'avant montrait chaque mission deux fois, une barre dans une frise
 * et une ligne dans un tableau, et il fallait rapprocher les deux à la couleur.
 * Ici la barre est SUR la ligne de sa mission, et tout ce que le tableau tassait
 * en huit colonnes se lit dans la fiche : tarif, jours faits, facturé, encaissé.
 *
 * Le titre ne dit plus « Couvert, sans date de fin » : c'était vrai du contrat
 * et faux du travail, dont le planning s'arrêtait en juin. « Planifié
 * jusqu'au » répond à la même question avec un jour.
 *
 * Les mois se lisent une ANNÉE à la fois, de janvier à décembre (décision 81).
 * Douze mois glissants montraient décembre à novembre pendant que la fiche
 * comptait jusqu'au 31 décembre : personne ne pouvait dire de quand à quand
 * couraient ses jours.
 *
 * Tout vient d'`etatDuCarnet` et de `douzeMois` : la Synthèse, la fiche d'un
 * client et cette page lisent le même reste à produire.
 */
export type VueDesMissions = 'liste' | 'mois';

export function OngletMissions(
  { choisie, vue, onChoisir, onOuvrirMission }: {
    /** La mission dont la fiche est ouverte ; `''` : aucune au téléphone, la première au bureau. */
    readonly choisie: string;
    /** Au téléphone seulement : la liste, ou les mois d'une année. */
    readonly vue: VueDesMissions;
    readonly onChoisir: (id: string) => void;
    readonly onOuvrirMission: (id: string | null, viser?: 'rythme') => void;
  }
) {
  const faits = useFaits((e) => e.faits);
  const etat = useMemo(() => etatDuCarnet(faits), [faits]);
  const telephone = useTelephone();
  const annees = anneesDesMissions(etat);
  const [annee, setAnnee] = useState(() => anneeAOuvrir(etat));
  const premier = `${annee}-01` as Mois;
  const mois = useMemo(() => douzeMois(faits, premier, etat.aujourdhui), [faits, premier, etat.aujourdhui]);

  const conteneur = useRef<HTMLDivElement>(null);
  const groupes = useMemo(() => ranger(etat.lignes), [etat]);
  const { enCours, prospects, closes } = groupes;
  const visee = etat.lignes.find((l) => l.mission.id === choisie);
  const montree = visee ?? (telephone ? undefined : enCours[0] ?? prospects[0] ?? closes[0]);

  /* Au téléphone, la fiche prend la place de la liste : le focus suit, sans quoi
     il retomberait en haut de la page à chaque aller et à chaque retour. */
  const avant = useRef(choisie);
  useEffect(() => {
    if (avant.current === choisie) return;
    const quittee = avant.current;
    avant.current = choisie;
    if (!telephone) {
      /* Sous 1 320 px, la fiche est SOUS la liste : choisir une mission n'avait
         pas l'air de répondre. Elle ne bouge que si elle est hors de l'écran. */
      const fiche = conteneur.current?.querySelector<HTMLElement>('[data-fiche]');
      if (choisie !== '' && fiche != null && fiche.getBoundingClientRect().top > window.innerHeight - 120) {
        fiche.scrollIntoView?.({ block: 'start' });
      }
      return;
    }
    const cible = choisie !== ''
      ? conteneur.current?.querySelector<HTMLElement>('[data-fiche] h2')
      : [...(conteneur.current?.querySelectorAll<HTMLElement>('[data-mission]') ?? [])].find((e) => e.dataset['mission'] === quittee);
    cible?.focus();
    // Absent de jsdom.
    cible?.scrollIntoView?.({ block: choisie !== '' ? 'center' : 'nearest' });
  }, [choisie, telephone]);

  if (faits.missions.length === 0) {
    return (
      <section className={styles.carte} aria-label="Tes missions">
        <Vide
          message="Aucune mission enregistrée. Une mission porte le tarif journalier, les dates et le rythme qui remplissent ton planning."
          action={(
            <button type="button" className={styles.bouton} onClick={() => onOuvrirMission(null)}>
              Ajouter une mission
            </button>
          )}
        />
      </section>
    );
  }

  const teintes = new Map(enCours.map((l, i) => [l.mission.id, (i % 4) + 1]));
  const commun: Commun = { etat, premier, mois, teintes, telephone, choisie: montree?.mission.id, onChoisir };
  const fiche = montree === undefined ? null : (
    <FicheMission key={montree.mission.id} ligne={montree} aujourdhui={etat.aujourdhui} telephone={telephone}
      onRetour={() => onChoisir('')} onOuvrirMission={onOuvrirMission} />
  );
  const pas = <PasDAnnee annee={annee} annees={annees} onAnnee={setAnnee} />;

  return (
    <div ref={conteneur} className={styles.onglet} role="region" aria-label="Tes missions">
      {!(telephone && (visee !== undefined || vue === 'mois')) && <Bandeau etat={etat} groupes={groupes} telephone={telephone} />}
      {telephone && visee !== undefined ? fiche
        : telephone && vue === 'mois' ? <DouzeMoisAuTelephone {...commun} groupes={groupes} pas={pas} />
          : telephone ? <Liste {...commun} groupes={groupes} />
            : (
              <div className={styles.deux}>
                <DouzeMois {...commun} groupes={groupes} pas={pas} />
                {fiche}
              </div>
            )}
    </div>
  );
}

interface Groupes {
  readonly enCours: readonly LigneDuCarnet[];
  readonly prospects: readonly LigneDuCarnet[];
  readonly closes: readonly LigneDuCarnet[];
}

/** Les signées, ce qui reste à produire du plus grand au plus petit ; les prospects ; ce qui est clos. */
export function ranger(lignes: readonly LigneDuCarnet[]): Groupes {
  const de = (...statuts: readonly string[]) => lignes.filter((l) => statuts.includes(l.mission.statut));
  return {
    enCours: de('active').sort((a, b) => (b.valeurDuReste ?? 0) - (a.valeurDuReste ?? 0)),
    prospects: de('prospect'),
    closes: de('terminee', 'perdue').sort((a, b) => b.facture - a.facture)
  };
}

const combien = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** Les quatre nombres de tête ; les deux premiers seulement au téléphone, où la liste dit les autres. */
function Bandeau({ etat, groupes, telephone }: {
  readonly etat: EtatDuCarnet; readonly groupes: Groupes; readonly telephone: boolean;
}) {
  const { carnet, aujourdhui, dernierJour } = etat;
  const { enCours, prospects } = groupes;
  const compte = carnet.signees > carnet.sansFinFixee.length;
  const fins = enCours.filter((l) => l.echeance !== null && l.echeance >= aujourdhui)
    .sort((a, b) => (a.echeance as string).localeCompare(b.echeance as string));
  const prochaine = fins[0];
  const sansFin = enCours.filter((l) => l.mission.fin === null).length;
  const joursEnVue = prospects.reduce((s, l) => s + (l.joursCommandes ?? 0), 0);
  return (
    <dl className={`${styles.carte} ${styles.bandeau}`}>
      <Nombre nom="Reste à produire"
        valeur={compte ? <><Montant>{eur(carnet.euros)}</Montant> <em>HT</em></> : '—'}>
        {carnet.signees === 0 ? 'aucune mission signée' : (
          <>
            {compte && `${enJours(carnet.jours)} signé${carnet.jours >= 2 ? 's' : ''}, congés retirés`}
            {carnet.sansFinFixee.length > 0 && `${compte ? ', hors ' : ''}${enumeration(carnet.sansFinFixee)}${compte ? ' (aucun jour au planning)' : ' : aucun jour au planning'}`}
            {carnet.sansTarif.length > 0 && `, ${enumeration(carnet.sansTarif)} sans tarif`}
            {/* Un volume commandé n'a pas de dates à lui : celles du planning n'en diraient qu'une partie.
                Au téléphone, « Planifié jusqu'au » est juste à côté, et la fiche porte les dates. */}
            {compte && !telephone && enCours.every((l) => l.joursCommandes === null) && (
              <small className={styles.periode}>{periodeDuReste(enCours.flatMap((l) => l.parAnnee))}</small>
            )}
          </>
        )}
      </Nombre>
      <Nombre nom="Planifié jusqu’au" valeur={dernierJour === null ? '—' : jourEtMoisLong(dernierJour, aujourdhui)}>
        {dernierJour === null ? 'aucun jour à venir' : dansCombien(aujourdhui, dernierJour)}
      </Nombre>
      {!telephone && (
        <>
          <Nombre nom="Prochaine fin de mission"
            valeur={prochaine?.echeance == null ? (enCours.length === 0 ? '—' : 'Aucune date') : jourEtMoisLong(prochaine.echeance, aujourdhui)}>
            {prochaine === undefined
              ? sansFin > 0 ? `${combien(sansFin, 'mission')} sans date de fin` : 'aucune mission en cours'
              : `${prochaine.nom}${(prochaine.mission.reconduction?.dureeMois ?? 0) >= 1 ? ', reconduite sauf avis' : ''}`}
          </Nombre>
          <Nombre nom="Prospects" valeur={prospects.length === 0 ? 'Aucun' : String(prospects.length)}>
            {prospects.length === 0 ? 'rien en discussion' : joursEnVue > 0 ? `${enJours(joursEnVue)}, non comptés` : 'non comptés'}
          </Nombre>
        </>
      )}
    </dl>
  );
}

function Nombre({ nom, valeur, children }: {
  readonly nom: string; readonly valeur: ReactNode; readonly children: ReactNode;
}) {
  return <div><dt>{nom}</dt><dd>{valeur}</dd><dd>{children}</dd></div>;
}

/** Un contrat daté 2099 par erreur ne doit pas donner soixante-dix années à feuilleter. */
const ANNEES_MAX = 10;

/** Les années où une mission a quelque chose : de la première commencée à la dernière finie ou planifiée. */
function anneesDesMissions(etat: EtatDuCarnet): readonly number[] {
  const la = Number(etat.aujourdhui.slice(0, 4));
  const toutes = etat.lignes.flatMap((l) => [l.mission.debut, l.mission.fin, l.dernierJour])
    .flatMap((d) => (d === null ? [] : [Number(d.slice(0, 4))])).filter((a) => Math.abs(a - la) <= ANNEES_MAX);
  const de = Math.min(la, ...toutes);
  return Array.from({ length: Math.max(la, ...toutes) - de + 1 }, (_, i) => de + i);
}

/** En décembre, l'année en cours n'a plus que des jours faits : la suivante s'ouvre, si elle a des jours. */
function anneeAOuvrir(etat: EtatDuCarnet): number {
  const la = Number(etat.aujourdhui.slice(0, 4));
  const suivante = etat.lignes.some((l) => l.parAnnee.some((a) => a.annee === la + 1));
  return etat.aujourdhui.slice(5, 7) === '12' && suivante ? la + 1 : la;
}

/** Le calcul entre les jours du dessin et ceux de la fiche ; une étape à zéro ne s'écrit pas. */
function Total({ etat, mois }: AvecGroupes) {
  const t = totalDeLAnnee(etat, mois);
  if (t.planning === 0) return null;
  // Un mois déduit des factures l'est aussi dans la somme.
  const environ = mois.some((m) => m.estime) ? '≈ ' : '';
  const moins = (nom: ReactNode, n: number, signe = '') => (n < 0.05 ? null : <div><dt>{nom}</dt><dd>− {signe}{formaterJours(n)}</dd></div>);
  return (
    <dl className={styles.total} aria-label={`Le calcul de ${t.annee}`}>
      <div><dt>Au planning</dt><dd>{environ}{formaterJours(t.planning)} <em>{t.planning >= 2 ? 'jours' : 'jour'}</em></dd></div>
      {moins('Déjà faits', t.faits, environ)}
      {moins('Congés à poser', t.congesAPoser)}
      {moins((
        <>
          Pas comptés
          <Info libelle="Les jours qui ne sont pas comptés">
            Une mission sans date de fin se compte sur douze mois&nbsp;: les jours posés plus loin
            attendent. Ceux posés après la fin d’une mission ne sont couverts par aucun contrat.
          </Info>
        </>
      ), t.horsCompte)}
      <div>
        <dt>À produire en {t.annee}</dt>
        <dd>{formaterJours(t.aProduire)} <em>{t.aProduire >= 2 ? 'jours' : 'jour'}</em></dd>
        {t.valeur > 0 && <dd><Montant>{eur(t.valeur)}</Montant> <em>HT</em></dd>}
      </div>
    </dl>
  );
}

interface Commun {
  readonly etat: EtatDuCarnet;
  readonly premier: Mois;
  readonly mois: readonly MoisDuCarnet[];
  readonly teintes: ReadonlyMap<string, number>;
  readonly telephone: boolean;
  readonly choisie: string | undefined;
  readonly onChoisir: (id: string) => void;
}

type AvecGroupes = Commun & { readonly groupes: Groupes; readonly pas?: ReactNode };

const TITRE_DES_CLOSES = (closes: readonly LigneDuCarnet[]): string =>
  (closes.some((l) => l.mission.statut === 'perdue')
    ? closes.some((l) => l.mission.statut === 'terminee') ? 'Terminées et perdues' : 'Perdues'
    : 'Terminées');

function Groupe({ nom, nombre, aCote }: { readonly nom: string; readonly nombre: number; readonly aCote?: string }) {
  return <h3 className={styles.groupe}><span>{nom} <small>{nombre}</small></span>{aCote !== undefined && <small>{aCote}</small>}</h3>;
}

export function PhraseDEtat({ etat }: { readonly etat: EtatEnMots }) {
  return (
    <>
      {etat.avant}
      {etat.montant !== undefined && <><Montant>{eur(etat.montant)}</Montant> {etat.apres}</>}
    </>
  );
}

function UneLigne({ ligne: l, etat, premier, teintes, telephone, choisie, onChoisir, dates }: Commun & {
  readonly ligne: LigneDuCarnet;
  /** Close, elle n'a plus rien sur l'axe : ses dates prennent la place de la barre. */
  readonly dates?: boolean;
}) {
  const dit = etatEnMots(l, etat.aujourdhui);
  const teinte = teintes.get(l.mission.id) ?? 0;
  const active = !telephone && l.mission.id === choisie;
  const plusieurs = l.mission.entites.length > 1 && dates !== true && !telephone;
  return (
    <li>
      <button type="button" data-mission={l.mission.id} aria-current={active || undefined}
        className={`${styles.ligne} ${active ? styles.active : ''}`} onClick={() => onChoisir(l.mission.id)}>
        <span className={styles.nom}>
          {telephone && teinte > 0 && <i className={`${styles.point} ${styles[`k${teinte}`]}`} aria-hidden="true" />}
          <span><b>{l.nom}</b> <small className={styles[dit.ton]}><PhraseDEtat etat={dit} /></small></span>
        </span>
        {telephone ? <><Valeur ligne={l} /><Chevron /></>
          : dates === true ? <span className={styles.dates}>{datesDe(l, etat.aujourdhui)}</span>
            : <Barre ligne={l} premier={premier} aujourdhui={etat.aujourdhui} teinte={teinte} />}
      </button>
      {plusieurs && l.mission.entites.map((e, i) => (
        <div key={e.id} className={styles.sousLigne}>
          <span><i className={`${styles.point} ${styles[`k${teinteDuClient(i)}`]}`} aria-hidden="true" />{nomDuClient(e, i, l.mission.clientNom)}</span>
          <BarreDuClient entite={e} premier={premier} aujourdhui={etat.aujourdhui} teinte={teinteDuClient(i)} />
        </div>
      ))}
    </li>
  );
}

function datesDe(l: LigneDuCarnet, aujourdhui: DateISO): string {
  const { debut, fin } = l.mission;
  const quand = debut !== null && fin !== null ? `${jourEtMoisLong(debut, aujourdhui)} au ${jourEtMoisLong(fin, aujourdhui)}`
    : fin !== null ? `jusqu’au ${jourEtMoisLong(fin, aujourdhui)}` : debut !== null ? `depuis le ${jourEtMoisLong(debut, aujourdhui)}` : '';
  return [quand, l.joursFaits !== null && l.joursFaits > 0 ? enJours(l.joursFaits) : ''].filter((t) => t !== '').join(', ');
}

function Valeur({ ligne: l }: { readonly ligne: LigneDuCarnet }) {
  if (l.mission.statut === 'active' && l.reste?.statut === 'publie' && l.reste.valeur > 0) {
    return (
      <span className={styles.valeur}>
        {l.valeurDuReste !== null && l.valeurDuReste > 0 && <Montant>{eur(l.valeurDuReste)}</Montant>}
        <small>{enJours(l.reste.valeur)}</small>
      </span>
    );
  }
  if (l.mission.statut === 'prospect') {
    return <span className={styles.valeur}><small>{l.joursCommandes === null ? '' : enJours(l.joursCommandes)}</small></span>;
  }
  return <span className={styles.valeur}>{l.mission.statut !== 'active' && l.facture > 0 && <Montant>{eur(l.facture)}</Montant>}</span>;
}

function Closes({ groupes, ...commun }: AvecGroupes) {
  const { closes } = groupes;
  const [deplie, setDeplie] = useState(false);
  if (closes.length === 0) return null;
  // La mission montrée à côté n'est jamais cachée dans un pli.
  const ouvert = deplie || (!commun.telephone && closes.some((l) => l.mission.id === commun.choisie));
  return (
    <>
      <button type="button" className={styles.pli} aria-expanded={ouvert} onClick={() => setDeplie(!ouvert)}>
        <span>{TITRE_DES_CLOSES(closes)} <small>{closes.length}</small></span>
        <span className={styles.valeur}><Montant>{eur(commun.etat.factureDesCloses)}</Montant><small>HT facturés</small></span>
        <Chevron bas={!ouvert} haut={ouvert} />
      </button>
      {ouvert && <ul className={styles.liste}>{closes.map((l) => <UneLigne key={l.mission.id} {...commun} ligne={l} dates />)}</ul>}
    </>
  );
}

function resume({ etat, mois, groupes }: AvecGroupes): string {
  return resumeDesDouzeMois([...groupes.enCours, ...groupes.prospects], mois, etat.visibilite, etat.aujourdhui);
}

function LegendeDe({ etat, mois, groupes }: AvecGroupes) {
  const { enCours, prospects } = groupes;
  return (
    <Legende
      vide={enCours.some((l) => planningVideApres(l, etat.aujourdhui) !== null || (l.mission.reconduction?.dureeMois ?? 0) >= 1)}
      prospect={prospects.length > 0}
      estime={mois.some((m) => m.estime)}
      semaine={enCours.some((l) => l.mission.entites.length > 1)}
    />
  );
}

function DouzeMois(p: AvecGroupes) {
  const { groupes, mois, etat, pas, ...reste } = p;
  const { enCours, prospects } = groupes;
  const commun = { ...reste, etat, mois };
  const courant = moisDe(etat.aujourdhui);
  return (
    <section className={styles.carte} aria-labelledby="missions-douze-mois">
      <div className={styles.entete}><h2 id="missions-douze-mois">Mois par mois</h2>{pas}</div>
      <div className={styles.tete}>
        <Groupe nom="En cours" nombre={enCours.length} />
        <Axe mois={mois} courant={courant} telephone={false} />
      </div>
      {enCours.length === 0
        ? <p className={styles.note}>Aucune mission signée.</p>
        : <ul className={styles.liste}>{enCours.map((l) => <UneLigne key={l.mission.id} {...commun} ligne={l} />)}</ul>}
      {prospects.length > 0 && (
        <>
          <Groupe nom="Prospects" nombre={prospects.length} />
          <ul className={styles.liste}>{prospects.map((l) => <UneLigne key={l.mission.id} {...commun} ligne={l} />)}</ul>
        </>
      )}
      <div className={styles.pied}>
        <p>Jours au planning<small>et part des jours ouvrés en %, congés posés retirés</small></p>
        <Charge mois={mois} courant={courant} resume={resume(p)} />
      </div>
      <Total {...p} />
      <LegendeDe {...p} />
      <Closes {...commun} groupes={groupes} />
    </section>
  );
}

function Liste({ groupes, ...commun }: AvecGroupes) {
  const { enCours, prospects } = groupes;
  return (
    <section className={styles.carte} aria-label="La liste">
      <Groupe nom="En cours" nombre={enCours.length} aCote="reste à produire, HT" />
      <ul className={styles.liste}>{enCours.map((l) => <UneLigne key={l.mission.id} {...commun} ligne={l} />)}</ul>
      {prospects.length > 0 && (
        <>
          <Groupe nom="Prospects" nombre={prospects.length} aCote="non comptés" />
          <ul className={styles.liste}>{prospects.map((l) => <UneLigne key={l.mission.id} {...commun} ligne={l} />)}</ul>
        </>
      )}
      <Closes {...commun} groupes={groupes} />
    </section>
  );
}

function DouzeMoisAuTelephone(p: AvecGroupes) {
  const { groupes, mois, etat, premier, teintes, pas } = p;
  const courant = moisDe(etat.aujourdhui);
  return (
    <section className={styles.carte} aria-label="Mois par mois">
      <div className={styles.entete}><h2>Mois par mois</h2>{pas}</div>
      <p className={styles.titreCharge}>Jours au planning<small>et part des jours ouvrés en %, congés posés retirés</small></p>
      <Charge mois={mois} courant={courant} resume={resume(p)} />
      <Axe mois={mois} courant={courant} telephone />
      <Total {...p} />
      <ul className={styles.liste}>
        {[...groupes.enCours, ...groupes.prospects].map((l) => (
          <li key={l.mission.id} className={styles.empilee}>
            <b>{l.nom}</b>
            {l.mission.entites.length > 1
              ? l.mission.entites.map((e, i) => (
                <div key={e.id}>
                  <p>{nomDuClient(e, i, l.mission.clientNom)}</p>
                  <BarreDuClient entite={e} premier={premier} aujourdhui={etat.aujourdhui} teinte={teinteDuClient(i)} />
                </div>
              ))
              : <Barre ligne={l} premier={premier} aujourdhui={etat.aujourdhui} teinte={teintes.get(l.mission.id) ?? 0} />}
          </li>
        ))}
      </ul>
      <LegendeDe {...p} />
    </section>
  );
}

function Chevron({ bas = false, haut = false }: { readonly bas?: boolean; readonly haut?: boolean }) {
  return (
    <svg className={styles.chevron} viewBox="0 0 16 16" aria-hidden="true">
      <path d={bas ? 'M3 6l5 5 5-5' : haut ? 'M3 10l5-5 5 5' : 'M6 3l5 5-5 5'} />
    </svg>
  );
}
