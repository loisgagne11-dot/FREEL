import { useId, useMemo, useRef, useState } from 'react';
import { useFaits } from '../../state/store';
import { moisCourant, vlAu } from '../../state/selecteurs';
import { encoursParAnciennete } from '../../state/selecteurs.analyse';
import { etatProjection } from '../../state/selecteurs.argent';
import { versementsConnus } from '../../state/selecteurs.flux';
import { type FluxDuMois, fluxParExercice, fluxParNature } from '../../state/selecteurs.natures';
import { capaciteParMois } from '../../state/selecteurs.performance';
import { type Bornes, type Periode, moisDessines } from '../../state/selecteurs.periode';
import { verseConnuAuMois } from '../../state/selecteurs.remuneration';
import { type MoisDeTresorerie, aujourdhuiDeTresorerie, tresorerieDeLAnnee } from '../../state/selecteurs.tresorerie';
import type { Faits } from '../../state/schema';
import type { CapaciteDuMois } from '../../domain/calculs/capaciteVersement';
import { type Moyenne, moyennesDeRemuneration } from '../../domain/calculs/capaciteVersement.moyennes';
import { type Mois, type Resolution, euros } from '../../domain/types';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import { useConfidentialite } from '../useConfidentialite';
import { useLargeur } from '../useLargeur';
import { MOIS_COURTS, MOIS_LETTRES, rangDuMois } from './Activite.missions.titre';
import { moisSeul } from './Activite.analyse.lecture';
import { ChoixDuCumul, HACHURE, Hachures, Legende, type Ouvrir, Phrase, Porte, Titre, enK } from './Activite.analyse.pieces';
import { GrapheDesNatures, LEGENDE_DES_NATURES } from './Activite.analyse.flux';
import { enMilliers, graduations } from './Tresorerie.survol';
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
  const encours = useMemo(() => encoursParAnciennete(faits), [faits]);
  const enRetard = encours.filter((t) => t.anciennete !== 'non_echue').reduce((t, x) => t + x.nombre, 0);
  const m0 = moisCourant(maintenant);
  // Le disponible d'aujourd'hui, ou celui de la fin d'une période close.
  const close = mois.length > 0 && (mois[mois.length - 1]?.mois ?? m0) < m0;
  const disponible = useMemo(
    () => (close ? mois[mois.length - 1]?.disponible ?? null : aujourdhuiDeTresorerie(faits, maintenant).disponible),
    [close, mois, faits, maintenant]
  );

  return (
    <div className={st.rangee}>
      <CarteVersable periode={periode} telephone={telephone} maintenant={maintenant} onOuvrir={onOuvrir} />
      <section className={`${st.carte} ${o.flux}`} aria-labelledby="an-flux">
        <Titre
          id="an-flux" onOuvrir={() => onOuvrir('flux')} libelleInfo="Comprendre la balance"
          info={<>
            <Phrase><b>Balance</b>&nbsp;: tout ce qui entre moins tout ce qui sort dans le mois, versements et TVA compris. Sous zéro, le compte a baissé.</Phrase>
            <Phrase><b>Cumulé</b>&nbsp;: la somme des mois de la période. Ton solde y ajoute ce que tu avais déjà avant.</Phrase>
            <Phrase><b>À classer</b>&nbsp;: des lignes de ton relevé pas encore nommées. La balance les laisse dehors, elles peuvent doubler une échéance déjà comptée.</Phrase>
          </>}
        >Ce qui entre et ce qui sort, en k€</Titre>
        <Legende series={LEGENDE_DES_NATURES} />
        <CarteDeBalance flux={flux} parAn={parAn} moisCourant={m0} telephone={telephone} onOuvrir={onOuvrir} />
        <ul className={o.portes}>
          <Porte
            nom="Disponible" note={close ? `fin ${moisSeul(mois[mois.length - 1]?.mois ?? m0)}` : 'aujourd’hui'}
            valeur={disponible === null ? '—' : <Montant>{eur(disponible)}</Montant>} onOuvrir={() => onOuvrir('dispo')}
          />
          <Porte
            nom="À encaisser"
            note={enRetard > 0
              ? <span className={o.mauvais}>▲ {enRetard > 1 ? `${enRetard} factures en retard` : 'une facture en retard'}</span>
              : <><span className={o.bon} aria-hidden="true">●</span> rien en retard</>}
            valeur={<Montant>{eur(encours.reduce((t, x) => t + x.montant, 0))}</Montant>}
            onOuvrir={() => onOuvrir('encaisser')}
          />
        </ul>
      </section>
    </div>
  );
}

/** Le graphe des natures, son choix « Par mois / Cumulé », et la balance du dernier mois en toutes lettres. */
function CarteDeBalance(
  { flux, parAn, moisCourant: m0, telephone, onOuvrir }: {
    readonly flux: readonly FluxDuMois[]; readonly parAn: boolean; readonly moisCourant: Mois;
    readonly telephone: boolean; readonly onOuvrir: Ouvrir;
  }
) {
  const [cumule, setCumule] = useState(false);
  const finis = flux.filter((f) => f.balance !== null && (parAn || f.mois < m0));
  const dernier = finis[finis.length - 1] ?? flux.find((f) => f.balance !== null);
  const aClasser = flux.reduce((t, f) => t + f.aClasser.montant, 0);
  const premierAClasser = [...flux].reverse().find((f) => f.aClasser.nombre > 0);
  if (dernier === undefined) return <p className={st.indication}>Rien n’est encore arrivé sur cette période.</p>;
  const total = finis.reduce((t, f) => t + (f.balance ?? 0), 0);
  const balance = cumule && finis.length > 0 ? total : dernier.balance ?? 0;
  const nom = (m: Mois): string => (parAn ? m.slice(0, 4) : moisSeul(m));
  const de = (m: Mois): string => (parAn || !/^[ao]/u.test(nom(m)) ? 'de ' : 'd’') + nom(m);
  return (
    <div>
      {flux.length > 1 && <div className={o.options}><ChoixDuCumul cumule={cumule} onCumule={setCumule} libelle="Balance" /></div>}
      <GrapheDesNatures
        flux={flux} cumule={cumule} parAn={parAn} moisCourant={m0} telephone={telephone}
        onMois={(m) => onOuvrir('flux', m)}
      />
      <p className={o.balance}>
        {cumule && finis.length > 0 ? `Balance depuis ${nom(finis[0]?.mois ?? m0)}` : `Balance ${de(dernier.mois)}`}
        {finis.length === 0 ? ', à ce jour' : ''}&nbsp;:{' '}
        <b className={balance < 0 ? o.mauvais : o.bon}><Montant>{balance > 0 ? '+' : ''}{eur(balance)}</Montant></b>
      </p>
      {premierAClasser !== undefined && (
        <button type="button" className={o.aClasser} aria-haspopup="dialog" onClick={() => onOuvrir('versements', premierAClasser.mois)}>
          <Montant>{eur(aClasser)}</Montant> à classer <span aria-hidden="true">›</span>
        </button>
      )}
    </div>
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
 * ce qui la dépasse est hachuré en ambre et porte son montant : deux mois à
 * +163 € et +478 € ne se voyaient pas quand le vert couvrait simplement la
 * barre.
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
      >Versable et versé, en k€</Titre>
      <Legende series={[
        { nom: 'versable', fond: 'var(--bar-soft)' }, { nom: 'versé', fond: 'var(--green)' }, { nom: 'versé au-delà', fond: HACHURE }
      ]} />
      {barres.length === 0
        ? <p className={st.indication}>Aucune activité sur cette période.</p>
        : <GrapheVersable barres={barres} parAn={parAn} moisCourant={m0} telephone={telephone} onMois={(m) => onOuvrir('versements', m)} />}
      <dl className={o.totaux}>
        <LigneMoyenne nom={`Moyenne versable par mois${sansImpot ? ', avant impôt' : ''}`} moyenne={moyennes.capacite} />
        <LigneMoyenne
          nom="Moyenne versée par mois" moyenne={moyennes.verse}
          // Deux moyennes sur des mois différents ne se comparent pas sans le dire.
          base={moyennes.verse.valeur !== null && moyennes.capacite.valeur !== null && moyennes.verse.mois !== moyennes.capacite.mois
            ? `sur ${moyennes.verse.mois} mois connu${moyennes.verse.mois > 1 ? 's' : ''}` : null}
        />
      </dl>
      {sansImpot && <p className={o.marque}><strong>◇ Avant impôt&nbsp;:</strong> il ne se calcule pas tant que ton foyer fiscal est incomplet.</p>}
      {!connu && <p className={o.marque}>Aucun relevé n’est importé&nbsp;: le versé est <strong>inconnu</strong>, et non nul.</p>}
    </section>
  );
}

/** Sans mois fini, le motif — jamais un zéro, qui serait un constat. */
function LigneMoyenne({ nom, moyenne, base = null }: { readonly nom: string; readonly moyenne: Moyenne; readonly base?: string | null }) {
  return (
    <div>
      <dt>{nom}</dt>
      <dd>{moyenne.valeur === null
        ? <>—<span className={st.horsEcran}> {moyenne.motif}</span></>
        : <Montant>{eur(moyenne.valeur)}</Montant>}{base !== null && <small> {base}</small>}</dd>
    </div>
  );
}

function GrapheVersable({ barres, parAn, moisCourant: m0, telephone, onMois }: {
  readonly barres: readonly Barre[]; readonly parAn: boolean; readonly moisCourant: Mois;
  readonly telephone: boolean; readonly onMois: (m: Mois) => void;
}) {
  const cadre = useRef<HTMLDivElement>(null);
  const idMotif = useId();
  const [confidentiel] = useConfidentialite();
  const l = useLargeur(cadre) ?? (telephone ? 322 : 596);
  const h = telephone ? 224 : 460;
  const gauche = telephone ? 30 : 40;
  const n = barres.length;
  const pas = (l - gauche) / n;
  const large = Math.min(telephone ? 20 : 30, pas * 0.72);
  const etroit = pas < 34;
  const base = h - 30;
  const max = Math.max(1, ...barres.map((b) => Math.max(b.versable ?? 0, b.verse ?? 0)));
  const ticks = graduations(max);
  const plafond = Math.max(ticks[2] ?? 0, max);
  const y = (v: number): number => base - (Math.max(0, v) / plafond) * (base - 22);
  const nom = (m: Mois): string => (parAn ? m.slice(0, 4) : moisSeul(m));
  const court = (m: Mois): string => (parAn ? m.slice(0, 4) : (n > 6 && telephone ? MOIS_LETTRES : MOIS_COURTS)[rangDuMois(m)] ?? '');
  const estCourant = (m: Mois): boolean => (parAn ? m.slice(0, 4) === m0.slice(0, 4) : m === m0);
  const barre = (x: number, haut: number, bas: number, classe: string | undefined) => {
    const taille = bas - haut;
    return taille <= 0 ? null : <rect className={classe} x={x} y={haut} width={large} height={taille} rx={Math.min(large, taille) / 2} />;
  };
  const dit = (b: Barre): string => {
    if (b.versable === null) return `${nom(b.mois)} : ${b.motif ?? 'non calculé'}`;
    const audela = b.verse !== null && b.verse > Math.max(0, b.versable) ? ', au-delà du versable' : '';
    return `${nom(b.mois)} : ${eur(b.versable)} versables${b.verse === null ? ', mois à venir' : `, ${eur(b.verse)} versés${audela}`}`;
  };
  return (
    <div className={o.cadre} ref={cadre}>
      <svg
        className={o.graphe} viewBox={`0 0 ${l} ${h}`} height={h} role="img"
        aria-label={`Le versable et ce que tu t’es versé, ${parAn ? 'par exercice' : 'mois par mois'}${confidentiel ? '' : `. ${barres.map(dit).join(' ; ')}`}`}
      >
        <Hachures id={idMotif} />
        {ticks.map((v) => (
          <g key={v}>
            <line className={o.grille} x1={gauche} x2={l} y1={y(v)} y2={y(v)} />
            <text className={o.texteAxe} x={gauche - 8} y={y(v) + 4} textAnchor="end" data-montant="">{enMilliers(v)}</text>
          </g>
        ))}
        {barres.map((b, i) => {
          const c = gauche + pas * (i + 0.5);
          const x = c - large / 2;
          const t = Math.max(0, b.versable ?? 0);
          const v = b.verse ?? 0;
          const dedans = Math.min(t, v);
          return (
            <g key={b.mois}>
              {estCourant(b.mois) && <rect className={o.bande} x={c - pas / 2 + 1} y={4} width={pas - 2} height={h - 4} rx={10} />}
              {b.futur
                ? <rect className={o.sortieAttendue} x={x + 0.6} y={y(t)} width={large - 1.2} height={Math.max(2, base - y(t))} rx={large / 2} />
                : barre(x, y(t), base, o.pale)}
              {barre(x, y(dedans), base, o.vert)}
              {v > t && <rect className={o.audela} fill={`url(#${idMotif})`} x={x} y={y(v)} width={large} height={Math.max(3, y(t) - y(v) - 2)} rx={3} />}
              {base - y(dedans) > 22 && v > 0 && (
                <text className={`${o.valeur} ${o.surVert}`} x={c} y={base - 9} textAnchor="middle" data-montant="">{enK(v, etroit)}</text>
              )}
              {b.versable !== null && (
                <text
                  className={`${o.valeur} ${v > t ? o.valeurAmbre : b.futur || b.mois >= m0 ? o.valeurMuette : b.versable < 0 ? o.valeurRouge : ''}`}
                  x={c} y={Math.min(y(t), y(v)) - 7} textAnchor="middle" data-montant=""
                >
                  {v > t ? `+${enK(v - t, etroit)}` : enK(b.versable, etroit)}
                </text>
              )}
              <text className={estCourant(b.mois) ? `${o.texteAxe} ${o.texteCourant}` : o.texteAxe} x={c} y={h - 8} textAnchor="middle">{court(b.mois)}</text>
            </g>
          );
        })}
        <line className={o.axe} x1={gauche} x2={l} y1={base} y2={base} />
      </svg>
      {/* Un mois vécu s'ouvre, le mois en cours compris ; un mois à venir n'a
          rien à trancher. Un mois qui s'abstient sur son taux s'ouvre aussi :
          ses versements, eux, sont réels. */}
      {!parAn && (
        <div className={o.colonnes} style={{ left: gauche, gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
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
