import { Suspense, lazy, useEffect, useId, useMemo, useState } from 'react';
import { composantALaDemande } from '../composantALaDemande';
import { useFaits } from '../../state/store';
import { moisCourant } from '../../state/selecteurs';
import { anneesDisponibles } from '../../state/selecteurs.argent';
import { vueClients } from '../../state/selecteurs.clients';
import type { Granularite } from '../../domain/calculs/periode';
import type { Mois } from '../../domain/types';
import { SegmentsPeriode } from '../components/BarrePeriode';
import { Greet } from '../components/Greet';
import { PasDAnnee } from '../components/PasDAnnee';
import { Onglets, PanneauOnglet } from '../components/Onglets';
import { Sheet } from '../components/Sheet';
import { useRoute } from '../useRoute';
import { useTelephone } from '../useTelephone';
import { sousRouteDuBrouillonEnregistre } from '../adresseBrouillon';
import styles from './Activite.module.css';

/**
 * Le facturier arrive avec l'écran, mais dans son propre fichier : il pèse plus
 * lourd que tout le reste, et la liste des clients n'a pas à l'attendre.
 */
const Facturier = composantALaDemande(() => import('../components/Facturier')
  .then((m) => m.Facturier), true);

/** Le carnet des clients, à l'ouverture de son onglet. */
const OngletClients = composantALaDemande(() => import('./Activite.clients')
  .then((m) => m.OngletClients), true);

/** Le formulaire d'un client : un geste explicite, il arrive à l'ouverture. */
const FormulaireClient = lazy(() => import('./Activite.formulaires')
  .then((m) => ({ default: m.FormulaireClient })));

type Section = 'factures' | 'clients';

export interface ProprietesFactures {
  /**
   * Le mois partagé par les écrans, tenu par `App` : il ancre la période du
   * facturier. `undefined` retombe sur un mois local — le cas des tests qui
   * montent cet écran seul.
   */
  readonly mois?: Mois;
  readonly onMois?: (m: Mois) => void;
}

/**
 * Écran Factures — le facturier et les clients (lot 51, décision 1).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI UNE ENTRÉE DU RAIL, ET PLUS UN ONGLET D'ACTIVITÉ
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Les factures étaient le troisième onglet d'Activité (formule A du 6/11) :
 * on y arrivait par le planning, qu'on traversait sans le regarder. C'est
 * pourtant le geste du mois le plus lié à l'argent — émettre, relancer — et
 * la maquette lui rend son entrée, juste avant la Trésorerie où il se lit.
 *
 * Les clients suivent la facture et non la mission : leur fiche porte le
 * délai de paiement, l'adresse et le numéro de TVA qu'une facture imprime, et
 * leur onglet montre le délai réel de chacun — une question de facturation.
 *
 * Les Clients sont une liste et une fiche depuis le 22/12 ; l'année, à côté du
 * titre, est celle de leurs montants.
 */
export function Factures({ mois: moisChoisi, onMois }: ProprietesFactures = {}) {
  const faits = useFaits((e) => e.faits);
  const { ecran, sousRoute, naviguerVers } = useRoute();
  // Monté seul (les tests), l'écran ne lit pas l'adresse d'un autre écran.
  const routeIci = ecran.id === 'factures' ? sousRoute : '';
  const depuisAdresse = (r: string): Section => (r === 'clients' || r.startsWith('clients-') ? 'clients' : 'factures');
  /* L'état local suit l'adresse, et non l'inverse : `hashchange` arrive après
     le clic, et l'onglet ne doit pas attendre l'événement pour s'afficher. */
  const [section, setSection] = useState<Section>(() => depuisAdresse(routeIci));
  useEffect(() => { setSection(depuisAdresse(routeIci)); }, [routeIci]);
  const [client, setClient] = useState<{ readonly id: string | null; readonly nom?: string } | null>(null);
  const idGroupe = useId();

  const [moisLocal, setMoisLocal] = useState<Mois>(() => moisCourant());
  const mois = moisChoisi ?? moisLocal;
  const setMois = onMois ?? setMoisLocal;
  const annee = Number(mois.slice(0, 4));
  /* L'année d'abord (lot 95) : « Tout » mêlait trois exercices dans un seul
     « facturé ». La maille se choisit à côté du titre, d'où l'état ici. */
  const [granularite, setGranularite] = useState<Granularite>('annee');

  const telephone = useTelephone();
  const annees = useMemo(() => anneesDisponibles(faits), [faits]);
  const vue = useMemo(() => vueClients(faits, annee), [faits, annee]);
  // Ceux des factures sans fiche compris : le compte et la liste disent la même chose.
  const nombre = vue.actifs.length + vue.autres.length;

  function changerDeSection(cible: Section): void {
    setSection(cible);
    naviguerVers('factures', cible === 'factures' ? '' : cible);
  }

  return (
    <>
      <Greet
        titre="Tes factures"
        aide="Ce qui est parti, ce qui reste à encaisser, et qui relancer."
        aCote={section === 'factures'
          ? <SegmentsPeriode serre granularite={granularite} onGranularite={setGranularite} />
          : <PasDAnnee annee={annee} annees={annees} onAnnee={(a) => setMois(`${a}-${mois.slice(5)}` as Mois)} />}
        /* Au téléphone, un « + » dans la liste : un bouton de plus sous le titre
           coûtait une ligne à chaque ouverture. */
        {...(section === 'clients' && nombre > 0 && !telephone ? {
          actions: (
            <button type="button" className={styles.actionPrincipale}
              onClick={() => setClient({ id: null })}>
              Ajouter un client
            </button>
          )
        } : {})}
      />

      <div className={styles.sections}>
        <Onglets
          idGroupe={idGroupe}
          onglets={[
            /* Sans compte : le facturier dit lui-même ce qui reste à
               encaisser, et un total de factures émises dénombrerait surtout
               le passé. */
            { id: 'factures' as Section, libelle: 'Factures' },
            { id: 'clients' as Section, libelle: 'Clients', compte: nombre }
          ]}
          actif={section}
          onChange={changerDeSection}
          libelle="Sections de l’écran Factures"
        />

        <PanneauOnglet idGroupe={idGroupe} id="factures" actif={section === 'factures'}>
          <Suspense fallback={<EnAttente />}>
            <Facturier
              onNouvelle={() => naviguerVers('facture', 'nouvelle')}
              onRevoir={(numero) => naviguerVers('facture', encodeURIComponent(numero))}
              onReprendre={(id) => naviguerVers('facture', sousRouteDuBrouillonEnregistre(id))}
              annee={annee}
              mois={mois}
              onMois={setMois}
              /* `#/factures/tva-<id>` (lot 69 bis) : le dossier de TVA mène au
                 panneau de LA facture, pas à une liste paginée où une pièce
                 d'il y a un an tombe hors de la première page. */
              granularite={granularite}
              onGranularite={setGranularite}
              /* `#/factures/client-<nom>` : « Voir ses factures », sur la fiche d'un client. */
              clientAOuvrir={routeIci.startsWith('client-') ? decode(routeIci.slice(7)) : null}
              /* `#/factures/relance-<id>` : « Relancer », du volet « À encaisser » de l'Analyse. */
              relanceAOuvrir={routeIci.startsWith('relance-') ? decode(routeIci.slice(8)) : null}
              tvaAOuvrir={routeIci.startsWith('tva-') ? decode(routeIci.slice(4)) : null}
            />
          </Suspense>
        </PanneauOnglet>

        <PanneauOnglet idGroupe={idGroupe} id="clients" actif={section === 'clients'}>
          <Suspense fallback={<EnAttente />}>
            <OngletClients
              vue={vue}
              annee={annee}
              /* `#/factures/clients-<clé>` : la fiche ouverte est dans l'adresse. */
              cle={routeIci.startsWith('clients-') ? decode(routeIci.slice(8)) ?? '' : ''}
              onChoisir={(cle) => naviguerVers('factures', cle === '' ? 'clients' : `clients-${encodeURIComponent(cle)}`)}
              onOuvrirClient={(id, nom = '') => setClient({ id, nom })}
            />
          </Suspense>
        </PanneauOnglet>
      </div>

      <Sheet
        ouvert={client !== null}
        titre={client !== null && client.id !== null ? 'Modifier le client' : 'Nouveau client'}
        onFermer={() => setClient(null)}
      >
        {client !== null && (
          <Suspense fallback={<EnAttente />}>
            <FormulaireClient id={client.id} nomPropose={client.nom ?? ''} onFini={() => setClient(null)} />
          </Suspense>
        )}
      </Sheet>
    </>
  );
}

/** Un « % » isolé collé à la main dans l'adresse faisait tomber l'écran : rien ne s'y désigne, la liste s'ouvre. */
function decode(segment: string): string | null {
  try { return decodeURIComponent(segment); } catch { return null; }
}

/** L'attente d'un onglet ou d'un formulaire. Sobre : elle dure un instant. */
function EnAttente() {
  return (
    <p role="status" style={{ color: 'var(--muted-2)', fontSize: '13px' }}>
      Chargement…
    </p>
  );
}
