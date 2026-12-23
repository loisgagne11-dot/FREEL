import { Suspense, useMemo, useState } from 'react';
import { resteSurLAutreCompte } from '../../domain/calculs/banque.regroupements';
import type { DepenseRecurrente } from '../../domain/calculs/depenses.prevues';
import type { DateISO, Mois } from '../../domain/types';
import type { Faits } from '../../state/schema';
import { type Attendu, attendus, releveJusquAu } from '../../state/selecteurs.attendus';
import { dateDuJour } from '../../state/selecteurs';
import { Montant } from '../components/Montant';
import { Sheet } from '../components/Sheet';
import { composantALaDemande } from '../composantALaDemande';
import { auCentime, eur } from '../format';
import { TOUS_LES } from '../rythmes';
import { leJour } from './Pilote.pieces';
import { moisEtAnnee, moisSeul } from './Tresorerie.lecture';
import styles from './Releve.module.css';

const DepenseQuiRevient = composantALaDemande(() => import('../components/DepenseQuiRevient').then((m) => m.DepenseQuiRevient), false);
const AutreCompte = composantALaDemande(() => import('../components/AutreCompte').then((m) => m.AutreCompte), false);

interface Dite { readonly titre: string; readonly quand: string; readonly retard: boolean; readonly montant: string | null; readonly entree: boolean; readonly base: string; readonly href: string | null }

/** Une ligne attendue, en mots. « Pas vu » seulement si le relevé couvre ce jour : sinon, il n'a pas pu le montrer. */
function dite(a: Attendu, aujourdhui: DateISO, couvert: DateISO | null): Dite {
  const passe = a.date < aujourdhui;
  const vu = couvert !== null && a.date < couvert;
  const jour = leJour(a.date, aujourdhui);
  const manque = `attendu le ${jour}, ${vu ? 'pas vu' : 'relevé pas encore importé'}`;
  switch (a.type) {
    case 'recurrente': return {
      titre: a.recurrente.libelle, quand: passe ? manque : `le ${jour}, ${TOUS_LES[a.recurrente.rythme]}`, retard: passe && vu,
      montant: auCentime(-a.recurrente.montantTtc), entree: false, base: a.recurrente.variable ? 'environ, TTC' : 'TTC', href: null
    };
    case 'facture': return {
      titre: `Facture ${a.facture.numero || a.facture.libelle}, ${a.facture.clientNom}`, quand: passe ? `en retard depuis le ${jour}` : `attendue le ${jour}`, retard: passe,
      montant: `+${auCentime(a.montant)}`, entree: true, base: 'TTC', href: '#/factures'
    };
    default: return {
      titre: a.echeance.libelle, quand: a.echeance.jourInconnu ? 'date à confirmer' : passe ? `en retard depuis le ${jour}` : `le ${jour}`, retard: passe && !a.echeance.jourInconnu,
      montant: !a.echeance.montantConnu ? null
        // Une estimation au centime se lirait comme un avis reçu.
        : a.echeance.estimee ? eur(-a.echeance.montant) : auCentime(-a.echeance.montant), entree: false,
      base: !a.echeance.montantConnu ? 'montant à venir' : a.echeance.estimee ? 'estimé' : '', href: '#/obligations'
    };
  }
}

/** Une ligne attendue : ta dépense qui revient se corrige au toucher, le reste mène à son écran. */
export function LigneAttendue({ attendu: a, couvert, onRecurrente }: {
  readonly attendu: Attendu; readonly couvert: DateISO | null; readonly onRecurrente: (r: DepenseRecurrente) => void;
}) {
  const d = dite(a, dateDuJour(), couvert);
  const contenu = (
    <>
      <span><b>{d.titre}</b>{' '}<small className={d.retard ? styles.retard : undefined}>{d.retard && <span aria-hidden="true">▲ </span>}{d.quand}</small></span>{' '}
      <span className={styles.attenduMontant}>{d.montant !== null && <b className={d.entree ? styles.credit : undefined}><Montant>{d.montant}</Montant></b>}{' '}<small>{d.base}</small></span>
    </>
  );
  return (
    <li>
      {a.type === 'recurrente'
        ? <button type="button" className={styles.attendu} aria-haspopup="dialog" onClick={() => onRecurrente(a.recurrente)}>{contenu}</button>
        : <a className={styles.attendu} href={d.href ?? '#/obligations'}>{contenu}</a>}
    </li>
  );
}

/** La fenêtre d'une dépense qui revient : neuve, ou celle qu'on vient de toucher. */
export function FenetreRecurrente({ recurrente, onFermer, onDit }: {
  readonly recurrente: DepenseRecurrente | 'neuve' | null; readonly onFermer: () => void; readonly onDit: (suite: string) => void;
}) {
  return recurrente !== null && (
    <Sheet ouvert titre="Une dépense qui revient" onFermer={onFermer}>
      <Suspense fallback={null}><DepenseQuiRevient recurrente={recurrente === 'neuve' ? undefined : recurrente} onFini={(suite) => { onFermer(); onDit(suite); }} /></Suspense>
    </Sheet>
  );
}

/** « + Une dépense qui revient », et ce que l'autre compte peut encore payer. */
export function AjouterUnAttendu({ faits, onDit }: { readonly faits: Faits; readonly onDit: (suite: string) => void }) {
  const [neuve, setNeuve] = useState(false);
  const [payer, setPayer] = useState(false);
  const pot = resteSurLAutreCompte(faits);
  return (
    <>
      <button type="button" className={styles.oui} aria-haspopup="dialog" onClick={() => setNeuve(true)}>+ Une dépense qui revient</button>
      {pot > 0 && <button type="button" className={styles.aussi} aria-haspopup="dialog" onClick={() => setPayer(true)}>Payé avec les <Montant>{auCentime(pot)}</Montant> de ton autre compte</button>}
      <FenetreRecurrente recurrente={neuve ? 'neuve' : null} onFermer={() => setNeuve(false)} onDit={onDit} />
      {payer && (
        <Sheet ouvert titre="Payé depuis ton autre compte" variante="atelier" onFermer={() => setPayer(false)}>
          <Suspense fallback={null}><AutreCompte onFini={(suite) => { setPayer(false); onDit(suite); }} /></Suspense>
        </Sheet>
      )}
    </>
  );
}

/**
 * « Pas encore passé » : ce que FREEL attend sur le compte, mois par mois —
 * échéances, dépenses qui reviennent, factures (planche `rapprochement.html`, 4).
 *
 * Le relevé ne montrait que ce qui était passé. « T'as une liste de dépenses
 * anticipées » (propriétaire, 23/12) : elle se lit ici, à côté des lignes qui
 * viendront la confirmer.
 */
export function Attendus({ faits, max = Infinity, ajout = true, onDit }: {
  readonly faits: Faits; readonly max?: number;
  /** `false` : « + Une dépense qui revient » est déjà à côté. */
  readonly ajout?: boolean; readonly onDit: (suite: string) => void;
}) {
  const [formulaire, setFormulaire] = useState<DepenseRecurrente | null>(null);
  const aujourdhui = dateDuJour();
  const liste = useMemo(() => attendus(faits), [faits]);
  const couvert = useMemo(() => releveJusquAu(faits.mouvementsBancaires), [faits.mouvementsBancaires]);
  const vus = liste.slice(0, max);
  const mois = [...new Set(vus.map((a) => a.date.slice(0, 7) as Mois))];
  return (
    <>
      {vus.length === 0 && <p className={styles.note}>Rien d’attendu pour l’instant. Ajoute ta RC Pro ou un abonnement&nbsp;: FREEL les reconnaîtra dans ton relevé.</p>}
      {mois.map((m) => (
        <section key={m} aria-label={moisEtAnnee(m)}>
          <h4 className={styles.moisTitre}>{(m.slice(0, 4) === aujourdhui.slice(0, 4) ? moisSeul(m) : moisEtAnnee(m)).replace(/^./u, (c) => c.toUpperCase())}</h4>
          <ul className={styles.liste}>
            {vus.filter((a) => a.date.startsWith(m)).map((a) => <LigneAttendue key={a.id} attendu={a} couvert={couvert} onRecurrente={setFormulaire} />)}
          </ul>
        </section>
      ))}
      {ajout && <div className={styles.ajouter}><AjouterUnAttendu faits={faits} onDit={onDit} /></div>}
      <FenetreRecurrente recurrente={formulaire} onFermer={() => setFormulaire(null)} onDit={onDit} />
    </>
  );
}
