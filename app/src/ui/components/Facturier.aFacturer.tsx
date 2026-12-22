import { useMemo } from 'react';
import type { ReactNode } from 'react';
import type { BrouillonDeFacture, EcartDeFacturation } from '../../domain/calculs/brouillon';
import { libelleDeLaFacture, lignesDuBrouillon } from '../../domain/calculs/brouillon';
import { decalerMois } from '../../domain/calculs/periode';
import type { Mois } from '../../domain/types';
import { euros, ratio } from '../../domain/types';
import { ajouterRecette } from '../../state/ecritures.recettes';
import { dateDuJour } from '../../state/selecteurs';
import { brouillonEnregistrePour, numeroQuiCouvre } from '../../state/selecteurs.brouillon';
import { brouillonsDeFacture, emetteurDe, numeroSuivant } from '../../state/selecteurs.facture';
import { useFaits } from '../../state/store';
import { sousRouteDuBrouillon, sousRouteDuBrouillonEnregistre } from '../adresseBrouillon';
import { eur, formaterJours, moisLong } from '../format';
import { Info } from './Info';
import { Montant } from './Montant';
import { useToast } from './Toasts';
import styles from './Facturier.parties.module.css';

/**
 * « À facturer » : ce que le mois doit, avant que la facture existe.
 *
 * Rien n'est stocké : le brouillon se recalcule à chaque lecture depuis le
 * planning, celui-là même qui produit le compte rendu et la prévision. Une
 * journée corrigée à l'Activité change la facture dans le même mouvement, parce
 * qu'il n'y a rien à mettre à jour.
 *
 * Émettre est le geste qui ENGAGE : à partir de là, la facture porte un numéro
 * et entre au registre. C'est pourquoi c'est un bouton.
 */
export function AFacturer(
  { mois, onMois: setMois }: { readonly mois: Mois; readonly onMois: (m: Mois) => void }
) {
  const faits = useFaits((e) => e.faits);
  const signaler = useToast();

  /*
   * LE MOIS FACTURÉ EST CELUI DE L'APPLICATION. Le brouillon avait ses propres
   * flèches à côté de celles de la barre du haut : on pouvait regarder mai en
   * haut et la facture de juin en bas, sans que rien ne le signale.
   */
  const brouillons = useMemo(() => brouillonsDeFacture(faits, mois), [faits, mois]);
  // Au mois des brouillons, pas au jour (lot 69 : voir `emetteurDe`).
  const enFranchise = emetteurDe(faits, new Date(), mois).enFranchise;

  // Sans mission, il n'y aura rien à facturer à aucun mois. Avec une mission,
  // un mois vide garde ses flèches : la carte disparaissait avec elles, et il
  // fallait changer d'écran pour revenir au mois d'avant.
  if (faits.missions.length === 0) return null;
  const enCours = (b: BrouillonDeFacture) => brouillonEnregistrePour(faits, b.mois, b.clientNom);

  function emettre(b: BrouillonDeFacture): void {
    // Appelée en franchise seulement : la TVA y est CONNUE — zéro — et ses
    // lignes aussi. Relu dans le magasin, pas dans le rendu : un second clic
    // parti avant que l'écran ne se redessine émettait une deuxième facture
    // numérotée pour le même mois — et le livre ne s'efface pas.
    const couvert = numeroQuiCouvre(useFaits.getState().faits, b.mois, b.cle);
    if (couvert !== null) { signaler(`Ce mois est déjà facturé (${couvert}).`); return; }
    if (brouillonEnregistrePour(useFaits.getState().faits, b.mois, b.clientNom) !== null) {
      signaler('Un brouillon enregistré existe déjà pour ce client : reprends-le plutôt que d’en émettre une seconde.');
      return;
    }
    const suite = numeroSuivant(faits, { emiseLe: dateDuJour(), moisFacture: b.mois });
    if (suite.statut === 'refuse') { signaler(suite.motif); return; }
    ajouterRecette({
      clientNom: b.clientNom,
      libelle: libelleDeLaFacture(b),
      montant: b.total,
      emiseLe: dateDuJour(),
      // Le mois du brouillon : il date le numéro et range la facture sur sa ligne.
      moisFacture: b.mois,
      missionIds: [...new Set(b.lignes.map((l) => l.missionId))],
      encaisseeLe: null,
      modeReglement: null,
      tvaCollectee: euros(0),
      lignes: lignesDuBrouillon(b, ratio(0))
    });
    signaler(`Facture émise pour ${b.clientNom}. Elle porte un numéro et entre au registre.`);
  }

  return (
    <CarteAFacturer
      seul={brouillons.length === 1}
      info={(
        <Info libelle="D’où vient ce montant et pourquoi il bouge">
          Il n’est enregistré nulle part&nbsp;: il se recalcule depuis le
          <strong> planning</strong>, celui-là même qui produit le compte rendu
          d’activité. Corriger une journée à l’Activité corrige la facture dans le
          même mouvement. Les journées valorisées sont celles <em>retenues</em>,
          ajustements compris.
        </Info>
      )}
      navigation={(
        <div className={styles.moisAFacturer}>
          <button type="button" onClick={() => setMois(decalerMois(mois, -1))} aria-label="Mois précédent"><span aria-hidden="true">‹</span></button>
          <span role="status" aria-label="Mois facturé">{moisLong(mois)}</span>
          <button type="button" onClick={() => setMois(decalerMois(mois, 1))} aria-label="Mois suivant"><span aria-hidden="true">›</span></button>
        </div>
      )}
    >
      {brouillons.length === 0 && <li className={styles.duRien}>Rien au planning de {moisLong(mois)}.</li>}
      {brouillons.map((b) => {
        const garde = b.dejaEmise === null ? enCours(b) : null;
        const plusieurs = b.lignes.length > 1;
        return (
          <LigneAFacturer
            key={b.cle}
            montant={eur(b.total)}
            fait={b.dejaEmise !== null}
            nom={b.clientNom}
            precision={plusieurs ? `${formaterJours(b.jours)} j` : `${b.lignes[0]?.libelle ?? ''}, ${formaterJours(b.jours)} j`}
            detail={(
              <>
                {plusieurs && b.lignes.map((l) => (
                  <p key={`${l.missionId}-${l.entiteId}`}>{l.libelle}, {formaterJours(l.jours)} j, <Montant>{eur(l.montant)}</Montant></p>
                ))}
                {/* Le mois déjà facturé reste affiché, marqué : le faire
                    disparaître empêcherait de voir qu'on a facturé douze jours
                    là où le planning en compte quatorze. */}
                {b.dejaEmise !== null && (
                  <p>Facture {b.dejaEmise} déjà émise, <Montant>{eur(b.ecart?.facture ?? euros(0))}</Montant>. <EcartDeFacture ecart={b.ecart} /></p>
                )}
                {garde !== null && (
                  <p>
                    Un brouillon enregistré existe déjà pour {b.clientNom}&nbsp;: «&nbsp;{garde.libelle}&nbsp;»,{' '}
                    <Montant>{eur(garde.montant)}</Montant>. Reprends-le, sinon ce mois serait facturé deux fois.
                  </p>
                )}
              </>
            )}
          >
            {/* EN UN CLIC SEULEMENT QUAND TOUT EST CONNU. En franchise, la TVA
                est nulle et l'émission porte au livre une facture complète
                (lot 18). Hors franchise, le taux se choisit dans l'éditeur. */}
            {garde !== null && (
              <a className={styles.geste} href={`#/facture/${sousRouteDuBrouillonEnregistre(garde.id)}`}>
                Reprendre<span className={styles.horsEcran}> le brouillon</span>
              </a>
            )}
            {b.dejaEmise === null && garde === null && enFranchise && (
              <>
                <a className={styles.autre} href={`#/facture/${sousRouteDuBrouillon(b)}`}>Ajuster avant d’émettre</a>
                <button type="button" className={styles.geste} onClick={() => emettre(b)}>Émettre</button>
              </>
            )}
            {b.dejaEmise === null && garde === null && !enFranchise && (
              <a className={styles.geste} href={`#/facture/${sousRouteDuBrouillon(b)}`}>Rédiger</a>
            )}
          </LigneAFacturer>
        );
      })}
    </CarteAFacturer>
  );
}

/** La carte, commune aux deux façons de facturer : FREEL, ou un autre logiciel. */
export function CarteAFacturer(
  { seul, info, navigation, children }: {
    /** Une seule ligne : au bureau, elle tient sur la rangée du titre. */
    readonly seul: boolean;
    readonly info: ReactNode;
    readonly navigation?: ReactNode;
    readonly children: ReactNode;
  }
) {
  return (
    <section className={styles.aFacturer} aria-labelledby="titre-a-facturer" data-seul={seul ? '' : undefined}>
      <header>
        <h2 id="titre-a-facturer">À facturer {info}</h2>
        {navigation}
      </header>
      <ul>{children}</ul>
    </section>
  );
}

export function LigneAFacturer(
  { montant, fait = false, nom, precision, detail, children }: {
    readonly montant: string;
    /** Déjà facturé : le montant s'efface, il n'y a plus rien à réclamer. */
    readonly fait?: boolean;
    readonly nom: string;
    readonly precision: string;
    readonly detail?: ReactNode;
    /** Les gestes. */
    readonly children?: ReactNode;
  }
) {
  return (
    <li>
      <span className={`${styles.duMontant} ${fait ? styles.duFait : ''}`}><Montant>{montant}</Montant> <small>HT</small></span>
      <span className={styles.duQui}><span>{nom}</span><span>, {precision}</span></span>
      <span className={styles.duGestes}>{children}</span>
      <div className={styles.duDetail}>{detail}</div>
    </li>
  );
}

/**
 * De combien la facture émise et le planning divergent.
 *
 * Le SIGNE porte le conseil, parce que les deux sens n'appellent pas le même
 * geste : facturé en moins, c'est du travail fait qui se perd à la clôture et
 * une facture complémentaire à émettre ; facturé en plus, c'est le client qui
 * contestera, et c'est un avoir. L'égalité se dit AUSSI : l'absence de message
 * ne se distingue pas d'un calcul qui n'a pas tourné.
 */
function EcartDeFacture({ ecart }: { readonly ecart: EcartDeFacturation | null }) {
  if (ecart === null) return null;
  if (ecart.montant === 0) return <span role="status">Le planning et la facture disent la même chose.</span>;
  return (
    <span className={styles.attente} role="status">
      <strong><Montant>{eur(euros(Math.abs(ecart.montant)))}</Montant></strong>
      {ecart.montant < 0
        ? ' de travail au planning n’ont pas été facturés. Une facture complémentaire les rattrape ; sans elle, ils se perdent à la clôture.'
        : ' ont été facturés en plus de ce que le planning porte. C’est le client qui le remarquera : un avoir corrige.'}
    </span>
  );
}
