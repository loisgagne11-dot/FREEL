import { useMemo } from 'react';
import { useFaits } from '../../state/store';
import { activiteDeLAnnee } from '../../state/selecteurs.activite.annee';
import {
  beneficeNetDeLAnnee, beneficeNetProjete, comparaisonAnPasse, progressionSurLAnPasse
} from '../../state/selecteurs.analyse';
import { cfeDeLAnnee } from '../../state/selecteurs.analyse.detail';
import { Montant } from '../components/Montant';
import { eur, formaterJours } from '../format';
import { jourEtMoisLong, titreDuCarnet } from './Activite.missions.titre';
import { centaine } from './Activite.analyse.lecture';
import { moisEtAnnee } from './Tresorerie.lecture';
import styles from './Pilote.cases.module.css';
import an from './Pilote.annee.module.css';

/**
 * « Ton année » (lot 70, P1, planche `indicateurs.html` validée le 14/12) :
 * les cinq nombres qu'on demandait au Pilote — CA encaissé, CA projeté,
 * résultat net à ce jour et projeté, l'an passé à la même date —, puis
 * l'occupation et l'objectif en jours qui faisaient la case Activité.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * AUCUN NOMBRE À ELLE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le résultat net est celui du héros de l'Analyse (`beneficeNetDeLAnnee`), le
 * projeté celui de son encadré, la progression la règle de la Synthèse
 * (`progressionSurLAnPasse`). Un Pilote qui dirait 18 077 € quand l'Analyse
 * ouverte juste après dit 18 120 € perdrait les deux (invariant 4).
 *
 * Elle voyage à part de `Pilote.cases` : le résultat net tire la provision
 * d'impôt et l'attendu de l'année. Les autres cases n'ont pas à l'attendre ;
 * sa place est réservée (`.attente`), rien ne bouge à son arrivée.
 */
export function CaseTonAnnee() {
  const faits = useFaits((e) => e.faits);
  const a = useMemo(() => activiteDeLAnnee(faits), [faits]);
  const net = useMemo(() => beneficeNetDeLAnnee(faits, a.annee), [faits, a.annee]);
  const projete = useMemo(() => beneficeNetProjete(faits), [faits]);
  const comparaison = useMemo(() => comparaisonAnPasse(faits), [faits]);
  const cfeDue = useMemo(() => cfeDeLAnnee(faits, a.annee).due, [faits, a.annee]);
  const { occupation: occ, objectif: o } = a;
  const date = jourEtMoisLong(a.aujourdhui, a.aujourdhui);
  // La période dite près du chiffre (P7) : un taux d'occupation sans elle se
  // confondait avec celui du Planning, qui porte sur le mois affiché.
  const periode = o.depuis === null ? `du 1ᵉʳ janvier au ${date}` : `de ${moisEtAnnee(o.depuis)} au ${date}`;
  // La barre déborde au-delà de l'objectif : le « à trouver » disparaît, le reste se dit.
  const total = Math.max(o.vises, o.faits + o.signes, 1);
  // Sans parts fiscales, l'Analyse dit « avant impôt » : le Pilote ne prête pas un impôt qu'elle ne compte pas.
  const avantImpot = net.statut !== 'refuse' && net.valeur.composition.impot === null;
  return (
    <section className={styles.case} aria-labelledby="case-annee">
      <div className={styles.entete}>
        <h2 id="case-annee" className={styles.titre}>Ton année</h2>
        <a className={styles.lien} href="#/activite/analyse">Analyse</a>
      </div>
      <div className={an.quatre}>
        <div>
          <p className={styles.lab}>CA encaissé</p>
          <p className={an.v}><Montant>{eur(a.encaisse)}</Montant><span className={an.base}>HT</span></p>
          <p className={an.note}>{periode}</p>
        </div>
        <div>
          <p className={styles.lab}>CA projeté au 31/12</p>
          <p className={an.v}>≈&nbsp;<Montant>{eur(a.projete)}</Montant><span className={an.base}>HT</span></p>
          <p className={an.note}>+ factures envoyées et planning signé</p>
        </div>
        <div>
          <p className={styles.lab}>{avantImpot ? 'Résultat net avant impôt' : 'Résultat net après impôt'}</p>
          {net.statut === 'refuse'
            ? <p className={an.note}>{net.motif}</p>
            : (
              <>
                <p className={`${an.v} ${an.vert}`}><Montant>{eur(net.valeur.composition.benefice)}</Montant></p>
                <p className={an.note}>
                  à ce jour, tout payé
                  {net.statut === 'hypothese' && <> · <span className={an.estime}>◇ Estimé</span></>}
                </p>
              </>
            )}
        </div>
        <div>
          <p className={styles.lab}>Projeté au 31/12</p>
          {projete.statut === 'refuse'
            ? <p className={an.note}>{projete.motif}</p>
            : (
              <>
                <p className={`${an.v} ${an.vert}`}>≈&nbsp;<Montant>{eur(centaine(projete.valeur.composition.benefice))}</Montant></p>
                <p className={an.note}>
                  <span className={an.estime}>◇ Estimé</span>
                  {projete.valeur.cfeSansAvis && cfeDue && <> · sans la CFE {a.annee}</>}
                  {projete.valeur.avantImpot !== null && ' · avant impôt'}
                </p>
              </>
            )}
        </div>
      </div>
      <AnPasse comparaison={comparaison} date={date} />

      <div className={styles.sep} />
      <div className={styles.occ}>
        <p className={styles.lab}>Occupation sur l’année</p>
        <p className={an.taux}>{occ.taux === null ? '—' : `${Math.round(occ.taux * 100)} %`}</p>
      </div>
      <p className={an.note}>
        {occ.taux === null ? 'Aucun jour ouvré encore.' : `${periode} · ${formaterJours(occ.travailles)} j sur ${formaterJours(occ.ouvrables)} j ouvrés`}
      </p>
      <p className={`${styles.lab} ${an.objectif}`}>Objectif {a.annee} · {formaterJours(Math.round(o.vises))} jours</p>
      <div className={styles.barre} aria-hidden="true">
        {o.faits > 0 && <i className={styles.fait} style={{ flex: o.faits / total }} />}
        {o.signes > 0 && <i className={styles.hach} style={{ flex: o.signes / total }} />}
        {o.aTrouver > 0 && <i className={styles.vide} style={{ flex: o.aTrouver / total }} />}
      </div>
      <div className={styles.ligne}>
        <span>Faits <b>{formaterJours(o.faits)} j</b></span>
        <span>Signés <b>{formaterJours(o.signes)} j</b></span>
        <span>À trouver <b>{formaterJours(Math.round(o.aTrouver * 2) / 2)} j</b></span>
      </div>
      <p className={styles.texte}>
        {titreDuCarnet(a.visibilite, a.aujourdhui).replace(/\.$/, '')}
        {o.part !== null && ` · ${Math.round(o.part * 100)} % de l’objectif atteint ou signé`}
        {o.depuis !== null && ` · depuis ${moisEtAnnee(o.depuis)}, repos au prorata`}
      </p>
    </section>
  );
}

/**
 * « Sur l'an passé » : un pourcentage, deux montants, ou la raison de se taire.
 *
 * Deux montants sans pourcentage quand l'an passé est une année de création :
 * « + 240 % » comparerait neuf mois à trois. Le motif du refus — moins de
 * douze mois d'activité — dit QUAND la ligne viendra : un tiret seul se
 * lisait comme une année sans rien.
 */
function AnPasse(
  { comparaison: c, date }: { readonly comparaison: ReturnType<typeof comparaisonAnPasse>; readonly date: string }
) {
  if (c.statut === 'refuse') {
    return (
      <div className={an.n1}>
        <p className={an.n1Ligne}><span>Sur l’an passé</span><b aria-hidden="true">—</b></p>
        <p className={an.note}>{c.motif}</p>
      </div>
    );
  }
  const { cetteAnnee, anPasse } = c.valeur;
  const progression = progressionSurLAnPasse(c.valeur);
  const deuxMontants = (
    <><Montant>{eur(cetteAnnee.encaisse)}</Montant> contre <Montant>{eur(anPasse.encaisse)}</Montant></>
  );
  return (
    <div className={an.n1}>
      <p className={an.n1Ligne}>
        <span>Sur l’an passé, au {date}</span>
        <b className={progression === null ? an.montants : undefined}>{progression === null ? deuxMontants : `${progression >= 0 ? '+' : '−'} ${Math.round(Math.abs(progression) * 100)} %`}</b>
      </p>
      <p className={an.note}>
        {progression !== null && <>{deuxMontants} — </>}
        même période, encaissé HT
        {anPasse.debutActivite !== null && (
          <>. L’an passé commence le {jourEtMoisLong(anPasse.debutActivite, anPasse.au)}&nbsp;: pas de pourcentage, il comparerait des durées différentes</>
        )}.
      </p>
    </div>
  );
}
