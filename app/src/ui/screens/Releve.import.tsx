import { useId, useRef, useState } from 'react';
import { ajouterCompte } from '../../state/ecritures.achats';
import { importerReleve } from '../../state/ecritures.carnet';
import { classerLesSures } from '../../state/ecritures.classement';
import { rapprocherLesSures } from '../../state/ecritures.rangement';
import { constaterSolde } from '../../state/ecritures.soldeConstate';
import { verificationDuSolde } from '../../state/selecteurs.reglages';
import { useFaits } from '../../state/store';
import { LIBELLE_COMPTE_MAX, libelleCompteValide, libelleDuCompte } from '../../domain/calculs/comptes';
import { motifReleveTropVolumineux } from '../../infra/releveCsv';
import type { RapportLecture } from '../../infra/releveCsv';
import { Info } from '../components/Info';
import { VerifierLeSolde } from '../components/VerifierLeSolde';
import { enumerer, facturesTrouvees, vueDesQuestions } from '../questionsDuReleve';
import styles from './Releve.module.css';

/** Valeur de la liste des comptes qui demande à en créer un. */
const NOUVEAU = '__nouveau__';

type Retour =
  | { readonly ton: 'succes'; readonly texte: string; readonly rapport: RapportLecture }
  | { readonly ton: 'echec'; readonly texte: string }
  | null;

/**
 * « Importer un relevé » : le compte, le fichier, et ce que FREEL en a compris.
 *
 * L'import dit ce qu'il a COMPRIS du fichier — colonnes reconnues, format de
 * date, lignes écartées et pourquoi. Il n'existe pas de format d'export
 * bancaire, et une colonne mal interprétée entrerait sinon dans les comptes sans
 * que rien ne le signale.
 */
export function ImportDuReleve() {
  const faits = useFaits((e) => e.faits);
  const [retour, setRetour] = useState<Retour>(null);
  const [enCours, setEnCours] = useState(false);
  const [plusTard, setPlusTard] = useState(false);
  const choix = useRef<HTMLInputElement>(null);
  const idChamp = useId();
  /* Le choix du compte de l'import. `''` : non précisé ; `NOUVEAU` : le nom se
     saisit juste dessous, et le compte n'est créé qu'une fois le fichier lu —
     un fichier refusé ne doit pas laisser derrière lui un compte vide. */
  const [compteChoisi, setCompteChoisi] = useState<string>(() => (faits.comptes.length === 1 ? faits.comptes[0]?.id ?? '' : ''));
  // Un compte retiré entre-temps, plus bas dans la fenêtre, ne se choisit plus.
  const choisi = compteChoisi === NOUVEAU || faits.comptes.some((c) => c.id === compteChoisi) ? compteChoisi : '';
  const [nomNouveau, setNomNouveau] = useState('');

  async function importer(fichier: File): Promise<void> {
    setRetour(null);
    const tropLourd = motifReleveTropVolumineux(fichier);
    if (tropLourd !== null) { setRetour({ ton: 'echec', texte: tropLourd }); return; }
    // Le nom d'un nouveau compte se contrôle AVANT de lire le fichier : un nom
    // refusé se corrige tout de suite, pas après un import à refaire.
    if (choisi === NOUVEAU) {
      const valide = libelleCompteValide(nomNouveau, faits.comptes);
      if ('motif' in valide) { setRetour({ ton: 'echec', texte: valide.motif }); return; }
    }
    setEnCours(true);
    try {
      // Chargé au choix du fichier, comme le lecteur de PDF : ni l'analyseur OFX
      // ni la bascule CSV/OFX n'ont à peser sur l'ouverture de l'écran.
      const { lireFichierReleve } = await import('../../infra/releve');
      const lecture = await lireFichierReleve(fichier);
      if (lecture.statut === 'refuse') {
        setRetour({ ton: 'echec', texte: lecture.motif });
        return;
      }
      let compteId: string | null = choisi === '' ? null : choisi;
      if (choisi === NOUVEAU) {
        const cree = ajouterCompte(nomNouveau);
        if ('motif' in cree) { setRetour({ ton: 'echec', texte: cree.motif }); return; }
        compteId = cree.id;
        setCompteChoisi(cree.id);
        setNomNouveau('');
      }
      const { ajoutes, deja, rattaches, nouvelles } = importerReleve(lecture.rapport.lignes, compteId);
      const seules = classerLesSures(nouvelles) + rapprocherLesSures();
      /* Le fichier porte son solde : la vérification se fait seule. Sauf s'il ne
         va pas jusqu'à la dernière ligne du dossier — un vieux relevé importé
         après coup ne dit rien du solde d'aujourd'hui. */
      const lu = lecture.rapport.soldeFinal;
      if (lu !== null && verificationDuSolde(useFaits.getState().faits)?.au === lu.le) constaterSolde(lu.le, lu.montant);
      setPlusTard(false);
      const nomCompte = libelleDuCompte(useFaits.getState().faits.comptes, compteId);
      const suite = useFaits.getState().faits;
      const { nombre, rangees } = vueDesQuestions(suite, new Date(), 0);
      const payees = facturesTrouvees(suite, rangees);
      setRetour({
        ton: 'succes',
        // Le nombre d'opérations déjà connues est dit explicitement : c'est
        // ce qui rassure sur le fait qu'un réimport n'a pas doublé le solde.
        texte: `${ajoutes} opération(s) ajoutée(s)`
          + (deja > 0 ? `, ${deja} déjà présente(s) et non dupliquée(s)` : '')
          + (rattaches > 0 && nomCompte !== null ? `, dont ${rattaches} rattachée(s) au compte « ${nomCompte} »` : '')
          + (seules > 0 ? `, ${seules} rapprochée(s) seule(s)` : '')
          + '.'
          + (payees.length === 0 ? '' : ` ${enumerer(payees.map((x) => x.titre))} : payée${payees.length > 1 || payees[0]?.plusieurs === true ? 's' : ''} d’après ce relevé, à confirmer d’un clic.`)
          + (nombre === 0 ? '' : ` ${nombre} à vérifier.`),
        rapport: lecture.rapport
      });
    } catch {
      setRetour({ ton: 'echec', texte: 'Le fichier n’a pas pu être lu.' });
    } finally {
      setEnCours(false);
    }
  }

  return (
    <section className={styles.import} aria-labelledby={`${idChamp}-import`}>
      <h3 id={`${idChamp}-import`} className={styles.titreCarte}>
        Importer un relevé
          <Info libelle="Ce que l’import accepte, et ce qu’il en fait">
            Un fichier CSV ou OFX exporté depuis la banque. Il n’existe pas de
            format CSV commun&nbsp;: séparateur, format de date, montant signé
            ou réparti sur deux colonnes Débit et Crédit varient d’un
            établissement à l’autre. L’import dit ce qu’il a compris, pour que
            tu puisses le vérifier. Réimporter un relevé qui recouvre le
            précédent n’ajoute que ce qui manque&nbsp;: le solde ne double
            pas. Choisis le compte du relevé&nbsp;: un fichier OFX ou CSV
            ne dit pas de quel compte il vient. Réimporter un relevé d’avant
            les comptes, avec son compte, rattache ses opérations sans les
            dupliquer.
          </Info>
      </h3>

        <div className={styles.champCompte}>
          <label className={styles.champFichier} htmlFor={`${idChamp}-compte`}>Compte du relevé</label>
          <select
            id={`${idChamp}-compte`}
            value={choisi}
            disabled={enCours}
            onChange={(e) => setCompteChoisi(e.target.value)}
          >
            <option value="">Non précisé</option>
            {faits.comptes.map((c) => <option key={c.id} value={c.id}>{c.libelle}</option>)}
            <option value={NOUVEAU}>Nouveau compte…</option>
          </select>
          {choisi === NOUVEAU && (
            <>
              <label className={styles.champFichier} htmlFor={`${idChamp}-nom`}>Nom du nouveau compte</label>
              <input
                id={`${idChamp}-nom`}
                value={nomNouveau}
                maxLength={LIBELLE_COMPTE_MAX}
                disabled={enCours}
                onChange={(e) => setNomNouveau(e.target.value)}
              />
            </>
          )}
        </div>

        <label className={styles.champFichier} htmlFor={`${idChamp}-fichier`}>
          Fichier du relevé (CSV ou OFX)
        </label>
        <input
          id={`${idChamp}-fichier`}
          ref={choix}
          type="file"
          /* Un téléphone range un export de banque sous le type que lui a donné
             l'application qui l'a enregistré — tableur, ou « fichier
             quelconque » pour un OFX. Hors de cette liste, il est grisé, et le
             toucher ne fait rien. La lecture, elle, refuse ce qui n'est pas un
             relevé, et dit pourquoi. */
          accept=".csv,.ofx,.qfx,text/csv,text/plain,text/comma-separated-values,application/csv,application/vnd.ms-excel,application/x-ofx,application/octet-stream"
          disabled={enCours}
          /* Reprendre le même fichier après un refus (un nom de compte à
             corriger) ne déclenchait aucun « change » : rien ne se passait. */
          onClick={(e) => { e.currentTarget.value = ''; }}
          onChange={(e) => {
            const fichier = e.target.files?.[0];
            if (fichier) void importer(fichier);
          }}
        />

        {retour !== null && (
          <div role="status" className={styles.retour}>
            <p className={retour.ton === 'succes' ? styles.succes : styles.echec}>
              {retour.texte}
            </p>
            {retour.ton === 'succes' && <Interpretation rapport={retour.rapport} />}
          </div>
        )}
        {retour?.ton === 'succes' && !plusTard && (
          <VerifierLeSolde onPlusTard={() => setPlusTard(true)} onImporter={() => choix.current?.click()} />
        )}
    </section>
  );
}

/**
 * Ce que la lecture a compris du fichier.
 *
 * Affiché systématiquement, pas seulement en cas de doute : une colonne mal
 * interprétée produit des montants plausibles, et rien ne la signalerait.
 */
function Interpretation({ rapport }: { rapport: RapportLecture }) {
  const { interpretation: i, ignorees } = rapport;
  return (
    <>
      <dl className={styles.detail}>
        {/* Un OFX n'a ni séparateur ni colonnes : ce sont des balises. Le dire avec
            les mots du CSV ferait chercher des colonnes qui n'existent pas. */}
        {i.separateur === 'OFX'
          ? <div className={styles.ligne}><dt>Format</dt><dd>OFX</dd></div>
          : <div className={styles.ligne}><dt>Séparateur</dt><dd>{i.separateur}</dd></div>}
        <div className={styles.ligne}><dt>{i.separateur === 'OFX' ? 'Balise date' : 'Colonne date'}</dt><dd>{i.colonneDate}</dd></div>
        <div className={styles.ligne}><dt>{i.separateur === 'OFX' ? 'Balises libellé' : 'Colonne libellé'}</dt><dd>{i.colonneLibelle}</dd></div>
        <div className={styles.ligne}><dt>{i.separateur === 'OFX' ? 'Balise montant' : 'Colonne montant'}</dt><dd>{i.colonneMontant}</dd></div>
        <div className={styles.ligne}><dt>Format de date</dt><dd>{i.formatDate}</dd></div>
      </dl>
      {ignorees.length > 0 && (
        <details className={styles.repli}>
          <summary>{ignorees.length} ligne(s) écartée(s)</summary>
          <ul className={styles.ecartes}>
            {ignorees.slice(0, 20).map((l, rang) => (
              // Le rang s'ajoute au numéro : un OFX tenu sur une seule ligne donne le même « n° de ligne »
              // à toutes ses opérations écartées, et des clés identiques feraient disparaître des lignes.
              <li key={`${l.ligne}-${rang}`}>Ligne {l.ligne} — {l.motif}</li>
            ))}
            {ignorees.length > 20 && <li>…et {ignorees.length - 20} autre(s).</li>}
          </ul>
        </details>
      )}
    </>
  );
}
