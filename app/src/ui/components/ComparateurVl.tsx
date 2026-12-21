import { useId, useMemo, useState } from 'react';
import { useFaits } from '../../state/store';
import { caEncaisseAnnee, dateDuJour, moisCourant } from '../../state/selecteurs';
import { comparerRegimes } from '../../domain/calculs/comparateurVl';
import { optionVlOuverte, plafondRfrVersementLiberatoire } from '../../domain/bareme/plafondVl';
import { euros, mois as moisDe } from '../../domain/types';
import { Info } from './Info';
import { Montant } from './Montant';
import { Simulateur } from './Simulateur';
import { dateLongue, eur, pct } from '../format';
import styles from './ComparateurVl.module.css';

/**
 * Versement libératoire ou barème progressif ?
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE SEUL ÉCRAN DU PROJET QUI A UNE DATE LIMITE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'option s'exerce au plus tard le **30 septembre** de l'année N pour
 * s'appliquer à l'année N+1 (`optionVlOuverte`). Passée cette date, le choix est fait pour douze mois, quoi
 * qu'on découvre ensuite. C'est la raison d'être de cet écran : mettre les
 * deux montants côte à côte pendant qu'il est encore temps.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUE LE RÉSULTAT SURPREND
 * ─────────────────────────────────────────────────────────────────────────
 *
 * On croit volontiers que le versement libératoire est « pour les gros
 * revenus ». C'est l'inverse en bas de l'échelle : il se paie dès le premier
 * euro, quand le barème ne réclame encore rien. Puis il devient vite gagnant,
 * parce que 2,2 % du chiffre d'affaires reste très inférieur à la première
 * tranche imposable.
 *
 * D'où l'importance des DEUX champs du foyer. Comparer sans eux reviendrait à
 * calculer l'impôt comme si l'activité était le seul revenu du ménage — et à
 * conclure presque toujours en faveur du barème.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QU'IL NE DIT PAS, ET QUI EST ÉCRIT À L'ÉCRAN
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'éligibilité — l'option n'est ouverte que sous un plafond de revenu fiscal
 * de référence — se dit, elle ne se vérifie pas : le plafond se lit sur le
 * barème de l'impôt (`bareme/plafondVl`), le revenu fiscal de référence du
 * foyer est sur son avis, que l'application ne lit pas. L'écran rend
 * l'arithmétique et le seuil, jamais le droit d'opter. L'année dont le barème
 * manque, il se tait plutôt que de reconduire le précédent.
 *
 * Deux simplifications sont dites, avec le SENS de chaque écart : sans elles,
 * un résultat serré se lirait comme un verdict. La décote, elle, est
 * appliquée — et quand la situation du foyer manque et qu'elle changerait le
 * montant, l'écran le dit au lieu de choisir en silence.
 *
 * Les champs du foyer partent de ce qui est saisi en Réglages : les reprendre
 * à « 1 part, 0 € » faisait comparer, par défaut, un foyer qui n'est pas le
 * sien.
 */
export function ComparateurVl() {
  const faits = useFaits((e) => e.faits);
  const id = useId();

  const m = moisCourant();
  const annee = Number(m.slice(0, 4));
  const caReel = caEncaisseAnnee(faits, annee);

  // Prérempli avec le CA encaissé de l'année, mais modifiable : la décision
  // porte sur l'année PROCHAINE, et personne ne fera exactement le même
  // chiffre. Le vrai chiffre sert de point de départ, pas de contrainte.
  const [caSaisi, setCaSaisi] = useState(() => (caReel > 0 ? String(Math.round(caReel)) : ''));
  const [parts, setParts] = useState(() =>
    (faits.partsFiscales !== null ? String(faits.partsFiscales).replace('.', ',') : '1'));
  const [autres, setAutres] = useState(() => String(Math.round(faits.autresRevenusFoyer ?? 0)));
  const [situation, setSituation] = useState(() =>
    (faits.impositionCommune === null ? '' : faits.impositionCommune ? 'commune' : 'seul'));

  const ca = Number(caSaisi.replace(',', '.'));
  const caValide = caSaisi.trim() !== '' && Number.isFinite(ca) && ca >= 0;

  // Le plafond suit les parts du comparatif : celles du foyer qu'on compare.
  // Illisibles, ce sont celles d'une part, et la phrase le dit.
  const partsLues = Number(parts.replace(',', '.'));
  const partsConnues = parts.trim() !== '' && Number.isFinite(partsLues) && partsLues > 0 ? partsLues : null;
  const { annee: anneeOption, limite } = optionVlOuverte(dateDuJour(), faits.entreprise.debutActivite);
  const plafond = plafondRfrVersementLiberatoire(anneeOption, partsConnues);

  const resultat = useMemo(() => {
    if (!caValide) return null;
    const p = Number(parts.replace(',', '.'));
    const a = Number(autres.replace(',', '.'));
    return comparerRegimes(euros(ca), moisDe(m), faits.entreprise.typeActivite, {
      parts: Number.isFinite(p) && p > 0 ? p : 1,
      autresRevenus: euros(Number.isFinite(a) && a > 0 ? a : 0),
      impositionCommune: situation === '' ? null : situation === 'commune',
      // Les mêmes entrées que la provision (lot fiscal) : un seul « impôt de l'activité ».
      deductions: (faits.versementPerDeductible ?? 0) + (faits.pensionsAlimentaires ?? 0),
      reductions: faits.reductionsImpot ?? 0,
      credits: faits.creditsImpot ?? 0
    });
  }, [ca, caValide, parts, autres, situation, m, faits.entreprise.typeActivite, faits.versementPerDeductible,
    faits.pensionsAlimentaires, faits.reductionsImpot, faits.creditsImpot]);

  const bandeau = resultat === null || resultat.statut === 'refuse'
    ? null
    : resultat.valeur.avantage === null
      ? { libelle: 'Les deux régimes coûtent la même chose', valeur: eur(0) }
      : {
        libelle: resultat.valeur.avantage === 'bareme'
          ? 'Le barème te coûterait moins que le versement'
          : 'Le versement te coûterait moins que le barème',
        valeur: `− ${eur(euros(Math.abs(resultat.valeur.ecart)))}`
      };

  return (
    <Simulateur
      idTitre={`${id}-titre`}
      bandeau={bandeau}
      titre={<>
        Versement libératoire ou barème&nbsp;?
        <Info libelle="Ce que compare cet outil">
          Le versement libératoire est un pourcentage du chiffre
          d’affaires&nbsp;: il se paie même sans bénéfice, et ignore ton
          foyer. Le barème s’applique au revenu après abattement, dans un foyer
          qui a ses propres revenus et ses propres parts. On ne peut donc pas
          les comparer directement — on mesure ce que l’activité AJOUTE à
          l’impôt du foyer, et c’est ce surcroît qui se compare aux 2,2&nbsp;%.
        </Info>
      </>}
      intro={
        <p className={styles.echeance} role="note">
          {/* La date en toutes lettres : « cette année », lu en décembre,
              désignait un 30 septembre passé et une année déjà fermée. */}
          {anneeOption > annee + 1 && <>Pour {annee + 1}, c’est fermé depuis le 30&nbsp;septembre. </>}
          Tu peux demander l’option pour {anneeOption}, <strong>au plus tard
          le {dateLongue(limite)}</strong>. Passée cette date, le choix vaut
          douze mois.
        </p>
      }
      saisie={
      <div className={styles.champs}>
        <p className={styles.champ}>
          <label className={styles.libelle} htmlFor={`${id}-ca`}>
            Chiffre d’affaires annuel attendu (€)
          </label>
          <input
            id={`${id}-ca`}
            inputMode="decimal"
            className={styles.saisie}
            value={caSaisi}
            onChange={(e) => setCaSaisi(e.target.value)}
            aria-describedby={`${id}-ca-aide`}
          />
          <span id={`${id}-ca-aide`} className={styles.aide}>
            {caReel > 0
              ? <>Prérempli avec tes <Montant>{eur(caReel)}</Montant> encaissés
                  en {annee}. La décision porte sur l’année prochaine&nbsp;:
                  ajuste si tu l’attends différente.</>
              : <>Le montant encaissé, pas facturé.</>}
          </span>
        </p>

        <p className={styles.champ}>
          <label className={styles.libelle} htmlFor={`${id}-parts`}>
            Parts du foyer
          </label>
          <input
            id={`${id}-parts`}
            inputMode="decimal"
            className={styles.saisie}
            value={parts}
            onChange={(e) => setParts(e.target.value)}
            aria-describedby={`${id}-parts-aide`}
          />
          <span id={`${id}-parts-aide`} className={styles.aide}>
            1 seul·e, 2 en couple, +0,5 par enfant les deux premiers.
          </span>
        </p>

        <p className={styles.champ}>
          <label className={styles.libelle} htmlFor={`${id}-situation`}>
            Situation du foyer
          </label>
          <select
            id={`${id}-situation`}
            className={styles.saisie}
            value={situation}
            onChange={(e) => setSituation(e.target.value)}
            aria-describedby={`${id}-situation-aide`}
          >
            <option value="">Non renseignée</option>
            <option value="seul">Seul·e</option>
            <option value="commune">Marié·e ou pacsé·e</option>
          </select>
          <span id={`${id}-situation-aide`} className={styles.aide}>
            Elle fixe le plafond de la décote, qui allège l’impôt des foyers
            modestes.
          </span>
        </p>

        <p className={styles.champ}>
          <label className={styles.libelle} htmlFor={`${id}-autres`}>
            Autres revenus imposables du foyer (€)
          </label>
          <input
            id={`${id}-autres`}
            inputMode="decimal"
            className={styles.saisie}
            value={autres}
            onChange={(e) => setAutres(e.target.value)}
            aria-describedby={`${id}-autres-aide`}
          />
          <span id={`${id}-autres-aide`} className={styles.aide}>
            Salaires, revenus fonciers… <strong>C’est le champ qui change
            tout</strong>&nbsp;: il décide de la tranche où le revenu de
            l’activité vient s’empiler. Le laisser à zéro conclut presque
            toujours en faveur du barème.
          </span>
        </p>
      </div>
      }
      resultat={<>
      {resultat === null && (
        <p className={styles.attente}>Saisis un chiffre d’affaires pour comparer.</p>
      )}

      {resultat !== null && resultat.statut === 'refuse' && (
        <p className={styles.refus} role="alert">{resultat.motif}</p>
      )}

      {resultat !== null && resultat.statut !== 'refuse' && (
        <>
          <div className={styles.deux}>
            <div
              className={`${styles.option} ${resultat.valeur.avantage === 'versement_liberatoire' ? styles.gagnante : ''}`}
            >
              <span className={styles.optionLibelle}>Versement libératoire</span>
              <strong className={styles.optionMontant}>
                <Montant>{eur(resultat.valeur.versementLiberatoire)}</Montant>
              </strong>
              <span className={styles.optionDetail}>
                {pct(resultat.valeur.tauxVl)} du chiffre d’affaires
              </span>
            </div>

            <div
              className={`${styles.option} ${resultat.valeur.avantage === 'bareme' ? styles.gagnante : ''}`}
            >
              <span className={styles.optionLibelle}>Barème progressif</span>
              <strong className={styles.optionMontant}>
                <Montant>{eur(resultat.valeur.bareme)}</Montant>
              </strong>
              <span className={styles.optionDetail}>
                sur <Montant>{eur(resultat.valeur.revenuApresAbattement)}</Montant> après
                abattement
              </span>
            </div>
          </div>

          <p className={styles.verdict}>
            {resultat.valeur.avantage === null
              ? 'Les deux régimes coûtent la même chose.'
              : (
                <>
                  {resultat.valeur.avantage === 'versement_liberatoire'
                    ? 'Le versement libératoire'
                    : 'Le barème'}
                  {' '}te coûterait{' '}
                  <strong>
                    <Montant>{eur(euros(Math.abs(resultat.valeur.ecart)))}</Montant>
                  </strong>
                  {' '}de moins sur l’année.
                </>
              )}
          </p>

          {resultat.valeur.situationDecisive && (
            <p className={styles.hypothese} role="note">
              Ta situation change le montant au barème&nbsp;: tant qu’elle
              n’est pas renseignée, la décote la moins favorable est retenue.
            </p>
          )}

          {resultat.statut === 'hypothese' && (
            <p className={styles.hypothese} role="note">
              Barème non encore publié pour cette période&nbsp;: le calcul
              {/* Le nom du site, pas l'adresse entière : deux URL brutes de
                  quatre-vingts caractères au milieu d'une phrase (contrôle du
                  lot 30). La source complète reste dans le code et l'audit. */}
              {' '}reconduit le dernier connu ({resultat.source.replace(/https?:\/\/(?:www\.)?([^/\s]+)\S*/gu, '$1')}).
            </p>
          )}
        </>
      )}

      <p className={styles.plafond} role="note">
        {plafond.statut === 'refuse'
          ? plafond.motif
          : (
            <>
              Le versement libératoire n’est ouvert en {anneeOption} que si ton
              revenu fiscal de référence de {anneeOption - 2} ne dépasse
              pas{' '}
              {/* Arrondi à l'euro INFÉRIEUR : le revenu fiscal de référence
                  est en euros entiers, et 73 287,50 € arrondis à 73 288 €
                  diraient « ouvert » à qui le dépasse d'un euro. */}
              <Montant>{eur(Math.floor(plafond.valeur))}</Montant>{' '}
              ({partsConnues === null
                ? 'pour une part'
                : `${String(partsConnues).replace('.', ',')} ${partsConnues >= 2 ? 'parts' : 'part'}`})
              {' '}— il figure en première page de ton avis d’impôt {anneeOption - 1}.
            </>
          )}
      </p>

      <details className={styles.limites}>
        <summary>Ce que ce calcul ne dit pas</summary>
        <ul>
          <li>
            <strong>L’éligibilité n’est pas vérifiée.</strong> Le plafond est
            dit plus haut&nbsp;; ton revenu fiscal de référence, lui, est sur
            ton avis d’impôt, que l’application ne lit pas&nbsp;: à comparer
            avant de décider.
          </li>
          <li>
            <strong>Pas de plafonnement du quotient familial</strong>, qui le
            renchérit pour les foyers aisés à plusieurs parts. Le barème est
            donc <em>sous-estimé</em> en haut.
          </li>
          <li>
            Aucune réduction ni crédit d’impôt.
          </li>
        </ul>
        <p>
          Un résultat serré ne se tranche pas sur ces chiffres seuls. Le
          simulateur officiel de l’administration fiscale reste l’arbitre.
        </p>
      </details>
      </>}
    />
  );
}
