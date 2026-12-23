import { type ReactNode, Suspense, useId, useMemo } from 'react';
import { composantALaDemande } from '../composantALaDemande';
import { useFaits } from '../../state/store';
import { dateDuJour, vlAu } from '../../state/selecteurs';
import {
  beneficeNetDeLaPeriode, beneficeNetProjete, comparaisonAnPasse, moisEntre, resultatParMoisEntier
} from '../../state/selecteurs.analyse';
import { type Periode, exerciceDeLaPeriode } from '../../state/selecteurs.periode';
import { remunerationDuMois } from '../../state/selecteurs.flux';
import { verseConnuAuMois } from '../../state/selecteurs.remuneration';
import { Montant } from '../components/Montant';
import { Info } from '../components/Info';
import { eur } from '../format';
import { useConfidentialite } from '../useConfidentialite';
import { centaine, deMoisAMois, entier, jourEtMoisLong, libellePeriode, signe } from './Activite.analyse.lecture';
import { type CleVolet, type Ouvrir, type Part, type Verse, Phrase, partEntiere, partsDe } from './Activite.analyse.pieces';
import st from './Activite.analyse.module.css';
import o from './Activite.analyse.onglets.module.css';

/** La liste des parts : elle lit les échéances, le bénéfice s'affiche sans l'attendre. */
const OuVaLEncaisse = composantALaDemande(() => import('./Activite.analyse.charges').then((m) => m.OuVaLEncaisse), true);

/**
 * Le premier onglet : ce qu'il te reste, l'anneau, et une seule liste qui dit
 * où va chaque euro encaissé et ce qui en est payé (planche
 * `analyse-propositions.html`, validée le 22/12). Deux cartes écrivaient les
 * mêmes 16 365 € et 10 265 € l'une sous l'autre.
 *
 * L'anneau n'est permis que là où il se lit (règle révisée le 22/12,
 * `DIRECTION-VISUELLE.md`) : trois à cinq parts connues et positives qui font
 * le tout. Sans impôt calculable, avec un bénéfice négatif, il se retire : un
 * anneau à qui il manque une part ment sur toutes les autres.
 */
export function OngletReste(
  { periode, telephone, volet, onOuvrir }: {
    readonly periode: Periode; readonly telephone: boolean;
    /** Le volet ouvert : sa ligne le dit au lecteur d'écran. */
    readonly volet: CleVolet | null; readonly onOuvrir: Ouvrir;
  }
) {
  const faits = useFaits((e) => e.faits);
  const id = useId();
  const aujourdhui = dateDuJour();
  const r = useMemo(() => beneficeNetDeLaPeriode(faits, periode), [faits, periode]);
  const enCours = r.statut !== 'refuse' && r.valeur.au === aujourdhui.slice(0, 7);
  const projete = useMemo(
    () => (periode.pas === 'exercice' && periode.debut.startsWith(aujourdhui.slice(0, 4)) ? beneficeNetProjete(faits) : null),
    [faits, periode, aujourdhui]
  );
  const comparaison = useMemo(() => comparaisonAnPasse(faits, new Date(), periode), [faits, periode]);
  /* « Par mois » sur des mois ENTIERS, comme la Synthèse (lot 78) : le 15 du
     mois, diviser par le mois entamé compté entier donnait un autre nombre. */
  const parMois = useMemo(() => {
    if (r.statut === 'refuse') return null;
    if (!enCours) return r.valeur.mois <= 1 ? null : { montant: r.valeur.composition.benefice / r.valeur.mois, du: r.valeur.du, au: r.valeur.au, mois: r.valeur.mois };
    const e = resultatParMoisEntier(faits, r.valeur.du, new Date());
    return e.statut === 'refuse' ? null : { montant: e.valeur.parMois, du: e.valeur.benefice.du, au: e.valeur.benefice.au, mois: e.valeur.benefice.mois };
  }, [faits, r, enCours]);
  /* Le versé des mois que le relevé ou les saisies couvrent, et combien il en
     manque : avec un relevé d'octobre à décembre, « 6 000 €, 8 % » se lisait
     comme le versé de toute l'année. Le mois en cours ne manque jamais : il
     n'est pas fini. */
  const verse = useMemo((): Verse | null => {
    if (r.statut === 'refuse') return null;
    const mois = moisEntre(r.valeur.du, r.valeur.au);
    const connus = mois.filter((m) => verseConnuAuMois(faits, m));
    if (connus.length === 0) return null;
    const complet = mois.every((m) => connus.includes(m) || m === aujourdhui.slice(0, 7));
    return { montant: connus.reduce((t, m) => t + remunerationDuMois(faits, m), 0), surMois: complet ? null : connus.length };
  }, [faits, r, aujourdhui]);

  if (r.statut === 'refuse') {
    return (
      <section className={st.carte} aria-labelledby={`${id}-titre`}>
        <h2 id={`${id}-titre`} className={st.lab}>Il te reste, après impôt</h2>
        <p className={st.indication}>{r.motif}</p>
      </section>
    );
  }
  const b = r.valeur;
  const c = b.composition;
  const avantImpot = c.impot === null;
  const liberatoire = moisEntre(b.du, b.au).every((m) => vlAu(faits, m));
  const annuelReparti = (periode.pas === 'trimestre' || periode.pas === 'mois') && r.statut === 'hypothese';
  const quand = periode.pas === 'creation' ? deMoisAMois(b.du, b.au)
    : enCours ? `au ${jourEtMoisLong(aujourdhui, aujourdhui)} ${aujourdhui.slice(0, 4)}`
      : periode.pas === 'exercice' ? `${b.au.slice(0, 4)}, ${deMoisAMois(b.du, b.au)}` : libellePeriode(periode);
  const parts = partsDe(b);
  const positives = parts.filter((p) => p.montant !== null && p.montant > 0);
  const anneau = c.encaisse > 0 && positives.length >= 3 && parts.every((p) => p.montant !== null && p.montant >= 0);
  const marque = avantImpot ? null : annuelReparti ? '◇ réparti' : b.tauxEstime ? '◇ estimé'
    : r.statut === 'publie' && (periode.pas === 'trimestre' || periode.pas === 'mois') ? '● exact' : null;
  const n1 = comparaison.statut === 'refuse' || comparaison.valeur.anPasse.encaisse === 0 ? null : comparaison.valeur;

  return (
    <section className={`${st.carte} ${o.reste}`} aria-labelledby={`${id}-titre`}>
      <div className={o.heros}>
        <div>
          <div className={o.titreHeros}>
            <h2 id={`${id}-titre`}>Il te reste, {avantImpot ? 'avant' : 'après'} impôt</h2>
            <Info libelle="Comprendre ce qu’il te reste">
              <Phrase>
                Ton chiffre d’affaires encaissé hors taxes, {quand}, une fois retirés tes cotisations, tes dépenses, la CFE
                {avantImpot ? '.' : liberatoire ? ' et ton impôt, au versement libératoire.' : ' et ton impôt, celui de ton année projetée au simulateur.'}
              </Phrase>
              {parMois !== null && (
                <Phrase><b>Par mois</b>&nbsp;: la moyenne {parMois.mois === 1 ? 'du mois entier' : `des ${parMois.mois} mois entiers`}, {deMoisAMois(parMois.du, parMois.au)}.</Phrase>
              )}
              {marque === '◇ estimé' && <Phrase><b>Estimé</b>&nbsp;: un taux de {b.au.slice(0, 4)} n’est pas encore publié, le dernier connu le remplace.</Phrase>}
              {marque === '◇ réparti' && <Phrase><b>Réparti</b>&nbsp;: l’impôt et la CFE sont annuels&nbsp;; ils sont comptés ici au prorata de l’encaissé.</Phrase>}
              {marque === '● exact' && <Phrase><b>Exact</b>&nbsp;: au versement libératoire, l’impôt se connaît à chaque encaissement.</Phrase>}
              {n1 !== null && <Phrase><b>Par rapport à {n1.anPasse.du.slice(0, 4)}</b>&nbsp;: {enCours ? 'l’encaissé à la même date' : 'l’encaissé de la même période'}, un an plus tôt.</Phrase>}
            </Info>
            {marque !== null && <span className={o.repere}>{marque}</span>}
          </div>
          <p className={avantImpot ? `${st.grand} ${st.grandAvant}` : st.grand}>
            <Montant>{entier(c.benefice)}<small>€</small></Montant>
          </p>
        </div>
        <dl className={o.chiffres}>
          {parMois !== null && <Chiffre nom="Par mois"><Montant>{eur(parMois.montant)}</Montant></Chiffre>}
          {projete !== null && (
            <Chiffre nom="Projeté au 31 déc." onOuvrir={() => onOuvrir('projete')} volet="Le bénéfice projeté au 31 décembre">
              {projete.statut === 'refuse' ? '—' : <Montant>≈&nbsp;{eur(centaine(projete.valeur.composition.benefice))}</Montant>}
            </Chiffre>
          )}
          {!avantImpot && <Chiffre nom="Avant impôt"><Montant>{eur(c.beneficeAvantImpot)}</Montant></Chiffre>}
          {periode.pas !== 'creation' && (
            <Chiffre
              nom={n1 === null ? 'Sur un an' : `Encaissé, par rapport à ${n1.anPasse.du.slice(0, 4)}`}
              onOuvrir={() => onOuvrir('n1')} volet="La comparaison avec l’an passé"
            >
              {n1 === null ? 'à venir' : <Montant>{signe(n1.cetteAnnee.encaisse - n1.anPasse.encaisse)}</Montant>}
            </Chiffre>
          )}
        </dl>
        {anneau && <Anneau parts={positives} total={c.encaisse} telephone={telephone} onOuvrir={onOuvrir} />}
      </div>
      {avantImpot && <p className={o.marque}><strong>◇ Impôt sur le revenu non calculé&nbsp;:</strong> {b.avantImpot}</p>}
      <Suspense fallback={<p role="status" className={st.indication}>Chargement…</p>}>
        {/* Une échéance d'impôt est annuelle : sur un trimestre ou un mois, la
            liste dit les parts, et le payé de l'année reste dit au pied. */}
        <OuVaLEncaisse
          key={periode.debut} parts={parts} encaisse={c.encaisse} verse={verse} volet={volet} telephone={telephone} onOuvrir={onOuvrir}
          annee={exerciceDeLaPeriode(periode)} annuel={periode.pas === 'exercice'}
        />
      </Suspense>
    </section>
  );
}

/** « +48 720 € » : un écart se lit à son signe. */

function Chiffre({ nom, volet, onOuvrir, children }: {
  readonly nom: string; readonly children: ReactNode; readonly volet?: string; readonly onOuvrir?: () => void;
}) {
  return (
    <div>
      <dt>{nom}</dt>
      <dd>{onOuvrir === undefined ? children : (
        <button type="button" className={o.chiffreLien} aria-haspopup="dialog" onClick={onOuvrir}>
          {children}<span className={o.chevron} aria-hidden="true">›</span><span className={st.horsEcran}> {volet}</span>
        </button>
      )}</dd>
    </div>
  );
}

/**
 * L'anneau : des arcs séparés de 2,5 px. Une part de 0,3 % garde un arc
 * visible, sans quoi elle se lirait comme un défaut du trait. Ses nombres sont
 * tous dans la liste, juste dessous.
 */
function Anneau({ parts, total, telephone, onOuvrir }: {
  readonly parts: readonly Part[]; readonly total: number; readonly telephone: boolean; readonly onOuvrir: Ouvrir;
}) {
  const [confidentiel] = useConfidentialite();
  const t = 210;
  const rayon = 84;
  const tour = 2 * Math.PI * rayon;
  const somme = parts.reduce((s, p) => s + (p.montant ?? 0), 0);
  const phrase = confidentiel ? `Répartition de l’encaissé : ${parts.map((p) => p.nom).join(', ')}`
    : `${eur(total)} encaissés hors taxes : ${parts.map((p) => `${p.nom} ${eur(p.montant ?? 0)}`).join(', ')}`;
  let depart = 0;
  return (
    <svg className={o.anneau} width={telephone ? 122 : t} height={telephone ? 122 : t} viewBox={`0 0 ${t} ${t}`} role="img" aria-label={phrase}>
      {parts.map((p) => {
        const longueur = (tour * (p.montant ?? 0)) / somme;
        const ici = depart;
        depart += longueur;
        return (
          <circle
            key={p.cle} data-part={p.cle} className={p.arc} cx={t / 2} cy={t / 2} r={rayon} fill="none" strokeWidth={18}
            transform={`rotate(-90 ${t / 2} ${t / 2})`} strokeDasharray={`${Math.max(1.6, longueur - 2.5)} ${tour}`} strokeDashoffset={-ici}
            onClick={() => onOuvrir(p.cle)}
          />
        );
      })}
      <text className={o.centre} x={t / 2} y={t / 2 + 6} textAnchor="middle">{partEntiere(parts.find((p) => p.cle === 'benefice')?.montant ?? 0, total)}</text>
      {/* Au téléphone, l'anneau est rendu aux trois cinquièmes : 13 unités y feraient 8 px. */}
      <text className={o.sousCentre} style={telephone ? { fontSize: 21 } : undefined} x={t / 2} y={t / 2 + (telephone ? 32 : 28)} textAnchor="middle">te restent</text>
    </svg>
  );
}
