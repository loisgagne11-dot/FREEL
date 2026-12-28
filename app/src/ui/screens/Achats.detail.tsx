import { useId, useState } from 'react';
import { useFaits } from '../../state/store';
import type { LigneDepense } from '../../state/selecteurs.achats';
import { type CategorieDepense, nomDeCategorie } from '../../domain/calculs/depenses.categories';
import { type EtatRapprochement, libelleMotif } from '../../domain/calculs/depenses';
import { libelleDuCompte } from '../../domain/calculs/comptes';
import { lienDe } from '../../domain/calculs/lienPiece';
import {
  type MetaJustificatif, type StockageJustificatifs, deposerJustificatif, verifierIntegrite
} from '../../infra/justificatifs';
import { partagerFichier, peutPartagerFichier } from '../../infra/partage';
import { ConfirmationSurPlace } from '../components/ConfirmationSurPlace';
import { Info } from '../components/Info';
import { LienPiece } from '../components/LienPiece';
import { Montant } from '../components/Montant';
import { dateCourte, eurExact } from '../format';
import { EtatAuReleve, SupprimerDepense, libelleProvenance } from './Achats.gestes';
import styles from './Achats.module.css';

/* ─────────────────────────────────────────────────────────────────────────
   Détail
   ───────────────────────────────────────────────────────────────────────── */

/** Ce que le dépôt d'une pièce a donné. Affiché tel quel, succès comme refus. */
type Retour = { readonly ton: 'succes' | 'echec'; readonly texte: string } | null;

/** Exporté par défaut : la page le charge à la demande, il ne sert qu'au clic. */
export default function DetailDepense(
  { ligne, categorie, stockage, photoInitiale, banqueReliee, onAttacher, onLien, onRapprocher, onCorriger, onSupprimer }: {
    ligne: LigneDepense;
    /** Dite ou devinée : la même que dans la liste. */
    categorie: CategorieDepense | null;
    stockage: StockageJustificatifs;
    /** La photo prise à l'ajout (« photo d'abord »), à partager depuis ce détail. */
    photoInitiale: File | null;
    banqueReliee: boolean;
    onAttacher: (idJustificatif: string | null) => void;
    onLien: (lien: string | null) => void;
    onRapprocher: (etat: EtatRapprochement) => void;
    onCorriger: () => void;
    onSupprimer: () => void;
  }
) {
  const { depense, tva } = ligne;
  const comptes = useFaits((e) => e.faits.comptes);
  const [retour, setRetour] = useState<Retour>(null);
  const [enCours, setEnCours] = useState(false);
  // La photo prise ici, gardée en mémoire le temps de l'envoyer ailleurs : sans
  // copie dans FREEL (case décochée), elle n'existe nulle part d'autre.
  const [garderCopie, setGarderCopie] = useState(true);
  const [photo, setPhoto] = useState<File | null>(photoInitiale);
  const [inviterLien, setInviterLien] = useState(false);
  const idChamp = useId();

  function prendrePhoto(fichier: File): void {
    setPhoto(fichier);
    setInviterLien(false);
    if (garderCopie) void deposer(fichier);
  }

  async function envoyerPhoto(): Promise<void> {
    if (photo === null) return;
    const issue = await partagerFichier(photo);
    if (issue === 'partage') setInviterLien(true);
    else if (issue === 'indisponible') {
      setRetour({ ton: 'echec', texte: 'Ton navigateur ne peut pas envoyer ce fichier : enregistre la photo sur le téléphone, puis dépose-la dans OneDrive.' });
    }
  }

  async function deposer(fichier: File): Promise<void> {
    setEnCours(true);
    setRetour(null);
    try {
      const resultat = await deposerJustificatif(
        stockage,
        { nom: fichier.name, typeMime: fichier.type, contenu: fichier },
        { nature: 'depense', id: depense.id }
      );
      if (resultat.statut === 'refuse') {
        setRetour({ ton: 'echec', texte: resultat.motif });
        return;
      }
      onAttacher(resultat.meta.id);
      setRetour({ ton: 'succes', texte: resumerPiece(resultat.meta) });
    } catch {
      // Un stockage indisponible ne doit pas laisser croire que la pièce est
      // conservée : sans elle, la TVA n'est pas récupérable, et l'utilisateur
      // doit pouvoir réessayer en connaissance de cause.
      setRetour({
        ton: 'echec',
        texte: 'La pièce n’a pas pu être conservée. Rien n’a été enregistré.'
      });
    } finally {
      setEnCours(false);
    }
  }

  async function verifier(): Promise<void> {
    if (depense.justificatifId === null) return;
    setEnCours(true);
    try {
      const verdict = await verifierIntegrite(stockage, depense.justificatifId);
      setRetour(verdict.intacte
        ? { ton: 'succes', texte: 'La pièce est intacte depuis son dépôt.' }
        : { ton: 'echec', texte: verdict.motif ?? 'Vérification impossible.' });
    } catch {
      setRetour({ ton: 'echec', texte: 'La pièce n’a pas pu être relue.' });
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className={styles.detail}>
      <dl className={styles.faits}>
        <Fait terme="Fournisseur" valeur={depense.fournisseur || '—'} />
        <Fait terme="Payée le" valeur={dateCourte(depense.payeeLe)} />
        <Fait terme="Montant TTC" valeur={eurExact(depense.montantTtc)} />
        <Fait terme="Taux de TVA" valeur={`${(depense.tauxTva * 100).toFixed(1).replace('.', ',')} %`} />
        <Fait terme="Provenance" valeur={libelleProvenance(depense.provenance)} />
        <Fait terme="Catégorie" valeur={categorie === null ? 'À classer' : nomDeCategorie(categorie)} />
        {comptes.length > 0 && (
          <Fait
            terme="Compte"
            valeur={libelleDuCompte(comptes, ligne.compteId)
              ?? (ligne.compteId === null ? 'Non précisé' : 'Compte inconnu')}
          />
        )}
        <Fait
          terme="Régime au paiement"
          valeur={ligne.regimeTva === 'franchise' ? 'Franchise en base' : 'Assujetti à la TVA'}
        />
      </dl>

      <section className={styles.bloc} aria-labelledby={`${idChamp}-tva`}>
        <h3 id={`${idChamp}-tva`} className={styles.titreBloc}>TVA</h3>
        {tva.motifNonRecuperable === null
          ? (
            <p className={styles.verdictAccent}>
              <Montant>{eurExact(tva.recuperable)}</Montant> récupérables.
            </p>
          )
          : (
            <>
              <p className={styles.verdict}>{libelleMotif(tva.motifNonRecuperable, ligne.regimeTva)}</p>
              {tva.aAutoliquider > 0 && (
                <p className={styles.verdictAttention}>
                  <Montant>{eurExact(tva.aAutoliquider)}</Montant> à autoliquider et à déclarer.
                </p>
              )}
            </>
          )}
      </section>

      <section className={styles.bloc} aria-labelledby={`${idChamp}-piece`}>
        <h3 id={`${idChamp}-piece`} className={styles.titreBloc}>
          Justificatif
          <Info libelle="Ce que conserve l’application">
            Le fichier lui-même est conservé, avec son empreinte et la date du
            dépôt. L’empreinte permet de montrer que la pièce n’a pas changé
            depuis&nbsp;: sans elle, une copie numérique ne prouve rien.
          </Info>
        </h3>

        {depense.justificatifId === null
          ? <p className={styles.verdictDanger}>Aucune pièce conservée.</p>
          : <p className={styles.verdictAccent}>Une pièce est conservée.</p>}

        <label className={styles.champFichier} htmlFor={`${idChamp}-fichier`}>
          {depense.justificatifId === null ? 'Déposer une pièce' : 'Remplacer la pièce'}
        </label>
        <input
          id={`${idChamp}-fichier`}
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/heic,image/webp"
          disabled={enCours}
          onChange={(e) => {
            const fichier = e.target.files?.[0];
            if (fichier) void deposer(fichier);
          }}
        />

        {/* AVANT le champ photo : la case est lue au moment de la photo, et placée
            dessous, on la décoche une fois la copie déjà déposée. */}
        <label className={styles.champFichier}>
          <input type="checkbox" checked={garderCopie} onChange={(e) => setGarderCopie(e.target.checked)} />
          {' '}Pour la photo : garder aussi une copie dans FREEL
        </label>
        {!garderCopie && (
          <p className={styles.aide}>
            Sans copie ici, il n’y a ni empreinte ni preuve que la pièce n’a pas changé, et la TVA
            de cet achat ne sera pas récupérable&nbsp;: seul le lien reste.
          </p>
        )}

        {/* Sur téléphone, `capture` ouvre l'appareil photo d'un geste. Il reste un
            second déclencheur et ne remplace pas le premier : `capture` seul
            interdirait de choisir un reçu déjà dans la galerie ou un PDF. */}
        <label className={styles.champFichier} htmlFor={`${idChamp}-photo`}>Photographier la pièce</label>
        <input
          id={`${idChamp}-photo`}
          type="file"
          accept="image/*"
          capture="environment"
          disabled={enCours}
          onChange={(e) => {
            const fichier = e.target.files?.[0];
            if (fichier) prendrePhoto(fichier);
          }}
        />
        {photo !== null && peutPartagerFichier(photo) && (
          <button type="button" className={styles.action} disabled={enCours} onClick={() => void envoyerPhoto()}>
            Partager la photo… (OneDrive, par exemple)
          </button>
        )}

        {depense.justificatifId !== null && (
          <div className={styles.actions}>
            <button type="button" className={styles.action} disabled={enCours} onClick={() => void verifier()}>
              Vérifier l’intégrité
            </button>
            {/* Détacher fait perdre la TVA récupérable, et le fichier ne se
                rattache qu'en le redéposant : confirmé, comme le reste de ce
                qui ne se défait pas d'un clic. */}
            <ConfirmationSurPlace
              libelle="Détacher"
              precision="la pièce de cette dépense"
              classeDeclencheur={styles.action}
              consequence={(
                <>
                  La pièce ne sera plus rattachée à cette dépense
                  {tva.recuperable > 0 && (
                    <>&nbsp;: ses <Montant>{eurExact(tva.recuperable)}</Montant> de TVA ne seront plus récupérables</>
                  )}. Le fichier reste dans l’archive des justificatifs, parmi les
                  pièces sans fait&nbsp;; pour le rattacher, il faudra le redéposer.
                </>
              )}
              libelleConfirmer="Détacher la pièce"
              desactive={enCours}
              onConfirmer={() => { onAttacher(null); setRetour(null); }}
            />
          </div>
        )}

        {retour !== null && (
          <p
            role="status"
            className={retour.ton === 'succes' ? styles.verdictAccent : styles.verdictDanger}
          >
            {retour.texte}
          </p>
        )}
      </section>

      <LienPiece lien={lienDe(depense)} onEnregistrer={onLien} classeBloc={styles.bloc} classeTitre={styles.titreBloc} inviter={inviterLien} />

      <section className={styles.bloc} aria-labelledby={`${idChamp}-banque`}>
        <h3 id={`${idChamp}-banque`} className={styles.titreBloc}>Rapprochement</h3>
        {banqueReliee
          ? (
            <EtatAuReleve etat={depense.rapprochement} onRapprocher={onRapprocher} />
          )
          : (
            <p className={styles.verdict}>
              Aucun relevé bancaire n’est disponible. L’état stocké est conservé
              et sera repris dès qu’un relevé le sera.
            </p>
          )}
      </section>

      <div className={styles.actionsDetail}>
        {/* Corriger AVANT supprimer, et à distance : jusqu'ici la seule façon
            de rattraper une faute de saisie était de supprimer puis ressaisir
            — ce qui détachait la pièce et perdait l'état de rapprochement. */}
        <button type="button" className={styles.actionPrincipale} onClick={onCorriger}>
          Corriger cette dépense
        </button>
        <SupprimerDepense ligne={ligne} classe={styles.supprimer} libelle="Supprimer cette dépense" onSupprimer={onSupprimer} />
      </div>
    </div>
  );
}

function resumerPiece(meta: MetaJustificatif): string {
  const ko = Math.max(1, Math.round(meta.taille / 1024));
  return `Pièce conservée : ${meta.nomFichier} (${ko} Ko), empreinte ${meta.empreinte.slice(0, 12)}…`;
}

function Fait({ terme, valeur }: { terme: string; valeur: string }) {
  return (
    <div className={styles.fait}>
      <dt>{terme}</dt>
      <dd><Montant>{valeur}</Montant></dd>
    </div>
  );
}
