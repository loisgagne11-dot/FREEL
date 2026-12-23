import { type FormEvent, useId, useMemo, useState } from 'react';
import { type DateISO, euros } from '../../domain/types';
import { noterAvisImpot } from '../../state/ecritures.avisImpot';
import { type ComparaisonAvis, comparaisonAvis } from '../../state/selecteurs.avisImpot';
import { useFaits } from '../../state/store';
import { Montant } from '../components/Montant';
import { eur, pct } from '../format';
import { reclamationAvis } from '../reclamationAvis';
import g from './Obligations.gestes.module.css';
import s from './Obligations.avis.module.css';

/**
 * L'avis d'impôt recopié, face à ce que FREEL calcule (décision 68).
 *
 * Deux montants, et pas l'avis entier : l'erreur qui coûte se lit sur la seule
 * ligne des prélèvements sociaux, que l'activité ne doit jamais remplir.
 */
export function AvisImpot({ annee, recettes, caseRecettes, aujourdhui }: {
  readonly annee: number;
  readonly recettes: number;
  /** « case 5HQ », « case 5TE » : celle qui porte déjà les recettes. */
  readonly caseRecettes: string;
  readonly aujourdhui: DateISO;
}) {
  const faits = useFaits((e) => e.faits);
  const c = useMemo(() => comparaisonAvis(faits, annee), [faits, annee]);
  const id = useId();
  const [impot, setImpot] = useState(c.avis === null ? '' : String(c.avis.impot).replace('.', ','));
  const [sociaux, setSociaux] = useState(c.avis === null ? '' : String(c.avis.prelevementsSociaux).replace('.', ','));
  const [refus, setRefus] = useState<string | null>(null);

  const comparer = (e: FormEvent): void => {
    e.preventDefault();
    const [i, p] = [lire(impot), lire(sociaux)];
    // Vide n'est pas zéro : une ligne oubliée se lirait « rien d'anormal ».
    if (i === null || p === null) { setRefus('Recopie les deux montants. Écris 0 si la ligne est absente de ton avis.'); return; }
    setRefus(null);
    noterAvisImpot({ annee, impot: euros(i), prelevementsSociaux: euros(p) });
  };
  const champ = (nom: string, valeur: string, poser: (v: string) => void) => (
    <input className={s.saisie} inputMode="decimal" autoComplete="off" aria-labelledby={`${id}-${nom} ${id}-avis`} value={valeur}
      placeholder="0 €" onChange={(e) => poser(e.target.value)} />
  );

  return (
    <section className={s.avis} aria-label={`Ton avis d’impôt ${annee}`}>
      <h3 className={s.titre}>Ton avis d’impôt {annee}</h3>
      <form onSubmit={comparer} className={s.formulaire}>
        <table className={s.tableau}>
          <thead><tr><th scope="col"><span className={s.cache}>Ligne de l’avis</span></th><th scope="col" id={`${id}-avis`}>Ton avis</th><th scope="col">FREEL</th></tr></thead>
          <tbody>
            <tr>
              <th scope="row" id={`${id}-impot`}>Impôt sur le revenu</th>
              <td>{champ('impot', impot, setImpot)}</td>
              <td>{c.impotCalcule === null ? '—' : <Montant>{`≈ ${eur(c.impotCalcule)}`}</Montant>}</td>
            </tr>
            <tr>
              <th scope="row" id={`${id}-sociaux`}>Prélèvements sociaux</th>
              <td>{champ('sociaux', sociaux, setSociaux)}</td>
              <td><Montant>{eur(0)}</Montant></td>
            </tr>
          </tbody>
        </table>
        {refus !== null && <p role="alert" className={g.refus}>{refus}</p>}
        <div className={g.actions}><button type="submit" className={g.contour}>Comparer</button></div>
      </form>
      <Verdict c={c} recettes={recettes} caseRecettes={caseRecettes} aujourdhui={aujourdhui} />
    </section>
  );
}

function lire(t: string): number | null {
  const net = t.replace(/[\s\u00a0\u202f€]/gu, '').replace(',', '.');
  const n = Number(net);
  return net === '' || !Number.isFinite(n) || n < 0 ? null : n;
}

function Verdict({ c, recettes, caseRecettes, aujourdhui }: {
  readonly c: ComparaisonAvis; readonly recettes: number; readonly caseRecettes: string; readonly aujourdhui: DateISO;
}) {
  if (c.avis === null || c.origine === null) return null;
  const ecart = c.impotCalcule === null ? 0 : c.avis.impot - c.impotCalcule;
  return (
    <div role="status" className={s.verdict}>
      {(c.origine === 'case_5hy' || c.origine === 'dont_case_5hy') && c.erreur !== null
        ? <EnTrop c={c} recettes={recettes} caseRecettes={caseRecettes} aujourdhui={aujourdhui} />
        : c.origine === 'aucun' ? <p className={s.bien}>Aucun prélèvement social&nbsp;: c’est normal, tu les paies à l’URSSAF.</p>
          : <p className={g.aide}>Des prélèvements sociaux sont normaux sur des loyers ou des placements. Si tu n’en as pas, vérifie que la case 5HY de ta déclaration est vide.</p>}
      {c.impotCalcule !== null && Math.abs(ecart) > Math.max(20, c.impotCalcule * 0.05) && (
        <p className={g.aide}>
          Impôt&nbsp;: <Montant>{eur(Math.abs(ecart))}</Montant> de {ecart > 0 ? 'plus' : 'moins'} que le calcul de FREEL.
          Compare tes autres revenus et ton PER avec <a href="#/reglages/impot">ton foyer fiscal</a>.
        </p>
      )}
    </div>
  );
}

function EnTrop({ c, recettes, caseRecettes, aujourdhui }: {
  readonly c: ComparaisonAvis; readonly recettes: number; readonly caseRecettes: string; readonly aujourdhui: DateISO;
}) {
  const [copie, setCopie] = useState(false);
  const { erreur, annee } = c;
  if (erreur === null) return null;
  const texte = reclamationAvis(c, recettes, caseRecettes);
  // La correction en ligne ferme fin novembre ; la date exacte change chaque année.
  const enLigne = aujourdhui < `${annee + 1}-12-01`;
  return (
    <>
      <div className={s.enTrop}>
        <p className={s.fort}><Montant>{eur(erreur.cout)}</Montant> réclamés en trop, sans doute</p>
        <p>
          C’est {pct(erreur.taux)} de ton bénéfice de <Montant>{eur(erreur.benefice)}</Montant>. Tu as déjà payé ces contributions à l’URSSAF.
        </p>
        <p>Cause probable&nbsp;: la case 5HY remplie dans ta déclaration.</p>
      </div>
      <ol className={s.etapes}>
        <li><b>Vérifie la case 5HY</b><small>Sur ta déclaration, elle doit être vide.</small></li>
        <li><b>Télécharge ton attestation fiscale URSSAF</b><small>Elle doit indiquer <Montant>{eur(recettes)}</Montant>. Sinon, corrige d’abord cet écart.</small></li>
        <li>
          <b>{enLigne ? 'Corrige en ligne' : 'Envoie une réclamation'}</b>
          <small>{enLigne ? `D’août à fin novembre, sur impots.gouv.fr. Ensuite, par réclamation, jusqu’au 31 décembre ${c.reclamerJusquEn}.`
            : `Par la messagerie d’impots.gouv.fr, avec l’attestation, jusqu’au 31 décembre ${c.reclamerJusquEn}.`}</small>
        </li>
      </ol>
      <details className={s.texte}>
        <summary>Lire la réclamation</summary>
        <p>{texte}</p>
      </details>
      <div className={g.actions}>
        <button type="button" className={g.contour} onClick={() => {
          // Refusée ou absente : le texte reste à l'écran, à sélectionner.
          void navigator.clipboard?.writeText(texte).then(() => setCopie(true)).catch(() => setCopie(false));
        }}
        >
          {copie ? 'Copiée' : 'Copier la réclamation'}
        </button>
      </div>
    </>
  );
}
