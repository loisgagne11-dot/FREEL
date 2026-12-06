import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { useFaits } from '../../state/store';
import { etatPilote } from '../../state/selecteurs';
import { Greet } from '../components/Greet';
import { useATraiter } from '../useATraiter';
import { useRoute } from '../useRoute';
import { useTelephone } from '../useTelephone';
import type { CleComposition } from '../../domain/calculs/composition';
import { DEBUT_MOTIF_FOYER_INCOMPLET } from '../../domain/calculs/provisionImpotRevenu';
import { Heros } from './Pilote.heros';

/*
 * Tout ce qui n'est pas le héros arrive à la demande : le Pilote est le seul
 * écran du paquet d'ENTRÉE, celui que tout le monde télécharge avant de voir
 * quoi que ce soit. Les quatre cases lisent la projection sur douze mois, le
 * carnet et la mise en mots des sujets — des dizaines de kilo-octets que
 * l'entrée n'a pas à porter. Leur place est réservée (hauteur minimale) : rien
 * ne bouge à leur arrivée.
 */
const Cases = lazy(() => import('./Pilote.cases').then((m) => ({ default: m.Cases })));
const GestesDuTelephone = lazy(() => import('./Pilote.cases').then((m) => ({ default: m.GestesDuTelephone })));
const DroiteDuHeros = lazy(() => import('./Pilote.cases').then((m) => ({ default: m.DroiteDuHeros })));
const BandeauxDuPilote = lazy(() => import('./Pilote.bandeaux')
  .then((m) => ({ default: m.BandeauxDuPilote })));
/** La composition du chiffre, au clic : un panneau qu'on n'ouvre qu'en venant vérifier. */
const Composition = lazy(() => import('../components/Composition')
  .then((m) => ({ default: m.Composition })));
/** Le panneau qui pointe un encaissement, ouvert par `#/pilote/encaissements`. */
const Encaissements = lazy(() => import('../components/Encaissements')
  .then((m) => ({ default: m.Encaissements })));

/**
 * Écran Pilote — « combien je peux me verser, et qu'est-ce qui coince ».
 *
 * INVARIANT : aucun nombre n'est écrit dans ce fichier. Tout vient des faits et
 * du domaine, via `etatPilote`. C'est ce qui empêche la dérive qui produisait
 * cinq valeurs concurrentes du taux de cotisations dans l'ancienne version.
 *
 * LE PILOTE AFFICHE, IL NE RÈGLE PAS : le curseur de la réserve vit dans
 * Réglages. Et depuis le lot 52 il ne détaille plus : le flux du mois, avec
 * ses pastilles de pointage et son navigateur de mois, est à la Trésorerie —
 * « combien je peux me verser » n'a pas de mois passé, ce qu'un navigateur
 * posé ici laissait croire.
 */
export function Pilote() {
  const faits = useFaits((e) => e.faits);
  const chargement = useFaits((e) => e.chargement);
  const [compose, setCompose] = useState<CleComposition | null>(null);
  /* `#/pilote/encaissements` est un GESTE, comme `#/obligations/livre` : « + Nouveau »
     l'ouvre de n'importe où, puis l'adresse redevient celle de l'écran — fermer
     le panneau puis recharger ne doit pas le rouvrir. */
  const [pointage, setPointage] = useState<string | null>(null);
  // Stable : le dialogue rejoue son effet d'ouverture à chaque nouvelle
  // fonction de fermeture, et chaque pointage change les faits.
  const fermerPointage = useCallback(() => setPointage(null), []);
  const telephone = useTelephone();
  const { ecran, sousRoute } = useRoute();
  const routeEncaissements = ecran.id === 'pilote' && sousRoute === 'encaissements';
  useEffect(() => {
    if (!routeEncaissements) return;
    setPointage('');
    window.location.replace('#/pilote');
  }, [routeEncaissements]);

  // Recalculé à chaque changement de faits, jamais stocké.
  const etat = useMemo(() => etatPilote(faits), [faits]);
  // `null` tant que le calcul n'est pas chargé : inconnu, pas « aucun sujet ».
  const sujets = useATraiter(faits);

  /* Le foyer incomplet se dit dans l'alerte du disponible, avec son lien :
     le bandeau ne le redit pas (propriétaire, 6/12). */
  const autresMotifs = etat.tresorerie.incomplet
    ? etat.tresorerie.motifsIncomplets.filter((m) => etat.foyerIncomplet === null || !m.startsWith(DEBUT_MOTIF_FOYER_INCOMPLET))
    : [];
  const motifsDuBandeau = autresMotifs.length > 0 ? autresMotifs : null;

  return (
    <>
      <Greet
        titre={salutation(faits.entreprise.prenom, sujets === null ? null : sujets.length)}
        sousTitre={sousTitre(sujets)}
      />

      {/* « Tes saisies ne sont pas conservées » vit dans `App`, au-dessus de
          TOUS les écrans. Les bandeaux d'exception arrivent à la demande, et
          seulement quand l'un d'eux a quelque chose à dire : ce sont des états
          RARES. */}
      {((chargement.phase === 'pret' && chargement.migrationEffectuee)
        || motifsDuBandeau !== null
        || (etat.tauxImpotIndisponible && etat.motifTauxImpot !== null)) && (
        <Suspense fallback={null}>
          <BandeauxDuPilote
            migration={chargement.phase === 'pret' && chargement.migrationEffectuee}
            motifsIncomplets={motifsDuBandeau}
            motifTauxImpot={etat.tauxImpotIndisponible ? etat.motifTauxImpot : null}
          />
        </Suspense>
      )}

      <Heros
        etat={etat}
        besoinMensuel={faits.besoinMensuel}
        onComposition={() => setCompose('versable')}
        droite={<Suspense fallback={null}><DroiteDuHeros /></Suspense>}
      />

      {telephone && <Suspense fallback={null}><GestesDuTelephone /></Suspense>}

      <Suspense fallback={null}>
        <Cases sujets={sujets} />
      </Suspense>

      {compose !== null && (
        <Suspense fallback={null}>
          <Composition cle={compose} onFermer={() => setCompose(null)} />
        </Suspense>
      )}

      {pointage !== null && (
        <Suspense fallback={null}>
          <Encaissements cible={pointage === '' ? null : pointage} onFermer={fermerPointage} />
        </Suspense>
      )}
    </>
  );
}

/**
 * Les décisions du jour.
 *
 * Sur Pilote, poste de pilotage, la liste n'est pas filtrée : elle montre tous
 * les sujets, quel que soit l'écran qui les règle. C'est la règle du design, et
 * c'est ce qui fait de cet écran la décision du jour plutôt qu'un écran parmi
 * six.
 *
 * Une liste vide n'est pas un vide à masquer : c'est une information, et la
 * meilleure qu'on puisse donner.
 */

/* ---------- éléments locaux ---------- */


/**
 * « Mardi 10 juin 2026. Rien d'urgent, une facture à relancer. »
 *
 * La date du jour, puis le constat — ce que la planche écrit sous le titre. Le
 * repère « Solde compte » qui vivait à droite est parti : le solde est une des
 * quatre lignes de l'équation du héros, deux fois sur le même écran.
 * `null` : les sujets ne sont pas calculés, on ne dit que la date (inconnu
 * n'est pas « rien d'urgent »).
 */
export function sousTitre(sujets: readonly { readonly gravite: string }[] | null, maintenant: Date = new Date()): string {
  const date = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    .format(maintenant);
  const jour = date.charAt(0).toUpperCase() + date.slice(1);
  if (sujets === null) return `${jour}.`;
  const retards = sujets.filter((s) => s.gravite === 'retard').length;
  if (retards > 0) return `${jour}. ${retards === 1 ? 'Un retard à traiter' : `${retards} retards à traiter`}.`;
  return `${jour}. Rien d’urgent.`;
}

/** Les petits nombres s'écrivent en lettres dans une phrase ; au-delà, en chiffres. */
const EN_LETTRES = ['zéro', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'];

/**
 * « Bonjour Camille — deux décisions t'attendent. »
 *
 * La phrase du handoff, en une ligne : qui, et combien de choses attendent —
 * un état qu'on lit en une seconde, là où quatre tuiles demandent d'être
 * comparées. Le prénom vient de Réglages, jamais du code (le dépôt est
 * public) ; tant qu'il manque, on salue sans nommer. On saluait l'entreprise
 * — « Bonjour Atelier de démonstration » — faute de mieux.
 *
 * « Rien ne réclame ton attention » n'est pas un vide à masquer : c'est la
 * bonne nouvelle de la journée.
 */
export function salutation(prenom: string, nbSujets: number | null): string {
  const qui = prenom.trim() === '' ? 'Bonjour' : `Bonjour ${prenom.trim()}`;
  // Inconnu (calcul pas encore chargé) n'est pas zéro : « rien ne réclame ton
  // attention » dit à tort que tout va bien.
  if (nbSujets === null) return `${qui}.`;
  if (nbSujets === 0) return `${qui} — rien ne réclame ton attention.`;
  if (nbSujets === 1) return `${qui} — une décision t’attend.`;
  return `${qui} — ${EN_LETTRES[nbSujets] ?? String(nbSujets)} décisions t’attendent.`;
}
