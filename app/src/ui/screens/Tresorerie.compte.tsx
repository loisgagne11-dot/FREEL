import { useMemo, useState } from 'react';
import { estATraiter } from '../../domain/calculs/banque.etat';
import { partsDuVirement } from '../../domain/calculs/banque.virement';
import type { EcritureRapprochable, MouvementBancaire } from '../../domain/calculs/banque';
import type { DateISO } from '../../domain/types';
import type { Faits } from '../../state/schema';
import { type BaseDeLaSuite, CLES_PARTS, NOM_PART } from '../../state/selecteurs.moisParMois';
import type { EtatPilote } from '../../state/selecteurs.pilote';
import { ecrituresRapprochables } from '../../state/selecteurs.rapprochement';
import { etatAchats } from '../../state/selecteurs.achats';
import { provenanceSoldeDe } from '../../state/selecteurs.reglages';
import { AlerteFoyerIncomplet } from '../components/FoyerAIncompleter';
import { Montant } from '../components/Montant';
import { UnEtatALaFois } from '../components/UnEtatALaFois';
import { eur, eurExact } from '../format';
import { enRetard } from '../partsDuCompte';
import { nombreDeQuestions, questionsDuReleve } from '../questionsDuReleve';
import { useTelephone } from '../useTelephone';
import { BarreDesParts, Phrase, Titre, leJour, pourcentages } from './Pilote.pieces';
import { LigneQuiAttend, ecritureDite } from './Releve.question';
import { provenanceDuSolde } from './Tresorerie.lecture';
import { type Cle, Euro, TEINTE } from './Tresorerie.pieces';
import t from './Tresorerie.page.module.css';

export type VoletDuCompte = 'solde' | Cle;
/** Par où l'on entre dans la fenêtre du relevé : un fichier, les questions, ou tout. */
export type Entree = 'import' | 'questions' | 'tout';

/** Trois de chaque : au-delà, la carte dépassait l'anneau. */
const LIGNES = 3;

/**
 * « Sur ton compte », à l'instant : combien, à qui, et ce que le relevé demande.
 */
export function CarteCompte({ faits, etat, base, aujourdhui, onOuvrir, onReleve }: {
  readonly faits: Faits; readonly etat: EtatPilote; readonly base: BaseDeLaSuite; readonly aujourdhui: DateISO;
  readonly onOuvrir: (v: VoletDuCompte) => void; readonly onReleve: (e: Entree) => void;
}) {
  const telephone = useTelephone();
  const { solde } = etat.tresorerie;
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
        <span className={t.provenance}>le {leJour(aujourdhui, aujourdhui)}, {releve === null ? provenanceDuSolde(provenanceSoldeDe(faits), faits.soldeInitialAu, releve, aujourdhui) : `relevé du ${leJour(releve, aujourdhui)}`}</span>
        <span className={t.horsEcran}>, à qui est cet argent</span>
      </button>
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

const combien = (n: number): string => `${n} question${n > 1 ? 's' : ''}`;
const mouvements = (n: number): string => `${n} mouvement${n > 1 ? 's' : ''}`;
/** Ce que les questions pèsent, sans signe : un crédit et un débit inconnus ne s'annulent pas. */
const aExpliquer = (l: readonly MouvementBancaire[]): number => l.filter(estATraiter).reduce((s, m) => s + Math.abs(m.montant), 0);

function InfoDuCompte({ releve }: { readonly releve: boolean }) {
  return (
    <>
      <Phrase><b>L’anneau</b>&nbsp;: à qui est l’argent de ton compte aujourd’hui. « À toi » est ton bénéfice net pas encore versé, trésorerie de sécurité comprise. Le reste est provisionné&nbsp;: tu le dois déjà, ou tu le devras sur ce que tu as encaissé.</Phrase>
      <Phrase>Chaque part s’ouvre&nbsp;: tu y vois de quoi elle est faite, ce que tu as déjà payé compris.</Phrase>
      {releve && <Phrase><b>Rapprochement</b>&nbsp;: FREEL relie seul une ligne du relevé à la facture, à la dépense ou à l’échéance du même montant. Quand il n’est pas sûr, il te pose la question.</Phrase>}
      <Phrase>Une ligne pas encore classée n’est pas retirée du solde.</Phrase>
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
    { cle: 'toi' as const, nom: 'À toi', montant: aToi },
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
     parts positives qui font le solde. Un « à toi » négatif, ou un impôt inconnu,
     n'a pas d'arc — l'anneau attribuerait le compte entier aux autres. */
  const anneau = positives.length >= 3 && aToi > 0 && etat.foyerIncomplet === null;
  return (
    <div className={anneau ? t.anneauEtParts : undefined}>
      {anneau
        ? <Anneau parts={positives} pourcent={part('toi') ?? 0} onOuvrir={onOuvrir} />
        : aToi > 0 && positives.length > 1 && etat.foyerIncomplet === null && (
          <BarreDesParts tout="Ton solde" parts={positives.map((x) => ({ nom: x.cle === 'toi' ? 'à toi' : x.nom, teinte: x.cle, montant: x.montant }))} />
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
    <svg className={t.anneau} viewBox="0 0 140 140" role="img" aria-label={`${pourcent} % de ton solde est à toi, ${100 - pourcent} % est provisionné`}>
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
      <text className={t.part} x="70" y="71" textAnchor="middle">{pourcent} %</text>
      <text x="70" y="88" textAnchor="middle">à toi</text>
    </svg>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   Le relevé : ce qu'il demande, puis ce qui est rapproché
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Les questions du relevé — les mêmes, dans le même ordre et du même nombre que
 * le Pilote annonce (`questionsDuReleve`) —, puis les dernières lignes
 * rapprochées : voir ce qui est relié, c'est savoir ce que la réponse deviendra.
 */
function Releve({ faits, aujourdhui, telephone, onReleve }: {
  readonly faits: Faits; readonly aujourdhui: DateISO; readonly telephone: boolean; readonly onReleve: (e: Entree) => void;
}) {
  const [retenu, setRetenu] = useState<string | null>(null);
  const questions = nombreDeQuestions(faits);
  const montrees = useMemo(() => questionsDuReleve(faits, new Date(), LIGNES), [faits]);
  const enFace = useMemo(() => etatAchats(faits).echeancesEnFace, [faits]);
  const ecritures = useMemo(() => new Map(ecrituresRapprochables(faits).map((e) => [e.id, e])), [faits]);
  if (faits.mouvementsBancaires.length === 0) {
    return (
      <div>
        <p className={t.rien}>Aucun relevé importé&nbsp;: ton solde suit ce que tu notes. Avec ton relevé, FREEL relie chaque ligne à tes factures, à tes achats et à tes échéances.</p>
        {/* Au téléphone, il est déjà en tête de la carte du dessus. */}
        {!telephone && <button type="button" className={`${t.bouton} ${t.vert} ${t.pleineLargeur}`} aria-haspopup="dialog" onClick={() => onReleve('import')}>Importer un relevé</button>}
        <button type="button" className={`${t.bouton} ${t.pleineLargeur}`} aria-haspopup="dialog" onClick={() => onReleve('tout')}>Mouvements du compte</button>
      </div>
    );
  }
  const an = aujourdhui.slice(0, 4);
  const rapproches = faits.mouvementsBancaires.filter((m) => !estATraiter(m));
  const cetteAnnee = rapproches.filter((m) => m.date.startsWith(an)).length;
  const reste = questions - montrees.length;
  return (
    <div>
      <UnEtatALaFois dansUneCarte libelle="Où en est ton relevé" etats={[
        ...(questions === 0 ? [] : [{
          id: 'questions', titre: 'À toi de dire', signe: 'question' as const, sous: combien(questions),
          montant: <Montant>{eurExact(aExpliquer(faits.mouvementsBancaires))}</Montant>,
          contenu: (
            <>
              <ul className={t.lignes}>
                {montrees.map(({ ligne }) => (
                  <LigneQuiAttend key={ligne.mouvement.id} ligne={ligne} echeance={enFace.get(ligne.mouvement.id) ?? null} compte={null} breve
                    onRepondu={(suite) => setRetenu(suite ?? 'Réponse enregistrée. Elle se reprend dans ton relevé.')} />
                ))}
              </ul>
              {reste > 0 && <button type="button" className={t.lienVert} aria-haspopup="dialog" onClick={() => onReleve('questions')}>{reste === 1 ? 'Une autre question' : `${reste} autres questions`}&nbsp;›</button>}
            </>
          )
        }]),
        {
          id: 'reglees', titre: 'C’est rapproché', signe: 'fait' as const, montant: <>{cetteAnnee} <small>{cetteAnnee > 1 ? 'lignes' : 'ligne'}</small></>,
          sous: `${questions === 0 ? 'tout ton relevé, ' : ''}${mouvements(cetteAnnee)} en ${an}`,
          contenu: (
            <ul className={t.lignes}>
              {[...rapproches].sort((a, b) => b.date.localeCompare(a.date)).slice(0, LIGNES)
                .map((m) => <LigneRapprochee key={m.id} m={m} faits={faits} ecriture={m.rapprocheAvec === null ? null : ecritures.get(m.rapprocheAvec) ?? null} />)}
            </ul>
          )
        }
      ]} />
      <p className={t.retenu} role="status">{retenu}</p>
      {/* Hors des deux états : il mène à l'un comme à l'autre. */}
      <button type="button" className={t.lienVert} aria-haspopup="dialog" onClick={() => onReleve('tout')}>Tout le relevé&nbsp;›</button>
    </div>
  );
}

/** Une ligne reliée : ce qu'elle a réglé, en ✓. */
function LigneRapprochee({ m, faits, ecriture }: {
  readonly m: MouvementBancaire; readonly faits: Faits; readonly ecriture: EcritureRapprochable | null;
}) {
  const dit = m.rapprocheAvec !== null
    ? ecriture === null ? 'rapprochée' : ecritureDite(m, ecriture, faits.recettes.find((r) => r.id === ecriture.id)?.numero ?? '')
    : m.sansContrepartie === 'remuneration'
      ? <>versé à toi{m.impot != null && <>, dont <Montant>{eur(partsDuVirement(m).impot)}</Montant> pour l’impôt</>}</>
      : m.ignoree ? 'ignorée, hors de ton solde' : 'sans contrepartie';
  return (
    <li className={t.mouvement}>
      <span className={t.jour}>{`${m.date.slice(8, 10)}/${m.date.slice(5, 7)}`}</span>{' '}
      <span className={t.quoi}>{m.libelle || 'Sans libellé'}<small>{estATraiter(m) ? <span className={t.attention}>◇ à toi de dire</span> : <><span className={t.sur}>✓</span> {dit}</>}</small></span>{' '}
      <span className={m.montant > 0 ? `${t.valeur} ${t.credit}` : t.valeur}><Montant>{`${m.montant > 0 ? '+' : ''}${eurExact(m.montant)}`}</Montant></span>
    </li>
  );
}
