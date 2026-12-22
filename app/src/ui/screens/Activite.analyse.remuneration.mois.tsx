import { useId, useMemo, useState } from 'react';
import { type Mois, type Resolution, dateISO, euros } from '../../domain/types';
import type { CapaciteDuMois } from '../../domain/calculs/capaciteVersement';
import { useFaits } from '../../state/store';
import { dateDuJour } from '../../state/selecteurs';
import {
  debitsATrancherDuMois, releveCouvreLeMois, saisieEnDoublon, versementsDuMois
} from '../../state/selecteurs.remuneration';
import { marquerSansContrepartie, rapprocherMouvement } from '../../state/ecritures.achats';
import {
  ajouterMouvementDuCompte, remplacerSaisieParLeReleve, supprimerMouvementDuCompte
} from '../../state/ecritures.compte';
import { Montant } from '../components/Montant';
import { Sheet } from '../components/Sheet';
import { PartImpotDite, VirementAvecImpot } from '../components/VirementAvecImpot';
import { AvertirEcheance } from '../components/AvertirEcheance';
import { dateCourte, eur } from '../format';
import { moisEtAnnee } from './Tresorerie.lecture';
import st from './Activite.analyse.remuneration.module.css';

/**
 * Le détail d'un mois de « Rémunération : capacité et versé » (lot 70, T2) —
 * chargé à la demande : il porte deux écritures et un formulaire que la carte
 * n'a pas à télécharger pour être lue.
 *
 * Le propriétaire demandait « comment j'indique par mois ce que je me suis
 * versé ». Deux chemins existaient, loin de la carte : le relevé (« Rémunération
 * que je me suis versée ») et Trésorerie › Mouvements du compte. Ils
 * s'additionnent ; ce volet les réunit là où l'on voit le versé manquer, et
 * c'est lui qui empêche de les cumuler (`selecteurs.remuneration`).
 *
 * Les libellés du relevé sont choisis par un tiers : ils ne s'affichent qu'en
 * texte, et aucun geste ne se déduit d'eux.
 */
export function DetailDuMois({ m, onFermer, capacite = null }: {
  readonly m: Mois; readonly onFermer: () => void;
  /** Ce que le mois permettait de te verser ; `null` quand l'appelant ne le connaît pas. */
  readonly capacite?: Resolution<CapaciteDuMois> | null;
}) {
  const faits = useFaits((e) => e.faits);
  const versements = useMemo(() => versementsDuMois(faits, m), [faits, m]);
  const debits = useMemo(() => debitsATrancherDuMois(faits, m), [faits, m]);
  const couvert = releveCouvreLeMois(faits, m);
  const total = versements.reduce((s, v) => s + v.montant, 0);
  // La ligne dont on demande que faire d'une saisie qui la doublerait.
  const [enDoublon, setEnDoublon] = useState<string | null>(null);
  // Le débit dont on demande s'il n'est pas l'échéance de même montant.
  const [enSuspens, setEnSuspens] = useState<{ readonly id: string; readonly classer: () => void } | null>(null);
  const [refus, setRefus] = useState<string | null>(null);
  // La ligne dont on saisit la part d'impôt, comptée ou à trancher.
  const [avecImpot, setAvecImpot] = useState<string | null>(null);
  const formulaire = (id: string) => {
    const mouvement = faits.mouvementsBancaires.find((mv) => mv.id === id);
    return mouvement === undefined ? null : <VirementAvecImpot mouvement={mouvement} onFini={() => setAvecImpot(null)} />;
  };
  const nom = moisEtAnnee(m);

  const versementAMoi = (id: string): void => {
    if (saisieEnDoublon(faits, id) !== null) { setEnDoublon(id); return; }
    marquerSansContrepartie(id, 'remuneration');
  };

  return (
    <Sheet ouvert titre={`Versable et versé, ${nom}`} onFermer={onFermer}
      pied={<button type="button" className={st.geste} onClick={onFermer}>Fermer</button>}>
      <div className={st.plan}>
        {/* Une phrase, pas un repère : en sous-titre du volet, elle prenait la
            chasse fixe des repères courts (« 2026 · … ») et passait sur trois lignes. */}
        <p className={st.note}>Ce que tu t’es versé ce mois-là, et ton relevé à trancher.</p>
        {capacite !== null && <CalculDuVersable c={capacite} />}
        <section>
          <h3 className={st.titreBloc}>Versements comptés</h3>
          {versements.length === 0 ? (
            <p className={st.note}>Aucun versement compté ce mois-ci.</p>
          ) : (
            <>
              <ul className={st.liste}>
                {versements.map((v) => (
                  <li key={v.id} className={st.ligne}>
                    <span className={st.libelle}>
                      {v.libelle === '' ? 'Versement à moi' : v.libelle}
                      <small>
                        {v.origine === 'releve' ? 'Ton relevé' : 'Saisi à la main'} · {dateCourte(v.date)}
                        {v.impot !== null && <> · en plus, <PartImpotDite part={v.impot} /></>}
                      </small>
                    </span>
                    <b><Montant>{eur(v.montant)}</Montant></b>
                    {avecImpot === v.id ? formulaire(v.id) : <span className={st.gestes}>
                      {v.origine === 'releve' ? (
                        <>
                          <button type="button" className={st.discret}
                            aria-label={`${v.impot === null ? 'Il comprend de l’impôt' : 'Changer la part d’impôt'} — ligne du ${dateCourte(v.date)}`}
                            onClick={() => setAvecImpot(v.id)}>
                            {v.impot === null ? 'Il comprend de l’impôt' : 'Changer la part d’impôt'}
                          </button>
                          <button type="button" className={st.discret}
                            aria-label={`Ce n’est pas un versement — ligne du ${dateCourte(v.date)}`}
                            onClick={() => marquerSansContrepartie(v.id, null)}>
                            Ce n’est pas un versement
                          </button>
                        </>
                      ) : (
                        <button type="button" className={st.discret}
                          aria-label={`Retirer la saisie du ${dateCourte(v.date)}`}
                          onClick={() => supprimerMouvementDuCompte(v.id)}>
                          Retirer
                        </button>
                      )}
                    </span>}
                  </li>
                ))}
              </ul>
              <p className={st.total}><span>Versé en {nom}</span><Montant>{eur(total)}</Montant></p>
            </>
          )}
        </section>

        {couvert ? (
          <p className={st.note}>
            Ton relevé couvre ce mois : un versement s’y lit, il ne se saisit pas — saisi en plus, il compterait
            deux fois.{debits.length > 0 && ' Tranche-le parmi les débits ci-dessous.'}
          </p>
        ) : (
          <AjouterUnVersement m={m} />
        )}

        {faits.mouvementsBancaires.length > 0 && (
          <section>
            <h3 className={st.titreBloc}>Débits du relevé à trancher</h3>
            {refus !== null && <p role="alert" className={st.note}>{refus}</p>}
            {debits.length === 0 ? (
              <p className={st.note}>Aucun débit en attente ce mois-ci.</p>
            ) : (
              <ul className={st.liste}>
                {debits.map(({ mouvement: d, ressembleA, echeance }) => {
                  const doublon = enDoublon === d.id ? saisieEnDoublon(faits, d.id) : null;
                  const precision = `${dateCourte(d.date)}, ${eur(Math.abs(d.montant))}`;
                  const saufEcheance = (classer: () => void): void => {
                    if (echeance === null) classer(); else setEnSuspens({ id: d.id, classer });
                  };
                  return (
                    <li key={d.id} className={st.ligne}>
                      <span className={st.libelle}>
                        {d.libelle === '' ? 'Sans libellé' : d.libelle}
                        <small>
                          {dateCourte(d.date)}
                          {ressembleA === 'echeance' && ' · même montant qu’une échéance'}
                          {ressembleA === 'depense' && ' · même montant qu’une dépense non rapprochée'}
                        </small>
                      </span>
                      <b><Montant>{eur(d.montant)}</Montant></b>
                      {doublon !== null ? (
                        <div className={st.doublon} role="group" aria-label="Une saisie porte déjà ce versement">
                          Tu as saisi à la main <Montant>{eur(Math.abs(doublon.montant))}</Montant> le
                          {' '}{dateCourte(doublon.date)}. Gardés tous les deux, ce versement compterait deux fois.
                          <span className={st.gestes}>
                            <button type="button" className={st.geste}
                              onClick={() => { remplacerSaisieParLeReleve(doublon.id, d.id); setEnDoublon(null); }}>
                              Remplacer ma saisie par cette ligne
                            </button>
                            <button type="button" className={st.discret}
                              onClick={() => { marquerSansContrepartie(d.id, 'remuneration'); setEnDoublon(null); }}>
                              Ce sont deux versements
                            </button>
                            {/* Le bouton touché vient de disparaître : le focus va au choix
                                sans conséquence, plutôt que de retomber hors du volet
                                (même règle que `ConfirmationSurPlace`). */}
                            <button type="button" className={st.discret} autoFocus onClick={() => setEnDoublon(null)}>
                              Annuler
                            </button>
                          </span>
                        </div>
                      ) : enSuspens?.id === d.id && echeance !== null ? (
                        <AvertirEcheance
                          echeance={echeance}
                          classes={{ cadre: st.doublon, gestes: st.gestes, geste: st.geste }}
                          onPointer={() => { setRefus(rapprocherMouvement(d.id, echeance.id)); setEnSuspens(null); }}
                          onQuandMeme={() => { enSuspens.classer(); setEnSuspens(null); }}
                          onAnnuler={() => setEnSuspens(null)}
                        />
                      ) : avecImpot === d.id ? formulaire(d.id) : (
                        <span className={st.gestes}>
                          <button type="button" className={st.geste}
                            aria-label={`C’est un versement à moi — ${precision}`}
                            onClick={() => saufEcheance(() => versementAMoi(d.id))}>
                            C’est un versement à moi
                          </button>
                          <button type="button" className={st.geste}
                            aria-label={`Versement à moi, impôt compris — ${precision}`}
                            onClick={() => saufEcheance(() => setAvecImpot(d.id))}>
                            Versement à moi, impôt compris
                          </button>
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            {debits.length > 0 && <p className={st.note}>
              Tous les débits du mois sur lesquels tu n’as rien dit, sans tri sur leur libellé. Ceux qui ont le
              montant d’une échéance ou d’une dépense passent en dernier.
            </p>}
          </section>
        )}
      </div>
    </Sheet>
  );
}

function dernierJour(m: Mois): string {
  const [a, mo] = m.split('-').map(Number);
  return `${m}-${String(new Date(Date.UTC(a ?? 0, mo ?? 1, 0)).getUTCDate()).padStart(2, '0')}`;
}

/** Aujourd'hui si le mois est en cours, son dernier jour sinon : la date proposée reste dans le mois. */
function dateProposee(m: Mois): string {
  const aujourdhui = dateDuJour();
  return aujourdhui.startsWith(m) ? aujourdhui : dernierJour(m);
}

/**
 * La saisie à la main, offerte seulement sur un mois qu'aucun relevé ne couvre :
 * c'est le même mouvement du compte que Trésorerie › Mouvements du compte
 * (`versementASoi`), daté dans le mois choisi — `dateDuJour()` aurait rangé un
 * versement de mars en décembre.
 */
function AjouterUnVersement({ m }: { readonly m: Mois }) {
  const id = useId();
  const [date, setDate] = useState(() => dateProposee(m));
  const [montant, setMontant] = useState('');
  const [libelle, setLibelle] = useState('');
  const valeur = Number(montant);
  const valide = date.startsWith(m) && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(valeur) && valeur > 0;

  return (
    <section>
      <h3 className={st.titreBloc}>Ajouter un versement</h3>
      <form
        className={st.formulaire}
        onSubmit={(e) => {
          e.preventDefault();
          if (!valide) return;
          ajouterMouvementDuCompte({ date: dateISO(date), montant: valeur, nature: 'versementASoi', libelle });
          setMontant(''); setLibelle('');
        }}
      >
        <p className={st.champ}>
          <label htmlFor={`${id}-date`}>Date</label>
          <input id={`${id}-date`} type="date" min={`${m}-01`} max={dernierJour(m)} value={date} onChange={(e) => setDate(e.target.value)} />
        </p>
        <p className={st.champ}>
          <label htmlFor={`${id}-montant`}>Montant</label>
          <input id={`${id}-montant`} type="number" inputMode="decimal" step="0.01" min={0}
            value={montant} onChange={(e) => setMontant(e.target.value)} />
        </p>
        <p className={`${st.champ} ${st.large}`}>
          <label htmlFor={`${id}-libelle`}>Libellé (facultatif)</label>
          <input id={`${id}-libelle`} type="text" maxLength={120} value={libelle} onChange={(e) => setLibelle(e.target.value)} />
        </p>
        <button type="submit" className={st.geste} disabled={!valide}>Ajouter ce versement</button>
      </form>
      <p className={st.note}>Aucun relevé ne couvre ce mois : ce que tu saisis ici est compté dans ton versé et ton solde.</p>
    </section>
  );
}

/**
 * Le versable du mois, en équation : la barre dit combien, ces lignes disent
 * pourquoi. L'impôt y est la part du mois dans celui de l'année projetée.
 */
function CalculDuVersable({ c }: { readonly c: Resolution<CapaciteDuMois> }) {
  if (c.statut === 'refuse') return <p className={st.note}>Versable non calculé&nbsp;: {c.motif}</p>;
  const v = c.valeur;
  const lignes: readonly (readonly [string, number])[] = [
    ['Encaissé, hors taxes', v.encaisse], ['− Cotisations et CFP', euros(v.charges - (v.impotLiberatoire ?? 0))],
    ...(v.impotLiberatoire === null || v.impotLiberatoire === 0 ? [] : [['− Impôt sur le revenu, versement libératoire', v.impotLiberatoire] as const]),
    ...(v.impot === null || v.impot === 0 ? [] : [['− Impôt sur le revenu, sa part de l’année', v.impot] as const]),
    ['− Dépenses et CFE', v.depenses]
  ];
  const ecart = (v.verse ?? 0) - Math.max(0, v.capacite);
  return (
    <section>
      <h3 className={st.titreBloc}>Ce que le mois te laissait</h3>
      <ul className={st.liste}>
        {lignes.map(([nom, montant]) => <li key={nom} className={st.ligne}><span>{nom}</span><b><Montant>{eur(montant)}</Montant></b></li>)}
      </ul>
      <p className={st.total}><span>= Versable{v.impot === null ? ', avant impôt' : ''}</span><Montant>{eur(v.capacite)}</Montant></p>
      {ecart > 0 && <p className={st.note}>Tu t’es versé <Montant>{eur(ecart)}</Montant> de plus que ce versable.</p>}
      {v.impot === null && <p className={st.note}>◇ L’impôt sur le revenu ne se calcule pas tant que ton foyer fiscal est incomplet.</p>}
    </section>
  );
}
