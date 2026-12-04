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
import { jourEtMoisLong, titreDuCarnet } from './Activite.missions.titre';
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
            <p className={styles.grand}><Montant>{eur(v)}</Montant> <span className={styles.texte}>par mois</span></p>
            <p className={styles.texte}>
              {m === null ? 'sur les douze mois à venir' : <>jusqu’en {moisEtAnnee(m)} — c’est ce mois-là qui limite</>}
            </p>
          </>
        )
        : <p className={styles.texte}>Rien n’est tenable chaque mois sur les douze à venir.</p>}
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
  const bas = Math.min(0, Number(t.reserve), ...valeurs);
  const haut = Math.max(Number(t.reserve), ...valeurs, 1);
  const x = (i: number): number => 8 + (i / Math.max(1, t.mois.length - 1)) * (LARGEUR - 16);
  const y = (v: number): number => HAUT - 10 - ((v - bas) / Math.max(1, haut - bas)) * (HAUT - 24);
  const constates = points.filter((p) => p.nature === 'constate');
  const prevus = points.filter((p) => p.nature === 'prevu');
  const trace = (ps: typeof points): string => cheminMonotone(ps.map((p) => ({ x: x(p.i), y: y(p.v) })));
  const dernierConstate = points.filter((p) => p.nature === 'constate').pop();
  // Le tracé prévu part du dernier constaté : la courbe ne saute pas.
  const prevuDepuis = dernierConstate === undefined ? prevus : [dernierConstate, ...prevus];
  return (
    <section className={styles.case} aria-labelledby="case-douze">
      <div className={styles.entete}>
        <h2 id="case-douze" className={styles.titre}>Ton disponible, douze mois devant</h2>
        <a className={styles.lien} href="#/tresorerie">Détail</a>
      </div>
      <p className={styles.texte}>
        {t.pointBas === null ? 'Pas de point bas sur les douze mois.' : (
          <>Point bas <Montant>{eur(t.pointBas.montant)}</Montant> en {moisSeul(t.pointBas.mois)}, réserve de{' '}
            <Montant>{eur(t.reserve)}</Montant>.</>
        )}
      </p>
      {/* Décorative : ses nombres sont dits au-dessus, et la Trésorerie porte
          le détail mois par mois. Une courbe sans axe ne se lit pas au lecteur
          d'écran. */}
      <svg className={styles.courbe} viewBox={`0 0 ${LARGEUR} ${HAUT}`} preserveAspectRatio="none" aria-hidden="true">
        <line className={styles.reserve} x1="0" x2={LARGEUR} y1={y(Number(t.reserve))} y2={y(Number(t.reserve))} />
        {constates.length > 1 && <path className={styles.constate} d={trace(constates)} />}
        {prevuDepuis.length > 1 && <path className={styles.prevu} d={trace(prevuDepuis)} />}
      </svg>
    </section>
  );
}

function CaseActivite() {
  const faits = useFaits((e) => e.faits);
  const etat = useMemo(() => etatDuCarnet(faits), [faits]);
  const { carnet, visibilite, occupation } = etat;
  const c = occupation.chiffres;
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
                <span>
                  {nom[l.cle]}
                  <small>{l.prochaine === null ? '' : jourEtMoisLong(l.prochaine, t.aujourdhui)}</small>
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
