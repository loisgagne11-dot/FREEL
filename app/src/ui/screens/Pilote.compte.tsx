import { useMemo } from 'react';
import { joursEntre } from '../../domain/dates';
import type { DateISO } from '../../domain/types';
import type { Faits } from '../../state/schema';
import { impotAProvisionnerDe } from '../../state/selecteurs.impotCalendrier';
import { type LigneDuDu, type TresorerieDouzeMois, tresorerieDouzeMois } from '../../state/selecteurs.tresorerie';
import { useFaits } from '../../state/store';
import { AlerteFoyerIncomplet } from '../components/FoyerAIncompleter';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import { moisEtAnnee, moisSeul } from './Tresorerie.lecture';
import { JusquA } from './Pilote.jusquA';
import { BarreDesParts, Etat, Eur, Lien, type Ouvrir, type Part, Phrase, Porte, Titre, deMois, leJour, seNomme } from './Pilote.pieces';
import st from './Pilote.corps.module.css';
import p from './Pilote.pieces.module.css';

/*
 * Un seul calcul des douze mois pour « Ton compte » et « À faire » : refait deux
 * fois, il refaisait deux fois le planning de l'année.
 */
const memo = new WeakMap<Faits, TresorerieDouzeMois>();
export function douzeMois(faits: Faits): TresorerieDouzeMois {
  const connu = memo.get(faits);
  if (connu !== undefined) return connu;
  const t = tresorerieDouzeMois(faits, new Date());
  memo.set(faits, t);
  return t;
}

const RELEVE_A_JOUR_JOURS = 7;

const PARTS_DU_DU: Readonly<Record<LigneDuDu['cle'], Pick<Part, 'nom' | 'teinte'>>> = {
  impot: { nom: 'impôt', teinte: 'impot' }, urssaf: { nom: 'URSSAF', teinte: 'urssaf' },
  tva: { nom: 'TVA', teinte: 'tva' }, cfe: { nom: 'CFE', teinte: 'cfe' }
};
const ORDRE: readonly LigneDuDu['cle'][] = ['impot', 'urssaf', 'tva', 'cfe'];

/** L'état du compte en un signe et des mots — la ligne du téléphone et la carte disent le même. */
export function EtatDuCompte({ t }: { readonly t: TresorerieDouzeMois }) {
  const { dispo } = t.tresorerie;
  if (dispo < 0) return <Etat ton="mauvais">le dû dépasse ton solde</Etat>;
  if (t.foyerIncomplet !== null) return <Etat ton="attention">impôt non compté</Etat>;
  if (t.reserve <= 0) return null;
  return dispo >= t.reserve
    ? <Etat ton="bon">sécurité tenue</Etat>
    : <Etat ton="attention">sécurité entamée</Etat>;
}

/** La CFE, 1 % du compte, faisait un trait sans nom au bout de la barre : elle se lit avec la TVA. */
function partsProvisionnees(t: TresorerieDouzeMois): readonly Part[] {
  const de = (cle: LigneDuDu['cle']): number => t.du.find((l) => l.cle === cle)?.montant ?? 0;
  const reunies = de('tva') > 0 && de('cfe') > 0 && !seNomme(de('cfe'), t.tresorerie.solde);
  return ORDRE.filter((cle) => !(reunies && cle === 'cfe')).map((cle) => (reunies && cle === 'tva'
    ? { nom: 'TVA, CFE', teinte: 'tva', montant: de('tva') + de('cfe'), reunit: [de('tva'), de('cfe')] } : { ...PARTS_DU_DU[cle], montant: de(cle) }));
}

/**
 * « Ton compte » : la trésorerie nette, ce qui partira. Le découpage du solde et la
 * projection sont dans Trésorerie : les deux chiffres et la dernière ligne y
 * mènent, rien ne s'y redit. Seul l'impôt à provisionner s'ouvre ici.
 */
export function CarteCompte({ aujourdhui, onOuvrir, nue = false }: {
  readonly aujourdhui: DateISO; readonly onOuvrir: Ouvrir; readonly nue?: boolean;
}) {
  const faits = useFaits((e) => e.faits);
  const t = useMemo(() => douzeMois(faits), [faits]);
  const impot = useMemo(() => impotAProvisionnerDe(faits), [faits]);
  const { solde, dispo, provisions } = t.tresorerie;
  const releve = faits.mouvementsBancaires.reduce<DateISO | null>((d, m) => (d === null || m.date > d ? m.date : d), null);
  const ceMois = impot === null ? 0 : impot.mois.impot - impot.mois.preleve;
  return (
    <section className={nue ? p.nue : p.carte} aria-labelledby="ton-compte">
      <Titre id="ton-compte" lien={<Lien href="#/tresorerie">Trésorerie</Lien>} info={(
        <>
          <Phrase><b>Provisionné</b>&nbsp;: ce qui est sur ton compte mais partira en impôt, URSSAF, TVA et CFE.</Phrase>
          <Phrase>
            <b>Trésorerie nette</b>&nbsp;: le solde moins ce qui est provisionné.
            {t.reserve > 0 && <> Ta trésorerie de sécurité de <Montant>{eur(t.reserve)}</Montant> en fait partie.</>}
          </Phrase>
          {releve !== null && <Phrase><b>En banque</b>&nbsp;: d’après ton relevé du {leJour(releve, aujourdhui)} et ce que tu as noté depuis.</Phrase>}
        </>
      )}>Ton compte</Titre>
      <a className={st.solde} href="#/tresorerie">
        <b className={dispo >= 0 ? p.bon : p.mauvais}><Eur m={dispo} /></b>{' '}
        <span>de trésorerie nette, sur <Montant>{eur(solde)}</Montant> en banque</span>
      </a>
      {dispo >= 0 && (
        <BarreDesParts tout="Ton solde" parts={[
          { nom: 'trésorerie nette', teinte: 'toi', montant: dispo },
          ...partsProvisionnees(t)
        ]} />
      )}
      <p className={st.sous}>
        <span>
          <Montant>{eur(provisions)}</Montant> provisionnés
          {t.tresorerie.sansReponse >= 0.5 && <> · <a className={st.aJour} href="#/tresorerie/questions"><Montant>{eur(t.tresorerie.sansReponse)}</Montant> reçus, à confirmer</a></>}
          {/* Au-delà d'une semaine, un relevé ne dit plus le solde d'aujourd'hui : l'audit l'a vu à 18 jours. */}
          {releve !== null && joursEntre(releve, aujourdhui) > RELEVE_A_JOUR_JOURS
            && <> · <a className={st.aJour} href="#/tresorerie/releve">relevé à mettre à jour</a></>}
        </span><EtatDuCompte t={t} />
      </p>
      {t.foyerIncomplet !== null && <AlerteFoyerIncomplet manquants={t.foyerIncomplet} />}
      {impot !== null && (
        <Porte nom={`Impôt ${impot.annee} provisionné`} valeur={<Eur m={impot.reste} />} onOuvrir={() => onOuvrir('impot')}
          note={ceMois >= 0
            ? <><Eur m={ceMois} signe /> en {moisSeul(impot.mois.mois)}</>
            : <>part {deMois(moisSeul(impot.mois.mois))} déjà payée</>} />
      )}
      {t.foyerIncomplet === null && <LigneTenable t={t} besoin={faits.besoinMensuel} />}
    </section>
  );
}

/**
 * « Te verser 3 000 € par mois : oui » — la réponse, pas la courbe : « je
 * comprends rien à ce graph » (propriétaire, 22/12). La courbe est au clic.
 */
function LigneTenable({ t, besoin }: { readonly t: TresorerieDouzeMois; readonly besoin: number }) {
  const limite = t.moisContraignant === null ? null : moisEtAnnee(t.moisContraignant);
  if (besoin <= 0) {
    return <Porte nom="Te verser chaque mois" note="avec tes missions signées" valeur={<Eur m={t.versementTenable} />} href="#/tresorerie" />;
  }
  const tient = t.versementTenable >= besoin;
  return (
    <Porte href="#/tresorerie" nom={<>Te verser <Montant>{eur(besoin)}</Montant> par mois</>}
      note={tient ? <JusquA />
        : <><Montant>{eur(t.versementTenable)}</Montant> tenables avec tes missions signées{limite !== null && <>, à cause {deMois(limite)}</>}</>}
      valeur={tient ? <Etat ton="bon">oui</Etat> : <Etat ton="attention">pas encore</Etat>} />
  );
}
