import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { arretDuClient } from '../../domain/calculs/clientsOperationnels.lecture';
import {
  JOURS_SEMAINE as JOURS_DE_LA_SEMAINE, type JourDeSemaine, type Rythme
} from '../../domain/calculs/planning';
import { type DateISO, euros } from '../../domain/types';
import { entiteVide } from '../../state/schema.entite';
import type { ClientOperationnel } from '../../state/schema';
import { Info } from '../components/Info';
import { eur } from '../format';
import { type ContexteDesGestes, GestesDuClient, SituationDuClient } from './Activite.clientsMission';
import { lendemain, nomDuClient } from './Activite.clientsMission.lecture';
import {
  BORNE_A_POSER, PERIODE_VIDE, bornesMontrees, dateOuBorne, parMois, periodeSuivante, poserLesBornes
} from './Activite.periodes';
import dessin from './Activite.clientsFinaux.module.css';
import styles from './Activite.module.css';

/** Les teintes proposées pour distinguer les clients finaux au planning. */
const TEINTES = ['#22c55e', '#38bdf8', '#f59e0b', '#a78bfa', '#f472b6', '#94a3b8'];

const JOURS_LIBELLES: Readonly<Record<JourDeSemaine, string>> = {
  lun: 'Lun', mar: 'Mar', mer: 'Mer', jeu: 'Jeu', ven: 'Ven', sam: 'Sam', dim: 'Dim'
};

/**
 * Le rythme, et les clients chez qui il s'applique.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE FAIT QUI REMPLIT LE PLANNING N'ÉTAIT SAISISSABLE NULLE PART
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'enchaînement du métier est : rythme → planning rempli d'office →
 * ajustements → CRA. Le domaine le savait, le planning savait le lire, et
 * aucun écran ne permettait de déclarer le rythme. Une mission créée dans
 * l'application avait donc un planning vide, définitivement — seules les
 * missions reprises de l'ancienne version en avaient un.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE CAS À UN CLIENT NE MONTRE PAS LE CONCEPT
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Une mission ordinaire a un seul client opérationnel : on ne voit alors
 * qu'un rythme hebdomadaire, sans nom ni couleur à renseigner. Le vocabulaire
 * n'apparaît qu'au moment où on ajoute le second — c'est-à-dire quand il
 * commence à vouloir dire quelque chose.
 */
export function EditeurEntites(
  { entites, enregistrees, clientNom, debut, fin, enCours, tjmMission, contexte, viser, onChange }: {
    readonly entites: readonly ClientOperationnel[];
    /** Les clients tels qu'enregistrés avant cette saisie : eux seuls ont un passé. */
    readonly enregistrees: readonly ClientOperationnel[];
    readonly clientNom: string;
    /** Les bornes de la mission : celles d'un rythme qui n'a pas les siennes. */
    readonly debut: DateISO | null;
    readonly fin: DateISO | null;
    /** La mission est en cours : ses clients non arrêtés le sont aussi. */
    readonly enCours: boolean;
    /** Le TJM de la mission, affiché comme valeur par défaut d'une période. */
    readonly tjmMission: number;
    readonly contexte: ContexteDesGestes;
    /** On vient de « Prolonger le rythme » : le formulaire s'ouvre ici, pas en haut. */
    readonly viser: boolean;
    readonly onChange: (entites: readonly ClientOperationnel[]) => void;
  }
) {
  const plusieurs = entites.length > 1;
  const dejaLa = new Set(enregistrees.map((e) => e.id));
  // Les débuts posés d'office aux clients ajoutés pendant cette saisie : tant
  // qu'on n'y a pas touché, un arrêt les fait suivre (voir `arreter`).
  const [proposes, setProposes] = useState<Readonly<Record<string, DateISO | null>>>({});
  // L'état d'un client se lit sur les bornes réelles : une borne à poser
  // (« 0000-00-00 ») passerait pour une fin au premier jour de l'an zéro, et
  // le client pour arrêté avant d'avoir commencé.
  const bornees = poserLesBornes(entites, debut, fin);
  const datees = bornees.every((e) => e.rythmes.every((r) => r.du !== BORNE_A_POSER && r.au !== BORNE_A_POSER));

  const cadre = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (!viser) return;
    cadre.current?.scrollIntoView?.({ block: 'start' });
    cadre.current?.focus({ preventScroll: true });
  }, [viser]);

  /* « Chez lui » ou « chez un autre » : ce que le nom du client final dit déjà.
     L'état local ne sert qu'à garder la question ouverte avant qu'un nom soit
     tapé, et à rendre ce nom si l'on revient sur son choix. */
  const seul = entites[0];
  const nomme = seul !== undefined && seul.nom.trim() !== '' && seul.nom.trim().toLowerCase() !== clientNom.trim().toLowerCase();
  const [ailleurs, setAilleurs] = useState(nomme);
  const nomGarde = useRef('');
  function travailler(chezUnAutre: boolean): void {
    if (seul === undefined || chezUnAutre === ailleurs) return;
    setAilleurs(chezUnAutre);
    if (!chezUnAutre) nomGarde.current = seul.nom;
    modifier(0, { nom: chezUnAutre ? nomGarde.current : '' });
  }

  function modifier(i: number, champs: Partial<ClientOperationnel>): void {
    onChange(entites.map((e, j) => (j === i ? { ...e, ...champs } : e)));
  }

  /**
   * Un client ajouté à une mission qui a déjà travaillé commence au lendemain
   * de l'arrêt le plus récent, ou aujourd'hui — jamais au début de la mission :
   * ses jours recouvriraient ceux du client qu'il remplace, et le planning,
   * le CRA et la facture compteraient deux fois les mêmes semaines.
   */
  function ajouter(): void {
    const id = `co-${Date.now()}-${entites.length}`;
    const depart = datees && bornees.some((e) => dejaLa.has(e.id))
      ? dansLaMission(apresLeDernierArret(bornees) ?? contexte.aujourdhui, debut, fin)
      : null;
    setProposes({ ...proposes, [id]: depart });
    onChange([...entites, {
      ...entiteVide(),
      id,
      couleur: TEINTES[entites.length % TEINTES.length] as string,
      rythmes: depart === null ? [] : [{ ...PERIODE_VIDE, du: depart }]
    }]);
  }

  /**
   * L'arrêt écrit dans la saisie, et le client ajouté pour prendre la suite
   * le suit : « Arrêter » ne s'offre qu'à partir de deux clients, donc on
   * ajoute le remplaçant AVANT d'arrêter l'autre, et il serait parti
   * d'aujourd'hui — un trou si l'arrêt est passé, un doublon le jour même.
   * Seul un début que personne n'a retouché se déplace.
   */
  function arreter(i: number, arrete: ClientOperationnel, le: DateISO): void {
    const depart = dansLaMission(lendemain(le), debut, fin);
    const suivants = { ...proposes };
    onChange(entites.map((e, j) => {
      if (j === i) return { ...e, rythmes: arrete.rythmes, ajustements: arrete.ajustements };
      const propose = proposes[e.id];
      if (propose === undefined || !debutIntact(e, propose)) return e;
      suivants[e.id] = depart;
      return { ...e, rythmes: [{ ...(e.rythmes[0] ?? PERIODE_VIDE), du: depart ?? BORNE_A_POSER }] };
    }));
    setProposes(suivants);
  }

  return (
    <fieldset ref={cadre} tabIndex={-1} className={`${styles.groupe} ${dessin.cadre}`}>
      <legend className={styles.legendeGroupe}>
        {plusieurs ? 'Clients finaux' : 'Rythme de travail'}
        <Info libelle="À quoi sert le rythme">
          C’est lui qui remplit le planning&nbsp;: on déclare une fois
          «&nbsp;lundi à jeudi pleins, vendredi à mi-temps&nbsp;», et les
          journées se posent toutes seules. On ne corrige ensuite que ce qui
          s’est passé autrement, et le CRA tombe à la fin du mois.
          {' '}Si la mission passe par une agence et couvre plusieurs clients
          finaux, ajoute-les&nbsp;: chacun a son rythme, et son compte rendu.
        </Info>
      </legend>

      {!plusieurs && (
        <div className={dessin.choix}>
          <span id="tu-travailles">Tu travailles</span>
          <div role="group" aria-labelledby="tu-travailles">
            <button type="button" aria-pressed={!ailleurs} onClick={() => travailler(false)}>Chez lui</button>
            <button type="button" aria-pressed={ailleurs} onClick={() => travailler(true)}>Chez un autre client</button>
          </div>
        </div>
      )}

      {entites.map((entite, i) => {
        const lisible = bornees[i] as ClientOperationnel;
        const arret = plusieurs && datees ? arretDuClient({ entites: bornees }, lisible) : null;
        const premier = premierJour(lisible);
        const nom = nomDuClient(entite, i, clientNom);
        const nomEtCouleur = (
          <div className={styles.entiteEntete}>
            {plusieurs && (
              <input
                type="color"
                className={styles.teinte}
                aria-label={`Couleur du client ${i + 1}`}
                value={entite.couleur !== '' ? entite.couleur : (TEINTES[i % TEINTES.length] as string)}
                onChange={(e) => modifier(i, { couleur: e.target.value })}
              />
            )}
            <input
              className={styles.entiteNom}
              aria-label={`Nom du client final ${i + 1}`}
              placeholder={plusieurs && i === 0 && clientNom !== '' ? clientNom : 'Nom du client final'}
              value={entite.nom}
              onChange={(e) => modifier(i, { nom: e.target.value })}
            />
          </div>
        );
        const rythmes = (
          <EditeurRythmes
            rythmes={entite.rythmes}
            poses={lisible.rythmes}
            tjmMission={tjmMission}
            aujourdhui={contexte.aujourdhui}
            debut={debut}
            fin={fin}
            onChange={(suivants) => modifier(i, { rythmes: suivants })}
          />
        );
        if (!plusieurs) {
          return (
            <div key={entite.id} className={styles.entite}>
              {ailleurs && nomEtCouleur}
              {rythmes}
              {ailleurs && <Coordonnees entite={entite} onChange={(champs) => modifier(i, champs)} />}
            </div>
          );
        }
        return (
          <Repli key={entite.id} titre={nom} sous={resumeDuClient(entite, tjmMission)} ouvert={i === 0 || !dejaLa.has(entite.id)}>
            {nomEtCouleur}
            <SituationDuClient
              arret={arret}
              depuis={arret === null && datees && premier !== null && debut !== null && premier > debut ? premier : null}
              rythmes={entite.rythmes}
              aujourdhui={contexte.aujourdhui}
              enCours={enCours}
            />
            {rythmes}
            <Coordonnees entite={entite} onChange={(champs) => modifier(i, champs)} />
            {/* Le dernier ne se retire pas : une mission sans client final
                n'a plus de rythme, donc plus de planning. */}
            <GestesDuClient
              entite={lisible}
              nom={nom}
              enregistre={dejaLa.has(entite.id)}
              peutArreter={datees && dejaLa.has(entite.id) && arret === null}
              contexte={contexte}
              onArreter={(arrete, le) => arreter(i, arrete, le)}
              onRetirer={() => onChange(entites.filter((_, j) => j !== i))}
            />
          </Repli>
        );
      })}

      <button type="button" className={`${styles.ajouterEntite} ${dessin.ajouter}`} onClick={ajouter}>
        Ajouter un client final
      </button>
    </fieldset>
  );
}

/** Le premier jour d'une plage posée, ou `null`. */
function premierJour(e: ClientOperationnel): DateISO | null {
  const dates = e.rythmes.map((r) => r.du).filter((d) => d !== BORNE_A_POSER);
  return dates.length === 0 ? null : dates.reduce((a, b) => (a < b ? a : b));
}

/** Le lendemain de l'arrêt le plus récent parmi les clients de la mission, ou `null`. */
function apresLeDernierArret(entites: readonly ClientOperationnel[]): DateISO | null {
  const arrets = entites
    .map((e) => arretDuClient({ entites }, e))
    .filter((d): d is DateISO => d !== null);
  return arrets.length === 0 ? null : lendemain(arrets.reduce((a, b) => (a > b ? a : b)));
}

/**
 * Un début proposé, ramené dans la mission — `null` pour « son début ».
 *
 * Avant le début, un client poserait des journées hors contrat ; après la fin,
 * il n'en aurait aucune, et sa période ne se découperait même pas pour qu'on
 * la corrige. Dans les deux cas, il part du début de la mission.
 */
function dansLaMission(jour: DateISO, debut: DateISO | null, fin: DateISO | null): DateISO | null {
  if (debut === null || jour <= debut) return null;
  if (fin !== null && jour > fin) return null;
  return jour;
}

/** Le client n'a qu'une période, qui part encore du début qu'on lui a proposé. */
function debutIntact(e: ClientOperationnel, propose: DateISO | null): boolean {
  if (e.rythmes.length === 0) return propose === null;
  return e.rythmes.length === 1 && e.rythmes[0]?.du === (propose ?? BORNE_A_POSER);
}

/**
 * La semaine type : sept boutons qui font le tour 0 → 1 → ½ → 0.
 *
 * Le même geste qu'au planning, volontairement : ce qu'on apprend d'un côté
 * sert de l'autre. Une case à cocher ne saurait pas dire la demi-journée, que
 * l'ancienne application gère depuis toujours.
 */
function SemaineType(
  { parJour, onChange }: {
    readonly parJour: Readonly<Partial<Record<JourDeSemaine, number>>>;
    readonly onChange: (parJour: Readonly<Partial<Record<JourDeSemaine, number>>>) => void;
  }
) {
  return (
    <div className={styles.semaineType} role="group" aria-label="Jours travaillés dans la semaine">
      {JOURS_DE_LA_SEMAINE.map((j) => {
        const q = parJour[j] ?? 0;
        const classes = [
          styles.jourType,
          q >= 1 ? styles.jourPlein : '',
          q > 0 && q < 1 ? styles.jourDemi : ''
        ].filter((c) => c !== '').join(' ');

        return (
          <button
            key={j}
            type="button"
            className={classes}
            aria-pressed={q > 0}
            onClick={() => {
              const suivant = { ...parJour };
              if (q === 0) suivant[j] = 1;
              else if (q >= 1) suivant[j] = 0.5;
              else delete suivant[j];
              onChange(suivant);
            }}
          >
            {JOURS_LIBELLES[j]}
            <span className={styles.quotiteJour}>
              {q >= 1 ? '1' : q > 0 ? '½' : '—'}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** « client final, 2 périodes, 540 € HT / jour ». */
function resumeDuClient(e: ClientOperationnel, tjmMission: number): ReactNode {
  const tarif = e.rythmes.at(-1)?.tjm ?? tjmMission;
  const n = e.rythmes.length;
  return (
    <>
      client final{n > 1 && `, ${n} périodes`}
      {tarif > 0 && <>, <span data-montant="">{eur(tarif)}</span> HT / jour</>}
    </>
  );
}

/**
 * Une partie qui se replie. `<details>` et non un état : ce qu'on y a tapé
 * reste monté, et le navigateur sait l'ouvrir au clavier.
 */
function Repli({ titre, sous, ouvert = false, children }: {
  readonly titre: string; readonly sous: ReactNode; readonly ouvert?: boolean; readonly children: ReactNode;
}) {
  // Lu au montage seulement : la suite appartient à qui ouvre et ferme.
  const [auDepart] = useState(ouvert);
  const [deplie, setDeplie] = useState(auDepart);
  return (
    <details className={dessin.repli} open={deplie} onToggle={(e) => { if (e.target === e.currentTarget) setDeplie(e.currentTarget.open); }}>
      <summary><span><b>{titre}</b><small>{sous}</small></span></summary>
      <div className={styles.entite}>{children}</div>
    </details>
  );
}

/**
 * Où joindre le client final. L'ancienne version les demandait ; la nouvelle
 * les gardait sans plus permettre de les corriger, et le compte rendu imprimait
 * l'adresse d'avant un déménagement.
 */
function Coordonnees({ entite, onChange }: {
  readonly entite: ClientOperationnel;
  readonly onChange: (champs: Partial<ClientOperationnel>) => void;
}) {
  const id = useId();
  const champs = [
    ['adresse', 'Adresse', 'text'], ['contact', 'Contact', 'text'], ['email', 'Courriel', 'email'], ['telephone', 'Téléphone', 'tel']
  ] as const;
  return (
    <Repli titre="Coordonnées" sous="adresse, contact, courriel, téléphone">
      {champs.map(([cle, libelle, type]) => (
        <p key={cle} className={styles.champ}>
          <label htmlFor={`${id}-${cle}`}>{libelle}</label>
          <input id={`${id}-${cle}`} type={type} value={entite[cle]} onChange={(e) => onChange({ [cle]: e.target.value })} />
        </p>
      ))}
    </Repli>
  );
}

/**
 * Les périodes de rythme d'un client : des dates, une semaine, un tarif.
 *
 * Le passage à mi-temps chez le même client n'est pas une nouvelle mission : le
 * contrat, le compte rendu et la facturation restent les mêmes. En créer une
 * seconde couperait en deux l'historique d'un même engagement.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * AJOUTER UNE PÉRIODE, OU UN MOIS PAR LIGNE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « Trois jours jusqu'en mars, deux ensuite » tient en deux lignes ; le
 * découpage au mois en demandait douze, et une date de fin que la mission n'a
 * pas toujours. Le mois par ligne reste, pour un planning qui change tout le
 * temps. La période libre avait été retirée parce que deux plages sans dates
 * couvraient chacune toute la mission, la première devenant muette : le début
 * d'une période ajoutée se dit donc, et `manqueDesPeriodes` le réclame.
 *
 * Une seule période aux dates de la mission ne montre que sa semaine : ses
 * dates et son tarif sont ceux écrits plus haut.
 */
function EditeurRythmes(
  { rythmes, poses, tjmMission, aujourdhui, debut, fin, onChange }: {
    readonly rythmes: readonly Rythme[];
    /** Les mêmes, bornes posées (`poserLesBornes`). */
    readonly poses: readonly Rythme[];
    readonly tjmMission: number;
    readonly aujourdhui: DateISO;
    readonly debut: DateISO | null;
    readonly fin: DateISO | null;
    readonly onChange: (rythmes: readonly Rythme[]) => void;
  }
) {
  // Une entité sans rythme se présente comme une entité à une période vide :
  // sinon la première semaine type n'aurait nulle part où s'écrire.
  const periodes = rythmes.length === 0 ? [PERIODE_VIDE] : rythmes;
  const plusieurs = periodes.length > 1;
  const seule = periodes[0] as Rythme;
  const detaillee = plusieurs || debut === null || fin === null || seule.tjm !== null
    || seule.du !== BORNE_A_POSER || seule.au !== BORNE_A_POSER;
  const bornesPosees = rythmes.length === 0
    ? [{ ...PERIODE_VIDE, du: debut ?? BORNE_A_POSER, au: fin ?? BORNE_A_POSER }] : poses;
  const premiere = bornesPosees[0] as Rythme;
  const decoupable = !plusieurs && premiere.du !== BORNE_A_POSER && premiere.au !== BORNE_A_POSER
    && premiere.du.slice(0, 7) < premiere.au.slice(0, 7);
  const recouvre = bornesPosees.some((r, i) => bornesPosees.some((s, j) =>
    j > i && r.du !== BORNE_A_POSER && s.du !== BORNE_A_POSER && r.du <= s.au && s.du <= r.au));

  function modifier(i: number, champs: Partial<Rythme>): void {
    onChange(periodes.map((r, j) => (j === i ? { ...r, ...champs } : r)));
  }

  // Deux ans de périodes finies repoussaient sous l'écran celle qu'on vient changer.
  const passees = plusieurs
    ? periodes.flatMap((r, i) => (r.au !== BORNE_A_POSER && r.au < aujourdhui ? [i] : [])) : [];
  const [passeesAuDepart] = useState(passees.length);
  const rangees = passees.length < periodes.length && passeesAuDepart > 0 ? passees : [];

  const unePeriode = (periode: Rythme, i: number): ReactNode => {
        const montrees = bornesMontrees(periodes, bornesPosees, i);
        return (
          <div key={i} className={dessin.periode}>
            {detaillee && (
              <div className={dessin.dates}>
                <ChampDeBorne nom={`Début de la période ${i + 1}`} valeur={montrees.du}
                  onChange={(du) => modifier(i, { du })} />
                <span aria-hidden="true">→</span>
                <ChampDeBorne nom={`Fin de la période ${i + 1}`} valeur={montrees.au}
                  onChange={(au) => modifier(i, { au })} />
              </div>
            )}
            <SemaineType parJour={periode.parJour} onChange={(parJour) => modifier(i, { parJour })} />
            {detaillee && (
              <div className={dessin.dates}>
                <label className={dessin.tarif}>
                  Tarif HT / jour
                  <input type="number" inputMode="decimal" step="10" min="0"
                    placeholder={tjmMission > 0 ? String(tjmMission) : ''}
                    value={periode.tjm ?? ''}
                    onChange={(e) => modifier(i, { tjm: e.target.value === '' ? null : euros(Number(e.target.value) || 0) })} />
                </label>
                {plusieurs && (
                  <button type="button" className={dessin.lien} aria-label={`Retirer la période ${i + 1}`}
                    onClick={() => onChange(periodes.filter((_, j) => j !== i))}>
                    Retirer
                  </button>
                )}
              </div>
            )}
          </div>
        );
  };

  return (
    <div className={dessin.periodes}>
      {rangees.length > 0 && (
        <Repli titre={rangees.length > 1 ? `${rangees.length} périodes passées` : '1 période passée'} sous="">
          {rangees.map((i) => unePeriode(periodes[i] as Rythme, i))}
        </Repli>
      )}
      {periodes.map((r, i) => (rangees.includes(i) ? null : unePeriode(r, i)))}
      {recouvre && (
        <p className={styles.aide} role="status">Deux périodes se chevauchent&nbsp;: sur les jours communs, la dernière de la liste l’emporte.</p>
      )}
      <div className={dessin.gestes}>
        <button type="button" onClick={() => onChange([...periodes, periodeSuivante(periodes, fin)])}>+ Ajouter une période</button>
        {decoupable && (
          <button type="button" onClick={() => onChange(parMois(seule, premiere.du, premiere.au))}>Un mois par ligne</button>
        )}
      </div>
    </div>
  );
}

/**
 * Une borne vidée hérite de la mission, mais seulement quand on quitte le
 * champ : effacer le jour pour en taper un autre faisait revenir la date
 * héritée sous le curseur, et la nouvelle ne s'écrivait jamais.
 */
function ChampDeBorne({ nom, valeur, onChange }: {
  readonly nom: string; readonly valeur: DateISO | ''; readonly onChange: (d: DateISO) => void;
}) {
  const [vide, setVide] = useState(false);
  return (
    <input type="date" aria-label={nom} value={vide ? '' : valeur}
      onChange={(e) => { setVide(e.target.value === ''); onChange(dateOuBorne(e.target.value)); }}
      onBlur={() => setVide(false)} />
  );
}
