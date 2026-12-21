import { type ReactNode, useEffect, useMemo } from 'react';
import type { SujetATraiter } from '../../domain/calculs/aTraiter';
import { formuler } from '../../domain/calculs/aTraiter.libelles';
import { rangDUrgence } from '../../domain/calculs/aTraiter.urgence';
import type { Mois } from '../../domain/types';
import { encoursParAnciennete } from '../../state/selecteurs.analyse';
import { useFaits } from '../../state/store';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import { moisEtAnnee } from './Tresorerie.lecture';
import styles from './Pilote.module.css';

/**
 * Les décisions du jour, chargées juste après le premier rendu.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI CETTE CARTE VOYAGE À PART
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Elle tire la mise en mots des sujets « à traiter » — dix kilo-octets de
 * phrases françaises. Le Pilote étant le seul écran du paquet d'entrée, ces
 * phrases partaient chez tout le monde à chaque ouverture, avant même que
 * quoi que ce soit ne s'affiche.
 *
 * Elle est SOUS la ligne de flottaison : le flux du mois et la santé passent
 * avant elle. Son chargement différé ne se voit donc pas comme un écran vide
 * qu'on attend, mais comme un bas de page qui se remplit — ce qui est le seul
 * cas où différer est légitime.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * SUR PILOTE, LA LISTE N'EST PAS FILTRÉE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Elle montre tous les sujets, quel que soit l'écran qui les règle. C'est la
 * règle du design, et c'est ce qui fait de cet écran la décision du jour
 * plutôt qu'un écran parmi six.
 *
 * Une liste vide n'est pas un vide à masquer : c'est une information, et la
 * meilleure qu'on puisse donner.
 */
export function ATraiter(
  { sujets, passageTvaPrevu = null, onNombre }: {
    sujets: readonly SujetATraiter[] | null;
    passageTvaPrevu?: Mois | null;
    /** Le nombre de lignes affichées, pour la salutation du Pilote : une seule source. */
    onNombre?: ((nombre: number | null) => void) | undefined;
  }
) {
  const faits = useFaits((e) => e.faits);
  const encours = useMemo(() => encoursParAnciennete(faits), [faits]);
  const nombre = sujets === null ? null : lignesDuAFaire(sujets, encours, passageTvaPrevu).nombre;
  useEffect(() => { onNombre?.(nombre); }, [onNombre, nombre]);
  // `null` : le calcul n'est pas chargé. Ni liste ni « Rien ne réclame ton
  // attention » — on ne sait pas encore, et dire le contraire serait faux.
  if (sujets === null) {
    return (
      <section className={`${styles.carte} ${styles.decisions}`} aria-labelledby="titre-a-traiter" aria-busy="true">
        <h2 id="titre-a-traiter" className={styles.titreCarte}>À faire</h2>
      </section>
    );
  }
  const l = lignesDuAFaire(sujets, encours, passageTvaPrevu);
  const lignes = lignesParUrgence(l);
  const visibles = lignes.slice(0, LIGNES_VISIBLES);
  const repliees = lignes.slice(LIGNES_VISIBLES);

  return (
    <section className={`${styles.carte} ${styles.decisions}`} aria-labelledby="titre-a-traiter">
      <div className={styles.enteteAFaire}>
        <h2 id="titre-a-traiter" className={styles.titreCarte}>
          À faire
          {l.nombre > 0 && <span className={styles.compteur}>{l.nombre} à traiter</span>}
        </h2>
        {/* Ce qui VIENT — les échéances qui ne demandent rien encore — est dans
            Obligations : la case « À déclarer, à payer », qui le montrait,
            redisait aussi ce qui est ici (lot 74). */}
        <a className={styles.lienAFaire} href="#/obligations">Échéances</a>
      </div>

      {l.nombre === 0 && <p className={styles.aideCarte}>Rien ne réclame ton attention aujourd’hui.</p>}
      {visibles.length > 0 && <ul className={styles.sujets}>{visibles.map((x) => x.element)}</ul>}
      {/* La plus urgente d'abord, trois en vue, le reste replié (audit du
          19/12) : six décisions de deux lignes chacune repoussaient tout le
          Pilote sous le pli. Repliées, pas coupées : toutes sont dans la page,
          comptées par le compteur et la salutation. */}
      {repliees.length > 0 && (
        <details className={styles.repliAFaire}>
          <summary className={styles.repliAFaireTitre}>
            {repliees.length === 1 ? 'Une autre décision' : `${repliees.length} autres décisions`}
          </summary>
          <ul className={styles.sujets}>{repliees.map((x) => x.element)}</ul>
        </details>
      )}
    </section>
  );
}

/** Ce que « À faire » montre sans dépliage : les trois plus urgentes. */
const LIGNES_VISIBLES = 3;

/**
 * Les lignes d'« À faire », la plus urgente d'abord (`rangDUrgence`) : l'encours
 * en retard avec les retards, le passage à la TVA prévu avec ce qui est à faire
 * — après une échéance de la semaine —, un encours sans retard avec
 * l'information. Le tri est stable : à rang égal, l'ordre des sujets
 * (`aTraiter`) est gardé.
 */
function lignesParUrgence(l: ReturnType<typeof lignesDuAFaire>): readonly { readonly rang: number; readonly element: ReactNode }[] {
  const lignes: { readonly rang: number; readonly element: ReactNode }[] = [];
  if (l.encours !== null) {
    const enRetard = l.encours.some((x) => x.anciennete !== 'non_echue' && x.nombre > 0);
    lignes.push({ rang: enRetard ? 0 : 3, element: <LigneEncours key="encours" encours={l.encours} retard={l.retard} /> });
  }
  if (l.passageTvaPrevu !== null) {
    lignes.push({ rang: 2, element: <LignePassageTva key="passage-tva" mois={l.passageTvaPrevu} /> });
  }
  for (const s of l.sujets) lignes.push({ rang: rangDUrgence(s), element: <Sujet key={s.id} sujet={s} /> });
  return lignes.map((x, i) => ({ ...x, i })).sort((a, b) => a.rang - b.rang || a.i - b.i);
}


type Encours = ReturnType<typeof encoursParAnciennete>;

/**
 * Les lignes que « À faire » affiche, comptées une fois.
 *
 * Le retard se dit UNE fois. La ligne d'encours (P5) dit « dont 1 200 € en
 * retard » ; le sujet « 1 facture en retard » le redisait juste dessous, et le
 * compteur « N à traiter » ne comptait que les sujets — deux lignes de plus à
 * l'écran que dans le nombre. La planche (`indicateurs.html`, étape 2) ne
 * garde que l'encours, son retard en pastille : le sujet s'y fond, et son
 * geste (« Relancer ») passe sur la ligne d'encours.
 *
 * Seulement sur le Pilote : le sujet reste dans `aTraiter`, où le compteur du
 * rail le lit pour Factures. Et seulement quand l'encours voit lui-même un
 * retard — si les deux règles divergeaient un jour, le sujet resterait plutôt
 * que de disparaître sans que rien ne le dise.
 */
export function lignesDuAFaire(
  sujets: readonly SujetATraiter[], encours: Encours, passageTvaPrevu: Mois | null
): {
  readonly encours: Encours | null;
  readonly retard: SujetATraiter | null;
  readonly passageTvaPrevu: Mois | null;
  readonly sujets: readonly SujetATraiter[];
  readonly nombre: number;
} {
  const visible = encours.some((x) => x.nombre > 0);
  const encoursEnRetard = visible && encours.some((x) => x.anciennete !== 'non_echue' && x.nombre > 0);
  const retard = encoursEnRetard ? (sujets.find((s) => s.id === 'factures-en-retard') ?? null) : null;
  const restants = retard === null ? sujets : sujets.filter((s) => s !== retard);
  return {
    encours: visible ? encours : null,
    retard,
    passageTvaPrevu,
    sujets: restants,
    nombre: (visible ? 1 : 0) + (passageTvaPrevu !== null ? 1 : 0) + restants.length
  };
}

/**
 * « 6 010 € HT à encaisser, dont 1 200 € en retard » (P5) : l'encours entier,
 * que le Pilote ne disait nulle part — chaque facture en retard y était un
 * sujet, celles qui attendent leur échéance n'y étaient pas, et rien ne
 * disait la somme qu'on attend. La source est celle des créances de
 * l'Analyse et de la Synthèse (`encoursParAnciennete`) : hors taxes, comme
 * elles, et l'écran le dit.
 */
function LigneEncours({ encours, retard: sujet }: { readonly encours: Encours; readonly retard: SujetATraiter | null }) {
  const total = encours.reduce((t, x) => t + x.montant, 0);
  const nombre = encours.reduce((t, x) => t + x.nombre, 0);
  const retard = encours.filter((x) => x.anciennete !== 'non_echue');
  const enRetard = retard.reduce((t, x) => t + x.montant, 0);
  const nbRetard = retard.reduce((t, x) => t + x.nombre, 0);
  const plusAncienne = sujet?.donnees['plusAncienne'];
  const envoyees = nombre === 1 ? 'une facture envoyée' : `${nombre} factures envoyées`;
  return (
    <li className={styles.sujet}>
      <div className={styles.sujetCorps}>
        <span className={styles.sujetIntitule}><Montant>{eur(total)}</Montant> HT à encaisser</span>
        <span className={styles.sujetContexte}>
          {nbRetard > 0
            ? <><span className={`${styles.sujetGravite} ${styles.graviteRetard}`}><span aria-hidden="true">▲ </span>dont <Montant>{eur(enRetard)}</Montant> en retard</span>
              {' '}· {envoyees}
              {typeof plusAncienne === 'number' && plusAncienne > 0
                && <>, la plus ancienne en retard de {plusAncienne === 1 ? 'un jour' : `${plusAncienne} jours`}</>}</>
            : <><span className={`${styles.sujetGravite} ${styles.graviteInfo}`}><span aria-hidden="true">○ </span>information</span>
              {' '}· {envoyees}, aucune en retard</>}
        </span>
      </div>
      {sujet !== null
        ? <a className={styles.sujetAction} href={adresseDuSujet(sujet.id, sujet.ecran, sujet.donnees)}>{formuler(sujet).action}</a>
        : <a className={styles.sujetAction} href="#/factures">Voir les factures</a>}
    </li>
  );
}

/**
 * Un passage à la TVA que seul le planning annonce (P4) : la Trésorerie le
 * disait au pied de son tableau, le Pilote pas du tout — on l'apprenait en
 * émettant la première facture qui devait la porter.
 *
 * Le mois est celui où la TVA devient DUE (`passageATvaPrevu`), pas celui du
 * franchissement : au seuil de base, elle n'est due qu'au 1ᵉʳ janvier suivant,
 * et « seuil franchi en janvier » aurait daté faux un dépassement d'août.
 */
function LignePassageTva({ mois }: { readonly mois: Mois }) {
  return (
    <li className={styles.sujet}>
      <div className={styles.sujetCorps}>
        <span className={styles.sujetIntitule}>TVA due dès {moisEtAnnee(mois)}, si le planning se réalise</span>
        <span className={styles.sujetContexte}>
          <span className={`${styles.sujetGravite} ${styles.graviteAFaire}`}><span aria-hidden="true">◇ </span>prévu</span>
          {' '}· tes encaissements attendus passent le seuil de la franchise&nbsp;: tes factures porteront la TVA
          à partir de ce mois-là. Rien n’est encore dû.
        </span>
      </div>
      <a className={styles.sujetAction} href="#/tresorerie">Voir la projection</a>
    </li>
  );
}

/**
 * Une décision, en ligne compacte comme la maquette (`pilote-telephone.html`) :
 * l'intitulé, puis une sous-ligne qui commence par l'état — un signe et un
 * mot, la couleur seule n'excluant personne — et dit le contexte en entier,
 * puis l'action à droite.
 *
 * La tuile de gravité et la note « levier → » du handoff sont parties
 * (propriétaire, 6/12) : elles faisaient chaque ligne deux fois plus haute que
 * la maquette, et le levier, tronqué, ne se lisait pas au téléphone. Les trois
 * leviers qui étaient des conseils (seuil de TVA, plafond du micro, barème)
 * sont entrés dans le contexte ; les autres disaient ce que l'action ouvre.
 */
function Sujet({ sujet: s }: { readonly sujet: SujetATraiter }) {
  const { intitule, contexte, action } = formuler(s);
  const [signe, etat, ton] = s.gravite === 'retard' ? ['▲', 'en retard', styles.graviteRetard]
    : s.gravite === 'a_faire' ? ['◇', 'à faire', styles.graviteAFaire]
      : ['○', 'information', styles.graviteInfo];
  return (
    <li className={styles.sujet}>
      <div className={styles.sujetCorps}>
        <span className={styles.sujetIntitule}>{intitule}</span>
        {/* Le contexte n'est PAS tronqué : un essai coupait la règle de dépôt
            de la TVA par initiale (« de A à H, ou d… ») en plein milieu. */}
        <span className={styles.sujetContexte}>
          <span className={`${styles.sujetGravite} ${ton}`}><span aria-hidden="true">{signe} </span>{etat}</span>
          {contexte === '' ? null : <> · <Montant>{contexte}</Montant></>}
        </span>
      </div>
      <a className={styles.sujetAction} href={adresseDuSujet(s.id, s.ecran, s.donnees)}>{action}</a>
    </li>
  );
}

/**
 * Où mène l'action d'un sujet.
 *
 * L'écran du sujet, sauf quand le geste vit ailleurs que son compteur : le
 * rappel de la facturation électronique se compte sous Obligations, avec les
 * autres échéances, mais la plateforme se renseigne dans Réglages ›
 * Facturation — « Renseigner ma plateforme » qui ouvrirait Obligations
 * obligerait à chercher le réglage une seconde fois, le reproche fait aux
 * actions rapides. De même, un barème à vérifier s'ouvre sur la section qui le
 * porte, pas sur le profil, et une obligation sur son dossier.
 */
export function adresseDuSujet(id: string, ecran: string, donnees: SujetATraiter['donnees'] = {}): string {
  if (id === 'echeance-facturation-electronique-reception' || id === 'echeance-facturation-electronique-emission') {
    return '#/reglages/facturation';
  }
  if (id === 'bareme-a-verifier') return '#/reglages/fiscal';
  if (id === 'foyer-fiscal-incomplet') return '#/reglages/impot';
  // « Préparer la suite » ouvre la mission elle-même (lot 48), pas la liste.
  if (id.startsWith('fin-mission-') && typeof donnees['missionId'] === 'string') {
    return `#/activite/mission-${encodeURIComponent(donnees['missionId'])}`;
  }
  // Sous Obligations, le dossier de l'obligation, pas le haut de l'écran
  // (lot 53) : la première période à déclarer, la plus ancienne DES en
  // retard, l'obligation elle-même.
  if (ecran === 'obligations') {
    const cle = id.startsWith('echeance-') ? id.slice('echeance-'.length)
      : id === 'periodes-a-declarer' && typeof donnees['periode'] === 'string' ? `urssaf-${donnees['periode']}`
        : id === 'des-en-retard' && typeof donnees['depuis'] === 'string' ? `des-${donnees['depuis']}`
          : id === 'livre-recettes-incomplet' ? 'livre' : null;
    if (cle !== null) return `#/obligations/${encodeURIComponent(cle)}`;
  }
  return `#/${ecran}`;
}
