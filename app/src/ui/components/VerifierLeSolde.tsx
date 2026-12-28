import { useId, useState } from 'react';
import { constaterSolde, oublierSoldeConstate, partirDuSoldeDeLaBanque } from '../../state/ecritures.soldeConstate';
import { ajouterJours, joursEntre } from '../../domain/dates';
import { dateDuJour } from '../../state/selecteurs';
import { type VerificationDuSolde, verificationDuSolde } from '../../state/selecteurs.reglages';
import { useFaits } from '../../state/store';
import { type DateISO, type Mois, euros } from '../../domain/types';
import { auCentime, eurExact } from '../format';
import { MOIS_LONGS, rangDuMois } from '../screens/Activite.missions.titre';
import { leJour } from '../screens/Pilote.pieces';
import { Montant } from './Montant';
import s from './VerifierLeSolde.module.css';

/** « 1 234,56 », « -120 », « −120 € » : un solde peut être négatif. */
function lireSolde(texte: string): number | null {
  const t = texte.replace(/[\s\u202f\u00a0€]/gu, '').replace('−', '-').replace(',', '.');
  return /^-?\d+(\.\d{1,2})?$/u.test(t) && Math.abs(Number(t)) <= 100_000_000 ? Number(t) : null;
}

const SIGNES = { egal: ['✓', s.bon], ecart: ['!', s.attention], a_verifier: ['?', s.neutre] } as const;

/** Où en est le solde face à la banque, en un signe et des mots : la même phrase à la Trésorerie et au relevé. */
export function EtatDeLaVerification({ v, aujourdhui, note }: {
  readonly v: VerificationDuSolde; readonly aujourdhui: DateISO; readonly note?: string | undefined;
}) {
  const [signe, teinte] = SIGNES[v.etat];
  const au = leJour(v.au, aujourdhui);
  return (
    <span className={s.etat}>
      <span className={`${s.signe} ${teinte}`} aria-hidden="true">{signe}</span>
      <span>
        <b>{v.etat === 'egal' ? <>Égal à ta banque au {au}</>
          : v.etat === 'a_verifier' ? <>Relevé du {au}, pas encore vérifié</>
            : <><Montant>{auCentime(Math.abs(v.ecart))}</Montant> de {v.ecart > 0 ? 'plus' : 'moins'} que ta banque au {au}</>}</b>
        <small>{note ?? (v.etat === 'egal' ? 'Toutes les lignes du relevé sont comptées' : v.etat === 'a_verifier' ? 'Compare avec le solde de ta banque' : 'Trouve d’où vient l’écart')}</small>
      </span>
    </span>
  );
}

const memeMois = (a: DateISO, b: DateISO): boolean => a.slice(0, 7) === b.slice(0, 7);

/** « du 3 au 19 août », « du 28 juillet au 19 août ». */
const duAu = (du: DateISO, au: DateISO, aujourdhui: DateISO): string =>
  `du ${memeMois(du, au) ? (Number(du.slice(8)) === 1 ? '1ᵉʳ' : String(Number(du.slice(8)))) : leJour(du, aujourdhui)} au ${leJour(au, aujourdhui)}`;

/**
 * La question posée une fois par relevé, et ce qu'on fait quand les deux chiffres
 * diffèrent. Le solde compte déjà toutes les lignes : un écart ne vient plus d'une
 * réponse qui manque, mais d'un fichier jamais importé ou d'un départ faux.
 */
export function VerifierLeSolde({ onPlusTard, onImporter }: { readonly onPlusTard?: () => void; readonly onImporter?: () => void }) {
  const faits = useFaits((e) => e.faits);
  const v = verificationDuSolde(faits);
  const [saisi, setSaisi] = useState('');
  const [refus, setRefus] = useState(false);
  const id = useId();
  const aujourdhui = dateDuJour();
  if (v === null) return null;
  const au = leJour(v.au, aujourdhui);

  if (v.etat === 'a_verifier') {
    return (
      <form className={s.bloc} onSubmit={(e) => {
        e.preventDefault();
        const lu = lireSolde(saisi);
        setRefus(lu === null);
        if (lu !== null) constaterSolde(v.au, euros(lu));
      }}>
        <label htmlFor={id}>Quel solde ta banque affiche-t-elle au {au}&nbsp;?</label>
        <div className={s.champ}>
          <input id={id} inputMode="text" autoComplete="off" value={saisi} aria-describedby={`${id}-aide`} aria-invalid={refus} placeholder="0,00"
            onChange={(e) => { setSaisi(e.target.value); setRefus(false); }} />
          <span aria-hidden="true">€</span>
        </div>
        <p id={`${id}-aide`}>C’est le solde après la dernière ligne du relevé.</p>
        {refus && <p role="alert" className={s.refus}>Écris un montant, par exemple 1 250,40.</p>}
        <button type="submit" className={`${s.bouton} ${s.plein}`}>Vérifier</button>
        {onPlusTard !== undefined && <button type="button" className={s.bouton} onClick={onPlusTard}>Plus tard</button>}
      </form>
    );
  }

  const corriger = <button type="button" className={s.lien} onClick={oublierSoldeConstate}>Corriger le solde de ma banque</button>;
  if (v.etat === 'egal') {
    return (
      <div className={s.bloc} role="status">
        <EtatDeLaVerification v={v} aujourdhui={aujourdhui} />
        {corriger}
      </div>
    );
  }
  // Du 28 mars au 25 avril, c'est avril qui manque : le mois du milieu.
  const mois = v.silence === null ? null : MOIS_LONGS[rangDuMois(ajouterJours(v.silence.du, Math.floor(joursEntre(v.silence.du, v.silence.au) / 2)).slice(0, 7) as Mois)] ?? null;
  return (
    <div className={s.bloc} role="status">
      <ul className={s.compte}>
        <li><span>FREEL, au {au}</span> <b><Montant>{eurExact(v.freel)}</Montant></b></li>
        <li><span>Ta banque</span> <b><Montant>{eurExact(v.banque ?? 0)}</Montant></b></li>
        <li className={s.total}><span>Écart</span> <b><Montant>{eurExact(-v.ecart)}</Montant></b></li>
      </ul>
      {v.silence !== null && (
        <span className={s.etat}>
          <span className={`${s.signe} ${s.attention}`} aria-hidden="true">!</span>
          <span><b>Aucune ligne {duAu(v.silence.du, v.silence.au, aujourdhui)}</b><small>Il manque peut-être un relevé.</small></span>
        </span>
      )}
      {onImporter !== undefined && <button type="button" className={`${s.bouton} ${s.plein}`} onClick={onImporter}>{mois === null ? 'Importer un autre relevé' : `Importer ${mois}`}</button>}
      <button type="button" className={s.bouton} onClick={partirDuSoldeDeLaBanque}>Partir du solde de ma banque</button>
      <p>«&nbsp;Partir du solde de ma banque&nbsp;» corrige ton solde de départ de <Montant>{auCentime(Math.abs(v.ecart))}</Montant>. Tes factures et tes dépenses ne changent pas.</p>
      {corriger}
    </div>
  );
}
