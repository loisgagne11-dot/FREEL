import { useState } from 'react';
import { controlerSiret } from '../../domain/calculs/identifiants';
import { dateISO } from '../../domain/types';
import { type FicheEntreprise, annuaireJoignable, chercherEntreprise } from '../../infra/annuaire';
import { dateDuJour } from '../../state/selecteurs';
import { marquerRenseigne } from '../../state/ecritures.demarrage';
import { useFaits } from '../../state/store';
import { dateLongue } from '../format';
import { formeCalculable, libelleDeForme } from './Demarrage.lecture';
import { Champ, Deux, Etape, Fiche, Question } from './Demarrage.pieces';
import { NonCalculable } from './Demarrage.refus';
import styles from './Demarrage.module.css';

type Vue =
  | { readonly nom: 'siret' }
  | { readonly nom: 'trouvee'; readonly fiche: FicheEntreprise }
  | { readonly nom: 'societe'; readonly fiche: FicheEntreprise }
  | { readonly nom: 'main'; readonly motif: string | null };

export function EtapeEntreprise({ onSuite, onDemonstration }: { readonly onSuite: () => void; readonly onDemonstration: () => void }) {
  const e = useFaits((x) => x.faits.entreprise);
  const modifier = useFaits((x) => x.modifierEntreprise);
  // Sans session, l'annuaire ne répond pas : la question du SIRET seule mènerait à un mur.
  const [vue, setVue] = useState<Vue>(() => (e.debutActivite === null && annuaireJoignable(window.localStorage)
    ? { nom: 'siret' } : { nom: 'main', motif: null }));
  const [siret, setSiret] = useState(e.siret);
  const [prenom, setPrenom] = useState(e.prenom);
  const [nom, setNom] = useState(e.nom);
  const [debut, setDebut] = useState<string>(e.debutActivite ?? '');
  const [adresse, setAdresse] = useState(e.adresse);
  const [codePostal, setCodePostal] = useState(e.codePostal);
  const [ville, setVille] = useState(e.ville);
  const [ape, setApe] = useState(e.codeApe);
  const [exploitant, setExploitant] = useState(e.nomExploitant);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  async function chercher(): Promise<void> {
    const net = siret.replace(/\s/gu, '');
    const controle = controlerSiret(net);
    if (controle.statut !== 'plausible') {
      setErreur(controle.statut === 'suspect' ? controle.motif : 'Écris ton SIRET : 14 chiffres, sur tes factures ou tes courriers de l’URSSAF.');
      return;
    }
    setErreur(null);
    setEnCours(true);
    const r = await chercherEntreprise(net, window.localStorage);
    setEnCours(false);
    if (r.statut === 'erreur') { setVue({ nom: 'main', motif: r.motif }); return; }
    if (r.valeur === null) {
      setVue({ nom: 'main', motif: 'Ce SIRET n’est pas dans l’annuaire public, ou n’y est pas visible. Remplis à la main.' });
      return;
    }
    setVue(formeCalculable(r.valeur.forme) ? { nom: 'trouvee', fiche: r.valeur } : { nom: 'societe', fiche: r.valeur });
  }

  /** « Corriger » : la fiche remplit le formulaire, rien n'est enregistré. */
  function reprendre(f: FicheEntreprise): void {
    setPrenom(f.prenom); setNom(f.nom); setDebut(f.creeeLe); setAdresse(f.adresse);
    setCodePostal(f.codePostal); setVille(f.ville); setApe(f.ape); setExploitant(f.nomExploitant); setSiret(f.siret);
    setVue({ nom: 'main', motif: null });
  }

  function enregistrer(v: Pick<FicheEntreprise, 'siret' | 'prenom' | 'nom' | 'adresse' | 'codePostal' | 'ville' | 'ape' | 'nomExploitant' | 'creeeLe'>): void {
    modifier({
      siret: v.siret, prenom: v.prenom.trim(), nom: v.nom.trim(), adresse: v.adresse.trim(), codePostal: v.codePostal.trim(),
      ville: v.ville.trim(), codeApe: v.ape, nomExploitant: v.nomExploitant.trim(), debutActivite: dateISO(v.creeeLe)
    });
    marquerRenseigne('entreprise');
    onSuite();
  }

  function validerLaMain(): void {
    if (nom.trim() === '') { setErreur('Écris ton nom, comme sur tes factures.'); return; }
    if (debut === '') { setErreur('Dis quand ton activité a commencé : c’est ce jour qui ouvre tes déclarations.'); return; }
    if (debut > dateDuJour()) { setErreur('Le début d’activité ne peut pas être dans le futur.'); return; }
    const net = siret.replace(/\s/gu, '');
    const controle = controlerSiret(net);
    if (controle.statut === 'suspect') { setErreur(controle.motif); return; }
    enregistrer({ siret: net, prenom, nom, adresse, codePostal, ville, ape, nomExploitant: exploitant, creeeLe: debut });
  }

  if (vue.nom === 'siret') {
    return (
      <Etape action={enCours ? 'Recherche…' : 'Chercher'} enCours={enCours} erreur={erreur} onValider={() => void chercher()}>
        <Question titre="Quel est ton SIRET ?">On remplit le reste pour toi.</Question>
        <Champ libelle="SIRET" valeur={siret} onChange={setSiret} inputMode="numeric" placeholder="14 chiffres" />
        <button type="button" className={styles.lien} onClick={() => { setErreur(null); setVue({ nom: 'main', motif: null }); }}>
          Je ne l’ai pas encore, je remplis à la main
        </button>
      </Etape>
    );
  }

  if (vue.nom === 'societe') {
    return (
      <NonCalculable titre="FREEL ne sait pas encore calculer pour une société"
        lignes={[['Nom', vue.fiche.nom], ['Forme', <span key="f" className={styles.non}>{libelleDeForme(vue.fiche.forme)}</span>]]}
        action="Chercher un autre SIRET" onAction={() => { setSiret(''); setVue({ nom: 'siret' }); }} onDemonstration={onDemonstration}>
        FREEL calcule les cotisations et l’impôt des micro-entreprises. Pour une société, les montants seraient faux.
      </NonCalculable>
    );
  }

  if (vue.nom === 'trouvee') {
    const { fiche } = vue;
    // Sans date de création, « Oui » enregistrerait une activité sans début.
    const complete = fiche.creeeLe !== '';
    return (
      <Etape action={complete ? 'Oui, c’est moi' : 'Compléter'} onValider={() => (complete ? enregistrer(fiche) : reprendre(fiche))}
        {...(complete ? { second: { libelle: 'Corriger', onClic: () => reprendre(fiche) } } : {})}>
        <Question titre="C’est bien toi ?" />
        <Fiche lignes={[
          ['Nom', fiche.nom],
          ['Forme', libelleDeForme(fiche.forme)],
          ['Adresse', <>{fiche.adresse}<br />{fiche.codePostal} {fiche.ville}</>],
          ...(complete ? [['Créée le', dateLongue(fiche.creeeLe)] as const] : []),
          ['Code d’activité', fiche.ape],
          ...(fiche.active ? [] : [['État', <span key="e" className={styles.non}>Fermée</span>] as const])
        ]} />
      </Etape>
    );
  }

  return (
    <Etape action="Continuer" erreur={erreur} onValider={validerLaMain}>
      <Question titre="Ton entreprise">{vue.motif ?? 'Ce qui s’écrit sur tes factures.'}</Question>
      <Deux>
        <Champ libelle="Prénom" valeur={prenom} onChange={setPrenom} autoComplete="given-name" />
        <Champ libelle="Nom" precision="sur tes factures" valeur={nom} onChange={setNom} autoComplete="organization" />
      </Deux>
      <Deux>
        <Champ libelle="Début d’activité" type="date" valeur={debut} onChange={setDebut} max={dateDuJour()} />
        <Champ libelle="SIRET" precision="si tu l’as" valeur={siret} onChange={setSiret} inputMode="numeric" />
      </Deux>
      <Champ libelle="Adresse" valeur={adresse} onChange={setAdresse} autoComplete="street-address" />
      <Deux>
        <Champ libelle="Code postal" valeur={codePostal} onChange={setCodePostal} inputMode="numeric" autoComplete="postal-code" />
        <Champ libelle="Ville" valeur={ville} onChange={setVille} autoComplete="address-level2" />
      </Deux>
    </Etape>
  );
}
