import { type ReactNode, Suspense, useMemo, useRef, useState } from 'react';
import { useFaits } from '../../state/store';
import { dateDuJour, moisCourant } from '../../state/selecteurs';
import { etatPilote } from '../../state/selecteurs.pilote';
import { versementsConnus } from '../../state/selecteurs.flux';
import { etatProjection } from '../../state/selecteurs.argent';
import { fluxDUnAutreMois } from '../../state/selecteurs.flux';
import { type Periode, moisDessines } from '../../state/selecteurs.periode';
import { capaciteParMois } from '../../state/selecteurs.performance';
import { aujourdhuiDeTresorerie, tresorerieDeLAnnee } from '../../state/selecteurs.tresorerie';
import type { CapaciteDuMois } from '../../domain/calculs/capaciteVersement';
import type { Mois, Resolution } from '../../domain/types';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import { enKiloEuros } from '../format.kilo';
import { useConfidentialite } from '../useConfidentialite';
import { useLargeur } from '../useLargeur';
import { composantALaDemande } from '../composantALaDemande';
import { moyennesDeRemuneration, type Moyenne } from '../../domain/calculs/capaciteVersement.moyennes';
import { verseConnuAuMois } from '../../state/selecteurs.remuneration';
import { MOIS_COURTS, MOIS_LETTRES, rangDuMois } from './Activite.missions.titre';
import { CourbeDuDisponible } from './Tresorerie.graphe';
import { GrapheFlux } from './Tresorerie.flux';
import { capitale, moisSeul } from './Tresorerie.lecture';
import { etiquettePeriode } from './Activite.analyse.lecture';
import tr from './Tresorerie.module.css';
import rm from './Activite.analyse.remuneration.module.css';

/** Le détail d'un mois : deux écritures et un formulaire, téléchargés au premier mois ouvert. */
const DetailDuMois = composantALaDemande(() => import('./Activite.analyse.remuneration.mois')
  .then((m) => m.DetailDuMois), false);

/**
 * La rémunération dans l'Analyse (lot 52 quater) : la vue Année de la
 * Trésorerie y a déménagé — la Trésorerie ne dit plus que l'instant t, comme
 * le propriétaire l'a demandé le 6/12 (planche `analyse-periodes.html`).
 * Elle suit la période : l'exercice garde ses trois cartes (le disponible de
 * chaque fin de mois, ce qui est entré et sorti, la capacité de versement) ;
 * un trimestre ou un mois, la capacité de ses mois — et au pas « mois », le
 * flux de ce mois-là, qui n'avait plus d'écran depuis le lot 52 ter.
 */
export function Remuneration({ periode }: { readonly periode: Periode }) {
  const faits = useFaits((e) => e.faits);
  const maintenant = useMemo(() => new Date(), []);
  const dessines = useMemo(() => moisDessines(faits, periode, maintenant), [faits, periode, maintenant]);
  const colonnes = useMemo(() => {
    if (dessines === null) return [];
    const projection = etatProjection(faits, maintenant);
    const liste: { mois: Mois; c: Resolution<CapaciteDuMois> }[] = [];
    for (let a = Number(dessines.du.slice(0, 4)); a <= Number(dessines.au.slice(0, 4)); a += 1) {
      capaciteParMois(faits, maintenant, projection, a).forEach((c, i) => {
        const m = `${a}-${String(i + 1).padStart(2, '0')}` as Mois;
        if (m >= dessines.du && m <= dessines.au) liste.push({ mois: m, c });
      });
    }
    return liste;
  }, [faits, maintenant, dessines]);
  if (periode.pas === 'exercice') return <VueAnnee annee={Number(periode.debut.slice(0, 4))} />;
  const m0 = moisCourant(maintenant);
  return (
    <>
      <CarteCapacite
        colonnes={colonnes} indexCourant={colonnes.findIndex((x) => x.mois === m0)}
        verseConnu={versementsConnus(faits)} portee={etiquettePeriode(periode)}
      />
      {periode.pas === 'mois' && <CarteFluxDuMois m={periode.debut} />}
    </>
  );
}

/**
 * Le flux d'un mois passé ou à venir (`fluxDUnAutreMois`) : un mois passé en
 * CONSTAT — rentré, sorti, versé —, un mois à venir en ÉCHÉANCES. Ni l'un ni
 * l'autre n'a de versable : c'est celui de l'instant t, sur la Trésorerie.
 */
function CarteFluxDuMois({ m }: { readonly m: Mois }) {
  const faits = useFaits((e) => e.faits);
  const aujourdhui = dateDuJour();
  const f = useMemo(() => (m === aujourdhui.slice(0, 7) ? null : fluxDUnAutreMois(faits, m, aujourdhui)), [faits, m, aujourdhui]);
  if (f === null) return null;
  const passe = f.temps === 'passe';
  return (
    <section className={tr.carte} aria-labelledby="t-flux-mois">
      <div className={tr.entete}>
        <h2 id="t-flux-mois" className={tr.titreCarte}>Flux de trésorerie, {moisSeul(m)} {m.slice(0, 4)}</h2>
      </div>
      <ul className={tr.lignesFlux}>
        <li><span>{passe ? 'Encaissé' : 'Attendu'}</span><Montant>{eur(passe ? f.entrees.encaisse : f.entrees.attendu)}</Montant></li>
        {passe && f.entrees.attendu > 0 && (
          <li><span>▲ Échu, pas encore encaissé</span><Montant>{eur(f.entrees.attendu)}</Montant></li>
        )}
        <li><span>{passe ? 'Sorti (échéances réglées)' : 'À payer'}</span><Montant>{eur(passe ? f.sorties.regle : f.sorties.total)}</Montant></li>
        {passe && (
          <li>
            <span>Versé sur ton compte perso</span>
            {f.verse === null ? <span>inconnu — aucun relevé suivi</span> : <Montant>{eur(f.verse)}</Montant>}
          </li>
        )}
      </ul>
    </section>
  );
}

/**
 * La vue « Année <N> » : on y relit le passé — le disponible de chaque fin de
 * mois, ce qui est entré et sorti, et ce que chaque mois autorisait à se
 * verser. Une maquette ne la dessine pas : elle reprend les graphes de la vue
 * douze mois, sur l'année civile, et la capacité de versement restylée planche.
 *
 * Les mois clos sont constatés ; les mois à venir sont ceux de la projection
 * — la même —, et au-delà de ses douze mois rien n'est prévu.
 */
function VueAnnee({ annee }: { readonly annee: number }) {
  const faits = useFaits((e) => e.faits);
  const [confidentiel] = useConfidentialite();
  const cadre = useRef<HTMLDivElement>(null);
  const largeur = useLargeur(cadre) ?? 1076;
  const maintenant = useMemo(() => new Date(), []);
  const m0 = moisCourant(maintenant);
  const mois = useMemo(() => tresorerieDeLAnnee(faits, annee, maintenant), [faits, annee, maintenant]);
  const aujourdhui = useMemo(() => aujourdhuiDeTresorerie(faits, maintenant), [faits, maintenant]);
  const capacites = useMemo(
    () => capaciteParMois(faits, maintenant, etatProjection(faits, maintenant), annee), [faits, maintenant, annee]
  );
  const courante = annee === maintenant.getFullYear();
  // Foyer incomplet au barème (lot fiscal) : le tenable est nul, la phrase ne le prétend pas pris.
  const foyerIncomplet = useMemo(() => etatPilote(faits, faits.echeances, maintenant).foyerIncomplet !== null, [faits, maintenant]);
  const indexCourant = mois.findIndex((m) => m.mois === m0);

  return (
    <>
      <section className={tr.carte} aria-labelledby="t-annee">
        <div className={tr.entete}>
          <h2 id="t-annee" className={tr.titreCarte}>Ton disponible en {annee}</h2>
        </div>
        <p className={tr.sousTitre}>
          Le disponible de chaque fin de mois — le solde moins ce qui est dû —, recalculé depuis les faits de
          ce soir-là. {courante ? (foyerIncomplet ? 'Les mois à venir sont prévus, sans versement : ton foyer fiscal est incomplet.' : 'Les mois à venir sont prévus, ton versement tenable pris chaque mois.') : ''}
        </p>
        <div className={tr.cadre} ref={cadre}>
          <CourbeDuDisponible
            mois={mois}
            aujourdhui={courante ? { date: dateDuJour(maintenant), mois: m0, ...aujourdhui } : null}
            reserve={faits.reserve}
            pointBas={null}
            si={null}
            largeur={largeur}
            confidentiel={confidentiel}
            libelleSi={null}
          />
        </div>
      </section>

      <GrapheFlux
        mois={mois.filter((m) => m.disponible !== null || m.entrees > 0 || m.chargesActivite > 0)}
        titre={`Ce qui est entré et sorti en ${annee}`}
        entrees="entrées"
        initial={Math.max(0, indexCourant >= 0 ? indexCourant - 1 : 11)}
        aujourdhui={dateDuJour(maintenant)}
      />

      <CarteCapacite
        colonnes={capacites.map((c, i) => ({ mois: `${annee}-${String(i + 1).padStart(2, '0')}` as Mois, c }))}
        indexCourant={indexCourant} verseConnu={versementsConnus(faits)} portee={`Période : exercice ${annee}`}
      />
    </>
  );
}

/**
 * Ce que chaque mois autorisait à se verser, et ce qu'on s'est versé.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE VERSÉ SE LIT À L'INTÉRIEUR DE LA BARRE DE CAPACITÉ
 * ─────────────────────────────────────────────────────────────────────────
 *
 * C'est la leçon du handoff (`CLAUDE.md`) : deux barres côte à côte laissent
 * l'œil faire la comparaison ; imbriquées, elles répondent d'un coup à « me
 * suis-je versé plus que ce mois-là ne rapportait ». Le versé est un enfant de
 * la capacité, en pourcentage d'elle : au-delà de 100 %, il déborde — et c'est
 * exactement ce qu'il faut voir.
 *
 * Un mois à venir n'a aucun versé (`null`, jamais zéro) et sa barre est
 * hachurée ; un mois dont le taux se dérobe garde sa colonne, vide, avec son
 * motif — la retirer décalerait les onze autres.
 */
function CarteCapacite(
  { colonnes, indexCourant, verseConnu, portee }: {
    readonly colonnes: readonly { readonly mois: Mois; readonly c: Resolution<CapaciteDuMois> }[];
    readonly indexCourant: number;
    readonly verseConnu: boolean;
    readonly portee: string;
  }
) {
  const capacites = colonnes.map((x) => x.c);
  // Une colonne par mois de la période : douze, trois, une — ou toutes depuis la création.
  const n = Math.max(1, colonnes.length);
  const cadre = useRef<HTMLDivElement>(null);
  const etroit = (useLargeur(cadre) ?? 1076) < 600;
  const valeurs = capacites.flatMap((c) => (c.statut === 'refuse' ? [] : [c.valeur]));
  const maximum = Math.max(1, ...valeurs.map((v) => Math.max(v.capacite, v.verse ?? 0)));
  const hauteur = (v: number): string => `${Math.max(0, (v / maximum) * 100)}%`;
  const libelle = (m: Mois): string => (etroit ? MOIS_LETTRES : MOIS_COURTS)[rangDuMois(m)] ?? m;
  const faits = useFaits((e) => e.faits);
  const m0 = useMemo(() => moisCourant(new Date()), []);
  const moyennes = useMemo(
    () => moyennesDeRemuneration(colonnes, m0, (m) => verseConnuAuMois(faits, m)), [colonnes, m0, faits]
  );
  const [ouvert, setOuvert] = useState<Mois | null>(null);
  /*
   * Un mois vécu s'ouvre, le mois en cours compris ; un mois projeté non : il
   * n'a rien à trancher, et rien ne s'y verse encore. Un mois qui s'abstient
   * sur son taux s'ouvre aussi — ses versements, eux, sont réels.
   */
  const colonne = (m: Mois | undefined, classe: string | undefined, contenu: ReactNode, cle: string | number) =>
    (m !== undefined && m <= m0 ? (
      <button key={cle} type="button" className={`${classe} ${rm.colonneBouton}`} aria-haspopup="dialog"
        onClick={() => setOuvert(m)}>
        {contenu}
      </button>
    ) : <div key={cle} className={classe}>{contenu}</div>);

  return (
    <section className={tr.carte} aria-labelledby="t-capacite">
      <div className={tr.entete}>
        <h2 id="t-capacite" className={tr.titreCarte}>Rémunération&nbsp;: capacité et versé</h2>
        <p className={tr.legende}>
          <span><i className={tr.point} style={{ background: 'var(--bar-soft)' }} aria-hidden="true" />capacité du mois</span>
          <span><i className={tr.point} style={{ background: 'var(--green)' }} aria-hidden="true" />versé, à l’intérieur</span>
        </p>
      </div>
      <p className={tr.sousTitre}>{portee} · ce que chaque mois te permettait de te verser{etroit ? ', en milliers d’euros' : ''}</p>
      <div className={tr.capacite} ref={cadre} style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {capacites.map((c, i) => {
          if (c.statut === 'refuse') {
            return colonne(colonnes[i]?.mois, tr.colonne, (
              <>
                <span className={tr.valeurCapacite}>—</span>
                <span className={tr.barres} aria-hidden="true" />
                <span className={tr.moisCapacite}>
                  {(() => { const m = colonnes[i]?.mois; return m === undefined ? '' : libelle(m); })()}
                  {/* Le motif d'un mois qui s'abstient, pour qui ne voit pas
                      la colonne vide : un tiret seul ne dit rien. */}
                  <span className={tr.horsEcran}> : {c.motif}{colonnes[i]?.mois !== undefined && colonnes[i].mois <= m0 ? ' — voir ses versements' : ''}</span>
                </span>
              </>
            ), i);
          }
          const v = c.valeur;
          const futur = v.nature === 'projete';
          return colonne(v.mois, tr.colonne, (
            <>
              {/* Lot 70 (P10) : au téléphone, les montants manquaient — douze
                  colonnes de 25 px ne tiennent pas « 3,6 k€ ». Le nombre seul, en
                  milliers, et l'unité dite une fois dans le sous-titre. */}
              {/* Le montant et le mois visibles se taisent pour le lecteur d'écran :
                  la phrase hors écran les redit en entier, et nomme le bouton
                  « Mars : … » plutôt que « 2,3 k€ mars Mars : … ». */}
              <span className={etroit ? `${tr.valeurCapacite} ${tr.valeurCapaciteEtroite}` : tr.valeurCapacite} aria-hidden="true">
                <Montant>{etroit ? enMilliers(v.capacite) : enKiloEuros(v.capacite)}</Montant>
              </span>
              <span className={tr.barres} aria-hidden="true">
                <span
                  className={`${tr.barreCapacite} ${futur ? tr.barreCapaciteFuture : ''}`}
                  style={{ height: hauteur(v.capacite) }}
                >
                  {v.verse !== null && v.verse > 0 && (
                    <span className={tr.barreVerse}
                      style={{ height: `${Math.min(200, (v.verse / Math.max(1, v.capacite)) * 100)}%` }} />
                  )}
                  {/* Le versé qui dépasse la capacité sortait de sa barre sans que
                      rien ne marque où elle s'arrêtait : mars se lisait « versé
                      dans la capacité ». Le trait la redessine par-dessus. */}
                  {v.verse !== null && v.verse > v.capacite && v.capacite > 0 && <span className={rm.depasse} />}
                </span>
              </span>
              <span className={i === indexCourant ? `${tr.moisCapacite} ${tr.moisCapaciteCourant}` : tr.moisCapacite}>
                <span className={rm.moisLien} aria-hidden="true">{libelle(v.mois)}</span>
                {/* Les nombres pour qui ne voit pas les barres : masqués en mode
                    discret comme le reste de l'écran. */}
                <span className={tr.horsEcran}>
                  {capitale(moisSeul(v.mois))} : <Montant>{eur(v.capacite)}</Montant> de capacité
                  {v.verse === null ? ', mois à venir' : <>, <Montant>{eur(v.verse)}</Montant> versés{v.verse > v.capacite ? ', au-delà de la capacité' : ''} — voir ses versements</>}
                </span>
              </span>
            </>
          ), v.mois);
        })}
      </div>
      <p className={rm.moyennes}>
        <span>Capacité moyenne avant impôt <LigneMoyenne moyenne={moyennes.capacite} unite="mois terminé" /></span>
        <span>Versé moyen <LigneMoyenne moyenne={moyennes.verse} unite="mois connu" /></span>
      </p>
      {ouvert !== null && (
        <Suspense fallback={null}><DetailDuMois m={ouvert} onFermer={() => setOuvert(null)} /></Suspense>
      )}
      <p className={tr.notePied}>
        Touche un mois passé pour voir ses versements, en ajouter un ou trancher ton relevé.
        La capacité d’un mois&nbsp;: son encaissé, moins les cotisations au taux de ce mois-là, moins ses
        dépenses. Au barème, l’impôt sur le revenu n’y est pas retiré&nbsp;: il se met de côté à part, et compte
        dans le dû. Les mois à venir sont hachurés, sans versé.
        {!verseConnu && <> Aucun relevé n’est importé&nbsp;: le versé est <strong>inconnu</strong>, et non nul.</>}
      </p>
    </section>
  );
}

/**
 * Une moyenne et le nombre de mois qui la portent : « 2 300 € sur 3 mois
 * connus » ne se lit pas comme sur douze. Sans mois, le motif — jamais zéro.
 */
function LigneMoyenne({ moyenne, unite }: { readonly moyenne: Moyenne; readonly unite: string }) {
  if (moyenne.valeur === null) return <>— <small>({moyenne.motif})</small></>;
  return <><b><Montant>{eur(moyenne.valeur)}</Montant></b> <small>sur {moyenne.mois} {moyenne.mois > 1 ? unite.replace(/(\S+)$/, '$1s') : unite}</small></>;
}

/** « 3,6 » : des milliers d'euros, à un chiffre après la virgule — l'unité est dite par le sous-titre. */
function enMilliers(valeur: number): string {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(Math.round(valeur / 100) / 10);
}
