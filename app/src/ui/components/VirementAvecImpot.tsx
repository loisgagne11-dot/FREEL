import { useId, useMemo, useState } from 'react';
import type { MouvementBancaire, PartImpot } from '../../domain/calculs/banque';
import { exercicesPossibles, partImpotTient } from '../../domain/calculs/banque.virement';
import { euros } from '../../domain/types';
import { classerVirementAvecImpot } from '../../state/ecritures.achats';
import { acomptesARattacher, baisseDuDu } from '../../state/selecteurs.virement';
import { useFaits } from '../../state/store';
import { eur } from '../format';
import { Montant } from './Montant';
import styles from './VirementAvecImpot.module.css';

/** « 600 € d'impôt (revenus de 2026) » : la part, dite partout de la même façon. */
export function PartImpotDite({ part }: { readonly part: PartImpot }) {
  return <><Montant>{eur(part.montant)}</Montant> d’impôt (revenus de {part.exercice})</>;
}

/**
 * Un virement vers le compte personnel qui comprend de l'impôt (décision 41,
 * planche `mouvements.html`, 2) : la part, et les revenus de quelle année.
 *
 * Un seul formulaire pour le relevé et le détail d'un mois de l'Analyse : ils
 * classent la même ligne. L'année se choisit — un virement de janvier paie
 * souvent l'impôt de l'an passé.
 */
export function VirementAvecImpot({ mouvement, onFini }: {
  readonly mouvement: MouvementBancaire;
  readonly onFini: () => void;
}) {
  const faits = useFaits((e) => e.faits);
  const id = useId();
  const annees = exercicesPossibles(mouvement.date);
  const [montant, setMontant] = useState(mouvement.impot == null ? '' : String(mouvement.impot.montant));
  const [exercice, setExercice] = useState<number>(mouvement.impot?.exercice ?? annees[0]);
  const vire = Math.abs(mouvement.montant);
  const valeur = Number.parseFloat(montant.replace(',', '.'));
  const part = Number.isFinite(valeur) ? { montant: euros(Math.round(valeur * 100) / 100), exercice } : null;
  const valide = part !== null && partImpotTient(mouvement, part);
  const baisse = useMemo(
    () => (valide && part !== null ? baisseDuDu(faits, mouvement.id, part) : null),
    // La part est recréée à chaque rendu : ses deux nombres suffisent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [faits, mouvement.id, valide, part?.montant, exercice]
  );

  const aRattacher = useMemo(() => acomptesARattacher(faits, exercice), [faits, exercice]);

  return (
    <form className={styles.cadre} aria-label="Ce virement comprend de l’impôt"
      onSubmit={(e) => {
        e.preventDefault();
        if (part !== null && classerVirementAvecImpot(mouvement.id, part)) onFini();
      }}>
      <div className={styles.champs}>
        <p>
          <label htmlFor={`${id}-part`}>Part pour l’impôt</label>
          {/* Le bouton touché vient de disparaître : le focus va au champ à remplir. */}
          <input id={`${id}-part`} type="text" inputMode="decimal" autoComplete="off" autoFocus value={montant}
            aria-describedby={`${id}-suite`} onChange={(e) => setMontant(e.target.value)} />
        </p>
        <p>
          <label htmlFor={`${id}-annee`}>Impôt sur les revenus de</label>
          <select id={`${id}-annee`} value={exercice} onChange={(e) => setExercice(Number(e.target.value))}>
            {annees.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </p>
      </div>
      <div id={`${id}-suite`} aria-live="polite">
        {valide && part !== null && baisse !== null ? (
          <dl className={styles.suite}>
            <div><dt>Pour toi</dt><dd><Montant>{eur(vire - part.montant)}</Montant></dd></div>
            <div><dt>Ton dû baisse de</dt><dd><Montant>{eur(baisse)}</Montant></dd></div>
          </dl>
        ) : (
          <p className={styles.note}>
            {montant.trim() === ''
              ? <>Sur les <Montant>{eur(vire)}</Montant> virés, combien paient ton impôt&nbsp;?</>
              : <>La part doit être entre 0 et <Montant>{eur(vire)}</Montant>.</>}
          </p>
        )}
        {valide && part !== null && baisse !== null && baisse < part.montant - 0.005 && (
          <p className={styles.note}>
            {aRattacher > 0
              ? <>Un prélèvement d’impôt de <Montant>{eur(aRattacher)}</Montant> attend dans ton relevé. Rattache-le à son
                échéance&nbsp;: d’ici là, ton solde le compte comme pas encore parti.</>
              : <>Le reste était déjà retiré de ton dû&nbsp;: tes acomptes de {exercice} déjà payés, ou un impôt estimé plus bas.</>}
          </p>
        )}
      </div>
      <div className={styles.gestes}>
        <button type="submit" className={styles.valider} disabled={!valide}>Enregistrer</button>
        <button type="button" onClick={onFini}>Annuler</button>
      </div>
    </form>
  );
}
