import { Suspense, useState } from 'react';
import { enregistrerLesRangees } from '../../state/ecritures.rangement';
import type { DepenseRecurrente } from '../../domain/calculs/depenses.prevues';
import type { EcritureRapprochable, MouvementBancaire } from '../../domain/calculs/banque';
import { classeeSeule } from '../../domain/calculs/banque.etat';
import { REPAS } from '../../domain/calculs/depenses.categories';
import type { DateISO, Mois } from '../../domain/types';
import type { Faits } from '../../state/schema';
import type { Attendu } from '../../state/selecteurs.attendus';
import { dateDuJour } from '../../state/selecteurs';
import { fournisseurDepuisLibelle } from '../../state/selecteurs.achats.suivi';
import type { Rangement } from '../../state/selecteurs.rangement';
import type { PartDuMois, PosteDuMois, ReleveDuMois, SectionDuMois } from '../../state/selecteurs.releveDuMois';
import { useFaits } from '../../state/store';
import { Montant } from '../components/Montant';
import { composantALaDemande } from '../composantALaDemande';
import { auCentime, eur } from '../format';
import type { LigneReglee } from '../lignesReglees';
import { enumerer } from '../questionsDuReleve';
import { NOM_RUBRIQUE, TEINTE_RUBRIQUE } from '../rubriques';
import { leJour } from './Pilote.pieces';
import { LigneAttendue } from './Releve.attendus';
import { LigneTranchee } from './Releve.lignes';
import { Ligne, Retirer } from './Releve.question';
import m from './Releve.mois.module.css';
import styles from './Releve.module.css';

const AutreChose = composantALaDemande(() => import('../components/AutreChose').then((x) => x.AutreChose), false);

/** Tout ce qu'une ligne du mois sait faire : les mêmes gestes quelle que soit sa rubrique. */
export interface GestesDuMois {
  readonly faits: Faits;
  readonly couvert: DateISO | null;
  readonly ranges: ReadonlyMap<string, Rangement>;
  readonly reglees: ReadonlyMap<string, LigneReglee>;
  readonly enFace: ReadonlyMap<string, EcritureRapprochable>;
  readonly compteDe: (x: MouvementBancaire | undefined) => string | null;
  readonly onRecurrente: (r: DepenseRecurrente) => void;
  readonly onRepondu: (ids: readonly string[], suite: string | null) => void;
  readonly onRefus: (motif: string) => void;
  readonly onVerifier: () => void;
}

/**
 * Le mois, rubrique par rubrique : ce que FREEL prévoyait, ce qui est passé
 * (planche `releve-par-rubrique.html`, décision 64). La liste ligne à ligne
 * laissait chercher : « ça reste compliqué à mettre à jour » (propriétaire, 23/12).
 */
export function MoisDuReleve({ releve, gestes }: { readonly releve: ReleveDuMois; readonly gestes: GestesDuMois }) {
  const [ouvertes, setOuvertes] = useState<ReadonlySet<string>>(new Set());
  const basculer = (cle: string): void => setOuvertes((s) => {
    const suite = new Set(s);
    if (!suite.delete(cle)) suite.add(cle);
    return suite;
  });
  const section = (cle: string, titre: string, s: SectionDuMois) => s.postes.length > 0 && (
    <section aria-label={titre}>
      <h3 className={m.titre}><span>{titre}</span>{' '}<Chiffre prevu={s.prevu} passe={s.passe} /></h3>
      {s.postes.map((p) => (
        <Poste key={p.rubrique} poste={p} mois={releve.mois} gestes={gestes} ouvert={ouvertes.has(`${cle}|${p.rubrique}`)} onBasculer={() => basculer(`${cle}|${p.rubrique}`)} />
      ))}
    </section>
  );
  const vide = releve.rentrees.postes.length === 0 && releve.sorties.postes.length === 0 && releve.hors.length === 0;
  if (vide) return <p className={styles.vide}>Rien ce mois-là, ni prévu ni passé.</p>;
  return (
    <div className={m.mois}>
      <div className={m.entete} aria-hidden="true"><span>prévu</span><span>passé</span></div>
      {section('rentrees', 'Rentrées', releve.rentrees)}
      {section('sorties', 'Sorties', releve.sorties)}
      {releve.hors.length > 0 && (
        <section aria-label={NOM_RUBRIQUE.hors}>
          <Poste poste={{ rubrique: 'hors', prevu: null, passe: 0, parts: releve.hors, attendus: [] }} mois={releve.mois} gestes={gestes}
            ouvert={ouvertes.has('hors')} onBasculer={() => basculer('hors')} />
        </section>
      )}
    </div>
  );
}

/** Le prévu et le passé. « — » : rien n'est passé, et « 0 € » aurait l'air d'un montant. */
function Chiffre({ prevu, passe, centimes = false }: { readonly prevu: number | null; readonly passe: number | null; readonly centimes?: boolean }) {
  const dit = (x: number): string => (centimes ? auCentime(x) : eur(x));
  return (
    <>
      <span className={m.prevu}>{prevu !== null && prevu > 0 && <><span className={m.motPrevu}>prévu </span><Montant>{dit(prevu)}</Montant></>}</span>{' '}
      <span className={m.passe}>{passe === null || Math.abs(passe) < 0.005 ? <span aria-label="rien de passé">—</span> : <Montant>{dit(passe)}</Montant>}</span>
    </>
  );
}

function Poste({ poste: p, mois, gestes, ouvert, onBasculer }: {
  readonly poste: PosteDuMois; readonly mois: Mois; readonly gestes: GestesDuMois; readonly ouvert: boolean; readonly onBasculer: () => void;
}) {
  const verifier = p.rubrique === 'a_verifier';
  return (
    <div className={m.poste}>
      <button type="button" className={m.rubrique} {...(verifier ? { onClick: gestes.onVerifier } : { 'aria-expanded': ouvert, onClick: onBasculer })}>
        <i style={{ background: TEINTE_RUBRIQUE[p.rubrique] }} aria-hidden="true" />
        <b>{NOM_RUBRIQUE[p.rubrique]}</b>{' '}
        <small>{noteDuPoste(p, mois)}</small>{' '}
        {p.rubrique === 'hors'
          ? <span className={m.passe}>{p.parts.length} ligne{p.parts.length > 1 ? 's' : ''}</span>
          : <Chiffre prevu={p.prevu} passe={p.passe} />}
      </button>
      {ouvert && !verifier && (
        <ul className={`${styles.liste} ${styles.dansRubrique} ${m.dedans}`} aria-label={NOM_RUBRIQUE[p.rubrique]}>
          {p.parts.map((x) => <Part key={x.cle} part={x} gestes={gestes} />)}
          {p.attendus.map((a) => <LigneAttendue key={a.id} attendu={a} couvert={gestes.couvert} onRecurrente={gestes.onRecurrente} />)}
          {p.parts.length === 0 && p.attendus.length === 0 && (
            <li className={m.rien}>{p.rubrique === 'remuneration' ? 'Ton revenu mensuel souhaité, réglable dans Réglages.' : p.rubrique === 'ponctuelle' ? 'La moyenne de tes derniers mois.' : 'Rien n’est passé.'}</li>
          )}
        </ul>
      )}
    </div>
  );
}

/** Une ligne dans sa rubrique : un fait qui se reprend, ou une proposition qui se corrige. */
function Part({ part: p, gestes: g }: { readonly part: PartDuMois; readonly gestes: GestesDuMois }) {
  const reglee = p.etat === 'enregistree' ? g.reglees.get(p.groupe ?? p.lignes[0] ?? '') : undefined;
  const depense = p.ecriture === null ? undefined : g.faits.depenses.find((d) => d.id === p.ecriture);
  const recurrente = depense?.recurrenteId == null ? undefined : g.faits.depensesRecurrentes.find((r) => r.id === depense.recurrenteId);
  if (reglee !== undefined) {
    const enFace = reglee.lignes.filter((x) => !classeeSeule(x)).map((x) => g.enFace.get(x.id)).find((e) => e !== undefined) ?? null;
    return (
      <LigneTranchee ligne={reglee} {...(p.groupe === null ? {} : { titre: p.nom, montant: p.montant })} echeance={enFace} compte={g.compteDe(reglee.lignes[0])}
        prendreLeFocus={false} onModifier={recurrente === undefined ? undefined : () => g.onRecurrente(recurrente)}
        onRepondu={() => { g.onRepondu(reglee.lignes.map((x) => x.id), null); window.setTimeout(g.onVerifier); }} onRefus={g.onRefus} />
    );
  }
  const x = g.ranges.get(p.lignes[0] ?? '');
  if (x === undefined) return <Ligne date={p.date} montant={p.montant} titre={p.nom} banque={p.banque} details={[]} compte={null} gestes={null} />;
  return p.etat === 'doute'
    ? <Ligne date={p.date} montant={p.montant} titre={p.nom} banque={p.banque} details={['ta réponse est attendue']} compte={g.compteDe(x.mouvement)}
      gestes={<button type="button" className={styles.lien} onClick={g.onVerifier}>Répondre</button>} />
    : <LigneRangee part={p} rangement={x} gestes={g} />;
}

/** Rangée par FREEL, pas encore écrite : elle change de rubrique, ou reçoit sa facture tout de suite. */
function LigneRangee({ part: p, rangement: x, gestes: g }: { readonly part: PartDuMois; readonly rangement: Rangement; readonly gestes: GestesDuMois }) {
  const [depliee, setDepliee] = useState(false);
  const [changer, setChanger] = useState(false);
  const { mouvement } = x;
  const echeance = x.ecritures.find((e) => e.nature === 'echeance') ?? null;
  const devient = x.ecritures[0]?.aPayer !== true ? null : x.ecritures[0].nature === 'recette' ? 'devient payée' : 'devient réglée';
  /* La facture s'attache à un achat, pas à une proposition : la ligne s'enregistre d'abord. */
  const ajouterLaFacture = (): void => {
    const { refus } = enregistrerLesRangees(new Set([mouvement.id]));
    const achat = useFaits.getState().faits.mouvementsBancaires.find((y) => y.id === mouvement.id)?.rapprocheAvec;
    if (refus[0] !== undefined || achat == null) { g.onRefus(refus[0] ?? 'Cette ligne vient de changer.'); return; }
    window.location.hash = `#/achats/piece:${encodeURIComponent(achat)}`;
  };
  return (
    <Ligne date={p.date} montant={p.montant} titre={p.nom} banque={p.banque} compte={g.compteDe(mouvement)}
      details={[p.impot > 0 ? <Montant key="i">{`dont ${auCentime(p.impot)} d’impôt`}</Montant> : null, devient].filter((d) => d !== null)}
      depliee={depliee} onDeplier={() => setDepliee(!depliee)}
      gestes={(
        <>
          {/* Un repas a son écran : la photo, le nombre de convives, la TVA lue sur le ticket. */}
          {p.sansPiece && p.categorie === REPAS && p.ecriture === null && <a className={styles.oui} href={`#/achats/repas:${encodeURIComponent(mouvement.id)}`}>Photo du ticket</a>}
          {p.sansPiece && p.rubrique === 'ponctuelle' && (p.categorie !== REPAS || p.ecriture !== null) && <button type="button" className={styles.oui} onClick={ajouterLaFacture}>Ajouter la facture</button>}
          {depliee && <button type="button" className={styles.lien} aria-haspopup="dialog" aria-label={`Changer de rubrique, ${p.nom}`} onClick={() => setChanger(true)}>Changer de rubrique</button>}
        </>
      )}
      suite={(
        <>
          {depliee && <Retirer mouvement={mouvement} />}
          {changer && (
            <Suspense fallback={null}>
              <AutreChose mouvement={mouvement} echeance={echeance} changer
                onRepondu={(suite) => { setChanger(false); g.onRepondu([mouvement.id], suite); }} onFermer={() => setChanger(false)} />
            </Suspense>
          )}
        </>
      )} />
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   Ce que dit la petite ligne d'une rubrique, sans l'ouvrir
   ───────────────────────────────────────────────────────────────────────── */

/** « à venir le 31 décembre » ; d'un mois passé, « attendue depuis le 31 octobre ». */
const quand = (d: DateISO, mois: Mois, facture: boolean): string => (!d.startsWith(mois) ? 'attendue depuis le ' : facture ? 'attendue le ' : d < dateDuJour() ? 'pas encore vue, due le ' : 'à venir le ') + leJour(d, dateDuJour());
const nomAttendu = (a: Attendu): string => (a.type === 'recurrente' ? a.recurrente.libelle : a.type === 'facture' ? a.facture.numero || a.facture.libelle : a.echeance.libelle);

/**
 * « 2026-010 reçue, 2026-013 remboursée (1 800 €) ». L'annulation d'une facture
 * porte son numéro et rend l'argent : dite « reçue » comme les autres, elle
 * laissait 6 840 € passés sur 8 640 € prévus sans que rien n'explique l'écart.
 */
function recuesEtRemboursees(parts: readonly PartDuMois[]): readonly string[] {
  const dire = (x: readonly PartDuMois[], participe: string, montant: string): readonly string[] => (x.length === 0 ? []
    : [`${enumerer(x.slice(0, 3).map((y) => y.nom.replace(/^Facture /u, '')))}${x.length > 3 ? ` et ${x.length - 3} autres` : ''} ${participe}${x.length > 1 ? 's' : ''}${montant}`]);
  const rendues = parts.filter((x) => x.montant < 0);
  return [...dire(parts.filter((x) => x.montant >= 0), 'reçue', ''),
    ...dire(rendues, 'remboursée', ` (${auCentime(-rendues.reduce((s, x) => s + x.montant, 0))})`)];
}

function noteDuPoste(p: PosteDuMois, mois: Mois): string {
  const n = p.parts.length;
  const attendus = p.attendus.slice(0, 2).map((a) => `${p.rubrique === 'rentree' || p.rubrique === 'revient' ? `${nomAttendu(a)} ` : ''}${quand(a.date, mois, p.rubrique === 'rentree')}`);
  const autres = p.attendus.length > 2 ? [`et ${p.attendus.length - 2} autre${p.attendus.length > 3 ? 's' : ''}`] : [];
  switch (p.rubrique) {
    case 'a_verifier': return `${n} ligne${n > 1 ? 's' : ''}, ta réponse est attendue`;
    case 'hors': return 'ne compte nulle part';
    case 'rentree': return [...recuesEtRemboursees(p.parts), ...attendus, ...autres].join(', ');
    case 'remuneration': {
      const impot = p.parts.reduce((s, x) => s + x.impot, 0);
      const doute = p.parts.some((x) => x.etat === 'doute');
      return impot > 0 ? `dont impôt ${auCentime(impot)}${doute ? ', à confirmer' : ''}` : n > 1 ? `${n} virements` : '';
    }
    case 'ponctuelle': return parCategorie(p.parts);
    case 'revient': return [...new Set([...p.parts.map((x) => x.nom), ...p.attendus.map(nomAttendu)])].join(', ');
    case 'interets': return 'dans ton solde, hors chiffre d’affaires et hors bénéfice';
    case 'banque': case 'autre_compte': return n > 1 ? `${n} lignes` : p.parts[0]?.nom ?? '';
    default: {
      const ecart = p.prevu === null || n === 0 || p.attendus.length > 0 ? 0 : p.passe - p.prevu;
      const paye = n === 0 ? [] : [`${n > 1 ? `${n} paiements` : `${p.rubrique === 'impot' ? 'payé' : 'payée'} le ${leJour(p.parts[0]!.date, dateDuJour())}`}`];
      return [...paye, ...(Math.abs(ecart) < 0.5 ? [] : [`${eur(Math.abs(ecart))} de ${ecart > 0 ? 'plus' : 'moins'} que prévu`]), ...attendus, ...autres].join(', ');
    }
  }
}

/** « matériel 1 299 €, repas 94 € », du plus grand au plus petit. */
function parCategorie(parts: readonly PartDuMois[]): string {
  const sommes = new Map<string, number>();
  for (const p of parts) {
    const nom = (p.categorie ?? (fournisseurDepuisLibelle(p.banque) || p.nom));
    sommes.set(nom, (sommes.get(nom) ?? 0) - p.montant);
  }
  const tries = [...sommes].sort((a, b) => b[1] - a[1]);
  return [...tries.slice(0, 3).map(([nom, x]) => `${nom} ${eur(x)}`), ...(tries.length > 3 ? [`et ${tries.length - 3} autre${tries.length > 4 ? 's' : ''}`] : [])].join(', ');
}
