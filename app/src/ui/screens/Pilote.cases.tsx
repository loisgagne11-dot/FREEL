import { Suspense, lazy, useMemo } from 'react';
import type { SujetATraiter } from '../../domain/calculs/aTraiter';
import type { Faits } from '../../state/schema';
import { etatDuCarnet } from '../../state/selecteurs.carnet';
import { type TresorerieDouzeMois, tresorerieDouzeMois } from '../../state/selecteurs.tresorerie';
import { useFaits } from '../../state/store';
import { cheminMonotone } from '../components/courbe';
import { Montant } from '../components/Montant';
import { VerserSurMonCompte } from '../components/VerserSurMonCompte';
import { eur, formaterJours } from '../format';
import { MOIS_COURTS, jourEtMoisLong, rangDuMois, titreDuCarnet } from './Activite.missions.titre';
import { moisEtAnnee, moisSeul } from './Tresorerie.lecture';
import styles from './Pilote.cases.module.css';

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
  return (
    <div className={styles.grille}>
      <CaseDouzeMois t={t} />
      <CaseActivite />
      <CaseEcheances t={t} />
      {/* Une cellule à part : la carte des décisions porte une règle de page
          (`grid-column: 1 / -1`, d'avant le lot 52) qui la sortirait de la
          grille et laisserait un trou à côté des échéances. */}
      <div className={styles.cellule}>
        <Suspense fallback={<section className={styles.case} aria-busy="true" />}>
          <ATraiter sujets={sujets} />
        </Suspense>
      </div>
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
      </p>
      {/* Décorative : ses nombres sont dits au-dessus, et la Trésorerie porte
          le détail mois par mois. Une courbe sans axe ne se lit pas au lecteur
          d'écran — l'axe ci-dessous est donc dessiné pour l'œil seulement. */}
      <div className={styles.graphe} aria-hidden="true">
        <svg className={styles.courbe} viewBox={`0 0 ${LARGEUR} ${HAUT}`} preserveAspectRatio="none">
          <path className={styles.aplat} d={aplat} />
          <line className={styles.reserve} x1="0" x2={LARGEUR} y1={y(reserve)} y2={y(reserve)} />
          {posAuj !== null && <line className={styles.auj} x1={xAuj} x2={xAuj} y1="0" y2={HAUT} />}
          {constates.length > 1 && <path className={styles.constate} d={trace(constates)} />}
          {prevuDepuis.length > 1 && <path className={styles.prevu} d={trace(prevuDepuis)} />}
        </svg>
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

function CaseActivite() {
  const faits = useFaits((e) => e.faits);
  const etat = useMemo(() => etatDuCarnet(faits), [faits]);
  const { carnet, visibilite, occupation } = etat;
  const c = occupation.chiffres;
  // Les quatre prochains mois : les jours que le carnet signé y couvre, à la
  // même échelle. `null` (au-delà de tout contrat) reste un trou, pas un zéro.
  const prochains = etat.mois.slice(0, 4).map((m, i) => ({ m, j: etat.joursSignes[i] ?? null }));
  const maxJ = Math.max(1, ...prochains.map((p) => p.j ?? 0));
  return (
    <section className={styles.case} aria-labelledby="case-activite">
      <div className={styles.entete}>
        <h2 id="case-activite" className={styles.titre}>Activité</h2>
        <a className={styles.lien} href="#/activite">Carnet</a>
      </div>
      <p className={styles.grand}>
        {carnet.signees === 0 ? '—' : `${formaterJours(carnet.jours)} ${carnet.jours > 1 ? 'jours' : 'jour'}`}
      </p>
      <p className={styles.texte}>
        {carnet.signees > 0 && carnet.jours > 0 && <><Montant>{eur(carnet.euros)}</Montant> à produire · </>}
        {titreDuCarnet(visibilite, etat.aujourdhui)}
        {visibilite.type === 'date' && visibilite.aPreparer && ' ◇ À préparer'}
      </p>
      {carnet.signees > 0 && (
        <ul className={styles.mois} aria-label="Jours signés par mois">
          {prochains.map((p) => (
            <li key={p.m}>
              <span>{MOIS_COURTS[rangDuMois(`${p.m}-01`)]}</span>
              <i className={styles.piste} aria-hidden="true">
                <b style={{ width: `${((p.j ?? 0) / maxJ) * 100}%` }} />
              </i>
              <span className={styles.montant}>{p.j === null ? '—' : `${formaterJours(p.j)} j`}</span>
            </li>
          ))}
        </ul>
      )}
      <p className={styles.texte}>
        {c.occupation === null ? 'Aucun jour ouvré ce mois-ci.'
          : `Occupation du mois : ${Math.round(c.occupation * 100)} % — ${formaterJours(c.joursTravailles)} jours sur ${formaterJours(c.joursOuvrables)} ouvrés.`}
      </p>
    </section>
  );
}

function CaseEcheances({ t }: { readonly t: TresorerieDouzeMois }) {
  const prochaines = t.du
    .filter((l) => l.prochaine !== null && l.montant > 0)
    .sort((a, b) => String(a.prochaine).localeCompare(String(b.prochaine)))
    .slice(0, 3);
  const nom = { urssaf: 'URSSAF et formation', impot: 'Impôt sur le revenu', tva: 'TVA', cfe: 'CFE' } as const;
  return (
    <section className={styles.case} aria-labelledby="case-echeances">
      <div className={styles.entete}>
        <h2 id="case-echeances" className={styles.titre}>Prochaines échéances</h2>
        <a className={styles.lien} href="#/obligations">Tout voir</a>
      </div>
      {prochaines.length === 0
        ? <p className={styles.texte}>Aucune échéance datée à venir.</p>
        : (
          <ul className={styles.liste}>
            {prochaines.map((l) => (
              <li key={l.cle}>
                {/* La date d'abord, comme la tuile de la maquette : on lit ce
                    qui tombe et quand, avant ce que c'est. */}
                <span className={styles.date} aria-hidden="true">
                  <b>{l.prochaine === null ? '' : Number(l.prochaine.slice(8, 10))}</b>
                  {l.prochaine === null ? '' : MOIS_COURTS[rangDuMois(l.prochaine)]}
                </span>
                {/* La date est dans la tuile : la redire en sous-ligne la comptait deux fois.
                    Pour qui ne voit pas la tuile (aria-hidden), le nom porte la date. */}
                <span className={styles.quoi}>
                  {nom[l.cle]}
                  <small className={styles.horsEcran}>{l.prochaine === null ? '' : jourEtMoisLong(l.prochaine, t.aujourdhui)}</small>
                </span>
                <span className={styles.montant}><Montant>{eur(l.montant)}</Montant></span>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}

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
  { libelle: 'Achat en photo', href: '#/achats/depense' },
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
