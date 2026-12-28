import { useId, useState } from 'react';
import type { MouvementBancaire } from '../../domain/calculs/banque';
import { categorieDevinee } from '../../domain/calculs/banque.question';
import { cleDeLibelle } from '../../domain/calculs/banque.regles';
import { decaler } from '../../domain/calculs/calendrier';
import type { ProvenanceFournisseur } from '../../domain/calculs/depenses';
import { MUTUELLE, RC_PRO, REPAS, categoriesProposees, estCategorieDepense, nomDeCategorie } from '../../domain/calculs/depenses.categories';
import { type DepenseRecurrente, type Rythme, occurrencesAttendues, prochaineApres, rythmeVu } from '../../domain/calculs/depenses.prevues';
import { type DateISO, dateISO, euros, ratio } from '../../domain/types';
import {
  ajouterRecurrente, arreterRecurrente, creerRecurrenteDepuis, modifierRecurrente, supprimerRecurrente
} from '../../state/ecritures.recurrentes';
import { fournisseurDepuisLibelle } from '../../state/selecteurs.achats.suivi';
import { dateDuJour } from '../../state/selecteurs';
import { useFaits } from '../../state/store';
import { auCentime, dateCourte } from '../format';
import { TOUS_LES } from '../rythmes';
import { ConfirmationSurPlace } from './ConfirmationSurPlace';
import styles from './feuillesDuReleve.module.css';

const RYTHMES: readonly (readonly [Rythme, string])[] = [['mois', 'Mois'], ['trimestre', 'Trimestre'], ['an', 'Année']];
/** Les taux de TVA français (CGI, art. 278 à 281 nonies) ; en dehors de France, l'achat s'autoliquide au taux normal. */
const TAUX = ['20', '10', '5.5', '2.1', '0'];

/**
 * « Une dépense qui revient » : ta RC Pro, un abonnement (planche
 * `rapprochement.html`, 4). Trois entrées, un formulaire : créée de toutes
 * pièces, née d'une ligne du relevé — qui en est la première fois —, corrigée.
 *
 * Le rythme et le taux de TVA ne sont pas supposés. Une seule ligne ne dit pas
 * si l'assurance se paie au mois ou à l'année : « chaque mois » par défaut
 * annonçait douze fois une prime annuelle.
 */
export function DepenseQuiRevient({ ligne, recurrente, onFini }: {
  readonly ligne?: MouvementBancaire | undefined;
  readonly recurrente?: DepenseRecurrente | undefined;
  readonly onFini: (suite: string) => void;
}) {
  const faits = useFaits((e) => e.faits);
  const id = useId();
  const aujourdhui = dateDuJour();
  const attendue = recurrente === undefined ? null
    : occurrencesAttendues(recurrente, faits.depenses, decaler(aujourdhui, -45), decaler(aujourdhui, 400))[0] ?? null;
  const assurance = ligne !== undefined && /\bassurances?\b/.test(cleDeLibelle(ligne.libelle) ?? '') && categorieDevinee(ligne.libelle) !== MUTUELLE;
  const vu = ligne === undefined ? null : rythmeVu(ligne, faits.mouvementsBancaires);

  const [libelle, setLibelle] = useState(recurrente?.libelle ?? (assurance ? 'RC Pro' : ligne === undefined ? '' : fournisseurDepuisLibelle(ligne.libelle)));
  const [montant, setMontant] = useState(() => {
    const m = recurrente?.montantTtc ?? (ligne === undefined ? null : -ligne.montant);
    return m === null ? '' : String(m).replace('.', ',');
  });
  const [rythme, setRythme] = useState<Rythme | null>(recurrente?.rythme ?? vu);
  /* La date suit le rythme tant qu'on ne l'a pas touchée : « Année » choisi, la
     prochaine fois d'une ligne de décembre est dans un an, pas en janvier. */
  const [dateSaisie, setDateSaisie] = useState<string | null>(null);
  const calculee = attendue ?? (ligne !== undefined && rythme !== null ? prochaineApres({ depuis: ligne.date, rythme }, ligne.date) : '');
  const prochaine = dateSaisie ?? calculee;
  const [categorie, setCategorie] = useState<string>(recurrente?.categorie ?? (assurance ? RC_PRO : ligne === undefined ? '' : categorieDevinee(ligne.libelle) ?? ''));
  const [taux, setTaux] = useState(recurrente === undefined ? '' : String(Math.round(recurrente.tauxTva * 1000) / 10));
  const [provenance, setProvenance] = useState<ProvenanceFournisseur>(recurrente?.provenance ?? 'france');
  const [variable, setVariable] = useState(recurrente?.variable ?? false);
  const [erreur, setErreur] = useState<string | null>(null);
  const sansTva = categorie === RC_PRO || categorie === MUTUELLE;
  const nee = recurrente !== undefined && faits.depenses.some((d) => d.recurrenteId === recurrente.id);

  const enregistrer = (): void => {
    const valeur = Math.round(Number.parseFloat(montant.replace(/\s/gu, '').replace(',', '.')) * 100) / 100;
    const nom = libelle.trim();
    if (nom === '') { setErreur('Dis ce que c’est : « RC Pro », « Logiciel »…'); return; }
    if (!Number.isFinite(valeur) || valeur <= 0) { setErreur('Le montant doit être un nombre supérieur à zéro.'); return; }
    if (rythme === null) { setErreur('Choisis si elle revient chaque mois, chaque trimestre ou chaque année.'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(prochaine)) { setErreur('Choisis la date de la prochaine fois.'); return; }
    if (!sansTva && taux === '') { setErreur('Choisis le taux de TVA écrit sur la facture, ou « sans TVA ».'); return; }
    const le = dateISO(prochaine);
    const champs = {
      libelle: nom, variable, rythme, categorie: estCategorieDepense(categorie) ? categorie : null,
      tauxTva: ratio(sansTva ? 0 : Number(taux) / 100), provenance
    };
    if (recurrente !== undefined) {
      modifierRecurrente(recurrente.id, {
        ...champs, montantTtc: euros(valeur),
        // La même date ne bouge pas le départ : les fois déjà payées gardent leur jour.
        ...(prochaine === attendue && rythme === recurrente.rythme ? {} : { depuis: le }), ...(recurrente.jusquAu === null ? {} : { jusquAu: null })
      });
      onFini(`${nom} est à jour.`);
    } else if (ligne !== undefined) {
      const suivies = creerRecurrenteDepuis(ligne.id, { ...champs, fournisseur: fournisseurDepuisLibelle(ligne.libelle) }, undefined, le);
      onFini(`Retenu : ${nom} revient ${TOUS_LES[rythme]}, et se rangera seule dans tes achats.`
        + (suivies === 0 ? '' : suivies === 1 ? ' Une autre ligne en attente l’a suivie.' : ` ${suivies} autres lignes en attente l’ont suivie.`));
    } else {
      ajouterRecurrente({ ...champs, fournisseur: nom, montantTtc: euros(valeur), depuis: le });
      onFini(`${nom} est attendue le ${dateCourte(le)}.`);
    }
  };

  /** Arrêtée la veille de la prochaine fois : une mensualité pas encore vue ne reste pas attendue après la résiliation. */
  const arreter = (r: DepenseRecurrente): void => {
    if (!nee) { supprimerRecurrente(r.id); onFini(`${r.libelle} est supprimée.`); return; }
    const veille: DateISO = attendue === null ? aujourdhui : decaler(attendue, -1);
    arreterRecurrente(r.id, veille < aujourdhui ? veille : aujourdhui);
    onFini(`${r.libelle} ne revient plus. Tes achats passés restent.`);
  };

  return (
    <div className={styles.feuille}>
      <form className={styles.champs} noValidate aria-label="Une dépense qui revient" onSubmit={(e) => { e.preventDefault(); enregistrer(); }}>
        <p className={styles.champ}>
          <label htmlFor={`${id}-quoi`}>Quoi</label>
          <input id={`${id}-quoi`} value={libelle} maxLength={120} placeholder="RC Pro, logiciel…" onChange={(e) => setLibelle(e.target.value)} />
        </p>
        <fieldset className={styles.rythme}>
          <legend>Elle revient chaque</legend>
          <div>
            {RYTHMES.map(([r, nom]) => (
              <label key={r}><input type="radio" name={`${id}-rythme`} checked={rythme === r} onChange={() => setRythme(r)} />{nom}</label>
            ))}
          </div>
        </fieldset>
        <div className={styles.deux}>
          <p className={styles.champ}>
            <label htmlFor={`${id}-montant`}>Montant TTC</label>
            {/* Une ligne du relevé porte son montant : le changer ici la contredirait. */}
            <input id={`${id}-montant`} inputMode="decimal" value={montant} readOnly={ligne !== undefined} onChange={(e) => setMontant(e.target.value)} />
          </p>
          <p className={styles.champ}>
            <label htmlFor={`${id}-date`}>Prochaine fois</label>
            <input id={`${id}-date`} type="date" value={prochaine} onChange={(e) => setDateSaisie(e.target.value)} />
          </p>
          <p className={styles.champ}>
            <label htmlFor={`${id}-categorie`}>Catégorie{sansTva && ', sans TVA'}</label>
            <select id={`${id}-categorie`} value={categorie} onChange={(e) => setCategorie(e.target.value)}>
              <option value="">Non classée</option>
              {categoriesProposees(categorie === '' ? null : categorie).filter((c) => c !== REPAS).map((c) => <option key={c} value={c}>{nomDeCategorie(c)}</option>)}
            </select>
          </p>
          {!sansTva && (
            <p className={styles.champ}>
              <label htmlFor={`${id}-tva`}>TVA de la facture</label>
              <select id={`${id}-tva`} value={taux} onChange={(e) => setTaux(e.target.value)}>
                <option value="">À choisir</option>
                {[...new Set([...TAUX, ...(taux === '' ? [] : [taux])])].map((t) => <option key={t} value={t}>{t === '0' ? 'Sans TVA' : `${t.replace('.', ',')} %`}</option>)}
              </select>
            </p>
          )}
          {!sansTva && (
            <p className={styles.champ}>
              <label htmlFor={`${id}-provenance`}>Fournisseur en</label>
              <select id={`${id}-provenance`} value={provenance} onChange={(e) => setProvenance(e.target.value as ProvenanceFournisseur)}>
                <option value="france">France</option>
                <option value="ue">Union européenne</option>
                <option value="hors_ue">Hors Union européenne</option>
              </select>
            </p>
          )}
        </div>
        <label className={styles.case}>
          <input type="checkbox" checked={variable} onChange={(e) => setVariable(e.target.checked)} />
          Le montant change à chaque fois
        </label>
        {erreur !== null && <p role="alert" className={styles.refus}>{erreur}</p>}
        <button type="submit" className={styles.valider}>Enregistrer</button>
      </form>
      <p className={styles.note}>
        {recurrente?.jusquAu != null ? `Arrêtée le ${dateCourte(recurrente.jusquAu)}. L’enregistrer la fait repartir.`
          : 'Au prochain relevé, elle se range seule dans tes achats. Tu y ajoutes sa facture quand tu l’as.'}
      </p>
      {recurrente !== undefined && recurrente.jusquAu === null && (
        <ConfirmationSurPlace libelle={nee ? 'Elle ne revient plus' : 'Supprimer'} classeDeclencheur={styles.arreter} libelleConfirmer={nee ? 'L’arrêter' : 'La supprimer'}
          consequence={nee ? <>FREEL n’attendra plus {recurrente.libelle}. Les achats déjà rangés restent dans ton registre.</>
            : <>FREEL n’attendra plus {recurrente.libelle}, {auCentime(recurrente.montantTtc)} {TOUS_LES[recurrente.rythme]}.</>}
          onConfirmer={() => arreter(recurrente)} />
      )}
    </div>
  );
}
