import { type ReactNode, useEffect, useId, useMemo, useState } from 'react';
import type { DateISO } from '../../domain/types';
import { useFaits } from '../../state/store';
import { dateDuJour } from '../../state/selecteurs';
import { accepterEcart, signalerDeNouveau } from '../../state/ecritures.ecartsNormaux';
import { type Erreur, type PeriodeSuivie, type SuiviDesPaiements, suivisDesPaiements } from '../../state/selecteurs.ecartsPaiement';
import { demandeDeRemboursement, direErreur, enEuros } from '../../state/selecteurs.ecartsPaiement.libelles';
import { Info } from '../components/Info';
import { AvecMontants, Montant } from '../components/Montant';
import { Onglets, PanneauOnglet } from '../components/Onglets';
import { Sheet } from '../components/Sheet';
import { useTelephone } from '../useTelephone';
import { jourEtMoisLong } from './Activite.missions.titre';
import { type Repere, CourbesDesPaiements } from './Activite.ecarts.courbes';
import s from './Activite.ecarts.module.css';

/**
 * « Prévu et payé » (planche `ecarts-de-paiement.html`, validée le 23/12) : ce
 * que l'URSSAF ou l'impôt aurait dû prendre d'après les encaissements, ce
 * qu'ils ont pris, et les endroits numérotés où ça ne colle pas.
 *
 * On y vient d'une alerte du Pilote, ou de l'Analyse. L'onglet est dans
 * l'adresse (`#/activite/ecarts-urssaf-2026`) : l'alerte ouvre le sien.
 */
const cleDe = (x: SuiviDesPaiements): string => `${x.charge}-${x.annee}`;
const nomDe = (x: SuiviDesPaiements): string => `${x.charge === 'urssaf' ? 'URSSAF' : 'Impôt'} ${x.annee}`;
const ouvertes = (x: SuiviDesPaiements): readonly Erreur[] => x.erreurs.filter((e) => !e.normale);
const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const pluriel = (n: number): string => (Math.abs(n) >= 2 ? 's' : '');

export function PageEcarts({ cible }: { readonly cible: string }) {
  const faits = useFaits((e) => e.faits);
  const id = useId();
  const tous = useMemo(() => suivisDesPaiements(faits), [faits]);
  const visee = cible.replace(/^ecarts-?/u, '');
  /* Une année passée sans erreur ne prend pas d'onglet : quatre pastilles, dont
     deux où il n'y a rien à lire. Sauf si l'adresse la demande. */
  const montres = tous.filter((x, i) => tous.findIndex((y) => y.charge === x.charge) === i || ouvertes(x).length > 0 || cleDe(x) === visee);
  const [choix, setChoix] = useState(visee);
  useEffect(() => { if (visee !== '') setChoix(visee); }, [visee]);
  const actif = montres.find((x) => cleDe(x) === choix)
    ?? [...montres].sort((a, b) => ouvertes(b).length - ouvertes(a).length)[0];
  return (
    <div className={s.page}>
      <a className={s.retour} href="#/activite/analyse"><span aria-hidden="true">‹&nbsp;</span>Analyse</a>
      <div className={s.tete}>
        <h1>Prévu et payé</h1>
        {actif !== undefined && montres.length > 1 && (
          <Onglets
            segmente idGroupe={id} libelle="Ce qui se paie" actif={cleDe(actif)}
            onglets={montres.map((x) => ({ id: cleDe(x), libelle: nomDe(x) }))}
            onChange={(c) => { setChoix(c); window.history.replaceState(null, '', `#/activite/ecarts-${c}`); }}
          />
        )}
      </div>
      {actif === undefined ? (
        <section className={s.carte}>
          <p className={s.vide}>
            Rien à comparer pour l’instant. Il faut un mois encaissé et terminé pour l’URSSAF, une année close et ton foyer
            fiscal pour l’impôt.
          </p>
        </section>
      ) : montres.length > 1
        ? <PanneauOnglet idGroupe={id} id={cleDe(actif)} actif><Suivi key={cleDe(actif)} x={actif} /></PanneauOnglet>
        : <Suivi x={actif} />}
    </div>
  );
}

function Suivi({ x }: { readonly x: SuiviDesPaiements }) {
  const telephone = useTelephone();
  const aujourdhui = dateDuJour();
  const reperes = useMemo(() => reperesDe(x), [x]);
  const [choisi, setChoisi] = useState<string | null>(null);
  const premiere = [...ouvertes(x)].sort((a, b) => b.montant - a.montant)[0];
  const voulue = x.erreurs.find((e) => e.cle === choisi);
  const montree = voulue ?? premiere;
  const numero = (cle: string): number => reperes.findIndex((r) => r.cle === cle) + 1;
  const explication = montree === undefined ? null
    : <Explication key={montree.cle} e={montree} n={numero(montree.cle)} aujourdhui={aujourdhui} />;
  return (<>
    <section className={s.carte} aria-label={`${nomDe(x)}, à ce jour`}>
      <div className={s.resume}>
        <Verdict x={x} aujourdhui={aujourdhui} />
        <dl className={s.legende}>
          <div><dt><i className={s.traitDu} aria-hidden="true" />À payer{!telephone && ', d’après tes encaissements'}</dt><dd><Montant>{enEuros(x.du)}</Montant></dd></div>
          <div>
            <dt><i className={s.traitPaye} style={{ background: `var(--c-${x.charge})` }} aria-hidden="true" />Vraiment payé</dt>
            <dd><Montant>{enEuros(x.paye)}</Montant></dd>
          </div>
        </dl>
      </div>
      <CourbesDesPaiements x={x} reperes={reperes} telephone={telephone} aujourdhui={aujourdhui} />
      <div className={s.notes}>
        <Info libelle="Comment lire ces courbes">
          {x.charge === 'urssaf'
            ? <>Chaque mois encaissé s’ajoute à la date limite de sa déclaration, ou au jour du paiement s’il est venu avant. Le payé réunit les échéances notées et les prélèvements URSSAF de ton relevé.</>
            : <>Le prévu est l’impôt de ton activité, posé aux dates officielles du solde. Le payé réunit les prélèvements notés et tes virements pour l’impôt.</>}
        </Info>
        <span>À droite d’aujourd’hui, en pointillé&nbsp;: ce qui reste à venir.</span>
      </div>
    </section>
    <div className={s.deux}>
      {x.charge === 'urssaf'
        ? <ParMois x={x} aujourdhui={aujourdhui} telephone={telephone} numero={numero} choisie={montree?.cle ?? null} onChoisir={setChoisi} />
        : <LignesDeLAvis x={x} />}
      {(!telephone || x.charge === 'impot') && explication}
    </div>
    {telephone && x.charge === 'urssaf' && voulue !== undefined && (
      <Sheet ouvert variante="volet" titre={direErreur(voulue, aujourdhui).titre} onFermer={() => setChoisi(null)}>
        <div className={s.nu}>{explication}</div>
      </Sheet>
    )}
  </>);
}

/** Les endroits numérotés, dans l'ordre du temps : le numéro se retrouve au tableau. */
function reperesDe(x: SuiviDesPaiements): readonly Repere[] {
  const urssaf = (e: Erreur): string => {
    const m = enEuros(e.montant);
    return e.nature === 'trop' ? `${e.nom ?? ''}, ${m} de trop` : e.nature === 'incomplet' ? `${e.nom ?? ''}, il manque ${m}`
      : e.nature === 'pas_paye' ? `${e.nom ?? ''}, pas payé` : `${m} sans mois`;
  };
  return [
    ...x.erreurs.filter((e) => !e.normale).map((e): Repere => ({
      cle: e.cle, date: e.date, ton: e.nature === 'incomplet' || e.nature === 'sans_mois' ? 'attention' : 'mauvais',
      texte: x.charge === 'urssaf' ? urssaf(e) : 'l’écart commence ici', dessous: e.nature === 'incomplet' || e.nature === 'pas_paye'
    })),
    ...x.periodes.filter((p) => p.joursDeRetard > 0 && (p.erreur === null || p.erreur.normale)).map((p): Repere => ({
      cle: `retard-${p.id}`, date: p.limite, ton: 'attention', texte: `${p.nom}, ${p.joursDeRetard} jours de retard`, dessous: true
    }))
  ].sort((a, b) => a.date.localeCompare(b.date));
}

/** Le grand chiffre : le plus gros écart, dans son sens. Deux sens ne s'additionnent pas — 700 € de trop et 700 € manquants ne font pas zéro. */
function Verdict({ x, aujourdhui }: { readonly x: SuiviDesPaiements; readonly aujourdhui: DateISO }) {
  const total = (...n: readonly Erreur['nature'][]): number => ouvertes(x).filter((e) => n.includes(e.nature)).reduce((t, e) => t + e.montant, 0);
  let cas: readonly { readonly m: number; readonly dit: string; readonly ton: 'mauvais' | 'attention' }[];
  let suite: string | null = null;
  if (x.charge === 'urssaf') {
    cas = [
      { m: total('trop'), dit: 'payés en trop, sans doute', ton: 'mauvais' }, { m: total('pas_paye'), dit: 'pas payés', ton: 'mauvais' },
      { m: total('incomplet'), dit: 'payés en moins que prévu', ton: 'attention' }, { m: total('sans_mois'), dit: 'prélevés, sans mois connu', ton: 'attention' }
    ];
  } else {
    const e = ouvertes(x)[0];
    const deja = Math.max(0, x.paye - x.du);
    // Rien de trop n'est encore parti : c'est l'avis qui réclame.
    cas = e === undefined ? [] : [e.nature !== 'preleve' && deja <= 1
      ? { m: e.montant, dit: e.nature === 'avis_impot' ? 'réclamés de plus que prévu' : 'réclamés en trop, sans doute', ton: 'mauvais' }
      : { m: deja, dit: 'prélevés en trop, sans doute', ton: 'mauvais' }];
    const dernier = x.prevus.at(-1);
    if (e !== undefined && dernier !== undefined) {
      const fin = x.paye + x.prevus.reduce((t, p) => t + p.montant, 0) - x.dus.reduce((t, p) => t + p.montant, 0);
      if (fin > deja + 1) suite = `${enEuros(fin)} après le prélèvement du ${jourEtMoisLong(dernier.date, aujourdhui)}`;
    }
  }
  const [premier, ...autres] = [...cas].filter((c) => c.m > 0).sort((a, b) => b.m - a.m);
  if (premier === undefined) {
    const manque = x.du - x.paye;
    if (x.charge === 'impot' && manque > Math.max(20, x.du * 0.05)) {
      return <div><p className={s.grand}><Montant>{enEuros(manque)}</Montant><small>prélevés en moins que prévu</small></p><p className={s.sous}>Un prélèvement n’est peut-être pas noté, ou ton avis demande moins.</p></div>;
    }
    return <div><p className={`${s.grand} ${s.juste}`}>Tout est juste</p><p className={s.sous}>Ce que tu as payé correspond à tes encaissements.</p></div>;
  }
  return (
    <div>
      <p className={`${s.grand} ${s[premier.ton]}`}><Montant>{enEuros(premier.m)}</Montant><small>{premier.dit}</small></p>
      {autres.map((a) => <p key={a.dit} className={s.sous}>et <Montant>{enEuros(a.m)}</Montant> {a.dit}</p>)}
      {suite !== null && <p className={s.sous}><AvecMontants>{suite}</AvecMontants></p>}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   L'URSSAF, mois par mois
   ───────────────────────────────────────────────────────────────────────── */

interface Rang { readonly cle: string; readonly nom: string; readonly erreur: Erreur | null; readonly p: PeriodeSuivie | null; readonly etat: string; readonly ton: 'mauvais' | 'attention' | 'bon' | 'neutre' }

function rangsDe(x: SuiviDesPaiements, aujourdhui: DateISO): { readonly aVoir: readonly Rang[]; readonly justes: readonly Rang[] } {
  const rangs = x.periodes.map((p): Rang => {
    const e = p.erreur;
    const base = { cle: e?.cle ?? `retard-${p.id}`, nom: majuscule(p.nom), erreur: e, p };
    if (e !== null && e.normale) return { ...base, etat: '● c’est normal', ton: 'bon' };
    if (e !== null) {
      return { ...base, ton: e.nature === 'incomplet' ? 'attention' : 'mauvais',
        etat: e.nature === 'trop' ? `${enEuros(e.montant)} de trop` : e.nature === 'incomplet' ? `il manque ${enEuros(e.montant)}` : 'pas payé' };
    }
    if (p.joursDeRetard > 0) return { ...base, etat: `${p.joursDeRetard} jours de retard`, ton: 'attention' };
    if (p.paiements.length === 0 && p.du > 0) return { ...base, etat: `avant le ${jourEtMoisLong(p.limite, aujourdhui)}`, ton: 'neutre' };
    return { ...base, etat: '● juste', ton: 'bon' };
  });
  const perdus = x.erreurs.filter((e) => e.nature === 'sans_mois').map((e): Rang => ({
    cle: e.cle, nom: `Prélevé le ${jourEtMoisLong(e.date, aujourdhui)}`, erreur: e, p: null, etat: e.normale ? '● c’est normal' : 'mois inconnu', ton: e.normale ? 'bon' : 'attention'
  }));
  const juste = (r: Rang): boolean => r.ton === 'bon' && r.erreur === null;
  return { aVoir: [...rangs.filter((r) => !juste(r)), ...perdus], justes: rangs.filter(juste) };
}

function ParMois({ x, aujourdhui, telephone, numero, choisie, onChoisir }: {
  readonly x: SuiviDesPaiements; readonly aujourdhui: DateISO; readonly telephone: boolean;
  readonly numero: (cle: string) => number; readonly choisie: string | null; readonly onChoisir: (cle: string) => void;
}) {
  const [tous, setTous] = useState(false);
  const { aVoir, justes } = rangsDe(x, aujourdhui);
  const trimestres = x.periodes.some((p) => p.id.includes('T'));
  const unite = trimestres ? 'trimestre' : 'mois';
  const somme = (cle: 'encaisse' | 'du' | 'paye'): number => justes.reduce((t, r) => t + (r.p?.[cle] ?? 0), 0);
  const replie = justes.length > 1 && !tous;
  const lignes = replie ? aVoir : [...aVoir, ...justes];
  const titreDesJustes = `${aVoir.length === 0 ? 'Les' : justes.length > 1 ? 'Les' : ''} ${justes.length} ${aVoir.length === 0 ? '' : 'autres '}${unite}${trimestres && justes.length > 1 ? 's' : ''}`.trim();
  const puce = (r: Rang): ReactNode => {
    const n = numero(r.cle);
    return n > 0 && <span className={`${s.numero} ${r.ton === 'attention' ? s.numeroAttention : ''}`}><span className={s.cache}>Repère </span>{n}</span>;
  };
  if (telephone) {
    return (
      <section className={s.carte} aria-label={trimestres ? 'Trimestre par trimestre' : 'Mois par mois'}>
        <ul className={s.liste}>
          {lignes.map((r) => {
            const contenu = (<>
              {puce(r)}
              <span className={s.listeNom}><b>{r.nom}</b><small className={s[r.ton]}><AvecMontants>{r.etat}</AvecMontants></small></span>
              <span className={s.listeMontant}>
                <Montant>{enEuros(r.p === null || r.p.paiements.length > 0 ? r.p?.paye ?? r.erreur?.montant ?? 0 : r.p.du)}</Montant>
                <small>{r.p === null || r.p.paiements.length > 0 ? 'payés' : 'à payer'}</small>
              </span>
            </>);
            return (
              <li key={r.cle}>
                {r.erreur === null ? <div className={s.ligne}>{contenu}</div>
                  : <button type="button" className={s.ligne} aria-haspopup="dialog" onClick={() => onChoisir(r.cle)}>{contenu}<span className={s.chevron} aria-hidden="true">›</span></button>}
              </li>
            );
          })}
          {replie && (
            <li>
              <button type="button" className={s.ligne} aria-expanded={false} onClick={() => setTous(true)}>
                <span className={s.listeNom}><b>{titreDesJustes}</b><small className={s.bon}>● justes</small></span>
                <span className={s.listeMontant}><Montant>{enEuros(somme('paye'))}</Montant><small>payés</small></span>
                <span className={s.chevron} aria-hidden="true">›</span>
              </button>
            </li>
          )}
        </ul>
      </section>
    );
  }
  return (
    <section className={s.carte}>
      <h2>{trimestres ? 'Trimestre par trimestre' : 'Mois par mois'}</h2>
      <table className={s.table}>
        <thead><tr><th scope="col">{trimestres ? 'Trimestre' : 'Mois'} encaissé</th><th scope="col">Encaissé HT</th><th scope="col">À payer</th><th scope="col">Payé</th><th scope="col">État</th></tr></thead>
        <tbody>
          {lignes.map((r) => (
            <tr key={r.cle} className={r.erreur !== null && r.cle === choisie ? s.choisie : undefined}>
              <th scope="row">
                {puce(r)}
                {r.erreur === null ? r.nom : <button type="button" className={s.nom} aria-pressed={r.cle === choisie} onClick={() => onChoisir(r.cle)}>{r.nom}</button>}
              </th>
              <td>{r.p === null ? '—' : <Montant>{enEuros(r.p.encaisse)}</Montant>}</td>
              <td>{r.p === null ? '—' : <Montant>{enEuros(r.p.du)}</Montant>}</td>
              <td>{r.p === null ? <Montant>{enEuros(r.erreur?.montant ?? 0)}</Montant> : r.p.paiements.length === 0 ? '—' : <Montant>{enEuros(r.p.paye)}</Montant>}</td>
              <td className={s[r.ton]}><AvecMontants>{r.etat}</AvecMontants></td>
            </tr>
          ))}
          {replie && (
            <tr>
              <th scope="row"><button type="button" className={s.nom} aria-expanded={false} onClick={() => setTous(true)}>{titreDesJustes}&nbsp;<span aria-hidden="true">›</span></button></th>
              <td><Montant>{enEuros(somme('encaisse'))}</Montant></td><td><Montant>{enEuros(somme('du'))}</Montant></td>
              <td><Montant>{enEuros(somme('paye'))}</Montant></td><td className={s.bon}>● juste{pluriel(justes.length)}</td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   L'impôt, ligne par ligne
   ───────────────────────────────────────────────────────────────────────── */

function LignesDeLAvis({ x }: { readonly x: SuiviDesPaiements }) {
  const c = x.avis;
  if (c === null) return null;
  const { avis, impotCalcule } = c;
  if (avis === null) {
    return (
      <section className={s.carte}>
        <h2>Ton avis, ligne par ligne</h2>
        <p className={s.texte}>Recopie deux montants de ton avis d’impôt {x.annee}&nbsp;: FREEL les compare à son calcul, et te dit si une ligne est de trop.</p>
        <a className={s.plein} href={`#/obligations/revenus-${x.annee + 1}`}>Recopier mon avis</a>
      </section>
    );
  }
  const social = c.origine === 'case_5hy' || c.origine === 'dont_case_5hy';
  const ligne = (nom: string, prevu: number | null, lu: number, faux: boolean) => {
    const ecart = prevu === null ? 0 : lu - prevu;
    const juste = Math.abs(ecart) <= Math.max(20, (prevu ?? 0) * 0.05);
    return (
      <tr className={faux ? s.choisie : undefined}>
        <th scope="row">{nom}</th>
        <td>{prevu === null ? '—' : <Montant>{enEuros(prevu)}</Montant>}</td><td><Montant>{enEuros(lu)}</Montant></td>
        <td className={prevu === null ? s.neutre : juste ? s.bon : faux ? s.mauvais : s.attention}>
          {prevu === null ? 'pas calculé' : juste ? '● juste' : <><Montant>{enEuros(Math.abs(ecart))}</Montant> {faux ? 'de trop' : ecart > 0 ? 'de plus' : 'de moins'}</>}
        </td>
      </tr>
    );
  };
  return (
    <section className={s.carte}>
      <h2>Ton avis, ligne par ligne</h2>
      <table className={s.table}>
        <thead><tr><th scope="col">Revenus {x.annee}</th><th scope="col">FREEL</th><th scope="col">Ton avis</th><th scope="col">Écart</th></tr></thead>
        <tbody>
          {ligne('Prélèvements sociaux', 0, avis.prelevementsSociaux, social)}
          {ligne('Impôt sur le revenu', impotCalcule, avis.impot, false)}
          <tr>
            <th scope="row">Total</th><td>{impotCalcule === null ? '—' : <Montant>{enEuros(impotCalcule)}</Montant>}</td>
            <td><Montant>{enEuros(avis.impot + avis.prelevementsSociaux)}</Montant></td><td />
          </tr>
        </tbody>
      </table>
    </section>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   L'explication de l'erreur choisie, et son geste
   ───────────────────────────────────────────────────────────────────────── */

function Explication({ e, n, aujourdhui }: { readonly e: Erreur; readonly n: number; readonly aujourdhui: DateISO }) {
  const dite = direErreur(e, aujourdhui);
  const [message, setMessage] = useState(false);
  const [copie, setCopie] = useState(false);
  const texte = e.nature === 'trop' ? demandeDeRemboursement(e, aujourdhui) : '';
  return (
    <section className={`${s.carte} ${s.explication}`} aria-live="polite">
      <h2>{n > 0 && <span className={`${s.numero} ${e.nature === 'incomplet' || e.nature === 'sans_mois' ? s.numeroAttention : ''}`} aria-hidden="true">{n}</span>}<span><AvecMontants>{dite.entier}</AvecMontants></span></h2>
      {dite.lignes.map((l) => <p key={l}><AvecMontants>{l}</AvecMontants></p>)}
      {message && (<>
        <p>À envoyer par la messagerie de ton compte, sur autoentrepreneur.urssaf.fr&nbsp;:</p>
        <p className={s.message}><AvecMontants>{texte}</AvecMontants></p>
      </>)}
      <div className={s.gestes}>
        {e.nature !== 'trop' ? <a className={s.plein} href={e.lien ?? '#/obligations'}>{dite.geste}</a>
          : !message ? <button type="button" className={s.plein} onClick={() => setMessage(true)}>{dite.geste}</button>
            : (
              <button type="button" className={s.plein} onClick={() => {
                // Refusée ou absente : le texte reste à l'écran, à sélectionner.
                void navigator.clipboard?.writeText(texte).then(() => setCopie(true)).catch(() => setCopie(false));
              }}
              >{copie ? 'Copié' : 'Copier le message'}</button>
            )}
        {e.normale
          ? <button type="button" className={s.contour} onClick={() => signalerDeNouveau(e.cle)}>Remettre l’alerte</button>
          : e.nature !== 'pas_paye' && <button type="button" className={s.contour} onClick={() => accepterEcart({ cle: e.cle, montant: e.montant })}>C’est normal</button>}
      </div>
      {e.normale && <p className={s.sous}>Tu as dit que c’était normal&nbsp;: le Pilote n’alerte plus, tant que l’écart ne change pas.</p>}
    </section>
  );
}
