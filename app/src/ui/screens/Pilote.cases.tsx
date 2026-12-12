import { Suspense, lazy, useMemo } from 'react';
import { useTelephone } from '../useTelephone';
import { enK, graduationsDe } from '../graduations';
import type { SujetATraiter } from '../../domain/calculs/aTraiter';
import type { Faits } from '../../state/schema';
import { activiteDeLAnnee } from '../../state/selecteurs.activite.annee';
import { type TresorerieDouzeMois, tresorerieDouzeMois } from '../../state/selecteurs.tresorerie';
import { obligationsEntre } from '../../state/selecteurs.obligations';
import { useFaits } from '../../state/store';
import { decaler } from '../../domain/calculs/calendrier';
import type { DateISO } from '../../domain/types';
import { dateDuJour } from '../../state/selecteurs';
import { SIGNES } from '../components/Statut';
import { cheminMonotone } from '../components/courbe';
import { Montant } from '../components/Montant';
import { VerserSurMonCompte } from '../components/VerserSurMonCompte';
import { FoyerAIncompleter } from '../components/FoyerAIncompleter';
import { eur, formaterJours } from '../format';
import { MOIS_COURTS, jourEtMoisLong, rangDuMois, titreDuCarnet } from './Activite.missions.titre';
import { aDeclarerAPayer, dateDe, etapeQuiAttend, montantLisible, pastilleDe } from './Obligations.lecture';
import { signeAffiche } from './Obligations.signe';
import { moisEtAnnee, moisSeul } from './Tresorerie.lecture';
import styles from './Pilote.cases.module.css';
import { CaseSemaine } from './Pilote.semaine';

/** L'horizon de la liste d'Obligations : la case en montre le début, pas une autre liste. */
const HORIZON_JOURS = 366;

const ATraiter = lazy(() => import('./Pilote.decisions').then((m) => ({ default: m.ATraiter })));

/*
 * Un seul calcul des douze mois pour le héros ET pour la case : ils lisent le
 * même `tresorerieDouzeMois`, et le refaire deux fois refaisait deux fois le
 * planning de douze mois — deux versements tenables possibles pour les mêmes
 * faits (le défaut que la Trésorerie a déjà éprouvé).
 */
const memo = new WeakMap<Faits, TresorerieDouzeMois>();
function douzeMois(faits: Faits): TresorerieDouzeMois {
  const connu = memo.get(faits);
  if (connu !== undefined) return connu;
  const t = tresorerieDouzeMois(faits, new Date());
  memo.set(faits, t);
  return t;
}

/** Le versement tenable et le geste de verser, à droite du héros. */
export function DroiteDuHeros() {
  const faits = useFaits((e) => e.faits);
  const t = useMemo(() => douzeMois(faits), [faits]);
  const { versementTenable: v, moisContraignant: m } = t;
  if (t.foyerIncomplet !== null) {
    return (
      <div className={styles.tenable}>
        <span className={styles.etiquette}>Tenable chaque mois</span>
        <p className={styles.texte}>
          L’impôt de ton foyer n’est pas encore calculable&nbsp;: rien ne s’affiche plutôt qu’un montant
          qui le compterait pour zéro. <FoyerAIncompleter manquants={t.foyerIncomplet} />
        </p>
      </div>
    );
  }
  return (
    <div className={styles.tenable}>
      <span className={styles.etiquette}>Tenable chaque mois</span>
      {v > 0
        ? (
          <>
            <p className={styles.grand}><Montant>{eur(v)}</Montant> <span className={styles.petit}>par mois</span></p>
            <p className={styles.texte}>
              {m === null ? 'sur les douze mois à venir' : <>jusqu’en {moisEtAnnee(m)} — c’est ce mois-là qui limite</>}
            </p>
          </>
        )
        : <p className={styles.texte}>Rien n’est tenable chaque mois sur les douze à venir.</p>}
      {/* Au téléphone, la phrase de la maquette sous le bouton : l'encadré du
          bureau y repousserait le reste de l'écran de 250 px. */}
      {v > 0 && (
        <p className={`${styles.texte} ${styles.phrase}`}>
          Tenable : <Montant>{eur(v)}</Montant> par mois{m === null ? '' : <> jusqu’en {moisEtAnnee(m)}</>}.
        </p>
      )}
      <VerserSurMonCompte versable={t.tresorerie.versable} bouton={(ouvrir) => (
        <button type="button" className={styles.verser} onClick={ouvrir}>Verser sur mon compte</button>
      )} />
    </div>
  );
}

/** Les quatre réponses : douze mois, activité, échéances, à faire. */
export function Cases({ sujets }: { readonly sujets: readonly SujetATraiter[] | null }) {
  const faits = useFaits((e) => e.faits);
  const t = useMemo(() => douzeMois(faits), [faits]);
  const telephone = useTelephone();
  const aFaire = (
    <div className={styles.cellule}>
      <Suspense fallback={<section className={styles.case} aria-busy="true" />}>
        <ATraiter sujets={sujets} />
      </Suspense>
    </div>
  );
  /* Au téléphone, « À faire » suit « À déclarer, à payer » (maquette
     `pilote-telephone`). Rendu dans CET ordre, et non replacé en CSS : un
     `order` déplace la case pour l'œil seulement — le Tab et le lecteur
     d'écran la lisaient encore après « Cette semaine » (avis du lot 30). */
  if (telephone) {
    return (
      <div className={styles.grille}>
        <CaseDouzeMois t={t} />
        <CaseActivite />
        <CaseEcheances />
        {aFaire}
        <CaseSemaine />
      </div>
    );
  }
  return (
    <div className={styles.grille}>
      <CaseDouzeMois t={t} />
      <CaseActivite />
      {/* « Cette semaine » sous « À déclarer, à payer », dans la même colonne :
          posée comme cinquième case, elle tomberait sous la plus haute des deux
          (« À faire ») et laisserait un trou à gauche (planche du lot 44). */}
      <div className={styles.pile}>
        <CaseEcheances />
        <CaseSemaine />
      </div>
      {/* Une cellule à part : la carte des décisions porte une règle de page
          (`grid-column: 1 / -1`, d'avant le lot 52) qui la sortirait de la
          grille et laisserait un trou à côté des échéances. */}
      {aFaire}
    </div>
  );
}

const LARGEUR = 520;
const HAUT = 120;

function CaseDouzeMois({ t }: { readonly t: TresorerieDouzeMois }) {
  const points = t.mois.flatMap((m, i) => (m.disponible === null ? [] : [{ i, nature: m.nature, v: Number(m.disponible) }]));
  const valeurs = points.map((p) => p.v);
  const reserve = Number(t.reserve);
  const bas = Math.min(0, reserve, ...valeurs);
  const haut = Math.max(reserve, ...valeurs, 1);
  const n = Math.max(1, t.mois.length - 1);
  const x = (i: number): number => 8 + (i / n) * (LARGEUR - 16);
  const y = (v: number): number => HAUT - 10 - ((v - bas) / Math.max(1, haut - bas)) * (HAUT - 24);
  const constates = points.filter((p) => p.nature === 'constate');
  const prevus = points.filter((p) => p.nature === 'prevu');
  const trace = (ps: typeof points): string => cheminMonotone(ps.map((p) => ({ x: x(p.i), y: y(p.v) })));
  const dernierConstate = constates[constates.length - 1];
  // Le tracé prévu part du dernier constaté : la courbe ne saute pas.
  const prevuDepuis = dernierConstate === undefined ? prevus : [dernierConstate, ...prevus];
  const tout = [...constates, ...prevus];
  const aplat = tout.length > 1
    ? `${trace(tout)} L${x(tout[tout.length - 1]?.i ?? 0)},${HAUT} L${x(tout[0]?.i ?? 0)},${HAUT} Z`
    : '';
  const iAuj = t.mois.findIndex((m) => m.mois === t.moisCourant);
  // « Aujourd'hui » se place à son jour DANS le mois : entre la fin du mois
  // dernier (constatée) et la fin de celui-ci (prévue), comme la Trésorerie.
  // Posé sur la fin du mois courant, il faisait croire que le trait plein
  // s'arrêtait un mois trop tôt.
  const jourDuMois = Number(t.aujourdhui.slice(8, 10));
  const joursDuMois = new Date(Number(t.moisCourant.slice(0, 4)), Number(t.moisCourant.slice(5, 7)), 0).getDate();
  const xAuj = iAuj < 0 ? 0 : x(iAuj - 1 + jourDuMois / joursDuMois);
  const posAuj = iAuj < 0 ? null : (xAuj / LARGEUR) * 100;
  const graduations = graduationsDe(bas, haut);
  return (
    <section className={styles.case} aria-labelledby="case-douze">
      <div className={styles.entete}>
        <h2 id="case-douze" className={styles.titre}>Ton disponible, douze mois devant</h2>
        <a className={styles.lien} href="#/tresorerie">Détail</a>
      </div>
      <p className={styles.texte}>
        {t.pointBas === null ? 'Pas de point bas sur les douze mois.' : (
          <>Point bas <Montant>{eur(t.pointBas.montant)}</Montant> en {moisSeul(t.pointBas.mois)}
            {t.versementTenable > 0 && <>, si tu te verses <Montant>{eur(t.versementTenable)}</Montant> par mois</>}.</>
        )}
        {t.foyerIncomplet !== null && <> ◇ Sans ton impôt sur le revenu, pas encore calculable.</>}
      </p>
      {/* Décorative : ses nombres sont dits au-dessus, et la Trésorerie porte
          le détail mois par mois. Une courbe sans axe ne se lit pas au lecteur
          d'écran — l'axe ci-dessous est donc dessiné pour l'œil seulement. */}
      <div className={styles.graphe} aria-hidden="true">
        <svg className={styles.courbe} viewBox={`0 0 ${LARGEUR} ${HAUT}`} preserveAspectRatio="none">
          {graduations.map((v) => (
            <line key={v} className={styles.grille3} x1="0" x2={LARGEUR} y1={y(v)} y2={y(v)} />
          ))}
          <path className={styles.aplat} d={aplat} />
          <line className={styles.reserve} x1="0" x2={LARGEUR} y1={y(reserve)} y2={y(reserve)} />
          {posAuj !== null && <line className={styles.auj} x1={xAuj} x2={xAuj} y1="0" y2={HAUT} />}
          {constates.length > 1 && <path className={styles.constate} d={trace(constates)} />}
          {prevuDepuis.length > 1 && <path className={styles.prevu} d={trace(prevuDepuis)} />}
        </svg>
        {graduations.map((v) => (
          <span key={v} className={styles.graduation} style={{ top: `${(y(v) / HAUT) * 120}px` }}>{enK(v)}</span>
        ))}
        {posAuj !== null && <span className={styles.pastilleAuj} style={{ left: `${posAuj}%` }}>auj.</span>}
        <span className={styles.etiqReserve}>réserve <Montant>{eur(t.reserve)}</Montant></span>
        {t.pointBas !== null && (
          <span className={styles.etiqBas}>point bas · <Montant>{eur(t.pointBas.montant)}</Montant> en {moisSeul(t.pointBas.mois)}</span>
        )}
        <div className={styles.axe} data-axe="">
          {t.mois.map((m, i) => (
            <span key={m.mois} className={i === iAuj ? styles.axeCourant : undefined}>
              {i % 3 === (iAuj < 0 ? 0 : iAuj % 3) ? MOIS_COURTS[rangDuMois(`${m.mois}-01`)] : ''}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

/*
 * La case Activité (lot 52 quater, planche validée le 6/12) : deux mesures sur
 * deux bases, jamais deux pourcentages côte à côte — le taux d'occupation à ce
 * jour (le fait sur l'ouvré), puis l'objectif de l'année en jours (fait + signé
 * sur ce qu'on vise), puis le chiffre d'affaires encaissé et projeté. Elle
 * mène à l'Analyse, où l'année se lit en détail.
 */
function CaseActivite() {
  const faits = useFaits((e) => e.faits);
  const a = useMemo(() => activiteDeLAnnee(faits), [faits]);
  const { occupation: occ, objectif: o } = a;
  const date = jourEtMoisLong(a.aujourdhui, a.aujourdhui);
  // La barre déborde au-delà de l'objectif : le « à trouver » disparaît, le reste se dit.
  const total = Math.max(o.vises, o.faits + o.signes, 1);
  return (
    <section className={styles.case} aria-labelledby="case-activite">
      <div className={styles.entete}>
        <h2 id="case-activite" className={styles.titre}>Activité</h2>
        <a className={styles.lien} href="#/activite/analyse">Analyse</a>
      </div>
      <p className={styles.lab}>Taux d’occupation, au {date}</p>
      <div className={styles.occ}>
        <p className={styles.grand}>{occ.taux === null ? '—' : `${Math.round(occ.taux * 100)} %`}</p>
        <span className={styles.texte}>
          {occ.taux === null ? 'Aucun jour ouvré encore.' : `${formaterJours(occ.travailles)} j sur ${formaterJours(occ.ouvrables)} j ouvrés`}
        </span>
      </div>
      <div className={styles.sep} />
      <p className={styles.lab}>Objectif {a.annee} · {formaterJours(Math.round(o.vises))} jours</p>
      <div className={styles.barre} aria-hidden="true">
        {o.faits > 0 && <i className={styles.fait} style={{ flex: o.faits / total }} />}
        {o.signes > 0 && <i className={styles.hach} style={{ flex: o.signes / total }} />}
        {o.aTrouver > 0 && <i className={styles.vide} style={{ flex: o.aTrouver / total }} />}
      </div>
      <div className={styles.ligne}>
        <span>Faits <b>{formaterJours(o.faits)} j</b></span>
        <span>Signés <b>{formaterJours(o.signes)} j</b></span>
        <span>À trouver <b>{formaterJours(Math.round(o.aTrouver * 2) / 2)} j</b></span>
      </div>
      <p className={styles.texte}>
        {titreDuCarnet(a.visibilite, a.aujourdhui).replace(/\.$/, '')}
        {o.part !== null && ` · ${Math.round(o.part * 100)} % de l’objectif atteint ou signé`}
        {o.depuis !== null && ` · depuis ${moisEtAnnee(o.depuis)}, repos au prorata`}
      </p>
      <div className={styles.duo}>
        <div>
          <p className={styles.lab}>CA encaissé</p>
          <p className={styles.v}><Montant>{eur(a.encaisse)}</Montant></p>
          <p className={styles.texte}>du 1ᵉʳ janvier à ce jour</p>
        </div>
        <div>
          <p className={styles.lab}>CA projeté 31/12</p>
          <p className={styles.v}>≈&nbsp;<Montant>{eur(a.projete)}</Montant></p>
          <p className={styles.texte}>factures émises et planning signé</p>
        </div>
      </div>
    </section>
  );
}

function CaseEcheances() {
  const faits = useFaits((e) => e.faits);
  const aujourdhui = dateDuJour();
  const lignes = useMemo(
    () => aDeclarerAPayer(obligationsEntre(faits, '1970-01-01' as DateISO, decaler(aujourdhui, HORIZON_JOURS), aujourdhui)),
    [faits, aujourdhui]
  );
  return (
    <section className={styles.case} aria-labelledby="case-echeances">
      <div className={styles.entete}>
        <h2 id="case-echeances" className={styles.titre}>À déclarer, à payer</h2>
        <a className={styles.lien} href="#/obligations">Tout</a>
      </div>
      {lignes.length === 0
        ? <p className={styles.texte}>Rien à déclarer ni à payer d’ici un an.</p>
        : (
          <ul className={styles.liste}>
            {lignes.map((o) => {
              const date = dateDe(o);
              const pastille = pastilleDe(o, aujourdhui);
              const montant = montantLisible(o, eur);
              // Le jour d'une limite inconnue (une CA3 sans nom) ne s'invente pas.
              const jourInconnu = etapeQuiAttend(o)?.limite.statut === 'refuse';
              /* Le signe seulement quand l'état appelle quelque chose : la
                 maquette écrit « ◇ à déclarer » mais « déclarable le 1ᵉʳ
                 juillet » sans rond — un ○ devant chaque ligne à venir ne
                 distinguerait plus rien. */
              const signe = pastille.signe !== undefined ? signeAffiche(pastille)
                : pastille.ton === 'neutre' ? null : SIGNES[pastille.ton];
              return (
                <li key={o.id}>
                  <span className={styles.date} aria-hidden="true">
                    <b>{jourInconnu ? '—' : Number(date.slice(8, 10))}</b>
                    {MOIS_COURTS[rangDuMois(date)]}
                  </span>
                  <span className={styles.quoi}>
                    {/* Un jour inconnu ne se lit pas plus qu'il ne s'affiche : la tuile
                        dit « — », la voix dit « jour à confirmer » (règle d'Obligations). */}
                    <span className={styles.horsEcran}>
                      {jourInconnu ? `${MOIS_COURTS[rangDuMois(date)]} ${date.slice(0, 4)}, jour à confirmer` : jourEtMoisLong(date, aujourdhui)} —{' '}
                    </span>
                    {o.libelle}
                    <small>
                      {signe === null ? null : <span className={styles.signe} aria-hidden="true">{signe}</span>}
                      {minusculeInitiale(pastille.libelle)}
                    </small>
                  </span>
                  <span className={styles.montant}>{montant === '—' ? '—' : <Montant>{montant}</Montant>}</span>
                </li>
              );
            })}
          </ul>
        )}
    </section>
  );
}

/** « Déclarable le 1ᵉʳ juillet » se lit en sous-ligne : « déclarable le 1ᵉʳ juillet ». */
const minusculeInitiale = (s: string): string => s.charAt(0).toLocaleLowerCase('fr') + s.slice(1);

/**
 * Les gestes fréquents, sous le chiffre — au téléphone seulement
 * (`pilote-telephone.html`). Des liens, pas des boutons : une adresse se copie,
 * s'ouvre dans un autre onglet, se met en favori.
 *
 * Au bureau, « À faire » et « + Nouveau » portent les mêmes gestes ; une
 * rangée de plus au-dessus du chiffre le repousserait, et le chiffre décide.
 */
const GESTES = [
  { libelle: 'Ma journée', href: '#/activite' },
  { libelle: 'Achat en photo', href: '#/achats/photo' },
  { libelle: 'Compte rendu', href: '#/activite/compte-rendu' },
  { libelle: 'Facture du mois', href: '#/facture/nouvelle' }
] as const;

export function GestesDuTelephone() {
  return (
    <nav className={styles.gestes} aria-label="Gestes fréquents">
      {GESTES.map((g) => <a key={g.href} className={styles.geste} href={g.href}>{g.libelle}</a>)}
    </nav>
  );
}
