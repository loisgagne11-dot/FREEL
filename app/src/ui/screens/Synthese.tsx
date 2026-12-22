import { Suspense, useId } from 'react';
import { dateDuJour } from '../../state/selecteurs';
import { adresseCourante, composantALaDemande, sousRouteSiEcran } from '../composantALaDemande';
import { Onglets, PanneauOnglet } from '../components/Onglets';
import { dateLongue } from '../format';
import { useRoute } from '../useRoute';
import { useTelephone } from '../useTelephone';
import { SyntheseActivite } from './Synthese.activite';
import st from './Synthese.module.css';

/* « Emprunter » : un morceau à part, chargé à son adresse. Ses règles, son
   prévisionnel et le dossier imprimé n'ont rien à faire dans la page qu'on
   ouvre tous les jours. */
const Emprunter = composantALaDemande(() => import('./Synthese.banque').then((m) => m.Emprunter));

/** `banque` est l'adresse de l'ancienne version banque : elle vit dans des favoris. */
const ADRESSES_EMPRUNTER: ReadonlySet<string> = new Set(['emprunter', 'banque', 'resultats', 'projet', 'situation']);
if (ADRESSES_EMPRUNTER.has(sousRouteSiEcran('synthese', adresseCourante()) ?? '')) Emprunter.lancer();

const VUES = [{ id: 'activite', libelle: 'Ton activité' }, { id: 'emprunter', libelle: 'Emprunter' }] as const;
type Vue = (typeof VUES)[number]['id'];

/**
 * La Synthèse en une page (planche `synthese-une-page.html`, validée le 22/12) :
 * « Ton activité », pour toi, et « Emprunter », le dossier qu'on tend à une
 * banque. La Synthèse et la Version banque étaient deux pages qui répétaient les
 * mêmes nombres, et finissaient par ne pas dire les mêmes : 1 382 € de
 * mensualité d'un côté, 1 033 € de l'autre, un carnet à « 0 j » et à « 115 j ».
 *
 * La vue est dans l'adresse : un lien la rouvre, et « retour » en revient.
 */
export function Synthese() {
  const { ecran, sousRoute, naviguerVers } = useRoute();
  const groupe = useId();
  const telephone = useTelephone();
  const vue: Vue = ecran.id === 'synthese' && ADRESSES_EMPRUNTER.has(sousRoute) ? 'emprunter' : 'activite';
  return (
    <div className={st.page} data-page={vue === 'emprunter' ? 'synthese-banque' : 'synthese'}>
      <header className={st.tete}>
        <div className={st.nom}>
          <h1>Synthèse</h1>
          <p>Au {dateLongue(dateDuJour(new Date()))}</p>
        </div>
        <Onglets
          idGroupe={groupe} libelle="Vue de la synthèse" segmente onglets={VUES} actif={vue}
          onChange={(v) => naviguerVers('synthese', v === 'emprunter' ? 'emprunter' : '')}
        />
        {/* Un bouton par vue : chacune imprime la sienne, et « Ton activité »
            s'imprimait déjà avant de devenir une vue. */}
        <button type="button" className={vue === 'emprunter' ? st.bouton : st.boutonSecondaire} aria-label={vue === 'emprunter' ? 'Exporter en PDF' : undefined} onClick={() => window.print()}>
          {vue === 'activite' ? 'Imprimer' : telephone ? <>PDF</> : 'Exporter en PDF'}
        </button>
      </header>
      <PanneauOnglet idGroupe={groupe} id="activite" actif={vue === 'activite'}><SyntheseActivite /></PanneauOnglet>
      <PanneauOnglet idGroupe={groupe} id="emprunter" actif={vue === 'emprunter'}>
        <Suspense fallback={<p role="status" className={st.motif}>Chargement…</p>}>
          <Emprunter partie={sousRoute} />
        </Suspense>
      </PanneauOnglet>
    </div>
  );
}
