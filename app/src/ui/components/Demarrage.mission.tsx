import { useMemo, useState } from 'react';
import { type FormuleDelai, FORMULE_PAR_DEFAUT } from '../../domain/calculs/delaiPaiement';
import { FORMULES_DELAI, libelleDelai } from '../../domain/calculs/delaiPaiement.libelles';
import type { Rythme } from '../../domain/calculs/planning';
import { type DateISO, type Mois } from '../../domain/types';
import { ajouterMission, modifierMission } from '../../state/ecritures.activite';
import { marquerRenseigne } from '../../state/ecritures.demarrage';
import { modifierClient } from '../../state/ecritures.carnet';
import { zoneFeriesDe } from '../../state/schema';
import { entiteVide } from '../../state/schema.entite';
import { dateDuJour } from '../../state/selecteurs';
import { useFaits } from '../../state/store';
import { dateLongue, eur, formaterJours, moisLong } from '../format';
import { apercuDeLaMission, debutDesJours, finDesJours, moisDejaFinis, montantLu, semaineDe } from './Demarrage.lecture';
import { Champ, Deux, Etape, Fiche, Liste, Question } from './Demarrage.pieces';
import styles from './Demarrage.module.css';

const JOURS = ['5', '4.5', '4', '3.5', '3', '2.5', '2', '1.5', '1', '0.5'] as const;
type JoursParSemaine = (typeof JOURS)[number];
const estDate = (v: string): v is DateISO => /^\d{4}-\d{2}-\d{2}$/u.test(v);

export function EtapeMission({ onSuite, onPasser }: { readonly onSuite: () => void; readonly onPasser: () => void }) {
  const faits = useFaits((x) => x.faits);
  const aujourdhui = dateDuJour();
  /* Rouverte, l'étape reprend la mission qu'elle a créée : un second « Continuer »
     en ajoutait une deuxième, et l'année comptait deux fois les mêmes jours. */
  const existante = faits.missions.length === 1 && (faits.missions[0]?.entites.length ?? 0) <= 1
    && (faits.missions[0]?.entites[0]?.rythmes.length ?? 0) <= 1 ? faits.missions[0] : undefined;
  const rythmeConnu = existante?.entites[0]?.rythmes[0];
  const client = faits.clients.find((c) => c.id === existante?.clientId);
  const [nom, setNom] = useState(existante?.clientNom ?? '');
  const [tarif, setTarif] = useState(existante === undefined ? '' : String(existante.tjm));
  const [jours, setJours] = useState<JoursParSemaine>(() => {
    const total = Object.values(rythmeConnu?.parJour ?? {}).reduce((t, q) => t + q, 0);
    return JOURS.find((j) => Number(j) === total) ?? '5';
  });
  const [debut, setDebut] = useState<string>(existante?.debut ?? '');
  const [fin, setFin] = useState<string>(existante?.fin ?? '');
  const [delai, setDelai] = useState<FormuleDelai>(existante?.delaiPaiement ?? client?.delaiPaiement ?? FORMULE_PAR_DEFAUT);
  const [facture, setFacture] = useState<Mois | ''>(() => (existante?.debut != null && rythmeConnu !== undefined && rythmeConnu.du > existante.debut
    ? moisDejaFinis(existante.debut, rythmeConnu.du).at(-1) ?? '' : ''));
  const [erreur, setErreur] = useState<string | null>(null);

  const finis = estDate(debut) ? moisDejaFinis(debut, aujourdhui).filter((m) => fin === '' || m <= fin.slice(0, 7)) : [];
  const factureJusquA = facture !== '' && finis.includes(facture) ? facture : null;
  const prix = montantLu(tarif);
  const rythme = useMemo((): Rythme | null => {
    if (!estDate(debut) || (fin !== '' && (!estDate(fin) || fin < debut))) return null;
    return {
      du: debutDesJours(debut, factureJusquA), au: finDesJours(debut, estDate(fin) ? fin : null, aujourdhui),
      parJour: semaineDe(Number(jours)), tjm: null
    };
  }, [debut, fin, jours, factureJusquA, aujourdhui]);
  const apercu = rythme === null || rythme.du > rythme.au || prix === null || prix === 0 ? null
    : apercuDeLaMission({ rythme, tarif: prix, delai }, aujourdhui, zoneFeriesDe(faits));

  function valider(): void {
    if (nom.trim() === '') { setErreur('Écris le nom du client que tu factures.'); return; }
    if (prix === null || prix === 0) { setErreur('Écris ton tarif par jour, hors taxes.'); return; }
    if (!estDate(debut)) { setErreur('Dis quand la mission commence.'); return; }
    if (rythme === null) { setErreur('La mission finit avant d’avoir commencé.'); return; }
    const mission = {
      clientId: existante?.clientId ?? null, clientNom: nom.trim(), description: existante?.description ?? '', tjm: prix,
      debut, fin: estDate(fin) ? fin : null, statut: 'active' as const,
      entites: [{ ...(existante?.entites[0] ?? { ...entiteVide(), id: 'ent-1' }), nom: nom.trim(), rythmes: rythme.du > rythme.au ? [] : [rythme] }]
    };
    const id = existante?.id ?? ajouterMission(mission);
    if (existante !== undefined) modifierMission(id, mission);
    // Sur le client, pas sur la mission : c'est là que la facture lit son échéance.
    const payeur = useFaits.getState().faits.missions.find((m) => m.id === id)?.clientId ?? null;
    if (payeur !== null) modifierClient(payeur, { delaiPaiement: delai });
    marquerRenseigne('mission');
    onSuite();
  }

  if (faits.missions.length > 0 && existante === undefined) {
    return (
      <Etape action="Continuer" onValider={onSuite}>
        <Question titre="Tes missions sont déjà là">Tu les modifies dans Activité.</Question>
      </Etape>
    );
  }

  return (
    <Etape action="Continuer" erreur={erreur} onValider={valider}
      second={{ libelle: 'Je n’ai pas de mission en cours', onClic: onPasser }}
      cote={apercu !== null && (
        <>
          <p className={styles.sous}>Ce que ça donne</p>
          <Fiche lignes={[
            [moisLong(apercu.mois), `${formaterJours(apercu.jours)} jour${apercu.jours > 1 ? 's' : ''}`],
            ['À facturer', `${eur(apercu.aFacturer)} HT`],
            ['Payé vers le', dateLongue(apercu.payeVers)]
          ]} />
        </>
      )}>
      <Question titre="Sur quoi travailles-tu en ce moment ?" />
      <Champ libelle="Client" valeur={nom} onChange={setNom} />
      <Deux>
        <Champ libelle="Tarif par jour" precision="HT" valeur={tarif} onChange={setTarif} inputMode="decimal" placeholder="€" />
        <Liste libelle="Jours par semaine" valeur={jours} onChange={setJours} options={JOURS.map((j) => [j, j.replace('.', ',')] as const)} />
      </Deux>
      <Deux>
        <Champ libelle="Début" type="date" valeur={debut} onChange={setDebut} />
        <Champ libelle="Fin" precision="si tu la connais" type="date" valeur={fin} onChange={setFin}
          {...(rythme !== null && fin === '' ? { note: `Jours prévus jusqu’au ${dateLongue(rythme.au)}.` } : {})} />
      </Deux>
      {finis.length > 0 && (
        <Liste<Mois | ''> libelle="Déjà facturé jusqu’à" valeur={factureJusquA ?? ''} onChange={setFacture}
          options={[['', 'Rien encore'], ...finis.map((m) => [m, moisLong(m)] as const)]} />
      )}
      <Liste libelle="Il te paie à" valeur={delai} onChange={setDelai} options={FORMULES_DELAI.map((f) => [f, libelleDelai(f)] as const)} />
    </Etape>
  );
}
