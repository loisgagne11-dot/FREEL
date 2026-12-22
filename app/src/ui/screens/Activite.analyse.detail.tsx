import { Fragment, useMemo } from 'react';
import { useFaits } from '../../state/store';
import { dateDuJour } from '../../state/selecteurs';
import { type BeneficeNet, beneficeNetDeLaPeriode, resultatParMoisEntier, tauxDePrelevement } from '../../state/selecteurs.analyse';
import type { Periode } from '../../state/selecteurs.periode';
import { type DecompositionDeJournee, journeeFacturee, tauxLegalDuMois } from '../../state/selecteurs.analyse.besoin';
import {
  type LigneDeCotisations, cfeDeLAnnee, cotisationsMoisParMois, depensesParPoste, detailImpotEntre
} from '../../state/selecteurs.analyse.detail';
import type { Mois, Resolution } from '../../domain/types';
import { Montant } from '../components/Montant';
import { dateCourte, eur } from '../format';
import { deMois,
  deMoisAMois, finDuMois, jourEtMoisLong, lireLeTaux, moisSeul, pourcent, surUneJournee, taux
} from './Activite.analyse.lecture';
import st from './Activite.analyse.module.css';

/** Les parts de l'encaissé, et le détail d'une journée facturée. */
export type PartOuverte = 'benefice' | 'cotisations' | 'formation' | 'impot' | 'cfe' | 'depenses' | 'journee';

/**
 * Ce qui compose une part — « au clic sur un composant, je vois tous les
 * détails qui le composent » (décision 27). Dans un volet à droite au bureau,
 * un panneau qui monte du bas au téléphone (`Sheet`).
 *
 * Chaque détail retombe sur le montant de sa part : les sélecteurs le
 * garantissent, des tests le tiennent (`selecteurs.analyse.detail.test`).
 * Chargé au clic seulement — on n'en ouvre qu'un, parfois aucun.
 */
export function DetailDeLaPart(
  { part, periode, titre }: {
    readonly part: PartOuverte;
    readonly periode: Periode;
    /**
     * Au téléphone, le panneau qui monte du bas ne montre pas l'en-tête du
     * dialogue (sa poignée le ferme) : le nom de la part s'écrit alors dans
     * le contenu, comme la maquette. `null` au bureau, où l'en-tête le dit.
     */
    readonly titre: { readonly nom: string; readonly lab: string } | null;
  }
) {
  return (
    <>
      {titre !== null && (
        <div style={{ marginBottom: 8 }}>
          <p className={st.lab}>{titre.lab}</p>
          <p className={st.titreCarte} style={{ fontSize: 18, marginTop: 4 }} aria-hidden="true">{titre.nom}</p>
        </div>
      )}
      <Contenu part={part} periode={periode} />
    </>
  );
}

/*
 * Le volet lit le résultat de la MÊME période que le héros (lot 52 quater) :
 * un clic sur la part de juin qui ouvrirait l'année montrerait un autre
 * nombre que celui qu'on vient de toucher.
 */
function Contenu({ part, periode }: { readonly part: PartOuverte; readonly periode: Periode }) {
  const faits = useFaits((e) => e.faits);
  const b = useMemo(() => beneficeNetDeLaPeriode(faits, periode), [faits, periode]);
  if (part === 'journee') return <DetailJournee />;
  if (b.statut === 'refuse') return <p className={st.indication}>{b.motif}</p>;
  const annee = Number(b.valeur.au.slice(0, 4));
  const exercice = periode.pas === 'exercice';
  switch (part) {
    case 'benefice': return <DetailBenefice b={b.valeur} prelevement={tauxDePrelevement(b)} />;
    case 'cotisations': return <DetailCotisations b={b.valeur} annee={annee} exercice={exercice} />;
    case 'formation': return <DetailFormation b={b.valeur} />;
    case 'impot': return <DetailImpot b={b.valeur} />;
    case 'cfe': return <DetailCfe b={b.valeur} annee={annee} repartie={periode.pas === 'trimestre' || periode.pas === 'mois'} />;
    case 'depenses': return <DetailDepenses b={b.valeur} />;
  }
}

/** « 12,8 % de tes 22 720 € encaissés » */
function Part({ montant, b }: { readonly montant: number; readonly b: BeneficeNet }) {
  return (
    <>
      <p className={st.num}><Montant>{eur(montant)}</Montant></p>
      <p className={st.indication}>
        {b.composition.encaisse > 0 && <>{pourcent(montant / b.composition.encaisse)} de tes </>}
        <Montant>{eur(b.composition.encaisse)}</Montant> encaissés, {deMoisAMois(b.du, b.au)}.
      </p>
    </>
  );
}

/**
 * Le bénéfice se vérifie à la main, dans l'ordre comptable (décision 38) :
 * l'encaissé moins les charges de l'entreprise donne le bénéfice avant
 * impôt ; moins l'impôt sur le revenu, ce qui reste. L'impôt glissé entre la
 * CFP et la CFE, comme avant, en faisait une charge de l'entreprise — et le
 * total n'avait qu'un nom pour deux mesures.
 */
function DetailBenefice({ b, prelevement }: { readonly b: BeneficeNet; readonly prelevement: Resolution<number> }) {
  const c = b.composition;
  const faits = useFaits((e) => e.faits);
  const aujourdhui = dateDuJour();
  /* Le « par mois » du héros, sur les mois entiers (lot 78) : au 10 juin, le
     volet disait « 3 013 € par mois, sur 6 mois » — juin entamé compté — à
     côté des 3 025 € du héros sur cinq mois. Une période close garde ses mois. */
  const entiers = useMemo(
    () => (b.au === aujourdhui.slice(0, 7) ? resultatParMoisEntier(faits, b.du, new Date()) : null),
    [faits, b.du, b.au, aujourdhui]
  );
  const charges: readonly (readonly [string, number])[] = [
    ['Cotisations sociales', c.cotisations], ['CFP', c.formation], ['CFE', c.cfe], ['Dépenses', c.depenses]
  ];
  return (
    <div className={st.detail}>
      <Part montant={c.benefice} b={b} />
      <dl className={st.equation}>
        <div><dt>Encaissé hors taxes</dt><dd><Montant>{eur(c.encaisse)}</Montant></dd></div>
        {charges.map(([nom, v]) => (
          <div key={nom}><dt>− {nom}</dt><dd><Montant>{eur(v)}</Montant></dd></div>
        ))}
        <div className={st.sousTotal}><dt>= Bénéfice avant impôt</dt><dd><Montant>{eur(c.beneficeAvantImpot)}</Montant></dd></div>
        <div><dt>− Impôt sur le revenu</dt><dd>{c.impot === null ? 'non calculé' : <Montant>{eur(c.impot)}</Montant>}</dd></div>
        {c.impot !== null && (
          <div className={st.totalEquation}><dt>= Bénéfice après impôt</dt><dd><Montant>{eur(c.benefice)}</Montant></dd></div>
        )}
      </dl>
      <p className={st.indication}>
        {entiers === null
          ? <>Soit <Montant>{eur(c.benefice / b.mois)}</Montant> par mois {c.impot === null ? 'avant' : 'après'} impôt, sur {b.mois} mois.</>
          : entiers.statut === 'refuse'
            ? null
            : <>Soit <Montant>{eur(entiers.valeur.parMois)}</Montant> par mois {c.impot === null ? 'avant' : 'après'} impôt, sur{' '}
              {entiers.valeur.benefice.mois === 1 ? 'le mois entier' : `les ${entiers.valeur.benefice.mois} mois entiers`}
              {' '}({deMoisAMois(entiers.valeur.benefice.du, entiers.valeur.benefice.au)}).</>}
        {prelevement.statut !== 'refuse' && <>{' '}{pourcent(prelevement.valeur)} de l’encaissé part en cotisations, CFP, CFE{c.impot === null ? '' : ' et impôt'}.</>}
        {' '}Compté à l’encaissement. Pas ton revenu imposable&nbsp;: celui-là retire un abattement forfaitaire
        au lieu de tes vraies charges.
      </p>
    </div>
  );
}

/**
 * Le taux légal de chaque mois, sur ce qui a été encaissé ce mois-là — puis
 * les mois à venir, au leur : la fin de l'ACRE se voit avant de coûter.
 */
function DetailCotisations(
  { b, annee, exercice }: { readonly b: BeneficeNet; readonly annee: number; readonly exercice: boolean }
) {
  const faits = useFaits((e) => e.faits);
  const c = useMemo(
    () => cotisationsMoisParMois(faits, annee, new Date(), exercice ? null : { du: b.du, au: b.au }),
    [faits, annee, exercice, b.du, b.au]
  );
  const aujourdhui = dateDuJour();
  const constates = c.lignes.filter((l) => l.nature === 'constate');
  const attendus = regrouper(c.lignes.filter((l) => l.nature === 'attendu'));
  const debut = faits.entreprise.debutActivite;
  const tauxApres = c.lignes.find((l) => c.finAcre !== null && l.mois > c.finAcre)?.taux ?? null;
  const tauxAvant = c.lignes.find((l) => c.finAcre !== null && l.mois <= c.finAcre)?.taux ?? null;
  const periodicite = faits.entreprise.urssafPeriodicite === 'mensuel' ? 'chaque mois' : 'chaque trimestre';
  const ligne = (l: LigneDeCotisations, nom: string, prevu: boolean) => (
    <tr key={`${l.nature}-${l.mois}-${nom}`} className={prevu ? st.prevu : undefined}>
      <th scope="row">{nom}</th>
      <td className={`${st.d} ${st.m}`}>{l.encaisse === 0 ? <span className={st.vide}>—</span> : <Montant>{prevu ? '≈ ' : ''}{eur(l.encaisse)}</Montant>}</td>
      <td className={`${st.d} ${st.m}`}>{l.taux === null ? '—' : taux(l.taux)}</td>
      <td className={`${st.d} ${st.m}`}>{l.encaisse === 0 ? <span className={st.vide}>—</span> : <Montant>{prevu ? '≈ ' : ''}{eur(l.cotisations)}</Montant>}</td>
    </tr>
  );
  return (
    <div className={st.detail}>
      <p className={st.num}><Montant>{eur(b.composition.cotisations)}</Montant></p>
      <p className={st.indication}>
        {b.composition.encaisse > 0 && <>{pourcent(b.composition.cotisations / b.composition.encaisse)} de tes{' '}
          <Montant>{eur(b.composition.encaisse)}</Montant> encaissés&nbsp;: </>}
        le taux légal de chaque mois, sur ce que tu as encaissé ce mois-là.
      </p>
      <div className={st.defile}>
        <table className={`${st.tableau} ${st.serre}`}>
          <thead><tr><th scope="col">Mois</th><th scope="col" className={st.d}>Encaissé</th>
            <th scope="col" className={st.d}>Taux</th><th scope="col" className={st.d}>Cotisations</th></tr></thead>
          <tbody>
            {constates.map((l) => ligne(l, `${moisSeul(l.mois)}${l.mois === aujourdhui.slice(0, 7) ? ', en cours' : ''}`, false))}
            {attendus.length > 0 && <tr className={st.separation}><td colSpan={4}>À venir, au taux de chaque mois</td></tr>}
            {attendus.map(({ l, au }) => (
              <Fragment key={`a-${l.mois}`}>
                {ligne(l, au === l.mois
                  ? (l.mois === aujourdhui.slice(0, 7) ? `${moisSeul(l.mois)}, attendu` : moisSeul(l.mois))
                  : `${moisSeul(l.mois)} à ${moisSeul(au)}`, true)}
                {c.finAcre !== null && c.finAcre >= l.mois && c.finAcre <= au && (
                  <tr className={st.finAcre}>
                    <td colSpan={4}>◇ {finDuMois(c.finAcre, aujourdhui)}&nbsp;: fin de l’ACRE</td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {c.finAcre !== null && tauxApres !== null && tauxAvant !== null && debut !== null && (
        <p className={st.indication}>
          {taux(tauxApres)} est le taux de ton activité, hors ACRE. L’ACRE le réduit jusqu’au dernier mois que lui
          donne ton début d’activité, le {jourEtMoisLong(debut, aujourdhui)}&nbsp;: {taux(tauxAvant)} jusqu’au{' '}
          {finDuMois(c.finAcre, aujourdhui)}, {taux(tauxApres)} ensuite.
        </p>
      )}
      <div className={st.pied}>
        <p className={st.indication}>Déclarées {periodicite}, à l’URSSAF, avec la CFP.</p>
        <a className={st.plus} href="#/obligations">Voir dans Obligations</a>
      </div>
    </div>
  );
}

/** Les mois vides consécutifs au même taux se lisent en une ligne : « octobre à décembre ». */
function regrouper(lignes: readonly LigneDeCotisations[]): readonly { readonly l: LigneDeCotisations; readonly au: Mois }[] {
  const groupes: { l: LigneDeCotisations; au: Mois }[] = [];
  for (const l of lignes) {
    const dernier = groupes[groupes.length - 1];
    if (dernier !== undefined && l.encaisse === 0 && dernier.l.encaisse === 0 && dernier.l.taux === l.taux) {
      dernier.au = l.mois;
    } else {
      groupes.push({ l, au: l.mois });
    }
  }
  return groupes;
}

function DetailFormation({ b }: { readonly b: BeneficeNet }) {
  const faits = useFaits((e) => e.faits);
  const t = tauxLegalDuMois(faits, b.au);
  return (
    <div className={st.detail}>
      <Part montant={b.composition.formation} b={b} />
      <p className={st.indication}>
        La CFP, contribution à la formation professionnelle{t.statut === 'refuse' ? '' : <> — {taux(t.valeur.formation)} de
        ce que tu encaisses</>} —, déclarée et payée à l’URSSAF avec tes cotisations. Elle te donne droit à des
        formations financées, à demander à ton fonds d’assurance formation.
      </p>
    </div>
  );
}

/** La méthode, et ce qu'elle engage : versement libératoire, barème au taux de l'année, ou rien de calculable. */
function DetailImpot({ b }: { readonly b: BeneficeNet }) {
  const faits = useFaits((e) => e.faits);
  const d = useMemo(() => detailImpotEntre(faits, b.du, b.au), [faits, b.du, b.au]);
  const impot = b.composition.impot;
  return (
    <div className={st.detail}>
      {impot === null
        ? <p className={st.num}>—</p>
        : <Part montant={impot} b={b} />}
      {d.liberatoire !== null && (
        <p className={st.indication}>
          <b>Versement libératoire</b>&nbsp;: <Montant>{eur(d.liberatoire.montant)}</Montant> sur{' '}
          <Montant>{eur(d.liberatoire.assiette)}</Montant> encaissés
          {d.liberatoire.assiette > 0 && <>, soit {taux(d.liberatoire.montant / d.liberatoire.assiette)}</>} — payé chaque
          {faits.entreprise.urssafPeriodicite === 'mensuel' ? ' mois' : ' trimestre'} avec tes cotisations. Ton impôt sur
          ce revenu est réglé&nbsp;: rien d’autre ne le rattrapera.
        </p>
      )}
      {d.bareme !== null && (d.bareme.taux.statut === 'refuse'
        ? (
          <p className={st.alerte}>
            ◇ <span><b>Avant impôt</b>&nbsp;: {d.bareme.taux.motif} Le bénéfice après impôt ne compte pas un impôt deviné — renseigne
              ton foyer dans Réglages › Foyer fiscal.</span>
          </p>
        )
        : (
          <p className={st.indication}>
            <b>Au barème</b>&nbsp;: l’impôt de ton foyer sur l’année projetée, au taux moyen de{' '}
            {taux(d.bareme.taux.valeur)}, appliqué à tes <Montant>{eur(d.bareme.assiette)}</Montant> encaissés, soit{' '}
            <Montant>{eur(d.bareme.assiette * d.bareme.taux.valeur)}</Montant>.
            {d.bareme.taux.statut === 'hypothese' && ' ◇ Estimé : un barème de l’année n’est pas encore publié, ou ton année se projette encore.'}
          </p>
        ))}
      <div className={st.pied}>
        <a className={st.plus} href="#/reglages/impot">Voir mon foyer fiscal</a>
      </div>
    </div>
  );
}

/** L'avis, ou pourquoi il n'y en a pas — exonérée ou pas encore arrivée, jamais un « 0 € » muet. */
function DetailCfe(
  { b, annee, repartie }: { readonly b: BeneficeNet; readonly annee: number; readonly repartie: boolean }
) {
  const faits = useFaits((e) => e.faits);
  const c = useMemo(() => cfeDeLAnnee(faits, annee), [faits, annee]);
  return (
    <div className={st.detail}>
      <p className={st.num}><Montant>{eur(b.composition.cfe)}</Montant></p>
      {repartie && c.avis.length > 0 && (
        <p className={st.indication}>
          ◇ <b>Répartie</b>&nbsp;: la part de la période, au prorata de ce que tu y as encaissé. L’avis, lui, est annuel.
        </p>
      )}
      {c.avis.length > 0
        ? (
          <ul className={st.lignes}>
            {c.avis.map((a) => (
              <li key={a.echeanceLe} className={st.li}>
                <span className={st.liNom}>Avis de CFE {annee}<small>{a.payee ? '● Payée' : '◇ À payer'} · échéance du {dateCourte(a.echeanceLe)}</small></span>
                <span className={st.liValeur}><Montant>{eur(a.montant)}</Montant></span>
              </li>
            ))}
          </ul>
        )
        : (
          <p className={st.indication}>
            {c.regime.type === 'exonere-creation' && <>Exonérée&nbsp;: {annee} est ton année de création.</>}
            {c.regime.type === 'sous-le-seuil-de-cotisation-minimum' && <>Pas de cotisation minimum&nbsp;: ton chiffre d’affaires de référence est sous le seuil.</>}
            {c.due && <>◇ Pas encore d’avis pour {annee}&nbsp;: il arrive en novembre, payable au{' '}
              {jourEtMoisLong(c.paiementLe, dateDuJour())}. Le bénéfice ne la compte pas tant qu’il n’est pas saisi
              {c.regime.type === 'base-reduite-moitie' && ' — et sa base sera réduite de moitié, ta première année d’imposition'}.</>}
          </p>
        )}
      <div className={st.pied}>
        <a className={st.plus} href="#/obligations">Voir dans Obligations</a>
      </div>
    </div>
  );
}

/** Ce que les dépenses ont coûté vraiment, par poste — la catégorie viendra au lot 39. */
function DetailDepenses({ b }: { readonly b: BeneficeNet }) {
  const faits = useFaits((e) => e.faits);
  const postes = useMemo(() => depensesParPoste(faits, b.du, b.au), [faits, b.du, b.au]);
  return (
    <div className={st.detail}>
      <p className={st.num}><Montant>{eur(b.composition.depenses)}</Montant></p>
      <p className={st.indication}>
        {b.composition.encaisse > 0 && <>{pourcent(b.composition.depenses / b.composition.encaisse)} de tes{' '}
          <Montant>{eur(b.composition.encaisse)}</Montant> encaissés. </>}
        {/* La règle des dépenses du glossaire (décision 38) : Achats compte le TTC
            payé, le bénéfice le coût réel — chacun le dit, sinon deux totaux
            différents pour les mêmes achats se lisent comme une erreur. */}
        À leur coût réel, {deMoisAMois(b.du, b.au)}&nbsp;: le TTC payé, moins la TVA que tu récupères. Regroupées par
        poste.
      </p>
      {postes.length === 0
        ? <p className={st.indication}>Aucune dépense payée sur la période.</p>
        : (
          <ul className={st.lignes}>
            {postes.map((p) => (
              <li key={p.cle} className={st.li}>
                <span className={st.liNom}>{p.libelle}
                  <small>
                    {p.fournisseur !== '' && <>{p.fournisseur} · </>}
                    {p.chaqueMoisDepuis !== null ? `chaque mois depuis ${moisSeul(p.chaqueMoisDepuis)}` : jourEtMoisLong(p.dernier, dateDuJour())}
                    {p.unitaire !== null && !p.tvaDueComprise && <>, {p.nombre} × <Montant>{eur(p.unitaire)}</Montant></>}
                    {p.tvaDueComprise && ' · achat hors de France, la TVA que tu dois comprise'}
                    {p.sansJustificatif > 0 && <> · <span style={{ color: 'var(--chip-warn)', fontWeight: 600 }}>◇ sans justificatif</span></>}
                  </small>
                </span>
                <span className={st.liValeur}><Montant>{eur(p.total)}</Montant></span>
              </li>
            ))}
          </ul>
        )}
      <p className={st.indication}>
        Les dépenses n’ont pas encore de catégorie&nbsp;: elles se regroupent par poste, le même libellé chez le même
        fournisseur, et « chaque mois » se lit sur les faits, comme dans Achats.
      </p>
      <div className={st.pied}>
        <a className={st.plus} href="#/achats">Voir dans Achats</a>
      </div>
    </div>
  );
}

/** Une journée, euro par euro : au taux du mois qui vient, puis à celui qui suit quand il change. */
function DetailJournee() {
  const faits = useFaits((e) => e.faits);
  const r = useMemo(() => journeeFacturee(faits), [faits]);
  const aujourdhui = dateDuJour();
  if (r.statut === 'refuse') return <p className={st.indication}>{r.motif}</p>;
  const j = r.valeur;
  /* L'ordre de l'équation du bénéfice (décision 38) : les charges, le bénéfice
     avant impôt, puis l'impôt sur le revenu et ce qui reste. */
  const colonne = (d: DecompositionDeJournee) => [
    d.tjm, -d.cotisations, -d.formation, -d.cfe, -d.depenses, d.avantImpot, d.impot === null ? null : -d.impot, d.reste
  ];
  const noms = [
    'Ta journée, hors taxes', '− Cotisations', '− CFP', '− CFE', '− Dépenses', '= Bénéfice avant impôt',
    '− Impôt sur le revenu', '= Bénéfice après impôt'
  ];
  const AVANT = 5;
  return (
    <div className={st.detail}>
      {j.missions.map((m) => (
        <div key={m.missionId}>
          <h3 className={st.titreCarte} style={{ marginTop: 8 }}>{m.libelle}</h3>
          <div className={st.defile}>
            <table className={`${st.tableau} ${st.serre}`}>
              <thead><tr><th scope="col"><span className={st.horsEcran}>Ligne</span></th>
                <th scope="col" className={st.d}>{moisSeul(m.maintenant.mois)}</th>
                {m.ensuite !== null && <th scope="col" className={st.d}>dès {moisSeul(m.ensuite.mois)}</th>}</tr></thead>
              <tbody>
                {noms.map((nom, i) => {
                  const a = colonne(m.maintenant)[i];
                  const e = m.ensuite === null ? undefined : colonne(m.ensuite)[i];
                  const cellule = (v: number | null | undefined) => (v === null ? 'non calculé' : v === undefined ? null
                    : <Montant>{eur(Math.abs(v))}</Montant>);
                  // Le vert pour ce qui reste ; le bénéfice avant impôt en gras, sans lui.
                  const classe = i === noms.length - 1 ? st.reste : i === AVANT ? st.sousTotal : '';
                  return (
                    <tr key={nom}>
                      <th scope="row" className={classe || undefined}>{nom}</th>
                      <td className={`${st.d} ${st.m} ${classe}`}>{cellule(a)}</td>
                      {m.ensuite !== null && <td className={`${st.d} ${st.m} ${classe}`}>{cellule(e)}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      <p className={st.indication}>
        Au taux légal {deMois(moisSeul(j.taux.mois))}&nbsp;: {lireLeTaux(j.taux)}.
        {j.tauxEnsuite !== null && <> Dès {moisSeul(j.tauxEnsuite.mois)}&nbsp;: {lireLeTaux(j.tauxEnsuite)}.</>}
        {' '}Les dépenses d’un mois ordinaire — <Montant>{eur(j.depenses)}</Montant> sur {j.journees.toLocaleString('fr-FR')}{' '}
        journées facturées, les douze derniers mois entiers — font <Montant>{eur(j.depensesParJour)}</Montant> par journée.
        {j.cfeSansAvis && <> La CFE {aujourdhui.slice(0, 4)} n’y est pas encore, faute d’avis.</>}
      </p>
      {j.missions[0] !== undefined && <p className={st.indication}><Montant>{surUneJournee(j.missions[0].maintenant)}</Montant></p>}
    </div>
  );
}
