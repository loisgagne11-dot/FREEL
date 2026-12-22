import { type ReactNode, useMemo } from 'react';
import type { Faits } from '../../state/schema';
import { activiteDeLAnnee } from '../../state/selecteurs.activite.annee';
import { beneficeNetDeLAnnee, beneficeNetProjete, comparaisonAnPasse } from '../../state/selecteurs.analyse';
import { type Depassement, depassementDuSeuil } from '../../state/selecteurs.depassement';
import { type PlafondDeLAnnee, plafondDeLAnnee } from '../../state/selecteurs.tresorerie';
import { useFaits } from '../../state/store';
import { Montant } from '../components/Montant';
import { dateLongue, eur } from '../format';
import { centaine } from './Activite.analyse.lecture';
import { moisSeul } from './Tresorerie.lecture';
import { Etat, Eur, Lien, type Ouvrir, Porte, Titre, leJour } from './Pilote.pieces';
import st from './Pilote.corps.module.css';
import p from './Pilote.pieces.module.css';

/** Le bénéfice de l'année à ce jour, pour la ligne du téléphone : le même que la carte. */
export function beneficeDeLAnnee(faits: Faits): { readonly montant: number; readonly apresImpot: boolean } | null {
  const b = beneficeNetDeLAnnee(faits, new Date().getFullYear());
  return b.statut === 'refuse' ? null
    : { montant: b.valeur.composition.benefice, apresImpot: b.valeur.composition.impot !== null };
}

/**
 * « Ton année » : ce que tu gagnes, ce que tu encaisses, ce qu'il reste avant le
 * seuil. Aucun nombre à elle : ceux de l'Analyse et de la Trésorerie, dont les
 * composantes s'ouvrent au clic.
 */
export function CarteAnnee({ onOuvrir, nue = false }: { readonly onOuvrir: Ouvrir; readonly nue?: boolean }) {
  const faits = useFaits((e) => e.faits);
  const a = useMemo(() => activiteDeLAnnee(faits), [faits]);
  const net = useMemo(() => beneficeNetDeLAnnee(faits, a.annee), [faits, a.annee]);
  const projete = useMemo(() => beneficeNetProjete(faits), [faits]);
  const c = useMemo(() => comparaisonAnPasse(faits), [faits]);
  const seuil = useMemo(() => plafondDeLAnnee(faits), [faits]);
  const depassement = useMemo(
    () => (seuil.statut === 'refuse' ? null : depassementDuSeuil(faits, seuil.valeur)), [faits, seuil]
  );
  // Sans foyer fiscal, l'impôt ne se calcule pas : la case dit « avant impôt ».
  const apres = net.statut !== 'refuse' && net.valeur.composition.impot !== null;
  const ecart = c.statut === 'refuse' ? null : c.valeur.cetteAnnee.encaisse - c.valeur.anPasse.encaisse;
  return (
    <section className={`${nue ? p.nue : p.carte} ${st.annee}`} aria-labelledby="ton-annee">
      <Titre id="ton-annee" lien={<Lien href="#/activite/analyse">Analyse</Lien>}>{`Ton année ${a.annee}`}</Titre>
      <div className={st.trois}>
        <Case nom={apres ? 'Bénéfice après impôt' : 'Bénéfice avant impôt'} onOuvrir={() => onOuvrir('benefice')} fort
          valeur={net.statut === 'refuse' ? '—' : <Eur m={net.valeur.composition.benefice} />}>
          {net.statut === 'refuse' ? net.motif
            : projete.statut === 'refuse' ? projete.motif
              : <>≈ <Montant>{eur(centaine(projete.valeur.composition.benefice))}</Montant> au 31 décembre</>}
        </Case>
        <Case nom="Chiffre d’affaires encaissé" onOuvrir={() => onOuvrir('ca')} valeur={<Eur m={a.encaisse} />}>
          {c.statut === 'refuse' || ecart === null
            ? <>≈ <Montant>{eur(a.projete)}</Montant> au 31 décembre</>
            : <><Eur m={ecart} signe /> par rapport au {dateLongue(c.valeur.anPasse.au)}</>}
        </Case>
        {seuil.statut === 'refuse'
          ? <Case nom="Marge prévue sous le seuil de CA" onOuvrir={() => onOuvrir('seuil')} valeur="—">{seuil.motif}</Case>
          : <CaseSeuil s={seuil.valeur} d={depassement} onOuvrir={onOuvrir} />}
      </div>
      {depassement !== null && <LigneDepassement d={depassement} aujourdhui={a.aujourdhui} onOuvrir={onOuvrir} />}
      {/* Au téléphone, la page tient sur un écran : la Synthèse quitte l'en-tête et se rejoint ici. */}
      {nue && <a className={`${st.secondaire} ${st.pleine} ${st.fin}`} href="#/synthese">Synthèse de l’année</a>}
    </section>
  );
}

function Case({ nom, valeur, children, onOuvrir, fort = false }: {
  readonly nom: string; readonly valeur: ReactNode; readonly children: ReactNode; readonly onOuvrir: () => void; readonly fort?: boolean;
}) {
  return (
    <button type="button" className={st.case} aria-haspopup="dialog" onClick={onOuvrir}>
      <span className={st.nomCase}>{nom}</span>{' '}
      <b className={fort ? p.bon : undefined}>{valeur}</b>{' '}
      <small>{children}</small>
    </button>
  );
}

export const nomDuSeuil = (s: PlafondDeLAnnee): string => (s.encaisse > s.plafond ? 'Seuil de CA dépassé'
  : s.projete > s.plafond ? 'Dépassement prévu du seuil de CA' : 'Marge prévue sous le seuil de CA');

/** De combien : au-dessus sur l'encaissé, au-dessus sur le prévu, ou la marge qui reste. */
export const ecartAuSeuil = (s: PlafondDeLAnnee): number =>
  (s.encaisse > s.plafond ? s.encaisse - s.plafond : Math.abs(s.plafond - s.projete));

function CaseSeuil({ s, d, onOuvrir }: { readonly s: PlafondDeLAnnee; readonly d: Depassement | null; readonly onOuvrir: Ouvrir }) {
  const franchi = s.encaisse > s.plafond;
  const dessus = s.projete > s.plafond;
  const attendu = Math.max(0, Math.min(s.projete, s.plafond) - s.encaisse);
  const part = (m: number): string => `${Math.round((m / s.plafond) * 100)} %`;
  return (
    <Case nom={nomDuSeuil(s)} onOuvrir={() => onOuvrir('seuil')} valeur={<Eur m={ecartAuSeuil(s)} />}>
      <span className={`${p.barre} ${st.barreSeuil}`} aria-hidden="true">
        <i className={p.toi} style={{ flex: `${Math.min(s.encaisse, s.plafond)} 1 0` }} />
        {attendu > 0 && <i className={p.attendu} style={{ flex: `${attendu} 1 0` }} />}
        <i className={dessus ? p.trop : p.marge} style={{ flex: `${Math.abs(s.plafond - s.projete)} 1 0` }} />
      </span>
      <span className={st.partsSeuil}><span><b>{part(s.encaisse)}</b> encaissé</span> <span><b>{part(s.projete)}</b> prévu</span></span>
      {franchi ? <Etat ton="mauvais">seuil déjà dépassé</Etat>
        : dessus ? <Etat ton="mauvais">dépassement prévu{d?.en != null && ` en ${moisSeul(d.en)}`}</Etat>
          : <Etat ton="bon">pas de dépassement prévu</Etat>}
      <br /><Montant>{eur(s.projete)}</Montant> prévus au 31 décembre, seuil de <Montant>{eur(s.plafond)}</Montant>
      {/* Un dépassement seul ne fait sortir de rien ; le second, si. */}
      {s.alerte === 'deux_annees' && <><br /><Etat ton="mauvais">deuxième année de suite&nbsp;: tu sortirais du régime micro le 1ᵉʳ janvier {s.annee + 1}</Etat></>}
      {s.alerte === 'annee_precedente' && <><br /><Etat ton="attention">seuil déjà dépassé en {s.annee - 1}</Etat></>}
    </Case>
  );
}

/** « Comme ça je peux demander de décaler les facturations » : la facture est nommée. */
function LigneDepassement({ d, aujourdhui, onOuvrir }: {
  readonly d: Depassement; readonly aujourdhui: string; readonly onOuvrir: Ouvrir;
}) {
  const n = d.factures.length;
  const seule = n === 1 && d.journees === 0 ? d.factures[0] : undefined;
  const montant = d.journees + d.factures.reduce((t, f) => t + f.recette.montant, 0);
  const nom = seule !== undefined ? `La facture ${seule.recette.numero} fait dépasser`
    : n === 0 ? 'Tes journées à facturer font dépasser'
      : d.journees > 0 ? `Tes journées à facturer et ${n} facture${n > 1 ? 's' : ''} font dépasser` : `${n} factures font dépasser`;
  return (
    <div className={st.depasse}>
      <Porte nom={nom} valeur={<Eur m={montant} />} onOuvrir={() => onOuvrir('depassement')}
        note={seule === undefined ? 'à décaler pour repasser sous le seuil'
          : <>{seule.recette.clientNom}{seule.echeanceLe !== null && <>, paiement attendu le {leJour(seule.echeanceLe, aujourdhui)}</>}</>} />
    </div>
  );
}
