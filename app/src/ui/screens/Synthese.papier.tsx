import type { ReactNode } from 'react';
import type { SyntheseBanque } from '../../state/selecteurs.synthese.banque';
import { dateLongue } from '../format';
import {
  BarresParExercice, Capacite, Chiffres, ClientsEtRegime, CompteDeResultat, Contrats, Foyer, Hypotheses, Identite,
  Pieces, PlanDeFinancement, Points, Reperes, RevenusEtEndettement, Tresorerie
} from './Synthese.dossier';
import { GrapheDesMois } from './Synthese.mois';
import { jourEtMois } from './Synthese.mots';
import { phraseDuRevenu, nomDe } from './Synthese.points';
import type { Dossier } from './Synthese.projet';
import st from './Synthese.banque.module.css';

/**
 * Le dossier de financement : trois pages A4, celles que « Exporter en PDF »
 * imprime quel que soit l'onglet ouvert.
 *
 * Toujours rendu, caché à l'écran par la feuille de style : le navigateur
 * imprime ce qui est dans la page, et un dossier monté au clic aurait obligé à
 * attendre son rendu avant d'ouvrir la fenêtre d'impression — Safari refuse
 * alors `print()`, qui n'est plus dans le geste de l'utilisateur.
 */
export function DossierImprime({ s, d }: { readonly s: SyntheseBanque; readonly d: Dossier }) {
  const nom = nomDe(s);
  const phrase = phraseDuRevenu(d);
  return (
    <div className={st.papier} data-dossier="">
      <Page n={1} tete={(
        <header className={st.entete}>
          <div><h2>{nom}</h2><Identite s={s} /></div>
          <p>Dossier de financement<br /><b>{dateLongue(s.aujourdhui)}</b></p>
        </header>
      )}
      >
        <section><h3 className={st.grand}>Synthèse globale</h3><Capacite s={s} /><Reperes s={s} /></section>
        <section><h3>Chiffre d’affaires et bénéfice par exercice</h3><BarresParExercice s={s} /></section>
        <Points s={s} d={d} />
        <section><h3>Projet et financement</h3><Chiffres s={s} d={d} /></section>
      </Page>
      <Page n={2} tete={<Rappel nom={nom} titre="Résultats et prévisionnel" />}>
        <section>
          <h3 className={st.grand}>Compte de résultat simplifié</h3>
          <CompteDeResultat s={s} />
          <Hypotheses s={s} />
          <p className={st.no}>Moyennes du bénéfice&nbsp;: mois entiers. Occupation&nbsp;: jours travaillés ÷ jours ouvrés. Impôt estimé.</p>
        </section>
        <section><h3>Chiffre d’affaires et bénéfice après impôt par mois</h3><GrapheDesMois s={s} largeur={686} hauteur={235} /></section>
      </Page>
      <Page n={3} tete={<Rappel nom={nom} titre="Projet, foyer et situation" />}>
        <div className={st.deuxCol}>
          {d.financement?.projet != null && <section><h3>Plan de financement</h3><PlanDeFinancement d={d} /></section>}
          {d.financement !== null && <section><h3>Revenus et endettement, par mois</h3><RevenusEtEndettement s={s} d={d} /></section>}
          {phrase !== null && <p className={`${st.no} ${st.pleineLargeur}`}>{phrase}</p>}
          <section><h3>Foyer</h3><Foyer d={d} /></section>
          <section><h3>Trésorerie et dettes au {jourEtMois(s.aujourdhui)}</h3><Tresorerie s={s} /></section>
          <section><h3>{s.missions.length > 1 ? 'Contrats en cours' : 'Contrat en cours'}</h3><Contrats s={s} d={d} /></section>
          <section><h3>Clients et régime</h3><ClientsEtRegime s={s} /></section>
        </div>
        <section><h3>Pièces jointes</h3><Pieces s={s} d={d} /></section>
      </Page>
    </div>
  );
}

function Page({ n, tete, children }: { readonly n: number; readonly tete: ReactNode; readonly children: ReactNode }) {
  return (
    <article className={st.a4}>
      {tete}
      {children}
      <footer className={st.pied}><span>Document déclaratif, non certifié par un expert-comptable</span><b>{n}&nbsp;/&nbsp;3</b></footer>
    </article>
  );
}

function Rappel({ nom, titre }: { readonly nom: string; readonly titre: string }) {
  return <div className={st.rappel}><span>{nom} · dossier de financement</span><span>{titre}</span></div>;
}
