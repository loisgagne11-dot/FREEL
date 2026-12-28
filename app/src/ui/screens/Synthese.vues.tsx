import { type ReactNode, useId, useState } from 'react';
import type { SyntheseBanque } from '../../state/selecteurs.synthese.banque';
import type { Exercice } from '../../state/selecteurs.synthese.exercices';
import { AvecInfo } from '../components/Intitule';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { Onglets } from '../components/Onglets';
import { dateLongue, eur, moisTexte } from '../format';
import { Carte, PourToi, type Vue } from './Synthese.carte';
import { type Point, controlesDe } from './Synthese.controles';
import {
  BarresParExercice, Capacite, ClientsEtRegime, CompteDeResultat, Contrats, E, Hypotheses, Identite,
  Pieces, Points, Refus, Reperes, Tresorerie, compteDeResultat
} from './Synthese.dossier';
import { GrapheDesMois, MoisDUneAnnee } from './Synthese.mois';
import { jourEtMois, motsDuCarnet, pct } from './Synthese.mots';
import { UnEtatALaFois } from '../components/UnEtatALaFois';
import { Ligne, Partie } from './Synthese.part';
import { DEPENDANCE, anneeDuPlafond, endettement, exercicePrevu, exercicesComplets, piecesDe, plafondEnMots, nomDe } from './Synthese.points';
import type { Dossier } from './Synthese.projet';
import st from './Synthese.banque.module.css';

/* Les onglets « Synthèse », « Résultats » et « Situation » du dossier. */

/* ---------- Synthèse ---------- */

export function VueSynthese({ s, d }: Omit<Vue, 'telephone'>) {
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
        <AvantDEnvoyer s={s} d={d} />
      </aside>
    </div>
  );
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
    l.push({ cle: 'plafond', titre: plafondEnMots(s, annee), suite: ca !== null && s.regime.plafond.statut !== 'refuse' && <><Montant>{eur(ca)}</Montant> HT prévus pour <Montant>{eur(s.regime.plafond.valeur)}</Montant> HT</> });
  }
  const e = endettement(d);
  if (e !== null && s.tauxEffort.statut !== 'refuse' && e > s.tauxEffort.valeur) {
    l.push({ cle: 'endettement', titre: `Taux d’endettement de ${pct(e)}`, suite: `${pct(s.tauxEffort.valeur)} au plus : plus d’apport, ou un prix plus bas.` });
  }
  return l;
}

function AvantDEnvoyer({ s, d }: Omit<Vue, 'telephone'>) {
  const { regler, bon } = controlesDe(s);
  const expliquer = aExpliquer(s, d);
  const j = s.jalons;
  const quand = (x: NonNullable<typeof j.deuxAns>): string => (x > s.aujourdhui ? `le ${dateLongue(x)}` : 'atteints');
  return (
    <UnEtatALaFois libelle="Avant d’envoyer" etats={[
      ...(regler.length === 0 ? [] : [{ id: 'regler', titre: 'À régler', signe: 'souci' as const, montant: regler.length, contenu: <ListeDePoints l={regler} /> }]),
      ...(expliquer.length === 0 ? [] : [{ id: 'expliquer', titre: 'À savoir expliquer', signe: 'question' as const, montant: expliquer.length, contenu: <ListeDePoints l={expliquer} /> }]),
      ...(bon.length === 0 ? [] : [{ id: 'bon', titre: 'C’est bon', signe: 'fait' as const, montant: bon.length, contenu: <ListeDePoints l={bon} /> }]),
      ...(j.deuxAns === null || j.troisAns === null ? [] : [{
        id: 'calendrier', titre: 'Calendrier', montant: `${s.anciennete} mois`, sous: 'les dates qui changent la réponse d’une banque',
        contenu: (
          <>
            <Ligne libelle="Deux ans d’activité">{quand(j.deuxAns)}</Ligne>
            {j.premiereAnneePleine !== null && <Ligne libelle={`Avis d’imposition sur ${j.premiereAnneePleine}, première année entière`}>en {j.premiereAnneePleine + 1}</Ligne>}
            <Ligne libelle="Trois ans d’activité">{quand(j.troisAns)}</Ligne>
          </>
        )
      }])
    ]} />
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
      <span><b>Capacité de rémunération</b> bénéfice après impôt, moyen par mois, sur les mois entiers.</span>
      <span><b>Impôt sur le revenu</b> part de l’activité dans l’impôt du foyer, dernier barème connu. L’avis d’imposition reçu en {annee + 1} confirmera {annee}.</span>
      <span><b>Marge avant impôt</b> bénéfice avant impôt ÷ chiffre d’affaires.</span>
      <span><b>Taux d’occupation</b> jours travaillés ÷ jours ouvrés, congés déduits.</span>
      <span><b>Produit et encaissé</b> un mois travaillé est payé plus tard&nbsp;: l’écart est à encaisser.</span>
      {p.statut !== 'refuse' && <span><b>{annee} au 31 décembre</b> <E v={p.valeur.composition.encaisse} /> de chiffre d’affaires HT projeté, <E v={p.valeur.composition.beneficeAvantImpot} /> de bénéfice avant impôt.</span>}
    </span>
  );
}

export function VueResultats({ s, telephone }: Vue) {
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
        <h2 className={st.grand}>Chiffre d’affaires et bénéfice après impôt par mois</h2>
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
          sous={`de chiffre d’affaires HT ${e.nature === 'en_cours' ? 'projeté au 31 décembre' : e.nature === 'previsionnel' ? 'prévu' : 'encaissé'}`}
        >
          <MoisDUneAnnee s={s} annee={e.annee} />
        </Partie>
      </section>
    </div>
  );
}

/* ---------- Situation ---------- */

export function VueSituation({ s, d, telephone }: Vue) {
  const contrat = s.missions.length > 1 ? 'Contrats en cours' : 'Contrat en cours';
  const pieces = piecesDe(s, d).reduce((t, g) => t + g.pieces.length, 0);
  const prevu = exercicePrevu(s);
  if (telephone) {
    return (
      <UnEtatALaFois libelle="Ta situation" etats={[
        { id: 'tresorerie', titre: 'Trésorerie nette', montant: <E v={s.comptes.disponible} />, sous: s.comptes.autonomie === null ? 'dettes déduites' : `${moisTexte(s.comptes.autonomie)} de besoin`, contenu: <Tresorerie s={s} /> },
        { id: 'contrat', titre: contrat, montant: <><E v={s.planning.montant} /> <small>HT</small></>, sous: motsDuCarnet(s.planning), contenu: <Contrats s={s} d={d} carnet /> },
        { id: 'clients', titre: 'Clients et régime', montant: s.clients.premier === null ? '—' : pct(s.clients.premier.part), sous: 'du chiffre d’affaires avec un client', contenu: <ClientsEtRegime s={s} /> },
        { id: 'pieces', titre: 'Pièces à joindre', montant: pieces, sous: 'foyer, activité, projet', contenu: <Pieces s={s} d={d} /> },
        { id: 'identite', titre: nomDe(s), sous: 'l’en-tête du dossier', contenu: <div className={st.identite}><Identite s={s} /></div> }
      ]} />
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
