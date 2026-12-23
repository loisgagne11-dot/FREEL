import { useId, useMemo, useState } from 'react';
import { useFaits } from '../../state/store';
import { attacherJustificatifRecette } from '../../state/ecritures.recettes';
import { corrigerFacture, emettreSurLaLigne } from '../../state/ecritures.lignes';
import type { LigneDuFacturier } from '../../state/selecteurs.lignes';
import type { Faits, Recette } from '../../state/schema';
import { destinataireDe, emetteurDe } from '../../state/selecteurs.facture';
import { dateDuJour } from '../../state/selecteurs';
import { type RegimeFacture, regimeDeLaFacture } from '../../domain/calculs/facture';
import type { FactureSuivie } from '../../domain/calculs/facturier';
import { FORMULE_PAR_DEFAUT, echeanceDe } from '../../domain/calculs/delaiPaiement';
import { libelleDelai } from '../../domain/calculs/delaiPaiement.libelles';
import { moisFactureDe } from '../../domain/calculs/emission';
import { cleDuNom } from '../../domain/calculs/lignesFacturation';
import { dateISO, euros, type DateISO, type Mois } from '../../domain/types';
import {
  type StockageJustificatifs, deposerJustificatif, motifRefusFichier
} from '../../infra/justificatifs';
import { Montant } from './Montant';
import { dateCourte, eur, eurExact, formaterJours } from '../format';
import { Info } from './Info';
import { Intitule } from './Intitule';
import styles from './Facturier.module.css';

const TAUX = [
  { valeur: 0.20, libelle: '20 % — taux normal' },
  { valeur: 0.10, libelle: '10 % — taux intermédiaire' },
  { valeur: 0.055, libelle: '5,5 % — taux réduit' },
  { valeur: 0, libelle: 'Sans TVA' }
] as const;

type Envoi = 'meme_jour' | 'autre_jour' | 'pas_encore';

const FORME_DATE = /^\d{4}-\d{2}-\d{2}$/u;

/** « 2 880,5 » ou « 2880.50 » : la virgule de la saisie française comme le point. */
function lireMontant(t: string): number {
  const n = Number(t.replace(/\s/gu, '').replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : Number.NaN;
}

/** Le client du carnet qui porte ce nom, sans la casse ni les blancs. */
function clientDuCarnet<C extends { readonly nom: string }>(clients: readonly C[], nom: string): C | undefined {
  const cle = cleDuNom(nom);
  return clients.find((c) => cleDuNom(c.nom) === cle);
}

/*
 * LA TVA SELON LE RÉGIME, ET NON UN TAUX PROPOSÉ À TOUS.
 *
 * En franchise, la facture n'en porte pas ; à un client d'un autre État de
 * l'Union qui a un numéro de TVA, elle est autoliquidée. Dans les deux cas
 * la proposer ferait recopier un montant que l'autre logiciel n'a pas
 * facturé. Le régime est celui de la rédaction (`regimeDeLaFacture`) : deux
 * règles finiraient par ne plus s'accorder sur le même client. L'émission et
 * la correction le lisent ici toutes deux.
 */
function regimeDuPayeur(faits: Faits, nom: string, moisPrestation: Mois | null): RegimeFacture {
  const client = clientDuCarnet(faits.clients, nom);
  return regimeDeLaFacture(
    emetteurDe(faits, new Date(), moisPrestation),
    client === undefined
      ? { nom, adresse: '', siret: '', pays: '', tvaIntracom: '', delaiPaiement: FORMULE_PAR_DEFAUT }
      : destinataireDe(client)
  );
}

/** Le taux de la liste que porte déjà une facture, ou `null` quand sa TVA n'est pas connue ou n'y tombe pas. */
function tauxPorte(montant: number, tva: number | null | undefined): number | null {
  if (tva == null || montant <= 0) return null;
  return TAUX.find((t) => Math.abs(Math.round(montant * t.valeur * 100) / 100 - tva) < 0.005)?.valeur ?? null;
}

/**
 * Le champ de TVA : le taux, en TVA française seulement ; sinon la phrase qui
 * dit pourquoi il n'y en a pas. `tva` à `null` : la facture ne la dit pas, et
 * le volet ne l'invente pas.
 */
function ChampTva(
  { id, regime, taux, onTaux, montant, tva }: {
    readonly id: string;
    readonly regime: RegimeFacture;
    readonly taux: number;
    readonly onTaux: (t: number) => void;
    readonly montant: number;
    readonly tva: number | null;
  }
) {
  if (regime !== 'tva_francaise') {
    return (
      <p className={styles.aide}>
        {regime === 'franchise'
          ? 'Pas de TVA : tu es en franchise en base.'
          : 'Pas de TVA française : le client, établi dans l’Union, l’autoliquide.'}
      </p>
    );
  }
  return (
    <p className={styles.champ}>
      <label className={styles.libelle} htmlFor={`${id}-taux`}>TVA</label>
      <select id={`${id}-taux`} className={styles.saisie} value={String(taux)}
        onChange={(e) => onTaux(Number(e.target.value))}>
        {TAUX.map((t) => <option key={t.valeur} value={String(t.valeur)}>{t.libelle}</option>)}
      </select>
      {tva === null
        ? <span className={styles.aide}>Cette facture ne dit pas sa TVA : elle reste inconnue tant que ni le montant ni le taux ne changent.</span>
        : Number.isFinite(tva) && (
          <span className={styles.aide}>
            <Montant>{eur(tva)}</Montant> de TVA, <Montant>{eur(montant + tva)}</Montant> TTC.
          </span>
        )}
    </p>
  );
}

/**
 * « Émise » : la facture que l'autre logiciel a produite pour cette ligne.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUI NE SE RESSAISIT PAS, ET CE QUI SE RECOPIE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le payeur, le mois et le nom sont ceux de la ligne : les ressaisir, c'était
 * ouvrir la porte à la facture au nom d'un autre client, ou d'un autre mois,
 * que la ligne ne reconnaîtrait plus — et le mois qu'elle laisserait « à
 * émettre ». Le montant vient du planning (22/11) mais reste modifiable : c'est
 * le document de l'autre logiciel qui fait foi. Le numéro, les dates et le PDF
 * se recopient. L'envoi se dit « le même jour » par défaut, le cas courant d'un
 * logiciel qui expédie lui-même.
 *
 * La pièce est contrôlée AVANT d'écrire la facture (`motifRefusFichier`, la
 * règle du dépôt) : un PDF refusé après coup laissait une facture sans pièce
 * que personne n'avait choisie.
 */
export function FormulaireEmission(
  { ligne, complementaire, stockage, onFini }: {
    readonly ligne: LigneDuFacturier;
    /** Une seconde facture pour une ligne déjà couverte, demandée explicitement. */
    readonly complementaire: boolean;
    readonly stockage: StockageJustificatifs;
    /** Appelé une fois la facture enregistrée, avec la phrase à dire. */
    readonly onFini: (message: string) => void;
  }
) {
  const faits = useFaits((e) => e.faits);
  const id = useId();
  const aujourdhui = dateDuJour();

  // Un complément n'est pas le mois entier : reprendre le planning ferait
  // compter deux fois ce que la première facture porte déjà.
  const [montantSaisi, setMontantSaisi] = useState(complementaire ? '' : String(ligne.montant).replace('.', ','));
  const [numero, setNumero] = useState('');
  const [emiseLe, setEmiseLe] = useState<string>(aujourdhui);
  const [envoi, setEnvoi] = useState<Envoi>('meme_jour');
  const [envoyeeLe, setEnvoyeeLe] = useState<string>(aujourdhui);
  /* L'échéance suit la date d'émission tant qu'on ne l'a pas touchée : une
     fois corrigée, c'est celle du document, et elle ne bouge plus. */
  const [echeanceSaisie, setEcheanceSaisie] = useState<string | null>(null);
  const [taux, setTaux] = useState<number>(0.20);
  const [fichier, setFichier] = useState<File | null>(null);
  const [refusFichier, setRefusFichier] = useState<string | null>(null);
  const [refus, setRefus] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  const client = clientDuCarnet(faits.clients, ligne.payeur);
  const formule = client?.delaiPaiement ?? FORMULE_PAR_DEFAUT;
  const echeanceCalculee = FORME_DATE.test(emiseLe) ? echeanceDe(dateISO(emiseLe), formule) : '';
  const echeance = echeanceSaisie ?? echeanceCalculee;

  const regime = useMemo(() => regimeDuPayeur(faits, ligne.payeur, ligne.mois), [faits, ligne.payeur, ligne.mois]);
  const tauxRetenu = regime === 'tva_francaise' ? taux : 0;
  const montant = lireMontant(montantSaisi);
  const tva = Number.isFinite(montant) ? Math.round(montant * tauxRetenu * 100) / 100 : Number.NaN;

  function choisirFichier(f: File | undefined): void {
    if (f === undefined) { setFichier(null); setRefusFichier(null); return; }
    const motif = motifRefusFichier({ typeMime: f.type, taille: f.size });
    setRefusFichier(motif);
    setFichier(motif === null ? f : null);
  }

  async function enregistrer(): Promise<void> {
    if (!Number.isFinite(montant)) { setRefus('Le montant hors taxes n’est pas un nombre.'); return; }
    const resultat = emettreSurLaLigne({
      cle: ligne.cle,
      complementaire,
      montant: euros(montant),
      tvaCollectee: euros(tva),
      numero,
      emiseLe: emiseLe as DateISO,
      envoyeeLe: envoi === 'pas_encore' ? null : (envoi === 'meme_jour' ? emiseLe : envoyeeLe) as DateISO,
      echeanceLe: echeance as DateISO
    });
    if ('motif' in resultat) { setRefus(resultat.motif); return; }
    setRefus(null);

    const dit = `${ligne.nom} : facture ${numero.trim()} enregistrée — aucun numéro de FREEL n’a été pris.`;
    if (fichier === null) { onFini(dit); return; }
    setEnCours(true);
    try {
      const depot = await deposerJustificatif(
        stockage,
        { nom: fichier.name, typeMime: fichier.type, contenu: fichier },
        { nature: 'recette', id: resultat.id }
      );
      if (depot.statut === 'depose') {
        attacherJustificatifRecette(resultat.id, depot.meta.id);
        onFini(`${dit} Son PDF est joint.`);
      } else {
        onFini(`${dit} Le PDF n’a pas été joint : ${depot.motif}`);
      }
    } catch {
      // La facture est au livre ; c'est le stockage des pièces qui a manqué.
      // Le dire, plutôt que de laisser croire la pièce conservée.
      onFini(`${dit} Le PDF n’a pas pu être conservé : joins-le depuis la ligne.`);
    } finally {
      setEnCours(false);
    }
  }

  return (
    /* `noValidate` : les refus se disent en phrases, par l'écriture elle-même
       (`emettreSurLaLigne`), et non par la bulle du navigateur — qui ne sait
       pas dire pourquoi une échéance ne précède pas l'émission. */
    <form className={`${styles.panneau} ${styles.saisieFacture}`} noValidate onSubmit={(e) => { e.preventDefault(); void enregistrer(); }}>
      <p className={styles.rappel}>
        <span>{ligne.nom} — {ligne.payeur}</span>
        <strong className={styles.rappelMontant}>
          <Montant>{eur(ligne.montant)}</Montant> HT au planning
        </strong>
      </p>
      {complementaire
        ? (
          <p className={styles.refus}>
            Ce mois est déjà couvert par {ligne.factures.map((f) => f.recette.numero || 'une facture sans numéro').join(', ')}.
            Une facture complémentaire s’y AJOUTE&nbsp;: si c’est la même facture, ne
            l’enregistre pas — elle compterait deux fois au chiffre d’affaires.
          </p>
        )
        : (
          <p className={styles.aide}>
            Recopie la facture de ton logiciel&nbsp;: {ligne.payeur}, {formaterJours(ligne.jours)} j de planning.
            <Info libelle="Ce que fait cet enregistrement">
              FREEL ne lui donne pas de numéro et n’en produit pas le document&nbsp;: elle entre
              au suivi — envoi, échéance, règlement, relances.
            </Info>
          </p>
        )}

      <p className={styles.champ}>
        <label className={styles.libelle} htmlFor={`${id}-numero`}>Numéro de la facture</label>
        <input id={`${id}-numero`} className={styles.saisie} value={numero} required autoComplete="off"
          spellCheck={false} onChange={(e) => setNumero(e.target.value)} aria-describedby={`${id}-numero-aide`} />
        <span id={`${id}-numero-aide`} className={styles.aide}>Celui que ton logiciel lui a donné, tel quel.</span>
      </p>

      <p className={styles.champ}>
        <label className={styles.libelle} htmlFor={`${id}-emise`}>Date d’émission</label>
        <input id={`${id}-emise`} type="date" className={styles.saisie} value={emiseLe} max={aujourdhui}
          required onChange={(e) => setEmiseLe(e.target.value)} />
      </p>

      <p className={styles.champ}>
        <label className={styles.libelle} htmlFor={`${id}-montant`}>Montant HT</label>
        <input id={`${id}-montant`} className={styles.saisie} inputMode="decimal" value={montantSaisi}
          required onChange={(e) => setMontantSaisi(e.target.value)} aria-describedby={`${id}-montant-aide`} />
        <span id={`${id}-montant-aide`} className={styles.aide}>
          {complementaire
            ? 'Le hors-taxes de la facture complémentaire seule.'
            : <>Repris du planning&nbsp;: {formaterJours(ligne.jours)} j pour <Montant>{eur(ligne.montant)}</Montant>.</>}
        </span>
      </p>

      <ChampTva id={id} regime={regime} taux={taux} onTaux={setTaux} montant={montant} tva={tva} />

      <fieldset className={styles.choix}>
        <legend className={styles.libelle}>Envoyée au client</legend>
        {([['meme_jour', 'Le même jour'], ['autre_jour', 'Un autre jour'], ['pas_encore', 'Pas encore']] as const)
          .map(([valeur, libelle]) => (
            <label key={valeur} className={styles.option}>
              <input type="radio" name={`${id}-envoi`} value={valeur} checked={envoi === valeur}
                onChange={() => setEnvoi(valeur)} />
              {libelle}
            </label>
          ))}
      </fieldset>
      {envoi === 'autre_jour' && (
        <p className={styles.champ}>
          <label className={styles.libelle} htmlFor={`${id}-envoyee`}>Date d’envoi</label>
          <input id={`${id}-envoyee`} type="date" className={styles.saisie} value={envoyeeLe}
            min={emiseLe} max={aujourdhui} required onChange={(e) => setEnvoyeeLe(e.target.value)} />
        </p>
      )}

      <ChampEcheance id={id} valeur={echeance} min={emiseLe} saisie={echeanceSaisie !== null}
        calculee={`${libelleDelai(formule)}${client === undefined ? ' (client hors carnet : délai par défaut)' : ''}`}
        onChange={setEcheanceSaisie} />

      <p className={styles.champ}>
        <Intitule pour={`${id}-pdf`} libelle="La facture en PDF" idAide={`${id}-pdf-aide`} classe={styles.libelle}>
          Facultatif, et précieux en contrôle. Elle reste sur cet appareil&nbsp;: les
          pièces ne suivent pas encore ton compte — l’archive complète, dans
          Réglages › Données, les emporte.
        </Intitule>
        <input id={`${id}-pdf`} type="file" accept="application/pdf,image/jpeg,image/png,image/heic,image/webp"
          disabled={enCours} onChange={(e) => choisirFichier(e.target.files?.[0])}
          aria-describedby={`${id}-pdf-aide`} />
      </p>
      {refusFichier !== null && <p className={styles.refus} role="alert">{refusFichier}</p>}

      {refus !== null && <p className={styles.refus} role="alert">{refus}</p>}

      <div className={styles.ligneActions}>
        <button type="submit" className={styles.actionPrincipale} disabled={enCours}>
          {complementaire ? 'Ajouter la facture complémentaire' : 'Enregistrer la facture'}
        </button>
      </div>
    </form>
  );
}

/** L'échéance : calculée depuis l'émission tant qu'on ne l'a pas touchée, celle du document ensuite. */
function ChampEcheance(
  { id, valeur, min, saisie, calculee, onChange }: {
    readonly id: string;
    readonly valeur: string;
    readonly min: string;
    readonly saisie: boolean;
    /** La formule qui la calcule, dite. */
    readonly calculee: string;
    readonly onChange: (v: string) => void;
  }
) {
  return (
    <p className={styles.champ}>
      <label className={styles.libelle} htmlFor={`${id}-echeance`}>Échéance</label>
      <input id={`${id}-echeance`} type="date" className={styles.saisie} value={valeur} min={min}
        required onChange={(e) => onChange(e.target.value)} aria-describedby={`${id}-echeance-aide`} />
      <span id={`${id}-echeance-aide`} className={styles.aide}>
        {saisie ? 'Celle que porte la facture.' : `Calculée : ${calculee}.`}
      </span>
    </p>
  );
}

/**
 * « Corriger » : dire ce que porte vraiment la facture de l'autre logiciel.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE MIROIR SE CORRIGE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Une reprise de l'ancienne version porte un numéro et une date approximatifs
 * — le premier du mois —, souvent le nom du client final ; une facture
 * recopiée, une faute de frappe. FREEL n'a imprimé aucun de ces documents : les
 * corriger pour qu'ils disent ce que porte la facture réelle est légitime, et
 * c'est le seul geste qui reste au propriétaire pour ses reprises.
 *
 * L'envoi et le règlement ont leurs propres gestes. Le mois est proposé —
 * celui que la facture couvre aujourd'hui — et toujours écrit : redatée au 2
 * du mois suivant, une reprise glisserait sinon sur la ligne d'après.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE MONTANT, DEPUIS L'ÉCART AVEC LE PLANNING (29/11)
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Il n'y était pas : il engage le chiffre d'affaires. Mais l'écart avec le
 * planning montre la faute de saisie — 4 400 € recopiés pour 4 200 € —, et le
 * seul geste qui la referme est de dire le bon montant. Il se corrige donc, la
 * TVA suivant le régime comme à l'émission. Le planning de la ligne est
 * rappelé dessous : c'est contre lui qu'on vérifie.
 *
 * Pas sur une facture encaissée : son montant est au livre des recettes, qui se
 * tient en ajout seul, et peut-être déjà déclaré. Le champ ne s'offre pas — un
 * champ qu'on remplit pour se le voir refuser apprend à se méfier de tous les
 * autres —, et la phrase dit le chemin : l'avoir.
 */
export function FormulaireCorrection(
  { facture, ligne, onFini }: {
    readonly facture: FactureSuivie<Recette>;
    /** La ligne d'où l'on corrige, ou `null` depuis « Sans mission ». */
    readonly ligne: LigneDuFacturier | null;
    readonly onFini: (message: string) => void;
  }
) {
  const faits = useFaits((e) => e.faits);
  const id = useId();
  const aujourdhui = dateDuJour();
  const r = facture.recette;
  const emiseAvant = r.emiseLe ?? aujourdhui;
  const echeanceAvant = facture.echeanceLe ?? emiseAvant;

  const [numero, setNumero] = useState(r.numero);
  const [emiseLe, setEmiseLe] = useState<string>(emiseAvant);
  const [echeanceSaisie, setEcheanceSaisie] = useState<string | null>(null);
  const [clientNom, setClientNom] = useState(r.clientNom);
  const [mois, setMois] = useState<string>(moisFactureDe(r) ?? ligne?.mois ?? aujourdhui.slice(0, 7));
  const [montantSaisi, setMontantSaisi] = useState(String(r.montant).replace('.', ','));
  /** `null` tant qu'on n'y a pas touché : le taux de la facture, s'il se lit. */
  const [tauxChoisi, setTauxChoisi] = useState<number | null>(null);
  const [refus, setRefus] = useState<string | null>(null);

  const encaissee = r.encaisseeLe !== null;
  const montant = lireMontant(montantSaisi);
  const regime = useMemo(
    () => regimeDuPayeur(faits, clientNom, /^\d{4}-\d{2}$/u.test(mois) ? mois as Mois : moisFactureDe(r)),
    [faits, clientNom, mois, r]
  );
  const tauxInitial = tauxPorte(r.montant, r.tvaCollectee);
  const taux = regime === 'tva_francaise' ? tauxChoisi ?? tauxInitial ?? 0.20 : 0;
  /* La TVA ne se récrit que si le montant ou le taux changent : corriger le
     numéro d'une reprise ne doit pas lui donner une TVA qu'elle ne disait pas. */
  const inchangee = Number.isFinite(montant) && Math.abs(montant - r.montant) < 0.005 && tauxChoisi === null;
  const tva = inchangee ? r.tvaCollectee ?? null : Math.round(montant * taux * 100) / 100;

  const formule = clientDuCarnet(faits.clients, clientNom)?.delaiPaiement ?? FORMULE_PAR_DEFAUT;
  /* Redatée, une reprise reprend l'échéance que son délai donne : celle d'avant
     venait d'une date approximative. Inchangée, elle garde la sienne — c'est
     celle du document. */
  const echeance = echeanceSaisie
    ?? (emiseLe === emiseAvant || !FORME_DATE.test(emiseLe) ? echeanceAvant : echeanceDe(dateISO(emiseLe), formule));
  const autreQueLePayeur = ligne !== null && cleDuNom(clientNom) !== cleDuNom(ligne.payeur);

  function corriger(): void {
    if (!Number.isFinite(montant)) { setRefus('Le montant hors taxes n’est pas un nombre.'); return; }
    const motif = corrigerFacture(r.id, {
      numero, emiseLe: emiseLe as DateISO, echeanceLe: echeance as DateISO, clientNom, moisFacture: mois as Mois,
      montant: euros(montant), ...(inchangee || tva === null ? {} : { tvaCollectee: euros(tva) })
    });
    if (motif !== null) { setRefus(motif); return; }
    onFini(`Facture ${numero.trim()} corrigée.`);
  }

  return (
    <form className={`${styles.panneau} ${styles.saisieFacture}`} noValidate onSubmit={(e) => { e.preventDefault(); corriger(); }}>
      <p className={styles.aide}>
        Une faute de saisie se corrige ici.
        <Info libelle="Quand corriger ici, quand faire un avoir">
          FREEL est le miroir de ton logiciel, qui fait foi&nbsp;: une facture réellement
          fausse se corrige là-bas, par un avoir. FREEL garde ce que la facture disait
          avant chaque correction.
        </Info>
      </p>
      {traceDe(r) !== null && <p className={styles.aide}>{traceDe(r)}</p>}

      <p className={styles.champ}>
        <label className={styles.libelle} htmlFor={`${id}-numero`}>Numéro de la facture</label>
        <input id={`${id}-numero`} className={styles.saisie} value={numero} required autoComplete="off"
          spellCheck={false} onChange={(e) => setNumero(e.target.value)} />
      </p>

      <p className={styles.champ}>
        <label className={styles.libelle} htmlFor={`${id}-emise`}>Date d’émission</label>
        <input id={`${id}-emise`} type="date" className={styles.saisie} value={emiseLe} max={aujourdhui}
          required onChange={(e) => setEmiseLe(e.target.value)} />
      </p>

      <ChampEcheance id={id} valeur={echeance} min={emiseLe}
        saisie={echeanceSaisie !== null || emiseLe === emiseAvant}
        calculee={libelleDelai(formule)} onChange={setEcheanceSaisie} />

      {encaissee
        ? (
          <p className={styles.champ}>
            <span className={styles.libelle}>Montant HT</span>
            <span><Montant>{eurExact(r.montant)}</Montant></span>
            <span className={styles.aide}>
              Encaissée, elle est au livre des recettes, qui se tient en ajout seul&nbsp;:
              son montant ne se corrige plus ici. Fausse, elle s’annule par un avoir.
            </span>
          </p>
        )
        : (
          <>
            <p className={styles.champ}>
              <label className={styles.libelle} htmlFor={`${id}-montant`}>Montant HT</label>
              <input id={`${id}-montant`} className={styles.saisie} inputMode="decimal" value={montantSaisi}
                required onChange={(e) => setMontantSaisi(e.target.value)} aria-describedby={`${id}-montant-aide`} />
              <span id={`${id}-montant-aide`} className={styles.aide}>
                {ligne === null
                  ? 'Celui que porte la facture de ton logiciel.'
                  : <>Au planning de la ligne&nbsp;: {formaterJours(ligne.jours)} j pour <Montant>{eur(ligne.montant)}</Montant>.</>}
              </span>
            </p>
            <ChampTva id={id} regime={regime} taux={taux} onTaux={setTauxChoisi}
              montant={Number.isFinite(montant) ? montant : r.montant} tva={tva} />
          </>
        )}

      <p className={styles.champ}>
        <label className={styles.libelle} htmlFor={`${id}-payeur`}>Client facturé</label>
        <input id={`${id}-payeur`} className={styles.saisie} value={clientNom} list={`${id}-payeurs`}
          required onChange={(e) => setClientNom(e.target.value)} aria-describedby={`${id}-payeur-aide`} />
        <datalist id={`${id}-payeurs`}>
          {[...new Set([...(ligne === null ? [] : [ligne.payeur]), ...faits.clients.map((c) => c.nom)])]
            .map((n) => <option key={n} value={n} />)}
        </datalist>
        <span id={`${id}-payeur-aide`} className={styles.aide}>
          {autreQueLePayeur
            ? `Le nom que porte la facture. Le client facturé de cette ligne est ${ligne.payeur}.`
            : 'Le nom que porte la facture.'}
        </span>
      </p>

      <p className={styles.champ}>
        <label className={styles.libelle} htmlFor={`${id}-mois`}>Mois facturé</label>
        <input id={`${id}-mois`} type="month" className={styles.saisie} value={mois} required
          onChange={(e) => setMois(e.target.value)} />
        <span className={styles.aide}>Celui des journées facturées, pas celui de l’émission.</span>
      </p>

      {refus !== null && <p className={styles.refus} role="alert">{refus}</p>}

      <div className={styles.ligneActions}>
        <button type="submit" className={styles.actionPrincipale}>Enregistrer la correction</button>
      </div>
    </form>
  );
}

/**
 * « Corrigée le 13 déc. 2026 — était : n° 2026-12, mai 2026. »
 *
 * La dernière correction seulement, et le nombre des autres : la trace sert à
 * retrouver la valeur qu'on vient de remplacer quand le relevé de l'autre
 * logiciel ne colle plus, pas à relire un journal. Exportée pour son test.
 */
export function traceDe(r: Recette): string | null {
  const toutes = r.corrections ?? [];
  const derniere = toutes[toutes.length - 1];
  if (derniere === undefined) return null;
  const a = derniere.avant;
  const parties = [
    a.numero !== undefined ? `n° ${a.numero || 'sans numéro'}` : null,
    a.clientNom !== undefined ? `à ${a.clientNom}` : null,
    a.moisFacture !== undefined ? (a.moisFacture === null ? 'sans mois' : moisLong(a.moisFacture)) : null,
    a.emiseLe !== undefined ? `émise le ${dateCourte(a.emiseLe)}` : null,
    a.echeanceLe !== undefined ? `due le ${dateCourte(a.echeanceLe)}` : null,
    a.montant != null ? `${eur(a.montant)} HT` : null,
    a.tvaCollectee !== undefined ? `TVA ${a.tvaCollectee === null ? 'non dite' : eur(a.tvaCollectee)}` : null
  ].filter((p) => p !== null);
  const autres = toutes.length > 1 ? ` (${toutes.length} corrections en tout)` : '';
  return `Corrigée le ${dateCourte(derniere.le)}${autres} — était : ${parties.join(', ')}.`;
}

const MOIS_LONG = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const moisLong = (m: Mois): string => MOIS_LONG.format(new Date(`${m}-01T00:00:00Z`));
