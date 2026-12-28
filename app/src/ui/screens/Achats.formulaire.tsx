import { useId, useState } from 'react';
import { useFaits } from '../../state/store';
import type { Depense } from '../../state/schema';
import { fournisseurDepuisLibelle } from '../../state/selecteurs.achats.suivi';
import { peutDevenirRegle } from '../../state/ecritures.classement';
import { categorieDevinee } from '../../domain/calculs/banque.question';
import { type Rythme, rythmeVu } from '../../domain/calculs/depenses.prevues';
import { dateDuJour, regimeTvaLe } from '../../state/selecteurs';
import type { MouvementBancaire } from '../../domain/calculs/banque';
import type { ProvenanceFournisseur } from '../../domain/calculs/depenses';
import {
  DEPLACEMENT_A_PRECISER, REPAS, categoriesProposees, estCategorieDepense, nomDeCategorie
} from '../../domain/calculs/depenses.categories';
import { tauxDepuisTva, tvaContenue } from '../../domain/calculs/depenses.tva';
import { type DateISO, type Ratio, dateISO, euros, ratio } from '../../domain/types';
import { motifRefusFichier } from '../../infra/justificatifs';
import { Info } from '../components/Info';
import { TOUS_LES } from '../rythmes';
import styles from './Achats.module.css';

/* ─────────────────────────────────────────────────────────────────────────
   Saisie
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Formulaire d'ajout.
 *
 * Le taux de TVA est saisi, jamais supposé : l'ancienne version appliquait
 * 20 % par défaut, y compris sur des dépenses qui n'en portaient pas.
 */
/**
 * Les champs qu'un humain saisit sur une dépense.
 *
 * Volontairement SANS `justificatifId` ni `rapprochement` : ce ne sont pas des
 * saisies mais des états acquis — une pièce déposée, un mouvement rapproché.
 * Les faire passer par le formulaire ferait détacher le justificatif au
 * premier changement de libellé, ce qui est exactement la raison pour laquelle
 * corriger une dépense était impossible jusqu'ici : il fallait la supprimer et
 * la ressaisir, et tout ce travail-là était perdu.
 */
type ChampsDepense = Pick<
  Depense, 'libelle' | 'fournisseur' | 'provenance' | 'montantTtc' | 'tauxTva' | 'payeeLe' | 'compteId' | 'categorie'
>;

/** Le régime de TVA se lit au jour du paiement ; sans date encore, aujourd'hui. */
const jourDuPaiement = (date: string): DateISO =>
  (/^\d{4}-\d{2}-\d{2}$/.test(date) ? dateISO(date) : dateDuJour());

/** Ce qu'une opération du relevé donne au formulaire : à relire, pas à croire. */
function prefillDepuis(m: MouvementBancaire, repas: boolean, releve: readonly MouvementBancaire[]): Prefill {
  return {
    repas,
    categorie: categorieDevinee(m.libelle),
    rythme: rythmeVu(m, releve),
    peutRevenir: peutDevenirRegle(m.libelle),
    libelle: fournisseurDepuisLibelle(m.libelle),
    fournisseur: fournisseurDepuisLibelle(m.libelle),
    montant: String(Math.abs(m.montant)),
    date: m.date,
    // Le compte de l'opération : c'est lui qui l'emporte de toute façon.
    compteId: m.compteId ?? null
  };
}

interface Prefill {
  readonly repas: boolean;
  /** Devinée au nom de l'enseigne : proposée, jamais imposée. */
  readonly categorie: string | null;
  /** Le rythme que le relevé montre déjà. Une seule ligne n'en montre aucun. */
  readonly rythme: Rythme | null;
  /** Le libellé nomme quelqu'un : la dépense peut être reconnue la prochaine fois. */
  readonly peutRevenir: boolean;
  readonly libelle: string;
  readonly fournisseur: string;
  readonly montant: string;
  readonly date: string;
  readonly compteId: string | null;
}

export function FormulaireDepense(
  { onValider, initiale, depuis, repasDabord = false, photoDabord = false }: {
    readonly onValider: (champs: ChampsDepense, photo: File | null, rythme: Rythme | null) => void;
    /** Ouvert par « Achat en photo » : la photo est le premier champ. */
    readonly photoDabord?: boolean;
    /** L'opération du relevé dont l'achat se crée : elle donne les valeurs de départ. */
    readonly depuis?: MouvementBancaire | undefined;
    readonly repasDabord?: boolean;
    /** La dépense à corriger. Absente, le formulaire en crée une. */
    readonly initiale?: Depense;
  }
) {
  const idChamp = useId();
  const releve = useFaits((e) => e.faits.mouvementsBancaires);
  const [prefill] = useState(() => (depuis === undefined ? undefined : prefillDepuis(depuis, repasDabord, releve)));
  const correction = initiale !== undefined;
  const [libelle, setLibelle] = useState(initiale?.libelle ?? prefill?.libelle ?? '');
  const [fournisseur, setFournisseur] = useState(initiale?.fournisseur ?? prefill?.fournisseur ?? '');
  const [montant, setMontant] = useState(
    initiale === undefined ? (prefill?.montant ?? '') : String(initiale.montantTtc)
  );
  const [taux, setTaux] = useState(
    initiale === undefined ? '20' : String(Math.round(initiale.tauxTva * 1000) / 10)
  );
  const [date, setDate] = useState(initiale?.payeeLe ?? prefill?.date ?? '');
  const [provenance, setProvenance] = useState<ProvenanceFournisseur>(
    initiale?.provenance ?? 'france'
  );
  const comptes = useFaits((e) => e.faits.comptes);
  const [compteId, setCompteId] = useState<string>(initiale?.compteId ?? prefill?.compteId ?? '');
  const [categorie, setCategorie] = useState<string>(initiale?.categorie ?? (prefill?.repas === true ? 'Repas' : prefill?.categorie ?? ''));
  // Un ticket mêle 10 % et 20 % : on recopie la TVA imprimée, le taux moyen s'en déduit.
  const repas = categorie === REPAS;
  const [tvaTicket, setTvaTicket] = useState(
    initiale?.categorie === REPAS
      ? tvaContenue(initiale.montantTtc, initiale.tauxTva).toFixed(2).replace('.', ',') : ''
  );
  const [rythme, setRythme] = useState<Rythme | null>(null);
  const redevable = useFaits((e) => regimeTvaLe(e.faits, jourDuPaiement(date))) === 'assujetti';
  const [erreur, setErreur] = useState<string | null>(null);
  /* La photo reste un fichier EN MÉMOIRE jusqu'à « Enregistrer » : rien n'est déposé
     tant que la dépense n'existe pas. */
  const [photo, setPhoto] = useState<File | null>(null);
  const [refusPhoto, setRefusPhoto] = useState<string | null>(null);

  function soumettre(evenement: React.FormEvent): void {
    evenement.preventDefault();
    const valeur = Number.parseFloat(montant.replace(',', '.'));
    if (!Number.isFinite(valeur) || valeur <= 0) {
      setErreur('Le montant doit être un nombre supérieur à zéro.');
      return;
    }
    let tauxTva: Ratio | null;
    if (repas) {
      // À l'étranger, le ticket ne porte aucune TVA française : rien à demander.
      const tva = provenance === 'france' ? Number.parseFloat(tvaTicket.replace(',', '.')) : 0;
      if (!Number.isFinite(tva)) {
        setErreur('Recopie la TVA imprimée sur le ticket, ou 0 s’il n’en porte pas.');
        return;
      }
      tauxTva = tauxDepuisTva(euros(valeur), euros(tva));
      if (tauxTva === null) {
        setErreur('Cette TVA dépasse 20 % du prix hors taxe : relis le total et la TVA du ticket.');
        return;
      }
    } else {
      const points = Number.parseFloat(taux.replace(',', '.'));
      if (!Number.isFinite(points) || points < 0) {
        setErreur('Le taux de TVA doit être un nombre positif ou nul, lu sur la pièce.');
        return;
      }
      tauxTva = ratio(points / 100);
    }
    setErreur(null);
    onValider({
      libelle: libelle.trim(),
      fournisseur: fournisseur.trim(),
      provenance,
      montantTtc: euros(valeur),
      tauxTva,
      payeeLe: /^\d{4}-\d{2}-\d{2}$/.test(date) ? dateISO(date) : null,
      // Vide : « non précisé ». Un identifiant qui ne désigne plus aucun compte
      // (jamais offert par la liste) retombe aussi à `null`.
      compteId: comptes.some((c) => c.id === compteId) ? compteId : null,
      // Vide : « non classée » — pas « Autre », qui dirait qu'on a regardé.
      categorie: estCategorieDepense(categorie) ? categorie : null
    }, photo, repas ? null : rythme);
  }

  return (
    <form className={styles.formulaire} onSubmit={soumettre}>
      {!correction && (
        <Champ id={`${idChamp}-photo`} libelle="Photo de la pièce">
          {/* Sur téléphone, `capture` ouvre l'appareil photo ; sur ordinateur, c'est le
              sélecteur de fichier. Aucune lecture automatique du ticket : elle
              demanderait un service externe. */}
          <input
            id={`${idChamp}-photo`}
            type="file"
            accept="image/*,application/pdf"
            capture="environment"
            autoFocus={photoDabord}
            onChange={(e) => {
              // Un type ou une taille refusés se disent TOUT DE SUITE, avant que la dépense
              // existe : après l'enregistrement, le message tomberait derrière le détail.
              const f = e.target.files?.[0] ?? null;
              const refus = f === null ? null : motifRefusFichier({ typeMime: f.type, taille: f.size });
              setRefusPhoto(refus);
              setPhoto(refus === null ? f : null);
            }}
          />
          {refusPhoto !== null && <span role="alert" className={styles.verdictDanger}>{refusPhoto}</span>}
          <span className={styles.aide}>
            {photo === null
              ? repas ? 'Le ticket. Sans lui, l’achat reste « sans pièce ».' : 'Facultative. Elle ne s’enregistre qu’avec l’achat.'
              : `${photo.name} — enregistrée avec l’achat.`}
          </span>
        </Champ>
      )}

      <Champ id={`${idChamp}-libelle`} libelle="Libellé">
        <input id={`${idChamp}-libelle`} value={libelle}
          onChange={(e) => setLibelle(e.target.value)} required />
      </Champ>

      <Champ id={`${idChamp}-fournisseur`} libelle="Fournisseur">
        <input id={`${idChamp}-fournisseur`} value={fournisseur}
          onChange={(e) => setFournisseur(e.target.value)} />
      </Champ>

      <Champ id={`${idChamp}-categorie`} libelle="Catégorie">
        <select id={`${idChamp}-categorie`} value={categorie} onChange={(e) => setCategorie(e.target.value)}>
          <option value="">Non classée</option>
          {categoriesProposees(categorie === '' ? null : categorie).map((c) => <option key={c} value={c}>{nomDeCategorie(c)}</option>)}
        </select>
        {/* Un « Déplacement » d'avant le lot 102 : la réponse manque, et la TVA en dépend. */}
        {categorie === DEPLACEMENT_A_PRECISER && redevable && (
          <span className={styles.aide}>
            Un billet, ou un péage ? La TVA d’un billet ne se récupère pas.
          </span>
        )}
        {/* BOI-TVA-DECLA-30-20-20-20, § 130 à 150, version du 19/01/2022, lue le 21/12/2026 :
            https://bofip.impots.gouv.fr/bofip/142-PGP.html
            La TVA d'un repas nécessaire à l'activité se déduit, celui du dirigeant compris : BOI 3 D-3-02 du
            15/07/2002, https://bofip-archives.impots.gouv.fr/bofip/22549-AIDA.html (lu le 22/12/2026). */}
        {repas && redevable && (
          <span className={styles.aide}>
            Sans ton nom et ton adresse, la TVA du restaurant ne se déduit pas.
            <Info libelle="Ce que le ticket de restaurant doit porter">
              Jusqu’à 150 € hors taxe, le restaurant peut te laisser les écrire toi-même sur
              le ticket. Au-delà, il te faut une facture complète.
            </Info>
          </span>
        )}
      </Champ>

      <Champ id={`${idChamp}-montant`} libelle="Montant TTC (€)">
        <input id={`${idChamp}-montant`} inputMode="decimal" value={montant}
          onChange={(e) => setMontant(e.target.value)} required />
      </Champ>

      {repas ? provenance === 'france' && (
        <Champ id={`${idChamp}-tva`} libelle="TVA du ticket (€)">
          <input id={`${idChamp}-tva`} inputMode="decimal" value={tvaTicket}
            onChange={(e) => setTvaTicket(e.target.value)} />
          <span className={styles.aide}>
            Le total de TVA imprimé, tous taux réunis. Zéro s’il n’y en a pas.
          </span>
        </Champ>
      ) : (
        <Champ id={`${idChamp}-taux`} libelle="Taux de TVA (%)">
          <input id={`${idChamp}-taux`} inputMode="decimal" value={taux}
            onChange={(e) => setTaux(e.target.value)} />
        </Champ>
      )}

      <Champ id={`${idChamp}-date`} libelle="Payée le">
        <input id={`${idChamp}-date`} type="date" value={date}
          onChange={(e) => setDate(e.target.value)} />
      </Champ>

      <Champ id={`${idChamp}-provenance`} libelle="Provenance du fournisseur">
        <select id={`${idChamp}-provenance`} value={provenance}
          onChange={(e) => setProvenance(e.target.value as ProvenanceFournisseur)}>
          <option value="france">France</option>
          <option value="ue">Union européenne</option>
          <option value="hors_ue">Hors Union européenne</option>
        </select>
      </Champ>

      {comptes.length > 0 && (
        <Champ id={`${idChamp}-compte`} libelle="Compte">
          <select id={`${idChamp}-compte`} value={compteId} onChange={(e) => setCompteId(e.target.value)}>
            <option value="">Non précisé</option>
            {comptes.map((c) => <option key={c.id} value={c.id}>{c.libelle}</option>)}
          </select>
        </Champ>
      )}

      {prefill?.peutRevenir === true && !repas && (
        <Champ id={`${idChamp}-rythme`} libelle="Cet achat revient">
          <select id={`${idChamp}-rythme`} value={rythme ?? ''} onChange={(e) => setRythme(e.target.value === '' ? null : e.target.value as Rythme)}>
            <option value="">Non, une seule fois</option>
            {(['mois', 'trimestre', 'an'] as const).map((r) => <option key={r} value={r}>{TOUS_LES[r].replace(/^c/u, 'C')}</option>)}
          </select>
          <span className={styles.aide}>
            {rythme !== null ? 'Au prochain relevé, il se rangera seul, et ta prévision le compte à sa date.'
              : prefill.rythme !== null ? `Ton relevé en montre un ${TOUS_LES[prefill.rythme]}.` : 'Un abonnement, une assurance.'}
          </span>
        </Champ>
      )}

      {erreur !== null && <p role="alert" className={styles.verdictDanger}>{erreur}</p>}

      <button type="submit" className={styles.actionPrincipale}>
        {correction ? 'Enregistrer la correction' : prefill === undefined ? (photo === null ? 'Ajouter, puis déposer la pièce' : 'Ajouter l’achat') : 'Créer et relier à l’opération'}
      </button>
    </form>
  );
}

function Champ(
  { id, libelle, children }: { id: string; libelle: string; children: React.ReactNode }
) {
  return (
    <p className={styles.champ}>
      <label htmlFor={id}>{libelle}</label>
      {children}
    </p>
  );
}
