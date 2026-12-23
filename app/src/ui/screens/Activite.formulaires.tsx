import { useId, useState } from 'react';
import { dateISO, euros } from '../../domain/types';
import { useFaits } from '../../state/store';
import { dateDuJour } from '../../state/selecteurs';
import { ajouterMission, modifierMission } from '../../state/ecritures.activite';
import {
  ajouterClient, modifierClient, supprimerClient, supprimerMission
} from '../../state/ecritures.carnet';
import { useToast } from '../components/Toasts';
import { ConfirmationSurPlace } from '../components/ConfirmationSurPlace';
import { cleDuNom } from '../../domain/calculs/lignesFacturation';
import { peutSupprimerClient, peutSupprimerMission } from '../../domain/calculs/carnet';
import { entiteVide } from '../../state/schema.entite';
import { type Client, type Mission, zoneFeriesDe } from '../../state/schema';
import type { Lieu } from '../../domain/calculs/planning';
import {
  FORMULE_PAR_DEFAUT, type FormuleDelai
} from '../../domain/calculs/delaiPaiement';
import { modeDeFacturation } from '../../domain/calculs/brouillon';
import { ChoixFacturation, type ContexteDesGestes } from './Activite.clientsMission';
import { nomDuClient } from './Activite.clientsMission.lecture';
import { EditeurEntites } from './Activite.clientsFinaux';
import { PERIODE_VIDE, manqueDesPeriodes, poserLesBornes, rendreLesBornes } from './Activite.periodes';
import { clientsFinaux } from './Activite.missions.lecture';
import {
  FORMULES_DELAI, depassementLegal, libelleDelai
} from '../../domain/calculs/delaiPaiement.libelles';
import styles from './Activite.module.css';

/**
 * Les formulaires de l'écran Activité — client, mission, clients opérationnels.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI ILS SONT DANS UN FICHIER À PART, ET CHARGÉS À LA DEMANDE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Activité est le plus gros écran du projet, et l'ajout du panneau de plage de
 * congés lui a fait franchir son plafond de 40 Ko. La règle du projet est de ne
 * jamais relever un plafond mais d'extraire ce qui n'a rien à faire là.
 *
 * Ces formulaires sont le bon candidat : ils ne s'ouvrent que dans un panneau
 * latéral, sur un geste explicite — « nouveau client », « modifier la mission ».
 * Consulter son planning, ce qu'on fait dix fois pour une modification, n'a pas
 * à payer leur poids. Le fragment arrive pendant que le panneau s'ouvre.
 */

/**
 * Saisie d'un client.
 *
 * Le pays et le numéro de TVA sont ici parce qu'ils commandent une obligation
 * déclarative : sans eux, une prestation vendue dans l'Union reste invisible à
 * la déclaration européenne de services. L'écran le dit, plutôt que de les
 * présenter comme des champs d'agrément.
 *
 * Renommer un client propage le nouveau nom sur ses missions et ses recettes.
 * Le magasin s'en charge en une seule écriture ; l'écran n'a pas à le savoir,
 * mais l'utilisateur si — d'où l'avertissement.
 */
export function FormulaireClient(
  { id, nomPropose = '', onFini }: {
    id: string | null;
    /** Le nom d'un client de tes factures ou missions qui n'a pas encore de fiche. */
    nomPropose?: string;
    onFini: () => void;
  }
) {
  const clients = useFaits((e) => e.faits.clients);
  const missions = useFaits((e) => e.faits.missions);
  const recettes = useFaits((e) => e.faits.recettes);
  /* Ces écritures vivent hors du magasin : elles emportaient les gardes du
     carnet dans le paquet d'entrée pour un écran chargé à la demande. Voir
     `state/ecritures.carnet`. */
  const ajouter = ajouterClient;
  const modifier = modifierClient;
  const supprimer = supprimerClient;
  const signaler = useToast();
  const idChamp = useId();

  const existant = id === null ? undefined : clients.find((c) => c.id === id);
  const [saisie, setSaisie] = useState<Omit<Client, 'id'>>(() => ({
    nom: existant?.nom ?? nomPropose,
    adresse: existant?.adresse ?? '',
    siret: existant?.siret ?? '',
    email: existant?.email ?? '',
    delaiPaiement: existant?.delaiPaiement ?? FORMULE_PAR_DEFAUT,
    pays: existant?.pays ?? '',
    tvaIntracom: existant?.tvaIntracom ?? '',
    lieuParDefaut: existant?.lieuParDefaut ?? null
  }));
  const [erreur, setErreur] = useState<string | null>(null);

  const horsFrance = saisie.pays.trim() !== '' && saisie.pays.trim().toUpperCase() !== 'FR';

  function soumettre(evenement: React.FormEvent): void {
    evenement.preventDefault();
    const refus = id === null ? ajouter(saisie) : modifier(id, saisie);
    if (refus !== null) { setErreur(refus); return; }
    // Le panneau se referme sur la liste : sans confirmation, on ne sait pas
    // si l'enregistrement a eu lieu, et on recommence — ce qui crée un
    // doublon.
    signaler(id === null ? 'Client ajouté.' : 'Client enregistré.');
    onFini();
  }

  return (
    <form className={styles.formulaire} onSubmit={soumettre}>
      <Champ id={`${idChamp}-nom`} libelle="Nom">
        <input id={`${idChamp}-nom`} value={saisie.nom} required
          onChange={(e) => setSaisie({ ...saisie, nom: e.target.value })} />
      </Champ>

      {existant !== undefined && saisie.nom.trim() !== existant.nom && (
        <p className={styles.avertissement}>
          Le nom rattache les missions et les recettes&nbsp;: le renommer les
          mettra à jour en même temps.
        </p>
      )}

      <Champ id={`${idChamp}-pays`} libelle="Pays (code à deux lettres)"
        aide="Vide ou FR pour un client français. Un autre État membre déclenche la DES.">
        <input id={`${idChamp}-pays`} value={saisie.pays} maxLength={2}
          onChange={(e) => setSaisie({ ...saisie, pays: e.target.value.toUpperCase() })} />
      </Champ>

      {horsFrance && (
        <Champ id={`${idChamp}-intracom`} libelle="N° de TVA intracommunautaire"
          aide="Obligatoire sur la déclaration européenne de services : sans lui, la ligne ne peut pas être déposée.">
          <input id={`${idChamp}-intracom`} value={saisie.tvaIntracom}
            onChange={(e) => setSaisie({ ...saisie, tvaIntracom: e.target.value })} />
        </Champ>
      )}

      <ChoixDelai
        id={`${idChamp}-delai`}
        libelle="Conditions de paiement habituelles"
        valeur={saisie.delaiPaiement}
        onChange={(delaiPaiement) => setSaisie({ ...saisie, delaiPaiement })}
      />

      <Champ id={`${idChamp}-lieu`} libelle="Lieu habituel des journées"
        aide="Les journées dont tu n'as pas dit où elles se passent s'en complètent, dans le compte rendu comme à la clôture. Une journée qui a son propre lieu le garde.">
        <select id={`${idChamp}-lieu`} value={saisie.lieuParDefaut ?? ''}
          onChange={(e) => setSaisie({
            ...saisie, lieuParDefaut: e.target.value === '' ? null : e.target.value as Lieu
          })}>
          <option value="">Pas de lieu par défaut</option>
          <option value="teletravail">Télétravail</option>
          <option value="sur_site">Sur site</option>
        </select>
      </Champ>

      <Champ id={`${idChamp}-email`} libelle="Courriel">
        <input id={`${idChamp}-email`} type="email" value={saisie.email}
          onChange={(e) => setSaisie({ ...saisie, email: e.target.value })} />
      </Champ>

      <Champ id={`${idChamp}-adresse`} libelle="Adresse">
        <input id={`${idChamp}-adresse`} value={saisie.adresse}
          onChange={(e) => setSaisie({ ...saisie, adresse: e.target.value })} />
      </Champ>

      <Champ id={`${idChamp}-siret`} libelle="SIRET ou identifiant">
        <input id={`${idChamp}-siret`} value={saisie.siret}
          onChange={(e) => setSaisie({ ...saisie, siret: e.target.value })} />
      </Champ>

      {erreur !== null && <p role="alert" className={styles.echec}>{erreur}</p>}

      <button type="submit" className={styles.actionPrincipale}>
        {id === null ? 'Ajouter le client' : 'Enregistrer'}
      </button>

      {existant !== undefined && (
        <ConfirmationSurPlace
          libelle="Supprimer ce client"
          classeDeclencheur={styles.supprimer}
          // Un client qui a des missions ou des factures est refusé par
          // l'écriture : le dire tout de suite, plutôt qu'après une
          // confirmation validée pour rien.
          peutOuvrir={() => {
            const refus = peutSupprimerClient(existant.nom, missions, recettes);
            setErreur(refus?.message ?? null);
            return refus === null;
          }}
          consequence={(
            <>
              La fiche de {existant.nom || 'ce client'} quitte le carnet, avec
              ses coordonnées&nbsp;: il faudra les ressaisir pour lui facturer
              de nouveau.
            </>
          )}
          libelleConfirmer="Supprimer le client"
          onConfirmer={() => {
            const refus = supprimer(existant.id);
            if (refus !== null) { setErreur(refus); return; }
            signaler('Client supprimé.');
            onFini();
          }}
        />
      )}
    </form>
  );
}

/** Saisie d'une mission. Le TJM sert à convertir le facturé en jours. */
export function FormulaireMission(
  { id, viser, onFini }: { id: string | null; viser?: 'rythme' | undefined; onFini: () => void }
) {
  const faits = useFaits((e) => e.faits);
  const ajouter = ajouterMission;
  const modifier = modifierMission;
  const supprimer = supprimerMission;
  const signaler = useToast();
  const idChamp = useId();

  const existante = id === null ? undefined : faits.missions.find((m) => m.id === id);
  const [saisie, setSaisie] = useState<Omit<Mission, 'id'>>(() => ({
    clientId: existante?.clientId ?? null,
    clientNom: existante?.clientNom ?? '',
    description: existante?.description ?? '',
    tjm: existante?.tjm ?? euros(0),
    delaiPaiement: existante?.delaiPaiement ?? null,
    referenceCommande: existante?.referenceCommande ?? null,
    debut: existante?.debut ?? null,
    fin: existante?.fin ?? null,
    statut: existante?.statut ?? 'active',
    // Le carnet de commandes (schéma 27) : `null` tant que rien n'est dit.
    joursCommandes: existante?.joursCommandes ?? null,
    preavisFinJours: existante?.preavisFinJours ?? null,
    reconduction: existante?.reconduction ?? null,
    probabilite: existante?.probabilite ?? null,
    // Les AJUSTEMENTS ne se touchent pas ici : ils se posent au planning. Les
    // reprendre tels quels évite qu'une modification de description efface
    // l'activité d'un trimestre.
    //
    // Le RYTHME, lui, se déclare ici — c'est le fait qui remplit le planning,
    // et jusqu'au 13/08 aucun écran ne permettait de le saisir. Une mission
    // créée dans l'application avait donc un planning vide à jamais.
    entites: existante !== undefined ? rendreLesBornes(existante.entites, existante.debut, existante.fin) : [{ ...entiteVide(), id: `co-${Date.now()}` }],
    // Repris seulement s'il a été choisi : l'écrire d'office marquerait la
    // mission d'un choix que personne n'a fait (absent vaut « commune »).
    ...(existante?.facturation !== undefined ? { facturation: existante.facturation } : {})
  }));
  const [erreur, setErreur] = useState<string | null>(null);
  /* Le volume se tape « 12,5 » : la saisie garde le texte, le fait garde le
     nombre — sans quoi la virgule disparaîtrait à la frappe. */
  const [volume, setVolume] = useState(() => (saisie.joursCommandes == null ? '' : String(saisie.joursCommandes).replace('.', ',')));
  const [pays, setPays] = useState('');
  const nomClient = saisie.clientNom.trim();
  const nouveauClient = nomClient !== '' && !faits.clients.some((c) => cleDuNom(c.nom) === cleDuNom(nomClient));
  const facturation = modeDeFacturation(saisie);
  const contexte: ContexteDesGestes = {
    aujourdhui: dateDuJour(),
    conges: Object.fromEntries(faits.conges.map((c) => [c.date, c.quotite])),
    zone: zoneFeriesDe(faits),
    livre: faits.recettes,
    payeur: saisie.clientNom
  };

  function soumettre(evenement: React.FormEvent): void {
    evenement.preventDefault();
    const joursCommandes = volumeSaisi(volume);
    if (joursCommandes === undefined) {
      setErreur('Le volume commandé se compte en jours ou en demi-journées : 12, ou 12,5.');
      return;
    }
    const manque = manqueDesPeriodes(saisie.entites, saisie.debut, saisie.fin, saisie.statut === 'active');
    if (manque !== null) { setErreur(manque); return; }
    // Le rythme se saisit avant que les dates soient forcément connues : on
    // remplace ici ses bornes provisoires par la plage réelle de la mission.
    const complete = {
      ...saisie,
      joursCommandes,
      // Une probabilité ne vaut que pour un prospect : signée ou perdue, la
      // mission n'a plus de chance d'aboutir à estimer.
      probabilite: saisie.statut === 'prospect' ? saisie.probabilite ?? null : null,
      entites: poserLesBornes(saisie.entites, saisie.debut, saisie.fin)
    };
    if (id === null) ajouter(complete, pays); else modifier(id, complete, pays);
    const fait = id === null ? 'Mission ajoutée.' : 'Mission enregistrée.';
    signaler(nouveauClient ? `${fait} Fiche créée pour ${nomClient}.` : fait);
    onFini();
  }

  const dateOuVide = (v: string) =>
    (/^\d{4}-\d{2}-\d{2}$/.test(v) ? dateISO(v) : null);

  return (
    <form className={styles.formulaire} onSubmit={soumettre}>
      <Champ id={`${idChamp}-client`} libelle={clientsFinaux({ ...saisie, id: '' }).length > 0 ? 'Client facturé' : 'Client'}>
        <input id={`${idChamp}-client`} value={saisie.clientNom} required
          list={`${idChamp}-liste-clients`}
          onChange={(e) => setSaisie({ ...saisie, clientNom: e.target.value })} />
      </Champ>
      {/* Une liste de suggestions plutôt qu'un menu fermé : une mission peut
          concerner un client pas encore au carnet, et forcer sa création
          d'abord ferait perdre la saisie en cours. Sa fiche se crée avec la
          mission ; seul son pays se demande ici (voir `clientDeLaMission`). */}
      <datalist id={`${idChamp}-liste-clients`}>
        {faits.clients.map((c) => <option key={c.id} value={c.nom} />)}
      </datalist>
      {nouveauClient && (
        <Champ id={`${idChamp}-pays`} libelle="Pays de ce nouveau client (code à deux lettres)"
          aide="Sa fiche sera créée avec la mission. Vide ou FR pour un client français.">
          <input id={`${idChamp}-pays`} value={pays} maxLength={2}
            onChange={(e) => setPays(e.target.value.toUpperCase())} />
        </Champ>
      )}

      <Champ id={`${idChamp}-description`} libelle="Description">
        <input id={`${idChamp}-description`} value={saisie.description}
          onChange={(e) => setSaisie({ ...saisie, description: e.target.value })} />
      </Champ>

      <Champ id={`${idChamp}-tjm`} libelle="Tarif journalier HT (€)"
        aide="Sert à convertir le facturé en équivalent-jours, donc à calculer l’occupation.">
        <input id={`${idChamp}-tjm`} inputMode="decimal" value={String(saisie.tjm)}
          onChange={(e) => setSaisie({
            ...saisie,
            tjm: euros(Number.parseFloat(e.target.value.replace(',', '.')) || 0)
          })} />
      </Champ>

      <Champ id={`${idChamp}-debut`} libelle="Début">
        <input id={`${idChamp}-debut`} type="date" value={saisie.debut ?? ''}
          onChange={(e) => setSaisie({ ...saisie, debut: dateOuVide(e.target.value) })} />
      </Champ>

      <Champ id={`${idChamp}-fin`} libelle="Fin">
        <input id={`${idChamp}-fin`} type="date" value={saisie.fin ?? ''}
          onChange={(e) => setSaisie({ ...saisie, fin: dateOuVide(e.target.value) })} />
      </Champ>

      <Champ id={`${idChamp}-statut`} libelle="Statut">
        <select id={`${idChamp}-statut`} value={saisie.statut}
          onChange={(e) => setSaisie({ ...saisie, statut: e.target.value as Mission['statut'] })}>
          <option value="active">En cours</option>
          <option value="prospect">Prospect</option>
          <option value="terminee">Terminée</option>
          <option value="perdue">Perdue</option>
        </select>
      </Champ>

      {/* Les conditions de la MISSION l'emportent sur celles du client : une
          mission passée par une agence et une vente directe au même nom n'ont
          pas les mêmes. « Comme le client » reste le défaut. */}
      <ChoixDelai
        id={`${idChamp}-delai`}
        libelle="Conditions de paiement"
        valeur={saisie.delaiPaiement ?? null}
        avecHeritage
        onChange={(delaiPaiement) => setSaisie({ ...saisie, delaiPaiement })}
      />

      {/* Portée par la mission et reprise sur chaque facture (lot 46) : le bon
          de commande couvre toute la mission, et le ressaisir chaque mois finit
          par l'oublier une fois — la facture qui part alors en rejet. */}
      <Champ id={`${idChamp}-reference`} libelle="Référence de commande du client"
        aide="Son numéro de bon de commande, s’il en a émis un. Repris sur chaque facture de la mission.">
        <input id={`${idChamp}-reference`} value={saisie.referenceCommande ?? ''}
          onChange={(e) => setSaisie({ ...saisie, referenceCommande: e.target.value === '' ? null : e.target.value })} />
      </Champ>

      <CarnetDeLaMission
        id={idChamp}
        saisie={saisie}
        volume={volume}
        onVolume={setVolume}
        onChange={(champs) => setSaisie({ ...saisie, ...champs })}
      />

      <EditeurEntites
        entites={saisie.entites}
        enregistrees={existante?.entites ?? []}
        clientNom={saisie.clientNom}
        debut={saisie.debut}
        fin={saisie.fin}
        enCours={saisie.statut === 'active'}
        tjmMission={saisie.tjm}
        contexte={contexte}
        viser={viser === 'rythme'}
        onChange={(entites) => setSaisie({ ...saisie, entites })}
      />

      {/* Le choix ne se pose qu'à partir de deux clients — et reste visible
          tant qu'il vaut « par client », pour qu'il puisse se défaire. */}
      {(saisie.entites.length > 1 || facturation === 'par_client') && (
        <ChoixFacturation
          mode={facturation}
          payeur={saisie.clientNom}
          carnet={faits.clients}
          clients={saisie.entites.map((e, i) => ({
            nom: nomDuClient(e, i, saisie.clientNom), rythmes: e.rythmes
          }))}
          onMode={(mode) => setSaisie({ ...saisie, facturation: mode })}
          onPayeur={(rang, facturerA) => setSaisie({
            ...saisie,
            entites: saisie.entites.map((e, i) => (i !== rang ? e : {
              ...e,
              // Un client sans plage n'aurait nulle part où porter son payeur :
              // la première plage se crée ici, comme la première semaine type.
              rythmes: (e.rythmes.length === 0 ? [PERIODE_VIDE] : e.rythmes)
                .map((r) => ({ ...r, facturerA }))
            }))
          })}
        />
      )}

      {erreur !== null && <p role="alert" className={styles.echec}>{erreur}</p>}

      <button type="submit" className={styles.actionPrincipale}>
        {id === null ? 'Ajouter la mission' : 'Enregistrer'}
      </button>

      {existante !== undefined && (
        <ConfirmationSurPlace
          libelle="Supprimer cette mission"
          classeDeclencheur={styles.supprimer}
          peutOuvrir={() => {
            const refus = peutSupprimerMission(existante, faits.missions, faits.recettes);
            setErreur(refus?.message ?? null);
            return refus === null;
          }}
          // Le rythme et les journées corrigées au planning vivent DANS la
          // mission : ils partent avec elle, et le planning comme les
          // projections de chiffre d'affaires perdent ses jours.
          consequence={(
            <>
              La mission {existante.description || 'sans description'}
              {existante.clientNom !== '' && <> pour {existante.clientNom}</>} quitte
              le carnet, avec son TJM, son rythme et les journées corrigées au
              planning&nbsp;: ses jours disparaissent du planning et des
              projections.
            </>
          )}
          libelleConfirmer="Supprimer la mission"
          onConfirmer={() => {
            const refus = supprimer(existante.id);
            if (refus !== null) { setErreur(refus); return; }
            signaler('Mission supprimée.');
            onFini();
          }}
        />
      )}
    </form>
  );
}

/**
 * Le volume saisi : `null` quand le champ est vide, `undefined` quand il ne se
 * compte pas en demi-journées — refusé plutôt qu'arrondi : « 12,3 jours »
 * arrondis en 12,5 feraient facturer une demi-journée que le bon ne porte pas.
 */
function volumeSaisi(texte: string): number | null | undefined {
  const propre = texte.trim().replace(',', '.');
  if (propre === '') return null;
  const n = Number(propre);
  return Number.isFinite(n) && n > 0 && Number.isInteger(n * 2) && n <= 2500 ? n : undefined;
}

/** Un nombre entier saisi, borné ; vide ou illisible : `null`. */
function entierSaisi(texte: string, min: number, max: number): number | null {
  if (texte.trim() === '') return null;
  const n = Math.round(Number(texte));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
}

/**
 * Le carnet de la mission (lot 48) : le volume commandé, le préavis de fin, la
 * reconduction tacite et, pour un prospect, sa probabilité.
 *
 * Quatre champs facultatifs : une mission sans aucun d'eux reste ce qu'elle
 * était, et c'est le cas courant d'une mission au temps passé. Chacun dit en
 * une ligne ce qu'il change à l'écran, parce qu'aucun ne se devine.
 */
function CarnetDeLaMission(
  { id, saisie, volume, onVolume, onChange }: {
    readonly id: string;
    readonly saisie: Omit<Mission, 'id'>;
    readonly volume: string;
    readonly onVolume: (v: string) => void;
    readonly onChange: (champs: Partial<Omit<Mission, 'id'>>) => void;
  }
) {
  const reconduite = saisie.reconduction != null;
  /* La période se tape comme le volume : un champ vidé pour taper « 3 » ne
     doit pas se remplir d'office d'un 1 qui ferait lire « 13 ». */
  const [periode, setPeriode] = useState(() => String(saisie.reconduction?.dureeMois ?? 12));
  return (
    <fieldset className={styles.groupe}>
      <legend className={styles.legendeGroupe}>Carnet de commandes</legend>

      <Champ id={`${id}-volume`} libelle="Jours commandés"
        aide="Le volume du bon de commande, demi-journées permises. Vide : la mission suit son planning.">
        <input id={`${id}-volume`} inputMode="decimal" placeholder="Pas de volume" value={volume}
          onChange={(e) => onVolume(e.target.value)} />
      </Champ>

      <Champ id={`${id}-preavis`} libelle="Préavis de fin (jours)"
        aide="Combien de jours avant la fin te l’annoncer. Vide : 60 jours, le temps de négocier une suite.">
        <input id={`${id}-preavis`} type="number" inputMode="numeric" min={0} max={366} placeholder="60"
          value={saisie.preavisFinJours ?? ''}
          onChange={(e) => onChange({ preavisFinJours: entierSaisi(e.target.value, 0, 366) })} />
      </Champ>

      <p className={styles.champ}>
        <label className={styles.caseACocher}>
          <input type="checkbox" checked={reconduite}
            onChange={(e) => onChange({ reconduction: e.target.checked ? { dureeMois: entierSaisi(periode, 1, 120) ?? 12 } : null })} />
          Reconduction tacite
        </label>
        <span className={styles.aide}>
          La fin devient l’échéance de la période en cours : la mission continue, sauf dénonciation.
        </span>
      </p>
      {reconduite && (
        <Champ id={`${id}-periode`} libelle="Par périodes de (mois)">
          <input id={`${id}-periode`} type="number" inputMode="numeric" min={1} max={120} value={periode}
            onChange={(e) => {
              setPeriode(e.target.value);
              const n = entierSaisi(e.target.value, 1, 120);
              if (n !== null) onChange({ reconduction: { dureeMois: n } });
            }} />
        </Champ>
      )}

      {saisie.statut === 'prospect' && (
        <Champ id={`${id}-probabilite`} libelle="Probabilité (%)"
          aide="Ton estimation, pour toi seul : un prospect n’entre jamais dans le carnet de commandes.">
          <input id={`${id}-probabilite`} type="number" inputMode="numeric" min={0} max={100}
            value={saisie.probabilite ?? ''}
            onChange={(e) => onChange({ probabilite: entierSaisi(e.target.value, 0, 100) })} />
        </Champ>
      )}
    </fieldset>
  );
}

function Champ(
  { id, libelle, aide, children }: {
    id: string; libelle: string; aide?: string | undefined; children: React.ReactNode;
  }
) {
  return (
    <p className={styles.champ}>
      <label htmlFor={id}>{libelle}</label>
      {children}
      {aide !== undefined && <span className={styles.aide}>{aide}</span>}
    </p>
  );
}

/**
 * La liste des conditions de paiement.
 *
 * Une liste et non une saisie libre en jours : les conditions réelles sont un
 * petit ensemble de formules nommées, que les deux parties écrivent telles
 * quelles sur le contrat. Et surtout, un nombre de jours **ne peut pas**
 * exprimer « fin de mois », qui est le cas courant — une facture du 12 juin à
 * « 30 jours fin de mois » n'est pas due le 12 juillet mais le 31.
 *
 * Le dépassement des bornes légales est DIT, jamais bloqué : il arrive de
 * signer ce qu'on n'a pas choisi, et interdire de saisir ses conditions
 * réelles obligerait à mentir sur ses propres factures.
 */
function ChoixDelai<T extends FormuleDelai | null>(
  { id, libelle, valeur, avecHeritage, onChange }: {
    readonly id: string;
    readonly libelle: string;
    readonly valeur: T;
    /** Ajoute « comme le client », qui vaut `null`. Pour une mission. */
    readonly avecHeritage?: boolean;
    readonly onChange: (v: T) => void;
  }
) {
  const alerte = valeur === null ? null : depassementLegal(valeur);
  return (
    <Champ id={id} libelle={libelle}>
      <select
        id={id}
        value={valeur ?? ''}
        onChange={(e) => onChange((e.target.value === '' ? null : e.target.value) as T)}
      >
        {avecHeritage === true && <option value="">Comme le client</option>}
        {FORMULES_DELAI.map((f) => (
          <option key={f} value={f}>{libelleDelai(f)}</option>
        ))}
      </select>
      {alerte !== null && <span className={styles.aide} role="status">{alerte}</span>}
    </Champ>
  );
}
