import { useMemo, useState } from 'react';
import { useFaits } from '../../state/store';
import { poidsParClientEntre } from '../../state/selecteurs.activite';
import { encaisseParClientFinal } from '../../state/selecteurs.clientsFinaux';
import { type Periode, bornesDeLaPeriode } from '../../state/selecteurs.periode';
import { AnneauEclate, fondDeLaPart } from '../components/AnneauEclate';
import { Montant } from '../components/Montant';
import { eur, formaterJours } from '../format';
import { partEntiere, type Ouvrir, Phrase, Titre } from './Activite.analyse.pieces';
import st from './Activite.analyse.module.css';
import o from './Activite.analyse.onglets.module.css';

/** Au-delà, la liste se replie : la carte ne doit pas dépasser son voisin le graphe. */
const VISIBLES = 5;

interface Ligne { readonly cle: string; readonly nom: string; readonly note: string | null; readonly montant: number }

/**
 * Le CA encaissé de la période, client par client (propriétaire, 28/12 : « pas
 * juste le premier »). Le client FINAL d'abord : avec une agence, le client
 * facturé dit qui paie, pas pour qui l'on travaille.
 */
export function CarteClients({ periode, telephone, onOuvrir }: {
  readonly periode: Periode; readonly telephone: boolean; readonly onOuvrir: Ouvrir;
}) {
  const faits = useFaits((e) => e.faits);
  const [facture, setFacture] = useState(false);
  const [tout, setTout] = useState(false);
  const { finaux, factures } = useMemo((): { finaux: readonly Ligne[]; factures: readonly Ligne[] } => {
    const b = bornesDeLaPeriode(faits, periode);
    if (b === null) return { finaux: [], factures: [] };
    const jours = (n: number): string => (n > 0 ? `${formaterJours(n)} jour${n >= 2 ? 's' : ''}` : 'sans jour au planning');
    return {
      finaux: encaisseParClientFinal(faits, b.du, b.au).map((c) => ({
        cle: `${c.nom ?? ''}|${c.clientFacture ?? ''}`, nom: c.nom ?? 'Non réparti', montant: c.montant,
        note: `${jours(c.jours)}, ${c.clientFacture ?? 'en direct'}`
      })),
      factures: poidsParClientEntre(faits, b.du, b.au).map((c) => ({ cle: c.nom, nom: c.nom, note: null, montant: c.montant }))
    };
  }, [faits, periode]);
  // Sans agence, les deux vues diraient la même chose : le choix se retire.
  const agence = finaux.some((c) => !c.note?.endsWith('en direct'));
  const lignes = facture && agence ? factures : finaux;
  const total = lignes.reduce((t, c) => t + c.montant, 0);
  const montrees = tout || lignes.length <= VISIBLES + 1 ? lignes : lignes.slice(0, VISIBLES);
  return (
    <section className={`${st.carte} ${o.clients}`} aria-labelledby="an-clients">
      <div className={o.teteClients}>
        <Titre
          id="an-clients" libelleInfo="Comprendre la répartition"
          info={<>
            <Phrase><b>Client final</b>&nbsp;: celui pour qui tu travailles. Une facture se partage selon la valeur des jours de chacun, au mois qu’elle couvre.</Phrase>
            <Phrase><b>Client facturé</b>&nbsp;: celui qui te paie, une agence par exemple.</Phrase>
          </>}
        >{telephone ? 'CA par client' : 'CA encaissé par client, HT'}</Titre>
        <button type="button" className={o.detailLien} aria-haspopup="dialog" aria-label="Détail des clients et des missions" onClick={() => onOuvrir('clients')}>
          Détail<span className={o.chevron} aria-hidden="true">›</span>
        </button>
      </div>
      {lignes.length === 0 ? <p className={st.indication}>Rien d’encaissé sur cette période.</p> : (<>
        {agence && (
          <div className={o.segment} role="group" aria-label="Ranger par">
            <button type="button" className={o.option} aria-pressed={!facture} onClick={() => setFacture(false)}>Client final</button>
            <button type="button" className={o.option} aria-pressed={facture} onClick={() => setFacture(true)}>Client facturé</button>
          </div>
        )}
        <div className={o.corpsClients}>
          <AnneauEclate
            taille={telephone ? 168 : 188} libelle={`CA encaissé par client ${facture && agence ? 'facturé' : 'final'}`}
            parts={lignes.map((c, i) => ({ cle: c.cle, nom: c.nom, montant: c.montant, fond: fondDeLaPart(i) }))}
          />
          <ul>
            {montrees.map((c, i) => (
              <li key={c.cle}>
                <i style={{ background: fondDeLaPart(i) }} aria-hidden="true" />
                <span>{c.nom}{c.note !== null && <>{' '}<small>{c.note}</small></>}</span>{' '}
                <b><Montant>{eur(c.montant)}</Montant> <small>{c.montant > 0 ? partEntiere(c.montant, total) : '—'}</small></b>
              </li>
            ))}
            {montrees.length < lignes.length && (
              <li><button type="button" className={o.detailLien} onClick={() => setTout(true)}>Voir les {lignes.length - montrees.length} autres</button></li>
            )}
          </ul>
        </div>
      </>)}
    </section>
  );
}
