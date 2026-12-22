import { useId, useState } from 'react';
import { renommerCompte, retirerCompte, viderReleve } from '../../state/ecritures.achats';
import { LIBELLE_COMPTE_MAX, usageDuCompte, type Compte } from '../../domain/calculs/comptes';
import { classeeSeule, estATraiter } from '../../domain/calculs/banque.etat';
import type { Faits } from '../../state/schema';
import { ConfirmationSurPlace } from '../components/ConfirmationSurPlace';
import { AvecInfo } from '../components/Intitule';
import { Groupe } from './Tresorerie.pieces';
import styles from './Releve.module.css';

/**
 * « Tes comptes » : renommer un compte, le retirer, ou effacer le relevé.
 *
 * Renommer ne déplace aucune opération — elles portent l'identifiant, pas le
 * nom. Retirer ne supprime rien : les opérations et les dépenses du compte
 * passent à « non précisé », et la confirmation dit combien. Le décompte est
 * calculé à l'ouverture (`usageDuCompte`), jamais gardé : il doit être celui des
 * faits du moment.
 */
export function ComptesDuReleve({ faits }: { readonly faits: Faits }) {
  const [ouvert, setOuvert] = useState(false);
  const total = faits.mouvementsBancaires.length;
  const n = faits.comptes.length;
  if (n === 0 && total === 0) return null;
  return (
    <Groupe titre={n === 0 ? 'Effacer le relevé' : 'Tes comptes'} ouvert={ouvert} onBasculer={() => setOuvert(!ouvert)}
      {...(n === 0 ? {} : { note: `${pluriel(n, 'compte')} · renommer, retirer${total > 0 ? ', effacer le relevé' : ''}` })}>
      {n > 0 && (
        <AvecInfo libelle="Ce que change le nom d’un compte" info={<>
            Un nom pour t’y retrouver. Les opérations suivent le compte, pas son nom&nbsp;:
            renommer ne déplace rien.
          </>}>
          <p className={styles.vide}>Le nom de tes comptes</p>
        </AvecInfo>
      )}
      <ul className={styles.comptes}>
        {faits.comptes.map((c) => <LigneCompte key={c.id} compte={c} faits={faits} />)}
      </ul>
      {/* Les gestes lourds ensemble, en bas (`comptes-pieces.html`, 1) : offert
          sous chaque compte, « Retirer » se trouvait à un doigt de « Renommer ». */}
      <div className={styles.lourds}>
        {faits.comptes.map((c) => <RetraitDuCompte key={c.id} compte={c} faits={faits} />)}
        {total > 0 && <EffacerLeReleve faits={faits} />}
      </div>
    </Groupe>
  );
}

/**
 * EFFACER LE RELEVÉ DEMANDE UNE CONFIRMATION, QUI DIT CE QUI PART.
 *
 * Un clic vidait tout, sans retour possible : chaque rapprochement fait à la
 * main et chaque rémunération pointée avec. Les dépenses et les recettes, elles,
 * restent — on le dit aussi, pour qu'on ose effacer un relevé importé par erreur.
 */
function EffacerLeReleve({ faits }: { readonly faits: Faits }) {
  const total = faits.mouvementsBancaires.length;
  // Pas celles que FREEL a classées : un nouvel import les classerait de même.
  const pointeesALaMain = faits.mouvementsBancaires.filter((m) => !estATraiter(m) && !classeeSeule(m)).length;
  return (
    <ConfirmationSurPlace
      libelle="Effacer les opérations importées"
      classeDeclencheur={styles.renommer}
      consequence={(
        <>
          {total} opération{total > 1 ? 's' : ''} quitteront le relevé
          {pointeesALaMain > 0 && (
            <>, dont {pointeesALaMain} déjà rapprochée{pointeesALaMain > 1 ? 's' : ''} ou
              pointée{pointeesALaMain > 1 ? 's' : ''} à la main — ce travail sera perdu</>
          )}. Tes dépenses et tes recettes restent, tes échéances payées aussi.
        </>
      )}
      libelleConfirmer="Tout effacer"
      libelleGarder="Garder le relevé"
      onConfirmer={viderReleve}
    />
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
  { compte, faits }: { readonly compte: Compte; readonly faits: Faits }
) {
  const usage = usageDuCompte(faits, compte.id);
  return (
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
        onConfirmer={() => { retirerCompte(compte.id); }}
    />
  );
}
