import { useId, useState, type ReactNode } from 'react';
import { noterTvaNonDue, type ReponseNonDue } from '../../state/ecritures.tvaNonDue';
import { TAUX_TVA_NORMAL } from '../../domain/bareme/tva';
import { partsDe } from '../../domain/calculs/tvaEnDedans';
import type { DateISO, Mois } from '../../domain/types';
import type { Recette } from '../../state/schema';
import { dateCourte, eur, eurExact, moisLong } from '../format';
import { Montant } from './Montant';
import styles from './Facturier.module.css';
import t from './Facturier.tva.module.css';

/** « d'octobre », « de mars » : trois mois commencent par une voyelle. */
const deMois = (d: string): string => {
  const m = moisLong(d.slice(0, 7)).toLowerCase();
  return /^[ao]/u.test(m) ? `d’${m}` : `de ${m}`;
};

type Raison = 'avant' | 'hors_france' | 'exoneree';

/**
 * « Elle n'était pas due » : la raison, puis ce que la réponse change (lot 107).
 *
 * Trois raisons et pas une case « ignorer » : être payé hors taxes n'exonère
 * pas, et une alerte qu'on fait taire sans raison laisserait une vraie dette.
 */
export function TvaNonDue(
  { recette: r, passage, onFini, onRetour }: {
    readonly recette: Recette; readonly passage: string;
    readonly onFini: (message: string | null) => void; readonly onRetour: (() => void) | null;
  }
) {
  const [raison, setRaison] = useState<Raison>('avant');
  const [ponctuel, setPonctuel] = useState(false);
  const [mois, setMois] = useState('');
  const [acheveLe, setAcheveLe] = useState('');
  const [pays, setPays] = useState('');
  const [texte, setTexte] = useState('');
  const [refus, setRefus] = useState<string | null>(null);
  const id = useId();
  const tva = partsDe({ montant: r.montant, tvaEnDedans: { taux: TAUX_TVA_NORMAL.taux, le: '2026-01-01' as DateISO } }).tva ?? 0;

  function noter(): void {
    const reponse: ReponseNonDue = raison === 'hors_france' ? { raison, pays }
      : raison === 'exoneree' ? { raison, texte }
        : ponctuel ? { raison: 'acheve', acheveLe: acheveLe as DateISO } : { raison: 'mois', mois: mois as Mois };
    const motif = noterTvaNonDue(r.id, reponse);
    if (motif !== null) { setRefus(motif); return; }
    onFini(`TVA non due notée sur la facture ${r.numero || 'sans numéro'}.`);
  }
  const choix = (valeur: Raison, titre: string, suite: ReactNode) => (
    <div className={t.raison} {...(raison === valeur ? { 'data-choisie': '' } : {})}>
      <label>
        <input type="radio" name={`${id}-raison`} checked={raison === valeur}
          onChange={() => { setRaison(valeur); setRefus(null); }} />
        {titre}
      </label>
      {raison === valeur && <div className={t.suite}>{suite}</div>}
    </div>
  );

  return (
    <form className={styles.panneau} noValidate onSubmit={(e) => { e.preventDefault(); noter(); }}>
      <p className={styles.aide}>
        Facture {r.numero || 'sans numéro'}, {r.clientNom || 'client non renseigné'}<br />
        <Montant>{eurExact(r.montant)}</Montant> HT, {r.encaisseeLe === null ? 'pas encore payée' : `payée le ${dateCourte(r.encaisseeLe)}`}
      </p>
      <fieldset className={t.raisons}>
        <legend>Pourquoi n’{r.encaisseeLe === null ? 'est' : 'était'}-elle pas due&nbsp;?</legend>
        {choix('avant', `Travail fait avant le passage (${passage})`, (
          <>
            <div className={t.formes} role="group" aria-label="Quel travail">
              <button type="button" aria-pressed={!ponctuel} onClick={() => setPonctuel(false)}>Mission au mois</button>
              <button type="button" aria-pressed={ponctuel} onClick={() => setPonctuel(true)}>Travail ponctuel</button>
            </div>
            {ponctuel
              ? <label>Terminé le<input type="date" value={acheveLe} onChange={(e) => setAcheveLe(e.target.value)} /></label>
              : (
                <>
                  <label>Mois du travail<input type="month" value={mois} onChange={(e) => setMois(e.target.value)} /></label>
                  <p>Facturé au mois, le mois du passage est taxé en entier.</p>
                </>
              )}
          </>
        ))}
        {choix('hors_france', 'Client professionnel hors de France', (
          <>
            <label>Pays, en deux lettres
              <input value={pays} maxLength={2} size={4} autoComplete="off" spellCheck={false} placeholder="BE"
                onChange={(e) => setPays(e.target.value.toUpperCase())} />
            </label>
            <p>Noté sur sa fiche, il vaut pour toutes ses factures. Elles ne comptent plus dans ton seuil de TVA.</p>
          </>
        ))}
        {choix('exoneree', 'Activité exonérée de TVA', (
          <>
            <label>Le texte qui l’exonère
              <input value={texte} maxLength={120} autoComplete="off" placeholder="CGI, art. 261…"
                onChange={(e) => setTexte(e.target.value)} />
            </label>
            <p>À vérifier auprès de ton service des impôts en cas de doute.</p>
          </>
        ))}
      </fieldset>
      {r.encaisseeLe !== null && (
        <dl className={t.faits} aria-label="Ce que ça change">
          <div><dt>TVA mise de côté</dt><dd><Montant>{eurExact(tva)}</Montant> → <Montant>{eur(0)}</Montant></dd></div>
          <div><dt>CA {deMois(r.encaisseeLe)}</dt><dd><Montant>{eurExact(r.montant)}</Montant> HT, inchangé</dd></div>
        </dl>
      )}
      {refus !== null && <p className={styles.refus} role="alert">{refus}</p>}
      <p className={styles.actionsTva}>
        <button type="submit" className={styles.actionPrincipaleLigne}>Noter «&nbsp;TVA non due&nbsp;»</button>
        <button type="button" className={styles.actionSecondaire} onClick={() => (onRetour === null ? onFini(null) : onRetour())}>
          {onRetour === null ? 'Fermer' : 'Retour'}
        </button>
      </p>
    </form>
  );
}
