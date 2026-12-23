import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ecrireFaits, useFaits } from '../../state/store';
import { rapprocherLesSures } from '../../state/ecritures.rangement';
import { achatsAClasser } from '../../state/selecteurs.aClasser';
import { type SaisiesAbsentes, saisiesAbsentes } from '../../state/selecteurs.absentes';
import {
  type FiltreCompte, SANS_COMPTE, TOUS_LES_COMPTES, aDesLignesSansCompte, filtreEffectif
} from '../../state/selecteurs.achats.compte';
import { etatAchats } from '../../state/selecteurs.achats';
import { moisEntre } from '../../state/selecteurs.analyse';
import { attendus, releveJusquAu } from '../../state/selecteurs.attendus';
import { rangements } from '../../state/selecteurs.rangement';
import { partsDuReleve, releveDuMois } from '../../state/selecteurs.releveDuMois';
import { dateDuJour } from '../../state/selecteurs';
import { ecartAvecLaBanque } from '../../state/selecteurs.reglages';
import type { Faits } from '../../state/schema';
import type { MouvementBancaire } from '../../domain/calculs/banque';
import { libelleDuCompte } from '../../domain/calculs/comptes';
import type { DepenseRecurrente } from '../../domain/calculs/depenses.prevues';
import { type DateISO, type Mois, moisDe } from '../../domain/types';
import { classeeSeule, estATraiter } from '../../domain/calculs/banque.etat';
import { composantALaDemande } from '../composantALaDemande';
import { EnregistrerLesRangees } from '../components/EnregistrerLesRangees';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { Sheet } from '../components/Sheet';
import { dateCourte, eurExact } from '../format';
import { lignesReglees } from '../lignesReglees';
import { enumerer, somme, vueDesQuestions } from '../questionsDuReleve';
import { useAccordeAuCompte } from '../synchro.affichage';
import { leJour } from './Pilote.pieces';
import { AjouterUnAttendu, Attendus, FenetreRecurrente } from './Releve.attendus';
import { ComptesDuReleve } from './Releve.comptes';
import { LigneTranchee } from './Releve.lignes';
import { type GestesDuMois, MoisDuReleve } from './Releve.mois';
import { LigneQuiAttend } from './Releve.question';
import type { Entree } from './Tresorerie.compte';
import { moisEtAnnee } from './Tresorerie.lecture';
import styles from './Releve.module.css';

const MouvementsDuCompte = composantALaDemande(() => import('../components/MouvementsDuCompte').then((m) => m.MouvementsDuCompte), false);
const ImportDuReleve = composantALaDemande(() => import('./Releve.import').then((m) => m.ImportDuReleve), false);
const AbsentesDuReleve = composantALaDemande(() => import('../components/AbsentesDuReleve').then((m) => m.AbsentesDuReleve), false);
const AchatsAClasser = composantALaDemande(() => import('../components/AchatsAClasser').then((m) => m.AchatsAClasser), false);
const RIEN = (): void => undefined;

/** Les lignes qu'un « Annuler » a rendues : fermer puis rouvrir le relevé les rapprochait de nouveau. */
let reprises: Faits['mouvementsBancaires'] | null = null;

/**
 * « Ton relevé » : tout ce qui touche au relevé bancaire, en une seule fenêtre.
 *
 * Il y en avait trois — les questions, tous les mouvements, l'import —, et une
 * ligne vue dans l'une se corrigeait dans une autre.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUI EST SÛR SE RAPPROCHE SEUL, LE DOUTE SE DEMANDE (décision 65)
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'ancienne application appariait automatiquement les opérations et écrivait
 * le résultat sans poser d'état consultable. Un appariement faux devenait donc
 * invisible, et « chaque opération est rapprochée » ne renvoyait à aucun fait
 * vérifiable.
 *
 * Ici, chaque ligne rapprochée se lit dans sa rubrique et se défait. Elles
 * attendaient toutes un « Enregistrer » (décision 64) : « ya pas de rapprochement
 * automatique qui se font » (propriétaire, 23/12). Ne se confirme plus que ce qui
 * ne s'efface pas — une facture encaissée — et ne se demande que le doute.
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
  const toutes = filtre === TOUS_LES_COMPTES;
  const etat = useMemo(() => etatAchats(faits, new Date(), undefined, filtre), [faits, filtre]);
  const aujourdhui = dateDuJour();
  const total = etat.resumeBanque.total;
  const dernier = etat.mouvements.reduce<DateISO | null>((d, x) => (d === null || x.date > d ? x.date : d), null);
  const liste = useMemo(() => attendus(faits), [faits]);
  const couvert = useMemo(() => releveJusquAu(faits.mouvementsBancaires), [faits.mouvementsBancaires]);
  const choix = useMemo(() => moisAuChoix(faits, liste.at(-1)?.date ?? null), [faits, liste]);
  const [moisChoisi, setMois] = useState<Mois | null>(null);
  /* Le mois du dernier mouvement, pas celui du calendrier : après l'import d'un
     vieux relevé, la fenêtre s'ouvrait sur une période vide. */
  const mois = moisChoisi ?? (dernier === null ? moisDe(aujourdhui) : moisDe(dernier));

  /* Ce que FREEL range se cherche sur tout le relevé, puis se montre si le
     compte choisi en porte une ligne : deux virements partis de deux comptes
     paient ensemble la même échéance. */
  const ranges = useMemo(() => rangements(faits), [faits]);
  const vue = useMemo(() => vueDesQuestions(faits, new Date(), Infinity, ranges), [faits, ranges]);
  const duCompte = useMemo(() => new Set(etat.mouvements.map((x) => x.id)), [etat]);
  const ici = (x: { readonly groupe: { readonly lignes: readonly MouvementBancaire[] } | null }, seule: MouvementBancaire): boolean => (x.groupe?.lignes ?? [seule]).some((l) => duCompte.has(l.id));
  const questions = vue.questions.filter((q) => ici(q, q.ligne.mouvement));
  const rangees = vue.rangees.filter((x) => ici(x, x.mouvement));
  const parts = useMemo(() => partsDuReleve(faits, ranges, (x) => duCompte.has(x.id), toutes), [faits, ranges, duCompte, toutes]);
  const releve = useMemo(() => releveDuMois(faits, mois, ranges, new Date(), parts), [faits, mois, ranges, parts]);

  /* Une ligne à laquelle on vient de répondre reste à sa place : partie dans sa
     rubrique, il faudrait l'y chercher pour reprendre un clic malheureux. */
  const [repondues, setRepondues] = useState<ReadonlySet<string>>(new Set());
  const [derniere, setDerniere] = useState<ReadonlySet<string>>(new Set());
  const [retenu, setRetenu] = useState<string | null>(null);
  /* Ce qui est sûr se rapproche à l'ouverture, puis après chaque réponse qui en
     éclaire d'autres. Le geste se reprend en entier tant que rien n'a bougé
     depuis ; repris, il ne se refait pas, même le relevé rouvert. */
  const [seules, setSeules] = useState<{ readonly nombre: number; readonly avant: Faits; readonly apres: Faits } | null>(null);
  const seul = useRef(true);
  const rapprocher = (): number => {
    if (!seul.current) return 0;
    const avant = useFaits.getState().faits;
    const n = rapprocherLesSures();
    if (n > 0) setSeules({ nombre: n, avant, apres: useFaits.getState().faits });
    return n;
  };
  const accorde = useAccordeAuCompte();
  useEffect(() => { if (accorde && useFaits.getState().faits.mouvementsBancaires !== reprises) rapprocher(); }, [accorde]);
  const repondre = (ids: readonly string[], suite: string | null = null): void => {
    setRepondues((s) => new Set([...s, ...ids]));
    setDerniere(new Set(ids));
    setRetenu(suite);
    rapprocher();
  };
  const reglees = useMemo(() => lignesReglees(faits, etat.mouvements.filter((x) => !estATraiter(x)), toutes), [faits, etat, toutes]);
  /* Une ligne classée qui a le montant d'une échéance compte peut-être deux
     fois : elle demande une réponse, pas un repli. */
  const enTete = reglees.filter((r) => r.lignes.some((x) => repondues.has(x.id) || (!classeeSeule(x) && etat.echeancesEnFace.has(x.id))));
  /* Le compte se dit quand il distingue : répété sur trente-sept lignes du même
     compte, il poussait la réponse à la ligne. */
  const plusieurs = useMemo(() => toutes && new Set(faits.mouvementsBancaires.map((x) => x.compteId)).size > 1, [toutes, faits]);
  const compteDe = (x: MouvementBancaire | undefined): string | null =>
    (plusieurs && x !== undefined ? libelleDuCompte(faits.comptes, x.compteId) ?? 'Non précisé' : null);

  const [recurrente, setRecurrente] = useState<DepenseRecurrente | null>(null);
  const verifier = useRef<HTMLHeadingElement>(null);
  const annonce = useRef<HTMLParagraphElement>(null);
  const dire = (x: string): void => { setRetenu(x); annonce.current?.focus(); };
  const gestes: GestesDuMois = {
    faits, couvert, compteDe, enFace: etat.echeancesEnFace,
    ranges: new Map(ranges.map((x) => [x.mouvement.id, x])), reglees: new Map(reglees.map((r) => [r.cle, r])),
    onRecurrente: setRecurrente, onRepondu: repondre, onRefus: setRetenu,
    onVerifier: () => { verifier.current?.scrollIntoView?.({ block: 'start' }); verifier.current?.focus(); }
  };
  const lignes = useMemo(() => etat.mouvements.length + faits.mouvementsDuCompte.length, [etat, faits]);
  const absentes = useMemo(() => saisiesAbsentes(faits), [faits]);
  const aClasser = useMemo(() => achatsAClasser(faits), [faits]);
  const aDroite = absentes.length > 0 || aClasser.length > 0 || questions.length > 0 || enTete.length > 0 || rangees.length > 0;
  return (
    <Sheet ouvert titre="Ton relevé" variante="atelier" onFermer={onFermer} action={(
      <button type="button" className={styles.importer} aria-expanded={importe} onClick={demanderLImport}>Importer</button>
    )}>
      <div className={styles.fenetre}>
        <div ref={place}>{importe && <Suspense fallback={null}><ImportDuReleve /></Suspense>}</div>

        <div className={styles.filtre}>
          <p>
            {dernier === null ? 'Aucun relevé importé' : `${total} mouvement${total > 1 ? 's' : ''}, au ${leJour(dernier, aujourdhui)}`}
            <Info libelle="Ce que FREEL range, et ce qu’il demande">
              FREEL range chaque ligne dans sa rubrique, d’après ce qu’il
              attend&nbsp;: la première facture due d’abord, tes échéances dans
              l’ordre, tes dépenses qui reviennent, tes virements à toi. Ce qui
              est sûr se rapproche seul, à l’import et à l’ouverture d’ici. Deux
              exceptions&nbsp;: une facture qui devient payée se confirme, parce
              qu’elle entre au livre des recettes ; et quand il hésite, il te
              demande.
              {' '}« Prévu »&nbsp;: tes factures TTC, tes échéances, tes
              dépenses qui reviennent, ton revenu souhaité et la moyenne de tes
              autres dépenses. « Frais de banque »&nbsp;: la ligne compte dans
              ton solde. « Rien à voir avec mon activité »&nbsp;: elle ne compte
              nulle part. Tout se reprend. Tes règles et tes dépenses qui
              reviennent se relisent dans Réglages, Trésorerie & versements.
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
            <ChoixMois mois={mois} choix={choix} onMois={setMois} />
          </div>
        </div>

        {seules !== null && (
          <div role="status" className={styles.seules}>
            <p><b>{seules.nombre > 1 ? `${seules.nombre} lignes rapprochées` : 'Une ligne rapprochée'} automatiquement</b> Ton solde et tes échéances en tiennent compte. Chaque ligne se corrige dans sa rubrique.</p>
            {faits === seules.apres && <button type="button" className={styles.aussi} onClick={() => { seul.current = false; reprises = seules.avant.mouvementsBancaires; ecrireFaits(seules.avant); setSeules(null); }}>Annuler</button>}
          </div>
        )}
        <Ecart faits={faits} questions={vue.nombre} rangees={vue.rangees.length} absentes={absentes} />
        {total === 0 && faits.mouvementsBancaires.length === 0 && (
          <p className={styles.vide}>
            Tant qu’il n’y en a pas, ton solde part du solde initial saisi et de ce que tu notes&nbsp;: il
            n’est pas suivi, et les dépenses ne sont présentées comme rapprochées nulle part.
          </p>
        )}

        <p role="status" ref={annonce} tabIndex={-1} className={styles.note}>{retenu ?? ''}</p>
        <div className={aDroite ? styles.colonnes : undefined}>
          {aDroite && (
            <div className={styles.aDroite}>
              {(questions.length > 0 || enTete.length > 0) && (
                <section className={styles.verifier} aria-labelledby="a-verifier">
                  <h3 id="a-verifier" ref={verifier} tabIndex={-1}>À vérifier{questions.length > 0 && <>{' '}<span>{questions.length}</span></>}</h3>
                  <ul className={styles.liste}>
                    {[
                      ...questions.map(({ ligne, groupe }) => ({
                        poids: poids(groupe?.lignes ?? [ligne.mouvement]), date: ligne.mouvement.date,
                        rendu: (
                          <LigneQuiAttend key={ligne.mouvement.id} enCarte ligne={ligne} groupe={groupe} echeance={groupe === null ? etat.echeancesEnFace.get(ligne.mouvement.id) ?? null : null}
                            compte={compteDe(ligne.mouvement)} onRepondu={(suite) => repondre((groupe?.lignes ?? [ligne.mouvement]).map((x) => x.id), suite)} />
                        )
                      })),
                      ...enTete.map((r) => ({
                        poids: poids(r.lignes), date: r.date,
                        rendu: (
                          <LigneTranchee key={r.cle} enCarte ligne={r} echeance={r.lignes.map((x) => etat.echeancesEnFace.get(x.id)).find((e) => e !== undefined) ?? null}
                            compte={compteDe(r.lignes[0])} prendreLeFocus={r.lignes.some((x) => derniere.has(x.id))}
                            onRepondu={() => repondre(r.lignes.map((x) => x.id))} onRefus={setRetenu} />
                        )
                      }))
                    ].sort((a, b) => b.poids - a.poids || b.date.localeCompare(a.date)).map((x) => x.rendu)}
                  </ul>
                </section>
              )}
              {/* Le bouton disparaît avec ce qu'il a enregistré : le focus va au bilan. */}
              <EnregistrerLesRangees rangees={rangees} onFait={dire} />
              {aClasser.length > 0 && <Suspense fallback={null}><AchatsAClasser groupes={aClasser} onFait={dire} /></Suspense>}
              {absentes.length > 0 && <Suspense fallback={null}><AbsentesDuReleve absentes={absentes} onFait={dire} /></Suspense>}
            </div>
          )}
          <div className={styles.aGauche}>
            {(lignes > 0 || liste.length > 0) && <MoisDuReleve releve={releve} gestes={gestes} />}
            <div className={styles.ajouter}><AjouterUnAttendu faits={faits} onDit={setRetenu} /></div>
            {liste.length > 0 && (
              <details className={styles.toutAttendu} open={entree === 'attendus'}>
                <summary>Pas encore passé <span>{liste.length}</span></summary>
                <Attendus faits={faits} ajout={false} onDit={setRetenu} />
              </details>
            )}
          </div>
        </div>
        <FenetreRecurrente recurrente={recurrente} onFermer={() => setRecurrente(null)} onDit={setRetenu} />
        <ComptesDuReleve faits={faits} />
        <button type="button" className={`${styles.aussi} ${styles.noter}`} aria-haspopup="dialog" onClick={() => setAjout(true)}>Noter un mouvement à la main</button>
        {ajout && <Suspense fallback={null}><MouvementsDuCompte ouvert onFermer={() => setAjout(false)} /></Suspense>}
      </div>
    </Sheet>
  );
}

/** Du plus grand au plus petit, répondue ou non : la ligne ne saute pas sous le doigt. */
const poids = (l: readonly MouvementBancaire[]): number => Math.abs(somme(l));

/** Du premier mouvement au dernier attendu : chaque mois où il y a quelque chose à lire, et ceux d'entre deux. */
function moisAuChoix(faits: Faits, dernierAttendu: DateISO | null): readonly Mois[] {
  const courant = moisDe(dateDuJour());
  const dates = [...faits.mouvementsBancaires, ...faits.mouvementsDuCompte].map((x) => moisDe(x.date));
  const premier = dates.reduce((a, b) => (b < a ? b : a), courant);
  const dernier = [...dates, ...(dernierAttendu === null ? [] : [moisDe(dernierAttendu)])].reduce((a, b) => (b > a ? b : a), courant);
  return moisEntre(premier, dernier);
}

/** ‹ Décembre 2026 › : un pas d'une flèche, ou n'importe quel mois dans la liste. */
function ChoixMois({ mois, choix, onMois }: { readonly mois: Mois; readonly choix: readonly Mois[]; readonly onMois: (m: Mois) => void }) {
  const rang = choix.indexOf(mois);
  const avant = choix[rang - 1];
  const apres = choix[rang + 1];
  return (
    <div className={styles.choixMois} role="group" aria-label="Mois">
      <button type="button" aria-label="Mois précédent" disabled={avant === undefined} onClick={() => { if (avant !== undefined) onMois(avant); }}>‹</button>
      <select aria-label="Mois affiché" value={mois} onChange={(e) => onMois(e.target.value as Mois)}>
        {choix.map((x) => <option key={x} value={x}>{moisEtAnnee(x).replace(/^./u, (c) => c.toUpperCase())}</option>)}
      </select>
      <button type="button" aria-label="Mois suivant" disabled={apres === undefined} onClick={() => { if (apres !== undefined) onMois(apres); }}>›</button>
    </div>
  );
}

/**
 * L'écart entre la banque et tes faits. Il ne s'attribue aux questions que
 * lorsqu'il en est la somme au centime : une échéance notée payée qui n'est pas
 * au relevé en fait un autre, et « réponds, et les deux tombent d'accord »
 * mentirait.
 */
function Ecart({ faits, questions: nombre, rangees, absentes }: { readonly faits: Faits; readonly questions: number; readonly rangees: number; readonly absentes: readonly SaisiesAbsentes[] }) {
  const e = useMemo(() => ecartAvecLaBanque(faits), [faits]);
  if (e === null) return null;
  const attente = faits.mouvementsBancaires.filter(estATraiter);
  const questions = attente.reduce((s, m) => s + m.montant, 0);
  const explique = attente.length > 0 && Math.abs(questions - e.ecart) < 0.005;
  /* Plusieurs causes à la fois : leurs sommes se compensent — un virement reçu
     contre un prélèvement —, et « dont 7 000 € » sous 1 200 € d'écart ne se lit pas. */
  const manquent = absentes.reduce((s, x) => s + x.ids.length, 0);
  const causes = [
    ...(rangees > 0 ? [`${rangees} ligne${rangees > 1 ? 's' : ''} à confirmer`] : []),
    ...(nombre > 0 ? [nombre > 1 ? `tes ${nombre} questions` : 'ta question'] : []),
    ...(manquent > 0 ? [`${manquent} dépense${manquent > 1 ? 's' : ''} que ton relevé ne montre pas`] : [])
  ];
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
              ? nombre === 0 ? 'Ce sont les factures ci-dessous. Marque-les payées, et les deux tombent d’accord.'
                : `${rangees > 0 ? 'Ce sont tes lignes en attente. Confirme, réponds' : nombre === 1 ? 'C’est ta question. Réponds' : `Ce sont tes ${nombre} questions. Réponds`}, et les deux tombent d’accord.`
              : causes.length > 0 ? `À voir : ${enumerer(causes)}.` : 'Un paiement noté à un autre montant, ou une saisie absente du relevé.'}</p>
          </>
        )}
    </div>
  );
}
