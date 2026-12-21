import { useMemo } from 'react';
import { type PartDeFacture, facturesRecuesDuMois } from '../../state/selecteurs.factureRecue';
import { useFaits } from '../../state/store';
import { BarreRepartition } from '../components/BarreRepartition';
import { FoyerAIncompleter } from '../components/FoyerAIncompleter';
import { Montant } from '../components/Montant';
import { dateLongue, eur, moisLong } from '../format';
import { Chiffre } from './Pilote.heros';
import st from './Pilote.factureRecue.module.css';

/**
 * « À toi sur la facture reçue » (décision 41, planche `mouvements.html`, 3).
 *
 * À côté de « Te verser, ce mois-ci » : le héros lit tout le compte, celle-ci la
 * seule facture arrivée. Ni les dépenses du mois ni ce que tu t'es déjà versé
 * n'en sont retirés — « ce n'est pas la balance du mois » (propriétaire). Si le
 * compte ne suit pas, la carte le dit à côté, sans changer le chiffre.
 */
export function CarteFactureRecue() {
  const faits = useFaits((e) => e.faits);
  const f = useMemo(() => facturesRecuesDuMois(faits), [faits]);
  const plusieurs = f.factures.length > 1;
  const seule = plusieurs ? undefined : f.factures[0];
  return (
    <section className={st.carte} aria-labelledby="facture-recue">
      <h2 id="facture-recue" className={st.etiquette}>
        {plusieurs ? 'À toi sur les factures reçues' : 'À toi sur la facture reçue'}
      </h2>
      {f.factures.length === 0 ? (
        <p className={st.note}>Aucune facture reçue en {moisLong(f.mois).toLowerCase()}. Dès qu’un client te règle, ta part s’affiche ici.</p>
      ) : (
        <>
          <div className={st.corps}>
            <div>
              <p className={st.chiffre}>
                {f.aToi !== null
                  ? <Montant><Chiffre texte={eur(f.aToi)} /></Montant>
                  : f.foyerIncomplet !== null && <FoyerAIncompleter manquants={f.foyerIncomplet} />}
              </p>
              {seule !== undefined && <p className={st.note}>{nomDe(seule)}</p>}
              {f.aToi !== null && <p className={st.note}><Couverture aToi={f.aToi} disponible={f.disponible} versable={f.versable} /></p>}
            </div>
            <div>
              {seule !== undefined
                ? <Equation facture={seule} />
                : f.factures.map((x) => (
                  <details key={x.id} className={st.repli}>
                    <summary>
                      <span>{nomDe(x)}</span>
                      <b>{x.aToi === null ? '◇' : <Montant>{eur(x.aToi)}</Montant>}</b>
                    </summary>
                    <Equation facture={x} />
                  </details>
                ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

const nomDe = (x: PartDeFacture): string =>
  `${x.clientNom}${x.numero === '' ? '' : `, ${x.numero}`}, reçue le ${dateLongue(x.recueLe)}`;

function Equation({ facture: x }: { readonly facture: PartDeFacture }) {
  return (
    <>
      {/* La barre découpe le reçu : une part négative ne s'y dessine pas. */}
      {x.impot !== null && x.aToi !== null && x.aToi >= 0 && (
        <BarreRepartition
          libelle={`${nomDe(x)} : ta part, l’URSSAF, la TVA, l’impôt`}
          parts={[
            { cle: 'toi', montant: x.aToi, teinte: 'vert' },
            { cle: 'urssaf', montant: x.urssaf, teinte: 'urssaf' },
            { cle: 'tva', montant: x.tva, teinte: 'tva' },
            { cle: 'impot', montant: x.impot, teinte: 'impot' }
          ]}
        />
      )}
      <dl className={st.equation}>
        <Ligne nom="Reçu sur le compte" montant={x.recu} />
        <Ligne nom="TVA due" montant={-x.tva} teinte="var(--c-tva)" />
        <Ligne nom="URSSAF et CFP" montant={-x.urssaf} teinte="var(--c-urssaf)" />
        <Ligne nom="Impôt sur le revenu, ce que cette facture ajoute" montant={x.impot === null ? null : -x.impot} teinte="var(--c-impot)" />
        <Ligne nom="À toi" montant={x.aToi} teinte="var(--green)" total />
      </dl>
    </>
  );
}

function Ligne({ nom, montant, teinte, total = false }: {
  readonly nom: string;
  /** `null` : ne se calcule pas. Jamais zéro (invariant 3). */
  readonly montant: number | null;
  readonly teinte?: string;
  readonly total?: boolean;
}) {
  return (
    <div className={total ? st.total : undefined}>
      <dt>{teinte !== undefined && <i className={st.pastille} style={{ background: teinte }} aria-hidden="true" />}<span>{nom}</span></dt>
      <dd>{montant === null ? '◇ non calculé' : <Montant>{eur(montant === 0 ? 0 : montant)}</Montant>}</dd>
    </div>
  );
}

/**
 * Le compte suit-il ? Le disponible, pas le solde : 8 640 € sur le compte ne
 * couvrent rien si 9 000 € y sont dus.
 */
function Couverture({ aToi, disponible, versable }: {
  readonly aToi: number; readonly disponible: number; readonly versable: number;
}) {
  if (versable >= aToi) return <>Ton compte le couvre.</>;
  // Dire « il le couvre » tout court inviterait à entamer le plancher sans le savoir.
  if (disponible >= aToi) return <>Ton compte le couvre, mais en entamant ta trésorerie de sécurité.</>;
  return (
    <>
      Ton compte n’en couvre que <Montant>{eur(Math.max(0, disponible))}</Montant> aujourd’hui&nbsp;: le reste est
      déjà sorti, ou déjà dû ailleurs.
    </>
  );
}
