import { useId, useState } from 'react';
import { renommerCompte, retirerCompte } from '../../state/ecritures.achats';
import { LIBELLE_COMPTE_MAX, usageDuCompte, type Compte } from '../../domain/calculs/comptes';
import type { Faits } from '../../state/schema';
import { ConfirmationSurPlace } from '../components/ConfirmationSurPlace';
import { AvecInfo } from '../components/Intitule';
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
export function ComptesDuReleve(
  { faits, compteChoisi, onRetire }: {
    readonly faits: Faits;
    /** Le compte choisi pour l'import, juste au-dessus ; '' ou un marqueur sinon. */
    readonly compteChoisi: string;
    readonly onRetire: () => void;
  }
) {
  const idCarte = useId();
  if (faits.comptes.length === 0) return null;
  /* « RETIRER » POUR LE SEUL COMPTE CHOISI (`comptes-pieces.html`, 1) : offert
     sous chaque compte, un geste rare et lourd se trouvait à côté du geste
     courant — renommer —, à un doigt près. Il suit le choix du compte à
     l'import, juste au-dessus : on retire celui qu'on a sous les yeux. */
  const aRetirer = faits.comptes.find((c) => c.id === compteChoisi) ?? null;
  return (
    <section className={styles.carte} aria-labelledby={`${idCarte}-titre`}>
      <AvecInfo libelle="Ce que change le nom d’un compte" info={<>
          Un nom pour t’y retrouver. Les opérations suivent le compte, pas son nom&nbsp;:
          renommer ne déplace rien.
        </>}>
        <h2 id={`${idCarte}-titre`} className={styles.titreCarte}>Tes comptes</h2>
      </AvecInfo>
      <ul className={styles.comptes}>
        {faits.comptes.map((c) => <LigneCompte key={c.id} compte={c} faits={faits} />)}
      </ul>
      {aRetirer !== null && <RetraitDuCompte key={aRetirer.id} compte={aRetirer} faits={faits} onRetire={onRetire} />}
    </section>
  );
}

function LigneCompte({ compte, faits }: { readonly compte: Compte; readonly faits: Faits }) {
  const id = useId();
  const [nom, setNom] = useState(compte.libelle);
  const [motif, setMotif] = useState<string | null>(null);
  const usage = usageDuCompte(faits, compte.id);
  const inchange = nom.replace(/\s+/g, ' ').trim() === compte.libelle;

  return (
    <li className={styles.ligneCompte}>
      {/* Le nom et son geste côte à côte (`comptes-pieces.html`, 1) : empilés,
          « Renommer » se lisait comme un bouton de la carte, pas du compte. */}
      <div className={styles.nomEtGeste}>
        <label className={styles.pourLecteur} htmlFor={id}>Nom du compte</label>
        <input
          id={id}
          className={styles.nomCompte}
          value={nom}
          maxLength={LIBELLE_COMPTE_MAX}
          aria-invalid={motif !== null}
          onChange={(e) => { setNom(e.target.value); setMotif(null); }}
        />
        <button
          type="button"
          className={styles.renommer}
          disabled={inchange}
          onClick={() => {
            const r = renommerCompte(compte.id, nom);
            if ('motif' in r) setMotif(r.motif);
          }}
        >
          Renommer
        </button>
      </div>
      <p className={styles.vide}>
        {pluriel(usage.operations, 'opération')} · {pluriel(usage.depenses, 'dépense')}
      </p>
      {motif !== null && <p role="alert" className={styles.echec}>{motif}</p>}
    </li>
  );
}

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

function RetraitDuCompte(
  { compte, faits, onRetire }: { readonly compte: Compte; readonly faits: Faits; readonly onRetire: () => void }
) {
  const usage = usageDuCompte(faits, compte.id);
  return (
    <div className={styles.retraitCompte}>
      <ConfirmationSurPlace
        libelle={`Retirer « ${compte.libelle} »`}
        classeDeclencheur={styles.renommer}
        consequence={(
          <>
            {pluriel(usage.operations, 'opération')} et {pluriel(usage.depenses, 'dépense')} de ce
            compte passent à « Non précisé ». Rien n’est supprimé : ni opération, ni dépense, ni
            pièce. Réimporte le relevé sur un autre compte pour les y rattacher.
          </>
        )}
        libelleConfirmer="Retirer le compte"
        libelleGarder="Garder"
        onConfirmer={() => { retirerCompte(compte.id); onRetire(); }}
      />
    </div>
  );
}
