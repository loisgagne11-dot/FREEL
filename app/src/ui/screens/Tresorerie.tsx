import { Suspense, useEffect, useState } from 'react';
import { adresseCourante, composantALaDemande, sousRouteSiEcran } from '../composantALaDemande';
import { useFaits } from '../../state/store';
import { Greet } from '../components/Greet';
import { useRoute } from '../useRoute';
import { useTelephone } from '../useTelephone';
import pl from './Pilote.module.css';
import type { Entree } from './Tresorerie.compte';
import t from './Tresorerie.page.module.css';
import tr from './Tresorerie.module.css';

/**
 * Tout le contenu, différé : il porte la projection et les graphes, et l'écran
 * le plus lourd du projet tenait déjà à 37,48 Ko sur 40.
 */
const Corps = composantALaDemande(() => import('./Tresorerie.corps').then((m) => m.CorpsDeLaTresorerie), true);

/**
 * Le relevé bancaire et son rapprochement : on importe un relevé une fois par
 * mois, consulter sa trésorerie n'a pas à en payer le téléchargement.
 */
const Releve = composantALaDemande(() => import('./Releve').then((m) => m.Releve), false);

const ENTREES: Readonly<Record<string, Entree>> = { releve: 'import', questions: 'questions' };

/**
 * Écran Trésorerie — « combien il y a sur mon compte, à qui, et jusqu'à quand »
 * (lot 90, décision 46), d'après `direction/tresorerie-ton-compte.html`.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE COMPTE, ET RIEN QUE LE COMPTE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'écran redisait le disponible et le versable du Pilote, l'échéancier
 * d'Obligations et le net de l'Analyse. Il garde ce que nul autre ne montre :
 * de quoi le solde est fait à l'instant, ce que le relevé demande, et le solde
 * de fin de mois, année par année, passé puis prévu.
 */
export function Tresorerie() {
  const { ecran, sousRoute, naviguerVers } = useRoute();
  const routeIci = ecran.id === 'tresorerie' ? sousRoute : '';
  const [releve, setReleve] = useState<Entree | null>(() => ENTREES[routeIci] ?? null);
  const telephone = useTelephone();
  /* Au téléphone, une vue à la fois : l'instant, ou l'année. Le graphe attendait
     derrière une vignette, puis dans un volet posé sur la page. */
  const [vue, setVue] = useState<'jour' | 'mois'>('jour');
  /* `#/tresorerie/releve` et `#/tresorerie/questions` sont des GESTES — l'action
     rapide « Importer un relevé », le « Répondre » du Pilote : ils ouvrent la
     fenêtre du relevé, puis l'adresse redevient celle de l'écran. Fermer puis
     recharger ne doit pas la rouvrir. */
  useEffect(() => {
    const entree = ENTREES[routeIci];
    if (entree === undefined) return;
    setReleve(entree);
    window.location.replace('#/tresorerie');
  }, [routeIci]);

  /* `#/tresorerie/annee`, l'adresse de l'ancienne vue Année, mène désormais
     à l'Analyse, où elle vit : un favori ne doit pas tomber sur un écran qui
     ne la montre plus sans rien dire. */
  useEffect(() => {
    if (routeIci === 'annee') naviguerVers('activite', 'analyse');
  }, [routeIci, naviguerVers]);

  return (
    <>
      <Greet
        titre="Ton compte"
        actions={telephone
          ? (
            <div className={t.vues} role="group" aria-label="Ce que montre la page">
              <button type="button" aria-pressed={vue === 'jour'} onClick={() => setVue('jour')}>Aujourd’hui</button>
              <button type="button" aria-pressed={vue === 'mois'} onClick={() => setVue('mois')}>Par mois</button>
            </div>
          )
          : <button type="button" className={t.bouton} aria-haspopup="dialog" onClick={() => setReleve('import')}>Importer un relevé</button>}
      />

      <div className={tr.page}>
        <PartGardeeRetiree />
        <Suspense fallback={<div className={pl.attente} role="status" aria-label="Chargement de la Trésorerie" />}>
          <Corps vue={telephone ? vue : 'toutes'} onReleve={setReleve} />
        </Suspense>
      </div>

      {releve !== null && <Suspense fallback={null}><Releve entree={releve} onFermer={() => setReleve(null)} /></Suspense>}
    </>
  );
}

/**
 * Le bandeau de la décision 24, dit UNE fois : la part gardée à chaque
 * versement s'est fondue dans la réserve.
 *
 * Sans lui, chez qui gardait 10 %, « à te verser » monte de 10 % au premier
 * chargement de la nouvelle version, sans un mot — et il croit garder encore
 * une marge qu'aucun calcul ne retient plus. La migration ne convertit pas le
 * pourcentage en euros (aucune conversion n'est exacte) : c'est à lui de
 * relever sa réserve s'il veut garder plus. « Compris » pose `null` par la
 * seule écriture du profil, et le bandeau ne revient pas.
 */
function PartGardeeRetiree() {
  const part = useFaits((e) => e.faits.entreprise.partGardeeRetiree);
  const modifierEntreprise = useFaits((e) => e.modifierEntreprise);
  if (part === null) return null;
  return (
    <section className={tr.bandeau} role="status" aria-label="Part gardée retirée">
      <p>
        ◇ Tu gardais {part}&nbsp;% de chaque versement.{' '}
        <span>
          Ce réglage disparaît&nbsp;: un seul «&nbsp;à te verser&nbsp;» désormais. Si tu
          veux garder plus, relève ta trésorerie de sécurité.
        </span>
      </p>
      <div className={tr.bandeauGestes}>
        <a className={tr.lien} href="#/reglages/reserve">Relever ma trésorerie de sécurité</a>
        <button
          type="button"
          className={tr.compris}
          onClick={() => modifierEntreprise({ partGardeeRetiree: null })}
        >
          Compris
        </button>
      </div>
    </section>
  );
}

// `#/tresorerie/releve` ouvert d'emblée : le relevé part avec l'écran, au lieu
// d'un « Chargement… » de plus une fois l'écran affiché.
if ((sousRouteSiEcran('tresorerie', adresseCourante()) ?? '') in ENTREES) Releve.lancer();
