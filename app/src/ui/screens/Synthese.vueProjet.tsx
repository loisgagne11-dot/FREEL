import { Carte, PourToi, type Vue } from './Synthese.carte';
import { Chiffres, E, Foyer, PlanDeFinancement, RevenusEtEndettement } from './Synthese.dossier';
import { UnEtatALaFois } from '../components/UnEtatALaFois';
import { phraseDuRevenu } from './Synthese.points';
import { ChoixDuRevenu, SaisieDuFoyer, SaisieDuProjet } from './Synthese.saisie';
import st from './Synthese.banque.module.css';

/** L'onglet « Projet » : ce que la banque lira, et tes saisies à côté. */
export function VueProjet({ s, d, telephone }: Vue) {
  const f = d.financement;
  const phrase = phraseDuRevenu(d);
  const p = d.projet;
  const invite = f !== null && f.projet === null && <p className={st.no}>Indique le prix du bien&nbsp;: le prêt, la mensualité et le taux d’endettement s’affichent.</p>;
  if (telephone) {
    return (
      <div className={st.colonne}>
        <section className={st.carte}><h2 className={st.grand}>Projet et financement</h2><Chiffres s={s} d={d} />{invite}</section>
        {/* L'ordre ne dépend pas du projet, et le départ ne se lit qu'à l'arrivée :
            « Modifier » se cachait dès le premier chiffre du prix tapé. */}
        <UnEtatALaFois libelle="Ton projet en détail" depart={f?.projet == null ? 'modifier' : undefined} etats={[
          ...(f?.projet == null ? [] : [{ id: 'cout', titre: 'Coût total', montant: <E v={f.projet.coutTotal} />, sous: 'plan de financement', contenu: <PlanDeFinancement d={d} /> }]),
          ...(f === null ? [] : [{
            id: 'revenu', titre: 'Revenu retenu', montant: <E v={f.revenu} />, sous: 'par mois, et endettement',
            contenu: <><RevenusEtEndettement s={s} d={d} />{phrase !== null && <p className={st.no}>{phrase}</p>}</>
          }]),
          { id: 'foyer', titre: 'Foyer', montant: p.epargne === null ? (p.aDeux ? 'À deux' : 'Seul') : <E v={p.epargne} />, sous: p.epargne === null ? 'emprunteurs, loyer, épargne' : 'd’épargne après l’apport', contenu: <Foyer d={d} /> },
          {
            id: 'modifier', titre: 'Modifier', sous: 'prix, apport, foyer, revenu retenu',
            contenu: (
              <div className={st.saisies}>
                <h3>Ton projet</h3><SaisieDuProjet p={p} s={s} />
                <h3>Ton foyer</h3><SaisieDuFoyer p={p} />
                <h3>Revenu de l’activité, par mois</h3><ChoixDuRevenu p={p} s={s} />
              </div>
            )
          }
        ]} />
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
