import { type ReactNode, useId, useRef, useState } from 'react';
import type { MoisDeTresorerie, PartDuMois, TresorerieDouzeMois } from '../../state/selecteurs.tresorerie';
import type { SortieDeCharge } from '../../domain/calculs/sortiesDeCharges';
import type { DateISO, Mois } from '../../domain/types';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import { enKiloEuros } from '../format.kilo';
import { useConfidentialite } from '../useConfidentialite';
import { useLargeur } from '../useLargeur';
import { MOIS_COURTS, MOIS_LETTRES, rangDuMois } from './Activite.missions.titre';
import { capitale, leJour, moisEtAnnee, moisSeul } from './Tresorerie.lecture';
import { enMilliers, graduations, useMoisLu } from './Tresorerie.survol';
import tr from './Tresorerie.module.css';

/**
 * « Ce qui entre et ce qui sort, mois par mois » — la vue douze mois : les
 * mois prévus de la projection.
 */
export function CarteFlux({ t }: { readonly t: TresorerieDouzeMois }) {
  const prevus = t.mois.filter((m) => m.nature === 'prevu');
  return (
    <GrapheFlux
      mois={prevus}
      titre="Ce qui entre et ce qui sort, mois par mois"
      entrees="entrées"
      // Le premier mois entier à venir, comme la maquette : le mois courant
      // mêle l'arrivé et l'attendu, et ne dit pas à lui seul le rythme des mois.
      initial={Math.min(1, prevus.length - 1)}
      aujourdhui={t.aujourdhui}
    />
  );
}

/** Ce que le graphe dessine d'un mois : arrivé, puis attendu, pour les entrées et les charges. */
function partsDessinees(m: MoisDeTresorerie): {
  readonly entrees: { readonly arrive: number; readonly attendu: number };
  readonly charges: { readonly arrive: number; readonly attendu: number };
} {
  return {
    entrees: { arrive: m.arrive?.entrees ?? 0, attendu: m.attendu?.entrees ?? 0 },
    // `chargesActivite`, jamais `sorties` : voir `PartDuMois`.
    charges: { arrive: m.arrive?.chargesActivite ?? 0, attendu: m.attendu?.chargesActivite ?? 0 }
  };
}

const total = (x: { readonly arrive: number; readonly attendu: number }): number => x.arrive + x.attendu;

/** « 3 000 € arrivés et 6 010 € attendus », ou une seule des deux parts. */
function enDeuxParts(x: { readonly arrive: number; readonly attendu: number }, accord: '' | 's' | 'es'): string {
  if (x.arrive > 0 && x.attendu > 0) return `${eur(x.arrive)} arrivé${accord} et ${eur(x.attendu)} attendu${accord}`;
  return x.attendu > 0 ? `${eur(x.attendu)} attendu${accord}` : eur(x.arrive);
}

/**
 * Les entrées vers le haut, les charges de l'activité vers le bas — le jour
 * où elles quittent le compte —, le mois choisi en relief avec ses deux
 * valeurs, et sous le graphe la phrase de ce mois.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LES SORTIES À LEUR DATE, PAS À LEUR NAISSANCE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Les cotisations d'un trimestre sortent le 31 juillet, en une fois : c'est
 * la barre de juillet qui les porte, pas les trois mois d'encaissements qui
 * les ont fait naître. C'est ce que le relevé montrera, et c'est ce qui rend
 * un mois « lourd » lisible avant qu'il arrive. Le disponible, lui, les a
 * retirées à l'encaissement : la courbe du dessus ne fait pas cette marche.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * L'ARRIVÉ EN PLEIN, L'ATTENDU HACHURÉ
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Une barre pleine pour un mois à venir se lisait comme de l'argent déjà là ;
 * et le mois courant, réduit à sa fin projetée, ne montrait rien de ce qui
 * était arrivé (propriétaire, 14/12 : « décembre aucun sens »). Chaque barre
 * empile donc l'arrivé (plein) et l'attendu (hachuré, le motif de la carte
 * de capacité) ; seul le mois courant porte les deux.
 *
 * Commun aux deux vues : douze mois à venir, ou l'année — ses mois clos y
 * sont constatés (ce qui est entré et sorti du compte), les autres prévus.
 */
export function GrapheFlux(
  { mois, titre, entrees, initial, aujourdhui }: {
    readonly mois: readonly MoisDeTresorerie[];
    readonly titre: string;
    readonly entrees: string;
    readonly initial: number;
    readonly aujourdhui: DateISO;
  }
) {
  const [confidentiel] = useConfidentialite();
  const cadre = useRef<HTMLDivElement>(null);
  const largeur = useLargeur(cadre) ?? 1076;
  const id = useId();
  // `useId` rend des deux-points ou des guillemets : hors d'un `url(#…)` sûr.
  const motif = `hach${id.replace(/[^\w-]/gu, '')}`;
  const lu = useMoisLu(mois.length, initial);
  const [detail, setDetail] = useState(false);
  const choisi = mois[lu.actif ?? initial] ?? mois[0];

  const etroit = largeur < 600;
  const hauteur = 300;
  const gauche = etroit ? 30 : 48;
  const droite = etroit ? 4 : 12;
  const pas = (largeur - gauche - droite) / Math.max(1, mois.length);
  const xDe = (i: number): number => gauche + pas * (i + 0.5);
  const parts = mois.map(partsDessinees);
  const hautEntrees = Math.max(1, ...parts.map((p) => total(p.entrees)));
  const basSorties = Math.max(1, ...parts.map((p) => total(p.charges)));
  const zero = 30 + ((hauteur - 70) * hautEntrees) / (hautEntrees + basSorties);
  const echelle = (hauteur - 70) / (hautEntrees + basSorties);
  const tickHaut = graduations(hautEntrees)[0];
  const tickBas = graduations(basSorties)[0];
  const indexChoisi = choisi === undefined ? -1 : mois.indexOf(choisi);
  const partsChoisi = choisi === undefined ? null : partsDessinees(choisi);

  // Le hachuré ne se voit pas : la phrase lue dit les deux parts.
  const phrase = `${titre}, de ${moisEtAnnee(mois[0]?.mois ?? ('' as Mois))} à ${moisEtAnnee(mois[mois.length - 1]?.mois ?? ('' as Mois))}`
    + (choisi === undefined || partsChoisi === null || confidentiel ? ''
      : `. ${capitale(moisSeul(choisi.mois))} : ${enDeuxParts(partsChoisi.entrees, 's')} d’entrées, ${enDeuxParts(partsChoisi.charges, 'es')} de charges de l’activité`)
    + '. Les flèches choisissent le mois.';

  /* Quatre pixels au moins pour un morceau plein : un petit montant reste
     visible. Huit pour un attendu : à quatre, la pastille hachurée des mois à
     venir n'était qu'un trait — on n'y lisait plus le hachuré qui la dit
     « attendue » (planche `synthese.html` : pastilles sous le CA à venir). */
  const hauteurs = (p: { readonly arrive: number; readonly attendu: number }) => ({
    arrive: p.arrive > 0 ? Math.max(p.arrive * echelle, 4) : 0,
    attendu: p.attendu > 0 ? Math.max(p.attendu * echelle, 8) : 0
  });
  /** Une barre en deux morceaux : l'arrivé contre l'axe, l'attendu au-delà. */
  const barre = (x: number, haut: boolean, p: { readonly arrive: number; readonly attendu: number }, fort: boolean): ReactNode => {
    const { arrive: ha, attendu: ht } = hauteurs(p);
    const y = (decalage: number, h: number): number => (haut ? zero - 3 - decalage - h : zero + 3 + decalage);
    const plein = haut ? (fort ? tr.barreEntreeForte : tr.barreEntree) : (fort ? tr.barreSortieForte : tr.barreSortie);
    const hachure = haut ? (fort ? tr.barreEntreeAttendueForte : tr.barreEntreeAttendue) : (fort ? tr.barreSortieAttendueForte : tr.barreSortieAttendue);
    return (
      <>
        {ha > 0 && <rect className={plein} x={x} y={y(0, ha)} width={14} height={ha} rx={Math.min(7, ha / 2)} />}
        {ht > 0 && (
          <rect className={hachure} fill={`url(#${motif}-${haut ? 'e' : 's'})`} x={x + 0.5} y={y(ha, ht) + 0.5}
            width={13} height={ht - 1} rx={Math.min(6.5, ht / 2)} data-attendu="" />
        )}
      </>
    );
  };

  return (
    <section className={tr.carte} aria-labelledby={`${id}-titre`}>
      <div className={tr.entete}>
        <h2 id={`${id}-titre`} className={tr.titreCarte}>{titre}</h2>
        <p className={tr.legende}>
          <span><i className={tr.point} style={{ background: 'var(--green-lite)' }} aria-hidden="true" />{entrees}</span>
          <span><i className={tr.point} style={{ background: 'var(--bar-soft)' }} aria-hidden="true" />charges de l’activité, le jour où elles sortent</span>
          <span><i className={`${tr.point} ${tr.barreCapaciteFuture}`} aria-hidden="true" />attendu, hachuré</span>
          {/* La règle des graphes (glossaire) : un graphe de trésorerie compte
              l'argent qui passe sur le compte, TVA comprise. Sans le dire, on
              le lisait à côté du CA hors taxes de l'Analyse, et une facture de
              1 000 € HT entrée pour 1 200 € semblait une erreur. */}
          <span>montants TTC, TVA comprise</span>
        </p>
      </div>

      <div className={tr.cadre} ref={cadre}>
        <svg
          className={tr.graphe}
          viewBox={`0 0 ${largeur} ${hauteur}`}
          width={largeur}
          height={hauteur}
          role="img"
          aria-label={phrase}
          tabIndex={0}
          onPointerDown={(e) => lu.auPointeur(e, xDe, largeur)}
          onKeyDown={lu.auClavier}
        >
          <defs>
            <pattern id={`${motif}-e`} patternUnits="userSpaceOnUse" width={6} height={6} patternTransform="rotate(45)">
              <line className={tr.hachureEntree} x1={0} y1={0} x2={0} y2={6} />
            </pattern>
            <pattern id={`${motif}-s`} patternUnits="userSpaceOnUse" width={6} height={6} patternTransform="rotate(45)">
              <line className={tr.hachureSortie} x1={0} y1={0} x2={0} y2={6} />
            </pattern>
          </defs>
          {indexChoisi >= 0 && (
            <rect className={tr.bande} x={xDe(indexChoisi) - Math.min(36, pas / 2)} y={8}
              width={Math.min(72, pas)} height={hauteur - 42} rx={14} />
          )}
          {tickHaut !== undefined && (
            <g>
              <line className={tr.graduation} x1={gauche} x2={largeur - droite} y1={zero - tickHaut * echelle} y2={zero - tickHaut * echelle} />
              <text className={tr.texteAxe} x={gauche - 8} y={zero - tickHaut * echelle + 4} textAnchor="end" data-montant="">+{enMilliers(tickHaut)}</text>
            </g>
          )}
          {tickBas !== undefined && (
            <g>
              <line className={tr.graduation} x1={gauche} x2={largeur - droite} y1={zero + tickBas * echelle} y2={zero + tickBas * echelle} />
              <text className={tr.texteAxe} x={gauche - 8} y={zero + tickBas * echelle + 4} textAnchor="end" data-montant="">{enMilliers(-tickBas)}</text>
            </g>
          )}
          <line className={tr.axe} x1={gauche} x2={largeur - droite} y1={zero} y2={zero} />

          {mois.map((m, i) => {
            const fort = i === indexChoisi;
            const x = xDe(i) - 7;
            const p = parts[i] ?? partsDessinees(m);
            const te = total(p.entrees);
            const ts = total(p.charges);
            const he = hauteurs(p.entrees);
            const hs = hauteurs(p.charges);
            return (
              <g key={m.mois} data-mois={m.mois}>
                {barre(x, true, p.entrees, fort)}
                {barre(x, false, p.charges, fort)}
                {/* Au téléphone, une colonne fait 25 px et « +3,6 k€ » en prend
                    45 : l'étiquette débordait sur les mois voisins. La phrase
                    sous le graphe dit déjà les deux montants du mois choisi. */}
                {fort && !etroit && (
                  <>
                    <text className={tr.valeurBarre} x={x + 7} y={zero - 10 - Math.max(he.arrive + he.attendu, 4)} textAnchor="middle" data-montant="">
                      +{enKiloEuros(te)}
                    </text>
                    <text className={tr.valeurBarre} x={x + 7} y={zero + 20 + Math.max(hs.arrive + hs.attendu, 4)} textAnchor="middle" data-montant="">
                      −{enKiloEuros(ts)}
                    </text>
                  </>
                )}
                <text className={fort ? `${tr.texteAxe} ${tr.texteAxeCourant}` : tr.texteAxe}
                  x={x + 7} y={hauteur - 8} textAnchor="middle">
                  {(etroit ? MOIS_LETTRES : MOIS_COURTS)[rangDuMois(m.mois)]}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {choisi !== undefined && (
        <>
          <div className={tr.pied}>
            <p className={tr.indication} aria-live="polite">
              <PhraseDuMois m={choisi} />
            </p>
            <button type="button" className={tr.plus} aria-expanded={detail} onClick={() => setDetail((v) => !v)}>
              {detail ? 'Masquer le détail' : `Le détail ${deMois(choisi.mois)}`}
            </button>
          </div>
          {detail && <DetailDuMois m={choisi} aujourdhui={aujourdhui} />}
        </>
      )}
    </section>
  );
}

/** « de juillet », « d’août » : l'élision devant une voyelle. */
const deMois = (m: Mois): string => (/^[aeiou]/u.test(moisSeul(m)) ? `d’${moisSeul(m)}` : `de ${moisSeul(m)}`);

/** Les sorties de charges d'un mois, réunies par organisme et par jour : « 1 970 € d'URSSAF le 31 ». */
export function sortiesParOrganisme(charges: readonly SortieDeCharge[]): readonly { nom: string; le: DateISO; montant: number; aVenir: number }[] {
  const joursUrssaf = new Set(charges.filter((c) => c.nature === 'urssaf' || c.nature === 'cfp').map((c) => c.le));
  const nom = (c: SortieDeCharge): string => {
    // Le versement libératoire part avec l'URSSAF, le même jour.
    if (c.nature === 'urssaf' || c.nature === 'cfp' || (c.nature === 'impot' && joursUrssaf.has(c.le))) return 'URSSAF';
    return c.nature === 'impot' ? 'impôt' : c.nature === 'tva' ? 'TVA' : 'CFE';
  };
  /* `aVenir` : la part tirée d'encaissements encore attendus. Le contrôle
     visuel du lot 30 a lu « 2 152 € d'URSSAF le 31 » ici et « ≈ 1 970 € » aux
     Obligations : pas deux calculs, mais 182 € de cotisations sur la facture
     en retard que la projection compte encaissée en juin. La phrase le dit. */
  const groupes = new Map<string, { nom: string; le: DateISO; montant: number; aVenir: number }>();
  for (const c of charges) {
    const cle = `${nom(c)} ${c.le}`;
    const aVenir = c.origine === 'a_venir' ? c.montant : 0;
    const g = groupes.get(cle);
    if (g === undefined) groupes.set(cle, { nom: nom(c), le: c.le, montant: c.montant, aVenir });
    else { g.montant += c.montant; g.aVenir += aVenir; }
  }
  return [...groupes.values()].sort((a, b) => a.le.localeCompare(b.le));
}

/** « d'URSSAF », « de TVA », « d'impôt ». */
const de = (nom: string): string => (/^[AEIOUÉaeiouéi]/u.test(nom) ? `d’${nom}` : `de ${nom}`);

const liste = (xs: readonly ReactNode[]) => xs.map((x, i) => (
  <span key={i}>{i === 0 ? '' : i === xs.length - 1 ? ' et ' : ', '}{x}</span>
));

/** Les charges d'une part, dans les mots de la phrase — jamais « pour toi ». */
function chargesDites(m: MoisDeTresorerie, p: PartDuMois, attendue: boolean): readonly ReactNode[] {
  const courant = m.arrive !== null && m.attendu !== null;
  return [
    ...sortiesParOrganisme(p.charges).map((g) => (
      <><Montant>{eur(g.montant)}</Montant> {de(g.nom)} {g.le.startsWith(m.mois) ? leJour(g.le) : 'en retard'}
        {g.aVenir >= 1 && g.aVenir < g.montant && <> (dont <Montant>{eur(g.aVenir)}</Montant> sur ce qui reste à encaisser)</>}</>
    )),
    ...(p.depenses > 0 ? [<><Montant>{eur(p.depenses)}</Montant> de dépenses{attendue ? (courant ? ' (le reste d’un mois ordinaire)' : ' (moyenne d’un mois ordinaire)') : ''}</>] : []),
    ...(p.impotMisDeCote > 0 ? [<><Montant>{eur(p.impotMisDeCote)}</Montant> d’impôt mis de côté</>] : []),
    ...(p.autresSorties > 0 ? [<><Montant>{eur(p.autresSorties)}</Montant> d’autres virements</>] : [])
  ];
}

/** « 1 débit à classer », « 3 débits à classer ». */
const debitsAClasser = (n: number): string => `${n} débit${n > 1 ? 's' : ''} à classer`;

/**
 * La phrase du mois choisi : ce qui est arrivé, puis ce qui est attendu —
 * entrées et charges de l'activité. Le versement à soi n'y est pas : c'est
 * le détail qui le dit, sous le net de l'activité.
 */
function PhraseDuMois({ m }: { readonly m: MoisDeTresorerie }) {
  const a = m.arrive;
  const t = m.attendu;
  const entreesAttendues = t === null ? [] : [
    ...(t.enRetard > 0 ? [<><Montant>{eur(t.enRetard)}</Montant> de factures en retard</>] : []),
    ...(m.entreesFactures - t.enRetard > 0 ? [<><Montant>{eur(m.entreesFactures - t.enRetard)}</Montant> de factures à échéance</>] : []),
    ...(m.entreesPlanning > 0 ? [<><Montant>{eur(m.entreesPlanning)}</Montant> du planning signé</>] : [])
  ];
  const sortiesArrivees = a === null ? [] : chargesDites(m, a, false);
  const sortiesAttendues = t === null ? [] : chargesDites(m, t, true);
  return (
    <>
      <b style={{ color: 'var(--text)' }}>{capitale(moisSeul(m.mois))}</b> —{' '}
      {a !== null && (
        <>
          {t !== null && 'Arrivé : '}
          {a.entrees > 0 ? <><Montant>{eur(a.entrees)}</Montant> encaissés</> : 'rien n’est entré'}.{' '}
          {sortiesArrivees.length > 0 ? <>Il est sorti {liste(sortiesArrivees)}.</>
            // « Rien n'est sorti » à côté de débits en attente serait faux.
            : a.aClasser.nombre === 0 && 'Rien n’est sorti.'}{' '}
          {a.aClasser.nombre > 0 && (
            <>
              <a className={tr.lienTexte} href="#/tresorerie/releve">{debitsAClasser(a.aClasser.nombre)}</a>,{' '}
              <Montant>{eur(a.aClasser.montant)}</Montant>.{' '}
            </>
          )}
        </>
      )}
      {t !== null && (
        <>
          {a !== null && 'Attendu : '}
          {entreesAttendues.length === 0 ? 'rien n’est attendu' : liste(entreesAttendues)}.{' '}
          {sortiesAttendues.length === 0 ? 'Rien ne doit sortir.' : <>Il doit sortir {liste(sortiesAttendues)}.</>}
        </>
      )}
    </>
  );
}

/** Le détail d'un mois, en tableau dans la carte : arrivé, attendu, puis ce qui va à toi. */
function DetailDuMois({ m, aujourdhui }: { readonly m: MoisDeTresorerie; readonly aujourdhui: DateISO }) {
  const a = m.arrive;
  const t = m.attendu;
  const courant = a !== null && t !== null;
  const organismes = (p: PartDuMois, attendue: boolean): [string, number][] => sortiesParOrganisme(p.charges)
    .map((g): [string, number] => [`${g.nom}, ${attendue && g.le < aujourdhui ? 'en retard' : leJour(g.le)}`, -g.montant]);
  const arrivees: [string, number][] = a === null ? [] : [
    ['Encaissé', a.entrees],
    ...organismes(a, false),
    ['Dépenses payées', -a.depenses],
    ['Impôt mis de côté', -a.impotMisDeCote],
    ['Autres virements', -a.autresSorties]
  ];
  const attendues: [string, number][] = t === null ? [] : [
    ['Factures en retard', t.enRetard],
    ['Factures émises, à leur échéance', m.entreesFactures - t.enRetard],
    ['Planning signé, au délai du client', m.entreesPlanning],
    ...organismes(t, true),
    [courant ? 'Dépenses (moyenne d’un mois ordinaire, moins le déjà payé)' : 'Dépenses (moyenne d’un mois ordinaire)', -t.depenses]
  ];
  const p = partsDessinees(m);
  const netActivite = total(p.entrees) - total(p.charges);
  const verse = a?.pourToi ?? 0;
  const tenable = t?.pourToi ?? 0;
  const lignes = (titre: string, xs: readonly [string, number][]) => (
    <>
      <tr><th scope="rowgroup" colSpan={2}>{titre}</th></tr>
      {xs.filter(([, v]) => Math.abs(v) >= 0.005).map(([libelle, v]) => (
        <tr key={`${titre} ${libelle}`}><td>{libelle}</td><td><Montant>{v > 0 ? `+${eur(v)}` : eur(v)}</Montant></td></tr>
      ))}
    </>
  );
  return (
    <div className={tr.defile}>
      <table className={tr.tableau}>
        <caption className={tr.horsEcran}>Le détail {deMois(m.mois)} {m.mois.slice(0, 4)}</caption>
        <tbody>
          {a !== null && lignes('Arrivé', arrivees)}
          {/* Un groupe à part, sous l'arrivé : ces débits ne sont dans aucun
              des totaux du tableau, et les y ranger ferait un net qui ne tombe pas. */}
          {a !== null && a.aClasser.nombre > 0 && lignes('À classer', [
            [`${a.aClasser.nombre} débit${a.aClasser.nombre > 1 ? 's' : ''} du relevé, hors des totaux`, -a.aClasser.montant]
          ])}
          {t !== null && lignes('Attendu', attendues)}
          <tr><td><strong>Net de l’activité</strong></td><td><Montant>{eur(netActivite)}</Montant></td></tr>
          {verse > 0 && <tr><td>Versé à toi</td><td><Montant>{eur(-verse)}</Montant></td></tr>}
          {tenable > 0 && <tr><td>{a !== null ? 'Encore à te verser ce mois (versement tenable)' : 'À te verser (versement tenable)'}</td><td><Montant>{eur(-tenable)}</Montant></td></tr>}
          {/* Hors du mois courant, c'est `entrees − sorties` à l'euro ; au mois
              courant, l'arrivé compris et les dépenses comptées une fois. */}
          <tr><td><strong>Net du mois</strong></td><td><Montant>{eur(netActivite - verse - tenable)}</Montant></td></tr>
        </tbody>
      </table>
      {verse + tenable > 0 && (
        <p className={tr.indication}>
          Les barres ne portent que les charges de l’activité ; la courbe du disponible retire aussi ce qui va à toi.
        </p>
      )}
    </div>
  );
}
