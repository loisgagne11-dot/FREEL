import { useMemo, useState } from 'react';
import { estATraiter } from '../../domain/calculs/banque.etat';
import { resteSurLAutreCompte } from '../../domain/calculs/banque.regroupements';
import type { DateISO } from '../../domain/types';
import type { Faits } from '../../state/schema';
import { type BaseDeLaSuite, CLES_PARTS, NOM_PART } from '../../state/selecteurs.moisParMois';
import type { EtatPilote } from '../../state/selecteurs.pilote';
import { attendus } from '../../state/selecteurs.attendus';
import { etatAchats } from '../../state/selecteurs.achats';
import { provenanceSoldeDe, verificationDuSolde } from '../../state/selecteurs.reglages';
import { AlerteFoyerIncomplet } from '../components/FoyerAIncompleter';
import { EnregistrerLesRangees } from '../components/EnregistrerLesRangees';
import { Montant } from '../components/Montant';
import { EtatDeLaVerification } from '../components/VerifierLeSolde';
import { UnEtatALaFois } from '../components/UnEtatALaFois';
import { auCentime, eurExact } from '../format';
import { enRetard } from '../partsDuCompte';
import { type LigneReglee, lignesReglees } from '../lignesReglees';
import { dejaComptees, vueDesQuestions } from '../questionsDuReleve';
import { useTelephone } from '../useTelephone';
import { BarreDesParts, Phrase, Titre, leJour, pourcentages } from './Pilote.pieces';
import { Attendus } from './Releve.attendus';
import { LigneQuiAttend } from './Releve.question';
import { provenanceDuSolde } from './Tresorerie.lecture';
import { type Cle, Euro, TEINTE } from './Tresorerie.pieces';
import t from './Tresorerie.page.module.css';

export type VoletDuCompte = 'solde' | 'verifier' | Cle;
/** Par où l'on entre dans la fenêtre du relevé : un fichier, les questions, ou tout. */
export type Entree = 'import' | 'questions' | 'attendus' | 'tout';

/** Trois de chaque : au-delà, la carte dépassait l'anneau. */
const LIGNES = 3;
const ORDRE = ['questions', 'attendus', 'reglees'];

/**
 * « Sur ton compte », à l'instant : combien, à qui, et ce que le relevé demande.
 */
export function CarteCompte({ faits, etat, base, aujourdhui, onOuvrir, onReleve }: {
  readonly faits: Faits; readonly etat: EtatPilote; readonly base: BaseDeLaSuite; readonly aujourdhui: DateISO;
  readonly onOuvrir: (v: VoletDuCompte) => void; readonly onReleve: (e: Entree) => void;
}) {
  const telephone = useTelephone();
  const { solde } = etat.tresorerie;
  const verification = useMemo(() => verificationDuSolde(faits), [faits]);
  const ailleurs = resteSurLAutreCompte(faits);
  const releve = faits.mouvementsBancaires.reduce<DateISO | null>((d, m) => (d === null || m.date > d ? m.date : d), null);
  const compte = (
    <>
      {/* Au téléphone, l'en-tête de la page est pris par ses deux vues : l'import
          vit ici, en regard du solde qu'il met à jour. Il attendait sous l'anneau,
          ou au fond du relevé une fois le premier importé : introuvable
          (propriétaire, 23/12). Au bureau, il est dans l'en-tête. */}
      <Titre id="sur-ton-compte" info={<InfoDuCompte releve={releve !== null} />}
        lien={telephone && <button type="button" className={t.importer} aria-haspopup="dialog" onClick={() => onReleve('import')}>Importer un relevé</button>}>Sur ton compte</Titre>
      <button type="button" className={t.solde} aria-haspopup="dialog" onClick={() => onOuvrir('solde')}>
        <span className={solde < 0 ? `${t.chiffre} ${t.negatif}` : t.chiffre}><Euro m={solde} /></span>{' '}
        {/* La date du jour vit ici, à côté du montant qu'elle date : elle était en sous-titre de la page. */}
        <span className={t.provenance}>le {leJour(aujourdhui, aujourdhui)}{verification !== null ? '' : ', '}{verification !== null ? '' : releve === null ? provenanceDuSolde(provenanceSoldeDe(faits), faits.soldeInitialAu, releve, aujourdhui) : `relevé du ${leJour(releve, aujourdhui)}`}</span>
        {/* L'argent viré vers l'autre compte pro et pas encore prélevé : il est
            dans ce solde, pas sur ce relevé. */}
        {ailleurs > 0 && <span className={t.provenance}>dont <Montant>{auCentime(ailleurs)}</Montant> sur ton autre compte</span>}
        <span className={t.horsEcran}>, à qui est cet argent</span>
      </button>
      {verification !== null && (
        <button type="button" className={t.verification} aria-haspopup="dialog" onClick={() => onOuvrir(verification.etat === 'egal' ? 'solde' : 'verifier')}>
          <EtatDeLaVerification v={verification} aujourdhui={aujourdhui} note={verification.etat === 'egal' ? dejaComptees(faits) : undefined} />
        </button>
      )}
      <Parts etat={etat} base={base} aujourdhui={aujourdhui} onOuvrir={onOuvrir} />
      {etat.foyerIncomplet !== null && <AlerteFoyerIncomplet manquants={etat.foyerIncomplet} />}
    </>
  );
  const ceQuIlDemande = <Releve faits={faits} aujourdhui={aujourdhui} telephone={telephone} onReleve={onReleve} />;
  return telephone
    ? (
      <>
        <section className={t.carte} aria-labelledby="sur-ton-compte">{compte}</section>
        <section className={t.carte} aria-label="Ton relevé">{ceQuIlDemande}</section>
      </>
    )
    : <section className={`${t.carte} ${t.deux}`} aria-labelledby="sur-ton-compte"><div>{compte}</div>{ceQuIlDemande}</section>;
}

const mouvements = (n: number): string => `${n} mouvement${n > 1 ? 's' : ''}`;

function InfoDuCompte({ releve }: { readonly releve: boolean }) {
  return (
    <>
      <Phrase><b>L’anneau</b>&nbsp;: à qui est l’argent de ton compte aujourd’hui. La trésorerie nette est ton solde moins les provisions&nbsp;: ton bénéfice après impôt pas encore versé, trésorerie de sécurité comprise. Le reste est provisionné&nbsp;: tu le dois déjà, ou tu le devras sur ce que tu as encaissé.</Phrase>
      <Phrase>Chaque part s’ouvre&nbsp;: tu y vois de quoi elle est faite, ce que tu as déjà payé compris.</Phrase>
      {releve && <Phrase><b>Rapprochement</b>&nbsp;: FREEL range chaque ligne du relevé dans sa rubrique, avec la facture, la dépense ou l’échéance qu’elle règle. Ce qui est sûr se rapproche seul, à l’import. Quand il n’est pas sûr, il te pose la question.</Phrase>}
      <Phrase>Toutes les lignes du relevé comptent dans le solde, même sans réponse. Une rentrée sans réponse attend à part&nbsp;: FREEL ne sait pas encore quelle part en revient à l’État.</Phrase>
    </>
  );
}

/** L'anneau et ses parts, de la plus grande à la plus petite. */
function Parts({ etat, base, aujourdhui, onOuvrir }: {
  readonly etat: EtatPilote; readonly base: BaseDeLaSuite; readonly aujourdhui: DateISO; readonly onOuvrir: (v: VoletDuCompte) => void;
}) {
  const v = base.depart.provisions;
  const aToi = etat.tresorerie.dispo;
  const parts: readonly { readonly cle: Cle; readonly nom: string; readonly montant: number }[] = [
    { cle: 'toi' as const, nom: 'Trésorerie nette', montant: aToi },
    ...CLES_PARTS.map((cle) => ({ cle, nom: NOM_PART[cle], montant: v[cle] }))
      // L'impôt sans foyer complet n'est pas nul, il est inconnu : la ligne reste.
      .filter((x) => x.montant >= 0.5 || (x.cle === 'impot' && etat.foyerIncomplet !== null))
  ].sort((a, b) => b.montant - a.montant);
  const positives = parts.filter((x) => x.montant >= 0.5);
  const pc = pourcentages(positives.map((x) => x.montant));
  const part = (cle: Cle): number | null => {
    const i = positives.findIndex((x) => x.cle === cle);
    return i < 0 ? null : pc[i] ?? 0;
  };
  /* L'anneau ne se dessine que là où il dit vrai (règle E12) : trois à cinq
     parts positives qui font le solde. Une trésorerie nette négative, ou un impôt inconnu,
     n'a pas d'arc — l'anneau attribuerait le compte entier aux autres. */
  const anneau = positives.length >= 3 && aToi > 0 && etat.foyerIncomplet === null;
  return (
    <div className={anneau ? t.anneauEtParts : undefined}>
      {anneau
        ? <Anneau parts={positives} pourcent={part('toi') ?? 0} onOuvrir={onOuvrir} />
        : aToi > 0 && positives.length > 1 && etat.foyerIncomplet === null && (
          <BarreDesParts tout="Ton solde" parts={positives.map((x) => ({ nom: x.cle === 'toi' ? 'trésorerie nette' : x.nom, teinte: x.cle, montant: x.montant }))} />
        )}
      <ul className={t.parts} aria-label="À qui est l’argent du compte">
        {parts.map((x) => (
          <li key={x.cle}>
            <button type="button" aria-haspopup="dialog" onClick={() => onOuvrir(x.cle)}>
              <i style={{ background: TEINTE[x.cle] }} aria-hidden="true" />
              <span className={t.nom}>
                {x.nom}
                {x.cle !== 'toi' && enRetard(base.p.duDate, x.cle, aujourdhui) && <> <small className={t.retard}><span aria-hidden="true">▲ </span>en retard</small></>}
              </span>{' '}
              {part(x.cle) !== null && etat.foyerIncomplet === null && <><span className={t.pourcent}>{part(x.cle)} %</span>{' '}</>}
              <span className={x.montant < 0 ? `${t.montant} ${t.negatif}` : t.montant}>
                {x.cle === 'impot' && etat.foyerIncomplet !== null ? '◇ à compléter' : <Euro m={x.montant} />}
              </span>
              <span className={t.fleche} aria-hidden="true">›</span>
            </button>
          </li>
        ))}
        {etat.tresorerie.sansReponse >= 0.5 && (
          <li>
            <a className={t.aConfirmer} href="#/tresorerie/questions">
              <i style={{ background: 'var(--bar-soft)' }} aria-hidden="true" />
              <span className={t.nom}>Reçu, à confirmer</span>{' '}
              <span className={t.montant}><Euro m={etat.tresorerie.sansReponse} /></span>
              <span className={t.fleche} aria-hidden="true">›</span>
            </a>
          </li>
        )}
      </ul>
    </div>
  );
}

const RAYON = 54;
const TOUR = 2 * Math.PI * RAYON;

function Anneau({ parts, pourcent, onOuvrir }: {
  readonly parts: readonly { readonly cle: Cle; readonly montant: number }[]; readonly pourcent: number; readonly onOuvrir: (v: VoletDuCompte) => void;
}) {
  const total = parts.reduce((s, x) => s + x.montant, 0);
  let depart = 0;
  return (
    <svg className={t.anneau} viewBox="0 0 140 140" role="img" aria-label={`${pourcent} % de ton solde est ta trésorerie nette, ${100 - pourcent} % est provisionné`}>
      {parts.map((x) => {
        const longueur = (x.montant / total) * TOUR;
        const ici = depart;
        depart += longueur;
        const trait = Math.max(1.5, longueur - 2);
        return (
          <circle key={x.cle} data-part={x.cle} cx="70" cy="70" r={RAYON} fill="none" stroke={TEINTE[x.cle]} strokeWidth="20" transform="rotate(-90 70 70)"
            strokeDasharray={`${trait} ${TOUR - trait}`} strokeDashoffset={-ici} onClick={() => onOuvrir(x.cle)} />
        );
      })}
      <text className={t.part} x="70" y="66" textAnchor="middle">{pourcent} %</text>
      <text x="70" y="82" textAnchor="middle">trésorerie<tspan x="70" dy="13">nette</tspan></text>
    </svg>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   Le relevé : ce qu'il demande, puis ce qui est rapproché
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Le relevé en trois temps : ce qu'il demande — les mêmes questions, dans le
 * même ordre et du même nombre que le Pilote annonce (`vueDesQuestions`) —, ce
 * que FREEL attend de voir passer, et les dernières lignes rapprochées.
 */
function Releve({ faits, aujourdhui, telephone, onReleve }: {
  readonly faits: Faits; readonly aujourdhui: DateISO; readonly telephone: boolean; readonly onReleve: (e: Entree) => void;
}) {
  const [retenu, setRetenu] = useState<string | null>(null);
  const { nombre: questions, questions: montrees, rangees, aExpliquer } = useMemo(() => vueDesQuestions(faits, new Date(), LIGNES), [faits]);
  const enFace = useMemo(() => etatAchats(faits).echeancesEnFace, [faits]);
  const attente = useMemo(() => attendus(faits).length, [faits]);
  const rapproches = useMemo(() => faits.mouvementsBancaires.filter((m) => !estATraiter(m)), [faits]);
  const dernieres = useMemo(() => lignesReglees(faits, rapproches).slice(0, LIGNES), [faits, rapproches]);
  const an = aujourdhui.slice(0, 4);
  const cetteAnnee = rapproches.filter((m) => m.date.startsWith(an)).length;
  const reste = questions - montrees.length;
  const sansReleve = faits.mouvementsBancaires.length === 0;
  const voir = (texte: string, e: Entree) => <button type="button" className={t.lienVert} aria-haspopup="dialog" onClick={() => onReleve(e)}>{texte}&nbsp;›</button>;
  return (
    <div>
      {sansReleve && (
        <>
          <p className={t.rien}>Aucun relevé importé&nbsp;: ton solde suit ce que tu notes. Avec ton relevé, FREEL relie chaque ligne à tes factures, à tes achats et à tes échéances.</p>
          {/* Au téléphone, il est déjà en tête de la carte du dessus. */}
          {!telephone && <button type="button" className={`${t.bouton} ${t.vert} ${t.pleineLargeur}`} aria-haspopup="dialog" onClick={() => onReleve('import')}>Importer un relevé</button>}
        </>
      )}
      {rangees.length > 0 && <div className={t.aEnregistrer}><EnregistrerLesRangees rangees={rangees} onFait={setRetenu} /></div>}
      <UnEtatALaFois dansUneCarte serre libelle="Où en est ton relevé" etats={[
        ...(questions === 0 ? [] : [{
          id: 'questions', titre: 'À vérifier', signe: 'question' as const, montant: questions,
          sous: <><Montant>{eurExact(aExpliquer)}</Montant> à expliquer</>,
          contenu: (
            <>
              <ul className={t.lignes}>
                {montrees.map(({ ligne, groupe }) => (
                  <LigneQuiAttend key={ligne.mouvement.id} ligne={ligne} groupe={groupe} echeance={groupe === null ? enFace.get(ligne.mouvement.id) ?? null : null} compte={null} breve
                    onRepondu={(suite) => setRetenu(suite ?? 'Réponse enregistrée. Elle se reprend dans ton relevé.')} />
                ))}
              </ul>
              {reste > 0 && voir(reste === 1 ? 'Une autre question' : `${reste} autres questions`, 'questions')}
            </>
          )
        }]),
        ...(sansReleve ? [] : [{
          id: 'reglees', titre: 'C’est rapproché', signe: 'fait' as const, montant: cetteAnnee,
          sous: `${questions === 0 && rangees.length === 0 ? 'tout ton relevé, ' : ''}${mouvements(cetteAnnee)} en ${an}`,
          contenu: <ul className={t.lignes}>{dernieres.map((r) => <LigneRapprochee key={r.cle} r={r} />)}</ul>
        }]),
        {
          id: 'attendus', titre: 'Pas encore passé', signe: 'plus_tard' as const, montant: attente,
          contenu: (
            <>
              <Attendus faits={faits} max={LIGNES} onDit={setRetenu} />
              {attente > LIGNES && voir(`${attente - LIGNES} autre${attente - LIGNES > 1 ? 's' : ''}`, 'attendus')}
            </>
          )
        }
      ].sort((a, b) => ORDRE.indexOf(a.id) - ORDRE.indexOf(b.id))} depart={questions === 0 && !sansReleve ? 'reglees' : undefined} />
      <p className={t.retenu} role="status">{retenu}</p>
      {/* Hors des trois états : il mène à l'un comme à l'autre. */}
      {sansReleve ? <button type="button" className={`${t.bouton} ${t.pleineLargeur}`} aria-haspopup="dialog" onClick={() => onReleve('tout')}>Mouvements du compte</button>
        : voir('Tout le relevé', 'tout')}
    </div>
  );
}

/** Une ligne reliée : ce qu'elle a réglé, en ✓. */
function LigneRapprochee({ r }: { readonly r: LigneReglee }) {
  return (
    <li className={t.mouvement}>
      <span className={t.jour}>{`${r.date.slice(8, 10)}/${r.date.slice(5, 7)}`}</span>{' '}
      <span className={t.quoi}><span className={t.sur}>✓</span> {r.titre}<small>{r.banque || 'Sans libellé'}{r.details.map((d, i) => <span key={i}>{' · '}{d}</span>)}</small></span>{' '}
      <span className={r.montant > 0 ? `${t.valeur} ${t.credit}` : t.valeur}><Montant>{`${r.montant > 0 ? '+' : ''}${eurExact(r.montant)}`}</Montant></span>
    </li>
  );
}
