import { useState } from 'react';
import { type CategorieDepense, categoriesProposees, estCategorieDepense, nomDeCategorie } from '../../domain/calculs/depenses.categories';
import { classerDepenses } from '../../state/ecritures.rangement';
import type { AchatsAClasser as Groupe } from '../../state/selecteurs.aClasser';
import { auCentime } from '../format';
import { EN_UN_CLIC } from '../rubriques';
import { Montant } from './Montant';
import s from './cartesDuReleve.module.css';

const EN_VUE = 3;

/** « Repas » ou « Matériel », d'un toucher par commerçant : tous ses achats suivent, et les prochains. */
export function AchatsAClasser({ groupes, onFait }: { readonly groupes: readonly Groupe[]; readonly onFait: (dit: string) => void }) {
  const [tous, setTous] = useState(false);
  if (groupes.length === 0) return null;
  const classer = (g: Groupe, c: CategorieDepense): void => {
    classerDepenses(new Set(g.ids), c);
    onFait(`${g.chez} : ${g.ids.length > 1 ? `${g.ids.length} achats rangés` : 'rangé'} en « ${nomDeCategorie(c)} ». Les prochains s’y rangeront seuls.`);
  };
  return (
    <section className={s.bloc} aria-labelledby="a-classer">
      <h3 id="a-classer">Achats sans catégorie <span>{groupes.length}</span></h3>
      <p>Déjà comptés dans ton solde. Il manque seulement leur catégorie.</p>
      <ul>
        {groupes.slice(0, tous ? undefined : EN_VUE).map((g) => (
          <li key={g.cle}>
            <div className={s.quoi}><b>{g.chez}</b>{g.ids.length > 1 && <> <small>{g.ids.length} achats</small></>}</div>
            <b className={s.montant}><Montant>{auCentime(g.total)}</Montant></b>
            <div className={s.gestes} role="group" aria-label={`Catégorie, ${g.chez}`}>
              {EN_UN_CLIC.map((c) => <button key={c} type="button" className={s.geste} onClick={() => classer(g, c)}>{nomDeCategorie(c)}</button>)}
              <select className={s.geste} aria-label={`Une autre catégorie, ${g.chez}`} value="" onChange={(e) => { if (estCategorieDepense(e.target.value)) classer(g, e.target.value); }}>
                <option value="">Autre</option>
                {categoriesProposees(null).filter((c) => !EN_UN_CLIC.includes(c)).map((c) => <option key={c} value={c}>{nomDeCategorie(c)}</option>)}
              </select>
            </div>
          </li>
        ))}
      </ul>
      {!tous && groupes.length > EN_VUE && <button type="button" className={s.suite} onClick={() => setTous(true)}>Voir les {groupes.length - EN_VUE} autres</button>}
    </section>
  );
}
