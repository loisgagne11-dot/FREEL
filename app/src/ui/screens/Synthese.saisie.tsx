import { useId, useState } from 'react';
import { TAUX_CREDIT_DE_DEPART } from '../../domain/bareme/tauxCredit';
import { PROJET_MOTS_MAX } from '../../domain/calculs/financement';
import type { Resolution } from '../../domain/types';
import { modifierLeProjet } from '../../state/ecritures.projet';
import type { RevenuRetenu, SyntheseBanque } from '../../state/selecteurs.synthese.banque';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { Onglets } from '../components/Onglets';
import { eur } from '../format';
import { listeDAnnees, pct } from './Synthese.mots';
import type { Projet } from './Synthese.projet';
import st from './Synthese.banque.module.css';

/** Une saisie française : virgule ou point décimal, espaces de milliers tolérés. */
export function lireNombre(texte: string): number | null {
  const propre = texte.replace(/[\s\u202f\u00a0]/gu, '').replace(',', '.');
  if (propre === '') return null;
  const n = Number(propre);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/**
 * Le texte tapé vit ici : « 4, » s'efface sinon pendant qu'on écrit « 4,2 ».
 * À la sortie du champ, il reprend la valeur retenue — la durée bornée à
 * vingt-cinq ans se voit alors dans la case, pas seulement dans le calcul.
 */
function Nombre({ libelle, valeur, unite, onValeur }: {
  readonly libelle: string; readonly valeur: number | null; readonly unite: string; readonly onValeur: (n: number | null) => void;
}) {
  const [tape, setTape] = useState<string | null>(null);
  const affiche = valeur === null ? '' : String(valeur).replace('.', ',');
  return (
    <label className={st.champ}>
      <span>{libelle}</span>
      <span>
        <input
          type="text" inputMode="decimal" autoComplete="off" value={tape ?? affiche}
          onChange={(e) => { setTape(e.target.value); onValeur(lireNombre(e.target.value)); }} onBlur={() => setTape(null)}
        />
        <em>{unite}</em>
      </span>
    </label>
  );
}

function Mots({ libelle, exemple, valeur, onValeur }: {
  readonly libelle: string; readonly exemple: string; readonly valeur: string; readonly onValeur: (t: string) => void;
}) {
  return (
    <label className={`${st.champ} ${st.champMots}`}>
      <span>{libelle}</span>
      <input type="text" autoComplete="off" placeholder={exemple} value={valeur} maxLength={PROJET_MOTS_MAX} onChange={(e) => onValeur(e.target.value)} />
    </label>
  );
}

export function SaisieDuProjet({ p, s }: { readonly p: Projet; readonly s: SyntheseBanque }) {
  const max = s.dureeMax.statut === 'refuse' ? null : s.dureeMax.valeur;
  const duree = (n: number | null): number => Math.max(1, Math.min(Math.round(n ?? 1), max ?? 30));
  return (
    <>
      <Nombre libelle="Prix du bien" unite="€" valeur={p.prix} onValeur={(prix) => modifierLeProjet({ prix })} />
      <Nombre libelle="Frais de notaire" unite="%" valeur={p.notairePourcent} onValeur={(n) => modifierLeProjet({ notairePourcent: n ?? 0 })} />
      <Nombre libelle="Travaux" unite="€" valeur={p.travaux} onValeur={(n) => modifierLeProjet({ travaux: n ?? 0 })} />
      <Nombre libelle="Garantie, dossier" unite="€" valeur={p.garantie} onValeur={(n) => modifierLeProjet({ garantie: n ?? 0 })} />
      <Nombre libelle="Apport" unite="€" valeur={p.apport} onValeur={(n) => modifierLeProjet({ apport: n ?? 0 })} />
      {/* La règle borne la durée : au-delà, la capacité affichée serait un leurre. */}
      <Nombre libelle={max === null ? 'Durée' : `Durée, ${max} au plus`} unite="ans" valeur={p.dureeAnnees} onValeur={(n) => modifierLeProjet({ dureeAnnees: duree(n) })} />
      <Nombre libelle="Taux avec assurance" unite="%" valeur={p.tauxPourcent} onValeur={(n) => modifierLeProjet({ tauxPourcent: n ?? 0 })} />
      <p className={st.aide}>
        <span>Taux et règle</span>
        <Info libelle="D’où viennent le taux et la règle">
          Taux de départ&nbsp;: {TAUX_CREDIT_DE_DEPART.source}. Mets celui qu’on te propose.
          {s.tauxEffort.statut !== 'refuse' && <> Règle du HCSF&nbsp;: {pct(s.tauxEffort.valeur)} des revenus au plus pour toutes les mensualités, assurance comprise{max !== null && <>, sur {max} ans au plus</>}.</>}
          {' '}Ton projet et ton foyer sont enregistrés avec tes données.
        </Info>
      </p>
    </>
  );
}

export function SaisieDuFoyer({ p }: { readonly p: Projet }) {
  const id = useId();
  return (
    <>
      <Onglets
        idGroupe={id} libelle="Emprunteurs" segmente actif={p.aDeux ? 'deux' : 'seul'} onChange={(v) => modifierLeProjet({ aDeux: v === 'deux' })}
        onglets={[{ id: 'seul', libelle: 'Seul' }, { id: 'deux', libelle: 'À deux' }]}
      />
      <div role="tabpanel" id={`${id}-panneau-${p.aDeux ? 'deux' : 'seul'}`} aria-labelledby={`${id}-${p.aDeux ? 'deux' : 'seul'}`}>
        {p.aDeux && (
          <>
            <Nombre libelle="Autre revenu" unite="€ / mois" valeur={p.autreRevenu} onValeur={(n) => modifierLeProjet({ autreRevenu: n ?? 0 })} />
            <Mots libelle="Son métier" exemple="salarié en CDI" valeur={p.coEmprunteur} onValeur={(coEmprunteur) => modifierLeProjet({ coEmprunteur })} />
          </>
        )}
        <Nombre libelle="Crédits en cours" unite="€ / mois" valeur={p.creditsEnCours} onValeur={(n) => modifierLeProjet({ creditsEnCours: n ?? 0 })} />
        <Nombre libelle="Loyer actuel" unite="€ / mois" valeur={p.loyer} onValeur={(n) => modifierLeProjet({ loyer: n ?? 0 })} />
        <Nombre libelle="Épargne restante" unite="€" valeur={p.epargne} onValeur={(epargne) => modifierLeProjet({ epargne })} />
        <Mots libelle="Ton expérience" exemple="6 ans, dont 4 salarié" valeur={p.experience} onValeur={(experience) => modifierLeProjet({ experience })} />
        <Mots libelle="Préavis du contrat" exemple="1 mois" valeur={p.preavis} onValeur={(preavis) => modifierLeProjet({ preavis })} />
      </div>
    </>
  );
}

export function ChoixDuRevenu({ p, s }: { readonly p: Projet; readonly s: SyntheseBanque }) {
  const nom = useId();
  const avis = s.revenuDesAvis;
  return (
    <div role="radiogroup" aria-label="Revenu de l’activité, par mois">
      <Choix nom={nom} titre="Depuis le début" lecture="depuis_le_debut" p={p} revenu={s.revenuDepuisLeDebut} precision="avis et attestations URSSAF" />
      <Choix
        nom={nom} lecture="avis" p={p} revenu={avis} precision="le plus prudent"
        titre={avis.statut === 'refuse' ? 'Avis d’imposition' : `Avis d’imposition ${listeDAnnees(avis.valeur.annees)}`}
      />
      <p className={st.aide}>
        <span>Ce que la banque retient</span>
        <Info libelle="Ce que la banque retient">
          Le revenu imposable, pas ton bénéfice, divisé par les mois d’activité. L’année en cours ne compte pour elle qu’une fois son avis d’imposition reçu.
        </Info>
      </p>
    </div>
  );
}

function Choix({ nom, titre, precision, lecture, p, revenu }: {
  readonly nom: string; readonly titre: string; readonly precision: string; readonly lecture: Projet['lecture'];
  readonly p: Projet; readonly revenu: Resolution<RevenuRetenu>;
}) {
  return (
    <label className={st.choix}>
      <input type="radio" name={nom} checked={p.lecture === lecture && revenu.statut !== 'refuse'} disabled={revenu.statut === 'refuse'} onChange={() => modifierLeProjet({ lecture })} />
      <span><b>{titre}</b><small>{revenu.statut === 'refuse' ? revenu.motif : `${revenu.valeur.mois} mois, ${precision}`}</small></span>
      {revenu.statut !== 'refuse' && <b className={st.num}><Montant>{eur(revenu.valeur.mensuel)}</Montant></b>}
    </label>
  );
}
