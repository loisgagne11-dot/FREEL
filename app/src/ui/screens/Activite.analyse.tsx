import { Suspense, useCallback, useEffect, useId, useMemo, useState } from 'react';
import { composantALaDemande } from '../composantALaDemande';
import { useFaits } from '../../state/store';
import { moisCourant } from '../../state/selecteurs';
import { encoursParAnciennete } from '../../state/selecteurs.analyse';
import {
  type Pas, type Periode, bornesDeLaPeriode, decalerPeriode, exerciceDeLaPeriode, periodeCourante, periodeDuMois, periodeLisible
} from '../../state/selecteurs.periode';
import { plafondDeLAnnee } from '../../state/selecteurs.tresorerie';
import { estATraiter } from '../../domain/calculs/banque.etat';
import type { Mois } from '../../domain/types';
import { Onglets, PanneauOnglet } from '../components/Onglets';
import { useTelephone } from '../useTelephone';
import { libellePeriode } from './Activite.analyse.lecture';
import type { CleVolet, VoletOuvert } from './Activite.analyse.pieces';
import { OngletReste } from './Activite.analyse.reste';
import st from './Activite.analyse.module.css';
import o from './Activite.analyse.onglets.module.css';

/**
 * Activité › Analyse — trois onglets (planche `analyse-trois-sections.html`,
 * validée le 22/12) : ce qu'il te reste, ce que tu te verses, tes journées.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE QUESTION PAR ONGLET, LE RESTE AU CLIC
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'écran empilait treize cartes sur 4 400 px : le propriétaire ne trouvait
 * plus ce qu'il venait lire. Chaque onglet tient maintenant sur un écran — un
 * chiffre ou un graphe, puis des lignes —, et chaque ligne ouvre la carte
 * qu'elle remplace, ENTIÈRE (`Activite.analyse.volets`). Rien n'est perdu,
 * rien n'est redit.
 *
 * Aucun chiffre n'est calculé ici : tout vient des sélecteurs. Une seule
 * commande, la période (lot 52 quater), qui gouverne les trois onglets ; le
 * seuil, les créances et le prévisionnel gardent leur portée et la disent.
 *
 * L'onglet vit dans l'adresse (`#/activite/analyse/versements`) : un lien du
 * Pilote peut viser le bon, et un rechargement n'en change pas.
 */

const OngletVersements = composantALaDemande(() => import('./Activite.analyse.versements').then((m) => m.OngletVersements), true);
const OngletJournees = composantALaDemande(() => import('./Activite.analyse.journees').then((m) => m.OngletJournees), true);
/** Sous le premier onglet, chargée après lui : le bénéfice s'affiche sans l'attendre. */
const CarteCharges = composantALaDemande(() => import('./Activite.analyse.charges').then((m) => m.CarteCharges), true);
const BoutonRapport = composantALaDemande(() => import('./Activite.analyse.rapport').then((m) => m.BoutonRapport), true);
/** Les volets : au clic, jamais avant — on n'en ouvre qu'un, parfois aucun. */
const Volet = composantALaDemande(() => import('./Activite.analyse.volets').then((m) => m.Volet));

type Section = 'reste' | 'versements' | 'journees';

/** L'onglet que l'adresse désigne : le troisième segment, ou le premier onglet. */
function sectionDeLAdresse(): Section {
  const s = window.location.hash.split('/')[3];
  return s === 'versements' || s === 'journees' ? s : 'reste';
}

/** `mois` est celui de l'application : seule la prévision du mois le lit. */
export function OngletAnalyse({ mois }: { readonly mois: Mois }) {
  const faits = useFaits((e) => e.faits);
  const [periode, setPeriode] = useState<Periode>(() => periodeCourante('exercice'));
  const [section, setSection] = useState<Section>(sectionDeLAdresse);
  const [volet, setVolet] = useState<VoletOuvert | null>(null);
  const telephone = useTelephone();
  const idGroupe = useId();

  useEffect(() => {
    const suivre = (): void => setSection(sectionDeLAdresse());
    window.addEventListener('hashchange', suivre);
    return () => window.removeEventListener('hashchange', suivre);
  }, []);
  /* `replaceState` : passer d'un onglet à l'autre n'est pas une page de plus à
     remonter — « retour » ramène à l'écran d'où l'on venait. */
  const allerA = useCallback((s: Section): void => {
    setSection(s);
    window.history.replaceState(null, '', `#/activite/analyse${s === 'reste' ? '' : `/${s}`}`);
  }, []);
  const ouvrir = useCallback((cle: CleVolet, m?: Mois): void => setVolet(m === undefined ? { cle } : { cle, mois: m }), []);
  const fermer = useCallback((): void => setVolet(null), []);

  /* La pastille : ce qui attend derrière un onglet qu'on ne regarde pas. Des
     lignes à classer de la période, une facture en retard, un seuil franchi. */
  const attend = useMemo(() => {
    const b = bornesDeLaPeriode(faits, periode);
    const aClasser = b === null ? 0 : faits.mouvementsBancaires.filter((mv) => mv.montant < 0 && estATraiter(mv)
      && mv.date.slice(0, 7) >= b.du && mv.date.slice(0, 7) <= b.au).length;
    const enRetard = encoursParAnciennete(faits)
      .filter((t) => t.anciennete !== 'non_echue').reduce((t, x) => t + x.nombre, 0);
    const exercice = exerciceDeLaPeriode(periode);
    const p = exercice === null ? null : plafondDeLAnnee(faits, new Date(), exercice);
    return { versements: aClasser + enRetard, journees: p !== null && p.statut !== 'refuse' && p.valeur.alerte !== 'aucune' ? 1 : 0 };
  }, [faits, periode]);

  const exercice = exerciceDeLaPeriode(periode);
  const commun = { periode, telephone, onOuvrir: ouvrir };
  const enAttente = <p role="status" className={st.indication}>Chargement…</p>;
  return (
    <div className={st.onglet}>
      <div className={o.commande}>
        <Onglets<Section>
          segmente idGroupe={idGroupe} libelle="Sections de l’Analyse" actif={section} onChange={allerA}
          onglets={[
            { id: 'reste', libelle: telephone ? 'Il te reste' : 'Ce qu’il te reste' },
            { id: 'versements', libelle: telephone ? 'Versé' : 'Ce que tu te verses', ...(attend.versements > 0 ? { compte: attend.versements } : {}) },
            { id: 'journees', libelle: telephone ? 'Journées' : 'Tes journées', ...(attend.journees > 0 ? { compte: attend.journees } : {}) }
          ]}
        />
        <CommandeDePeriode periode={periode} onPeriode={setPeriode} />
        <Suspense fallback={null}><BoutonRapport periode={periode} telephone={telephone} /></Suspense>
      </div>

      <PanneauOnglet idGroupe={idGroupe} id="reste" actif={section === 'reste'}>
        <OngletReste {...commun} volet={volet?.cle ?? null} onVersements={() => allerA('versements')} />
        {/* Une échéance d'impôt est annuelle : sur un trimestre ou un mois, la
            carte garde l'année entière et son titre la nomme. */}
        {exercice !== null && <Suspense fallback={null}><CarteCharges key={exercice} annee={exercice} telephone={telephone} /></Suspense>}
      </PanneauOnglet>
      <PanneauOnglet idGroupe={idGroupe} id="versements" actif={section === 'versements'}>
        <Suspense fallback={enAttente}><OngletVersements {...commun} /></Suspense>
      </PanneauOnglet>
      <PanneauOnglet idGroupe={idGroupe} id="journees" actif={section === 'journees'}>
        <Suspense fallback={enAttente}><OngletJournees {...commun} mois={mois} /></Suspense>
      </PanneauOnglet>

      {volet !== null && (
        <Suspense fallback={null}>
          <Volet volet={volet} periode={periode} mois={mois} telephone={telephone} onOuvrir={ouvrir} onFermer={fermer} />
        </Suspense>
      )}
    </div>
  );
}

const PAS: readonly { readonly pas: Pas; readonly nom: string }[] = [
  { pas: 'exercice', nom: 'Exercice' },
  { pas: 'trimestre', nom: 'Trimestre' },
  { pas: 'mois', nom: 'Mois' },
  { pas: 'creation', nom: 'Depuis la création' }
];

/**
 * La commande de période. Le pas se choisit dans un menu — quatre pastilles
 * prenaient autant de place que les onglets, et l'on en change dix fois moins.
 * Un `select` du système : le téléphone y montre sa roue, le clavier le connaît.
 *
 * Changer de pas garde le mois qu'on regardait : de l'exercice 2025 au pas
 * « mois », on tombe sur décembre 2025, pas sur le mois courant d'une autre
 * année. Les flèches se taisent vers une période sans mois lisible.
 */
function CommandeDePeriode({ periode, onPeriode }: { readonly periode: Periode; readonly onPeriode: (p: Periode) => void }) {
  const faits = useFaits((e) => e.faits);
  const avant = decalerPeriode(periode, -1);
  const apres = decalerPeriode(periode, 1);
  const repere = bornesDeLaPeriode(faits, periode)?.au ?? moisCourant();
  return (
    <div className={o.periode} role="group" aria-label="Période de l’analyse">
      <select
        className={o.choix} aria-label="Changer de période" value={periode.pas}
        onChange={(e) => onPeriode(periodeDuMois(e.target.value as Pas, repere))}
      >
        {PAS.map((x) => <option key={x.pas} value={x.pas}>{x.nom}</option>)}
      </select>
      {periode.pas !== 'creation' && (
        <>
          <button
            type="button" className={st.fleche} aria-label="Période précédente"
            disabled={!periodeLisible(faits, avant)} onClick={() => onPeriode(avant)}
          >‹</button>
          <b aria-live="polite">{libellePeriode(periode)}</b>
          <button
            type="button" className={st.fleche} aria-label="Période suivante"
            disabled={!periodeLisible(faits, apres)} onClick={() => onPeriode(apres)}
          >›</button>
        </>
      )}
    </div>
  );
}
