import { Suspense, lazy, useEffect, useState } from 'react';
import { commencerLeDemarrage, marquerRenseigne } from '../../state/ecritures.demarrage';
import type { ARenseigner } from '../../state/schema';
import { useFaits } from '../../state/store';
import { Sheet } from './Sheet';
import { useToast } from './Toasts';
import styles from './Demarrage.module.css';

/* Une étape à la fois : la mission et l'année tirent le planning et le relevé, que l'étape 1 n'attend pas. */
const EtapeEntreprise = lazy(() => import('./Demarrage.entreprise').then((m) => ({ default: m.EtapeEntreprise })));
const EtapeRegime = lazy(() => import('./Demarrage.regime').then((m) => ({ default: m.EtapeRegime })));
const EtapeMission = lazy(() => import('./Demarrage.mission').then((m) => ({ default: m.EtapeMission })));
const EtapeAnnee = lazy(() => import('./Demarrage.annee').then((m) => ({ default: m.EtapeAnnee })));
const EtapeFoyer = lazy(() => import('./Demarrage.foyer').then((m) => ({ default: m.EtapeFoyer })));

const ETAPES = [
  { cle: 'entreprise', nom: 'Ton entreprise', detail: 'Nom, adresse, date de création' },
  { cle: 'regime', nom: 'Ton régime', detail: 'Cotisations, impôt, TVA' },
  { cle: 'mission', nom: 'Ta mission', detail: 'Client, tarif, dates' },
  { cle: 'annee', nom: 'Ton année', detail: 'Ce que tu as déjà encaissé' },
  { cle: 'foyer', nom: 'Ton foyer', detail: 'Pour estimer ton impôt' }
] as const satisfies readonly { readonly cle: ARenseigner; readonly nom: string; readonly detail: string }[];
export type CleEtape = (typeof ETAPES)[number]['cle'];

/**
 * Le démarrage guidé (planche `demarrage.html`, validée le 23/12).
 *
 * Chaque étape s'écrit dès qu'on la valide : « Reprendre plus tard » ne perd
 * que celle qui est ouverte, et le Pilote garde la liste de ce qui manque.
 *
 * `depuis` : ouvert par une ligne du Pilote, il ne pose que cette question-là
 * et se referme. Repasser par les cinq étapes pour un IBAN oublié ferait
 * renoncer.
 */
export function Demarrage({ depuis, onFermer, onDemonstration, refusDemo }: {
  readonly depuis: CleEtape | null; readonly onFermer: () => void; readonly onDemonstration: () => void;
  /** La démonstration n'a pas pu se charger : dit sous l'étape, là où on l'a demandée. */
  readonly refusDemo: string | null;
}) {
  const faits = useFaits((e) => e.faits);
  const signaler = useToast();
  const reste = faits.aRenseigner;
  const [etape, setEtape] = useState<CleEtape>(depuis ?? 'entreprise');
  useEffect(commencerLeDemarrage, []);

  // Payé avec l'URSSAF, l'impôt ne dépend plus du foyer : la question ne servirait à rien.
  const sansFoyer = faits.entreprise.versementLiberatoire;
  const etapes = ETAPES.filter((e) => !(e.cle === 'foyer' && sansFoyer));
  const rang = Math.max(0, etapes.findIndex((e) => e.cle === etape));
  const courante = etapes[rang] ?? ETAPES[0];

  function suite(): void {
    const suivante = depuis === null ? etapes[rang + 1] : undefined;
    // Lu dans le magasin : l'option qui vient d'être dite peut retirer le foyer.
    const saute = suivante?.cle === 'foyer' && useFaits.getState().faits.entreprise.versementLiberatoire;
    if (suivante !== undefined && !saute) { setEtape(suivante.cle); return; }
    onFermer();
    signaler(depuis === null ? 'C’est prêt. Ce qui manque encore est en haut du Pilote.' : 'C’est enregistré.');
  }

  const vue = courante.cle === 'entreprise' ? <EtapeEntreprise onSuite={suite} onDemonstration={onDemonstration} />
    : courante.cle === 'regime' ? <EtapeRegime onSuite={suite} onPasser={suite} onDemonstration={onDemonstration} />
      : courante.cle === 'mission' ? <EtapeMission onSuite={suite} onPasser={() => { marquerRenseigne('mission'); suite(); }} />
        : courante.cle === 'annee' ? <EtapeAnnee derniere={sansFoyer || depuis !== null} onSuite={suite} onPasser={suite} />
          : <EtapeFoyer onSuite={suite} onPasser={suite} />;

  return (
    <Sheet ouvert variante="plein" titre="Démarrer avec FREEL" onFermer={onFermer} fermer="Reprendre plus tard"
      action={<span className={styles.nom} aria-hidden="true">fre<b>e</b>l</span>}>
      <div className={styles.demarrage}>
        <nav className={styles.etapes} aria-label="Étapes">
          <p className={styles.pas}>{rang + 1} sur {etapes.length} · {courante.nom}</p>
          <div className={styles.barre} aria-hidden="true">
            {etapes.map((e, i) => <i key={e.cle} data-etat={i < rang ? 'faite' : i === rang ? 'ici' : 'avenir'} />)}
          </div>
          <ol>
            {etapes.map((e, i) => {
              const faite = reste !== undefined && !reste.includes(e.cle) && e.cle !== courante.cle;
              return (
                <li key={e.cle}>
                  <button type="button" {...(e.cle === courante.cle ? { 'aria-current': 'step' as const } : {})}
                    data-etat={e.cle === courante.cle ? 'ici' : faite ? 'faite' : 'avenir'} onClick={() => setEtape(e.cle)}>
                    <i aria-hidden="true">{faite ? '✓' : i + 1}</i>
                    <span><b>{e.nom}</b><small>{e.detail}</small></span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
        {/* La clé : chaque étape repart de ses faits, sans les réponses de la précédente. */}
        <div className={styles.contenu} key={courante.cle}>
          <Suspense fallback={<p className={styles.sous}>Chargement…</p>}>{vue}</Suspense>
          {refusDemo !== null && <p role="alert" className={styles.refus}>{refusDemo}</p>}
        </div>
      </div>
    </Sheet>
  );
}
