import { useMemo } from 'react';
import { useFaits } from '../../state/store';
import { type Anciennete, encoursParAnciennete } from '../../state/selecteurs.analyse';
import { type FactureDue, type VueClient, vueClients } from '../../state/selecteurs.clients';
import { montantsDeLaFacture } from '../../domain/calculs/facturier';
import { joursEntre } from '../../domain/dates';
import type { DateISO } from '../../domain/types';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import { jourEtMoisLong, moisSeul } from './Activite.analyse.lecture';
import { jourEtMoisCourt } from './Activite.missions.lecture';
import st from './Activite.analyse.module.css';
import v from './Activite.analyse.dues.module.css';

/**
 * Le volet « À encaisser, HT », facture par facture (planche
 * `analyse-retours-28-decembre.html`). Il disait « rien en retard » sans montrer
 * ni les factures, ni quand elles arrivent (propriétaire, 28/12).
 */

const TRANCHES: Readonly<Record<Anciennete, string>> = {
  non_echue: 'Pas encore dû', retard_1_30: 'Retard de 1 à 30 jours',
  retard_31_60: 'Retard de 31 à 60 jours', retard_au_dela: 'Au-delà de 60 jours'
};

/** Une semaine : le temps d'un rappel avant l'échéance. */
const BIENTOT = 7;
const jours = (n: number): string => `${n} jour${n > 1 ? 's' : ''}`;

export function CarteDoit() {
  const faits = useFaits((e) => e.faits);
  const { vues, tranches } = useMemo(() => {
    const maintenant = new Date();
    return { vues: vueClients(faits, maintenant.getFullYear(), maintenant), tranches: encoursParAnciennete(faits, maintenant) };
  }, [faits]);
  const aujourdhui = vues.aujourdhui;
  // Datées : la plus ancienne échéance d'abord, donc les retards en tête.
  const dues = [...vues.actifs, ...vues.autres].flatMap((client) => client.dues.map((due) => ({ client, due })))
    .sort((a, b) => (a.due.facture.echeanceLe ?? '').localeCompare(b.due.facture.echeanceLe ?? ''));
  const total = tranches.reduce((t, x) => t + x.montant, 0);
  const tard = tranches.filter((x) => x.anciennete !== 'non_echue')
    .reduce((t, x) => ({ nombre: t.nombre + x.nombre, montant: t.montant + x.montant }), { nombre: 0, montant: 0 });

  /* Le CA du micro-BNC est celui des encaissements : une facture de décembre
     payée en janvier n'entre pas dans l'année qu'on regarde. */
  const annee = aujourdhui.slice(0, 4);
  const apres = dues.map(({ due }) => ({ due, le: due.facture.statut === 'en_retard' ? null : due.probableLe ?? due.facture.echeanceLe }))
    .filter((x) => x.le !== null && x.le.slice(0, 4) > annee);
  const moisApres = [...new Set(apres.map((x) => (x.le ?? '').slice(0, 7)))];
  const montantApres = apres.reduce((t, x) => t + montantsDeLaFacture(x.due.facture.recette).ht, 0);

  if (total <= 0) {
    return <section className={st.carte}><h2>À encaisser, HT</h2>
      <p className={st.indication}>Rien ne t’est dû&nbsp;: toutes tes factures envoyées sont payées.</p></section>;
  }
  return (
    <section className={st.carte}>
      <h2>À encaisser, HT</h2>
      <p className={v.total}><Montant>{eur(total)}</Montant></p>
      {tard.nombre > 0
        ? <p className={`${v.etat} ${v.tard}`}>▲ {tard.nombre > 1 ? `${tard.nombre} factures` : 'Une facture'} en retard, <Montant>{eur(tard.montant)}</Montant></p>
        : <p className={`${v.etat} ${v.ok}`}>● Rien en retard</p>}
      <ul className={v.liste}>
        {dues.map(({ client, due }) => <Due key={due.facture.recette.id} client={client} due={due} aujourdhui={aujourdhui} />)}
      </ul>
      {tard.nombre > 0 && (
        <dl className={v.tranches}>
          {tranches.map((t) => (
            <div key={t.anciennete}><dt>{TRANCHES[t.anciennete]}</dt><dd><Montant>{eur(t.montant)}</Montant></dd></div>
          ))}
        </dl>
      )}
      {montantApres > 0 && (
        <p className={`${st.indication} ${v.pied}`}>
          Payés {moisApres.length === 1 ? `en ${moisSeul(moisApres[0] as DateISO)}` : 'l’an prochain'}, ces <Montant>{eur(montantApres)}</Montant> HT
          compteront dans ton CA de {Number(annee) + 1}.
        </p>
      )}
    </section>
  );
}

function Due({ client, due, aujourdhui }: { readonly client: VueClient; readonly due: FactureDue; readonly aujourdhui: DateISO }) {
  const { recette: r, echeanceLe, joursDeRetard, statut } = due.facture;
  const { ht, ttc, sansTva } = montantsDeLaFacture(r);
  const reste = echeanceLe === null ? null : joursEntre(aujourdhui, echeanceLe);
  const enRetard = statut === 'en_retard';
  const delai = echeanceLe === null || r.emiseLe === null ? 0 : joursEntre(r.emiseLe, echeanceLe);
  const avance = enRetard || delai <= 0 ? 1 : Math.min(1, due.depuis / delai);
  const ton = enRetard ? v.tard : reste !== null && reste <= BIENTOT ? v.bientot : v.ok;
  const habitude = client.delai?.delaiMedian ?? null;
  return (
    <li>
      <p className={v.tete}><b>{client.nom}</b><b><Montant>{eur(ht)}</Montant> HT</b></p>
      <p className={v.note}>
        <span>{r.numero === null || r.numero === '' ? 'Sans numéro' : `Facture ${r.numero}`}</span>
        <span>{sansTva ? 'sans TVA' : ttc === null ? 'TVA non renseignée' : <><Montant>{eur(ttc)}</Montant> TTC</>}</span>
      </p>
      <span className={`${v.barre} ${ton}`} aria-hidden="true"><i style={{ width: `${Math.max(2, avance * 100)}%` }} /></span>
      <p className={v.note}>
        <b className={ton}>{enRetard ? `${jours(joursDeRetard)} de retard` : reste === null ? 'Sans échéance' : reste === 0 ? 'Aujourd’hui' : reste === 1 ? 'Demain' : `Dans ${jours(reste)}`}</b>
        {echeanceLe !== null && <span>échéance le {jourEtMoisCourt(echeanceLe, aujourdhui)}</span>}
      </p>
      {!enRetard && habitude !== null && (
        <p className={v.note}>Paie d’habitude en {jours(Math.round(habitude))}&nbsp;: {due.probableLe !== null
          ? `attendu vers le ${jourEtMoisLong(due.probableLe, aujourdhui)}` : `déjà ${jours(due.depuis)} d’attente`}</p>
      )}
      {enRetard && <a className={v.action} href={`#/factures/relance-${encodeURIComponent(r.id)}`} aria-label={`Relancer ${client.nom}`}>Relancer</a>}
    </li>
  );
}
