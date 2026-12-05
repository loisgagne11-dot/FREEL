import { useId, useState } from 'react';
import { renommerCompte, retirerCompte } from '../../state/ecritures.achats';
import { LIBELLE_COMPTE_MAX, usageDuCompte, type Compte } from '../../domain/calculs/comptes';
import type { Faits } from '../../state/schema';
import { ConfirmationSurPlace } from '../components/ConfirmationSurPlace';
import styles from './Releve.module.css';

/**
 * « Tes comptes » : renommer un compte, ou le retirer.
 *
 * Renommer ne déplace aucune opération — elles portent l'identifiant, pas le
 * nom. Retirer ne supprime rien : les opérations et les dépenses du compte
 * passent à « non précisé », et la confirmation dit combien. Le décompte est
 * calculé à l'ouverture (`usageDuCompte`), jamais gardé : il doit être celui des
 * faits du moment.
 */
export function ComptesDuReleve({ faits }: { readonly faits: Faits }) {
  const idCarte = useId();
  if (faits.comptes.length === 0) return null;
  return (
    <section className={styles.carte} aria-labelledby={`${idCarte}-titre`}>
      <h2 id={`${idCarte}-titre`} className={styles.titreCarte}>Tes comptes</h2>
      <p className={styles.vide}>
        Un nom pour t’y retrouver. Les opérations suivent le compte, pas son nom&nbsp;:
        renommer ne déplace rien.
      </p>
      <ul className={styles.comptes}>
        {faits.comptes.map((c) => <LigneCompte key={c.id} compte={c} faits={faits} />)}
      </ul>
    </section>
  );
}

function LigneCompte({ compte, faits }: { readonly compte: Compte; readonly faits: Faits }) {
  const id = useId();
  const [nom, setNom] = useState(compte.libelle);
  const [motif, setMotif] = useState<string | null>(null);
  const usage = usageDuCompte(faits, compte.id);
  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;
  const inchange = nom.replace(/\s+/g, ' ').trim() === compte.libelle;

  return (
    <li className={styles.ligneCompte}>
      <div className={styles.champCompte}>
        <label className={styles.champFichier} htmlFor={id}>Nom du compte</label>
        <input
          id={id}
          value={nom}
          maxLength={LIBELLE_COMPTE_MAX}
          aria-invalid={motif !== null}
          onChange={(e) => { setNom(e.target.value); setMotif(null); }}
        />
      </div>
      <p className={styles.vide}>
        {pluriel(usage.operations, 'opération')} · {pluriel(usage.depenses, 'dépense')}
      </p>
      {motif !== null && <p role="alert" className={styles.echec}>{motif}</p>}
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.action}
          disabled={inchange}
          onClick={() => {
            const r = renommerCompte(compte.id, nom);
            if ('motif' in r) setMotif(r.motif);
          }}
        >
          Renommer
        </button>
        <ConfirmationSurPlace
          libelle={`Retirer « ${compte.libelle} »`}
          classeDeclencheur={styles.action}
          consequence={(
            <>
              {pluriel(usage.operations, 'opération')} et {pluriel(usage.depenses, 'dépense')} de ce
              compte passent à « Non précisé ». Rien n’est supprimé : ni opération, ni dépense, ni
              pièce. Réimporte le relevé sur un autre compte pour les y rattacher.
            </>
          )}
          libelleConfirmer="Retirer le compte"
          libelleGarder="Garder"
          onConfirmer={() => retirerCompte(compte.id)}
        />
      </div>
    </li>
  );
}
