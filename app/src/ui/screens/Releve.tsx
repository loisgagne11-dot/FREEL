import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFaits } from '../../state/store';
import {
  type FiltreCompte, SANS_COMPTE, TOUS_LES_COMPTES, aDesLignesSansCompte, filtreEffectif
} from '../../state/selecteurs.achats.compte';
import { etatAchats } from '../../state/selecteurs.achats';
import { premiereAnnee } from '../../state/selecteurs.moisParMois';
import { dateDuJour } from '../../state/selecteurs';
import { ecartAvecLaBanque } from '../../state/selecteurs.reglages';
import type { Faits } from '../../state/schema';
import type { DateISO } from '../../domain/types';
import { estATraiter } from '../../domain/calculs/banque.etat';
import { composantALaDemande } from '../composantALaDemande';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { Sheet } from '../components/Sheet';
import { dateCourte, eurExact } from '../format';
import { vueDesQuestions } from '../questionsDuReleve';
import { leJour } from './Pilote.pieces';
import { ComptesDuReleve } from './Releve.comptes';
import { ImportDuReleve } from './Releve.import';
import { LignesDuReleve } from './Releve.lignes';
import type { Entree } from './Tresorerie.compte';
import { ChoixAnnee } from './Tresorerie.pieces';
import styles from './Releve.module.css';

const MouvementsDuCompte = composantALaDemande(() => import('../components/MouvementsDuCompte').then((m) => m.MouvementsDuCompte), false);
const RIEN = (): void => undefined;

/**
 * « Ton relevé » : tout ce qui touche au relevé bancaire, en une seule fenêtre.
 *
 * Il y en avait trois — les questions, tous les mouvements, l'import —, et une
 * ligne vue dans l'une se corrigeait dans une autre.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUI EST SÛR SE CLASSE SEUL, LE RESTE SE DEMANDE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'ancienne application appariait automatiquement les opérations et écrivait
 * le résultat sans poser d'état consultable. Un appariement faux devenait donc
 * invisible, et « chaque opération est rapprochée » ne renvoyait à aucun fait
 * vérifiable.
 *
 * Ici, une ligne ne se classe seule que sur deux signes à la fois : le montant
 * au centime, et la date de l'échéance ou une règle posée (décision 41, voir
 * `banque.sure`). Elle s'affiche à part, dit ses signes, et s'annule d'un
 * geste. Un seul signe, même s'il n'y a qu'un candidat : l'écran demande.
 */
export function Releve({ entree = 'import', onFermer = RIEN }: { readonly entree?: Entree; readonly onFermer?: () => void }) {
  const faits = useFaits((e) => e.faits);
  const [importe, setImporte] = useState(entree === 'import');
  const [ajout, setAjout] = useState(false);
  /* Le formulaire s'ouvre en tête du corps, et le bouton reste en vue quand la
     liste défile : au milieu des mouvements, le toucher ouvrait un formulaire
     hors de l'écran, et rien ne bougeait (propriétaire, 23/12). On y remonte ;
     et s'il est déjà ouvert plus haut, on y remonte au lieu de le refermer. */
  const place = useRef<HTMLDivElement>(null);
  const [demande, setDemande] = useState(0);
  useEffect(() => { if (demande > 0) place.current?.scrollIntoView?.({ block: 'start' }); }, [demande]);
  const demanderLImport = (): void => {
    const corps = place.current?.parentElement?.parentElement;
    const horsDeVue = place.current != null && corps != null
      && place.current.getBoundingClientRect().bottom < corps.getBoundingClientRect().top;
    if (importe && !horsDeVue) { setImporte(false); return; }
    setImporte(true);
    setDemande((n) => n + 1);
  };
  const [filtreChoisi, setFiltreCompte] = useState<FiltreCompte>(TOUS_LES_COMPTES);
  const filtre = filtreEffectif(filtreChoisi, faits.comptes);
  const etat = useMemo(() => etatAchats(faits, new Date(), undefined, filtre), [faits, filtre]);
  const aujourdhui = dateDuJour();
  const courante = Number(aujourdhui.slice(0, 4));
  const [anChoisi, setAn] = useState<number | null>(null);
  const premiere = useMemo(() => [...faits.mouvementsBancaires, ...faits.mouvementsDuCompte]
    .reduce((m, x) => Math.min(m, Number(x.date.slice(0, 4))), premiereAnnee(faits)), [faits]);
  const total = etat.resumeBanque.total;
  const dernier = etat.mouvements.reduce<DateISO | null>((d, m) => (d === null || m.date > d ? m.date : d), null);
  /* L'année du dernier mouvement, pas celle du calendrier : en janvier, ou après
     l'import d'un vieux relevé, la fenêtre s'ouvrait sur une année vide. */
  const an = anChoisi ?? (dernier === null ? courante : Math.min(courante, Number(dernier.slice(0, 4))));
  return (
    <Sheet ouvert titre="Ton relevé" variante="atelier" onFermer={onFermer} action={(
      <button type="button" className={styles.importer} aria-expanded={importe} onClick={demanderLImport}>Importer</button>
    )}>
      <div className={styles.fenetre}>
        <div ref={place}>{importe && <ImportDuReleve />}</div>

        {/* Une ligne, et non quatre cartes de chiffres : « rapprochées », « classées
            seules » et « à toi de dire » se lisent sur les groupes qu'ils comptent. */}
        <div className={styles.filtre}>
          <p>
            {dernier === null ? 'Aucun relevé importé' : `${total} mouvement${total > 1 ? 's' : ''}, au ${leJour(dernier, aujourdhui)}`}
            <Info libelle="Ce qui se classe seul, et ce que FREEL demande">
              À l’import, FREEL compare chaque ligne à ce qu’il attend&nbsp;: tes
              échéances, tes factures, tes achats déjà notés, tes dépenses qui
              reviennent. Elle se range seule avec deux signes à la fois — le
              montant au centime, et la date ou un nom déjà reconnu —, et
              s’annule d’un geste. Un seul signe ne fait pas une
              certitude&nbsp;: FREEL te demande. Quand plusieurs lignes, à
              elles toutes, tombent sur ce que tu attends — deux virements pour
              trois prélèvements —, il te le propose, jamais il ne le décide.
              {' '}« Des frais de banque, un remboursement »&nbsp;: l’argent a
              bien bougé, la ligne compte dans ton solde. « Rien à voir avec mon
              activité »&nbsp;: elle ne compte nulle part. Tout se reprend. Tes
              règles et tes dépenses qui reviennent se relisent dans Réglages,
              Trésorerie & versements.
            </Info>
          </p>
          <div>
            {faits.comptes.length > 0 && (
              <select aria-label="Compte" value={filtre} onChange={(e) => setFiltreCompte(e.target.value)}>
                <option value={TOUS_LES_COMPTES}>Tous les comptes</option>
                {faits.comptes.map((c) => <option key={c.id} value={c.id}>{c.libelle}</option>)}
                {aDesLignesSansCompte(faits) && <option value={SANS_COMPTE}>Non précisé</option>}
              </select>
            )}
            <ChoixAnnee an={an} de={premiere} a={courante} onAn={setAn} />
          </div>
        </div>

        <Ecart faits={faits} />
        {total === 0 && faits.mouvementsBancaires.length === 0 && (
          <p className={styles.vide}>
            Tant qu’il n’y en a pas, ton solde part du solde initial saisi et de ce que tu notes&nbsp;: il
            n’est pas suivi, et les dépenses ne sont présentées comme rapprochées nulle part.
          </p>
        )}

        <LignesDuReleve faits={faits} etat={etat} an={an} toutes={filtre === TOUS_LES_COMPTES} depart={entree === 'tout' ? 'reglees' : entree === 'attendus' ? 'attendus' : undefined} />
        <ComptesDuReleve faits={faits} />
        <button type="button" className={`${styles.aussi} ${styles.noter}`} aria-haspopup="dialog" onClick={() => setAjout(true)}>Noter un mouvement à la main</button>
        {ajout && <Suspense fallback={null}><MouvementsDuCompte ouvert onFermer={() => setAjout(false)} /></Suspense>}
      </div>
    </Sheet>
  );
}

/**
 * L'écart entre la banque et tes faits. Il ne s'attribue aux questions que
 * lorsqu'il en est la somme au centime : une échéance notée payée qui n'est pas
 * au relevé en fait un autre, et « réponds, et les deux tombent d'accord »
 * mentirait.
 */
function Ecart({ faits }: { readonly faits: Faits }) {
  const e = useMemo(() => ecartAvecLaBanque(faits), [faits]);
  // Deux lignes d'un même paiement ne posent qu'une question : le compte est celui du bouton.
  const nombre = useMemo(() => vueDesQuestions(faits).nombre, [faits]);
  if (e === null) return null;
  const attente = faits.mouvementsBancaires.filter(estATraiter);
  const questions = attente.reduce((s, m) => s + m.montant, 0);
  const explique = attente.length > 0 && Math.abs(questions - e.ecart) < 0.005;
  const detail = (
    <Info libelle="D’où vient cet écart">
      Du {dateCourte(e.du)} au {dateCourte(e.au)}, ta banque a bougé de <Montant>{eurExact(e.banque)}</Montant>,
      tes faits de <Montant>{eurExact(e.faits)}</Montant>. Une différence vient d’un mouvement à traiter, ou d’une
      saisie absente du relevé.
    </Info>
  );
  return (
    <div role="status" className={styles.ecart}>
      {e.ecart === 0
        ? <p><b>Ta banque et tes faits tombent d’accord</b>{detail}</p>
        : (
          <>
            <p><b><Montant>{eurExact(Math.abs(e.ecart))}</Montant> d’écart avec ta banque</b>{detail}</p>
            <p>{explique
              ? nombre === 1 ? 'C’est ta question. Réponds, et les deux tombent d’accord.'
                : `Ce sont tes ${nombre} questions. Réponds, et les deux tombent d’accord.`
              : 'Un mouvement à traiter, ou une saisie absente du relevé.'}</p>
          </>
        )}
    </div>
  );
}
