import { useMemo, useState } from 'react';
import { useFaits } from '../../state/store';
import { dateDuJour, regimeTvaDeRecette } from '../../state/selecteurs';
import { origineDuPassage } from '../../state/selecteurs.passageTva';
import { fixerTvaACharge, renseignerTvaPortee } from '../../state/ecritures.tvaACharge';
import { TAUX_TVA_NORMAL } from '../../domain/bareme/tva';
import { partsDe } from '../../domain/calculs/tvaEnDedans';
import type { Recette } from '../../state/schema';
import { Montant } from './Montant';
import { dateCourte, eur, eurExact, moisLong } from '../format';
import { TvaNonDue } from './Facturier.tvaNonDue';
import { Info } from './Info';
import styles from './Facturier.module.css';
import t from './Facturier.tva.module.css';

/**
 * « Payée sans TVA » : était-elle due ? (lot 107, planche `tva-due-ou-pas`,
 * validée le 23/12)
 *
 * Le panneau s'ouvrait sur « Payer la TVA moi-même » : il affirmait la dette,
 * sans dire d'où venait la date du passage ni que le mois du travail était
 * deviné. Il montre d'abord ce qui permet de trancher, puis pose la question.
 *
 * Une facture pas encore payée n'a qu'une réponse ici, « elle n'est pas due » :
 * due, elle se refait avant que le client paie.
 *
 * Chargé à la demande : il emporte les écritures, que la liste des factures
 * n'a pas à charger pour s'afficher.
 */
export function PanneauTvaACharge(
  { recette: r, onFini }: { readonly recette: Recette; readonly onFini: (message: string | null) => void }
) {
  const faits = useFaits((e) => e.faits);
  const payee = r.encaisseeLe !== null;
  const [etape, setEtape] = useState<'question' | 'non_due' | 'a_charge'>(payee ? 'question' : 'non_due');
  const [refus, setRefus] = useState<string | null>(null);
  const origine = useMemo(() => origineDuPassage(faits), [faits]);
  const lu = regimeTvaDeRecette(faits, r);
  const taux = TAUX_TVA_NORMAL.taux;
  const p = partsDe({ montant: r.montant, tvaEnDedans: { taux, le: dateDuJour() } });
  const ttc = r.montant + Math.round(r.montant * taux * 100) / 100;
  const f = origine?.franchissement ?? null;
  const passage = origine?.option != null ? moisLong(origine.option).toLowerCase() : dateCourte(f?.due ?? null);

  /* L'autre « oui » : la facture portait sa TVA, FREEL l'avait perdue. */
  function renseigner(): void {
    const motif = renseignerTvaPortee(r.id);
    if (motif !== null) { setRefus(motif); return; }
    onFini(`TVA notée sur la facture ${r.numero || 'sans numéro'}.`);
  }

  if (etape === 'non_due') return <TvaNonDue recette={r} passage={passage} onFini={onFini} onRetour={payee ? () => setEtape('question') : null} />;
  if (etape === 'a_charge') return <TvaACharge recette={r} onFini={onFini} onRetour={() => setEtape('question')} />;
  return (
    <div className={styles.panneau}>
      <p className={styles.aide}>
        Facture {r.numero || 'sans numéro'}, {r.clientNom || 'client non renseigné'}<br />
        Payée <Montant>{eurExact(r.montant)}</Montant> le {dateCourte(r.encaisseeLe)}, {r.tvaCollectee == null ? 'TVA pas notée' : 'sans TVA'}
      </p>
      <dl className={t.faits} aria-label="Pourquoi la question se pose">
        <div>
          <dt>Passage à la TVA</dt>
          <dd className={t.date}><a href="#/reglages/tva/passage">D’où vient cette date</a>{passage}</dd>
        </div>
        {origine?.option != null && <div><dt>Ce qui l’a fixé</dt><dd>ton option</dd></div>}
        {origine?.option == null && f !== null && (
          <>
            <div>
              <dt>{f.seuil === 'majore' ? 'CA encaissé ce jour-là' : `CA encaissé au ${dateCourte(f.le)}`}</dt>
              <dd><Montant>{eur(f.cumul)}</Montant> HT</dd>
            </div>
            <div>
              <dt>Seuil {f.seuil === 'majore' ? 'majoré' : 'de base'} dépassé</dt>
              <dd><Montant>{eur(f.seuil === 'majore' ? f.seuils.majore : f.seuils.franchise)}</Montant> HT</dd>
            </div>
          </>
        )}
        <div>
          <dt>Mois du travail{!lu.moisDit && <small>pas noté : pris à l’émission</small>}</dt>
          <dd className={lu.moisDit ? undefined : t.devine}>{moisLong(lu.mois).toLowerCase()}{lu.moisDit ? '' : '\u00a0?'}</dd>
        </div>
      </dl>
      <h3 className={t.titre}>La TVA était-elle due&nbsp;?</h3>
      <button type="button" className={t.choix} onClick={() => setEtape('non_due')}>
        <b>Non, elle n’était pas due</b><span>Travail d’avant le passage, client étranger, activité exonérée</span>
      </button>
      <button type="button" className={t.choix} onClick={() => setEtape('a_charge')}>
        <b>Oui, je la paie moi-même</b>
        <span><Montant>{eurExact(p.tva ?? 0)}</Montant> de TVA pris dans ce que tu as reçu, il reste <Montant>{eurExact(p.ht)}</Montant>&nbsp;HT</span>
      </button>
      {/* TVA inconnue, et non à zéro : la facture en portait peut-être une. */}
      {r.tvaCollectee == null && (
        <button type="button" className={t.choix} onClick={renseigner}>
          <b>Oui, le client l’a payée</b><span>Il a viré <Montant>{eurExact(ttc)}</Montant> TTC</span>
        </button>
      )}
      {refus !== null && <p className={styles.refus} role="alert">{refus}</p>}
    </div>
  );
}

/**
 * Le panneau du geste « TVA à ta charge » (lot 69 bis), d'après la planche
 * `docs/design/direction/tva-a-ta-charge.html`, validée le 11/12 : le calcul en
 * trois lignes, ce que le geste change, et le bandeau URSSAF quand le mois
 * d'encaissement est déjà déclaré.
 */
function TvaACharge(
  { recette: r, onFini, onRetour }: {
    readonly recette: Recette; readonly onFini: (message: string | null) => void; readonly onRetour: () => void;
  }
) {
  const faits = useFaits((e) => e.faits);
  const [refus, setRefus] = useState<string | null>(null);
  const taux = TAUX_TVA_NORMAL.taux;
  // La même dérivation que le dossier et la provision : ce que le panneau
  // annonce est ce que le geste produira, au centime.
  const p = partsDe({ montant: r.montant, tvaEnDedans: { taux, le: dateDuJour() } });
  const mois = (r.encaisseeLe ?? '').slice(0, 7);
  // Le chiffre d'affaires d'un mois déjà déclaré baisse sous la déclaration :
  // le dire, sans corriger à la place de l'utilisateur. En trimestriel, la
  // période est le trimestre du mois.
  const periode = faits.entreprise.urssafPeriodicite === 'trimestriel'
    ? `${mois.slice(0, 4)}-T${Math.ceil(Number(mois.slice(5, 7)) / 3)}`
    : mois;
  const declare = faits.periodesDeclarees.some((d) => d.nature === 'urssaf' && d.periode === periode);

  function fixer(): void {
    const motif = fixerTvaACharge(r.id);
    if (motif !== null) { setRefus(motif); return; }
    onFini(`TVA à ta charge fixée sur la facture ${r.numero || 'sans numéro'}.`);
  }

  return (
    <div className={styles.panneau}>
      <p className={styles.aide}>
        Facture {r.numero || 'sans numéro'} · {r.clientNom || 'client non renseigné'} · encaissée le {dateCourte(r.encaisseeLe)}
      </p>
      <dl className={styles.calculTva} aria-label="La TVA prise en dedans du prix reçu">
        <div><dt>Reçu du client</dt><dd><Montant>{eurExact(r.montant)}</Montant></dd></div>
        <div><dt>dont hors taxes <span className={styles.aide}>reçu × 100/120</span></dt><dd><Montant>{eurExact(p.ht)}</Montant></dd></div>
        <div className={styles.calculTvaEgal}>
          <dt>dont TVA à ta charge <span className={styles.aide}>{Math.round(taux * 100)} %</span></dt>
          <dd><Montant>{eurExact(p.tva ?? 0)}</Montant></dd>
        </div>
      </dl>
      <dl className={styles.calculTva} aria-label="Ce que ça change">
        <div><dt>Dossier de TVA {mois.slice(0, 4)}</dt><dd>+ <Montant>{eurExact(p.tva ?? 0)}</Montant></dd></div>
        <div><dt>Chiffre d’affaires de {moisLong(mois)}</dt><dd><Montant>{eurExact(r.montant)}</Montant> → <Montant>{eurExact(p.ht)}</Montant></dd></div>
        <div><dt>Le document envoyé</dt><dd>inchangé</dd></div>
      </dl>
      <p className={styles.aide}>
        Le geste se défait depuis la facture.
        <Info libelle="Pourquoi, et ce que ça change">
          La franchise cesse au jour du dépassement (CGI 293 B, III ; rescrit BOI-RES-TVA-000198 du
          28/05/2025). Sans facture rectificative, le prix reçu s’entend TVA comprise. La facture sort des
          pièces en attente du dossier de TVA, et l’URSSAF compte le chiffre d’affaires hors taxes. FREEL ne
          réécrit pas la facture : le client a payé ce qu’elle dit.
        </Info>
      </p>
      {declare && (
        <p className={styles.bandeauTva} role="note">
          {moisLong(mois)} est déjà déclaré à l’URSSAF avec <Montant>{eurExact(r.montant)}</Montant> pour cette facture.
          Une déclaration dont l’échéance est passée se corrige par la messagerie de ton espace, avec la période et le
          montant corrigé.
        </p>
      )}
      {refus !== null && <p className={styles.refus} role="alert">{refus}</p>}
      <p className={styles.actionsTva}>
        <button type="button" className={styles.actionPrincipaleLigne} onClick={fixer}>
          Fixer <Montant>{eurExact(p.tva ?? 0)}</Montant> de TVA
        </button>
        <button type="button" className={styles.actionSecondaire} onClick={onRetour}>Retour</button>
      </p>
    </div>
  );
}
