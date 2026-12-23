import { type ReactNode, useEffect, useMemo, useRef } from 'react';
import type { DateISO, Mois } from '../../domain/types';
import { useFaits } from '../../state/store';
import { type EtatEtape, clotureDuMois } from '../../state/selecteurs.cloture';
import { clientsDuMois, lieuxDuMois } from '../../state/selecteurs.planning';
import { Montant } from '../components/Montant';
import { TEINTE_NEUTRE, type Lecture, jourEnToutesLettres } from '../components/planning.lecture';
import { dateLongue, eur, formaterJours, moisLong } from '../format';
import styles from './Activite.boucler.module.css';

/**
 * Ce que le mois rapporte par client, et ce qu'il reste à faire pour le
 * boucler — à côté du calendrier (décision 58).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * TROIS ENDROITS DISAIENT LE MOIS, IL N'EN RESTE QU'UN
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « Le mois en chiffres », « Ce que le mois a produit » et la page « Clôturer »
 * redonnaient les mêmes jours et les mêmes clients. Les nombres sont montés en
 * tête de page, et la clôture est ici, sous les yeux de qui corrige ses jours :
 * une étape se referme quand on précise le dernier lieu, sans changer d'écran.
 *
 * Rien n'est coché ni stocké : chaque étape se lit à ce qui existe
 * (`clotureDuMois`, invariant 2), et se rouvre si l'on défait ce qu'elle lit.
 */
export interface ProprietesBoucler {
  readonly mois: Mois;
  readonly aujourdhui: DateISO;
  readonly lecture: Lecture;
  /** Vrai quand on arrive par « Ouvrir la clôture » du Pilote : la page descend ici. */
  readonly vise: boolean;
  readonly onVu: () => void;
  readonly onChoisir: (dates: readonly DateISO[]) => void;
  readonly onCompteRendu: () => void;
  readonly onAller: (ecran: 'factures' | 'obligations') => void;
}

type Ton = 'attention' | 'alerte' | 'fait' | undefined;

const j = (n: number): ReactNode => <>{formaterJours(n)}&nbsp;j</>;
const s = (n: number): string => (n > 1 ? 's' : '');

export function Boucler({ mois, aujourdhui, lecture, vise, onVu, onChoisir, onCompteRendu, onAller }: ProprietesBoucler) {
  const faits = useFaits((e) => e.faits);
  const c = useMemo(() => clotureDuMois(faits, mois, aujourdhui), [faits, mois, aujourdhui]);
  const clients = useMemo(() => clientsDuMois(faits, mois), [faits, mois]);
  const lieux = useMemo(() => lieuxDuMois(faits, mois, aujourdhui), [faits, mois, aujourdhui]);
  const titre = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    if (!vise) return;
    titre.current?.scrollIntoView?.({ block: 'center' });
    // Le focus suit le regard : au clavier, la tabulation doit repartir d'ici.
    titre.current?.focus({ preventScroll: true });
    onVu();
  }, [vise, onVu]);

  const { journees, comptesRendus: cr, factures: f, declaration: d } = c;
  const nomDuMois = moisLong(mois).split(' ')[0] ?? '';
  const pasFini = mois >= aujourdhui.slice(0, 7);
  const nDocuments = cr.attendus.length;
  const total = clients.reduce((t, x) => t + x.jours, 0);

  return (
    <section className={styles.carte} aria-label={`Clients et clôture de ${moisLong(mois)}`}>
      <h2 className={styles.titre}>Par client</h2>
      {clients.length === 0 && (
        <p className={styles.vide}>Aucune journée au planning de {moisLong(mois)}.</p>
      )}
      {clients.length > 1 && (
        <div className={styles.barre} aria-hidden="true" data-hors-graphe="">
          {clients.map((x) => (
            <i key={x.cle} style={{ width: `${(x.jours / total) * 100}%`, background: (lecture.teintes.get(x.cle) ?? TEINTE_NEUTRE).plein.background }} />
          ))}
        </div>
      )}
      <ul className={styles.clients}>
        {clients.map((x) => (
          <li key={x.cle}>
            <span>
              {clients.length > 1 && <i style={{ background: (lecture.teintes.get(x.cle) ?? TEINTE_NEUTRE).plein.background }} aria-hidden="true" />}
              {x.nom}
              {x.mission !== '' && <small>{x.mission}</small>}
            </span>
            <span><b><Montant>{eur(x.montant)}</Montant></b><small>{j(x.jours)}</small></span>
          </li>
        ))}
      </ul>

      <h2 ref={titre} tabIndex={-1} className={`${styles.titre} ${styles.second}`}>
        {c.faites === 4 ? 'Mois bouclé' : 'Pour boucler le mois'}
        <b aria-label={`${c.faites} étapes sur 4`}>{c.faites}&nbsp;/&nbsp;4</b>
      </h2>

      {journees.enTrop.length > 0 && (
        <Etape
          titre="Jours en trop" ton="alerte" sous="plus d’une journée le même jour"
          valeur={j(journees.enTrop.reduce((t, x) => t + x.jours - 1, 0))}
        >
          <ul className={styles.detail}>
            {journees.enTrop.map((x) => (
              <li key={x.date}>
                <span>{majuscule(jourEnToutesLettres(x.date))}<small>{j(x.jours)} posés</small></span>
                <button type="button" className={styles.lien} onClick={() => onChoisir([x.date])}>Corriger</button>
              </li>
            ))}
          </ul>
        </Etape>
      )}

      {total > 0 && (
        <Etape
          titre={lieux.sansLieu === 0 ? 'Lieux précisés' : 'Lieu à préciser'}
          ton={lieux.sansLieuFaits > 0 ? 'attention' : lieux.sansLieu === 0 ? 'fait' : undefined}
          sous={lieux.sansLieuFaits > 0 ? 'jours déjà faits' : lieux.sansLieu > 0 ? 'jours à venir' : 'chaque journée dit où'}
          valeur={lieux.sansLieu === 0 ? 'Fait' : j(lieux.sansLieuFaits > 0 ? lieux.sansLieuFaits : lieux.sansLieu)}
        >
          <ul className={styles.detail}>
            {([
              ['Sans lieu', lieux.sansLieu, lieux.sansLieuFaits > 0 && lieux.sansLieuFaits < lieux.sansLieu ? <>dont {j(lieux.sansLieuFaits)} faits</> : null],
              ['Sur site', lieux.surSite, null], ['Télétravail', lieux.teletravail, null]
            ] as const).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([nom, n, precision]) => (
              <li key={nom}><span>{nom}{precision !== null && <small>{precision}</small>}</span><b>{j(n)}</b></li>
            ))}
          </ul>
          {lieux.datesSansLieu.length > 0 && (
            <button type="button" className={styles.bouton} onClick={() => onChoisir(lieux.datesSansLieu)}>
              Choisir {lieux.datesSansLieu.length === 1 ? 'ce jour' : `les ${lieux.datesSansLieu.length} jours`}
            </button>
          )}
        </Etape>
      )}

      {journees.joursTravailles > 0 && (
        <div className={styles.ligne}>
          <span>
            <b className={cr.etat === 'fait' ? styles.fait : undefined}>{nDocuments > 1 ? 'Comptes rendus' : 'Compte rendu'}</b>
            <small>
              {nDocuments === 0 ? 'personne n’en demande'
                : cr.etat === 'fait' ? (nDocuments > 1 ? 'tous envoyés' : 'envoyé')
                : cr.envoyes > 0 ? `${cr.envoyes} sur ${nDocuments} envoyés`
                  : `${nDocuments} à envoyer${pasFini ? ` fin ${nomDuMois}` : ''}`}
            </small>
          </span>
          <button type="button" className={styles.boutonCourt} onClick={onCompteRendu}>
            {cr.etat === 'fait' ? 'Voir le CRA' : 'Générer le CRA'}
          </button>
        </div>
      )}

      <Factures f={f} fin={pasFini ? ` fin ${nomDuMois}` : ''} onOuvrir={() => onAller('factures')} />

      <Etape
        titre="Déclaration URSSAF" ton={({ fait: 'fait', a_faire: 'attention', a_venir: undefined, en_retard: 'alerte' } as Record<EtatEtape, Ton>)[d.etat]}
        sous={d.declaree ? d.periode.libelle : `${d.periode.libelle}, avant le ${dateLongue(d.periode.limite)}`}
        valeur={{ fait: 'Déclarée', a_faire: 'À déclarer', a_venir: '', en_retard: 'En retard' }[d.etat]}
      >
        <ul className={styles.detail}>
          <li><span>Encaissé HT sur la période<small>c’est lui que tu déclares, pas le facturé</small></span><b><Montant>{eur(d.encaisse)}</Montant></b></li>
        </ul>
        {d.etat === 'a_venir' && <p className={styles.note}>La période n’est pas close : elle se déclare une fois finie.</p>}
        {!d.declaree && (
          <button type="button" className={styles.bouton} onClick={() => onAller('obligations')}>Ouvrir la déclaration</button>
        )}
      </Etape>
    </section>
  );
}

function Factures({ f, fin, onOuvrir }: {
  readonly f: ReturnType<typeof clotureDuMois>['factures']; readonly fin: string; readonly onOuvrir: () => void;
}) {
  const n = f.aEmettre.length;
  const ecarts = f.enEcart.length;
  if (f.total === 0) return null;
  const aEmettre = [...f.aEmettre].sort((a, b) => b.total - a.total);
  return (
    <Etape
      titre={f.total > 1 ? 'Factures' : 'Facture'}
      ton={ecarts > 0 ? 'alerte' : n > 0 ? (fin === '' ? 'attention' : undefined) : 'fait'}
      sous={[
        n > 0 ? `${n > 1 ? `${n} ` : ''}à émettre${fin}` : '',
        ecarts > 0 ? `${ecarts} émise${s(ecarts)} à revoir` : ''
      ].filter((x) => x !== '').join(', ') || (f.total > 1 ? 'toutes émises' : 'émise')}
      valeur={n > 0 ? <><Montant>{eur(f.montantAEmettre)}</Montant> HT</> : ecarts > 0 ? `${ecarts} écart${s(ecarts)}` : 'Fait'}
    >
      <ul className={styles.detail}>
        {aEmettre.map((b) => (
          <li key={b.cle}><span>{b.clientNom}<small>{j(b.jours)}</small></span><b><Montant>{eur(b.total)}</Montant></b></li>
        ))}
        {/* L'ÉCART d'une facture émise, pas le total du planning : « 5 460 € » à
            côté de « à émettre » se lisait comme un montant entier à facturer,
            quand 2 410 € l'étaient déjà. */}
        {f.enEcart.map((b) => (
          <li key={b.cle}>
            <span>
              {b.clientNom}
              <small>émise <Montant>{eur(b.ecart?.facture ?? 0)}</Montant>, le planning dit <Montant>{eur(b.total)}</Montant></small>
            </span>
            <b className={styles.alerte}><Montant>{`${(b.ecart?.montant ?? 0) > 0 ? '+' : ''}${eur(b.ecart?.montant ?? 0)}`}</Montant></b>
          </li>
        ))}
      </ul>
      {f.brouillonsEnregistres.length > 0 && (
        <p className={styles.note}>
          Un brouillon est déjà enregistré pour {f.brouillonsEnregistres.join(', ')} : reprends-le dans Factures plutôt
          que d’en préparer un second.
        </p>
      )}
      <button type="button" className={styles.bouton} onClick={onOuvrir}>
        {n > 1 ? `Préparer les ${n} factures` : n === 1 ? 'Préparer la facture' : 'Voir les factures'}
      </button>
    </Etape>
  );
}

/** Une étape repliée : ce qu'elle réclame et combien, le détail au toucher. */
function Etape({ titre, sous, valeur, ton, children }: {
  readonly titre: string; readonly sous: string; readonly valeur: ReactNode; readonly ton: Ton; readonly children: ReactNode;
}) {
  const classe = ton === undefined ? undefined : styles[ton];
  return (
    <details className={styles.etape}>
      <summary>
        <span><b className={classe}>{titre}</b><small>{sous}</small></span>
        <strong className={classe}>{valeur}</strong>
      </summary>
      <div className={styles.corps}>{children}</div>
    </details>
  );
}

const majuscule = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);
