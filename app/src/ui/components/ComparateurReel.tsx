import { useId, useMemo, useState, type ReactNode } from 'react';
import { useFaits } from '../../state/store';
import { dateDuJour } from '../../state/selecteurs';
import { prerempliDuComparateurReel, type PrerempliComparateurReel } from '../../state/selecteurs.comparateurReel';
import { anneesOuvertesAuReel, comparerMicroEtReel, type ComparaisonReel } from '../../domain/calculs/comparateurReel';
import { euros } from '../../domain/types';
import { Info } from './Info';
import { Montant } from './Montant';
import { Simulateur } from './Simulateur';
import { eur } from '../format';

/** Un pourcentage entier : « 4,08 % » de frais affiche une précision que la question n'a pas. */
const pctRond = (r: number): string => `${Math.round(r * 100)}\u00a0%`;
import vl from './ComparateurVl.module.css';
import styles from './ComparateurReel.module.css';

/**
 * Micro-BNC ou déclaration contrôlée ? (lot 43, planche `comparateur-reel.html`).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUE L'ÉCRAN AJOUTE AU CALCUL : LA JAUGE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La règle qui circule — « le réel vaut le coup au-delà de 34 % de frais » —
 * est fausse : au réel, les frais allègent aussi les cotisations et l'impôt,
 * et le basculement arrive bien avant (13 % sur l'exemple de la planche).
 * La jauge pose les frais de l'année contre ce repère, sur une échelle qui
 * s'arrête aux 34 % : on voit d'un coup d'œil à quelle distance on est.
 *
 * Préremplie avec les faits (recettes encaissées, achats payés TVA récupérée
 * déduite, avis de CFE, foyer), mais modifiable : c'est un simulateur, rien
 * n'est enregistré.
 */
const ABATTEMENT_BNC = 0.34;

const enNombre = (t: string): number | null => {
  if (t.trim() === '') return null;
  const n = Number(t.replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
};

const texte = (n: number | null): string => (n === null ? '' : String(Math.round(n)));

export function ComparateurReel() {
  const faits = useFaits((e) => e.faits);
  const ouvertes = anneesOuvertesAuReel(dateDuJour());
  const [annee, setAnnee] = useState(ouvertes[0] ?? new Date().getFullYear());
  const prerempli = useMemo(() => prerempliDuComparateurReel(faits, annee), [faits, annee]);
  return (
    // La clé remet les champs au prérempli de l'année choisie : garder les
    // recettes de 2027 en passant à 2026 comparerait une année à l'autre.
    <Carte key={annee} annee={annee} ouvertes={ouvertes} onAnnee={setAnnee} prerempli={prerempli} />
  );
}

function Carte({ annee, ouvertes, onAnnee, prerempli }: {
  readonly annee: number;
  readonly ouvertes: readonly number[];
  readonly onAnnee: (a: number) => void;
  readonly prerempli: PrerempliComparateurReel;
}) {
  const id = useId();
  const [recettesSaisies, setRecettes] = useState(texte(prerempli.recettes));
  const [fraisSaisis, setFrais] = useState(texte(prerempli.frais));
  const [cfeSaisie, setCfe] = useState(texte(prerempli.cfe));

  const recettes = enNombre(recettesSaisies);
  const frais = enNombre(fraisSaisis) ?? 0;
  const cfe = enNombre(cfeSaisie) ?? 0;

  const resultat = useMemo(() => recettes === null || recettes <= 0
    ? null
    : comparerMicroEtReel({ ...prerempli.contexte, recettes: euros(recettes), frais: euros(frais), cfe: euros(cfe) }),
  [recettes, frais, cfe, prerempli]);

  const valeur = resultat !== null && resultat.statut !== 'refuse' ? resultat.valeur : null;
  const bandeau = valeur === null ? null : Math.round(valeur.ecart) === 0
    ? { libelle: 'Les deux régimes te laissent la même chose', valeur: eur(0) }
    : {
    libelle: valeur.ecart >= 0 ? 'Le réel te laisse plus que le micro' : 'Le micro te laisse plus que le réel',
    valeur: `+ ${eur(Math.abs(Math.round(valeur.ecart)))}`
  };

  const jauge = (classe: string | undefined) => valeur !== null && recettes !== null && (
    <Jauge classe={classe} recettes={recettes} frais={frais} comparaison={valeur} />
  );

  return (
    <Simulateur
      idTitre={`${id}-titre`}
      bandeau={bandeau}
      titre={<>
        Micro-BNC ou déclaration contrôlée&nbsp;?
        <Info libelle="Ce que compare cet outil">
          Au micro, un abattement de 34&nbsp;% tient lieu de frais, et les
          cotisations se calculent sur les recettes. Au réel, tu déduis tes
          vrais frais, et les cotisations se calculent sur le revenu qui
          reste. On compare ce qui te reste sur l’année dans les deux cas, à
          recettes et frais égaux.
        </Info>
      </>}
      intro={<>
        <p className={vl.echeance} role="note">
          L’option pour {annee} se prend <strong>jusqu’au dépôt de ta déclaration
          de mai {annee + 1}</strong> (la 2035)&nbsp;; elle vaut un an et se reconduit
          seule. Elle fait perdre le versement libératoire et le micro-social.
        </p>
        {ouvertes.length > 1 ? (
          <div className={styles.annees} role="group" aria-label="Exercice comparé">
            {ouvertes.map((a) => (
              <button key={a} type="button" className={styles.annee} aria-pressed={a === annee} onClick={() => onAnnee(a)}>
                {a}
              </button>
            ))}
          </div>
        ) : (
          <p className={styles.note}>
            Exercice {annee} — le seul dont l’option est encore ouverte. De janvier
            à mai {annee + 1}, {annee} et {annee + 1} se choisiront ici.
          </p>
        )}
      </>}
      saisie={
        <div className={vl.champs}>
          {jauge(styles.jaugeTelephone)}
          <p className={vl.champ}>
            <label className={vl.libelle} htmlFor={`${id}-recettes`}>Recettes de l’année (€)</label>
            <input id={`${id}-recettes`} inputMode="decimal" className={vl.saisie} value={recettesSaisies}
              onChange={(e) => setRecettes(e.target.value)} aria-describedby={`${id}-recettes-aide`} />
            <span id={`${id}-recettes-aide`} className={vl.aide}>
              Prérempli avec tes recettes encaissées en {annee}.
            </span>
          </p>
          <p className={vl.champ}>
            <label className={vl.libelle} htmlFor={`${id}-frais`}>Frais déductibles (€)</label>
            <input id={`${id}-frais`} inputMode="decimal" className={vl.saisie} value={fraisSaisis}
              onChange={(e) => setFrais(e.target.value)} aria-describedby={`${id}-frais-aide`} />
            <span id={`${id}-frais-aide`} className={vl.aide}>
              {prerempli.nombreDAchats === 0
                ? <>Aucun achat payé en {annee} dans l’application.</>
                : prerempli.nombreDAchats === 1
                  ? <>Ton achat payé en {annee}, TVA récupérée déduite.</>
                  : <>Tes {prerempli.nombreDAchats} achats payés en {annee}, TVA récupérée déduite.</>}
              {' '}Ajoute ce que coûterait un comptable&nbsp;: il n’est pas compté.
              {prerempli.achatsAuDelaDe500 > 0 && (
                <> {prerempli.achatsAuDelaDe500} achat{prerempli.achatsAuDelaDe500 > 1 ? 's' : ''} de
                  plus de <Montant>500&nbsp;€</Montant> HT&nbsp;: un bien durable s’amortit au réel, il ne se
                  déduit pas en une fois.</>
              )}
            </span>
          </p>
          <p className={vl.champ}>
            <label className={vl.libelle} htmlFor={`${id}-cfe`}>CFE (€)</label>
            <input id={`${id}-cfe`} inputMode="decimal" className={vl.saisie} value={cfeSaisie}
              onChange={(e) => setCfe(e.target.value)} aria-describedby={`${id}-cfe-aide`} />
            <span id={`${id}-cfe-aide`} className={vl.aide}>
              {prerempli.cfe === null ? 'Ton avis de l’année n’est pas saisi : reporte son montant. ' : ''}
              Payée dans les deux régimes&nbsp;; elle ne se déduit qu’au réel.
            </span>
          </p>
          {/* Le foyer ne se modifie pas ici et il change l'impôt : sans cette
              ligne, rien ne dirait d'où vient le chiffre (planche du lot 43). */}
          {prerempli.contexte.foyerManquant.length === 0 && (
            <p className={vl.aide}>
              Foyer&nbsp;: {String(prerempli.contexte.foyer.parts).replace('.', ',')}{' '}
              part{prerempli.contexte.foyer.parts >= 2 ? 's' : ''},{' '}
              {prerempli.contexte.foyer.autresRevenus === 0
                ? 'sans autres revenus'
                : <>autres revenus <Montant>{eur(prerempli.contexte.foyer.autresRevenus)}</Montant></>}
              {' '}— repris de <a href="#/reglages/impot">Réglages › Impôt</a>.
            </p>
          )}
        </div>
      }
      resultat={<>
        {resultat === null && <p className={vl.attente}>Saisis tes recettes de l’année pour comparer.</p>}
        {resultat !== null && resultat.statut === 'refuse' && <p className={vl.refus} role="status">{resultat.motif}</p>}
        {/* `status`, pas `alert` : l'abstention s'affiche dès l'ouverture (ACRE,
            foyer incomplet) et n'a rien d'urgent ; une alerte l'annoncerait par
            dessus tout le reste, et se confondrait avec un filet d'erreur.
            Le refus dit ce qui manque ; sans le chemin, il faudrait chercher où
            le foyer se saisit. */}
        {resultat !== null && resultat.statut === 'refuse' && prerempli.contexte.foyerManquant.length > 0 && (
          <p className={vl.plafond}><a href="#/reglages/impot">Renseigner ton foyer dans Réglages › Impôt</a></p>
        )}
        {valeur !== null && <Resultat annee={annee} valeur={valeur} jauge={jauge(styles.jaugeBureau)} />}
        <details className={vl.limites}>
          <summary>Ce que ce calcul ne dit pas</summary>
          <ul>
            <li><strong>Les cotisations de l’année sur son revenu</strong>, comme une fois les
              régularisations passées&nbsp;: l’année du changement, l’Urssaf appelle d’abord des
              acomptes sur le revenu d’avant.</li>
            <li><strong>Un bien durable s’amortit</strong>&nbsp;: un achat de plus de <Montant>500&nbsp;€</Montant> HT
              ne se déduit pas en une fois au réel.</li>
            <li><strong>La tenue d’une comptabilité</strong> (livre des recettes et des dépenses,
              déclaration 2035) et son coût, si tu la confies.</li>
            <li>Sans l’ACRE, hors Cipav, et pour une activité libérale (BNC) seulement.</li>
          </ul>
          <p>Un résultat serré ne se tranche pas sur ces chiffres seuls&nbsp;: un expert-comptable
            ou ton association de gestion agréée reste l’arbitre.</p>
        </details>
      </>}
    />
  );
}

function Resultat({ annee, valeur, jauge }: { readonly annee: number; readonly valeur: ComparaisonReel; readonly jauge: ReactNode }) {
  const { micro, reel } = valeur;
  const reelGagne = valeur.ecart > 0;
  return (
    <>
      <span className={vl.optionLibelle}>Ce qui te reste sur l’année</span>
      <div className={vl.deux}>
        <div className={`${vl.option} ${!reelGagne ? vl.gagnante : ''}`}>
          <span className={vl.optionLibelle}>Micro-BNC</span>
          <strong className={vl.optionMontant}><Montant>{eur(micro.reste)}</Montant></strong>
          <span className={vl.optionDetail}>au barème</span>
        </div>
        <div className={`${vl.option} ${reelGagne ? vl.gagnante : ''}`}>
          <span className={vl.optionLibelle}>Réel <span className={styles.losange} aria-hidden="true">◇</span></span>
          <strong className={vl.optionMontant}><Montant>{eur(reel.reste)}</Montant></strong>
          <span className={vl.optionDetail}>bénéfice imposable <Montant>{eur(reel.beneficeImposable)}</Montant></span>
        </div>
      </div>
      <p className={vl.verdict}>
        {Math.round(valeur.ecart) === 0
          ? <>Les deux régimes te laissent la même chose en {annee}.</>
          : <><strong>{reelGagne ? 'Le réel' : 'Le micro'} te laisse{' '}
            <Montant>{eur(Math.abs(Math.round(valeur.ecart)))}</Montant> de plus</strong> en {annee}.</>}
      </p>
      {valeur.depasseLePlafond && (
        <p className={vl.hypothese} role="note">
          Ces recettes passent le plafond du micro. Une année seule ne t’en fait pas sortir&nbsp;:
          c’est la deuxième année consécutive au-dessus qui y met fin.
        </p>
      )}
      {jauge}
      <table className={styles.table}>
        <thead><tr><td /><th scope="col">Micro</th><th scope="col">Réel ◇</th></tr></thead>
        <tbody>
          <tr><td>Cotisations et CSG-CRDS</td>
            <td><Montant>{eur(micro.cotisations + micro.formation)}</Montant></td>
            <td><Montant>{eur(reel.detail.total)}</Montant></td></tr>
          <tr><td>Impôt de l’activité</td>
            <td><Montant>{eur(micro.impot)}</Montant></td>
            <td><Montant>{eur(reel.impot)}</Montant></td></tr>
          <tr><td>CFE</td>
            <td><Montant>{eur(micro.cfe)}</Montant></td>
            <td><Montant>{eur(reel.cfe)}</Montant></td></tr>
          <tr className={styles.total}><td>Prélevé</td>
            <td><Montant>{eur(micro.prelevements)}</Montant></td>
            <td><Montant>{eur(reel.prelevements)}</Montant></td></tr>
        </tbody>
      </table>
      <p className={vl.hypothese} role="note">
        <span className={styles.losange} aria-hidden="true">◇</span> Cotisations au réel&nbsp;: retraite
        lue sur les circulaires de la Cnav, les autres lignes sur un barème d’éditeur, pas encore sur
        un texte de l’Urssaf.
      </p>
    </>
  );
}

function Jauge({ classe, recettes, frais, comparaison }: {
  readonly classe: string | undefined;
  readonly recettes: number;
  readonly frais: number;
  readonly comparaison: ComparaisonReel;
}) {
  const equilibre = comparaison.fraisDEquilibre;
  // L'échelle s'arrête à 34 % — ou plus loin si l'équilibre ou les frais y
  // sont : un repère hors de la barre ne se lirait plus.
  const borne = Math.max(ABATTEMENT_BNC, frais / recettes, equilibre === null ? 0 : equilibre / recettes);
  const position = (montant: number): string => `${Math.min(100, (montant / recettes / borne) * 100)}%`;
  return (
    <div className={`${styles.jauge} ${classe ?? ''}`}>
      <span className={vl.optionLibelle}>Poids de tes frais</span>
      <div className={styles.barre} aria-hidden="true">
        <div className={styles.plein} style={{ width: position(frais) }} />
        {equilibre !== null && <div className={styles.repere} style={{ left: position(equilibre) }} />}
      </div>
      <div className={styles.axe} aria-hidden="true">
        <span>0</span>
        {equilibre !== null && <span>équilibre <Montant>{eur(equilibre)}</Montant></span>}
        <span>34&nbsp;% · <Montant>{eur(Math.round(recettes * ABATTEMENT_BNC))}</Montant></span>
      </div>
      <p className={styles.phrase}>
        Tes frais&nbsp;: <strong><Montant>{eur(frais)}</Montant></strong> ({pctRond(frais / recettes)}).{' '}
        {equilibre === null
          ? <>Le réel ne l’emporte pas, même avec des frais égaux aux recettes.</>
          : equilibre === 0
            ? <>Le réel l’emporte dès le premier euro de frais.</>
            : <>Le réel l’emporte au-delà de <strong><Montant>{eur(equilibre)}</Montant></strong>{' '}
              ({pctRond(equilibre / recettes)} des recettes)&nbsp;: il change aussi tes cotisations.</>}
      </p>
    </div>
  );
}
