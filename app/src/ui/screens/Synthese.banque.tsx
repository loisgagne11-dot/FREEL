import { Suspense, useEffect, useId, useMemo } from 'react';
import { useFaits } from '../../state/store';
import { syntheseBanque } from '../../state/selecteurs.synthese.banque';
import { Onglets, PanneauOnglet } from '../components/Onglets';
import { composantALaDemande } from '../composantALaDemande';
import { useRoute } from '../useRoute';
import { useTelephone } from '../useTelephone';
import { controlesDe } from './Synthese.controles';
import { imprimerEnCalme } from './Synthese.impression';
import { nomDe } from './Synthese.points';
import { useDossier } from './Synthese.projet';
import st from './Synthese.banque.module.css';

/* Les calculs d'un côté, ce qui les dessine de l'autre : réunis, l'écran pesait
   59 Ko pour un budget de 40. */
const vues = () => import('./Synthese.vues');
const VueSynthese = composantALaDemande(() => vues().then((m) => m.VueSynthese));
const VueResultats = composantALaDemande(() => vues().then((m) => m.VueResultats));
const VueSituation = composantALaDemande(() => vues().then((m) => m.VueSituation));
const VueProjet = composantALaDemande(() => import('./Synthese.vueProjet').then((m) => m.VueProjet));
const DossierImprime = composantALaDemande(() => import('./Synthese.papier').then((m) => m.DossierImprime));
// Le dossier s'imprime quel que soit l'onglet : tout part avec la page.
for (const c of [VueSynthese, VueResultats, VueSituation, VueProjet, DossierImprime]) c.lancer();

const PARTIES = ['emprunter', 'resultats', 'projet', 'situation'] as const;
type IdPartie = (typeof PARTIES)[number];
const NOMS: Readonly<Record<IdPartie, string>> = { emprunter: 'Synthèse', resultats: 'Résultats', projet: 'Projet', situation: 'Situation' };

/**
 * « Emprunter » : la même entreprise, lue par celui qui prête (planche
 * `synthese-une-page.html`, validée le 22/12).
 *
 * Quatre onglets pour relire avant d'envoyer, un PDF de trois pages pour la
 * banque : « fais des sous onglets pour que ça soit plus lisible pour moi avant
 * l'export ». Le dossier parle au banquier, à l'impersonnel ; les colonnes
 * « Pour toi, ne s'exporte pas » tutoient, et ne s'impriment jamais.
 *
 * Aucun nombre n'est calculé ici : tout vient de `selecteurs.synthese.banque`
 * et de `calculs/financement`.
 */
export function Emprunter({ partie }: { readonly partie: string }) {
  const faits = useFaits((e) => e.faits);
  const s = useMemo(() => syntheseBanque(faits), [faits]);
  const d = useDossier(faits, s);
  const telephone = useTelephone();
  const { naviguerVers } = useRoute();
  const groupe = useId();
  const nom = nomDe(s);
  useEffect(() => imprimerEnCalme(`Dossier de financement - ${nom} - ${s.aujourdhui}`), [nom, s.aujourdhui]);

  const actif = PARTIES.find((p) => p === partie) ?? 'emprunter';
  const aRegler = controlesDe(s).regler.length;
  const props = { s, d, telephone };
  /* Une seule attente pour l'écran et le papier : l'onglet affiché avant que le
     dossier soit là, « Exporter en PDF » imprimait une page blanche. */
  return (
    <Suspense fallback={<p role="status">Chargement…</p>}>
      <div className={st.ecran}>
        <Onglets
          idGroupe={groupe} libelle="Parties du dossier" actif={actif} onChange={(p) => naviguerVers('synthese', p)}
          onglets={PARTIES.map((id) => ({ id, libelle: NOMS[id], ...(id === 'emprunter' && aRegler > 0 ? { compte: aRegler } : {}) }))}
        />
        <PanneauOnglet idGroupe={groupe} id="emprunter" actif={actif === 'emprunter'}><VueSynthese {...props} /></PanneauOnglet>
        <PanneauOnglet idGroupe={groupe} id="resultats" actif={actif === 'resultats'}><VueResultats {...props} /></PanneauOnglet>
        <PanneauOnglet idGroupe={groupe} id="projet" actif={actif === 'projet'}><VueProjet {...props} /></PanneauOnglet>
        <PanneauOnglet idGroupe={groupe} id="situation" actif={actif === 'situation'}><VueSituation {...props} /></PanneauOnglet>
      </div>
      <DossierImprime s={s} d={d} />
    </Suspense>
  );
}
