import { Suspense, lazy, useState } from 'react';
import { ecrituresRattachees } from '../../domain/calculs/banque.regroupements';
import { type Mois, dateISO, euros } from '../../domain/types';
import { reprendreLAnnee } from '../../state/ecritures.demarrage';
import type { Faits } from '../../state/schema';
import {
  creditsLibres, dejaEncaisse, idDeReprise, moisAReprendre, periodesCloses, repriseDuMois
} from '../../state/selecteurs.demarrage';
import { dateDuJour } from '../../state/selecteurs';
import { useFaits } from '../../state/store';
import { auCentime, moisLong } from '../format';
import { montantLu } from './Demarrage.lecture';
import { Champ, Choix, Deux, Etape, Liste, Question } from './Demarrage.pieces';
import styles from './Demarrage.module.css';

/** Le lecteur de relevé ne se télécharge qu'à qui le choisit. */
const ImportDuReleve = lazy(() => import('../screens/Releve.import').then((m) => ({ default: m.ImportDuReleve })));

interface Saisie { readonly ht?: string; readonly tva?: string }
const enTexte = (n: number): string => String(n).replace('.', ',');

export function EtapeAnnee({ derniere, onSuite, onPasser }: {
  /** Le foyer ne se demande pas : c'est la dernière étape. */
  readonly derniere: boolean; readonly onSuite: () => void; readonly onPasser: () => void;
}) {
  const faits = useFaits((x) => x.faits);
  const aujourdhui = dateDuJour();
  const annee = Number(aujourdhui.slice(0, 4));
  const debut = faits.entreprise.debutActivite;
  const [porte, setPorte] = useState<'releve' | 'mois' | null>(null);
  const [avecAvant, setAvecAvant] = useState(false);
  const [saisies, setSaisies] = useState<Readonly<Record<string, Saisie>>>({});
  const [solde, setSolde] = useState(faits.soldeInitialAu === null ? '' : enTexte(faits.soldeInitial));
  const [soldeAu, setSoldeAu] = useState<string>(faits.soldeInitialAu ?? aujourdhui);
  const closes = periodesCloses(faits, aujourdhui);
  const recentes = closes.slice(0, 2).reverse();
  const [declaree, setDeclaree] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const mois = [...(avecAvant ? moisAReprendre(annee - 1, debut, aujourdhui) : []), ...moisAReprendre(annee, debut, aujourdhui)];
  const relies = ecrituresRattachees(faits);
  const releve = faits.mouvementsBancaires.length > 0;

  /** Ce que montre un mois : la saisie, le total déjà repris, ou ce que le relevé a reçu. */
  function valeursDe(m: Mois): { readonly ht: string; readonly tva: string } {
    const connue = repriseDuMois(faits, m);
    const recu = creditsLibres(faits, m).reduce((t, x) => t + x.montant, 0);
    const propose = recu > 0 && !porteTva(faits, m) ? enTexte(euros(recu)) : '';
    return {
      ht: saisies[m]?.ht ?? (connue !== undefined ? enTexte(connue.montant) : propose),
      tva: saisies[m]?.tva ?? (connue?.tvaCollectee != null ? enTexte(connue.tvaCollectee) : '')
    };
  }

  const montres = porte === 'mois' || releve;

  function valider(): void {
    const totaux = [];
    for (const m of montres ? mois : []) {
      if (relies.has(idDeReprise(m)) || (dejaEncaisse(faits, m) > 0 && repriseDuMois(faits, m) === undefined)) continue;
      const { ht, tva } = valeursDe(m);
      const [horsTaxes, taxe] = [montantLu(ht), montantLu(tva)];
      if ((ht.trim() !== '' && horsTaxes === null) || (tva.trim() !== '' && taxe === null)) {
        setErreur(`Le montant de ${moisLong(m)} ne se lit pas.`);
        return;
      }
      totaux.push({ mois: m, horsTaxes, tva: porteTva(faits, m) ? taxe : euros(0) });
    }
    /* Un compte à découvert a un solde négatif, que les autres montants refusent. */
    const decouvert = /^\s*[-−]/u.test(solde);
    const lu = montantLu(solde.replace(/^\s*[-−]/u, ''));
    if (solde.trim() !== '' && lu === null) { setErreur('Le solde de ton compte ne se lit pas.'); return; }
    if (lu !== null && (soldeAu === '' || soldeAu > aujourdhui)) { setErreur('Dis à quelle date ce solde était le tien.'); return; }
    if (totaux.every((t) => t.horsTaxes === null) && lu === null && !releve && declaree === null) {
      setErreur('Importe ton relevé, écris un total ou un solde, ou passe cette étape.');
      return;
    }
    reprendreLAnnee({
      totaux, solde: lu === null ? null : { montant: euros(decouvert ? -lu : lu), au: dateISO(soldeAu) },
      ...(declaree === null ? {} : { derniereDeclaree: declaree === AUCUNE ? null : declaree })
    }, aujourdhui);
    onSuite();
  }

  return (
    <Etape action={derniere ? 'Terminer' : 'Continuer'} erreur={erreur} onValider={valider} second={{ libelle: 'Passer cette étape', onClic: onPasser }}>
      <Question titre={`Qu’as-tu encaissé en ${annee} ?`}>Pour surveiller tes plafonds et prévoir ton impôt.</Question>
      <div className={styles.portes}>
        <Porte rang={1} titre="Importer ton relevé bancaire" detail="Fichier CSV ou OFX de ta banque" geste="Choisir"
          ouverte={porte === 'releve'} onClic={() => setPorte(porte === 'releve' ? null : 'releve')} />
        {porte === 'releve' && <Suspense fallback={<p className={styles.sous}>Chargement…</p>}><ImportDuReleve /></Suspense>}
        <Porte rang={2} titre="Écrire un total par mois" detail="Deux minutes, sans fichier" geste="Saisir"
          ouverte={montres} onClic={() => setPorte(porte === 'mois' ? null : 'mois')} />
        {montres && (
          <div className={styles.mois}>
            {releve && <p className={styles.note}>D’après ton relevé. Retire ce qui ne vient pas d’un client.</p>}
            {!avecAvant && debut !== null && debut < `${annee}` && (
              <button type="button" className={styles.lien} onClick={() => setAvecAvant(true)}>Ajouter {annee - 1}</button>
            )}
            {mois.map((m) => (
              <LigneDuMois key={m} m={m} faits={faits} relie={relies.has(idDeReprise(m))} valeurs={valeursDe(m)}
                onChange={(v) => setSaisies((s) => ({ ...s, [m]: { ...s[m], ...v } }))} />
            ))}
          </div>
        )}
      </div>
      <Deux>
        <Champ libelle="Solde de ton compte" valeur={solde} onChange={setSolde} inputMode="decimal" placeholder="€" />
        <Champ libelle="À la date du" type="date" valeur={soldeAu} onChange={setSoldeAu} max={aujourdhui} />
      </Deux>
      {closes.length > 0 && (
        <Choix libelle="Dernière période déclarée à l’URSSAF" valeur={declaree === null || declaree === AUCUNE || recentes.some((p) => p.id === declaree) ? declaree : AVANT}
          onChange={(v) => setDeclaree(v === AVANT ? closes[2]?.id ?? null : v)}
          options={[...(closes.length > 2 ? [[AVANT, 'Avant'] as const] : []), ...recentes.map((p) => [p.id, courte(p.id)] as const), [AUCUNE, 'Aucune'] as const]} />
      )}
      {declaree !== null && closes.slice(2).some((p) => p.id === declaree) && (
        <Liste libelle="Laquelle" valeur={declaree} onChange={setDeclaree} options={closes.slice(2).map((p) => [p.id, p.libelle] as const)} />
      )}
    </Etape>
  );
}

const AUCUNE = 'aucune';
const AVANT = 'avant';

/** « 3ᵉ trim. », « nov. » : quatre réponses tiennent sur la largeur d'un téléphone. */
function courte(id: string): string {
  const trimestre = /-T([1-4])$/u.exec(id)?.[1];
  if (trimestre !== undefined) return trimestre === '1' ? '1ᵉʳ trim.' : `${trimestre}ᵉ trim.`;
  return new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' }).format(new Date(`${id}-15T00:00:00Z`));
}

const porteTva = (f: Faits, m: Mois): boolean => f.entreprise.tvaDepuis !== null && m >= f.entreprise.tvaDepuis;

function Porte({ rang, titre, detail, geste, ouverte, onClic }: {
  readonly rang: number; readonly titre: string; readonly detail: string; readonly geste: string;
  readonly ouverte: boolean; readonly onClic: () => void;
}) {
  return (
    <button type="button" className={styles.porte} aria-expanded={ouverte} onClick={onClic}>
      <i aria-hidden="true">{rang}</i>
      <span><b>{titre}</b><small>{detail}</small></span>
      <span className={styles.geste}>{ouverte ? 'Fermer' : geste}</span>
    </button>
  );
}

/** Un mois : hors taxes, et la TVA à côté depuis qu'on en facture. Ce qui est déjà au livre se lit, il ne se ressaisit pas. */
function LigneDuMois({ m, faits, relie, valeurs, onChange }: {
  readonly m: Mois; readonly faits: Faits; readonly relie: boolean;
  readonly valeurs: { readonly ht: string; readonly tva: string };
  readonly onChange: (v: Saisie) => void;
}) {
  const nom = moisLong(m);
  const deja = dejaEncaisse(faits, m);
  const connue = repriseDuMois(faits, m);
  if (relie || (deja > 0 && connue === undefined)) {
    return (
      <div className={styles.ligneMois}>
        <span>{nom}</span><b>{auCentime(relie && connue !== undefined ? connue.montant : deja)} HT</b>
      </div>
    );
  }
  return (
    <div className={styles.ligneMois}>
      <span>{nom}</span>
      <label><span className={styles.horsEcran}>{nom}, </span>
        <input value={valeurs.ht} inputMode="decimal" placeholder="0" onChange={(e) => onChange({ ht: e.target.value })} /> HT</label>
      {porteTva(faits, m) && (
        <label><span className={styles.horsEcran}>{nom}, </span>
          <input value={valeurs.tva} inputMode="decimal" placeholder="0" onChange={(e) => onChange({ tva: e.target.value })} /> TVA</label>
      )}
    </div>
  );
}

