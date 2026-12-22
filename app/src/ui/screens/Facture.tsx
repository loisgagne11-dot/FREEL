import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { composantALaDemande } from '../composantALaDemande';
import { useFaits } from '../../state/store';
import { etatFacture, numeroSuivant, reediterFacture } from '../../state/selecteurs.facture';
import { dateDuJour } from '../../state/selecteurs';
import { dateISO } from '../../domain/types';
import styles from './Facture.module.css';
import { useRoute } from '../useRoute';
import { Apercu, useSortieDocument } from '../documents/Apercu';
import { brouillonDeLaSousRoute, brouillonEnregistreDeLaSousRoute, clientDeLaNouvelle } from '../adresseBrouillon';

/**
 * La rédaction et le document arrivent à la demande.
 *
 * On ouvre le facturier pour CONSULTER — voir ce qui est parti, ce qui reste
 * à rentrer, qui relancer. Rédiger est un geste de fin de mois, revoir un
 * document émis un geste plus rare encore. Les charger d'office faisait
 * dépasser le budget de l'écran différé le plus lourd ; le budget ne se
 * relève pas, on extrait.
 */
const NouvelleFacture = composantALaDemande(() => import('./Facture.redaction')
  .then((m) => m.NouvelleFacture), true);
/* Le document vit dans `documents/`, avec sa feuille autonome : c'est le
   MÊME papier que la rédaction montre en aperçu et que le fichier téléchargé
   emporte. Deux rendus d'une facture finiraient par ne plus s'accorder, et
   celui qu'on relit ne serait pas celui qui part. */
const DocumentFacture = lazy(() => import('../documents/DocumentFacture')
  .then((m) => ({ default: m.DocumentFacture })));


/** Le temps que le module de rédaction arrive. */
function EnAttente() {
  return <p className={styles.bandeau} role="status">Un instant…</p>;
}

export function Facture() {
  /**
   * La vue vient de l'URL, pas d'un état local.
   *
   * `#/facture/nouvelle` ouvre la rédaction. Sans cela, l'action rapide
   * « Nouvelle facture » du Pilote déposerait sur la liste, et il faudrait
   * chercher le bouton une seconde fois — le reproche exact fait à l'ancienne
   * version. Corollaire gratuit : le bouton « retour » du navigateur ramène
   * au facturier, ce qu'un état local ne savait pas faire.
   */
  const { sousRoute, naviguerVers } = useRoute();
  const externe = useFaits((e) => e.faits.entreprise.emissionFactures === 'externe');
  const [redigerQuandMeme, setRedigerQuandMeme] = useState(false);

  /* `#/facture/brouillon:<mois>:<client>` ouvre la même rédaction, préremplie
     depuis le brouillon du mois : voir `adresseBrouillon`. La clé force un
     nouvel état quand on passe d'un brouillon à un autre sans quitter l'écran. */
  const brouillon = sousRoute === null ? null : brouillonDeLaSousRoute(sousRoute);
  // `#/facture/reprendre:<id>` rouvre un brouillon ENREGISTRÉ (lot 29).
  const enregistre = sousRoute === null ? null : brouillonEnregistreDeLaSousRoute(sousRoute);
  // `#/facture/nouvelle:<client>` : vierge, mais au nom d'un client (sa fiche).
  const pourClient = sousRoute === null ? null : clientDeLaNouvelle(sousRoute);
  if (sousRoute === 'nouvelle' || pourClient !== null || brouillon !== null || enregistre !== null) {
    /* « Nouveau › Facture » et l'action rapide du Pilote mènent ici quel que
       soit le mode. Avec un autre logiciel, rédiger d'office ferait naître une
       seconde numérotation au premier clic : on le dit, et le choix reste. Un
       brouillon déjà gardé se reprend sans détour — il est de FREEL. */
    if (externe && !redigerQuandMeme && enregistre === null) {
      return <EmiseAilleurs onListe={() => naviguerVers('factures')} onRediger={() => setRedigerQuandMeme(true)} />;
    }
    return (
      <Suspense fallback={<EnAttente />}>
        <NouvelleFacture
          key={sousRoute}
          depuisBrouillon={brouillon}
          brouillonEnregistre={enregistre}
          pourClient={pourClient ?? ''}
          onListe={() => naviguerVers('factures')}
        />
      </Suspense>
    );
  }

  /*
   * `#/facture/2026-001` ROUVRE une facture déjà émise.
   *
   * Le numéro dans l'URL plutôt qu'un état local, pour la même raison que
   * `nouvelle` juste au-dessus : le bouton « retour » du navigateur ramène au
   * facturier, et le lien se partage — c'est celui qu'on recolle dans un
   * courriel quand un client redemande sa facture.
   */
  if (sousRoute !== null && sousRoute !== '') {
    return (
      <FactureEmise
        numero={decodeURIComponent(sousRoute)}
        onListe={() => naviguerVers('factures')}
      />
    );
  }

  return <VersLesFactures />;
}

/** Ce que la rédaction dit quand les factures s'émettent dans un autre logiciel. */
function EmiseAilleurs(
  { onListe, onRediger }: { readonly onListe: () => void; readonly onRediger: () => void }
) {
  /* Une seule suite, celle de ton logiciel comprise (décision du 5/12) : la
     facture rédigée ici prend le numéro que ton logiciel donnerait à sa
     prochaine. L'émettre aussi là-bas, c'est deux factures sous un numéro. */
  const faits = useFaits((e) => e.faits);
  const suite = numeroSuivant(faits, { emiseLe: dateISO(dateDuJour()) });
  return (
    <>
      <header className={styles.entete}>
        <h1 className={styles.titre}>Nouvelle facture</h1>
      </header>
      <p className={styles.bandeau} role="status">
        Tes factures s’émettent dans ton logiciel de facturation (Réglages ›
        Facturation). Émets-la là-bas, puis enregistre-la dans Factures avec son
        numéro et son PDF&nbsp;: FREEL ne lui donne pas de second numéro.
      </p>
      <div className={styles.actions}>
        <button type="button" className={styles.actionPrincipale} onClick={onListe}>
          Aller à Factures
        </button>
        {/* Le choix reste (22/11) : « générer la facture, ou juste suivre ».
            Mais la facture rédigée ici prendra un numéro de FREEL, à côté de
            ceux de l'autre logiciel — dit avant le clic, pas après. Depuis le
            lot 41, elle CONTINUE leur suite : le risque est le doublon. */}
        <button type="button" className={styles.action} onClick={onRediger}>
          Rédiger quand même avec FREEL — elle continue ta suite
        </button>
      </div>
      <p className={styles.bandeau}>
        {suite.statut === 'refuse'
          ? suite.motif
          : <>Rédigée ici, elle prendra le numéro suivant de ta suite, {suite.valeur}&nbsp;: ton
            logiciel donnerait le même à sa prochaine facture. N’émets pas les deux.</>}
      </p>
    </>
  );
}

/**
 * `#/facture` seul ne désigne plus rien : la liste a son écran, Factures.
 *
 * `redirection` le rattrape avant qu'on arrive ici ; ce repli ne sert qu'à
 * l'écran monté seul. Par `replace`, pour la même raison qu'elle : sinon
 * « retour » ramènerait ici, qui renverrait aussitôt là-bas, et
 * l'utilisateur ne pourrait plus reculer.
 */
function VersLesFactures() {
  useEffect(() => { window.location.replace('#/factures'); }, []);
  return <p className={styles.bandeau} role="status">Ouverture de tes factures…</p>;
}

/**
 * Une facture DÉJÀ ÉMISE, rouverte.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ELLE N'AVAIT AUCUN CHEMIN DE RETOUR
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le document n'existait qu'à l'instant de l'émission, dans l'écran de
 * rédaction juste en dessous. Passé cet instant : plus moyen de le revoir, ni
 * de le renvoyer à un client qui dit ne pas l'avoir reçu — la réponse la plus
 * courante à une relance — ni même d'en garder une copie.
 *
 * Rien n'est stocké de plus pour autant : le document se reconstruit depuis
 * la recette, l'entreprise et le carnet. Et quand il ne peut pas l'être
 * fidèlement, on le DIT plutôt que d'en produire un approchant : il porterait
 * le numéro de l'original, donc serait indiscernable de lui pour qui le
 * reçoit.
 */
function FactureEmise(
  { numero, onListe }: { readonly numero: string; readonly onListe: () => void }
) {
  const faits = useFaits((e) => e.faits);
  const reedition = useMemo(() => reediterFacture(faits, numero), [faits, numero]);
  // Avant le `return` anticipé : un hook appelé seulement quand la facture est
  // rééditable change le nombre de hooks entre deux rendus du même composant
  // (facture supprimée ou données rechargées pendant l'affichage), et React
  // lève « rendered fewer hooks than expected » au lieu d'afficher le message.
  const sortie = useSortieDocument();

  if (reedition.cas === 'impossible') {
    return (
      <>
        <header className={styles.entete}>
          <h1 className={styles.titre}>Facture {numero}</h1>
          <div className={styles.actions}>
            <button type="button" className={styles.action} onClick={onListe}>
              Retour aux factures
            </button>
          </div>
        </header>
        <p className={styles.bandeau} role="status">
          Cette facture ne peut pas être rééditée. {reedition.motif}
        </p>
      </>
    );
  }

  const etat = etatFacture(reedition.facture);
  // Un avoir (lot 73) se nomme comme tel, à l'écran et dans le nom du fichier.
  const nature = reedition.facture.annule === undefined ? 'Facture' : 'Avoir';

  return (
    <>
      <header className={styles.entete}>
        <h1 className={styles.titre}>{nature} {numero}</h1>
        <div className={styles.actions}>
          <button type="button" className={styles.actionPrincipale}
            onClick={() => sortie('telecharger', `${nature} ${numero}`,
              [nature, numero, reedition.facture.destinataire.nom])}>
            Télécharger
          </button>
          <button type="button" className={styles.action}
            onClick={() => sortie('imprimer', `${nature} ${numero}`,
              [nature, numero, reedition.facture.destinataire.nom])}>
            Imprimer
          </button>
          <button type="button" className={styles.action} onClick={onListe}>
            Retour aux factures
          </button>
        </div>
      </header>

      {/* Deux phrases, parce que deux cas. Depuis le schéma 20 les lignes se
          conservent, et le document est celui qui est parti. Avant, il se
          rétablit en UNE désignation : on le dit, parce qu'une facture
          d'origine à plusieurs lignes ne se présente pas ici comme elle est
          partie. Le dire aussi d'une facture dont les lignes sont gardées
          serait faux — et apprendrait à ne plus lire ce bandeau. */}
      <p className={styles.bandeau} role="status">
        {/* Un avoir (lot 73) reprend les lignes de la facture qu'il annule :
            « celui que ton client a reçu » serait faux pour un document que
            FREEL produit ici pour la première fois. */}
        {reedition.facture.annule !== undefined
          ? <>Avoir établi depuis ton livre des recettes, sur les lignes de la
            facture {reedition.facture.annule.numero} qu’il annule, au signe
            opposé.</>
          : reedition.lignesConservees
            ? <>Document rétabli depuis ton livre des recettes, avec les lignes
              conservées à l’émission&nbsp;: c’est celui que ton client a reçu.</>
            : <>Document rétabli depuis ton livre des recettes. Les montants sont
              ceux qui ont été enregistrés à l’émission&nbsp;; le détail des
              lignes, lui, n’a pas été conservé et tient en une désignation.</>}
      </p>

      <Suspense fallback={<EnAttente />}>
        <Apercu>
          <DocumentFacture etat={etat} brouillon={false} />
        </Apercu>
      </Suspense>
    </>
  );
}
