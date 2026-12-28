import { type ReactNode, useId, useMemo, useRef, useState } from 'react';
import { useFaits } from '../../state/store';
import { dateDuJour, moisCourant, vlAu } from '../../state/selecteurs';
import { encoursParAnciennete } from '../../state/selecteurs.analyse';
import { etatProjection } from '../../state/selecteurs.argent';
import { versementsConnus } from '../../state/selecteurs.flux';
import { type FluxDuMois, type Natures, fluxParExercice, fluxParNature } from '../../state/selecteurs.natures';
import { facturesSuivies } from '../../state/selecteurs.suivi';
import { capaciteParMois } from '../../state/selecteurs.performance';
import { type Bornes, type Periode, moisDessines } from '../../state/selecteurs.periode';
import { verseConnuAuMois } from '../../state/selecteurs.remuneration';
import { type MoisDeTresorerie, aujourdhuiDeTresorerie, tresorerieDeLAnnee } from '../../state/selecteurs.tresorerie';
import type { Faits } from '../../state/schema';
import type { CapaciteDuMois } from '../../domain/calculs/capaciteVersement';
import { type Moyenne, moyennesDeRemuneration } from '../../domain/calculs/capaciteVersement.moyennes';
import { joursEntre } from '../../domain/dates';
import { type Mois, type Resolution, euros } from '../../domain/types';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import { useConfidentialite } from '../useConfidentialite';
import { useLargeur } from '../useLargeur';
import { MOIS_COURTS, MOIS_LETTRES, rangDuMois } from './Activite.missions.titre';
import { deMois, moisSeul, signe } from './Activite.analyse.lecture';
import { ChoixDuCumul, HACHURE, Hachures, Legende, type Ouvrir, Phrase, Titre, enK } from './Activite.analyse.pieces';
import { GrapheDesFlux, NATURES } from './Activite.analyse.flux';
import st from './Activite.analyse.module.css';
import o from './Activite.analyse.onglets.module.css';

/**
 * Le deuxième onglet : ce que chaque mois te laissait, ce que tu t'en es
 * versé, et ce qui entre et sort du compte (planche
 * `analyse-trois-sections.html`).
 */

/** Les années que touche la période, à charger une fois pour les deux graphes. */
const anneesDe = (b: Bornes): readonly number[] => {
  const du = Number(b.du.slice(0, 4));
  return Array.from({ length: Number(b.au.slice(0, 4)) - du + 1 }, (_, i) => du + i);
};

/** Les mois de trésorerie de la période, mois à venir compris. */
export function tresorerieDeLaPeriode(faits: Faits, periode: Periode, maintenant: Date): readonly MoisDeTresorerie[] {
  const b = moisDessines(faits, periode, maintenant);
  if (b === null) return [];
  return anneesDe(b).flatMap((a) => tresorerieDeLAnnee(faits, a, maintenant)).filter((m) => m.mois >= b.du && m.mois <= b.au);
}

export function OngletVersements({ periode, telephone, onOuvrir }: {
  readonly periode: Periode; readonly telephone: boolean; readonly onOuvrir: Ouvrir;
}) {
  const faits = useFaits((e) => e.faits);
  const maintenant = useMemo(() => new Date(), []);
  const mois = useMemo(() => tresorerieDeLaPeriode(faits, periode, maintenant), [faits, periode, maintenant]);
  const parAn = periode.pas === 'creation';
  const flux = useMemo(() => {
    const f = fluxParNature(mois);
    return parAn ? fluxParExercice(f) : f;
  }, [mois, parAn]);
  const m0 = moisCourant(maintenant);
  // Le disponible d'aujourd'hui, ou celui de la fin d'une période close.
  const close = mois.length > 0 && (mois[mois.length - 1]?.mois ?? m0) < m0;
  const disponible = useMemo(
    () => (close ? mois[mois.length - 1]?.disponible ?? null : aujourdhuiDeTresorerie(faits, maintenant).disponible),
    [close, mois, faits, maintenant]
  );

  const encours = useMemo(() => encoursParAnciennete(faits, maintenant), [faits, maintenant]);
  const duTotal = encours.reduce((t, x) => t + x.montant, 0);
  const enRetard = encours.filter((t) => t.anciennete !== 'non_echue').reduce((t, x) => t + x.nombre, 0);
  /* « Rien en retard » ne disait pas pour combien de temps (propriétaire, 28/12). */
  const prochaine = useMemo(() => {
    const jours = facturesSuivies(faits, maintenant)
      .flatMap((f) => ((f.statut === 'emise' || f.statut === 'envoyee') && f.echeanceLe !== null ? [joursEntre(dateDuJour(maintenant), f.echeanceLe)] : []));
    return jours.length === 0 ? null : Math.min(...jours);
  }, [faits, maintenant]);
  const aClasser = flux.reduce((t, f) => ({ nombre: t.nombre + f.aClasser.nombre, montant: t.montant + f.aClasser.montant }), { nombre: 0, montant: 0 });
  const dernierAClasser = [...mois].reverse().find((m) => fluxParNature([m]).some((f) => f.aClasser.nombre > 0))?.mois;

  return (<>
    <div className={`${st.rangee} ${o.moities}`}>
      <CarteVersable periode={periode} telephone={telephone} maintenant={maintenant} onOuvrir={onOuvrir} />
      <CarteDeBalance flux={flux} parAn={parAn} moisCourant={m0} telephone={telephone} onOuvrir={onOuvrir} />
    </div>
    <ul className={o.tuiles} aria-label="Ton compte">
      <Tuile
        nom="Trésorerie nette" valeur={disponible === null ? '—' : <Montant>{eur(disponible)}</Montant>}
        note={close ? `fin ${moisSeul(mois[mois.length - 1]?.mois ?? m0)}` : 'et dans les mois à venir'} onOuvrir={() => onOuvrir('dispo')}
      />
      {/* Retirée d'abord comme une redite de Factures : elle est la seule, à
          l'écran, à ranger ce qu'on te doit par ancienneté du retard. */}
      <Tuile
        nom="À encaisser, HT" valeur={<Montant>{eur(duTotal)}</Montant>}
        note={enRetard > 0 ? <b className={o.mauvais}>▲ {enRetard > 1 ? `${enRetard} factures en retard` : 'Une facture en retard'}</b>
          : duTotal <= 0 ? 'tout est payé'
            : <><b className={o.calme}>● Rien en retard</b>{prochaine === null ? '' : `, échéance ${prochaine <= 0 ? 'aujourd’hui' : prochaine === 1 ? 'demain' : `dans ${prochaine} jours`}`}</>}
        onOuvrir={() => onOuvrir('encaisser')}
      />
      {dernierAClasser !== undefined && (
        <Tuile
          nom="Relevé à classer" valeur={`${aClasser.nombre} ligne${aClasser.nombre > 1 ? 's' : ''}`}
          note={<><b className={o.attention}>◇ Répondre</b>, <Montant>{eur(aClasser.montant)}</Montant> hors de la balance</>}
          onOuvrir={() => onOuvrir('versements', dernierAClasser)}
        />
      )}
    </ul>
  </>);
}

/**
 * Un nom, son montant juste dessous, son état : une carte entière à toucher.
 * Le bandeau écartait le montant de son nom et rien ne disait qu'il s'ouvrait
 * (propriétaire, 28/12).
 */
function Tuile({ nom, valeur, note, onOuvrir }: { readonly nom: string; readonly valeur: ReactNode; readonly note: ReactNode; readonly onOuvrir: () => void }) {
  return (
    <li>
      <button type="button" className={o.tuile} aria-haspopup="dialog" onClick={onOuvrir}>
        <span>{nom}</span>{' '}<strong>{valeur}</strong>{' '}<small>{note}</small>
        <i className={o.chevron} aria-hidden="true">›</i>
      </button>
    </li>
  );
}

/** Le graphe des entrées et des sorties, et le mois touché ligne par ligne : la somme des lignes est la balance. */
function CarteDeBalance(
  { flux, parAn, moisCourant: m0, telephone, onOuvrir }: {
    readonly flux: readonly FluxDuMois[]; readonly parAn: boolean; readonly moisCourant: Mois;
    readonly telephone: boolean; readonly onOuvrir: Ouvrir;
  }
) {
  const [cumule, setCumule] = useState(false);
  const [touche, setTouche] = useState<Mois | null>(null);
  const finis = flux.filter((f) => f.balance !== null && (parAn || f.mois < m0));
  const defaut = finis[finis.length - 1] ?? flux.find((f) => f.balance !== null);
  const f = flux.find((x) => x.mois === touche) ?? defaut;
  const nom = (m: Mois): string => (parAn ? m.slice(0, 4) : moisSeul(m));
  const prevu = flux.some((x) => x.attendu !== null);
  return (
    <section className={`${st.carte} ${o.flux}`} aria-labelledby="an-flux">
      <div className={o.teteFlux}>
        <Titre
          id="an-flux" libelleInfo="Comprendre la balance"
          info={<>
            <Phrase><b>Balance</b>&nbsp;: tout ce qui entre moins tout ce qui sort dans le mois, versements et TVA compris. Sous zéro, le compte a baissé.</Phrase>
            <Phrase><b>TTC</b>&nbsp;: ce qui passe sur ton compte, TVA comprise. Ton chiffre d’affaires, lui, se compte hors taxes&nbsp;: c’est lui que regardent l’URSSAF, l’impôt et le seuil du régime micro.</Phrase>
            <Phrase><b>Cumulé</b>&nbsp;: la somme des mois de la période. Ton solde y ajoute ce que tu avais déjà avant.</Phrase>
            <Phrase><b>À classer</b>&nbsp;: des lignes de ton relevé pas encore nommées. La balance les laisse dehors, elles peuvent doubler une échéance déjà comptée.</Phrase>
          </>}
        >Ce qui entre et ce qui sort, en k€ TTC</Titre>
        {flux.length > 1 && <ChoixDuCumul cumule={cumule} onCumule={setCumule} libelle="Balance" />}
      </div>
      {f === undefined ? <p className={st.indication}>Rien n’est encore arrivé sur cette période.</p> : (<>
        <Legende series={[
          { nom: 'entré, TTC', fond: 'var(--green-lite)' }, { nom: 'versé sur ton compte perso', fond: 'var(--bar-soft)' }, { nom: 'charges', fond: 'var(--c-urssaf)' },
          { nom: 'balance', fond: 'var(--text)', trait: true }, ...(prevu ? [{ nom: 'attendu', fond: 'var(--green-deep)' }] : [])
        ]} />
        <GrapheDesFlux flux={flux} cumule={cumule} parAn={parAn} moisCourant={m0} telephone={telephone} choisi={cumule ? null : f.mois}
          onMois={(m) => { setTouche(m); setCumule(false); }} />
        <div className={o.detail} aria-live="polite">
          {cumule && finis.length > 0
            ? <Lignes titre={`Depuis ${nom(finis[0]?.mois ?? m0)}`} n={finis.flatMap((x) => (x.arrive === null ? [] : [x.arrive]))}
              balance={finis.reduce((t, x) => t + (x.balance ?? 0), 0)} />
            : (<>
              {f.arrive !== null && <Lignes titre={majuscule(nom(f.mois)) + (f.attendu !== null ? ', à ce jour' : '')} n={[f.arrive]} balance={f.balance} />}
              {f.attendu !== null && <Lignes titre={f.arrive === null ? `${majuscule(nom(f.mois))}, attendu` : 'Encore attendu'} n={[f.attendu]} balance={null} prevu />}
              {!parAn && f.mois <= m0 && (
                <button type="button" className={st.plus} aria-haspopup="dialog" onClick={() => onOuvrir('versements', f.mois)}>
                  Tes versements {deMois(moisSeul(f.mois))}
                </button>
              )}
            </>)}
        </div>
      </>)}
    </section>
  );
}

const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** L'entrée d'abord, puis les sorties de la plus grande à la plus petite (règle du propriétaire, 22/12). */
function Lignes({ titre, n, balance, prevu = false }: {
  readonly titre: string; readonly n: readonly Natures[]; readonly balance: number | null; readonly prevu?: boolean;
}) {
  const de = (cle: keyof Natures): number => n.reduce((t, x) => t + x[cle], 0);
  // À l'euro lu, pour que les deux parts refassent le total écrit au-dessus.
  const [entre, tva] = [Math.round(de('entrees')), Math.round(de('tvaRecue'))];
  const sorties = NATURES.map((s) => ({ ...s, montant: de(s.cle) })).filter((s) => s.montant > 0).sort((a, b) => b.montant - a.montant);
  return (
    <dl>
      <div className={o.detailTitre}>
        <dt>{titre}</dt>
        <dd className={balance === null ? undefined : balance < 0 ? o.mauvais : o.bon}>
          {balance !== null && <><span className={st.horsEcran}>balance </span><Montant>{signe(balance)}</Montant></>}
        </dd>
      </div>
      <div><dt><i className={st.point} style={{ background: 'var(--green-lite)' }} aria-hidden="true" />{prevu ? 'À recevoir, TTC' : 'Entré, TTC'}
        {/* Le total entré n'est pas le CA : 76 224 € lus ici passaient pour lui, à côté de 79 680 € au simulateur (28/12). */}
        {de('entrees') > 0 && <small className={o.partHt}>
          {tva > 0 ? <>dont <Montant>{eur(entre - tva)}</Montant> de CA HT {prevu ? 'attendu' : 'encaissé'} et <Montant>{eur(tva)}</Montant> de TVA</>
            : <>ton CA {prevu ? 'attendu' : 'encaissé'}, sans TVA</>}
        </small>}</dt><dd><Montant>{signe(de('entrees'))}</Montant></dd></div>
      {sorties.map((s) => (
        <div key={s.cle}><dt><i className={st.point} style={{ background: s.fond }} aria-hidden="true" />{s.nom}</dt><dd><Montant>{signe(-s.montant)}</Montant></dd></div>
      ))}
    </dl>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   Versable et versé
   ───────────────────────────────────────────────────────────────────────── */

export interface ColonneVersable { readonly mois: Mois; readonly c: Resolution<CapaciteDuMois> }

/** La capacité de chaque mois de la période, dans l'ordre. */
export function colonnesVersables(faits: Faits, periode: Periode, maintenant: Date): readonly ColonneVersable[] {
  const b = moisDessines(faits, periode, maintenant);
  if (b === null) return [];
  const projection = etatProjection(faits, maintenant);
  return anneesDe(b).flatMap((a) => capaciteParMois(faits, maintenant, projection, a)
    .map((c, i) => ({ mois: `${a}-${String(i + 1).padStart(2, '0')}` as Mois, c })))
    .filter((x) => x.mois >= b.du && x.mois <= b.au);
}

interface Barre {
  readonly mois: Mois;
  /** `null` : le mois s'abstient, et `motif` dit pourquoi. */
  readonly versable: number | null;
  readonly motif: string | null;
  readonly verse: number | null;
  readonly futur: boolean;
}

function barresDe(colonnes: readonly ColonneVersable[], parAn: boolean): readonly Barre[] {
  const parMois = colonnes.map(({ mois, c }): Barre => (c.statut === 'refuse'
    ? { mois, versable: null, motif: c.motif, verse: null, futur: false }
    : { mois, versable: c.valeur.capacite, motif: null, verse: c.valeur.verse, futur: c.valeur.nature === 'projete' }));
  if (!parAn) return parMois;
  // Depuis la création, une barre par exercice, sur ses mois vécus.
  const annees = new Map<string, Barre>();
  for (const b of parMois.filter((x) => x.versable !== null && !x.futur)) {
    const a = b.mois.slice(0, 4);
    const x = annees.get(a);
    annees.set(a, {
      ...b, mois: `${a}-01` as Mois,
      versable: euros((x?.versable ?? 0) + (b.versable ?? 0)), verse: euros((x?.verse ?? 0) + (b.verse ?? 0))
    });
  }
  return [...annees.values()];
}

/**
 * Ce que chaque mois permettait de te verser, et ce que tu t'es versé.
 *
 * Le versé se lit DANS la barre du versable (leçon du handoff, `CLAUDE.md`) ;
 * ce qui la dépasse est hachuré en rouge, et l'excès s'écrit au-dessus,
 * « +0,5 » : le versable du mois y passait pour la hauteur de la barre.
 *
 * Les deux moyennes traversent les mois finis (propriétaire, 28/12) : un mois se
 * situe d'un regard au-dessus ou en dessous.
 */
function CarteVersable({ periode, telephone, maintenant, onOuvrir }: {
  readonly periode: Periode; readonly telephone: boolean; readonly maintenant: Date; readonly onOuvrir: Ouvrir;
}) {
  const faits = useFaits((e) => e.faits);
  const m0 = moisCourant(maintenant);
  const parAn = periode.pas === 'creation';
  const colonnes = useMemo(() => colonnesVersables(faits, periode, maintenant), [faits, periode, maintenant]);
  const barres = useMemo(() => barresDe(colonnes, parAn), [colonnes, parAn]);
  const moyennes = useMemo(() => moyennesDeRemuneration(colonnes, m0, (m) => verseConnuAuMois(faits, m)), [colonnes, m0, faits]);
  const connu = versementsConnus(faits);
  const { capacite, verse } = moyennes;
  const memesMois = capacite.valeur !== null && verse.valeur !== null && capacite.mois === verse.mois;
  // L'écart des deux nombres LUS, à l'euro.
  const laisse = capacite.valeur === null || verse.valeur === null || !memesMois ? null : Math.round(capacite.valeur) - Math.round(verse.valeur);
  const sansImpot = colonnes.some(({ c }) => c.statut !== 'refuse' && c.valeur.impot === null);
  // Au versement libératoire, aucune année projetée n'entre dans le calcul : le « i » ne doit pas la citer.
  const liberatoire = colonnes.length > 0 && colonnes.every(({ mois }) => vlAu(faits, mois));
  return (
    <section className={st.carte} aria-labelledby="an-versable">
      <Titre
        id="an-versable" libelleInfo="Comprendre le versable"
        info={<>
          <Phrase><b>Versable</b>&nbsp;: ce que tu encaisses dans le mois hors taxes, moins les cotisations, la CFP{sansImpot ? '' : ', l’impôt'}, tes dépenses et la CFE.</Phrase>
          {liberatoire && <Phrase><b>Impôt</b>&nbsp;: ton versement libératoire, un taux fixe sur ce que tu encaisses, payé avec tes cotisations.</Phrase>}
          {!sansImpot && !liberatoire && <Phrase><b>Impôt</b>&nbsp;: celui de ton année projetée au simulateur, réparti sur ce que tu encaisses. Ce que tu as déjà payé pour l’année se retire de ton dû.</Phrase>}
          <Phrase><b>Moyennes</b>&nbsp;: les mois finis seulement&nbsp;; le versé, sur les mois que ton relevé ou tes saisies couvrent.{(periode.pas === 'trimestre' || periode.pas === 'mois')
            && ' La CFE compte ici au mois où elle est due ; « Ce qu’il te reste » la répartit sur l’année, d’où un petit écart entre les deux.'}</Phrase>
          {!parAn && <Phrase>Touche un mois pour voir son calcul, ses versements, en ajouter un ou classer ton relevé.</Phrase>}
        </>}
      >Ce que tu pouvais te verser, en k€</Titre>
      <dl className={o.trio}>
        <LigneMoyenne nom={`Versable${sansImpot ? ' avant impôt' : ''}, en moyenne`} trait={o.traitVersable} moyenne={capacite} />
        <LigneMoyenne
          nom="Versé, en moyenne" trait={o.traitVerse} moyenne={verse} classe={o.bon}
          // Deux moyennes sur des mois différents ne se comparent pas sans le dire.
          base={memesMois || verse.valeur === null || capacite.valeur === null ? null : `sur ${verse.mois} mois connu${verse.mois > 1 ? 's' : ''}`}
        />
        {laisse !== null && (
          <div>
            <dt>{`${laisse < 0 ? 'En trop' : 'Laissé'}${telephone ? '' : ', par mois'}`}</dt>
            <dd className={laisse < 0 ? o.mauvais : undefined}><Montant>{laisse > 0 ? '+' : ''}{eur(Math.abs(laisse))}</Montant></dd>
          </div>
        )}
      </dl>
      {barres.length === 0
        ? <p className={st.indication}>Aucune activité sur cette période.</p>
        : <GrapheVersable barres={barres} parAn={parAn} moisCourant={m0} telephone={telephone}
          moyennes={parAn ? null : { versable: capacite.valeur, verse: verse.valeur }} onMois={(m) => onOuvrir('versements', m)} />}
      <Legende series={[
        { nom: 'versé', fond: 'var(--green)' }, { nom: 'versable en plus', fond: 'var(--bar-soft)' }, { nom: 'versé en trop', fond: HACHURE }
      ]} />
      {sansImpot && <p className={o.marque}><strong>◇ Avant impôt&nbsp;:</strong> il ne se calcule pas tant que ton foyer fiscal est incomplet.</p>}
      {!connu && <p className={o.marque}>Aucun relevé n’est importé&nbsp;: le versé est <strong>inconnu</strong>, et non nul.</p>}
    </section>
  );
}

/** Sans mois fini, le motif — jamais un zéro, qui serait un constat. */
function LigneMoyenne({ nom, trait, moyenne, base = null, classe }: {
  readonly nom: string; /** Le trait de la même moyenne, sur le graphe. */ readonly trait: string | undefined; readonly moyenne: Moyenne; readonly base?: string | null; readonly classe?: string | undefined;
}) {
  return (
    <div>
      <dt><i className={trait} aria-hidden="true" />{nom}</dt>
      <dd className={classe}>{moyenne.valeur === null
        ? <>—<span className={st.horsEcran}> {moyenne.motif}</span></>
        : <Montant>{eur(moyenne.valeur)}</Montant>}{base !== null && <small> {base}</small>}</dd>
    </div>
  );
}

function GrapheVersable({ barres, parAn, moisCourant: m0, telephone, moyennes, onMois }: {
  readonly barres: readonly Barre[]; readonly parAn: boolean; readonly moisCourant: Mois;
  readonly telephone: boolean; readonly onMois: (m: Mois) => void;
  /** En euros, sur les mois finis ; `null` par exercice, où un mois moyen ne se compare à rien. */
  readonly moyennes: { readonly versable: number | null; readonly verse: number | null } | null;
}) {
  const cadre = useRef<HTMLDivElement>(null);
  const idMotif = useId();
  const [confidentiel] = useConfidentialite();
  const l = useLargeur(cadre) ?? (telephone ? 322 : 596);
  const h = telephone ? 236 : 432;
  const n = barres.length;
  /* Une ligne qui ne traverse qu'un mois ne compare rien. */
  const traits = moyennes === null || barres.filter((b) => b.mois < m0).length < 2 ? [] : [
    { cle: 'versable', v: moyennes.versable, classe: o.moyenneVersable }, { cle: 'verse', v: moyennes.verse, classe: o.moyenneVersee }
  ].flatMap((x) => (x.v === null ? [] : [{ ...x, v: x.v }]));
  const marge = traits.length === 0 ? 0 : telephone ? 34 : 42;
  const pas = (l - marge) / n;
  // Plus large au téléphone : le versé s'écrit dans la barre, et y débordait.
  const large = telephone ? Math.min(20, pas * 0.84) : Math.min(32, pas * 0.72);
  const etroit = pas < 34;
  const base = h - 28;
  const max = Math.max(1, ...barres.map((b) => Math.max(b.versable ?? 0, b.verse ?? 0)), ...traits.map((x) => x.v));
  const y = (v: number): number => base - (Math.max(0, v) / max) * (base - 22);
  const nom = (m: Mois): string => (parAn ? m.slice(0, 4) : moisSeul(m));
  const court = (m: Mois): string => (parAn ? m.slice(0, 4) : (n > 6 && telephone ? MOIS_LETTRES : MOIS_COURTS)[rangDuMois(m)] ?? '');
  const estCourant = (m: Mois): boolean => (parAn ? m.slice(0, 4) === m0.slice(0, 4) : m === m0);
  /* Deux moyennes proches : leurs montants s'écarteraient l'un sur l'autre. */
  const hauteurs = traits.map((x) => y(x.v));
  const milieu = hauteurs.reduce((t, v) => t + v, 0) / Math.max(1, hauteurs.length);
  const serrees = hauteurs.length === 2 && Math.abs((hauteurs[0] ?? 0) - (hauteurs[1] ?? 0)) < 15;
  const auBout = (v: number, i: number): number => {
    if (!serrees) return y(v) + 5;
    const dessus = y(v) < milieu || (y(v) === milieu && i === 0);
    return milieu + (dessus ? -3 : 13);
  };
  /** Le montant d'une barre, relevé au-dessus de la moyenne qu'il toucherait. */
  const auDessus = (yy: number): number => [...hauteurs].sort((a, b) => b - a).reduce((h, t) => (h > t - 4 && h < t + 15 ? t - 7 : h), yy);
  const barre = (x: number, haut: number, bas: number, classe: string | undefined) => {
    const taille = bas - haut;
    return taille <= 0 ? null : <rect className={classe} x={x} y={haut} width={large} height={taille} rx={Math.min(6, taille / 2)} />;
  };
  const dit = (b: Barre): string => {
    if (b.versable === null) return `${nom(b.mois)} : ${b.motif ?? 'non calculé'}`;
    const audela = b.verse !== null && b.verse > Math.max(0, b.versable) ? ', en trop' : '';
    return `${nom(b.mois)} : ${eur(b.versable)} versables${b.verse === null ? ', mois à venir' : `, ${eur(b.verse)} versés${audela}`}`;
  };
  return (
    <div className={o.cadre} ref={cadre}>
      <svg
        className={o.graphe} viewBox={`0 0 ${l} ${h}`} height={h} role="img"
        aria-label={`Le versable et ce que tu t’es versé, ${parAn ? 'par exercice' : 'mois par mois'}${confidentiel ? '' : `. ${barres.map(dit).join(' ; ')}`}`
          + (confidentiel || traits.length === 0 ? '' : `. En moyenne : ${traits.map((x) => `${eur(x.v)} ${x.cle === 'verse' ? 'versés' : 'versables'}`).join(', ')}`)}
      >
        <Hachures id={idMotif} />
        {barres.map((b, i) => {
          const c = pas * (i + 0.5);
          const x = c - large / 2;
          const t = Math.max(0, b.versable ?? 0);
          const v = b.verse ?? 0;
          const dedans = Math.min(t, v);
          return (
            <g key={b.mois}>
              {estCourant(b.mois) && <rect className={o.bande} x={c - pas / 2 + 1} y={4} width={pas - 2} height={h - 4} rx={10} />}
              {b.futur
                ? <rect className={o.sortieAttendue} x={x + 0.6} y={y(t)} width={large - 1.2} height={Math.max(2, base - y(t))} rx={6} />
                : barre(x, y(t), base, o.pale)}
              {barre(x, y(dedans), base, o.vert)}
              {v > t && <rect className={o.audela} fill={`url(#${idMotif})`} x={x} y={y(v)} width={large} height={Math.max(3, y(t) - y(v) - 1)} rx={3} />}
              {base - y(dedans) > 22 && v > 0 && (
                <text className={`${o.valeur} ${o.surVert}`} x={c} y={base - 9} textAnchor="middle" data-montant="">{enK(v, etroit)}</text>
              )}
              <text className={estCourant(b.mois) ? `${o.texteAxe} ${o.texteCourant}` : o.texteAxe} x={c} y={h - 8} textAnchor="middle">{court(b.mois)}</text>
            </g>
          );
        })}
        <line className={o.axe} x1={0} x2={l - marge} y1={base} y2={base} />
        {traits.map((x, i) => (
          <g key={x.cle}>
            <line className={o.moyenneFond} x1={0} x2={l - marge + 2} y1={y(x.v)} y2={y(x.v)} />
            <line className={x.classe} x1={0} x2={l - marge + 2} y1={y(x.v)} y2={y(x.v)} />
            <text className={`${o.moyenneTexte} ${x.cle === 'verse' ? o.moyenneTexteVert : ''}`} x={l} y={auBout(x.v, i)} textAnchor="end" data-montant="">{enK(x.v)}</text>
          </g>
        ))}
        {/* Les montants par-dessus les moyennes : dessous, la ligne barrait ceux
            des mois qui la frôlent. */}
        {barres.map((b, i) => {
          const t = Math.max(0, b.versable ?? 0);
          const trop = (b.verse ?? 0) - t;
          // Le mois en cours n'a que ses dépenses : « −0,2 » le 15 passerait pour un mauvais mois.
          if (b.versable === null || !(parAn || b.mois !== m0 || b.versable > 0)) return null;
          const enTrop = trop > 0 && enK(trop) !== '0,0';
          return (
            <text
              key={b.mois}
              className={`${o.valeur} ${o.halo} ${enTrop || b.versable < 0 ? o.valeurRouge : b.futur || b.mois >= m0 ? o.valeurMuette : ''}`}
              x={pas * (i + 0.5)} y={auDessus(y(Math.max(t, b.verse ?? 0)) - 7)} textAnchor="middle" data-montant=""
            >{enTrop ? `+${enK(trop, etroit)}` : enK(b.versable, etroit)}</text>
          );
        })}
      </svg>
      {/* Un mois vécu s'ouvre, le mois en cours compris ; un mois à venir n'a
          rien à trancher. Un mois qui s'abstient sur son taux s'ouvre aussi :
          ses versements, eux, sont réels. */}
      {!parAn && (
        <div className={o.colonnes} style={{ left: 0, right: marge, gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
          {barres.map((b, i) => (b.mois > m0 ? null : (
            <button key={b.mois} type="button" style={{ gridColumn: i + 1 }} aria-haspopup="dialog" onClick={() => onMois(b.mois)}>
              <span className={st.horsEcran}><Montant>{dit(b)}</Montant> — voir le détail</span>
            </button>
          )))}
        </div>
      )}
    </div>
  );
}
