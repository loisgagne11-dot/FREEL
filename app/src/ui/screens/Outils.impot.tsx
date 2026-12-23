import { type ReactNode, useMemo, useState } from 'react';
import type { DateISO } from '../../domain/types';
import { baremeIR } from '../../domain/bareme/impot';
import { plafondMicro } from '../../domain/bareme/plafonds';
import { caAvantTrancheSuivante, detailImpotFoyer } from '../../domain/calculs/impotDuFoyer.detail';
import type { Faits } from '../../state/schema';
import { vlAu } from '../../state/selecteurs';
import { type ChampFoyer, revenuDeLAnnee, type SaisiesImpot, type Situation } from '../../state/selecteurs.simulateurs';
import { dateLongue } from '../format';
import { Escalier, placeAuDessus } from './Outils.escalier';
import { Euro, Ligne, LigneSaisie, nombre, pourcent, Titre, Total } from './Outils.pieces';
import s from './Outils.module.css';

/** Le site, pas l'adresse entière : deux URL de quatre-vingts caractères au milieu d'une phrase (contrôle du lot 30). */
export const sourceCourte = (source: string): string => source.replace(/https?:\/\/(?:www\.)?([^/\s]+)\S*/gu, '$1');

/**
 * L'impôt du foyer, d'après ce que l'année promet : à gauche ce qui le fait,
 * à droite comment il se forme.
 */
export function SimulateurImpot({ faits, annee, saisies, onSaisies, maintenant, telephone }: {
  readonly faits: Faits; readonly annee: number; readonly saisies: SaisiesImpot;
  readonly onSaisies: (s: SaisiesImpot) => void; readonly maintenant: Date; readonly telephone: boolean;
}) {
  const [ouvert, setOuvert] = useState(false);
  const base = useMemo(() => revenuDeLAnnee(faits, annee, {}, maintenant), [faits, annee, maintenant]);
  const r = useMemo(() => revenuDeLAnnee(faits, annee, saisies, maintenant), [faits, annee, saisies, maintenant]);
  const { entrees: e, mois: m, type } = r;
  const detail = detailImpotFoyer(e, m, type);
  const deBase = detailImpotFoyer(base.entrees, m, type);
  const modifie = Object.keys(saisies).length > 0;
  const passee = annee < maintenant.getFullYear();

  const texte = (cle: ChampFoyer, fait: number | null): string => saisies[cle] ?? (fait === null ? '' : nombre(Math.round(fait)));
  const saisir = (cle: ChampFoyer) => (t: string) => onSaisies({ ...saisies, [cle]: t });
  const champ = (cle: ChampFoyer, nom: string, fait: number | null, precision?: ReactNode) => (
    <LigneSaisie nom={nom} valeur={texte(cle, fait)} modifie={saisies[cle] !== undefined} onSaisie={saisir(cle)}
      {...(precision === undefined ? {} : { precision })} />
  );
  const minimum = e.impositionCommune === true ? 2 : 1;
  const pas = (d: number) => onSaisies({ ...saisies, parts: Math.max(minimum, e.parts + d) });
  const situation = e.impositionCommune === null ? 'situation à préciser' : e.impositionCommune ? 'en couple' : 'seul';
  const parts = nombre(e.parts);

  return (
    <section className={`${s.carte} ${s.calcul}`}>
      <div>
        <Titre info={<>
          Rempli avec tes données&nbsp;: ce que tu as encaissé{annee === maintenant.getFullYear() && <>, tes factures à recevoir et ton
          planning jusqu’au 31&nbsp;décembre</>}&nbsp;; ton foyer vient de Réglages › Foyer fiscal. Le montant encaissé, pas facturé. Change
          un montant pour essayer&nbsp;: rien n’est enregistré. Le PER se déduit dans la limite du plafond écrit sur ton avis d’impôt.
        </>}>{`Ton revenu de ${annee}`}</Titre>
        <div className={s.lignes}>
          {champ('ca', 'Chiffre d’affaires HT', base.ca,
            saisies.ca === undefined && r.caPrevu > 0 ? <>dont <Euro m={r.caPrevu} /> prévus</> : undefined)}
          {detail.statut !== 'refuse' && (
            <Ligne nom={`Abattement de ${pourcent(detail.valeur.tauxAbattement, 0)}`}><Euro m={detail.valeur.revenuActivite - e.ca} /></Ligne>
          )}
          {champ('autres', 'Autres revenus du foyer', base.foyer.autresRevenusFoyer, 'salaire, loyers')}
          {champ('per', 'Versements PER', base.foyer.versementPerDeductible)}
          {ouvert && <>
            {champ('pensions', 'Pensions versées', base.foyer.pensionsAlimentaires)}
            {champ('reductions', 'Réductions d’impôt', base.foyer.reductionsImpot)}
            {champ('credits', 'Crédits d’impôt', base.foyer.creditsImpot)}
            <div className={s.ligne}>
              <label className={s.nom} htmlFor="simulateur-situation">Situation</label>
              <select id="simulateur-situation" className={s.choix}
                value={e.impositionCommune === null ? '' : e.impositionCommune ? 'commune' : 'seul'}
                onChange={(ev) => {
                  const v = ev.target.value as Situation;
                  onSaisies({ ...saisies, situation: v, ...(v === 'commune' && e.parts < 2 ? { parts: 2 } : {}) });
                }}>
                <option value="">à préciser</option>
                <option value="seul">seul</option>
                <option value="commune">marié ou pacsé</option>
              </select>
            </div>
          </>}
          <Ligne nom="Parts" precision={situation}>
            <span className={`${s.pas} ${saisies.parts === undefined ? '' : s.modifie}`}>
              <button type="button" aria-label="Une demi-part de moins" disabled={e.parts <= minimum} onClick={() => pas(-0.5)}>−</button>
              <output aria-label="Parts du foyer">{parts}</output>
              <button type="button" aria-label="Une demi-part de plus" onClick={() => pas(0.5)}>+</button>
            </span>
          </Ligne>
          {detail.statut !== 'refuse' && <Ligne nom="Imposable" total><Euro m={detail.valeur.imposable} /></Ligne>}
        </div>
        <div className={s.liens}>
          <button type="button" className={s.lien} aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>
            {ouvert ? 'Moins de lignes' : 'Pensions, réductions, crédits, situation'}
          </button>
          {modifie && <button type="button" className={s.lien} onClick={() => onSaisies({})}>Revenir à tes données</button>}
        </div>
      </div>

      <div>
        <Titre info={<>
          L’escalier est posé sur ton revenu&nbsp;: plus une part est à droite, plus elle est taxée. Dans chaque marche, l’impôt, et le
          revenu qu’il frappe. Le taux moyen est l’impôt divisé par le revenu imposable. Avant la tranche du dessus, le chiffre
          d’affaires restant compte l’abattement. Les seuils d’une part sont multipliés par {parts}. C’est une estimation, pas une
          déclaration&nbsp;: en cas de doute, le simulateur d’impots.gouv.fr tranche.
        </>}>Dans les tranches</Titre>
        {detail.statut === 'refuse' && <p className={s.note} role="status">Barème indisponible. {detail.motif}</p>}
        {detail.statut !== 'refuse' && r.ca === null && e.autresRevenus === 0 && (
          <p className={s.note} role="status">Saisis un chiffre d’affaires pour voir l’impôt.</p>
        )}
        {detail.statut !== 'refuse' && (r.ca !== null || e.autresRevenus > 0) && (() => {
          const d = detail.valeur;
          const ecart = deBase.statut === 'refuse' ? 0 : d.impot - deBase.valeur.impot;
          const ajustements = [
            ['Quotient familial plafonné', d.quotientPlafonne], ['Décote', -d.decote],
            ['Réductions d’impôt', -d.reductions], ['Crédits d’impôt', -d.credits]
          ].filter((x): x is [string, number] => Math.abs(x[1] as number) >= 0.5).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
          return <>
            <div className={s.pose}>
              <Avant r={r} debut={faits.entreprise.debutActivite} passee={passee} dansLeVide={placeAuDessus(d, telephone)} />
              <Escalier d={d} telephone={telephone} />
            </div>
            {ajustements.map(([nom, montant]) => <Ligne key={nom} nom={nom}><Euro m={montant} signe /></Ligne>)}
            <Total nom={`Impôt du foyer ${annee}`} montant={d.impot}>
              {d.tauxMoyen !== null && <small className={s.fort}>taux moyen <b>{pourcent(d.tauxMoyen)}</b></small>}
              {modifie && Math.abs(ecart) >= 0.5
                ? <small className={ecart < 0 ? s.mieux : ''}><Euro m={ecart} signe /> par rapport à tes données</small>
                : Math.abs(d.impotActivite - d.impot) >= 1 && <small>dont <Euro m={d.impotActivite} /> dus à ton activité</small>}
              {detail.statut === 'hypothese' && <small>barème {detail.depuis.slice(0, 4)}, le dernier publié</small>}
            </Total>
          </>;
        })()}
        {r.manquants.length > 0 && (
          <p className={s.note} role="status">
            {r.foyer.partsFiscales === null && r.foyer.autresRevenusFoyer === null
              ? <>Pour une personne seule, sans autre revenu&nbsp;: ton foyer n’est pas renseigné.</>
              : <>Compté à zéro, faute de le savoir&nbsp;: {r.manquants.join(', ')}.</>}
            {' '}<a className={s.lien} href="#/reglages/impot">Le renseigner</a>
          </p>
        )}
        {detail.statut !== 'refuse' && detail.valeur.situationDecisive && (
          <p className={s.note} role="status">Seul ou en couple, le montant change&nbsp;: le plus élevé est retenu.</p>
        )}
        {vlAu(faits, m) && (
          <p className={s.note}>Tu es au versement libératoire en {annee}&nbsp;: voici ce que tu paierais sans lui.</p>
        )}
        <Seuils annee={annee} mois={m} />
      </div>
    </section>
  );
}

/** « Encore 129 644 € de CA avant la tranche à 41 % », et le plafond du micro s'il arrive avant. */
function Avant({ r, debut, passee, dansLeVide }: {
  readonly debut: DateISO | null;
  readonly r: ReturnType<typeof revenuDeLAnnee>; readonly passee: boolean; readonly dansLeVide: boolean;
}) {
  const avant = caAvantTrancheSuivante(r.entrees, r.mois, r.type);
  if (avant === null) return null;
  const plafond = plafondMicro(r.mois, r.type, debut);
  const reste = plafond.statut === 'refuse' ? Infinity : plafond.valeur - r.entrees.ca;
  return (
    <p className={`${s.avant} ${dansLeVide ? s.vide : ''}`}>
      {passee ? 'Il restait' : 'Encore'} <b><Euro m={avant.ca} /></b> de CA HT<br />avant la tranche à {pourcent(avant.taux, 0)}
      {plafond.statut !== 'refuse' && avant.ca > Math.max(0, reste) && (
        <small>le plafond du micro, <Euro m={plafond.valeur} /> HT,<br />
          {reste > 0 ? <>arrive avant&nbsp;: dans <Euro m={reste} /></> : <>est déjà dépassé</>}</small>
      )}
    </p>
  );
}

/** Les seuils d'une part, leur source et le jour où on l'a lue : ce que portait le tableau par tranche. */
function Seuils({ annee, mois }: { readonly annee: number; readonly mois: ReturnType<typeof revenuDeLAnnee>['mois'] }) {
  const b = baremeIR(mois);
  if (b.statut === 'refuse') return null;
  return (
    <details className={s.detail}>
      <summary>Seuils et source</summary>
      <table className={s.table}>
        <caption>Pour une part{b.statut === 'hypothese' ? `, barème ${b.depuis.slice(0, 4)}` : `, revenus ${annee}`}</caption>
        <thead><tr><th scope="col">À partir de</th><th scope="col">Taux</th></tr></thead>
        <tbody>{b.valeur.tranches.map((t) => (
          <tr key={t.seuil}><td><Euro m={t.seuil} /></td><td>{pourcent(t.taux, 0)}</td></tr>
        ))}</tbody>
      </table>
      <p className={s.source}>{sourceCourte(b.source)}, vérifié le {dateLongue(b.verifieLe)}.</p>
    </details>
  );
}
