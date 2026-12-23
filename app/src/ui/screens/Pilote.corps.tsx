import { Suspense, lazy, useCallback, useMemo, useState } from 'react';
import type { SujetATraiter } from '../../domain/calculs/aTraiter';
import { dateDuJour } from '../../state/selecteurs';
import type { Faits } from '../../state/schema';
import { compteEnAttente } from '../../state/selecteurs.demarrage';
import { beneficeNetDeLAnnee } from '../../state/selecteurs.analyse';
import { plafondDeLAnnee } from '../../state/selecteurs.tresorerie';
import { useFaits } from '../../state/store';
import { useTelephone } from '../useTelephone';
import { CarteCompte, EtatDuCompte, douzeMois } from './Pilote.compte';
import { AFaire } from './Pilote.decisions';
import { CarteFactureRecue } from './Pilote.factureRecue';
import { type CleVolet, Etat, Eur, type Ouvrir, Porte } from './Pilote.pieces';
import { CarteSemaine, semaineEnBref } from './Pilote.semaine';
import st from './Pilote.corps.module.css';
import p from './Pilote.pieces.module.css';

/** Ce qui s'ouvre au clic : un détail à la fois, téléchargé au premier. */
const Volet = lazy(() => import('./Pilote.volets').then((m) => ({ default: m.VoletDuPilote })));

// À la demande : un dossier d'avant le démarrage guidé n'en télécharge rien.
const CarteARenseigner = lazy(() => import('./Pilote.demarrage').then((m) => ({ default: m.CarteARenseigner })));
const AttenteDuCompte = lazy(() => import('./Pilote.demarrage').then((m) => ({ default: m.AttenteDuCompte })));

/** La dernière carte du bureau. Le téléphone n'en montre qu'une ligne : dans le même lot, il la téléchargeait pour rien. */
const CarteAnnee = lazy(() => import('./Pilote.annee').then((m) => ({ default: m.CarteAnnee })));

/** Le bénéfice de l'année à ce jour, pour la ligne du téléphone : le même que la carte. */
function beneficeDeLAnnee(faits: Faits): { readonly montant: number; readonly apresImpot: boolean } | null {
  const b = beneficeNetDeLAnnee(faits, new Date().getFullYear());
  return b.statut === 'refuse' ? null
    : { montant: b.valeur.composition.benefice, apresImpot: b.valeur.composition.impot !== null };
}

/**
 * La page du Pilote (décision 43, planche `pilote-un-montant.html`).
 *
 * Au bureau : le montant à te verser puis le compte, à côté de ce qui est à
 * faire et de la semaine ; l'année dessous. Au téléphone, un seul écran : « c'est trop
 * long comme page » (propriétaire, 22/12, devant 2 240 px). Le montant, les deux
 * lignes les plus urgentes, puis une ligne par sujet — les mêmes cartes qu'au
 * bureau s'ouvrent au clic, rien n'est retiré.
 */
export function CorpsDuPilote({ sujets, onNombre }: {
  readonly sujets: readonly SujetATraiter[] | null;
  readonly onNombre: (nombre: number | null) => void;
}) {
  const aujourdhui = dateDuJour();
  const telephone = useTelephone();
  /* Une pile : au téléphone, « Ton compte » ouvre l'impôt, et l'on revient à lui. */
  const [pile, setPile] = useState<readonly CleVolet[]>([]);
  const ouvrir = useCallback<Ouvrir>((cle) => setPile((a) => [...a, cle]), []);
  const fermer = useCallback(() => setPile([]), []);
  const revenir = useCallback(() => setPile((a) => a.slice(0, -1)), []);
  const cle = pile[pile.length - 1];
  const commence = useFaits((e) => (e.faits.aRenseigner ?? []).length > 0);
  const enAttente = useFaits((e) => compteEnAttente(e.faits));
  // Rien d'encaissé ici non plus : « Ton année, 0 € » répondrait à la question qu'on vient de poser.
  const anneeEnAttente = useFaits((e) => compteEnAttente(e.faits) && e.faits.recettes.every((r) => r.encaisseeLe === null));
  return (
    <>
      <div className={st.corps}>
        {commence && <Suspense fallback={null}><CarteARenseigner /></Suspense>}
        {telephone ? (
          <>
            <CarteFactureRecue aujourdhui={aujourdhui} onOuvrir={ouvrir} />
            <AFaire sujets={sujets} aujourdhui={aujourdhui} onOuvrir={ouvrir} onNombre={onNombre} />
            {enAttente && <Suspense fallback={null}><AttenteDuCompte annee={anneeEnAttente} /></Suspense>}
            <EnTroisLignes onOuvrir={ouvrir} enAttente={enAttente} anneeEnAttente={anneeEnAttente} />
          </>
        ) : (
          <>
            {/* Deux colonnes qui descendent chacune à son rythme : rangées par lignes, une carte
                courte laissait un trou à côté d'une longue. */}
            <div className={st.colonne}>
              <CarteFactureRecue aujourdhui={aujourdhui} onOuvrir={ouvrir} />
              {enAttente ? <Suspense fallback={null}><AttenteDuCompte annee={anneeEnAttente} /></Suspense> : <CarteCompte aujourdhui={aujourdhui} onOuvrir={ouvrir} />}
            </div>
            <div className={st.colonne}>
              <AFaire sujets={sujets} aujourdhui={aujourdhui} onOuvrir={ouvrir} onNombre={onNombre} />
              <CarteSemaine aujourdhui={aujourdhui} onOuvrir={ouvrir} />
            </div>
            {!anneeEnAttente && <Suspense fallback={<div className={st.placeAnnee} />}><CarteAnnee onOuvrir={ouvrir} /></Suspense>}
          </>
        )}
      </div>
      {cle !== undefined && (
        <Suspense fallback={null}>
          <Volet cle={cle} depuis={pile[pile.length - 2] ?? null} sujets={sujets}
            onOuvrir={ouvrir} onRevenir={revenir} onFermer={fermer} />
        </Suspense>
      )}
    </>
  );
}

function EnTroisLignes({ onOuvrir, enAttente, anneeEnAttente }: {
  readonly onOuvrir: Ouvrir; readonly enAttente: boolean; readonly anneeEnAttente: boolean;
}) {
  const faits = useFaits((e) => e.faits);
  const t = useMemo(() => douzeMois(faits), [faits]);
  const semaine = useMemo(() => semaineEnBref(faits, dateDuJour()), [faits]);
  const benefice = useMemo(() => beneficeDeLAnnee(faits), [faits]);
  /* Le sujet du plafond n'est plus dans « À faire » : son alerte se lit ici. La
     prévision seule, comme la carte du bureau : le sujet, lui, se lève à 85 % de
     l'encaissé, et le téléphone disait « seuil de CA proche » quand le bureau
     disait « pas de dépassement prévu ». */
  const plafond = useMemo(() => plafondDeLAnnee(faits), [faits]);
  const v = plafond.statut === 'refuse' ? null : plafond.valeur;
  const seuil = v === null ? null : v.encaisse > v.plafond ? <Etat ton="mauvais">seuil de CA dépassé</Etat>
    : v.projete > v.plafond ? <Etat ton="mauvais">dépassement du seuil prévu</Etat>
      : v.alerte === 'annee_precedente' ? <Etat ton="attention">seuil déjà dépassé en {v.annee - 1}</Etat>
        : <Etat ton="bon">sous le seuil de CA</Etat>;
  return (
    <section className={`${p.carte} ${p.serree}`} aria-label="Compte, semaine et année">
      {!enAttente && <Porte nom="Ton compte" note={<>trésorerie nette · <EtatDuCompte t={t} /></>} valeur={<Eur m={t.tresorerie.dispo} />} onOuvrir={() => onOuvrir('compte')} />}
      <Porte nom={semaine.titre} note={semaine.note} valeur={semaine.valeur} onOuvrir={() => onOuvrir('semaine')} />
      {!anneeEnAttente && <Porte nom="Ton année" valeur={benefice === null ? '—' : <Eur m={benefice.montant} />} onOuvrir={() => onOuvrir('annee')}
        note={(
          <>
            {benefice === null ? 'aucune activité' : benefice.apresImpot ? 'bénéfice après impôt' : 'bénéfice avant impôt'}
            {benefice !== null && seuil !== null && <> · {seuil}</>}
          </>
        )} />}
    </section>
  );
}
