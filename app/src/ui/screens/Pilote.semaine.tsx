import { useId, useMemo, useState } from 'react';
import { useFaits } from '../../state/store';
import { dateDuJour } from '../../state/selecteurs';
import { semaineDuPilote, type JourDeLaSemaine } from '../../state/selecteurs.semaine';
import type { DateISO } from '../../domain/types';
import { Montant } from '../components/Montant';
import { useTelephone } from '../useTelephone';
import { eur } from '../format';
import cases from './Pilote.cases.module.css';
import styles from './Pilote.semaine.module.css';

/**
 * « Cette semaine » (lot 44, option A de `pilote-semaine.html`, décision 28).
 *
 * Le handoff prévoyait un « brief du lundi » envoyé par courriel ; FREEL n'a
 * pas de service d'envoi. Reste ce qu'il apportait : la semaine d'un coup
 * d'œil. La case ne redit ni « À faire » (décisions, relances) ni « À
 * déclarer, à payer » : elle range les DATES de la semaine — où tu
 * travailles, ce qui doit arriver sur le compte.
 *
 * Le chiffre ne compte que ce qui est FACTURÉ, échéance dans la semaine : un
 * retard n'a plus de date à attendre (il est dans « À faire »), et une
 * projection du planning annoncerait de l'argent qu'aucune facture ne réclame.
 */
const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const LIEU: Record<string, string> = { teletravail: 'télétravail', sur_site: 'site' };

const jourSemaine = (d: DateISO): string => JOURS[new Date(`${d}T12:00:00`).getDay()] ?? '';
const quantieme = (d: DateISO): number => Number(d.slice(8, 10));
const moisDe = (d: DateISO): string => MOIS[Number(d.slice(5, 7)) - 1] ?? '';

/** « Du lundi 8 au vendredi 12 juin », ou « Du lundi 29 juin au vendredi 3 juillet ». */
function periode(lundi: DateISO, vendredi: DateISO): string {
  const memeMois = lundi.slice(0, 7) === vendredi.slice(0, 7);
  return `Du lundi ${quantieme(lundi)}${memeMois ? '' : ` ${moisDe(lundi)}`} au vendredi ${quantieme(vendredi)} ${moisDe(vendredi)}`;
}

export function CaseSemaine() {
  const faits = useFaits((e) => e.faits);
  const aujourdhui = dateDuJour();
  const semaine = useMemo(() => semaineDuPilote(faits, aujourdhui), [faits, aujourdhui]);
  const telephone = useTelephone();
  const [deplie, setDeplie] = useState(false);
  const id = useId();

  // Une teinte par client, dans l'ordre d'apparition de la semaine : la même
  // pour lundi et mercredi, sans palette à tenir ailleurs.
  const teintes = useMemo(() => {
    const ordre = [...new Set(semaine.jours.flatMap((j) => j.travail.map((t) => t.client)))];
    return new Map(ordre.map((c, i) => [c, [styles.k1, styles.k2, styles.k3][i % 3]]));
  }, [semaine]);

  // Le week-end, la case montre la semaine qui vient : son titre le dit.
  const avenir = semaine.lundi > aujourdhui;
  const titre = avenir ? 'La semaine prochaine' : 'Cette semaine';
  // « d'ici vendredi » (planche) mentait : une échéance du samedi compte aussi.
  const libelleChiffre = `Attendu${telephone ? '' : ' sur le compte'} ${avenir ? 'la semaine prochaine' : 'cette semaine'}`;

  const lignes = semaine.attendues.length === 0
    ? <p className={cases.texte} id={`${id}-lignes`}>Aucune facture n’arrive à échéance {avenir ? 'la semaine prochaine' : 'cette semaine'}.</p>
    : (
    <ul className={styles.lignes} id={`${id}-lignes`}>
      {semaine.attendues.map((f) => (
          <li key={f.recette.id}>
            <span className={styles.q}>{f.echeanceLe === null ? '' : `${jourSemaine(f.echeanceLe)} ${quantieme(f.echeanceLe)}`}</span>
            <span>Facture {f.recette.numero} · {f.recette.clientNom}<small>échéance de paiement</small></span>
            <span className={styles.m}><Montant>{eur(f.recette.montant)}</Montant></span>
          </li>
        ))}
    </ul>
  );

  return (
    <section className={cases.case} aria-labelledby={`${id}-titre`}>
      <div className={cases.entete}>
        <h2 id={`${id}-titre`} className={cases.titre}>{titre}</h2>
        <a className={cases.lien} href="#/activite">Planning</a>
      </div>
      {!telephone && <p className={styles.periode}>{periode(semaine.lundi, semaine.vendredi)}</p>}
      {/* Au téléphone, une ligne par jour (lot 75, audit du 19/12, ⑧) : cinq
          colonnes de 60 px y coupaient chaque nom — « Studi… », « Atelie… ».
          Le contenu est celui du bureau, date et lieu compris ; seule la
          grille change. */}
      <ol className={`${styles.jours} ${telephone ? styles.liste : ''}`}>
        {semaine.jours.map((j) => (
          <Jour key={j.date} jour={j} teintes={teintes} />
        ))}
      </ol>
      {telephone ? (
        <>
          <button type="button" className={`${styles.chiffre} ${styles.bascule}`} aria-expanded={deplie}
            aria-controls={`${id}-lignes`} onClick={() => setDeplie((d) => !d)}>
            <span>{libelleChiffre}</span><b><Montant>{eur(semaine.attendu)}</Montant></b>
          </button>
          {/* Monté replié : `aria-controls` doit désigner un élément qui existe. */}
          <div hidden={!deplie}>{lignes}</div>
        </>
      ) : (
        <>
          {lignes}
          <p className={styles.chiffre}><span>{libelleChiffre}</span><b><Montant>{eur(semaine.attendu)}</Montant></b></p>
        </>
      )}
    </section>
  );
}

function Jour({ jour, teintes }: {
  readonly jour: JourDeLaSemaine;
  readonly teintes: ReadonlyMap<string, string | undefined>;
}) {
  const classe = `${styles.jour} ${jour.aujourdhui ? styles.aujourdhui : ''} ${jour.passe ? styles.passe : ''}`;
  return (
    <li className={classe} {...(jour.aujourdhui ? { 'aria-current': 'date' as const } : {})}>
      <span className={styles.d}>{`${jourSemaine(jour.date)} ${quantieme(jour.date)}`}</span>
      {jour.travail.map((t) => (
        <span key={t.client} className={styles.place}>
          {/* Le nom entier, toujours : dans une colonne étroite du bureau, la
              feuille de style le coupe d'une ellipse et on en lit le DÉBUT. Le
              dernier mot seul (lot 44) réduisait « Brasserie Vent d'Ouest » à
              « Ouest », qui ne désigne personne. */}
          <span className={styles.c} title={t.client}>
            <i className={teintes.get(t.client)} aria-hidden="true" />{t.client}
          </span>
          {(t.quotite < 1 || t.lieu !== null) && (
            <span className={styles.r}>
              {t.quotite < 1 ? '½ j' : LIEU[t.lieu ?? ''] ?? ''}
            </span>
          )}
        </span>
      ))}
      {jour.travail.length === 0 && (
        <span className={`${styles.c} ${styles.libre}`}>
          {jour.ferie ? 'férié' : jour.conge > 0 ? `congé${jour.conge < 1 ? ' ½ j' : ''}` : 'libre'}
        </span>
      )}
      {jour.travail.length > 0 && jour.conge > 0 && <span className={styles.r}>congé ½ j</span>}
    </li>
  );
}
