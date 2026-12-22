import { useMemo } from 'react';
import type { DateISO, Mois } from '../../domain/types';
import { decalerMois } from '../../domain/calculs/periode';
import type { Faits } from '../../state/schema';
import { facturesAEncaisser } from '../../state/selecteurs.aEncaisser';
import { clotureDuMois } from '../../state/selecteurs.cloture';
import { recuDe } from '../../state/selecteurs.rapprochement';
import { type JourDeLaSemaine, semaineDuPilote } from '../../state/selecteurs.semaine';
import { useFaits } from '../../state/store';
import { sousRouteDuCompteRendu } from '../adressePlanning';
import { formaterJours } from '../format';
import { moisSeul } from './Tresorerie.lecture';
import { Eur, Lien, type Ouvrir, Porte, Titre, deMois, leJour } from './Pilote.pieces';
import st from './Pilote.corps.module.css';
import p from './Pilote.pieces.module.css';

/**
 * « Cette semaine » : où tu travailles, ce qui doit arriver, et le mois à
 * clôturer quand c'est le moment.
 */
const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const JOURS_LONGS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const LIEU: Record<string, string> = { teletravail: 'télétravail', sur_site: 'site' };
const rangDuJour = (d: DateISO): number => new Date(`${d}T12:00:00`).getDay();

/** Du 25 à la fin du mois, le mois en cours ; du 1ᵉʳ au 5, celui qui vient de finir ; `null` sinon. */
export function moisACloturer(aujourdhui: DateISO): Mois | null {
  const jour = Number(aujourdhui.slice(8, 10));
  const courant = aujourdhui.slice(0, 7) as Mois;
  if (jour >= 25) return courant;
  return jour <= 5 ? decalerMois(courant, -1) : null;
}

/** Pourquoi un jour est vide : un férié n'est pas un jour libre, et une demi-journée posée laisse l'autre. */
const motDuJourVide = (j: JourDeLaSemaine): string => (j.ferie ? 'férié' : j.conge >= 1 ? 'congé' : j.conge > 0 ? 'congé ½ j' : 'libre');

/** La semaine en une ligne, pour le téléphone : « Client Final · vendredi libre », « 4 jours ». */
export function semaineEnBref(faits: Faits, aujourdhui: DateISO): { readonly titre: string; readonly note: string; readonly valeur: string } {
  const s = semaineDuPilote(faits, aujourdhui);
  const jours = s.jours.reduce((t, j) => t + j.travail.reduce((q, x) => q + x.quotite, 0), 0);
  const clients = [...new Set(s.jours.flatMap((j) => j.travail.map((x) => x.client)))];
  const vides = s.jours.filter((j) => j.travail.length === 0);
  const vide = vides.length === 1 && vides[0] !== undefined
    ? `${JOURS_LONGS[rangDuJour(vides[0].date)] ?? ''} ${motDuJourVide(vides[0])}` : null;
  return {
    titre: s.lundi > aujourdhui ? 'La semaine prochaine' : 'Cette semaine',
    note: clients.length === 0 ? 'aucune journée posée'
      : [clients.length > 2 ? `${clients.length} clients` : clients.join(', '), vide].filter((x) => x !== null).join(' · '),
    valeur: `${formaterJours(jours)} jour${jours >= 2 ? 's' : ''}`
  };
}

export function CarteSemaine({ aujourdhui, onOuvrir, nue = false }: {
  readonly aujourdhui: DateISO; readonly onOuvrir: Ouvrir; readonly nue?: boolean;
}) {
  const faits = useFaits((e) => e.faits);
  const semaine = useMemo(() => semaineDuPilote(faits, aujourdhui), [faits, aujourdhui]);
  // Une teinte par client, dans l'ordre d'apparition de la semaine.
  const teintes = useMemo(() => new Map([...new Set(semaine.jours.flatMap((j) => j.travail.map((t) => t.client)))]
    .map((c, i) => [c, [st.k1, st.k2, st.k3][i % 3]] as const)), [semaine]);
  const cloture = moisACloturer(aujourdhui);
  /* Du 1ᵉʳ au 5, le compte rendu à remettre est celui du mois qui vient de finir. */
  const mois = cloture ?? aujourdhui.slice(0, 7) as Mois;
  return (
    <section className={nue ? p.nue : p.carte} aria-labelledby="cette-semaine">
      <Titre id="cette-semaine" lien={<Lien href="#/activite">Planning</Lien>}>
        {semaine.lundi > aujourdhui ? 'La semaine prochaine' : 'Cette semaine'}
      </Titre>
      <ol className={st.semaine}>
        {semaine.jours.map((j) => <Jour key={j.date} jour={j} teintes={teintes} />)}
      </ol>
      <a className={`${st.secondaire} ${st.pleine}`} href={`#/activite/${sousRouteDuCompteRendu(mois)}`}>Générer le CRA {deMois(moisSeul(mois))}</a>
      <ProchainPaiement faits={faits} aujourdhui={aujourdhui} onOuvrir={onOuvrir} />
      {cloture !== null && <LigneCloture faits={faits} mois={cloture} aujourdhui={aujourdhui} onOuvrir={onOuvrir} />}
    </section>
  );
}

function Jour({ jour, teintes }: { readonly jour: JourDeLaSemaine; readonly teintes: ReadonlyMap<string, string | undefined> }) {
  return (
    <li className={jour.aujourdhui ? st.aujourdhui : jour.passe ? st.passe : undefined}
      {...(jour.aujourdhui ? { 'aria-current': 'date' as const } : {})}>
      <span className={st.jour}>{JOURS[rangDuJour(jour.date)]} {Number(jour.date.slice(8, 10))}</span>
      {jour.travail.map((t) => (
        <span key={t.client} className={`${st.place} ${teintes.get(t.client) ?? ''}`} title={t.client}>
          <b>{t.client}</b>
          {(t.quotite < 1 || LIEU[t.lieu ?? ''] !== undefined) && <small>{t.quotite < 1 ? '½ j' : LIEU[t.lieu ?? '']}</small>}
        </span>
      ))}
      {jour.travail.length === 0 && <span className={`${st.place} ${st.vide}`}>{motDuJourVide(jour)}</span>}
      {jour.travail.length > 0 && jour.conge > 0 && <span className={`${st.place} ${st.vide}`}>congé ½ j</span>}
    </li>
  );
}

/**
 * Le prochain paiement, TVA comprise : c'est ce qui arrivera sur le compte. Une
 * facture en retard n'a plus de date à annoncer ; « À faire » la réclame.
 */
function ProchainPaiement({ faits, aujourdhui, onOuvrir }: {
  readonly faits: Faits; readonly aujourdhui: DateISO; readonly onOuvrir: Ouvrir;
}) {
  const factures = useMemo(() => facturesAEncaisser(faits, aujourdhui), [faits, aujourdhui]);
  const prochaine = factures.find((f) => f.statut !== 'en_retard' && f.echeanceLe !== null);
  if (prochaine !== undefined && prochaine.echeanceLe !== null) {
    return <Porte nom="Prochain paiement attendu" note={`${prochaine.recette.clientNom}, le ${leJour(prochaine.echeanceLe, aujourdhui)}`}
      valeur={<Eur m={recuDe(prochaine.recette)} />} onOuvrir={() => onOuvrir('paiements')} />;
  }
  const n = factures.length;
  if (n === 0) return <Porte nom="Prochain paiement attendu" note="toutes tes factures sont réglées" valeur="aucun" href="#/factures" />;
  return <Porte nom="Paiements en retard" note={`${n} facture${n > 1 ? 's' : ''}`}
    valeur={<Eur m={factures.reduce((t, f) => t + recuDe(f.recette), 0)} />} onOuvrir={() => onOuvrir('paiements')} />;
}

function LigneCloture({ faits, mois, aujourdhui, onOuvrir }: {
  readonly faits: Faits; readonly mois: Mois; readonly aujourdhui: DateISO; readonly onOuvrir: Ouvrir;
}) {
  const c = useMemo(() => clotureDuMois(faits, mois, aujourdhui), [faits, mois, aujourdhui]);
  return (
    <Porte nom={`Clôturer ${moisSeul(mois)}`} note="du 25 au 5 du mois suivant"
      onOuvrir={() => onOuvrir('cloture')}
      valeur={(
        <>
          <span className={st.points} aria-hidden="true">
            {[0, 1, 2, 3].map((i) => <i key={i} className={i < c.faites ? st.fait : undefined} />)}
          </span>
          {c.faites} sur 4
        </>
      )} />
  );
}
