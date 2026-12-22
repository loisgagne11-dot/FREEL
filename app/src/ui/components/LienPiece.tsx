import { useEffect, useId, useRef, useState } from 'react';
import { lirePieceEnLigne } from '../../domain/calculs/lienPiece';
import { AvecInfo } from './Intitule';
import styles from './LienPiece.module.css';

/**
 * Le lien vers une facture rangée ailleurs (OneDrive…), sur une facture émise
 * ou un achat. Un repère : il ne remplace pas la pièce conservée et ne change
 * aucun chiffre — le texte le dit, parce que l'oublier ferait croire qu'une TVA
 * est justifiée par une adresse.
 *
 * Retirer le lien n'est pas confirmé : il ne se perd rien qu'un collage ne
 * rétablisse, contrairement à détacher une pièce.
 *
 * `rel="noopener noreferrer"` : la page distante ne reçoit ni la fenêtre
 * d'origine ni l'adresse de l'application.
 */
export function LienPiece(
  { lien, onEnregistrer, classeBloc, classeTitre, inviter = false }: {
    readonly lien: string | null;
    readonly onEnregistrer: (lien: string | null) => void;
    /** Les classes du parent : le bloc doit avoir le rythme de ses voisins, et une copie du CSS dérive. */
    readonly classeBloc?: string | undefined;
    readonly classeTitre?: string | undefined;
    /** La photo vient d'être envoyée ailleurs : le champ prend le focus et dit quoi coller. */
    readonly inviter?: boolean;
  }
) {
  const id = useId();
  const [saisie, setSaisie] = useState('');
  const [modifie, setModifie] = useState(false);
  const [refus, setRefus] = useState<string | null>(null);
  const champ = useRef<HTMLInputElement>(null);
  useEffect(() => { if (inviter) champ.current?.focus(); }, [inviter]);

  function valider(): void {
    const lu = lirePieceEnLigne(saisie);
    if (lu.statut === 'refuse') { setRefus(lu.motif); return; }
    setRefus(null);
    setModifie(false);
    setSaisie('');
    onEnregistrer(lu.lien);
  }

  const lu = lien === null ? null : lirePieceEnLigne(lien);
  const saisieOuverte = lien === null || modifie;

  return (
    <section className={classeBloc ?? styles.bloc} aria-labelledby={`${id}-t`}>
      <AvecInfo libelle="À quoi sert ce lien" info={<>
          Pour la retrouver là où tu la ranges (OneDrive, par exemple). C’est un
          repère&nbsp;: il ne remplace pas la pièce conservée ici et ne justifie
          aucune TVA. Il part avec l’export de tes données.
        </>}>
        <h3 id={`${id}-t`} className={classeTitre ?? styles.titre}>Lien vers la facture</h3>
      </AvecInfo>
      {/* Un lien « toute personne disposant du lien » ouvre le fichier sans
          compte : il est copié dans les faits, l'historique et l'export JSON,
          et qui obtient l'export obtient la facture. Le dire avant le collage,
          sans quoi le choix du partage se fait à l'aveugle ; une fois posé, il
          ne se répète plus. */}
      {saisieOuverte && (
      <p className={styles.aide}>
        Il ouvre le fichier à qui le détient&nbsp;: préfère un partage réservé.
      </p>
      )}

      {lu !== null && lu.statut === 'ok' && (
        <p className={styles.lien}>
          <a href={lu.lien} target="_blank" rel="noopener noreferrer">Ouvrir la facture</a>
          {' '}<span className={styles.hote}>({lu.hote})</span>
        </p>
      )}
      {lu !== null && lu.statut === 'refuse' && (
        <p className={styles.erreur}>Le lien enregistré n’est plus lisible : colle-le à nouveau.</p>
      )}

      {saisieOuverte && (
        <>
          <label htmlFor={`${id}-champ`} className={styles.aide}>Adresse de partage</label>
          <input
            id={`${id}-champ`}
            ref={champ}
            className={styles.champ}
            type="url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://…"
            value={saisie}
            onChange={(e) => { setSaisie(e.target.value); setRefus(null); }}
          />
          {inviter && (
            <p className={styles.aide}>
              Dans OneDrive&nbsp;: appui long sur la photo › Copier le lien, puis colle-le ici.
            </p>
          )}
          {refus !== null && <p role="alert" className={styles.erreur}>{refus}</p>}
        </>
      )}

      <div className={styles.actions}>
        {saisieOuverte
          ? <button type="button" className={styles.action} onClick={valider}>Enregistrer le lien</button>
          : <button type="button" className={styles.action} onClick={() => setModifie(true)}>Changer le lien</button>}
        {lien !== null && modifie && (
          <button type="button" className={styles.action} onClick={() => { setModifie(false); setSaisie(''); setRefus(null); }}>
            Annuler
          </button>
        )}
        {lien !== null && (
          <button type="button" className={styles.action} onClick={() => { setModifie(false); setRefus(null); onEnregistrer(null); }}>
            Retirer le lien
          </button>
        )}
      </div>
    </section>
  );
}
