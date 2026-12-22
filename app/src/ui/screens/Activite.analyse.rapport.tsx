import { useId, useMemo, useState } from 'react';
import { useFaits } from '../../state/store';
import { moisCourant } from '../../state/selecteurs';
import { type Pas, type Periode, decalerPeriode, periodeDuMois, periodeLisible } from '../../state/selecteurs.periode';
import { telecharger } from '../../infra/telechargement';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toasts';
import { libellePeriode } from './Activite.analyse.lecture';
import st from './Activite.analyse.module.css';

/**
 * « Rapport PDF », en tête de l'Analyse (lot 66, décisions 30 et 31) : une
 * fenêtre demande la période, puis le fichier se fabrique.
 *
 * La fenêtre s'ouvre sur la période que l'écran montre — on demande le
 * rapport de ce qu'on regarde. Elle reprend les quatre pas de l'Analyse et
 * leur règle de bornes ; la liste ne propose que des périodes lisibles : un
 * rapport « Aucune activité » qu'on a demandé exprès n'apprend rien.
 *
 * Tout le reste — sélecteurs de la Trésorerie, des Obligations et du Pilote,
 * modèle, écrivain — arrive au clic sur « Télécharger le PDF » : la plupart
 * des ouvertures de l'Analyse ne demandent aucun rapport.
 */

const PAS: readonly { readonly pas: Pas; readonly nom: string; readonly court: string }[] = [
  { pas: 'exercice', nom: 'Exercice', court: 'Exercice' },
  { pas: 'trimestre', nom: 'Trimestre', court: 'Trim.' },
  { pas: 'mois', nom: 'Mois', court: 'Mois' },
  { pas: 'creation', nom: 'Depuis la création', court: 'Création' }
];

/** Au plus cinq ans de mois : au-delà, la liste ne se parcourt plus. */
const PLUS_LOIN = 60;

export function BoutonRapport({ periode, telephone }: { readonly periode: Periode; readonly telephone: boolean }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <button type="button" className={st.boutonRapport} aria-label="Rapport PDF" onClick={() => setOuvert(true)}>PDF</button>
      {ouvert && <FenetreRapport depart={periode} telephone={telephone} onFermer={() => setOuvert(false)} />}
    </>
  );
}

function FenetreRapport(
  { depart, telephone, onFermer }: { readonly depart: Periode; readonly telephone: boolean; readonly onFermer: () => void }
) {
  const faits = useFaits((e) => e.faits);
  const toast = useToast();
  const id = useId();
  const [choisie, setChoisie] = useState<Periode>(depart);
  const [enCours, setEnCours] = useState(false);

  // Les périodes lisibles du pas choisi, de la plus récente à la plus ancienne.
  const liste = useMemo(() => {
    if (choisie.pas === 'creation') return [choisie];
    const sortie: Periode[] = [];
    let p = periodeDuMois(choisie.pas, moisCourant());
    for (let i = 0; i < PLUS_LOIN; i += 1) {
      if (periodeLisible(faits, p)) sortie.push(p);
      p = decalerPeriode(p, -1);
    }
    return sortie;
  }, [faits, choisie]);

  async function telechargerPdf(): Promise<void> {
    setEnCours(true);
    try {
      const { fichierDuRapport } = await import('../documents/rapport');
      const { nom, octets } = fichierDuRapport(faits, choisie);
      telecharger(nom, new Blob([octets], { type: 'application/pdf' }));
      toast(`${nom} téléchargé`);
      onFermer();
    } catch {
      // Un module différé peut manquer (déploiement entre l'ouverture de la
      // page et le clic) : le dire, plutôt qu'un bouton qui ne fait rien.
      toast('Le rapport n’a pas pu être préparé — réessaie');
    } finally {
      setEnCours(false);
    }
  }

  return (
    <Sheet
      ouvert
      titre="Rapport de synthèse — quelle période ?"
      variante={telephone ? 'volet' : 'fenetre'}
      onFermer={onFermer}
      pied={(
        <div className={st.actionsRapport}>
          <button type="button" className={st.secondaireRapport} onClick={onFermer}>Annuler</button>
          <button
            type="button" className={st.primaireRapport} disabled={enCours || liste.length === 0}
            onClick={() => { void telechargerPdf(); }}
          >{enCours ? 'Préparation…' : 'Télécharger le PDF'}</button>
        </div>
      )}
    >
      {/* Le volet du téléphone tait son titre (sa poignée ferme) : la question se pose ici. */}
      {telephone && <p className={`${st.titreCarte} ${st.questionRapport}`} aria-hidden="true">Rapport de synthèse — quelle période&nbsp;?</p>}
      <div className={`${st.segment} ${st.segmentRapport}`} role="group" aria-label="Période du rapport">
        {PAS.map((x) => (
          <button
            key={x.pas} type="button" className={st.option} aria-pressed={x.pas === choisie.pas}
            onClick={() => setChoisie(periodeDuMois(x.pas, choisie.debut))}
          >
            {telephone ? x.court : x.nom}
          </button>
        ))}
      </div>
      {choisie.pas !== 'creation' && (
        <label className={st.champRapport} htmlFor={`${id}-periode`}>
          {/* Une seule liste, comme la maquette `rapport-synthese` (« Exercice
              2026 · au 10 juin ») : le libellé à part et l'année seule dans la
              liste faisaient deux commandes pour un choix (contrôle du lot 30). */}
          <span className={st.horsEcran}>{PAS.find((x) => x.pas === choisie.pas)?.nom}</span>
          <select
            id={`${id}-periode`}
            value={choisie.debut}
            onChange={(e) => setChoisie({ pas: choisie.pas, debut: e.target.value as Periode['debut'] })}
          >
            {/* La période de départ peut être hors liste (une période vide affichée à l'écran) : elle reste choisie, visible. */}
            {!liste.some((p) => p.debut === choisie.debut) && <option value={choisie.debut}>{nomDansLaListe(choisie)}</option>}
            {liste.map((p) => <option key={p.debut} value={p.debut}>{nomDansLaListe(p)}</option>)}
          </select>
        </label>
      )}
      <p className={st.indication}>
        Les quatre périodes de l’Analyse. Tes factures, tes obligations et ce que tu peux te verser se lisent à
        aujourd’hui ; tes seuils, sur l’année civile.
      </p>
    </Sheet>
  );
}

/** « Exercice 2026 » : l'année seule ne dit pas ce qu'elle borne ; un mois ou un trimestre se nomme seul. */
function nomDansLaListe(p: Periode): string {
  const libelle = libellePeriode(p);
  return p.pas === 'exercice' && !libelle.startsWith('Exercice') ? `Exercice ${libelle}` : libelle;
}
