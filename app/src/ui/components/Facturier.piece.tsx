import { useId, useState } from 'react';
import { lienDe } from '../../domain/calculs/lienPiece';
import { emiseParFreel } from '../../domain/calculs/emission';
import type { FactureSuivie } from '../../domain/calculs/facturier';
import {
  type MetaJustificatif, type StockageJustificatifs, deposerJustificatif, verifierIntegrite
} from '../../infra/justificatifs';
import type { Recette } from '../../state/schema';
import { ConfirmationSurPlace } from './ConfirmationSurPlace';
import { Info } from './Info';
import { LienPiece } from './LienPiece';
import styles from './Facturier.module.css';

/** Ce que le dépôt d'une pièce a donné. Affiché tel quel, succès comme refus. */
type RetourJustificatif = { readonly ton: 'succes' | 'echec'; readonly texte: string } | null;

/**
 * Le panneau de pièce jointe d'une recette.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * FACULTATIF, ET DIT COMME TEL
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Contrairement à Achats, où l'absence de pièce coûte une TVA non
 * récupérable, aucun calcul de ce panneau ne dépend de la présence d'une
 * pièce : une facture émise par l'application se reconstruit déjà entière
 * depuis ses faits. Sans le dire, l'écran laisserait croire à une obligation
 * qui n'existe pas ici — c'est le cas contraire de celui d'Achats, mais la
 * même exigence de ne rien laisser deviner.
 *
 * Le geste — déposer, remplacer, vérifier l'intégrité, détacher — est
 * délibérément le même qu'en Achats : c'est la même pièce, au même sens
 * probant, seule la nature du fait change.
 */
export function PanneauJustificatif(
  { facture, stockage, onAttacher, onLien, onOuvrir }: {
    readonly facture: FactureSuivie<Recette>;
    readonly stockage: StockageJustificatifs;
    readonly onAttacher: (idJustificatif: string | null) => void;
    readonly onLien: (lien: string | null) => void;
    readonly onOuvrir: (idJustificatif: string) => void;
  }
) {
  const { recette } = facture;
  // `?? null` et non `=== null` : une recette antérieure au schéma 16 ne
  // porte pas le champ du tout (`undefined`), et le confondre avec « une
  // pièce existe » afficherait un faux positif sur tout compte repris.
  const justificatifId = recette.justificatifId ?? null;
  const [retour, setRetour] = useState<RetourJustificatif>(null);
  const [enCours, setEnCours] = useState(false);
  const idChamp = useId();

  async function deposer(fichier: File): Promise<void> {
    setEnCours(true);
    setRetour(null);
    try {
      const resultat = await deposerJustificatif(
        stockage,
        { nom: fichier.name, typeMime: fichier.type, contenu: fichier },
        { nature: 'recette', id: recette.id }
      );
      if (resultat.statut === 'refuse') {
        setRetour({ ton: 'echec', texte: resultat.motif });
        return;
      }
      onAttacher(resultat.meta.id);
      setRetour({ ton: 'succes', texte: resumerPieceRecette(resultat.meta) });
    } catch {
      // Un stockage indisponible ne doit pas laisser croire que la pièce est
      // conservée : l'utilisateur doit pouvoir réessayer en connaissance de
      // cause, pas découvrir l'absence de pièce au moment d'un contrôle.
      setRetour({
        ton: 'echec',
        texte: 'La pièce n’a pas pu être conservée. Rien n’a été enregistré.'
      });
    } finally {
      setEnCours(false);
    }
  }

  async function verifier(): Promise<void> {
    if (justificatifId === null) return;
    setEnCours(true);
    try {
      const verdict = await verifierIntegrite(stockage, justificatifId);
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
    <div className={styles.panneau}>
      <p className={styles.rappel}>
        {recette.numero || 'Sans numéro'} — {recette.clientNom || 'client non renseigné'}
      </p>

      {/* Les deux cas ne disent pas la même chose : une facture de FREEL se
          reconstruit, une facture de Tiime n'existe ici que par sa pièce. Le
          même texte pour les deux laisserait croire la seconde facultative au
          même titre. */}
      <p className={styles.aide}>
        {emiseParFreel(recette)
          ? 'Facultatif : cette facture se reconstruit depuis tes faits.'
          : 'À joindre : FREEL n’a pas le document de cette facture.'}
        <Info libelle="À quoi sert la pièce, et où elle vit">
          {emiseParFreel(recette)
            ? <>Une facture émise dans l’application n’a besoin d’aucune pièce jointe. Cette
              pièce sert aux factures établies AILLEURS, ou reprises de l’ancienne version — la
              joindre est ce qui leur donne une valeur probante en contrôle.</>
            : <>Émise dans ton logiciel, sa pièce est la seule copie que FREEL en garde. La
              joindre est ce qui lui donne une valeur probante en contrôle.</>}
          {' '}Elle vit sur cet appareil&nbsp;: les pièces ne suivent pas encore ton
          compte — l’archive complète, dans Réglages › Données, les emporte.
        </Info>
      </p>

      {justificatifId === null
        ? <p className={styles.verdict}>Aucune pièce conservée.</p>
        : <p className={styles.verdictAccent}>Une pièce est conservée.</p>}

      <label className={styles.champFichier} htmlFor={`${idChamp}-fichier`}>
        {justificatifId === null ? 'Déposer une pièce' : 'Remplacer la pièce'}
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

      {justificatifId !== null && (
        <div className={styles.ligneActions}>
          <button type="button" className={styles.actionLigne} disabled={enCours}
            onClick={() => onOuvrir(justificatifId)}>
            Ouvrir la pièce
          </button>
          <button
            type="button"
            className={styles.actionSecondaire}
            disabled={enCours}
            onClick={() => void verifier()}
          >
            Vérifier l’intégrité
          </button>
          <ConfirmationSurPlace
            libelle="Détacher"
            precision="la pièce de cette facture"
            classeDeclencheur={styles.actionSecondaire}
            consequence={(
              <>
                La pièce ne sera plus rattachée à la facture
                {' '}{facture.recette.numero || 'sans numéro'}. Le fichier reste dans
                l’archive des justificatifs, parmi les pièces sans fait&nbsp;; pour
                le rattacher, il faudra le redéposer.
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

      <LienPiece lien={lienDe(recette)} onEnregistrer={onLien} />
    </div>
  );
}

function resumerPieceRecette(meta: MetaJustificatif): string {
  const ko = Math.max(1, Math.round(meta.taille / 1024));
  return `Pièce conservée : ${meta.nomFichier} (${ko} Ko), empreinte ${meta.empreinte.slice(0, 12)}…`;
}
