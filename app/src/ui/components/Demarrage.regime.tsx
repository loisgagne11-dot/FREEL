import { useState } from 'react';
import { type TypeActivite, mois as versMois } from '../../domain/types';
import { dateDuJour } from '../../state/selecteurs';
import { laisserOuverte, marquerRenseigne } from '../../state/ecritures.demarrage';
import { useFaits } from '../../state/store';
import { Champ, Choix, Etape, Question } from './Demarrage.pieces';
import { NonCalculable } from './Demarrage.refus';

type OuiNon = 'oui' | 'non';
const OUI_NON = [['non', 'Non'], ['oui', 'Oui']] as const;
const ouiNon = (v: boolean): OuiNon => (v ? 'oui' : 'non');

export function EtapeRegime({ onSuite, onPasser, onDemonstration }: {
  readonly onSuite: () => void; readonly onPasser: () => void; readonly onDemonstration: () => void;
}) {
  const faits = useFaits((x) => x.faits);
  const modifier = useFaits((x) => x.modifierEntreprise);
  const e = faits.entreprise;
  /* Rien n'est choisi d'avance : une réponse déjà cochée se valide sans être
     lue, et « Non » à l'ACRE change toutes les cotisations de la première année. */
  const repondu = faits.aRenseigner !== undefined && !faits.aRenseigner.includes('regime');
  const [regime, setRegime] = useState<'micro' | 'reel' | null>(repondu ? 'micro' : null);
  const [activite, setActivite] = useState<TypeActivite | null>(repondu ? e.typeActivite : null);
  const [periodicite, setPeriodicite] = useState<'mensuel' | 'trimestriel' | null>(repondu ? e.urssafPeriodicite : null);
  const [acre, setAcre] = useState<OuiNon | null>(repondu ? ouiNon(e.acre) : null);
  const [vl, setVl] = useState<OuiNon | 'inconnu' | null>(!repondu ? null
    : faits.aRenseigner?.includes('vl') === true ? 'inconnu' : ouiNon(e.versementLiberatoire));
  const [tva, setTva] = useState<OuiNon | null>(repondu ? ouiNon(e.tvaDepuis !== null) : null);
  const [tvaDepuis, setTvaDepuis] = useState<string>(e.tvaDepuis ?? '');
  const [erreur, setErreur] = useState<string | null>(null);

  if (regime === 'reel') {
    return (
      <NonCalculable titre="FREEL ne sait pas encore calculer au régime réel" action="Changer de régime"
        onAction={() => setRegime(null)} onDemonstration={onDemonstration}>
        FREEL calcule les cotisations et l’impôt des micro-entreprises. Au réel, les montants seraient faux.
      </NonCalculable>
    );
  }

  function valider(): void {
    if (regime === null || activite === null || periodicite === null || acre === null || vl === null || tva === null) {
      setErreur('Réponds à chaque ligne, ou passe cette étape.');
      return;
    }
    if (tva === 'oui' && !/^\d{4}-(0[1-9]|1[0-2])$/u.test(tvaDepuis)) {
      setErreur('Dis depuis quel mois tu factures la TVA : il sépare les factures avec et sans.');
      return;
    }
    modifier({
      typeActivite: activite, urssafPeriodicite: periodicite, acre: acre === 'oui',
      // L'option vaut depuis le début : celle d'un essai précédent ne dirait plus rien.
      versementLiberatoire: vl === 'oui', historiqueVl: [],
      tvaDepuis: tva === 'oui' ? versMois(tvaDepuis) : null
    });
    marquerRenseigne('regime', 'vl');
    if (vl === 'inconnu') laisserOuverte('vl');
    onSuite();
  }

  return (
    <Etape action="Continuer" erreur={erreur} onValider={valider} second={{ libelle: 'Passer cette étape', onClic: onPasser }}>
      <Question titre="Comment es-tu déclaré ?" />
      <Choix libelle="Ton régime" valeur={regime} onChange={setRegime} options={[['micro', 'Micro-entreprise'], ['reel', 'Réel']]} />
      <Choix libelle="Ton activité" valeur={activite} onChange={setActivite}
        options={[['BNC', 'Libérale'], ['BIC_service', 'Services'], ['BIC_vente', 'Vente']]} />
      <Choix libelle="Tu déclares à l’URSSAF" valeur={periodicite} onChange={setPeriodicite}
        options={[['mensuel', 'Chaque mois'], ['trimestriel', 'Chaque trimestre']]} />
      <Choix libelle="ACRE (cotisations réduites au début)" valeur={acre} onChange={setAcre} options={OUI_NON} />
      <Choix libelle="Impôt payé avec l’URSSAF (versement libératoire)" valeur={vl} onChange={setVl}
        options={[...OUI_NON, ['inconnu', 'Je ne sais pas']]}
        {...(vl === 'inconnu' ? { note: 'Regarde ta dernière déclaration URSSAF : l’impôt y a sa propre ligne si tu l’as choisi. En attendant, FREEL compte « non ».' } : {})} />
      <Choix libelle="TVA" valeur={tva} onChange={setTva} options={[['non', 'Je n’en facture pas'], ['oui', 'J’en facture']]} />
      {tva === 'oui' && <Champ libelle="Depuis" type="month" valeur={tvaDepuis} onChange={setTvaDepuis} max={dateDuJour().slice(0, 7)} />}
    </Etape>
  );
}
