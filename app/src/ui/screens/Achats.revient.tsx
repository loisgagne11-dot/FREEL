import { Suspense, useState } from 'react';
import type { DepenseRecurrente } from '../../domain/calculs/depenses.prevues';
import type { CeQuiRevient } from '../../state/selecteurs.achats.revient';
import { Montant } from '../components/Montant';
import { Sheet } from '../components/Sheet';
import { composantALaDemande } from '../composantALaDemande';
import { dateCourte, eur, eurExact, moisLong } from '../format';
import { TOUS_LES } from '../rythmes';
import { nomDuPoste } from './Achats.carte';
import styles from './Achats.carte.module.css';

const DepenseQuiRevient = composantALaDemande(() => import('../components/DepenseQuiRevient').then((m) => m.DepenseQuiRevient), false);

const prixDit = (r: CeQuiRevient): string | null => (r.changement === null ? null
  : `${r.changement.ecart > 0 ? '+' : '−'}${eurExact(Math.abs(r.changement.ecart))} depuis ${moisLong(r.changement.depuis.slice(0, 7))}`);

/** « Ce qui revient » : chaque abonnement, son rythme, sa prochaine date et son prix (lot 136). */
export function Reviennent({ liste, telephone }: { readonly liste: readonly CeQuiRevient[]; readonly telephone: boolean }) {
  const [ouverte, setOuverte] = useState<DepenseRecurrente | 'neuve' | null>(null);
  const [dit, setDit] = useState<string | null>(null);
  const parAn = liste.reduce((s, r) => s + r.parAn, 0);
  const nom = (r: CeQuiRevient) => (r.suivie === null
    ? <div className={styles.quoi}><b className={styles.nom}>{r.nom}</b><small>repérée dans tes achats</small></div>
    : <button type="button" className={styles.ouvrir} aria-haspopup="dialog" onClick={() => setOuverte(r.suivie)}>
      <b className={styles.nom}>{r.nom}</b><small>modifier ou arrêter</small></button>);
  const prix = (r: CeQuiRevient) => {
    const p = prixDit(r);
    return p === null ? <>{r.variable ? 'change à chaque fois' : r.comparable ? 'prix inchangé' : 'rien à comparer'}</> : <span className={styles.ambre}><Montant>{p}</Montant></span>;
  };
  return (
    <div className={styles.contenu}>
      <div className={styles.teteDeListe}>
        <h3>{liste.length === 0 ? 'Rien ne revient en ce moment'
          : <><Montant>{eur(parAn / 12)}</Montant> par mois, <Montant>{eur(parAn)}</Montant> par an</>}</h3>
        <button type="button" className={styles.bouton} aria-haspopup="dialog" onClick={() => setOuverte('neuve')}>
          {telephone ? 'Ajouter' : 'Ajouter une dépense qui revient'}
        </button>
      </div>
      {dit !== null && <p role="status" className={styles.note}>{dit}</p>}
      {liste.length > 0 && (telephone ? (
        <ul className={styles.liste}>
          {liste.map((r) => (
            <li key={r.cle} className={styles.achat}>
              <div className={styles.enTete}><div>{nom(r)}</div><b><Montant>{eurExact(r.montant)}</Montant></b></div>
              <div className={styles.enTete}><small>{nomDuPoste(r.categorie)}, {TOUS_LES[r.rythme]}</small><small><Montant>{eur(r.parAn)}</Montant> par an</small></div>
              <small>{r.prochaine !== null && <>prochaine le {dateCourte(r.prochaine)}, </>}{prix(r)}</small>
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.defilement}>
          <table className={styles.tableau}>
            <thead>
              <tr>
                <th scope="col">Dépense</th><th scope="col">Catégorie</th><th scope="col">Rythme</th><th scope="col">Prochaine</th>
                <th scope="col">Prix</th><th scope="col" className={styles.colMontant}>Par an</th><th scope="col" className={styles.colMontant}>TTC</th>
              </tr>
            </thead>
            <tbody>
              {liste.map((r) => (
                <tr key={r.cle}>
                  <td>{nom(r)}</td><td>{nomDuPoste(r.categorie)}</td><td>{TOUS_LES[r.rythme]}</td><td>{r.prochaine === null ? 'à préciser' : dateCourte(r.prochaine)}</td>
                  <td>{prix(r)}</td><td className={styles.colMontant}><Montant>{eur(r.parAn)}</Montant></td>
                  <td className={styles.colMontant}><b><Montant>{eurExact(r.montant)}</Montant></b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {ouverte !== null && (
        <Sheet ouvert titre="Une dépense qui revient" onFermer={() => setOuverte(null)}>
          <Suspense fallback={null}>
            <DepenseQuiRevient recurrente={ouverte === 'neuve' ? undefined : ouverte} onFini={(s) => { setOuverte(null); setDit(s); }} />
          </Suspense>
        </Sheet>
      )}
    </div>
  );
}
