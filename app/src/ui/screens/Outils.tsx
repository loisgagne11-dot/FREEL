import { useMemo, useState } from 'react';
import { euros, mois as moisDe } from '../../domain/types';
import {
  irParTranches, revenuApresAbattement, tauxAbattement, tranchesIR
} from '../../domain/bareme';
import { baremeIR, impotDuFoyer } from '../../domain/bareme/impot';
import { impotDeLActiviteAuBareme } from '../../domain/calculs/comparateurVl';
import { useFaits } from '../../state/store';
import { caEncaisseAnnee, moisCourant } from '../../state/selecteurs';
import { foyerDe } from '../../state/selecteurs.pilote';
import { ancreDeLAnnee } from '../../domain/calculs/periode';
import { Greet } from '../components/Greet';
import { ChoixAnnee } from '../components/ChoixAnnee';
import { Info } from '../components/Info';
import { Sheet } from '../components/Sheet';
import { eur, eurExact, moisLong, pct } from '../format';
import styles from './Outils.module.css';
import { Montant } from '../components/Montant';
import { ComparateurVl } from '../components/ComparateurVl';
import { CarteCfe } from '../components/CarteCfe';
import { ComparateurReel } from '../components/ComparateurReel';
import { Simulateur } from '../components/Simulateur';

/**
 * Écran Simulateurs — l'impôt, le régime, la CFE (ex Outils › Impôt & CFE).
 *
 * Le fichier garde son nom d'avant le lot 51, comme ses modules voisins
 * (`Outils.cra`, `Outils.craCarte`) : le compte rendu d'activité, qui en était
 * le second onglet, est parti dans Activité — il découle du planning, et
 * c'était le seul « outil » qui ne simulait rien. Les deux onglets n'en
 * faisant plus qu'un, l'écran n'a plus d'onglets du tout.
 *
 * Cet écran est volontairement le deuxième construit : c'est le moins coûteux,
 * et il met le noyau fiscal à l'épreuve de bout en bout — abattement, tranches,
 * calcul progressif — sur une saisie libre plutôt que sur les seuls faits
 * enregistrés.
 *
 * Comme partout, aucun nombre n'est écrit ici. Et surtout, aucun résultat n'est
 * affiché quand le barème ne couvre pas la période : le type `Resolution` du
 * domaine oblige à traiter ce cas, et l'écran le dit plutôt que d'avancer un
 * chiffre.
 */
export interface ProprietesOutils {
  /**
   * L'année affichée — celle du mois partagé par les écrans, tenu par `App`.
   *
   * Elle commande le BARÈME du simulateur : simuler son impôt 2025 se fait au
   * barème 2025, pas à celui de l'année en cours. `undefined` retombe sur
   * l'année de l'horloge — le cas des tests qui montent cet écran seul.
   */
  readonly annee?: number;
  /**
   * De quoi la changer, depuis l'en-tête de l'écran (lot 51 : la barre du
   * haut ne porte plus de période). Absent, l'écran n'affiche pas de menu
   * qu'on tournerait sans effet.
   */
  readonly onAnnee?: (annee: number) => void;
}

/** « 1 part », « 2,5 parts ». */
function formaterParts(parts: number): string {
  return `${String(parts).replace('.', ',')} part${parts > 1 ? 's' : ''}`;
}

export function Outils({ annee, onAnnee }: ProprietesOutils = {}) {
  const faits = useFaits((e) => e.faits);
  /* Prérempli avec l'encaissé de l'année, la même source que le comparateur
     voisin (`caEncaisseAnnee`) : un champ vide au « 0 » indicatif se lisait
     comme un chiffre d'affaires nul à côté de cartes remplies à 22 720 €
     (contrôle du lot 30 bis). DÉRIVÉ tant que rien n'est tapé, et non figé au
     premier rendu : figé, il gardait l'encaissé de 2026 en passant à 2025 —
     un impôt faux sous le barème juste — et restait vide si les faits
     arrivaient après (synchronisation). Une saisie vaut pour son année. */
  const anneeDuCalcul = annee ?? new Date().getFullYear();
  const caDesFaits = Math.round(Number(caEncaisseAnnee(faits, anneeDuCalcul)));
  const [saisie, setSaisie] = useState<{ readonly annee: number; readonly texte: string } | null>(null);
  const caSaisi = saisie !== null && saisie.annee === anneeDuCalcul
    ? saisie.texte
    : (caDesFaits > 0 ? String(caDesFaits) : '');
  const [detailOuvert, setDetailOuvert] = useState(false);

  /* Le barème suit l'année choisie : un abattement, des tranches et un
     plafond changent d'une année à l'autre, et simuler 2025 au barème 2026
     donnerait un impôt que personne ne paiera. Le mois de DÉCEMBRE de l'année
     visée — voir `ancreDeLAnnee` : c'est le dernier mois qu'elle porte, donc
     celui dont le barème vaut pour l'exercice entier. */
  const m = moisCourant(ancreDeLAnnee(annee ?? new Date().getFullYear()));
  const type = faits.entreprise.typeActivite;

  // Une saisie vide n'est pas zéro : elle veut dire « je n'ai rien dit ».
  const ca = caSaisi.trim() === '' ? null : Number(caSaisi.replace(',', '.'));
  const caValide = ca !== null && Number.isFinite(ca) && ca >= 0;

  /* LE FOYER DE RÉGLAGES › IMPÔT (lot 73, audit du 19/12). La carte comptait
     une personne seule sans autre revenu : 7 455 € sous les 9 859 € du
     comparateur juste au-dessus, pour le même chiffre d'affaires. Elle lit
     désormais le foyer saisi, par la règle du comparateur. Un foyer sans parts
     retombe sur le calcul d'une personne seule — et la carte le dit. */
  const foyer = foyerDe(faits);
  const parts = foyer.partsFiscales !== null && foyer.partsFiscales > 0 ? foyer.partsFiscales : null;

  const simulation = useMemo(() => {
    if (!caValide) return null;
    const montant = euros(ca);
    const abattement = tauxAbattement(moisDe(m), type);
    const revenu = revenuApresAbattement(montant, moisDe(m), type);
    const tranches = tranchesIR(moisDe(m));

    if (abattement.statut === 'refuse') return { refus: abattement.motif };
    if (revenu.statut === 'refuse') return { refus: revenu.motif };
    if (tranches.statut === 'refuse') return { refus: tranches.motif };

    const brut = irParTranches(revenu.valeur, tranches.valeur);
    const b = baremeIR(moisDe(m));
    if (b.statut !== 'refuse' && parts !== null) {
      const dansLeFoyer = impotDeLActiviteAuBareme(revenu.valeur, b.valeur, {
        parts,
        autresRevenus: euros(foyer.autresRevenusFoyer ?? 0),
        impositionCommune: foyer.impositionCommune,
        // Les mêmes entrées que la provision et le comparateur : un seul « impôt de l'activité ».
        deductions: (foyer.versementPerDeductible ?? 0) + (foyer.pensionsAlimentaires ?? 0),
        reductions: foyer.reductionsImpot ?? 0,
        credits: foyer.creditsImpot ?? 0
      });
      return {
        abattement, revenu: revenu.valeur, tranches, brut, decote: null, impot: dansLeFoyer.impot,
        foyer: { parts, autres: foyer.autresRevenusFoyer ?? 0, situationDecisive: dansLeFoyer.situationDecisive }
      };
    }
    // Lot 70 (J4) : la décote, comme le comparateur (`impotDuFoyer`). Le barème
    // nu disait « 373 € » là où le comparateur, pour le même revenu, disait
    // « 0 € » : deux calculs d'un même impôt sur un même écran.
    const impot = b.statut === 'refuse'
      ? brut
      : impotDuFoyer(revenu.valeur, 1, b.valeur.tranches, { parametres: b.valeur.decote, situation: 'seul' });
    return { abattement, revenu: revenu.valeur, tranches, brut, decote: euros(brut - impot), impot, foyer: null };
  }, [ca, caValide, m, type, parts, foyer.autresRevenusFoyer, foyer.impositionCommune, foyer.versementPerDeductible,
    foyer.pensionsAlimentaires, foyer.reductionsImpot, foyer.creditsImpot]);
  const libelleImpot = parts === null ? 'Impôt estimé' : 'Impôt de ton activité';

  return (
    <>
      <Greet
        titre="Simulateurs"
        aide="Des simulations, jamais des déclarations : rien de ce qui est calculé ici n’est enregistré."
        repere={`Barème de ${moisLong(m)}`}
        {...(onAnnee === undefined ? {} : {
          actions: <ChoixAnnee annee={annee ?? new Date().getFullYear()} onAnnee={onAnnee} />
        })}
      />

      {/* Le comparateur AVANT le simulateur : il porte une date limite, le
          simulateur non. Ce qui périme se met devant. Et la CFE juste après :
          elle aussi porte une date — le 15 décembre — mais chaque année. */}
      <ComparateurVl />

      {/* Le choix du régime d'imposition des bénéfices, lui aussi daté : jusqu'au
          dépôt de la 2035 de mai (lot 43). */}
      <ComparateurReel />

      <CarteCfe />

      <Simulateur
        idTitre="titre-ir"
        bandeau={simulation === null || 'refus' in simulation
          ? null
          : { libelle: libelleImpot, valeur: eur(simulation.impot) }}
        titre={<>
          Impôt sur le revenu
          <Info libelle="Explication du calcul de l’impôt">
            {parts === null
              ? <>Le calcul part du chiffre d’affaires encaissé, applique
                l’abattement forfaitaire du régime micro, puis le barème
                progressif tranche par tranche, pour une personne seule sans
                autre revenu&nbsp;: ton foyer n’est pas renseigné dans Réglages ›
                Foyer fiscal. C’est un ordre de grandeur, pas une déclaration.</>
              : <>Le calcul part du chiffre d’affaires encaissé, applique
                l’abattement forfaitaire du régime micro, puis compte ce que ce
                revenu ajoute à l’impôt de ton foyer&nbsp;: tes parts, tes autres
                revenus, tes déductions, réductions et crédits, saisis dans
                Réglages › Foyer fiscal. Le calcul du comparateur, et de ce que tu
                mets de côté.</>}
          </Info>
        </>}
        saisie={
        <label className={styles.champ}>
          <span className={styles.libelleChamp}>Chiffre d’affaires encaissé sur l’année</span>
          <input
            type="text"
            inputMode="decimal"
            className={styles.saisie}
            value={caSaisi}
            onChange={(e) => setSaisie({ annee: anneeDuCalcul, texte: e.target.value })}
            placeholder="0"
            aria-describedby="aide-ca"
          />
          <span id="aide-ca" className={styles.aideChamp}>
            En euros. Le montant réellement encaissé, pas le montant facturé.
          </span>
        </label>
        }
        resultat={<>
        {simulation === null && (
          <p className={styles.attente}>
            Saisis un montant pour voir l’estimation.
          </p>
        )}

        {simulation !== null && 'refus' in simulation && (
          <p className={styles.refus} role="status">
            <strong>Barème indisponible.</strong> {simulation.refus}
          </p>
        )}

        {simulation !== null && !('refus' in simulation) && (
          <>
            <dl className={styles.resultats}>
              <div className={styles.ligne}>
                <dt>Abattement forfaitaire</dt>
                <dd>{pct(simulation.abattement.valeur)}</dd>
              </div>
              <div className={styles.ligne}>
                <dt>Revenu imposable</dt>
                <dd><Montant>{eur(simulation.revenu)}</Montant></dd>
              </div>
              {simulation.foyer !== null && (
                <div className={styles.ligne}>
                  <dt>Ton foyer</dt>
                  <dd>
                    {formaterParts(simulation.foyer.parts)} ·{' '}
                    <Montant>{eur(simulation.foyer.autres)}</Montant> d’autres revenus
                  </dd>
                </div>
              )}
              {simulation.decote !== null && simulation.decote > 0 && (
                <div className={styles.ligne}>
                  <dt>Décote, pour une personne seule</dt>
                  <dd><Montant>{`− ${eur(simulation.decote)}`}</Montant></dd>
                </div>
              )}
              <div className={`${styles.ligne} ${styles.total}`}>
                <dt>{libelleImpot}</dt>
                <dd><Montant>{eur(simulation.impot)}</Montant></dd>
              </div>
            </dl>

            {simulation.foyer === null && (
              <p className={styles.hypothese} role="status">
                Pour une personne seule, sans autre revenu&nbsp;: ton foyer n’est
                pas renseigné. <a href="#/reglages/impot">Le renseigner</a>
              </p>
            )}
            {simulation.foyer?.situationDecisive === true && (
              <p className={styles.hypothese} role="status">
                Ta situation, seul ou en couple, n’est pas renseignée et change
                le montant&nbsp;: le cas le plus coûteux est retenu.
              </p>
            )}

            {/* Une hypothèse n'est jamais tacite : si les tranches de cette
                période ne sont pas publiées, on le dit ici, à côté du chiffre. */}
            {simulation.tranches.statut === 'hypothese' && (
              <p className={styles.hypothese} role="status">
                Tranches non publiées pour cette période — estimation faite sur
                le dernier barème connu, en vigueur depuis {simulation.tranches.depuis}.
              </p>
            )}

            {/* Le détail par tranche ne décrit que le calcul d'une personne
                seule : dans un foyer, le revenu se divise par les parts et
                s'empile sur les autres revenus — les tranches de l'activité
                seule ne disent plus l'impôt. */}
            {simulation.foyer === null && (
              <button
                type="button"
                className={styles.actionDetail}
                onClick={() => setDetailOuvert(true)}
              >
                Voir le détail par tranche
              </button>
            )}
          </>
        )}
        </>}
      />

      <Sheet
        ouvert={detailOuvert}
        titre="Détail par tranche"
        onFermer={() => setDetailOuvert(false)}
      >
        {simulation !== null && !('refus' in simulation) ? (
          <>
            <p className={styles.aideChamp}>
              Chaque tranche ne s’applique qu’à la part du revenu qui la
              dépasse. C’est pourquoi le taux réellement payé reste inférieur au
              taux de la tranche la plus haute atteinte.
            </p>
            {/* Le tableau défile DANS SON CONTENEUR plutôt que d'élargir la
                feuille : quatre colonnes de chiffres ne tiennent pas dans 390 px,
                et les écraser casse les libellés caractère par caractère — le
                défaut que la V1.11 corrigeait précisément sur cet écran. */}
            <div className={styles.tableDefilante}>
            <table className={styles.table}>
              <caption className={styles.legende}>
                Revenu imposable de <Montant>{eur(simulation.revenu)}</Montant>
              </caption>
              <thead>
                <tr>
                  <th scope="col">À partir de</th>
                  <th scope="col">Taux</th>
                  <th scope="col">Part imposée</th>
                  <th scope="col">Impôt</th>
                </tr>
              </thead>
              <tbody>
                {simulation.tranches.valeur.map((tranche, i) => {
                  // `tranches` est déjà restreint à une résolution utilisable
                  // par la garde `!('refus' in simulation)` ci-dessus.
                  const suivante = simulation.tranches.valeur[i + 1];
                  const plafond = suivante?.seuil ?? Infinity;
                  const part = Math.max(0, Math.min(simulation.revenu, plafond) - tranche.seuil);
                  return (
                    <tr key={tranche.seuil} className={part === 0 ? styles.ligneInactive : ''}>
                      <td><Montant>{eur(tranche.seuil)}</Montant></td>
                      <td>{pct(tranche.taux)}</td>
                      <td><Montant>{eur(part)}</Montant></td>
                      <td><Montant>{eurExact(part * tranche.taux)}</Montant></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
            <p className={styles.source}>
              Source du barème&nbsp;: {simulation.tranches.source}, vérifié le{' '}
              {simulation.tranches.verifieLe}.
            </p>
          </>
        ) : (
          <p className={styles.aideChamp}>Aucune simulation à détailler.</p>
        )}
      </Sheet>
    </>
  );
}
