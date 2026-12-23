import { useMemo, useState } from 'react';
import { anneesReportables } from '../../domain/calculs/plafondPer';
import { type Euros, euros } from '../../domain/types';
import { definirFoyerFiscal, definirPlafondPer } from '../../state/ecritures.foyer';
import { moisCourant, vlAu } from '../../state/selecteurs';
import { foyerSaisi } from '../../state/selecteurs.foyer';
import { type PerDeLAnnee, effetDuVersement, perDeLAnnee } from '../../state/selecteurs.per';
import { useFaits } from '../../state/store';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import { Ligne, SousTitre, TitreSection } from './Config.ligne';
import styles from './Config.module.css';
import p from './Config.per.module.css';

/**
 * Réglages › PER (planche `per-foyer-doublons.html`, 1 et 2) : ce que tu peux
 * encore verser en le déduisant, puis les quatre montants de l'avis dont il vient.
 *
 * L'écran demandait seulement « versé sur un PER », sous un « dans la limite du
 * plafond de ton avis » que rien ne vérifiait : on pouvait en déduire trop, et
 * surtout ne pas savoir qu'un reste de trois ans se perdait au 31 décembre.
 */
export function Per() {
  const faits = useFaits((e) => e.faits);
  const m = moisCourant();
  const annee = Number(m.slice(0, 4));
  const per = useMemo(() => perDeLAnnee(faits), [faits]);
  const saisi = faits.plafondsPer?.find((x) => x.annee === annee);
  const verse = foyerSaisi(faits, annee).versementPerDeductible;
  const reste = (a: number): Euros | null => saisi?.nonUtilises.find((n) => n.annee === a)?.montant ?? null;
  const lire = (v: string): Euros | null => (v === '' ? null : euros(Math.max(0, Number(v) || 0)));

  const champ = (id: string, libelle: string, v: Euros | null, ecrire: (n: Euros | null) => void, aide?: string) => (
    <Ligne key={id} id={id} libelle={libelle} chiffre valeur={v === null ? null : <Montant>{eur(v)}</Montant>} vide="à recopier"
      {...(aide === undefined ? {} : { aide })}>
      <input aria-label={libelle} type="number" inputMode="decimal" step="1" min="0" placeholder="À saisir" value={v ?? ''}
        onChange={(e) => ecrire(lire(e.target.value))} />
    </Ligne>
  );

  return (
    <>
      {per !== null && <Resultat per={per} vl={vlAu(faits, m)} />}
      <section className={styles.carte}>
        <TitreSection titre={`Ton plafond ${annee}`} info={<>
          Rubrique «&nbsp;Plafond épargne retraite&nbsp;» de ton avis d’impôt sur les revenus de {annee - 1}. Un versement sert
          d’abord le plafond de l’année, puis le reste le plus ancien. Un reste se garde trois ans, et cinq ans à partir de
          celui de 2026. En couple, les deux plafonds peuvent se mettre en commun&nbsp;: ici, c’est le tien.
        </>} />
        <p className={styles.aide}>Sur ton avis d’impôt des revenus {annee - 1}, à la fin.</p>
        {anneesReportables(annee).map((a) => champ(`reste-${a}`, `Non utilisé de ${a}`, reste(a), (n) => definirPlafondPer({
          annee, deLAnnee: saisi?.deLAnnee ?? null,
          nonUtilises: [...(saisi?.nonUtilises ?? []).filter((x) => x.annee !== a), ...(n === null ? [] : [{ annee: a, montant: n }])]
            .sort((x, y) => x.annee - y.annee)
        })))}
        {champ('de-l-annee', `Calculé sur tes revenus de ${annee - 1}`, saisi?.deLAnnee ?? null,
          (n) => definirPlafondPer({ annee, deLAnnee: n, nonUtilises: saisi?.nonUtilises ?? [] }))}
        {saisi !== undefined && saisi.deLAnnee !== null && per !== null && (
          <p className={p.total}><span>Total<small>doit être celui de l’avis</small></span><b><Montant>{eur(per.etat.total)}</Montant></b></p>
        )}
        <SousTitre>Tes versements</SousTitre>
        {champ('verse', `Déjà versé en ${annee}`, verse, (n) => definirFoyerFiscal(annee, { versementPerDeductible: n }),
          'Le même montant que dans Foyer fiscal ; 0 si aucun.')}
      </section>
    </>
  );
}

function Resultat({ per, vl }: { readonly per: PerDeLAnnee; readonly vl: boolean }) {
  const { annee, etat, plafond, suivant } = per;
  const { perdu } = etat;
  return (
    <>
      <section className={styles.carte} aria-labelledby="per-encore">
        <h2 id="per-encore" className={p.titre}>Encore déductible en {annee}</h2>
        <p className={p.grand}><Montant>{eur(etat.encore)}</Montant></p>
        <p className={p.sous}>
          sur <Montant>{eur(etat.total)}</Montant>, <Montant>{eur(etat.verse)}</Montant> déjà versés
          {plafond.estime && <><br />◇ estimé d’après l’an passé, en attendant ton avis d’août</>}
        </p>
        {etat.total > 0 && (
          <div className={p.barre} aria-hidden="true"><i style={{ width: `${Math.min(100, (100 * etat.verse) / etat.total)}%` }} /></div>
        )}
        {etat.depasse > 0 && (
          <p className={p.alerte}><b><Montant>{eur(etat.depasse)}</Montant> au-dessus du plafond</b>Cette part ne se déduit pas cette année.</p>
        )}
        {perdu !== null && (
          <p className={p.alerte}>
            <b><Montant>{eur(perdu.montant)}</Montant> de {perdu.annee} se perdent le 31 décembre</b>
            Pour les utiliser, verse <Montant>{eur(perdu.aVerser)}</Montant> d’ici là
            {perdu.aVerser > perdu.montant && <>&nbsp;: le plafond de l’année sert d’abord</>}.
          </p>
        )}
      </section>
      {etat.encore > 0 && <SiTuVerses key={perdu?.aVerser ?? etat.encore} depart={perdu?.aVerser ?? etat.encore} encore={etat.encore} vl={vl} />}
      {suivant !== null && (
        <section className={styles.carte}>
          <dl className={p.lignes}>
            <div><dt>Nouveau plafond en {annee + 1}<small>10 % de ton revenu imposable {annee}, avec un minimum légal ; reportable {annee >= 2025 ? 'cinq' : 'trois'} ans</small></dt>
              <dd>≈ <Montant>{eur(suivant)}</Montant></dd></div>
          </dl>
        </section>
      )}
    </>
  );
}

function SiTuVerses({ depart, encore, vl }: { readonly depart: Euros; readonly encore: Euros; readonly vl: boolean }) {
  const faits = useFaits((e) => e.faits);
  const [saisie, setSaisie] = useState(String(Math.round(depart)));
  const montant = euros(Math.max(0, Number(saisie) || 0));
  const effet = useMemo(() => effetDuVersement(faits, montant), [faits, montant]);
  return (
    <section className={styles.carte}>
      <label className={p.verse}><span>Si tu verses</span>
        <input type="number" inputMode="decimal" min="0" step="100" value={saisie} onChange={(e) => setSaisie(e.target.value)} />
        <span aria-hidden="true">€</span></label>
      {montant > encore && <p className={p.alerte}>Au-dessus de <Montant>{eur(encore)}</Montant>, le versement ne se déduit plus cette année.</p>}
      <dl className={p.lignes}>
        <div>
          <dt>Impôt en moins<small>{vl
            ? 'sous versement libératoire, seulement sur tes autres revenus'
            : effet.impotEnMoins === null ? 'complète ton foyer fiscal pour le savoir'
              : `ta tranche est à ${Math.round((effet.tranche ?? 0) * 100)} %`}</small></dt>
          <dd className={p.vert}>{effet.impotEnMoins === null ? '–' : <>≈ <Montant>{eur(effet.impotEnMoins)}</Montant></>}</dd>
        </div>
        <div>
          <dt>Trésorerie nette après<small>argent bloqué jusqu’à la retraite, sauf exceptions, puis imposé</small></dt>
          <dd className={effet.tresorerieApres < 0 ? p.rouge : undefined}><Montant>{eur(effet.tresorerieApres)}</Montant></dd>
        </div>
      </dl>
    </section>
  );
}
