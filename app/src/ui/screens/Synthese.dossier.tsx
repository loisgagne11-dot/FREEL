import type { ReactNode } from 'react';
import type { Exercice } from '../../state/selecteurs.synthese.exercices';
import type { SyntheseBanque } from '../../state/selecteurs.synthese.banque';
import type { Resolution, TypeActivite } from '../../domain/types';
import { Montant } from '../components/Montant';
import { dateLongue, eur, formaterJours, moisTexte } from '../format';
import { jourEtMois, moisEtAnnee, nombre, pct } from './Synthese.mots';
import { Ligne } from './Synthese.part';
import {
  caMoyen, dernierClos, endettement, exerciceEnCours, exercicePrevu, piecesDe, pointsDeVigilance, pointsForts
} from './Synthese.points';
import type { Dossier } from './Synthese.projet';
import st from './Synthese.banque.module.css';

/*
 * Les morceaux du dossier de financement, lus deux fois : à l'écran, rangés en
 * quatre onglets, et dans le PDF, en trois pages. Un seul composant par
 * morceau : deux copies auraient fini par ne plus porter les mêmes nombres.
 *
 * Tout ici parle au banquier : à l'impersonnel, en mots de banque et de
 * comptabilité (réalisé, prévisionnel). Le tutoiement n'existe que dans les
 * colonnes « Pour toi, ne s'exporte pas » de `Synthese.banque`.
 */

export const E = ({ v }: { readonly v: number }) => <Montant>{eur(v)}</Montant>;
export const arrondi = (v: number): number => Math.round(v / 100) * 100;

const NATURE: Readonly<Record<Exercice['nature'], string>> = { clos: 'Réalisé', en_cours: 'Réalisé', previsionnel: 'Prévisionnel' };
const duree = (e: Exercice, s: SyntheseBanque): string => (e.nature === 'en_cours' ? `au ${jourEtMois(s.aujourdhui)}` : `${e.mois} mois`);
const val = <T,>(r: Resolution<T>): T | null => (r.statut === 'refuse' ? null : r.valeur);

/* ---------- la synthèse globale ---------- */

/** La capacité de rémunération d'abord : ce que l'activité laisse au foyer chaque mois, avant tout ratio. */
export function Capacite({ s }: { readonly s: SyntheseBanque }) {
  const e = exerciceEnCours(s) ?? dernierClos(s);
  const autres = [dernierClos(s), exercicePrevu(s)].filter((x): x is Exercice => x !== undefined && x !== e);
  if (e === undefined) return <p className={st.no}>Aucune activité enregistrée.</p>;
  const m = val(e.parMois);
  return (
    <div className={st.capacite}>
      <p>
        Capacité de rémunération, par mois{' '}
        <b>{m === null ? '—' : <E v={m.parMois} />}</b>{' '}
        {e.parMois.statut === 'refuse' ? e.parMois.motif : <>bénéfice net moyen {e.annee}, après impôt</>}
      </p>
      {autres.map((x) => {
        const v = val(x.parMois);
        return <p key={x.annee} className={st.autreAnnee}>{x.annee}, {NATURE[x.nature].toLowerCase()} <b>{v === null ? '—' : <E v={v.parMois} />}</b></p>;
      })}
    </div>
  );
}

function Repere({ libelle, valeur, mots = false, ton, children }: {
  readonly libelle: ReactNode; readonly valeur: ReactNode; readonly mots?: boolean; readonly ton?: 'bon' | 'trop'; readonly children: ReactNode;
}) {
  // Les blancs sont écrits : la mise en page sépare à l'œil, un lecteur d'écran lisait « 202672 480 € ».
  return <p>{libelle} <b className={mots ? st.enMots : ton === undefined ? undefined : st[ton]}>{valeur}</b> {children}</p>;
}

export function Reperes({ s }: { readonly s: SyntheseBanque }) {
  const e = exerciceEnCours(s) ?? dernierClos(s);
  if (e === undefined) return null;
  const r = val(e.resultat);
  const [mission] = s.missions;
  const p = s.planning;
  const debut = s.identite.debutActivite;
  return (
    <div className={st.reperes}>
      <Repere libelle={`Chiffre d’affaires ${e.annee}`} valeur={r === null ? '—' : <E v={r.composition.encaisse} />}>encaissé {duree(e, s)}</Repere>
      <Repere libelle={`Bénéfice avant impôt ${e.annee}`} valeur={r === null ? '—' : <E v={r.composition.beneficeAvantImpot} />}>
        {r !== null && r.composition.encaisse > 0 && <>{pct(r.composition.beneficeAvantImpot / r.composition.encaisse)} du chiffre d’affaires</>}
      </Repere>
      <Repere libelle={`Taux d’occupation ${e.annee}`} valeur={e.occupation === null ? '—' : pct(e.occupation)}>{formaterJours(e.jours)} jours sur {formaterJours(e.ouvres)}</Repere>
      <Repere libelle="Tarif journalier moyen" valeur={e.tarifMoyen === null ? '—' : <E v={e.tarifMoyen} />}>
        {mission?.prochainTarif != null ? <><E v={mission.prochainTarif.tjm} /> dès {moisEtAnnee(mission.prochainTarif.depuis.slice(0, 7) as typeof s.moisCourant)}</> : 'hors taxes'}
      </Repere>
      <Repere mots libelle="Début d’activité" valeur={debut === null ? '—' : dateLongue(debut)}>{s.anciennete} mois révolus</Repere>
      <Repere libelle="Carnet de commandes" valeur={<E v={p.montant} />}>
        {p.jusquA === null ? 'aucun jour au planning' : `${formaterJours(p.jours)} jours, jusqu’en ${moisEtAnnee(p.jusquA)}`}
      </Repere>
      <Repere libelle="Trésorerie nette" valeur={<E v={s.comptes.disponible} />}>dettes déduites</Repere>
      <Repere libelle="Créances clients" valeur={<E v={s.clients.aEncaisser} />}>
        {s.clients.enRetard > 0 ? <>dont <E v={s.clients.enRetard} /> en retard</> : 'aucun retard'}
      </Repere>
    </div>
  );
}

export function BarresParExercice({ s }: { readonly s: SyntheseBanque }) {
  const lignes = s.exercices.flatMap((e) => (e.resultat.statut === 'refuse' ? [] : [{ e, c: e.resultat.valeur.composition }]));
  const haut = Math.max(1, ...lignes.map(({ c }) => c.encaisse));
  const large = (v: number): string => `${(Math.max(0, v) / haut) * 100}%`;
  return (
    <>
      <div className={st.exercices}>
        {lignes.map(({ e, c }) => {
          const prevu = e.nature === 'previsionnel';
          return (
            <div key={e.annee} className={st.exercice}>
              <p><b>{e.annee}</b> <small>{NATURE[e.nature].toLowerCase()}</small></p>
              <div className={st.doubles} aria-hidden="true">
                <i className={prevu ? st.hachureCa : st.pleinCa} style={{ width: large(c.encaisse) }} />
                <i className={prevu ? st.hachureBenefice : st.pleinBenefice} style={{ width: large(c.beneficeAvantImpot) }} />
              </div>
              <p className={st.paire}><b><E v={c.encaisse} /></b><span><E v={c.beneficeAvantImpot} /></span></p>
            </div>
          );
        })}
      </div>
      <p className={st.legende}>
        <span><i className={st.pleinCa} />chiffre d’affaires HT</span><span><i className={st.pleinBenefice} />bénéfice avant impôt</span>
        {lignes.some(({ e }) => e.nature === 'previsionnel') && <span><i className={st.hachureCa} />prévisionnel</span>}
      </p>
    </>
  );
}

export function Points({ s, d }: { readonly s: SyntheseBanque; readonly d: Dossier }) {
  const liste = (titre: string, l: readonly string[]) => (l.length === 0 ? null : (
    <section><h3>{titre}</h3><ul className={st.liste}>{l.map((x) => <li key={x}>{x}</li>)}</ul></section>
  ));
  return <div className={st.deuxCol}>{liste('Points forts', pointsForts(s, d))}{liste('Points de vigilance', pointsDeVigilance(s, d))}</div>;
}

/* ---------- le compte de résultat ---------- */

type Cellule = ReactNode;
interface Rangee { readonly titre: string; readonly sorte?: 'fort' | 'sous' | 'capacite'; readonly valeurs: readonly Cellule[] }

/** Le même tableau pour l'écran, le papier et le téléphone, qui n'en lit qu'une colonne. */
export function compteDeResultat(s: SyntheseBanque): { readonly resultat: readonly Rangee[]; readonly activite: readonly Rangee[] } {
  const x = s.exercices;
  const composition = (f: (c: NonNullable<ReturnType<typeof compositionDe>>) => number | null): Cellule[] => x.map((e) => {
    const c = compositionDe(e);
    const v = c === null ? null : f(c);
    return v === null ? '—' : <E v={v} />;
  });
  const charge = (v: number): number => (v === 0 ? 0 : -v);
  const prevu = val(s.previsionnel);
  const abattement = val(s.abattement);
  return {
    resultat: [
      { titre: 'Chiffre d’affaires HT', sorte: 'fort', valeurs: composition((c) => c.encaisse) },
      ...(prevu === null ? [] : [{ titre: 'dont carnet de commandes', sorte: 'sous' as const, valeurs: x.map((e) => (e.nature === 'previsionnel' ? <E v={prevu.auCarnet} /> : '—')) }]),
      { titre: 'Cotisations sociales', valeurs: composition((c) => charge(c.cotisations + c.formation)) },
      { titre: 'Charges externes', valeurs: composition((c) => charge(c.depenses)) },
      { titre: 'Impôts et taxes (CFE)', valeurs: composition((c) => charge(c.cfe)) },
      { titre: 'Bénéfice avant impôt', sorte: 'fort', valeurs: composition((c) => c.beneficeAvantImpot) },
      { titre: 'Marge avant impôt', sorte: 'sous', valeurs: x.map((e) => { const c = compositionDe(e); return c === null || c.encaisse <= 0 ? '—' : pct(c.beneficeAvantImpot / c.encaisse); }) },
      { titre: 'Impôt sur le revenu, estimé', valeurs: composition((c) => (c.impot === null ? null : charge(c.impot))) },
      { titre: 'Bénéfice après impôt', sorte: 'fort', valeurs: composition((c) => (c.impot === null ? null : c.benefice)) },
      { titre: `Revenu imposable${abattement === null ? '' : `, après abattement de ${pct(abattement)}`}`, valeurs: x.map((e) => { const v = val(e.imposable); return v === null ? '—' : <E v={v} />; }) }
    ],
    activite: [
      { titre: 'Chiffre d’affaires moyen par mois', valeurs: x.map((e) => { const v = caMoyen(s, e); return v === null ? '—' : <E v={v} />; }) },
      { titre: 'Bénéfice net après impôt, moyen par mois', sorte: 'capacite', valeurs: x.map((e) => { const v = val(e.parMois); return v === null ? '—' : <E v={v.parMois} />; }) },
      { titre: 'Jours travaillés', valeurs: x.map((e) => (e.jours > 0 ? formaterJours(Math.round(e.jours * 2) / 2) : '—')) },
      { titre: 'Taux d’occupation', sorte: 'fort', valeurs: x.map((e) => (e.occupation === null ? '—' : pct(e.occupation))) },
      { titre: 'Tarif journalier moyen HT', valeurs: x.map((e) => (e.tarifMoyen === null ? '—' : <E v={e.tarifMoyen} />)) },
      { titre: 'Chiffre d’affaires produit, jours × tarif', valeurs: x.map((e) => (e.produit > 0 ? <E v={e.produit} /> : '—')) }
    ]
  };
}

function compositionDe(e: Exercice) {
  return e.resultat.statut === 'refuse' ? null : e.resultat.valeur.composition;
}

export function CompteDeResultat({ s }: { readonly s: SyntheseBanque }) {
  const { resultat, activite } = compteDeResultat(s);
  const colonne = (k: number): string | undefined => (s.exercices[k]?.nature === 'previsionnel' ? st.prevu : undefined);
  const rangees = (l: readonly Rangee[]) => l.map((r) => (
    <tr key={r.titre} className={r.sorte === undefined ? undefined : st[r.sorte]}>
      <th scope="row">{r.titre}</th>
      {r.valeurs.map((v, k) => <td key={s.exercices[k]?.annee} className={colonne(k)}>{v}</td>)}
    </tr>
  ));
  return (
    <>
      <table className={st.compte}>
        <thead>
          <tr>
            <td />
            {s.exercices.map((e, k) => <th key={e.annee} scope="col" className={colonne(k)}><b>{e.annee}</b> <strong>{NATURE[e.nature]}</strong> <span>{duree(e, s)}</span></th>)}
          </tr>
        </thead>
        <tbody>{rangees(resultat)}</tbody>
        <tbody>
          <tr className={st.intertitre}><th scope="rowgroup" colSpan={s.exercices.length + 1}>Activité</th></tr>
          {rangees(activite)}
        </tbody>
      </table>
      <Refus s={s} />
    </>
  );
}

/** Pourquoi une colonne porte des tirets : un tableau troué sans motif se lit comme une panne. */
export function Refus({ s }: { readonly s: SyntheseBanque }) {
  const motifs = [...s.exercices.map((e) => e.resultat), s.previsionnel].flatMap((r) => (r.statut === 'refuse' ? [r.motif] : []));
  const sansImpot = s.exercices.flatMap((e) => (e.resultat.statut !== 'refuse' && e.resultat.valeur.avantImpot !== null ? [e.resultat.valeur.avantImpot] : []));
  const tous = [...new Set([...motifs, ...sansImpot])];
  return tous.length === 0 ? null : <p className={st.no}>{tous.join(' ')}</p>;
}

export function Hypotheses({ s }: { readonly s: SyntheseBanque }) {
  const p = val(s.previsionnel);
  const ca = exercicePrevu(s);
  const total = ca === undefined ? null : compositionDe(ca)?.encaisse ?? null;
  if (p === null) return null;
  return (
    <p className={st.hypotheses}>
      <b>Hypothèses {p.annee}</b>
      {p.rythmes.map((r, i) => <span key={i}>{nombre(r.joursParSemaine)} jours par semaine à <E v={r.tjm} /></span>)}
      <span>{formaterJours(p.conges)} jours de congés</span>
      {total !== null && total > 0 && <span>{pct(p.auCarnet / total)} en carnet de commandes</span>}
      {p.sansCfe && <span>CFE non comptée, faute d’avis</span>}
    </p>
  );
}

/* ---------- le projet ---------- */

export function Chiffres({ s, d }: { readonly s: SyntheseBanque; readonly d: Dossier }) {
  const { projet: p, financement: f } = d;
  if (f === null || s.tauxEffort.statut === 'refuse') {
    return <p className={st.no}>{d.revenu.statut === 'refuse' ? d.revenu.motif : 'Aucun taux d’effort connu.'}</p>;
  }
  const e = endettement(d);
  const max = s.tauxEffort.valeur;
  const trop = e !== null && e > max;
  return (
    <div className={`${st.reperes} ${st.chiffres}`}>
      {f.projet === null ? (
        <>
          {/* Sans apport, le budget est la capacité : le même nombre deux fois. */}
          {p.apport > 0
            ? <Repere libelle="Budget" ton="bon" valeur={<>≈&#8239;<E v={arrondi(f.budget)} /></>}>frais et apport compris</Repere>
            : <Repere libelle="Revenu retenu" valeur={<E v={f.revenu} />}>imposable, par mois</Repere>}
          <Repere libelle="Mensualité possible" valeur={<E v={f.mensualitePossible} />}>{nombre(p.tauxPourcent)} % assurance comprise</Repere>
        </>
      ) : (
        <>
          <Repere libelle="Prêt demandé" ton="bon" valeur={<E v={f.projet.pret} />}>{p.dureeAnnees} ans, apport de <E v={p.apport} /></Repere>
          <Repere libelle="Mensualité" valeur={<E v={f.projet.mensualite} />}>{nombre(p.tauxPourcent)} % assurance comprise</Repere>
          <Repere libelle="Taux d’endettement" ton={trop ? 'trop' : 'bon'} valeur={e === null ? '—' : pct(e)}>
            {trop ? `au-dessus des ${pct(max)} admis` : `${pct(max)} au plus`}
          </Repere>
        </>
      )}
      <Repere libelle="Capacité d’emprunt" valeur={<>≈&#8239;<E v={arrondi(f.capacite)} /></>}>{p.aDeux ? 'à deux' : 'seul'}, sur {p.dureeAnnees} ans</Repere>
    </div>
  );
}

export function PlanDeFinancement({ d }: { readonly d: Dossier }) {
  const f = d.financement?.projet ?? null;
  const p = d.projet;
  if (f === null) return null;
  return (
    <>
      <Ligne libelle="Prix du bien"><E v={f.prix} /></Ligne>
      <Ligne libelle={`Frais de notaire, ${nombre(p.notairePourcent)} %`}><E v={f.notaire} /></Ligne>
      <Ligne libelle="Travaux"><E v={p.travaux} /></Ligne>
      <Ligne libelle="Garantie et dossier"><E v={p.garantie} /></Ligne>
      <Ligne fort libelle="Coût total"><E v={f.coutTotal} /></Ligne>
      <Ligne libelle="Apport personnel"><E v={p.apport === 0 ? 0 : -p.apport} /></Ligne>
      <Ligne fort libelle="Prêt demandé"><E v={f.pret} /></Ligne>
      {p.apport > 0 && d.financement !== null && <Ligne libelle="Budget possible, apport compris">≈&#8239;<E v={arrondi(d.financement.budget)} /></Ligne>}
    </>
  );
}

export function RevenusEtEndettement({ s, d }: { readonly s: SyntheseBanque; readonly d: Dossier }) {
  const { financement: f, projet: p } = d;
  if (f === null || s.tauxEffort.statut === 'refuse') return null;
  return (
    <>
      <Ligne libelle="Activité, imposable moyen"><E v={f.revenuActivite} /></Ligne>
      {p.aDeux && <Ligne libelle="Co-emprunteur, imposable"><E v={f.revenuAutre} /></Ligne>}
      <Ligne fort libelle="Revenu retenu, par mois"><E v={f.revenu} /></Ligne>
      <Ligne libelle={`Mensualité maximale, ${pct(s.tauxEffort.valeur)}`}><E v={f.mensualiteMax} /></Ligne>
      <Ligne libelle="Crédits en cours"><E v={p.creditsEnCours} /></Ligne>
      <Ligne libelle="Mensualité possible"><E v={f.mensualitePossible} /></Ligne>
      {f.projet !== null && (
        <>
          <Ligne libelle="Mensualité du projet"><E v={f.projet.mensualite} /></Ligne>
          <Ligne fort libelle="Reste après crédits"><E v={f.projet.resteApresCredits} /></Ligne>
        </>
      )}
    </>
  );
}

export function Foyer({ d }: { readonly d: Dossier }) {
  const p = d.projet;
  return (
    <>
      <Ligne libelle="Emprunteurs">{p.aDeux ? 'deux' : 'un seul'}</Ligne>
      {p.aDeux && p.coEmprunteur.trim() !== '' && <Ligne libelle="Co-emprunteur">{p.coEmprunteur}</Ligne>}
      {p.experience.trim() !== '' && <Ligne libelle="Expérience du métier">{p.experience}</Ligne>}
      {p.loyer > 0 && <Ligne libelle="Loyer actuel"><E v={p.loyer} /></Ligne>}
      {p.loyer > 0 && d.financement?.projet != null && <Ligne libelle="Mensualité du projet"><E v={d.financement.projet.mensualite} /></Ligne>}
      {p.epargne !== null && <Ligne libelle="Épargne après l’apport"><E v={p.epargne} /></Ligne>}
    </>
  );
}

/* ---------- la situation ---------- */

export function Tresorerie({ s }: { readonly s: SyntheseBanque }) {
  const c = s.comptes;
  return (
    <>
      <Ligne libelle="Solde bancaire"><E v={c.solde} /></Ligne>
      <Ligne libelle="Dettes fiscales et sociales"><E v={c.provisions === 0 ? 0 : -c.provisions} /></Ligne>
      <Ligne fort libelle="Trésorerie nette"><E v={c.disponible} /></Ligne>
      {c.autonomie !== null && <Ligne libelle="Réserve">{moisTexte(c.autonomie)} de besoin</Ligne>}
      {s.retards.map((o) => <Ligne key={o.id} libelle={o.libelle}>en retard</Ligne>)}
      {s.declarations?.statut === 'a_jour' && <Ligne libelle="Déclarations">à jour</Ligne>}
      <Ligne libelle="Dernier relevé importé">{c.dernierReleve === null ? 'aucun, solde reconstitué' : dateLongue(c.dernierReleve)}</Ligne>
    </>
  );
}

export function Contrats({ s, d, carnet = false }: { readonly s: SyntheseBanque; readonly d: Dossier; readonly carnet?: boolean }) {
  if (s.missions.length === 0) return <p className={st.no}>Aucune mission en cours.</p>;
  return (
    <>
      {s.missions.map((m) => (
        <div key={`${m.client}-${m.depuis ?? ''}`} className={st.contrat}>
          <Ligne libelle="Client">{m.client}</Ligne>
          {m.depuis !== null && <Ligne libelle="Début">{dateLongue(m.depuis)}</Ligne>}
          <Ligne libelle="Fin">{m.fin === null ? 'sans date de fin' : dateLongue(m.fin)}</Ligne>
          <Ligne libelle="Tarif journalier HT">
            <E v={m.tjm} />{m.prochainTarif !== null && <>, puis <E v={m.prochainTarif.tjm} /> au {jourEtMois(m.prochainTarif.depuis)}</>}
          </Ligne>
        </div>
      ))}
      {d.projet.preavis.trim() !== '' && <Ligne libelle="Préavis">{d.projet.preavis}</Ligne>}
      {carnet && s.planning.jusquA !== null && <Ligne libelle="Carnet de commandes">{formaterJours(s.planning.jours)}&nbsp;j · <E v={s.planning.montant} /> HT</Ligne>}
    </>
  );
}

export function ClientsEtRegime({ s }: { readonly s: SyntheseBanque }) {
  const c = s.clients;
  const prevu = exercicePrevu(s);
  const ca = prevu === undefined ? null : compositionDe(prevu)?.encaisse ?? null;
  const annee = Number(s.moisCourant.slice(0, 4));
  return (
    <>
      {c.premier === null ? <p className={st.no}>Aucun encaissement sur douze mois.</p> : (
        <>
          <Ligne libelle="Part du premier client, sur douze mois">{pct(c.premier.part)}</Ligne>
          {c.premier.depuis !== null && <Ligne libelle="Client depuis">{moisEtAnnee(c.premier.depuis.slice(0, 7) as typeof s.moisCourant)}</Ligne>}
          <Ligne libelle="Clients actifs sur douze mois">{c.nombre}</Ligne>
        </>
      )}
      <Ligne libelle="Délai de règlement médian">{c.delaiMedian === null ? 'pas encore mesuré' : `${c.delaiMedian} jours`}</Ligne>
      {c.enRetard > 0 && <Ligne libelle="Factures en retard"><E v={c.enRetard} /></Ligne>}
      {ca !== null && prevu !== undefined && <Ligne libelle={`Chiffre d’affaires prévu en ${prevu.annee}`}><E v={ca} /></Ligne>}
      {s.regime.plafond.statut !== 'refuse' && <Ligne libelle="Plafond du régime micro">{eur(s.regime.plafond.valeur)}</Ligne>}
      {(s.regime.perduEn !== null || ca !== null) && (
        <Ligne libelle={`Régime micro en ${s.regime.perduEn ?? annee + 2}`}>{s.regime.perduEn === null ? 'conservé' : 'perdu au 1ᵉʳ janvier'}</Ligne>
      )}
    </>
  );
}

export function Pieces({ s, d }: { readonly s: SyntheseBanque; readonly d: Dossier }) {
  return (
    <div className={st.pieces}>
      {piecesDe(s, d).map((g) => (
        <div key={g.titre}><b>{g.titre}</b><ul className={st.liste}>{g.pieces.map((x) => <li key={x}>{x}</li>)}</ul></div>
      ))}
    </div>
  );
}

/* ---------- l'entreprise ---------- */

const ACTIVITE: Readonly<Record<TypeActivite, string>> = {
  BNC: 'bénéfices non commerciaux (BNC)', BIC_service: 'prestations de services (BIC)', BIC_vente: 'vente de marchandises (BIC)'
};

/** Les trois lignes d'identité, comme sur un avis de situation. */
export function Identite({ s }: { readonly s: SyntheseBanque }) {
  const id = s.identite;
  const premiere = [
    id.siren === null ? null : `SIREN ${id.siren.replace(/^(\d{3})(\d{3})(\d{3})$/u, '$1 $2 $3')}`,
    id.codeApe === null ? null : `code APE ${id.codeApe}`, id.adresse
  ].filter((x): x is string => x !== null).join(' · ');
  return (
    <>
      {premiere !== '' && <p>{premiere}</p>}
      <p>Micro-entreprise, {ACTIVITE[id.typeActivite]}{id.debutActivite !== null && <>, depuis le {dateLongue(id.debutActivite)}</>}</p>
      <p>
        TVA&nbsp;: {id.tvaDepuisLe === null || id.tvaDepuisLe > s.aujourdhui ? 'franchise en base' : `redevable depuis le ${dateLongue(id.tvaDepuisLe)}`}
        {' · '}impôt sur le revenu&nbsp;: {id.versementLiberatoire ? 'versement libératoire' : 'barème progressif'}
      </p>
    </>
  );
}

export const nomDe = (s: SyntheseBanque): string => s.identite.nom ?? 'Entreprise individuelle';
