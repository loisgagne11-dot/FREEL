import { useId, useMemo } from 'react';
import { useFaits } from '../../state/store';
import { dateDuJour, vlAu } from '../../state/selecteurs';
import {
  type BeneficeNet, beneficeNetDeLaPeriode, beneficeNetProjete, comparaisonAnPasse, moisEntre, resultatParMoisEntier
} from '../../state/selecteurs.analyse';
import type { Periode } from '../../state/selecteurs.periode';
import { remunerationDuMois } from '../../state/selecteurs.flux';
import { verseConnuAuMois } from '../../state/selecteurs.remuneration';
import { euros } from '../../domain/types';
import { BarreRepartition } from '../components/BarreRepartition';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import { useConfidentialite } from '../useConfidentialite';
import { centaine, deMoisAMois, entier, jourEtMoisLong, libellePeriode } from './Activite.analyse.lecture';
import { type CleVolet, type Ouvrir, Phrase, Porte } from './Activite.analyse.pieces';
import { Info } from '../components/Info';
import st from './Activite.analyse.module.css';
import o from './Activite.analyse.onglets.module.css';

/**
 * Le premier onglet : le bénéfice après impôt, et l'anneau qui dit ce que
 * devient chaque euro encaissé.
 *
 * L'anneau n'est permis que là où il se lit (règle révisée le 22/12,
 * `DIRECTION-VISUELLE.md`) : trois à cinq parts connues et positives qui font
 * le tout. Sans impôt calculable, avec un bénéfice négatif, la barre prend le
 * relais : un anneau à qui il manque une part ment sur toutes les autres.
 */

type ClePart = 'benefice' | 'impot' | 'urssaf' | 'achats';
interface Part {
  readonly cle: ClePart;
  readonly nom: string;
  readonly montant: number | null;
  readonly fond: string;
  readonly arc: string | undefined;
  readonly teinte: 'vert' | 'impot' | 'urssaf' | 'retrait';
}

/** Deux charges sur une ligne, à l'euro où le volet les écrit : 2 908 et 45 € y font 2 953 €, pas 2 954. */
const ensemble = (a: number, b: number) => euros(Math.round(a) + Math.round(b));

/**
 * Les parts de l'encaissé, regroupées comme on les paie : la CFP avec l'URSSAF, la CFE avec les dépenses.
 * Le bénéfice d'abord, c'est le sujet de la carte ; puis de la plus grande à la
 * plus petite (règle du propriétaire, 22/12) : l'impôt passait devant des
 * cotisations moitié plus lourdes. Une part non calculée ferme la marche.
 */
function partsDe(b: BeneficeNet): readonly Part[] {
  const c = b.composition;
  const [benefice, ...retraits]: readonly Part[] = [
    { cle: 'benefice', nom: c.impot === null ? 'Bénéfice avant impôt' : 'Bénéfice après impôt', montant: c.benefice, fond: 'var(--green)', arc: o.arcPale, teinte: 'vert' },
    { cle: 'impot', nom: 'Impôt sur le revenu', montant: c.impot, fond: 'var(--c-impot)', arc: o.arcImpot, teinte: 'impot' },
    { cle: 'urssaf', nom: 'Cotisations et CFP', montant: ensemble(c.cotisations, c.formation), fond: 'var(--c-urssaf)', arc: o.arcUrssaf, teinte: 'urssaf' },
    { cle: 'achats', nom: 'Dépenses et CFE', montant: ensemble(c.depenses, c.cfe), fond: 'var(--bar-soft)', arc: o.arcAchats, teinte: 'retrait' }
  ];
  return [benefice as Part, ...retraits.sort((x, y) => (y.montant ?? -1) - (x.montant ?? -1))];
}

/** Ce qui est versé, et sur combien de mois on le sait : `null` quand on les connaît tous. */
interface Verse { readonly montant: number; readonly surMois: number | null }

const partEntiere = (v: number, total: number): string => `${Math.round((v / total) * 100)} %`;

export function OngletReste(
  { periode, telephone, volet, onOuvrir, onVersements }: {
    readonly periode: Periode; readonly telephone: boolean;
    /** Le volet ouvert : sa ligne le dit au lecteur d'écran. */
    readonly volet: CleVolet | null;
    readonly onOuvrir: Ouvrir; readonly onVersements: () => void;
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
        <h2 id={`${id}-titre`} className={st.lab}>Bénéfice après impôt</h2>
        <p className={st.indication}>{r.motif}</p>
      </section>
    );
  }
  const b = r.valeur;
  const c = b.composition;
  const avantImpot = c.impot === null;
  const liberatoire = moisEntre(b.du, b.au).every((m) => vlAu(faits, m));
  const annuelReparti = (periode.pas === 'trimestre' || periode.pas === 'mois') && r.statut === 'hypothese';
  const titre = avantImpot ? 'Bénéfice avant impôt' : 'Bénéfice après impôt';
  const quand = periode.pas === 'creation' ? deMoisAMois(b.du, b.au)
    : enCours ? `au ${jourEtMoisLong(aujourdhui, aujourdhui)} ${aujourdhui.slice(0, 4)}`
      : periode.pas === 'exercice' ? `${b.au.slice(0, 4)}, ${deMoisAMois(b.du, b.au)}` : libellePeriode(periode);

  return (
    <section className={`${st.carte} ${o.reste}`} aria-labelledby={`${id}-titre`}>
      <div>
        <div className={o.titre}>
          <h2 className={st.lab} id={`${id}-titre`} style={{ fontSize: 12, fontWeight: 400, letterSpacing: '0.12em', color: 'var(--muted-2)' }}>{titre}</h2>
          <Info libelle={`Comprendre le ${titre.toLowerCase()}`}>
            <Phrase>
              Ton chiffre d’affaires encaissé, une fois retirés tes cotisations, tes dépenses, la CFE
              {avantImpot ? '.' : liberatoire ? ' et ton impôt, au versement libératoire.' : ' et ton impôt, celui de ton année projetée au simulateur.'}
            </Phrase>
            {parMois !== null && (
              <Phrase><b>Par mois</b>&nbsp;: la moyenne {parMois.mois === 1 ? 'du mois entier' : `des ${parMois.mois} mois entiers`}, {deMoisAMois(parMois.du, parMois.au)}.</Phrase>
            )}
            {b.tauxEstime && !annuelReparti && <Phrase><b>Estimé</b>&nbsp;: un taux de {b.au.slice(0, 4)} n’est pas encore publié, le dernier connu le remplace.</Phrase>}
            {annuelReparti && <Phrase><b>Réparti</b>&nbsp;: l’impôt et la CFE sont annuels&nbsp;; ils sont comptés ici au prorata de l’encaissé.</Phrase>}
          </Info>
        </div>
        <p className={avantImpot ? `${st.grand} ${st.grandAvant}` : st.grand}>
          <Montant>{entier(c.benefice)}<small>€</small></Montant>
        </p>
        {parMois !== null && <p className={st.soit}><b><Montant>{eur(parMois.montant)}</Montant></b> par mois{avantImpot ? ', avant impôt' : ''}</p>}
        {!avantImpot && <p className={st.soit}><b><Montant>{eur(c.beneficeAvantImpot)}</Montant></b> avant impôt</p>}
        {avantImpot && <p className={o.marque}><strong>◇ Impôt sur le revenu non calculé&nbsp;:</strong> {b.avantImpot}</p>}
        {!avantImpot && (b.tauxEstime || annuelReparti) && <p className={o.marque}>◇ {annuelReparti ? 'Réparti' : 'Estimé'}</p>}
        {!avantImpot && r.statut === 'publie' && (periode.pas === 'trimestre' || periode.pas === 'mois') && (
          <p className={o.marque}>● Calcul exact, au versement libératoire</p>
        )}
      </div>

      <div>
        <p className={o.encaisse}>
          <span className={st.lab}>Chiffre d’affaires encaissé</span>
          <b><Montant>{eur(c.encaisse)}</Montant></b>
          <span className={st.indication}>HT, {quand}</span>
        </p>
        {c.encaisse <= 0
          ? <p className={o.marque}>Rien d’encaissé sur la période&nbsp;: aucune part à répartir.</p>
          : <Repartition b={b} verse={verse} telephone={telephone} volet={volet} onOuvrir={onOuvrir} onVersements={onVersements} />}
      </div>

      <div className={o.pied}>
        <ul className={o.portes}>
          {projete !== null && (
            <Porte
              nom="Projeté au 31 décembre"
              note={projete.statut === 'refuse' ? 'pas encore calculable'
                : `${projete.valeur.composition.impot === null ? 'avant' : 'après'} impôt${projete.valeur.cfeSansAvis ? ', sans la CFE' : ''}`}
              valeur={projete.statut === 'refuse' ? '—' : <Montant>≈&nbsp;{eur(centaine(projete.valeur.composition.benefice))}</Montant>}
              onOuvrir={() => onOuvrir('projete')}
            />
          )}
          {periode.pas !== 'creation' && (
            <Porte
              nom="Comparaison N−1"
              note={comparaison.statut === 'refuse' ? 'à venir' : enCours ? 'encaissés, à la même date' : 'encaissés, même période'}
              valeur={comparaison.statut === 'refuse' ? '—' : (
                <Montant>{signe(comparaison.valeur.cetteAnnee.encaisse - comparaison.valeur.anPasse.encaisse)}</Montant>
              )}
              onOuvrir={() => onOuvrir('n1')}
            />
          )}
        </ul>
      </div>
    </section>
  );
}

/** « +48 720 € » : un écart se lit à son signe. */
const signe = (v: number): string => `${v > 0 ? '+' : ''}${eur(v)}`;

function Repartition(
  { b, verse, telephone, volet, onOuvrir, onVersements }: {
    readonly b: BeneficeNet; readonly verse: Verse | null; readonly telephone: boolean;
    readonly volet: CleVolet | null; readonly onOuvrir: Ouvrir; readonly onVersements: () => void;
  }
) {
  const [confidentiel] = useConfidentialite();
  const total = b.composition.encaisse;
  const parts = partsDe(b);
  const positives = parts.filter((p) => p.montant !== null && p.montant > 0);
  const anneau = positives.length >= 3 && parts.every((p) => p.montant !== null && p.montant >= 0);
  const nomme = (v: number | null): string => (v === null ? 'non calculé' : eur(v));
  const sur = verse === null || verse.surMois === null ? '' : `, sur ${verse.surMois} mois connu${verse.surMois > 1 ? 's' : ''}`;
  // En mode discret, le nom du graphe se lit aussi : il ne dit que les parts, comme les autres graphes.
  const phrase = confidentiel ? `Répartition de l’encaissé : ${parts.map((p) => p.nom).join(', ')}`
    : `${eur(total)} encaissés hors taxes : ${parts.map((p) => `${p.nom} ${nomme(p.montant)}`
    + (p.cle === 'benefice' && verse !== null && verse.montant > 0 ? `, dont ${eur(verse.montant)} versés en rémunération${sur}` : '')).join(', ')}`;
  return (
    <div className={o.duo}>
      {anneau
        ? <Anneau parts={positives} total={total} verse={verse?.montant ?? null} telephone={telephone} phrase={phrase} onOuvrir={onOuvrir} onVersements={onVersements} />
        : (
          <div style={{ width: telephone ? '100%' : 216, flex: 'none' }}>
            <BarreRepartition
              parts={positives.map((p) => ({ cle: p.cle, montant: p.montant ?? 0, teinte: p.teinte, libelle: confidentiel ? p.nom : `${p.nom}, ${nomme(p.montant)}` }))}
              libelle={phrase} onOuvrir={(cle) => onOuvrir(cle as ClePart)}
            />
          </div>
        )}
      <ul className={o.portes}>
        {parts.map((p) => (
          <li key={p.cle}>
            <button type="button" className={`${o.porte} ${o.part}`} aria-haspopup="dialog" aria-expanded={volet === p.cle} onClick={() => onOuvrir(p.cle)}>
              <i className={st.point} style={{ background: p.fond }} aria-hidden="true" />
              <span className={o.porteNom}>{p.nom}</span>{' '}
              <b>{p.montant === null ? '—' : <Montant>{eur(p.montant)}</Montant>}</b>{' '}
              <em>{p.montant === null ? '' : partEntiere(p.montant, total)}</em>
              <span className={o.chevron} aria-hidden="true">›</span>
            </button>
            {p.cle === 'benefice' && verse !== null && verse.montant > 0 && (
              <button type="button" className={`${o.porte} ${o.part} ${o.dont}`} onClick={onVersements}>
                <span className={o.porteNom}>dont versé en rémunération{sur}</span>{' '}
                <b><Montant>{eur(verse.montant)}</Montant></b>{' '}
                <em>{partEntiere(verse.montant, total)}</em>
                <span className={o.chevron} aria-hidden="true">›</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * L'anneau : des arcs de 14 px, séparés de 3. Une part de 2 % garde un arc
 * visible — sous 6 px, elle se lirait comme un défaut du trait.
 *
 * Le « dont versé » est le même arc, plus épais, pris DANS le bénéfice et borné
 * à lui : se verser plus que son bénéfice n'agrandit pas le bénéfice. Le nombre
 * exact est dans la liste.
 */
function Anneau(
  { parts, total, verse, telephone, phrase, onOuvrir, onVersements }: {
    readonly parts: readonly Part[]; readonly total: number; readonly verse: number | null; readonly telephone: boolean;
    readonly phrase: string; readonly onOuvrir: Ouvrir; readonly onVersements: () => void;
  }
) {
  const t = telephone ? 204 : 216;
  const e = 14;
  const rayon = (t - e - 5) / 2 - 2;
  const tour = 2 * Math.PI * rayon;
  const somme = parts.reduce((s, p) => s + (p.montant ?? 0), 0);
  const benefice = parts.find((p) => p.cle === 'benefice')?.montant ?? 0;
  const arc = (longueur: number, depart: number) => ({
    cx: t / 2, cy: t / 2, r: rayon, fill: 'none', transform: `rotate(-90 ${t / 2} ${t / 2})`,
    strokeDasharray: `${Math.max(6, longueur - 3)} ${tour}`, strokeDashoffset: -depart
  });
  let depart = 0;
  const versee = verse === null ? 0 : (tour * Math.min(verse, benefice)) / somme;
  return (
    <svg className={o.anneau} width={t} height={t} viewBox={`0 0 ${t} ${t}`} role="img" aria-label={phrase}>
      {parts.map((p) => {
        const longueur = (tour * (p.montant ?? 0)) / somme;
        const ici = depart;
        depart += longueur;
        return <circle key={p.cle} data-part={p.cle} className={p.arc} strokeWidth={e} {...arc(longueur, ici)} onClick={() => onOuvrir(p.cle)} />;
      })}
      {versee > 6 && <circle data-part="verse" className={o.arcVert} strokeWidth={e + 5} {...arc(versee, 0)} onClick={onVersements} />}
      <text className={o.centre} x={t / 2} y={t / 2 + 4} textAnchor="middle">{partEntiere(benefice, total)}</text>
      <text className={o.sousCentre} x={t / 2} y={t / 2 + 25} textAnchor="middle">te restent</text>
    </svg>
  );
}
