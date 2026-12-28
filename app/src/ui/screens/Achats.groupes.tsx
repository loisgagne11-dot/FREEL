import { Fragment, type ReactNode, useId, useState } from 'react';
import { confirmerTaux, definirLienDepense, definirRapprochement, modifierDepense, rapprocherMouvement, supprimerDepense } from '../../state/ecritures.achats';
import { type LigneAchat, type PageAchats, type PaiementANoter, billetSuppose } from '../../state/selecteurs.achats.page';
import { classerDepenses } from '../../state/ecritures.rangement';
import type { MouvementBancaire } from '../../domain/calculs/banque';
import { type Compte, libelleDuCompte } from '../../domain/calculs/comptes';
import { BILLET, PEAGE, categoriesProposees, estCategorieDepense, nomDeCategorie } from '../../domain/calculs/depenses.categories';
import { tvaContenue } from '../../domain/calculs/depenses.tva';
import { lienDe } from '../../domain/calculs/lienPiece';
import { LienPiece } from '../components/LienPiece';
import { Montant } from '../components/Montant';
import { type Signe, UnEtatALaFois } from '../components/UnEtatALaFois';
import { dateCourte, eurExact } from '../format';
import { APPAREIL, Trace, pluriel } from './Achats.carte';
import { EtatAuReleve, SupprimerDepense, libelleProvenance } from './Achats.gestes';
import { LigneQuiAttend } from './Releve.question';
import styles from './Achats.carte.module.css';

/**
 * Les groupes de la carte des achats (lot 102) : ce qui manque, ce qui attend,
 * ce qui est en ordre. Un à la fois, le montant de chacun toujours à l'écran.
 * Et la même liste par catégorie (lot 135), qui dit pourquoi chaque achat y est.
 */

/** Ce que l'écran sait faire d'un achat, une fois pour tous les groupes. */
export interface GestesAchat {
  readonly onOuvrir: (id: string) => void;
  readonly onCorriger: (id: string) => void;
  /** Dépose le fichier et le rattache ; rend le motif du refus, ou `null`. */
  readonly onPiece: (id: string, fichier: File) => Promise<string | null>;
}

export interface Contexte extends GestesAchat {
  readonly telephone: boolean;
  readonly comptes: readonly Compte[];
  readonly avecTva: boolean;
  /** L'année est dans le titre de la période : la répéter à chaque ligne l'alourdit. */
  readonly sansAnnee: boolean;
  readonly mouvementDe: (id: string) => MouvementBancaire | undefined;
  /** Par catégorie : la raison du classement et l'état de la pièce, à la place du compte et de la TVA. */
  readonly parCategorie?: boolean;
}

export function Groupes({ page, ...contexte }: Contexte & { readonly page: PageAchats }) {
  const { sansDate, piece, aNoter, aVerifier, enOrdre } = page;
  const { tvaPerdueFauteDePiece } = page.resume;
  const aRelier = aVerifier.filter((l) => l.attendue !== null).length;
  const aPreciser = aVerifier.length - aRelier;
  const groupe = (id: string, titre: string, signe: Signe, lignes: readonly LigneAchat[], sous: ReactNode) => (lignes.length === 0 ? [] : [{
    id, titre, signe, sous, montant: <Ttc m={lignes.reduce((s, l) => s + l.depense.montantTtc, 0)} />,
    contenu: <Achats lignes={lignes} {...contexte} />
  }]);
  return (
    <div className={styles.contenu}>
      <UnEtatALaFois dansUneCarte libelle="Achats par état" etats={[
        ...groupe('sansDate', 'Sans date de paiement', 'attente', sansDate, `${pluriel(sansDate.length, 'achat')}, dans aucune année ni déclaration`),
        ...groupe('piece', 'Il manque la pièce', 'souci', piece, (
          <>
            {pluriel(piece.length, 'achat')}
            {/* Le montant, parce que « pièce manquante » n'incite personne à chercher une facture. */}
            {tvaPerdueFauteDePiece > 0 && <>, <Montant>{eurExact(tvaPerdueFauteDePiece)}</Montant> de TVA non récupérable sans elle{piece.length > 1 ? 's' : ''}</>}
          </>
        )),
        ...(aNoter.length === 0 ? [] : [{
          id: 'aNoter', titre: 'Pas encore notés', signe: 'ajouter' as const, sous: `${pluriel(aNoter.length, 'paiement')} de ton relevé`,
          montant: <Ttc m={aNoter.reduce((s, p) => s - p.ligne.mouvement.montant, 0)} />,
          contenu: <ANoter paiements={aNoter} comptes={contexte.comptes} />
        }]),
        ...groupe('aVerifier', 'À vérifier', 'question', aVerifier, [
          aRelier > 0 ? `${pluriel(aRelier, 'achat')} à retrouver sur ton relevé` : '',
          aPreciser > 0 ? `${aRelier > 0 ? aPreciser : pluriel(aPreciser, 'achat')} à préciser` : ''
        ].filter((x) => x !== '').join(', ')),
        ...groupe('enOrdre', 'C’est en ordre', 'fait', enOrdre, `${pluriel(enOrdre.length, 'achat')} avec ${enOrdre.length > 1 ? 'leur' : 'sa'} pièce`)
      ]} />
    </div>
  );
}

const Ttc = ({ m }: { readonly m: number }) => <><Montant>{eurExact(m)}</Montant> <small>TTC</small></>;

/** Les lignes du relevé qui attendent une réponse sans être des achats : dites ici, traitées là-bas. */
export function AutresLignes({ nombre }: { readonly nombre: number }) {
  if (nombre === 0) return null;
  return (
    <p className={styles.ailleurs}>
      {nombre === 1
        ? '1 autre ligne du relevé attend ta réponse, sans être un achat.'
        : `${nombre} autres lignes du relevé attendent ta réponse, sans être des achats.`}{' '}
      <a href="#/tresorerie/releve">Répondre dans Trésorerie <span aria-hidden="true">›</span></a>
    </p>
  );
}

const Chevron = ({ ouvert }: { readonly ouvert: boolean }) => (
  <span className={styles.chevron} data-ouvert={ouvert}><Trace d="M6 9l6 6 6-6" /></span>
);

/** Une année entière peut compter des centaines d'achats : les premiers, puis le reste à la demande. */
const PREMIERS = 30;

function useSuite<T>(liste: readonly T[]): { readonly vus: readonly T[]; readonly suite: ReactNode } {
  const [tous, setTous] = useState(false);
  const caches = liste.length - PREMIERS;
  if (tous || caches <= 0) return { vus: liste, suite: null };
  return {
    vus: liste.slice(0, PREMIERS),
    suite: <button type="button" className={styles.lien} onClick={() => setTous(true)}>Voir les {caches} suivants</button>
  };
}

function ANoter({ paiements, comptes }: { readonly paiements: readonly PaiementANoter[]; readonly comptes: readonly Compte[] }) {
  const [dit, setDit] = useState<string | null>(null);
  const { vus, suite } = useSuite(paiements);
  return (
    <>
      {dit !== null && <p role="status" className={styles.note}>{dit}</p>}
      {/* La même question et les mêmes boutons qu'en Trésorerie : deux jeux de
          réponses pour une ligne finissaient par ne pas écrire la même chose. */}
      <ul className={styles.liste}>
        {vus.map(({ ligne, echeance }) => (
          <LigneQuiAttend key={ligne.mouvement.id} avecPiece ligne={ligne} echeance={echeance} onRepondu={setDit}
            compte={ligne.mouvement.compteId == null ? null : libelleDuCompte(comptes, ligne.mouvement.compteId)} />
        ))}
      </ul>
      {suite}
    </>
  );
}

export function Achats({ lignes, ...contexte }: Contexte & { readonly lignes: readonly LigneAchat[] }) {
  const [ouvertes, setOuvertes] = useState<ReadonlySet<string>>(new Set());
  const { vus, suite } = useSuite(lignes);
  const basculer = (id: string): void => setOuvertes((o) => {
    const n = new Set(o);
    if (!n.delete(id)) n.add(id);
    return n;
  });
  const { telephone, comptes, avecTva, parCategorie = false } = contexte;
  if (telephone) {
    return (
      <>
        <ul className={styles.liste}>
          {vus.map((l) => (
            <EnListe key={l.depense.id} ligne={l} {...contexte} ouverte={ouvertes.has(l.depense.id)} onBasculer={() => basculer(l.depense.id)} />
          ))}
        </ul>
        {suite}
      </>
    );
  }
  return (
    <>
      <div className={styles.defilement}>
        <table className={styles.tableau}>
          <thead>
            <tr>
              <th scope="col" className={styles.colDate}>Payé le</th>
              <th scope="col">Achat</th>
              <th scope="col" className={styles.colCategorie}>Catégorie</th>
              {parCategorie ? (
                <><th scope="col" className={styles.colPourquoi}>Pourquoi</th><th scope="col" className={styles.colPiece}>Pièce</th></>
              ) : (
                <>
                  <th scope="col" className={styles.colCompte}>{comptes.length > 0 ? 'Compte' : 'Relevé'}</th>
                  {avecTva && <th scope="col" className={styles.colTva}>TVA</th>}
                </>
              )}
              <th scope="col" className={styles.colMontant}>TTC</th>
              <th scope="col" className={parCategorie ? styles.colChevron : styles.colGeste}><span className={styles.horsEcran}>Geste</span></th>
            </tr>
          </thead>
          <tbody>
            {vus.map((l) => (
              <EnTableau key={l.depense.id} ligne={l} {...contexte} ouverte={ouvertes.has(l.depense.id)} onBasculer={() => basculer(l.depense.id)} />
            ))}
          </tbody>
        </table>
      </div>
      {suite}
    </>
  );
}

type PropsLigne = Contexte & { readonly ligne: LigneAchat; readonly ouverte: boolean; readonly onBasculer: () => void };

function EnTableau(props: PropsLigne) {
  const { ligne, comptes, avecTva, ouverte, onBasculer, parCategorie = false } = props;
  const { depense: d } = ligne;
  const id = useId();
  const piece = usePiece(d.id, props.onPiece);
  const tva = tvaDite(ligne);
  const question = <Question ligne={ligne} onCorriger={props.onCorriger} />;
  const colonnes = parCategorie || avecTva ? 7 : 6;
  return (
    <Fragment>
      {/* La ligne entière s'ouvre au clic ; le bouton du fournisseur est là pour le
          clavier et ne porte pas de gestionnaire, le clic remonte à la ligne. */}
      <tr className={styles.rangee} onClick={onBasculer}>
        <td className={d.payeeLe === null ? styles.ambre : undefined}>{d.payeeLe === null ? 'Date à saisir' : jourDit(d.payeeLe, props.sansAnnee)}</td>
        <td>
          <button type="button" className={styles.ouvrir} aria-expanded={ouverte} aria-controls={id}>
            <Nom ligne={ligne} />
            {pourquoi(ligne) !== '' && <small>{pourquoi(ligne)}</small>}
          </button>
        </td>
        <td><ChoixCategorie ligne={ligne} /></td>
        {parCategorie ? (
          <><td>{raisonDite(ligne)}</td><td><EtatPiece ligne={ligne} /></td></>
        ) : (
          <>
            <td>
              {comptes.length > 0 && <span>{compteDit(ligne, comptes)}</span>}
              <small className={ligne.attendue === null ? undefined : styles.ambre}>{releveDit(ligne)}</small>
            </td>
            {avecTva && <td><span><Montant>{tva[0]}</Montant></span>{tva[1] !== '' && <small><Montant>{tva[1]}</Montant></small>}</td>}
          </>
        )}
        <td className={styles.colMontant}><b><Montant>{eurExact(d.montantTtc)}</Montant></b></td>
        <td className={styles.colGeste}>
          <span className={styles.geste}>
            {d.payeeLe === null
              ? <button type="button" className={styles.bouton} onClick={(e) => { e.stopPropagation(); props.onCorriger(d.id); }}>Saisir la date</button>
              : d.justificatifId === null && !ouverte && !parCategorie && <ChoixFichier libelle="Joindre la pièce" ligne={ligne} piece={piece} />}
            <Chevron ouvert={ouverte} />
          </span>
        </td>
      </tr>
      {(ligne.attendue !== null || billetSuppose(ligne) || ligne.tva.motifNonRecuperable === 'a_preciser' || ligne.tva.motifNonRecuperable === 'taux_a_confirmer' || piece.retour !== null) && (
        <tr className={styles.sousRangee}><td /><td colSpan={colonnes - 1}>{piece.message}{question}</td></tr>
      )}
      {ouverte && (
        <tr id={id} className={styles.sousRangee}><td /><td colSpan={colonnes - 1}><SousLaLigne {...props} piece={piece} /></td></tr>
      )}
    </Fragment>
  );
}

function EnListe(props: PropsLigne) {
  const { ligne, ouverte, onBasculer } = props;
  const { depense: d } = ligne;
  const id = useId();
  const piece = usePiece(d.id, props.onPiece);
  return (
    <li className={styles.achat}>
      <button type="button" className={styles.ouvrir} aria-expanded={ouverte} aria-controls={id} onClick={onBasculer}>
        <span className={styles.enTete}><Nom ligne={ligne} /><b><Montant>{eurExact(d.montantTtc)}</Montant></b></span>
        <small>{d.payeeLe === null ? 'date à saisir' : jourDit(d.payeeLe, props.sansAnnee)}, {props.parCategorie === true ? d.libelle || 'sans libellé' : ligne.lue.categorie === null ? <span className={styles.ambre}>à classer</span> : nomDeCategorie(ligne.lue.categorie)}</small>
        <span className={styles.enTete}><EtatPiece ligne={ligne} /><Chevron ouvert={ouverte} /></span>
      </button>
      {props.parCategorie === true && <div className={styles.classement}><small>{raisonDite(ligne)}</small><ChoixCategorie ligne={ligne} /></div>}
      {piece.message}
      <Question ligne={ligne} onCorriger={props.onCorriger} />
      <div id={id} hidden={!ouverte}>{ouverte && <SousLaLigne {...props} piece={piece} />}</div>
    </li>
  );
}

const jourDit = (jour: string, sansAnnee: boolean): string =>
  (sansAnnee ? dateCourte(jour).replace(/\s\d{4}$/, '') : dateCourte(jour));

function Nom({ ligne: { depense: d, recurrente } }: { readonly ligne: LigneAchat }) {
  return (
    <b className={styles.nom}>
      {d.fournisseur || 'Fournisseur non renseigné'}
      {recurrente && <span role="img" aria-label="récurrente" title="récurrente">{' '}↻</span>}
    </b>
  );
}

function EtatPiece({ ligne: { depense: d } }: { readonly ligne: LigneAchat }) {
  return d.justificatifId === null
    ? <b className={styles.rouge}>pièce à joindre</b>
    : <b className={styles.vert}>pièce jointe</b>;
}

/** Ce que le libellé ajoute à la catégorie, ou rien : « Restaurant, Repas » disait deux fois la même chose. */
function pourquoi({ depense: d }: LigneAchat): string {
  const texte = d.libelle.trim();
  return [d.categorie ?? '', d.fournisseur.trim()].some((x) => x.toLowerCase() === texte.toLowerCase()) ? '' : texte;
}

/** Pourquoi l'achat est dans cette catégorie : sans la raison, un classement automatique se subit. */
function raisonDite({ depense: d, lue: { pourquoi: p } }: LigneAchat): string {
  switch (p.de) {
    case 'toi': return 'classé par toi';
    case 'revient': return 'comme la dépense qui revient';
    case 'achat': return `comme ton achat du ${jourDit(p.le, p.le.slice(0, 4) === d.payeeLe?.slice(0, 4))}`;
    case 'mot': return `« ${p.mot} » dans le libellé`;
    case 'doute': return 'RC Pro ou mutuelle ?';
    case 'rien': return 'rien ne dit ce que c’est';
  }
}

/** La catégorie se change sur la ligne : les achats du même marchand jamais classés la suivent. */
function ChoixCategorie({ ligne: { depense: d, lue } }: { readonly ligne: LigneAchat }) {
  return (
    <select className={styles.categorie} data-vide={lue.categorie === null} value={lue.categorie ?? ''}
      aria-label={`Catégorie, ${d.fournisseur || d.libelle || 'achat'}`}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => { if (estCategorieDepense(e.target.value)) classerDepenses(new Set([d.id]), e.target.value); }}>
      {lue.categorie === null && <option value="">À classer</option>}
      {categoriesProposees(lue.categorie).map((c) => <option key={c} value={c}>{nomDeCategorie(c)}</option>)}
    </select>
  );
}

const compteDit = (l: LigneAchat, comptes: readonly Compte[]): string =>
  // Un identifiant sans compte (fichier d'un autre appareil) se dit « inconnu » :
  // le taire laisserait croire à « non précisé ».
  libelleDuCompte(comptes, l.compteId) ?? (l.compteId === null ? 'Non précisé' : 'Compte inconnu');

function releveDit(l: LigneAchat): string {
  if (l.rapprochement === 'rapproche') return 'sur ton relevé';
  return l.rapprochement === 'en_attente' ? 'pas encore sur ton relevé' : 'sans relevé';
}

/** La TVA d'un achat, et pourquoi elle ne se récupère pas : un tiret ne disait ni l'un ni l'autre. */
function tvaDite(ligne: LigneAchat): readonly [string, string] {
  const { depense: d, tva, regimeTva } = ligne;
  if (billetSuppose(ligne)) return ['à préciser', ''];
  switch (tva.motifNonRecuperable) {
    case null: return [eurExact(tva.recuperable), 'récupérée'];
    case 'justificatif_manquant': return ['à récupérer', `${d.tauxSuppose === true ? 'environ ' : ''}${eurExact(tvaContenue(d.montantTtc, d.tauxTva))} avec la pièce`];
    case 'franchise': return d.tauxTva <= 0 ? ['sans TVA', ''] : ['non déductible', 'payé en franchise'];
    case 'transport': return ['non déductible', 'billet de transport'];
    case 'tva_etrangere': return ['non déductible', 'TVA étrangère'];
    case 'a_preciser': return ['à préciser', ''];
    case 'taux_a_confirmer': return ['à confirmer', eurExact(tvaContenue(d.montantTtc, d.tauxTva))];
    case 'taux_nul': return ['sans TVA', ''];
    case 'autoliquidation': return regimeTva === 'franchise'
      ? [eurExact(tva.aAutoliquider), 'à déclarer, non déductible']
      : [eurExact(0), `${eurExact(tva.aAutoliquider)} dus et déduits`];
  }
}

/** Ce que seul l'utilisateur sait : c'est bien cette ligne du relevé, ou c'est un billet. */
function Question({ ligne, onCorriger }: { readonly ligne: LigneAchat; readonly onCorriger: (id: string) => void }) {
  const { depense: d, attendue, tva } = ligne;
  const m = attendue?.mouvement ?? null;
  return (
    <>
      {(tva.motifNonRecuperable === 'a_preciser' || billetSuppose(ligne)) && (
        <p className={styles.question}>
          <span>Un billet (train, avion, taxi)&nbsp;? Sa TVA ne se récupère jamais.</span>
          <button type="button" className={styles.bouton} onClick={() => modifierDepense(d.id, { categorie: BILLET })}>Oui, un billet</button>
          <button type="button" className={styles.bouton} onClick={() => modifierDepense(d.id, { categorie: PEAGE })}>Non, péage ou parking</button>
        </p>
      )}
      {/* Noté depuis le relevé, qui ne dit pas la TVA : elle se lit sur la facture qu'on vient de joindre. */}
      {tva.motifNonRecuperable === 'taux_a_confirmer' && !billetSuppose(ligne) && (
        <p className={styles.question}>
          <span><Montant>{eurExact(tvaContenue(d.montantTtc, d.tauxTva))}</Montant> de TVA sur la facture&nbsp;?</span>
          <button type="button" className={styles.bouton} onClick={() => confirmerTaux(d.id)}>Oui</button>
          <button type="button" className={styles.bouton} onClick={() => onCorriger(d.id)}>Non, corriger</button>
        </p>
      )}
      {attendue !== null && (
        <p className={styles.question}>
          <span>{m === null ? 'Aucune ligne de ton relevé ne correspond.' : `Sur ton relevé : ${m.libelle || 'sans libellé'}, ${dateCourte(m.date)}. C’est lui ?`}</span>
          {m !== null && (
            <button type="button" className={styles.bouton}
              onClick={() => { rapprocherMouvement(m.id, d.id); definirRapprochement(d.id, 'rapproche'); }}>
              Oui, le relier
            </button>
          )}
          {/* Payé hors du compte relié : l'achat n'attend alors aucune opération. */}
          <button type="button" className={styles.bouton} onClick={() => definirRapprochement(d.id, 'sans_banque')}>Hors compte</button>
        </p>
      )}
    </>
  );
}

interface Piece {
  readonly deposer: (fichier: File) => void;
  readonly enCours: boolean;
  readonly retour: string | null;
  readonly message: ReactNode;
}

/** Déposer depuis la ligne ; un refus se dit sur place, sinon il passerait pour un dépôt réussi. */
function usePiece(id: string, onPiece: GestesAchat['onPiece']): Piece {
  const [enCours, setEnCours] = useState(false);
  const [retour, setRetour] = useState<string | null>(null);
  return {
    enCours, retour,
    message: retour === null ? null : <p role="alert" className={styles.rouge}>{retour}</p>,
    deposer: (fichier) => {
      setEnCours(true);
      void onPiece(id, fichier).then(setRetour).finally(() => setEnCours(false));
    }
  };
}

function ChoixFichier({ libelle, ligne, piece, photo = false, plein = false }: {
  readonly libelle: string; readonly ligne: LigneAchat; readonly piece: Piece;
  readonly photo?: boolean; readonly plein?: boolean;
}) {
  return (
    <label className={plein ? `${styles.bouton} ${styles.plein}` : styles.bouton} onClick={(e) => e.stopPropagation()}>
      {photo && <Trace d={APPAREIL} />}{libelle}
      <input
        type="file"
        className={styles.horsEcran}
        aria-label={`${libelle}, ${ligne.depense.fournisseur || ligne.depense.libelle}`}
        accept={photo ? 'image/*' : 'application/pdf,image/jpeg,image/png,image/heic,image/webp'}
        {...(photo ? { capture: 'environment' as const } : {})}
        disabled={piece.enCours}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) piece.deposer(f); }}
      />
    </label>
  );
}

/** Sous la ligne : ce qu'elle ne dit pas, et les gestes courants. Le reste est dans « Tout le détail ». */
function SousLaLigne({ ligne, telephone, comptes, avecTva, mouvementDe, onOuvrir, onCorriger, piece, parCategorie = false }: PropsLigne & { readonly piece: Piece }) {
  const { depense: d } = ligne;
  const [volet, setVolet] = useState<'lien' | 'releve' | null>(null);
  const basculer = (v: 'lien' | 'releve') => (): void => setVolet((x) => (x === v ? null : v));
  const m = mouvementDe(d.id);
  const taux = `${(d.tauxTva * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;
  const [tva, raison] = tvaDite(ligne);
  const sansPiece = d.justificatifId === null;
  const lien = lienDe(d);
  return (
    <div className={styles.dessous}>
      {telephone && sansPiece && (
        <div className={styles.deux}>
          <ChoixFichier libelle="Photographier" ligne={ligne} piece={piece} photo plein />
          <ChoixFichier libelle="Choisir un fichier" ligne={ligne} piece={piece} />
        </div>
      )}
      <dl className={styles.faits}>
        {telephone && <Fait nom="Pour">{d.libelle || 'sans libellé'}</Fait>}
        {telephone && avecTva
          ? <Fait nom={`TVA (${taux})`}><Montant>{raison === '' ? tva : `${tva}, ${raison}`}</Montant></Fait>
          : <Fait nom="Taux de TVA">{taux}</Fait>}
        {telephone && comptes.length > 0 && <Fait nom="Compte">{compteDit(ligne, comptes)}</Fait>}
        {!telephone && parCategorie && avecTva && <Fait nom="TVA"><Montant>{raison === '' ? tva : `${tva}, ${raison}`}</Montant></Fait>}
        {!telephone && parCategorie && comptes.length > 0 && <Fait nom="Compte">{compteDit(ligne, comptes)}</Fait>}
        <Fait nom="Pays du fournisseur">{libelleProvenance(d.provenance)}</Fait>
        {d.payeeLe !== null && (
          <Fait nom={`TVA au ${dateCourte(d.payeeLe)}`}>{ligne.regimeTva === 'franchise' ? 'en franchise' : 'tu en es redevable'}</Fait>
        )}
        <Fait nom="Sur ton relevé">{m === undefined ? releveDit(ligne) : `${m.libelle || 'sans libellé'}, ${dateCourte(m.date)}`}</Fait>
        {lien !== null && <Fait nom="Facture rangée ailleurs"><a href={lien} target="_blank" rel="noopener noreferrer">Ouvrir la facture</a></Fait>}
      </dl>
      <div className={styles.gestes}>
        {!telephone && sansPiece && <ChoixFichier libelle="Joindre la pièce" ligne={ligne} piece={piece} plein />}
        <button type="button" className={styles.bouton} onClick={() => onCorriger(d.id)}>Corriger</button>
        {!telephone && (
          <>
            <button type="button" className={styles.bouton} aria-expanded={volet === 'lien'} onClick={basculer('lien')}>
              {lien === null ? 'Coller un lien OneDrive' : 'Changer le lien'}
            </button>
            {ligne.rapprochement !== 'sans_banque' && (
              <button type="button" className={styles.bouton} aria-expanded={volet === 'releve'} onClick={basculer('releve')}>
                Changer la ligne du relevé
              </button>
            )}
          </>
        )}
        <button type="button" className={styles.bouton} onClick={() => onOuvrir(d.id)}>Tout le détail</button>
        {!telephone && <SupprimerDepense ligne={ligne} libelle="Supprimer" classe={styles.supprimer} onSupprimer={() => supprimerDepense(d.id)} />}
      </div>
      {volet === 'lien' && <LienPiece lien={lien} onEnregistrer={(l) => definirLienDepense(d.id, l)} />}
      {volet === 'releve' && (
        <div className={styles.volet}>
          <EtatAuReleve etat={d.rapprochement} onRapprocher={(e) => definirRapprochement(d.id, e)} />
          <a href="#/tresorerie/releve">Choisir une autre ligne dans Trésorerie <span aria-hidden="true">›</span></a>
        </div>
      )}
    </div>
  );
}

function Fait({ nom, children }: { readonly nom: string; readonly children: ReactNode }) {
  return <div><dt>{nom}</dt><dd>{children}</dd></div>;
}
