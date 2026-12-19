import type { CreneauDuJour, JourDeLaSemaine, PlanningPeriode } from '../../state/selecteurs.activite';
import { nombreATrancher } from './aTrancher';
import type { Creneau } from '../../domain/calculs/planning';
import type { DateISO } from '../../domain/types';
import { dateCourte, initiales } from '../format';
import { decompterJours } from '../../domain/calculs/activite';
import { feriesDeLaPeriode, nommerLeFerie } from './planning.ferie';
import styles from './VueMois.module.css';

const ENTETES = ['LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM', 'DIM'];

const NOM_CRENEAU: Readonly<Record<Creneau, string>> = {
  matin: 'matin',
  apresMidi: 'après-midi'
};

/**
 * Le mois entier, deux créneaux par jour.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUE LE MOIS DIT ET QUE LA SEMAINE NE DIT PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La semaine est la maille où l'on CORRIGE ; le mois est celle où l'on VOIT.
 * Trois semaines chez le même client puis une semaine vide ne se remarque pas
 * en feuilletant quatre écrans — et c'est exactement la forme de trou de
 * trésorerie qui arrive six semaines plus tard, quand la facture manquante
 * aurait dû être encaissée.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DES INITIALES, PARCE QU'UNE CASE DE MOIS FAIT 60 PIXELS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La semaine a sept colonnes et peut écrire « Brasserie Vent d'Ouest ». Le mois
 * en a sept aussi mais sur cinq rangs, et chaque case tient un tiers de la
 * hauteur : le nom complet y serait tronqué à « Brass… », ce qui ne distingue
 * plus deux clients. Les initiales le font, à condition que la LÉGENDE les
 * donne — sans elle, « BV » n'est qu'un code.
 *
 * Le nom entier reste dans le nom accessible de chaque case : un lecteur
 * d'écran n'a pas de contrainte de largeur, et lui servir des initiales serait
 * lui servir moins que ce que l'œil reçoit.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LA GRILLE COMMENCE UN LUNDI
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Les cases d'avant le 1ᵉʳ sont VIDES et non cliquables : elles appartiennent
 * au mois précédent. Les afficher grisées mais actives ferait poser une journée
 * sur un mois qu'on ne regarde pas, et le CRA du mois affiché n'en dirait rien.
 */
export function VueMois(
  { planning, libellePeriode, aujourdhui, onBasculer, apercu = null, aTrancher = null }: {
    readonly planning: PlanningPeriode;
    /**
     * « juin 2026 ». Un LIBELLÉ, pas un `Mois` : sert au sous-titre affiché
     * et au nom accessible du groupe — jamais à un calcul, qui reste sur
     * `Mois` côté appelant.
     */
    readonly libellePeriode: string;
    readonly aujourdhui: DateISO;
    readonly onBasculer: (
      date: DateISO, missionId: string, entiteId: string, creneau: Creneau
    ) => void;
    /**
     * Les moitiés que le pinceau s'apprête à poser (`date|créneau`), pendant
     * un glissé ou une sélection au clavier. Le geste lui-même vit dans
     * l'écran (`Activite.geste`) : la vue ne fait que l'allumer.
     */
    readonly apercu?: ReadonlySet<string> | null;
    /** Les jours posés en congé ET travaillés (décision 35) : cerclés d'ambre. */
    readonly aTrancher?: ReadonlySet<string> | null;
  }
) {
  const decompte = decompterJours(planning.jours);

  /** Les clients présents ce mois-ci, pour la légende — et leurs initiales. */
  const presents = new Map<string, { readonly nom: string; readonly couleur: string }>();
  for (const jour of planning.jours) {
    for (const ligne of jour.parMission) {
      if (ligne.retenu > 0 && !presents.has(ligne.entiteId)) {
        presents.set(ligne.entiteId, { nom: ligne.nom, couleur: ligne.couleur });
      }
    }
  }

  /*
   * Le décalage du 1ᵉʳ : combien de cases vides avant lui.
   *
   * Calculé en UTC comme partout ailleurs. En heure locale, `new Date` sur une
   * date nue tombe la veille au soir en heure d'hiver, et toute la grille
   * glisserait d'un jour — un mois entier de journées attribuées au mauvais
   * jour de semaine.
   */
  const premier = planning.jours[0];
  const decalage = premier === undefined
    ? 0
    : (new Date(`${premier.date}T00:00:00Z`).getUTCDay() + 6) % 7;

  return (
    <>
      <p className={styles.resume}>
        {/* Le mois en tête du sous-titre, comme le dessin : sans lui, savoir de
            quel mois parlent « 22 j ouvrés » oblige à remonter à l'en-tête de
            l'écran, deux niveaux plus haut — et le sélecteur mois/semaine juste
            au-dessus donne d'autant moins envie d'y regarder. */}
        <span className={styles.periode}>{libellePeriode}</span>
        {' · '}
        <span>couleur&nbsp;=&nbsp;client · deux créneaux par jour</span>
        {' · '}
        <strong>
          {/* « j », comme le dessin, et non « jour(s) » : la ligne de résumé se lit
              d'un regard, la précision du compte ne se perd pas — c'est un nombre,
              pas une abréviation ambiguë. « dont N de congé » reste en toutes
              lettres : c'est une nuance que le dessin ne porte pas et qui change
              la lecture du chiffre. */}
          {decompte.ouvres} j ouvré{decompte.ouvres > 1 ? 's' : ''}
          {decompte.enConge > 0 && `, dont ${decompte.enConge} de congé`}
          {nombreATrancher(planning.jours, aTrancher) > 0 && ` · ${nombreATrancher(planning.jours, aTrancher)} à trancher`}
        </strong>
      </p>

      <div className={styles.grille} role="group" aria-label={`Plan de charge de ${libellePeriode}`}>
        {ENTETES.map((e, i) => (
          <div key={`${e}-${i}`} className={styles.entete} aria-hidden="true">{e}</div>
        ))}

        {/* Les cases d'avant le 1ᵉʳ. Vides, hors du flux de tabulation, et
            invisibles aux technologies d'assistance : elles ne portent rien. */}
        {Array.from({ length: decalage }, (_, i) => (
          <div key={`vide-${i}`} className={styles.horsMois} aria-hidden="true" />
        ))}

        {planning.jours.map((jour) => (
          <CaseDeJour
            key={jour.date}
            jour={jour}
            estAujourdhui={jour.date === aujourdhui}
            onBasculer={onBasculer}
            apercu={apercu}
            aTrancher={aTrancher?.has(jour.date) === true}
          />
        ))}
      </div>

      <ul className={styles.legende}>
        {[...presents.values()].map((c) => (
          <li key={c.nom} className={styles.legendeEntree}>
            <span
              className={styles.pastille}
              {...(c.couleur !== '' ? { style: { background: c.couleur } } : {})}
              aria-hidden="true"
            />
            <span className={styles.initialesLegende} aria-hidden="true">{initiales(c.nom)}</span>
            {c.nom}
          </li>
        ))}
        <li className={styles.legendeEntree}>
          <span className={`${styles.pastille} ${styles.pastilleConge}`} aria-hidden="true" />
          <span className={styles.initialesLegende} aria-hidden="true">C</span>
          Congé
        </li>
        {/* Le jour du mois tient lieu d'initiales : c'est lui qu'on cherche
            dans la grille pour retrouver la case teintée. */}
        {feriesDeLaPeriode(planning.jours).map((f) => (
          <li key={f.date} className={styles.legendeEntree}>
            <span className={`${styles.pastille} ${styles.pastilleFerie}`} aria-hidden="true" />
            {/* Lu, lui : « 14 Ascension » dit où, et non un code comme « SL ». */}
            <span className={styles.initialesLegende}>{f.jour}</span>
            {f.nom}
          </li>
        ))}
        <li className={styles.legendeEntree}>
          <span className={styles.lieu} aria-hidden="true">⌂</span>télétravail
        </li>
        <li className={styles.legendeEntree}>
          <span className={styles.lieu} aria-hidden="true">▤</span>sur site
        </li>
      </ul>

      {/* « Au planning », comme le repère de l'en-tête (lot 75) : le mois en
          cours porte aussi ses jours à venir. */}
      <p className={styles.total}>
        <span>Au planning ce mois</span>
        <strong>{formater(planning.totalRetenu)} j</strong>
      </p>
    </>
  );
}

function CaseDeJour(
  { jour, estAujourdhui, onBasculer, apercu, aTrancher }: {
    readonly aTrancher: boolean;
    readonly jour: JourDeLaSemaine;
    readonly estAujourdhui: boolean;
    readonly onBasculer: (
      date: DateISO, missionId: string, entiteId: string, creneau: Creneau
    ) => void;
    readonly apercu: ReadonlySet<string> | null;
  }
) {
  const classes = [
    styles.jour,
    estAujourdhui ? styles.jourCourant : '',
    jour.weekEnd ? styles.weekEnd : '',
    jour.ferie ? styles.ferie : '',
    aTrancher ? styles.aTrancher : ''
  ].filter((c) => c !== '').join(' ');

  return (
    <div className={classes} {...(jour.nomDuFerie !== null ? { title: jour.nomDuFerie.nom } : {})}>
      {/* Posé en overlay sur la première bande plutôt qu'en ligne à part :
          c'est la correction d'ergonomie ci-dessous — les deux bandes sont
          désormais CONTIGUËS, pleine hauteur, et une ligne de numéro séparée
          rouvrirait l'espace qu'on vient de refermer. */}
      <span className={styles.numero} aria-hidden="true">{Number(jour.date.slice(8, 10))}</span>
      {aTrancher && <span className={styles.pastilleTrancher} aria-hidden="true">!</span>}
      {/* LE FÉRIÉ SE NOMME DANS SA CASE (22/11). Une bordure en pointillé
          disait seulement « hors du cadre », comme un week-end : on cherchait
          pourquoi le rythme n'avait pas rempli ce jeudi. La forme courte au
          bureau ; au téléphone, une case de 43 px ne tient pas « Armistice »,
          et elle dit « férié » plutôt que de tronquer — le nom entier est dans
          la légende, sous la grille, et dans le nom accessible des moitiés. */}
      {jour.nomDuFerie !== null && (
        <span className={styles.nomFerie} aria-hidden="true">
          <span className={styles.ferieLarge}>{jour.nomDuFerie.court}</span>
          <span className={styles.ferieEtroit}>férié</span>
        </span>
      )}
      {jour.creneaux.map((creneau) => (
        <Demi
          key={creneau.creneau} jour={jour} creneau={creneau} onBasculer={onBasculer}
          vise={apercu?.has(`${jour.date}|${creneau.creneau}`) === true}
        />
      ))}
    </div>
  );
}

function Demi(
  { jour, creneau, onBasculer, vise }: {
    readonly jour: JourDeLaSemaine;
    readonly creneau: CreneauDuJour;
    readonly onBasculer: (
      date: DateISO, missionId: string, entiteId: string, creneau: Creneau
    ) => void;
    /** Le pinceau va la poser : voir `apercu`. */
    readonly vise: boolean;
  }
) {
  const [premier] = creneau.occupants;
  const occupe = premier !== undefined;
  const enConge = !occupe && jour.conge > 0;
  // Deux rythmes peuvent revendiquer la même demi-journée. Se limiter au
  // premier occupant mentirait deux fois sur la même case : la couleur
  // affirmerait un seul client, les initiales n'en nommeraient qu'un — alors
  // que le CRA compte les deux.
  const partage = creneau.occupants.length > 1;

  const fond = occupe ? fondBande(creneau.occupants) : undefined;

  return (
    <button
      type="button"
      className={`${styles.demi} ${partage ? styles.partagee : ''} ${occupe ? styles.occupee : ''} ${enConge ? styles.conge : ''} ${vise ? styles.vise : ''}`}
      // Ce que le pinceau lit pour savoir quelle moitié est sous le pointeur.
      data-date={jour.date}
      data-creneau={creneau.creneau}
      // La teinte du client TEINTE la case : c'est le « couleur = client » du
      // dessin, et sur une case de 60 px c'est le seul repère qui se lit de
      // loin. `color-mix` en ligne parce que la teinte vient de la donnée.
      {...(fond !== undefined
        ? {
          style: {
            background: fond,
            // Le texte ne peut porter qu'une seule couleur : sur une bande
            // partagée, aucune des deux ne représente l'autre client, et le
            // neutre est le seul choix honnête — colorer d'après le premier
            // reviendrait à l'erreur qu'on corrige ici.
            //
            // La teinte BRUTE du client, posée telle quelle, se lit bien sur
            // le fond sombre du thème nuit mais devient illisible sur le fond
            // PASTEL du thème clair — un vert saisi par l'utilisateur peut
            // tomber presque à la même clarté que le fond vert pâle sur
            // lequel `fondBande` le pose, et « SL » disparaît. Le mélanger
            // avec `--text` — le foncé du thème clair, le clair du thème
            // sombre — pousse la teinte dans le sens inverse de celui de la
            // bande (qui se mélange, elle, vers `--panel`) : elle en ressort
            // foncée sur fond clair et claire sur fond sombre, sans qu'aucune
            // couleur de client ne soit jamais écrite en dur.
            ...(!partage && premier !== undefined && premier.couleur !== ''
              ? { color: `color-mix(in srgb, ${premier.couleur} 45%, var(--text))` }
              : {})
          }
        }
        : {})}
      onClick={() => onBasculer(
        jour.date, premier?.missionId ?? '', premier?.entiteId ?? '', creneau.creneau
      )}
    >
      <span className={styles.invisible}>
        {dateCourte(jour.date)}, {NOM_CRENEAU[creneau.creneau]}, {etat(jour, creneau)}
      </span>
      <span className={styles.initiales} aria-hidden="true">
        {occupe ? creneau.occupants.map((o) => initiales(o.nom)).join('/') : enConge ? 'C' : ''}
      </span>
      {/* Le lieu vient du créneau SAISI. Sur un créneau réparti, il n'y en a
          pas : en dessiner un serait l'inventer. */}
      {premier?.sur === 'saisi' && premier.lieu !== null && (
        <span className={styles.lieu} aria-hidden="true">
          {premier.lieu === 'teletravail' ? '⌂' : '▤'}
        </span>
      )}
    </button>
  );
}

/**
 * Le fond d'une bande : la teinte du ou des clients qui l'occupent.
 *
 * Une bande à deux occupants n'a pas une seule couleur qui les représente
 * tous les deux. La version d'avant ne peignait que celle du premier — et
 * effaçait le second aussi bien de la couleur que des initiales. On partage
 * la bande en autant de tranches que d'occupants plutôt que d'en retenir un
 * au hasard.
 *
 * DOSAGE À 20 % : le dessin teinte ses cases avec un calque à 20 %
 * d'opacité (`rgba(couleur,.2)`) sur le fond du panneau — un dosage qui reste
 * discret quelle que soit la teinte posée dessous. Une couleur saisie par
 * l'utilisateur peut être bien plus vive que celles du dessin ; le même
 * dosage, appliqué en mélange plutôt qu'en calque, donne un résultat du même
 * ordre pour n'importe quelle teinte — vif ou pastel au départ, il redevient
 * discret à l'arrivée. Un dosage plus fort (30 % avant cette correction)
 * fait ressortir la saturation d'origine au lieu de l'atténuer, et c'est ce
 * que le contrôle visuel a relevé en thème sombre.
 */
function fondBande(occupants: readonly { readonly couleur: string }[]): string | undefined {
  const couleurs = occupants.map((o) => o.couleur).filter((c) => c !== '');
  if (couleurs.length === 0) return undefined;
  const part = 100 / couleurs.length;
  const tranches = couleurs
    .map((c, i) => `color-mix(in srgb, ${c} 20%, var(--panel)) ${i * part}% ${(i + 1) * part}%`)
    .join(', ');
  // À l'horizontale : les initiales se lisent aussi de gauche à droite dans
  // cet ordre (« SL/AN »), et la tranche de couleur tombe derrière celle
  // qu'elle désigne.
  return `linear-gradient(90deg, ${tranches})`;
}


/**
 * L'état d'une moitié, en toutes lettres.
 *
 * Le NOM COMPLET, jamais les initiales : un lecteur d'écran n'a pas de
 * contrainte de largeur, et lui servir « BV » serait lui servir moins que ce
 * que l'œil reçoit de la case colorée plus sa légende.
 */
function etat(jour: JourDeLaSemaine, creneau: CreneauDuJour): string {
  const noms = creneau.occupants.map((o) => o.nom).join(' et ');
  const ferie = nommerLeFerie(jour);
  // Une astreinte un jour férié se dit avec le férié : c'est ce qui la rend
  // remarquable, et l'œil le lit dans la teinte de la case.
  if (noms !== '') return ferie === null ? noms : `${noms}, ${ferie}`;
  if (ferie !== null) return ferie;
  if (jour.conge > 0) return 'congé';
  if (jour.weekEnd) return 'week-end';
  return 'libre';
}

const formater = (n: number): string =>
  new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(n);
