import { type ReactNode, useEffect, useId, useMemo, useState } from 'react';
import { useFaits } from '../../state/store';
import { type SyntheseBanque, syntheseBanque } from '../../state/selecteurs.synthese.banque';
import type { Exercice } from '../../state/selecteurs.synthese.exercices';
import { AvecInfo } from '../components/Intitule';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { Onglets, PanneauOnglet } from '../components/Onglets';
import { dateLongue, eur, moisTexte } from '../format';
import { useRoute } from '../useRoute';
import { useTelephone } from '../useTelephone';
import {
  BarresParExercice, Capacite, Chiffres, ClientsEtRegime, CompteDeResultat, Contrats, E, Foyer, Hypotheses, Identite,
  Pieces, PlanDeFinancement, Points, Refus, Reperes, RevenusEtEndettement, Tresorerie, compteDeResultat, nomDe
} from './Synthese.dossier';
import { imprimerEnCalme } from './Synthese.impression';
import { GrapheDesMois, MoisDUneAnnee } from './Synthese.mois';
import { jourEtMois, moisEtAnnee, pct } from './Synthese.mots';
import { DossierImprime } from './Synthese.papier';
import { Ligne, Partie } from './Synthese.part';
import { DEPENDANCE, anneeDuPlafond, endettement, exercicePrevu, exercicesComplets, phraseDuRevenu, piecesDe } from './Synthese.points';
import { type Dossier, useDossier } from './Synthese.projet';
import { ChoixDuRevenu, SaisieDuFoyer, SaisieDuProjet } from './Synthese.saisie';
import st from './Synthese.banque.module.css';

const PARTIES = ['emprunter', 'resultats', 'projet', 'situation'] as const;
type IdPartie = (typeof PARTIES)[number];
const NOMS: Readonly<Record<IdPartie, string>> = { emprunter: 'Synthèse', resultats: 'Résultats', projet: 'Projet', situation: 'Situation' };

/**
 * « Emprunter » : la même entreprise, lue par celui qui prête (planche
 * `synthese-une-page.html`, validée le 22/12).
 *
 * Quatre onglets pour relire avant d'envoyer, un PDF de trois pages pour la
 * banque : « fais des sous onglets pour que ça soit plus lisible pour moi avant
 * l'export ». Le dossier parle au banquier, à l'impersonnel ; les colonnes
 * « Pour toi, ne s'exporte pas » tutoient, et ne s'impriment jamais.
 *
 * Aucun nombre n'est calculé ici : tout vient de `selecteurs.synthese.banque`
 * et de `calculs/financement`.
 */
export function Emprunter({ partie }: { readonly partie: string }) {
  const faits = useFaits((e) => e.faits);
  const s = useMemo(() => syntheseBanque(faits), [faits]);
  const d = useDossier(faits, s);
  const telephone = useTelephone();
  const { naviguerVers } = useRoute();
  const groupe = useId();
  const nom = nomDe(s);
  useEffect(() => imprimerEnCalme(`Dossier de financement - ${nom} - ${s.aujourdhui}`), [nom, s.aujourdhui]);

  const actif = PARTIES.find((p) => p === partie) ?? 'emprunter';
  const aRegler = controlesDe(s).regler.length;
  const props = { s, d, telephone };
  return (
    <>
      <div className={st.ecran}>
        <Onglets
          idGroupe={groupe} libelle="Parties du dossier" actif={actif} onChange={(p) => naviguerVers('synthese', p)}
          onglets={PARTIES.map((id) => ({ id, libelle: NOMS[id], ...(id === 'emprunter' && aRegler > 0 ? { compte: aRegler } : {}) }))}
        />
        <PanneauOnglet idGroupe={groupe} id="emprunter" actif={actif === 'emprunter'}><VueSynthese {...props} /></PanneauOnglet>
        <PanneauOnglet idGroupe={groupe} id="resultats" actif={actif === 'resultats'}><VueResultats {...props} /></PanneauOnglet>
        <PanneauOnglet idGroupe={groupe} id="projet" actif={actif === 'projet'}><VueProjet {...props} /></PanneauOnglet>
        <PanneauOnglet idGroupe={groupe} id="situation" actif={actif === 'situation'}><VueSituation {...props} /></PanneauOnglet>
      </div>
      <DossierImprime s={s} d={d} />
    </>
  );
}

interface Vue { readonly s: SyntheseBanque; readonly d: Dossier; readonly telephone: boolean }

function Carte({ titre, children }: { readonly titre?: string; readonly children: ReactNode }) {
  return <section className={st.carte}>{titre !== undefined && <h3>{titre}</h3>}{children}</section>;
}

const PourToi = () => <p className={st.pourToi}>Pour toi, ne s’exporte pas</p>;

/* ---------- Synthèse ---------- */

function VueSynthese({ s, d, telephone }: Vue) {
  return (
    <div className={st.avecAside}>
      <section className={st.carte}>
        <h2 className={st.grand}>Synthèse globale</h2>
        <Capacite s={s} />
        <Reperes s={s} />
        <h3>Chiffre d’affaires et bénéfice par exercice</h3>
        <BarresParExercice s={s} />
        <Points s={s} d={d} />
      </section>
      <aside className={st.colonne} aria-label="Avant d’envoyer le dossier">
        <PourToi />
        <AvantDEnvoyer s={s} d={d} telephone={telephone} />
      </aside>
    </div>
  );
}

interface Point { readonly cle: string; readonly titre: ReactNode; readonly suite?: ReactNode; readonly lien?: readonly [string, string] }

/** Un relevé plus vieux que cela ne dit plus la trésorerie du jour. */
const RELEVE_RECENT_JOURS = 35;

/**
 * Ce qui est à régler avant d'envoyer, et ce qui l'est déjà. Une banque écarte
 * un dossier pour une déclaration en retard que dix minutes auraient réglée.
 */
function controlesDe(s: SyntheseBanque): { readonly regler: readonly Point[]; readonly bon: readonly Point[] } {
  const regler: Point[] = [];
  const bon: Point[] = [];
  for (const o of s.retards) {
    const etape = o.declaration?.etat === 'en_retard' ? o.declaration : o.paiement;
    const limite = etape?.limite;
    regler.push({
      cle: o.id, titre: o.libelle, lien: ['#/obligations', 'Régler dans Obligations'],
      suite: <>En retard{limite !== undefined && limite.statut !== 'refuse' && <> depuis le {jourEtMois(limite.valeur)}</>}{o.montant !== null && o.montant.statut !== 'refuse' && <>, <Montant>{eur(o.montant.valeur)}</Montant></>}</>
    });
  }
  if (s.declarations === null) {
    regler.push({ cle: 'declarations', titre: 'Une déclaration à vérifier', suite: 'On ne sait pas dire si elle est faite.', lien: ['#/obligations', 'Ouvrir Obligations'] });
  } else if (s.declarations.statut === 'a_jour') bon.push({ cle: 'declarations', titre: 'Déclarations à jour' });
  if (s.identite.manque.length > 0) {
    regler.push({ cle: 'identite', titre: 'En-tête à compléter', suite: `Il manque ${s.identite.manque.join(', ')}.`, lien: ['#/reglages', 'Ouvrir Réglages'] });
  } else bon.push({ cle: 'identite', titre: 'En-tête complet' });
  if (s.clients.enRetard > 0) {
    regler.push({ cle: 'factures', titre: 'Factures en retard', suite: <><Montant>{eur(s.clients.enRetard)}</Montant> à relancer</>, lien: ['#/factures', 'Ouvrir Factures'] });
  } else bon.push({ cle: 'factures', titre: 'Aucune facture en retard' });
  const releve = s.comptes.dernierReleve;
  const age = releve === null ? null : Math.round((Date.parse(s.aujourdhui) - Date.parse(releve)) / 86_400_000);
  if (releve === null || (age !== null && age > RELEVE_RECENT_JOURS)) {
    regler.push({
      cle: 'releve', titre: releve === null ? 'Aucun relevé importé' : 'Relevé bancaire à actualiser', lien: ['#/tresorerie/releve', 'Importer un relevé'],
      suite: releve === null ? 'Ta trésorerie est reconstituée de tes saisies.' : `Le dernier va jusqu’au ${jourEtMois(releve)}.`
    });
  } else bon.push({ cle: 'releve', titre: `Relevé bancaire à jour, ${jourEtMois(releve)}` });
  return { regler, bon };
}

function aExpliquer(s: SyntheseBanque, d: Dossier): readonly Point[] {
  const l: Point[] = [];
  const j = s.jalons;
  if (s.premierMois !== null && exercicesComplets(s) < 2) {
    l.push({ cle: 'anciennete', titre: 'Moins de deux exercices complets', ...(j.deuxAns !== null && j.deuxAns > s.aujourdhui ? { suite: `Deux ans le ${dateLongue(j.deuxAns)}` } : {}) });
  }
  const c = s.clients.premier;
  if (c !== null && c.part > DEPENDANCE) l.push({ cle: 'client', titre: c.part >= 0.9 ? 'Presque un seul client' : 'Un client pèse plus de la moitié', suite: `${pct(c.part)} du chiffre d’affaires` });
  const annee = anneeDuPlafond(s);
  if (annee !== null) {
    const e = s.exercices.find((x) => x.annee === annee);
    const ca = e?.nature === 'previsionnel' && e.resultat.statut !== 'refuse' ? e.resultat.valeur.composition.encaisse
      : s.projete.statut !== 'refuse' ? s.projete.valeur.composition.encaisse : null;
    l.push({ cle: 'plafond', titre: `Plafond micro dépassé en ${annee}`, suite: ca !== null && s.regime.plafond.statut !== 'refuse' && <><Montant>{eur(ca)}</Montant> prévus pour {eur(s.regime.plafond.valeur)}</> });
  }
  const e = endettement(d);
  if (e !== null && s.tauxEffort.statut !== 'refuse' && e > s.tauxEffort.valeur) {
    l.push({ cle: 'endettement', titre: `Taux d’endettement de ${pct(e)}`, suite: `${pct(s.tauxEffort.valeur)} au plus : plus d’apport, ou un prix plus bas.` });
  }
  return l;
}

function AvantDEnvoyer({ s, d, telephone }: Vue) {
  const { regler, bon } = controlesDe(s);
  const expliquer = aExpliquer(s, d);
  const j = s.jalons;
  const quand = (x: NonNullable<typeof j.deuxAns>): string => (x > s.aujourdhui ? `le ${dateLongue(x)}` : 'atteints');
  return (
    <section className={`${st.carte} ${st.parties}`}>
      {regler.length > 0 && <Partie titre="▲ À régler" ton="regler" montant={regler.length} ouverte={!telephone}><ListeDePoints l={regler} /></Partie>}
      {expliquer.length > 0 && <Partie titre="◇ À savoir expliquer" ton="expliquer" montant={expliquer.length} ouverte={!telephone}><ListeDePoints l={expliquer} /></Partie>}
      {bon.length > 0 && <Partie titre="✓ C’est bon" ton="bon" montant={bon.length} ouverte={false}><ListeDePoints l={bon} /></Partie>}
      {j.deuxAns !== null && j.troisAns !== null && (
        <Partie titre="Calendrier" ouverte={false} montant={`${s.anciennete} mois`} sous="les dates qui changent la réponse d’une banque">
          <Ligne libelle="Deux ans d’activité">{quand(j.deuxAns)}</Ligne>
          {j.premiereAnneePleine !== null && <Ligne libelle={`Avis d’imposition sur ${j.premiereAnneePleine}, première année entière`}>en {j.premiereAnneePleine + 1}</Ligne>}
          <Ligne libelle="Trois ans d’activité">{quand(j.troisAns)}</Ligne>
        </Partie>
      )}
    </section>
  );
}

function ListeDePoints({ l }: { readonly l: readonly Point[] }) {
  return (
    <ul className={st.points}>
      {l.map((x) => (
        <li key={x.cle}>
          <b>{x.titre}</b>
          {x.suite !== undefined && x.suite !== false && <small>{x.suite}</small>}
          {x.lien !== undefined && <a href={x.lien[0]}>{x.lien[1]}</a>}
        </li>
      ))}
    </ul>
  );
}

/* ---------- Résultats ---------- */

function definitions(s: SyntheseBanque): ReactNode {
  const p = s.projete;
  const annee = Number(s.moisCourant.slice(0, 4));
  return (
    <span className={st.definitions}>
      <span><b>Capacité de rémunération</b> bénéfice net après impôt, moyen par mois, sur les mois entiers.</span>
      <span><b>Impôt sur le revenu</b> part de l’activité dans l’impôt du foyer, dernier barème connu. L’avis d’imposition reçu en {annee + 1} confirmera {annee}.</span>
      <span><b>Marge avant impôt</b> bénéfice avant impôt ÷ chiffre d’affaires.</span>
      <span><b>Taux d’occupation</b> jours travaillés ÷ jours ouvrés, congés déduits.</span>
      <span><b>Produit et encaissé</b> un mois travaillé est payé plus tard&nbsp;: l’écart est à encaisser.</span>
      {p.statut !== 'refuse' && <span><b>{annee} au 31 décembre</b> <E v={p.valeur.composition.encaisse} /> de chiffre d’affaires, <E v={p.valeur.composition.beneficeAvantImpot} /> de bénéfice avant impôt.</span>}
    </span>
  );
}

function VueResultats({ s, telephone }: Vue) {
  if (s.exercices.length === 0) return <Carte><Capacite s={s} /></Carte>;
  if (telephone) return <ResultatsAuTelephone s={s} />;
  return (
    <div className={st.colonne}>
      <section className={st.carte}>
        <AvecInfo libelle="Définitions" info={definitions(s)}><h2 className={st.grand}>Compte de résultat simplifié</h2></AvecInfo>
        <CompteDeResultat s={s} />
        <Hypotheses s={s} />
      </section>
      <section className={st.carte}>
        <h2 className={st.grand}>Chiffre d’affaires et bénéfice net par mois</h2>
        <GrapheDesMois s={s} largeur={1120} hauteur={300} />
      </section>
    </div>
  );
}

/** Une année à la fois : trois colonnes de montants débordent d'un téléphone. */
function ResultatsAuTelephone({ s }: { readonly s: SyntheseBanque }) {
  const id = useId();
  const defaut = s.exercices.find((e) => e.nature === 'en_cours') ?? s.exercices[0];
  const [annee, setAnnee] = useState(String(defaut?.annee ?? ''));
  const k = Math.max(0, s.exercices.findIndex((e) => String(e.annee) === annee));
  const e: Exercice | undefined = s.exercices[k];
  if (e === undefined) return null;
  const { resultat, activite } = compteDeResultat(s);
  const total = s.mois.filter((m) => m.mois.startsWith(String(e.annee))).reduce((t, m) => t + m.chiffreDAffaires, 0);
  return (
    <div className={st.colonne}>
      <section className={st.carte}>
        <h2 className={st.grand}>Compte de résultat</h2>
        <Onglets
          idGroupe={id} libelle="Exercice" segmente actif={String(e.annee)} onChange={setAnnee}
          onglets={s.exercices.map((x) => ({ id: String(x.annee), libelle: x.nature === 'previsionnel' ? `Prév. ${x.annee}` : String(x.annee) }))}
        />
        <div role="tabpanel" id={`${id}-panneau-${e.annee}`} aria-labelledby={`${id}-${e.annee}`}>
          <p className={st.quelle}><b>{e.annee}</b> {e.nature === 'previsionnel' ? 'prévisionnel, 12 mois' : e.nature === 'en_cours' ? `réalisé, au ${jourEtMois(s.aujourdhui)}` : `réalisé, ${e.mois} mois`}</p>
          {[...resultat, ...activite].filter((r) => r.valeurs[k] !== '—' || r.sorte !== 'sous').map((r) => (
            <Ligne key={r.titre} libelle={r.titre} fort={r.sorte === 'fort' || r.sorte === 'capacite'}>{r.valeurs[k]}</Ligne>
          ))}
          {e.nature === 'previsionnel' && <Hypotheses s={s} />}
          <Refus s={s} />
          <p className={st.aide}><span>Définitions</span><Info libelle="Définitions">{definitions(s)}</Info></p>
        </div>
      </section>
      <section className={`${st.carte} ${st.parties}`}>
        <Partie
          titre="Mois par mois" montant={<E v={total} />} ouverte={false}
          sous={`de chiffre d’affaires${e.nature === 'en_cours' ? ', fin d’année prévue comprise' : ''}`}
        >
          <MoisDUneAnnee s={s} annee={e.annee} />
        </Partie>
      </section>
    </div>
  );
}

/* ---------- Projet ---------- */

function VueProjet({ s, d, telephone }: Vue) {
  const f = d.financement;
  const phrase = phraseDuRevenu(d);
  const p = d.projet;
  const invite = f !== null && f.projet === null && <p className={st.no}>Indique le prix du bien&nbsp;: le prêt, la mensualité et le taux d’endettement s’affichent.</p>;
  if (telephone) {
    return (
      <div className={st.colonne}>
        <section className={st.carte}><h2 className={st.grand}>Projet et financement</h2><Chiffres s={s} d={d} />{invite}</section>
        <section className={`${st.carte} ${st.parties}`}>
          <Partie titre="Modifier" sous="prix, apport, foyer, revenu retenu" ouverte={f?.projet == null}>
            <h3>Ton projet</h3><SaisieDuProjet p={p} s={s} />
            <h3>Ton foyer</h3><SaisieDuFoyer p={p} />
            <h3>Revenu de l’activité, par mois</h3><ChoixDuRevenu p={p} s={s} />
          </Partie>
          {f?.projet != null && <Partie titre="Coût total" montant={<E v={f.projet.coutTotal} />} sous="plan de financement" ouverte={false}><PlanDeFinancement d={d} /></Partie>}
          {f !== null && <Partie titre="Revenu retenu" montant={<E v={f.revenu} />} sous="par mois, et endettement" ouverte={false}><RevenusEtEndettement s={s} d={d} />{phrase !== null && <p className={st.no}>{phrase}</p>}</Partie>}
          <Partie titre="Foyer" montant={p.epargne === null ? undefined : <E v={p.epargne} />} sous={p.epargne === null ? 'emprunteurs, loyer, épargne' : 'd’épargne après l’apport'} ouverte={false}><Foyer d={d} /></Partie>
        </section>
      </div>
    );
  }
  return (
    <div className={st.avecAside}>
      <div className={st.colonne}>
        <section className={st.carte}>
          <h2 className={st.grand}>Projet et financement</h2>
          <Chiffres s={s} d={d} />
          {invite}
          <div className={st.deuxCol}>
            {f?.projet != null && <section><h3>Plan de financement</h3><PlanDeFinancement d={d} /></section>}
            {f !== null && <section><h3>Revenus et endettement, par mois</h3><RevenusEtEndettement s={s} d={d} /></section>}
          </div>
          {phrase !== null && <p className={st.no}>{phrase}</p>}
        </section>
        <Carte titre="Foyer"><Foyer d={d} /></Carte>
      </div>
      <aside className={st.colonne} aria-label="Tes saisies">
        <PourToi />
        <Carte titre="Ton projet"><SaisieDuProjet p={p} s={s} /></Carte>
        <Carte titre="Ton foyer"><SaisieDuFoyer p={p} /></Carte>
        <Carte titre="Revenu de l’activité, par mois"><ChoixDuRevenu p={p} s={s} /></Carte>
      </aside>
    </div>
  );
}

/* ---------- Situation ---------- */

function VueSituation({ s, d, telephone }: Vue) {
  const contrat = s.missions.length > 1 ? 'Contrats en cours' : 'Contrat en cours';
  const pieces = piecesDe(s, d).reduce((t, g) => t + g.pieces.length, 0);
  const prevu = exercicePrevu(s);
  if (telephone) {
    return (
      <section className={`${st.carte} ${st.parties}`}>
        <Partie titre="Trésorerie nette" montant={<E v={s.comptes.disponible} />} sous={s.comptes.autonomie === null ? 'dettes déduites' : `${moisTexte(s.comptes.autonomie)} de besoin`} ouverte={false}><Tresorerie s={s} /></Partie>
        <Partie titre={contrat} montant={<E v={s.planning.montant} />} sous={s.planning.jusquA === null ? 'aucun jour au planning' : `de commandes, jusqu’en ${moisEtAnnee(s.planning.jusquA)}`} ouverte={false}><Contrats s={s} d={d} carnet /></Partie>
        <Partie titre="Clients et régime" montant={s.clients.premier === null ? '—' : pct(s.clients.premier.part)} sous="du chiffre d’affaires avec un client" ouverte={false}><ClientsEtRegime s={s} /></Partie>
        <Partie titre="Pièces à joindre" montant={pieces} sous="foyer, activité, projet" ouverte={false}><Pieces s={s} d={d} /></Partie>
        <Partie titre={nomDe(s)} sous="l’en-tête du dossier" ouverte={false}><div className={st.identite}><Identite s={s} /></div></Partie>
      </section>
    );
  }
  return (
    <div className={st.colonne}>
      <div className={st.troisCol}>
        <Carte titre={`Trésorerie et dettes au ${jourEtMois(s.aujourdhui)}`}><Tresorerie s={s} /></Carte>
        <Carte titre={contrat}><Contrats s={s} d={d} carnet /></Carte>
        <Carte titre={prevu === undefined ? 'Clients' : 'Clients et régime'}><ClientsEtRegime s={s} /></Carte>
      </div>
      <Carte titre="Pièces à joindre"><Pieces s={s} d={d} /></Carte>
      <Carte titre={nomDe(s)}><div className={st.identite}><Identite s={s} /></div></Carte>
    </div>
  );
}
