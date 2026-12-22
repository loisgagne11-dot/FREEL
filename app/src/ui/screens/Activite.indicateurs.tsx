import type { ReactNode } from 'react';
import type { MoisEnChiffres } from '../../state/selecteurs.activite';
import type { LieuxDuMois } from '../../state/selecteurs.planning';
import type { RepartitionDesJours } from '../../domain/calculs/activite';
import { Montant } from '../components/Montant';
import { eur, formaterJours } from '../format';
import styles from './Activite.planning.module.css';

/**
 * Les cinq nombres du mois, en tête de la page.
 *
 * Demandés par le propriétaire le 22/12 (« remets les indicateurs utiles ») :
 * une première planche les avait fondus dans la légende du calendrier. Chacun
 * porte son dénominateur dessous — « 84 % » est une bonne nouvelle sur 22 jours
 * et une autre histoire sur 12.
 */
export function Indicateurs({ periode, enCarte, chiffres, jours, lieux, feries, nomDuMois }: {
  /** Le nom du mois, avec ou sans ses flèches : elles vivent dans la page. */
  readonly periode: ReactNode;
  /** Au téléphone, la bande est DANS la carte du calendrier : pas de seconde carte. */
  readonly enCarte: boolean;
  readonly chiffres: MoisEnChiffres;
  readonly jours: RepartitionDesJours;
  readonly lieux: LieuxDuMois;
  /** Les noms des fériés du mois. */
  readonly feries: readonly string[];
  /** « décembre », pour dire quelle part des congés de l'année lui revient. */
  readonly nomDuMois: { readonly mois: string; readonly annee: string };
}) {
  const j = formaterJours;
  const { occupation } = chiffres;
  const precises = lieux.teletravail + lieux.surSite;
  const estime = chiffres.source !== 'planning';
  return (
    <section className={enCarte ? `${styles.carte} ${styles.indicateurs}` : styles.indicateurs} aria-label="Le mois en chiffres">
      <div className={styles.periodeDuMois}>{periode}</div>
      <dl className={styles.nombres}>
        <Nombre
          classe={styles.ca} nom="CA du mois"
          valeur={<Montant>{eur(estime ? chiffres.realise : chiffres.caGenere)}</Montant>} sous={estime ? 'HT, d’après tes factures' : 'HT'}
        />
        {/* Des journées lues au planning sont un fait ; les mêmes déduites d'un
            montant divisé par un tarif, une estimation. Un seul mot pour les
            deux ferait passer l'une pour l'autre. */}
        <Nombre
          nom={estime ? 'Équivalent-jours' : 'Au planning'} valeur={`${j(chiffres.joursTravailles)} j`}
          sous={[
            `${jours.ouvres} ouvrés`,
            feries.length === 1 ? `1 férié, ${feries[0] ?? ''}` : feries.length > 1 ? `${feries.length} fériés` : ''
          ].filter((x) => x !== '').join(', ')}
        />
        {/* L'abstention plutôt que zéro : un mois entièrement pris en congé n'a
            pas une occupation de 0 %, il n'en a pas. Et rien n'est borné à
            100 % : c'est la donnée qui est impossible, pas le calcul. */}
        <Nombre
          nom="Occupation" alerte={occupation !== null && occupation > 1.0001}
          valeur={occupation === null ? '—' : `${Math.round(occupation * 100)} %`}
          sous={occupation === null ? 'aucun jour à travailler'
            : jours.enTrop > 0 ? `${j(jours.enTrop)} j en trop`
              : `sur ${j(chiffres.joursOuvrables)} j${chiffres.joursDeConge > 0 ? ', congés retirés' : ''}`}
        />
        <Nombre
          nom="Télétravail" valeur={precises === 0 ? '—' : `${Math.round((lieux.teletravail / precises) * 100)} %`}
          sous={precises === 0 ? 'aucun lieu précisé' : `${j(lieux.teletravail)} j sur ${j(precises)} j précisés`}
        />
        <Nombre
          nom={`Congés en ${nomDuMois.annee}`} valeur={`${j(chiffres.congesDeLAnnee)} j`}
          sous={chiffres.joursDeConge > 0 ? `dont ${j(chiffres.joursDeConge)} en ${nomDuMois.mois}` : `aucun en ${nomDuMois.mois}`}
        />
      </dl>
    </section>
  );
}

function Nombre({ nom, valeur, sous, alerte = false, classe }: {
  readonly nom: string; readonly valeur: ReactNode; readonly sous: string;
  readonly alerte?: boolean; readonly classe?: string | undefined;
}) {
  return (
    <div className={classe}>
      <dt>{nom}</dt>
      <dd className={alerte ? styles.alerte : undefined}>{valeur}</dd>
      <dd className={styles.sous}>{sous}</dd>
    </div>
  );
}

/** Faits, à venir, congés, libres : la barre et sa légende, au-dessus de la grille. */
export function BarreDesJours({ jours }: { readonly jours: RepartitionDesJours }) {
  const parts = ([
    ['Faits', jours.faits, styles.faits], ['À venir', jours.aVenir, styles.aVenir],
    ['En trop', jours.enTrop, styles.enTrop], ['Congés', jours.conges, styles.conges], ['Libres', jours.libres, styles.libres]
  ] as const).filter(([, n]) => n > 0);
  return (
    <div className={styles.repartition} data-hors-graphe="">
      <div className={styles.barre} aria-hidden="true">
        {parts.map(([nom, n, classe]) => <i key={nom} className={classe} style={{ flex: n }} />)}
      </div>
      <dl className={styles.legende}>
        {parts.map(([nom, n, classe]) => (
          <div key={nom}>
            <dt><i className={classe} aria-hidden="true" />{nom}</dt>
            <dd className={nom === 'En trop' ? styles.alerte : undefined}>{formaterJours(n)}&nbsp;j</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
