import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useFaits } from '../../state/store';
import { Greet } from '../components/Greet';
import { useATraiter } from '../useATraiter';
import { useEtatPilote } from '../useEtatPilote';
import { useRoute } from '../useRoute';
import { useTelephone } from '../useTelephone';
import pl from './Pilote.module.css';
import lien from './Pilote.lien.module.css';

/*
 * Tout le contenu arrive à la demande, d'un seul morceau : le Pilote est le seul
 * écran du paquet d'ENTRÉE, celui que tout le monde télécharge avant de voir
 * quoi que ce soit, et ses cartes lisent la projection, le carnet et le
 * simulateur. Leur place est réservée : rien ne bouge à leur arrivée.
 */
const Corps = lazy(() => import('./Pilote.corps').then((m) => ({ default: m.CorpsDuPilote })));
const BandeauxDuPilote = lazy(() => import('./Pilote.bandeaux')
  .then((m) => ({ default: m.BandeauxDuPilote })));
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
 * LE PILOTE AFFICHE, IL NE RÈGLE PAS, et depuis la décision 43 il ne montre
 * qu'un montant à te verser : le reste s'ouvre au clic, ou dans l'écran qui
 * l'explique.
 */
export function Pilote() {
  const faits = useFaits((e) => e.faits);
  const chargement = useFaits((e) => e.chargement);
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

  // `null` tant que la provision d'impôt n'est pas chargée : le héros se tait.
  const pilote = useEtatPilote(faits);
  const etat = pilote?.etat ?? null;
  // `null` tant que le calcul n'est pas chargé : inconnu, pas « aucun sujet ».
  const sujets = useATraiter(faits);
  /* Le nombre de lignes de « À faire », remonté par la carte elle-même
     (`lignesAFaire`) : le calculer ici aurait tiré la projection dans le paquet
     d'entrée ; `null` tant que la carte n'est pas là. */
  const [lignesAFaire, setLignesAFaire] = useState<number | null>(null);

  const motifsDuBandeau = pilote?.motifsDuBandeau ?? null;
  const motifTauxImpot = etat !== null && etat.tauxImpotIndisponible ? etat.motifTauxImpot : null;

  return (
    <>
      <Greet
        titre={salutation(faits.entreprise.prenom, sujets === null ? null : lignesAFaire)}
        sousTitre={sousTitre()}
        /* La Synthèse (lot 70) : la page qu'on tend à un banquier. Un lien, en
           tête — on y vient pour un rendez-vous. Au téléphone, dans « Ton année » :
           sa rangée poussait la page au-delà d'un écran. */
        {...(telephone ? {} : { actions: <a className={lien.lien} href="#/synthese">Synthèse de l’année</a> })}
        titreVariable
      />

      {/* « Tes saisies ne sont pas conservées » vit dans `App`, au-dessus de
          TOUS les écrans. Les bandeaux d'exception arrivent à la demande, et
          seulement quand l'un d'eux a quelque chose à dire : ce sont des états
          RARES. */}
      {((chargement.phase === 'pret' && chargement.migrationEffectuee)
        || motifsDuBandeau !== null
        || motifTauxImpot !== null) && (
        <Suspense fallback={null}>
          <BandeauxDuPilote
            migration={chargement.phase === 'pret' && chargement.migrationEffectuee}
            motifsIncomplets={motifsDuBandeau}
            motifTauxImpot={motifTauxImpot}
          />
        </Suspense>
      )}

      <Suspense fallback={<div className={pl.attente} role="status" aria-label="Chargement du Pilote" />}>
        <Corps sujets={sujets} onNombre={setLignesAFaire} />
      </Suspense>

      {pointage !== null && (
        <Suspense fallback={null}>
          <Encaissements cible={pointage === '' ? null : pointage} onFermer={fermerPointage} />
        </Suspense>
      )}
    </>
  );
}

/** « Lundi 30 novembre 2026 ». Ce qui presse est dans la salutation et dans « À faire ». */
export function sousTitre(maintenant: Date = new Date()): string {
  const date = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    .format(maintenant);
  return date.charAt(0).toUpperCase() + date.slice(1);
}

/** Les petits nombres s'écrivent en lettres dans une phrase ; au-delà, en chiffres. */
const EN_LETTRES = ['zéro', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'];

/**
 * « Bonjour Camille, deux choses à faire. »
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
  if (nbSujets === 0) return `${qui}, rien ne réclame ton attention.`;
  // « choses à faire », comme la planche `indicateurs` : le nombre compte aussi
  // des lignes d'information (TVA prévue, encours), qui ne sont pas des décisions.
  if (nbSujets === 1) return `${qui}, une chose à faire.`;
  return `${qui}, ${EN_LETTRES[nbSujets] ?? String(nbSujets)} choses à faire.`;
}
