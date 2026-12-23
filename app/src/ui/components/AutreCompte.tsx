import { useId, useMemo, useState } from 'react';
import { AVANCE_ECHEANCE_JOURS, type EcritureRapprochable } from '../../domain/calculs/banque';
import { estATraiter } from '../../domain/calculs/banque.etat';
import { resteSurLAutreCompte } from '../../domain/calculs/banque.regroupements';
import { cleDeLibelle } from '../../domain/calculs/banque.regles';
import { decaler } from '../../domain/calculs/calendrier';
import { euros } from '../../domain/types';
import { joursEntre } from '../../domain/dates';
import { regrouper } from '../../state/ecritures.regroupements';
import { dateDuJour } from '../../state/selecteurs';
import { echeancesAttendues } from '../../state/selecteurs.attendus';
import { ecrituresRapprochables } from '../../state/selecteurs.rapprochement';
import { dettesDuLibelle, payablesAilleurs, versLAutreCompte } from '../../state/selecteurs.regroupements';
import { useFaits } from '../../state/store';
import { auCentime, eurExact } from '../format';
import { somme } from '../questionsDuReleve';
import { leJour } from '../screens/Pilote.pieces';
import { Montant } from './Montant';
import styles from './feuillesDuReleve.module.css';

/** Deux virements du même mois : au-delà, ce n'est plus le même paiement. */
const AUTOUR_JOURS = 45;

const enTexte = (e: EcritureRapprochable): string => (e.montant > 0 ? String(e.montant).replace('.', ',') : '');

/**
 * « Payé depuis ton autre compte » : cocher les virements, cocher ce qu'ils ont
 * payé, et lire tout de suite si le total tombe juste (planche
 * `rapprochement.html`, 2).
 *
 * Le montant d'un prélèvement se corrige : FREEL l'avait souvent estimé, et
 * l'administration a prélevé 1 112 € au lieu de 1 100 €. Ce que les virements
 * ont de trop n'est pas une erreur, c'est l'argent resté là-bas : il sert au
 * prélèvement suivant.
 */
export function AutreCompte({ virements = [], prelevements = [], onFini }: {
  /** Les lignes et les écritures déjà cochées à l'ouverture. */
  readonly virements?: readonly string[];
  readonly prelevements?: readonly string[];
  readonly onFini: (suite: string) => void;
}) {
  const faits = useFaits((e) => e.faits);
  const id = useId();
  const aujourdhui = dateDuJour();
  const pot = resteSurLAutreCompte(faits);
  const lignes = useMemo(() => {
    const debits = faits.mouvementsBancaires.filter((m) => m.montant < 0 && estATraiter(m));
    const choisies = debits.filter((m) => virements.includes(m.id));
    const repere = choisies[0]?.date ?? aujourdhui;
    const cles = new Set(choisies.map((m) => cleDeLibelle(m.libelle)));
    const autres = debits.filter((m) => !virements.includes(m.id) && Math.abs(joursEntre(m.date, repere)) <= AUTOUR_JOURS
      && dettesDuLibelle(m.libelle) === null && (cles.has(cleDeLibelle(m.libelle)) || versLAutreCompte(faits, m) || /^vir/i.test(m.libelle.trim())));
    return [...choisies, ...autres.slice(0, 8)].sort((a, b) => a.date.localeCompare(b.date));
  }, [faits, virements, aujourdhui]);
  const ecritures = useMemo(() => {
    const limite = decaler(lignes.at(-1)?.date ?? aujourdhui, AVANCE_ECHEANCE_JOURS * 2);
    return payablesAilleurs(echeancesAttendues(faits), ecrituresRapprochables(faits))
      .filter((e) => prelevements.includes(e.id) || (e.date !== null && e.date <= limite
        && (e.aPayer === true || Math.abs(joursEntre(e.date, lignes[0]?.date ?? aujourdhui)) <= AUTOUR_JOURS)))
      .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  }, [faits, lignes, prelevements, aujourdhui]);

  const [vires, setVires] = useState<ReadonlySet<string>>(new Set(virements));
  const [payes, setPayes] = useState<ReadonlySet<string>>(new Set(prelevements));
  const [saisis, setSaisis] = useState<Readonly<Record<string, string>>>({});
  const [refus, setRefus] = useState<string | null>(null);
  const basculer = (choisir: typeof setVires, x: string): void => {
    setRefus(null);
    choisir((s) => { const n = new Set(s); if (!n.delete(x)) n.add(x); return n; });
  };

  const montantDe = (e: EcritureRapprochable): number => {
    const lu = Number.parseFloat((saisis[e.id] ?? enTexte(e)).replace(/\s/gu, '').replace(',', '.'));
    return Number.isFinite(lu) && lu > 0 ? Math.round(lu * 100) / 100 : 0;
  };
  const cochees = ecritures.filter((e) => payes.has(e.id));
  const parti = -somme(lignes.filter((m) => vires.has(m.id)));
  const preleve = somme(cochees.map((e) => ({ montant: montantDe(e) })));
  const du = somme(cochees.filter((e) => e.aPayer === true).map((e) => ({ montant: montantDe(e) })));
  const reste = Math.round((parti + pot - preleve) * 100) / 100;
  const bilan = reste < 0 ? 'manque' : reste > 0 ? 'reste' : 'juste';
  const aRemplir = cochees.some((e) => montantDe(e) === 0);

  const valider = (): void => {
    const motif = regrouper('autre_compte', [...vires], cochees.map((e) => ({ id: e.id, montant: euros(montantDe(e)) })));
    setRefus(motif);
    if (motif === null) {
      onFini(reste > 0 ? `Rapproché. Il reste ${auCentime(reste)} sur ton autre compte, pour ton prochain prélèvement.` : 'Rapproché. Ta trésorerie nette n’a pas bougé.');
    }
  };

  return (
    <form className={styles.feuille} aria-label="Payé depuis ton autre compte" onSubmit={(e) => { e.preventDefault(); valider(); }}>
      <div className={styles.colonnes}>
        <fieldset>
          <legend><span>Virements</span><Montant>{auCentime(parti + pot)}</Montant></legend>
          {pot > 0 && (
            <div className={styles.coche}>
              <span aria-hidden="true">+</span>
              <label>Déjà sur ton autre compte<small>resté de tes virements d’avant</small></label>
              <b><Montant>{auCentime(pot)}</Montant></b>
            </div>
          )}
          {lignes.map((m) => (
            <div key={m.id} className={styles.coche} data-coche={vires.has(m.id) ? 'oui' : 'non'}>
              <input type="checkbox" id={`${id}-${m.id}`} checked={vires.has(m.id)} onChange={() => basculer(setVires, m.id)} />
              <label htmlFor={`${id}-${m.id}`}>{leJour(m.date, aujourdhui)}<small>{m.libelle || 'Sans libellé'}</small></label>
              <b><Montant>{auCentime(-m.montant)}</Montant></b>
            </div>
          ))}
          {lignes.length === 0 && pot === 0 && <p className={styles.note}>Aucun virement en attente dans ton relevé.</p>}
        </fieldset>
        <fieldset>
          <legend><span>Prélèvements</span><Montant>{auCentime(preleve)}</Montant></legend>
          {ecritures.map((e) => (
            <div key={e.id} className={styles.coche} data-coche={payes.has(e.id) ? 'oui' : 'non'}>
              <input type="checkbox" id={`${id}-${e.id}`} checked={payes.has(e.id)} onChange={() => basculer(setPayes, e.id)} />
              <label htmlFor={`${id}-${e.id}`}>
                {e.libelle}
                <small>{e.aPayer !== true ? `payé le ${leJour(e.date ?? aujourdhui, aujourdhui)}`
                  : e.date !== null && e.date < aujourdhui ? `en retard depuis le ${leJour(e.date, aujourdhui)}` : `le ${leJour(e.date ?? aujourdhui, aujourdhui)}`}</small>
              </label>
              {payes.has(e.id) && e.aPayer === true
                ? (
                  <span className={styles.preleve}>
                    <input type="text" inputMode="decimal" autoComplete="off" aria-label={`Montant prélevé, ${e.libelle}`} placeholder="0,00"
                      value={saisis[e.id] ?? enTexte(e)} onChange={(x) => { setRefus(null); setSaisis({ ...saisis, [e.id]: x.target.value }); }} />
                    <span aria-hidden="true">€</span>
                  </span>
                )
                : <b>{e.montant > 0 ? <Montant>{auCentime(e.montant)}</Montant> : 'à dire'}</b>}
            </div>
          ))}
          {ecritures.length === 0 && <p className={styles.note}>Aucune échéance attendue&nbsp;: le virement reste sur ton autre compte.</p>}
        </fieldset>
      </div>
      <div className={styles.bilan} data-bilan={bilan} role="status">
        <b>{bilan === 'juste' ? 'Le total tombe juste' : bilan === 'reste'
          ? <>Reste <Montant>{auCentime(reste)}</Montant> sur ton autre compte</> : <>Il manque <Montant>{eurExact(-reste)}</Montant></>}</b>
        <p>{aRemplir ? 'Écris le montant prélevé sur chaque ligne cochée.'
          : bilan === 'juste' ? <>Tes provisions baissent de <Montant>{auCentime(du)}</Montant>, ta trésorerie nette ne bouge pas.</>
            : bilan === 'reste' ? 'Gardés pour ton prochain prélèvement, et rappelés sous ton solde.'
              : 'Décoche un prélèvement, ou coche un autre virement.'}</p>
        <button type="submit" className={styles.valider} disabled={bilan === 'manque' || aRemplir || (vires.size === 0 && cochees.length === 0)}>Valider</button>
      </div>
      {refus !== null && <p role="alert" className={styles.refus}>{refus}</p>}
    </form>
  );
}
