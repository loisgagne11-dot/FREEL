import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useFaits } from '../../state/store';
import { Greet } from '../components/Greet';
import { useATraiter } from '../useATraiter';
import { useEtatPilote } from '../useEtatPilote';
import { useRoute } from '../useRoute';
import { useTelephone } from '../useTelephone';
import type { CleComposition } from '../../domain/calculs/composition';
import { AttenteDuChiffre, Heros } from './Pilote.heros';
import type { DateISO } from '../../domain/types';
import { dateDuJour } from '../../state/selecteurs';
import pl from './Pilote.module.css';
import lien from './Pilote.lien.module.css';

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
const AFaireDuPilote = lazy(() => import('./Pilote.cases').then((m) => ({ default: m.AFaireDuPilote })));
/* En décembre seulement : onze mois sur douze, son code ne se télécharge pas. */
const FinDAnnee = lazy(() => import('./Pilote.finDAnnee').then((m) => ({ default: m.CarteFinDAnnee })));
/* « À toi sur la facture reçue » (décision 41) : elle relit le dû une fois de plus par facture. */
const FactureRecue = lazy(() => import('./Pilote.factureRecue').then((m) => ({ default: m.CarteFactureRecue })));
const ChiffreDuMois = lazy(() => import('./Pilote.cases').then((m) => ({ default: m.ChiffreDuMois })));
const VerserDuMois = lazy(() => import('./Pilote.cases').then((m) => ({ default: m.VerserDuMois })));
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

  // `null` tant que la provision d'impôt n'est pas chargée : le héros se tait.
  const pilote = useEtatPilote(faits);
  const etat = pilote?.etat ?? null;
  // `null` tant que le calcul n'est pas chargé : inconnu, pas « aucun sujet ».
  const sujets = useATraiter(faits);
  /* Le nombre de lignes de « À faire », remonté par la carte elle-même
     (`lignesDuAFaire`) : la salutation disait « cinq décisions » au-dessus de
     « 6 à traiter ». Le calculer ici aurait tiré l'encours et la projection
     dans le paquet d'entrée ; `null` tant que la carte n'est pas là. */
  const [lignesAFaire, setLignesAFaire] = useState<number | null>(null);

  const motifsDuBandeau = pilote?.motifsDuBandeau ?? null;
  const motifTauxImpot = etat !== null && etat.tauxImpotIndisponible ? etat.motifTauxImpot : null;

  /* « Avant le 31 décembre » (décision 40). Sous « À faire » au téléphone ; au
     bureau, sur toute la largeur : dans la colonne d'« À faire », elle
     creusait 550 px de vide sous « Te verser » (vu aux captures). */
  const finDAnnee = dateDuJour().slice(5, 7) === '12' && (
    <div className={pl.pleineLargeur}>
      <Suspense fallback={<section className={pl.attenteAFaire} aria-busy="true" aria-label="Avant le 31 décembre" />}>
        <FinDAnnee />
      </Suspense>
    </div>
  );

  return (
    <>
      <Greet
        titre={salutation(faits.entreprise.prenom, sujets === null ? null : lignesAFaire)}
        sousTitre={sousTitre(sujets)}
        /* La Synthèse (lot 70) : la page qu'on tend à un banquier. Un lien, en
           tête et à l'écart du héros — on y vient pour un rendez-vous. */
        actions={<a className={lien.lien} href="#/synthese">Synthèse de l’année</a>}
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

      {/* LES DÉCISIONS D'ABORD (lot 74, audit du 19/12). « À faire » était à
          1 253 px du haut au bureau, au troisième écran du téléphone ; la page
          répond désormais dans l'ordre à : que dois-je faire, combien puis-je
          me verser, vais-je tenir, où en est le mois. Au téléphone, les gestes
          fréquents suivent « À faire » ; au bureau, le héros est à côté. */}
      <div className={pl.tete}>
        <div className={pl.teteAFaire}>
          <Suspense fallback={<section className={pl.attenteAFaire} aria-busy="true" aria-label="À faire" />}>
            <AFaireDuPilote sujets={sujets} onLignesAFaire={setLignesAFaire} />
          </Suspense>
          {telephone && finDAnnee}
        </div>
        {telephone && <Suspense fallback={null}><GestesDuTelephone /></Suspense>}
        <Heros
          etat={etat}
          besoinMensuel={faits.besoinMensuel}
          onComposition={() => setCompose('versable')}
          chiffre={<Suspense fallback={<AttenteDuChiffre />}><ChiffreDuMois /></Suspense>}
          verser={<Suspense fallback={null}><VerserDuMois /></Suspense>}
          releveDu={dernierReleve(faits.mouvementsBancaires)}
          aujourdhui={dateDuJour()}
        />
        {/* Toute la largeur : sous le héros, elle creusait 500 px de vide à côté d'« À faire ». */}
        <div className={pl.pleineLargeur}><Suspense fallback={null}><FactureRecue /></Suspense></div>
        {!telephone && finDAnnee}
      </div>

      <Suspense fallback={null}>
        <Cases />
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

/** Le jour du dernier mouvement importé du relevé ; `null` sans relevé. */
function dernierReleve(mouvements: readonly { readonly date: DateISO }[]): DateISO | null {
  return mouvements.reduce<DateISO | null>((d, m) => (d === null || m.date > d ? m.date : d), null);
}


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
 * « Bonjour Camille — deux choses à faire. »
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
  // « choses à faire », comme la planche `indicateurs` : le nombre compte aussi
  // des lignes d'information (TVA prévue, encours), qui ne sont pas des décisions.
  if (nbSujets === 1) return `${qui} — une chose à faire.`;
  return `${qui} — ${EN_LETTRES[nbSujets] ?? String(nbSujets)} choses à faire.`;
}
