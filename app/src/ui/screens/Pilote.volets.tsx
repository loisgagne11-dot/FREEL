import { type ReactNode, useEffect, useMemo } from 'react';
import type { SujetATraiter } from '../../domain/calculs/aTraiter';
import type { DateISO, Mois } from '../../domain/types';
import type { Faits } from '../../state/schema';
import { dateDuJour } from '../../state/selecteurs';
import { facturesAEncaisser } from '../../state/selecteurs.aEncaisser';
import { activiteDeLAnnee, capaciteDeLAnneeSuivante } from '../../state/selecteurs.activite.annee';
import { beneficeNetDeLAnnee, comparaisonAnPasse } from '../../state/selecteurs.analyse';
import { cfeDeLAnnee } from '../../state/selecteurs.analyse.detail';
import { type EtatEtape, clotureDuMois } from '../../state/selecteurs.cloture';
import { depassementDuSeuil, facturesAttenduesDansLAnnee } from '../../state/selecteurs.depassement';
import { type PartDeFacture, facturesRecuesDuMois } from '../../state/selecteurs.factureRecue';
import { impotAProvisionnerDe } from '../../state/selecteurs.impotCalendrier';
import { recuDe } from '../../state/selecteurs.rapprochement';
import { plafondDeLAnnee } from '../../state/selecteurs.tresorerie';
import { useFaits } from '../../state/store';
import { sousRouteDeLaCloture } from '../adressePlanning';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { Sheet } from '../components/Sheet';
import { dateLongue, eur, formaterJours } from '../format';
import { useTelephone } from '../useTelephone';
import { CarteAnnee, ecartAuSeuil, nomDuSeuil } from './Pilote.annee';
import { CarteCompte } from './Pilote.compte';
import { AFaire } from './Pilote.decisions';
import { ListeFinDAnnee } from './Pilote.finDAnnee';
import { type CleVolet, Equation, Etat, Eur, Ligne, type Ouvrir, Phrase, Retraits, deMois, leJour } from './Pilote.pieces';
import { CarteSemaine, moisACloturer } from './Pilote.semaine';
import { moisSeul } from './Tresorerie.lecture';
import st from './Pilote.corps.module.css';
import p from './Pilote.pieces.module.css';

/**
 * Ce que le Pilote ouvre au clic (décision 43). Au téléphone, les cartes du
 * bureau s'y ouvrent entières ; partout, les soustractions qui font un chiffre.
 */
const CARTES: readonly CleVolet[] = ['aFaire', 'compte', 'semaine', 'annee'];
const TITRES: Readonly<Record<CleVolet, string>> = {
  facture: 'Bénéfice après impôt de la facture', impot: 'Impôt provisionné', paiements: 'Ce qui doit arriver',
  cloture: 'Clôturer le mois', benefice: 'Bénéfice après impôt', ca: 'Chiffre d’affaires et journées',
  seuil: 'Le seuil de CA micro', depassement: 'Ce qui fait dépasser le seuil', finDAnnee: 'Avant le 31 décembre',
  aFaire: 'À faire', compte: 'Ton compte', semaine: 'Cette semaine', annee: 'Ton année'
};

export function VoletDuPilote({ cle, depuis, sujets, onOuvrir, onRevenir, onFermer }: {
  readonly cle: CleVolet;
  /** Le volet d'où l'on vient, pour y revenir ; `null` : la page. */
  readonly depuis: CleVolet | null;
  readonly sujets: readonly SujetATraiter[] | null;
  readonly onOuvrir: Ouvrir;
  readonly onRevenir: () => void;
  readonly onFermer: () => void;
}) {
  const faits = useFaits((e) => e.faits);
  const telephone = useTelephone();
  const aujourdhui = dateDuJour();
  const v = useMemo(
    () => (CARTES.includes(cle) || cle === 'finDAnnee' ? null : detailDe(cle, faits, aujourdhui)), [cle, faits, aujourdhui]
  );
  const titre = v?.titre ?? TITRES[cle];
  /* Le volet reste monté quand son contenu change : l'élément qui avait le focus
     disparaît avec lui, et la tabulation repartirait de la page derrière. */
  useEffect(() => {
    if (document.activeElement === null || document.activeElement === document.body) {
      document.querySelector<HTMLElement>('[role="dialog"]')?.focus();
    }
  }, [cle]);
  const carte = { aujourdhui, onOuvrir, nue: true };
  return (
    <Sheet ouvert titre={titre} variante={telephone ? 'volet' : 'panneau'} onFermer={onFermer}>
      <div className={st.volet} key={cle}>
        {depuis !== null && (
          <button type="button" className={st.retour} onClick={onRevenir}><span aria-hidden="true">‹&nbsp;</span>{TITRES[depuis]}</button>
        )}
        {/* Au téléphone, le volet cache son en-tête : le titre s'écrit dans le
            contenu, muet pour qui l'a déjà entendu. Les cartes ont le leur. */}
        {telephone && !CARTES.includes(cle) && <p className={p.tete} aria-hidden="true">{titre}</p>}
        {cle === 'aFaire' && <AFaire sujets={sujets} aujourdhui={aujourdhui} onOuvrir={onOuvrir} entiere />}
        {cle === 'compte' && <CarteCompte {...carte} />}
        {cle === 'semaine' && <CarteSemaine {...carte} />}
        {cle === 'annee' && <CarteAnnee onOuvrir={onOuvrir} nue />}
        {cle === 'finDAnnee' && <ListeFinDAnnee />}
        {v !== null && (
          <>
            <div className={p.surtitre}>{v.surtitre}{v.info !== null && <Info libelle={`Comprendre : ${titre}`}>{v.info}</Info>}</div>
            <p className={p.nombre}>{v.nombre}</p>
            {v.corps}
          </>
        )}
      </div>
    </Sheet>
  );
}

interface Detail {
  readonly titre: string;
  readonly surtitre: string;
  readonly info: ReactNode | null;
  readonly nombre: ReactNode;
  readonly corps: ReactNode;
}

const taux = (r: number): string => `${(r * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })}\u00a0%`;
const tauxCourt = (r: number): string => `${(r * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })}\u00a0%`;
const refus = (titre: string, motif: string): Detail =>
  ({ titre, surtitre: '', info: null, nombre: '—', corps: <p className={p.texte}>{motif}</p> });

function detailDe(cle: CleVolet, faits: Faits, aujourdhui: DateISO): Detail {
  switch (cle) {
    case 'facture': return detailFacture(faits, aujourdhui);
    case 'impot': return detailImpot(faits);
    case 'paiements': return detailPaiements(faits, aujourdhui);
    case 'cloture': return detailCloture(faits, aujourdhui);
    case 'benefice': return detailBenefice(faits, aujourdhui);
    case 'ca': return detailCa(faits, aujourdhui);
    case 'depassement': return detailDepassement(faits, aujourdhui);
    default: return detailSeuil(faits, aujourdhui);
  }
}

/* ── La facture ─────────────────────────────────────────────────────────── */

function detailFacture(faits: Faits, aujourdhui: DateISO): Detail {
  const f = facturesRecuesDuMois(faits);
  const i = impotAProvisionnerDe(faits);
  const mois = moisSeul(f.mois);
  const seule = f.factures.length === 1 ? f.factures[0] : undefined;
  const r = f.reste;
  const versement = r?.versements.length === 1 ? r.versements[0] : undefined;
  return {
    titre: seule === undefined ? 'Bénéfice après impôt des factures reçues' : TITRES.facture,
    surtitre: seule === undefined ? `${f.factures.length} factures en ${mois}` : `${seule.clientNom} · ${seule.numero}`,
    info: i !== null && f.tauxImpot !== null ? (
      <Phrase>
        Le taux de {taux(f.tauxImpot)} est celui de ton simulateur&nbsp;: <Montant>{eur(i.impotAnneeProjetee)}</Montant> d’impôt
        prévus sur <Montant>{eur(i.caProjete)}</Montant> de CA HT projeté au 31 décembre.
      </Phrase>
    ) : null,
    nombre: f.aToi === null ? '—' : <Eur m={f.aToi} />,
    corps: (
      <>
        {f.factures.map((x) => <SoustractionDeFacture key={x.id} f={x} aujourdhui={aujourdhui} tauxImpot={f.tauxImpot} nommee={seule === undefined} />)}
        {r !== null && (
          <>
            {seule === undefined && <p className={p.bloc}>Ce qu’il t’en reste</p>}
            <Equation>
              {seule === undefined && f.aToi !== null && <Ligne nom={`Bénéfice après impôt de ces ${f.factures.length} factures`}><Eur m={f.aToi} /></Ligne>}
              <Retraits lignes={[
                ...(r.avoirs === 0 ? [] : [{ nom: r.avoirLe === null ? 'Avoirs remboursés, leur part' : `Avoir remboursé le ${leJour(r.avoirLe, aujourdhui)}, sa part`, montant: r.avoirs }]),
                { nom: `Dépenses ${deMois(mois)}`, montant: r.depenses },
                { nom: versement === undefined ? `Versé sur ton compte perso en ${mois}` : `Versé sur ton compte perso le ${leJour(versement.date, aujourdhui)}`, montant: r.verse },
                ...(r.aLaisser > 0 ? [{ nom: 'À laisser sur ton compte', montant: r.aLaisser }] : [])
              ]} />
              <Ligne nom={`= Reste à te verser en ${mois}`} total><Eur m={r.encoreVersable} /></Ligne>
            </Equation>
            {/* Versé plus que ta part : le zéro s'explique, il ne se déduit pas. */}
            {r.reste < 0 && <p className={p.texte}>Tu t’es déjà versé <Montant>{eur(-r.reste)}</Montant> de plus que ce qui te restait {deMois(mois)}.</p>}
          </>
        )}
      </>
    )
  };
}

function SoustractionDeFacture({ f, aujourdhui, tauxImpot, nommee }: {
  readonly f: PartDeFacture; readonly aujourdhui: DateISO; readonly tauxImpot: number | null; readonly nommee: boolean;
}) {
  return (
    <>
      {nommee && <p className={p.bloc}>{f.clientNom} · {f.numero}</p>}
      <Equation>
        <Ligne nom={`Reçu le ${leJour(f.recueLe, aujourdhui)}`}><Eur m={f.recu} /></Ligne>
        <Retraits lignes={[
          { nom: 'TVA due', montant: f.tva },
          { nom: `URSSAF et CFP${f.horsTaxes > 0 ? `, ${tauxCourt(f.urssaf / f.horsTaxes)}` : ''}`, montant: f.urssaf },
          ...(f.impot === null ? [] : [{ nom: tauxImpot === null ? 'Impôt' : `Impôt, ${taux(tauxImpot)} du hors taxes`, montant: f.impot }])
        ]} />
        {f.aToi !== null && <Ligne nom="= Bénéfice après impôt" total><Eur m={f.aToi} /></Ligne>}
      </Equation>
    </>
  );
}

/* ── L'impôt ────────────────────────────────────────────────────────────── */

function detailImpot(faits: Faits): Detail {
  const i = impotAProvisionnerDe(faits);
  if (i === null) return refus(TITRES.impot, 'Le simulateur n’a pas de quoi calculer ton impôt.');
  const mois = moisSeul(i.mois.mois);
  const duMois = i.mois.impot - i.mois.preleve;
  return {
    titre: TITRES.impot,
    surtitre: `Revenus ${i.annee}`,
    info: (
      <>
        <Phrase>
          Ton simulateur prévoit ≈ <Montant>{eur(i.impotAnneeProjetee)}</Montant> d’impôt pour {i.annee}, sur{' '}
          <Montant>{eur(i.caProjete)}</Montant> de CA HT projeté au 31 décembre
          {i.caProjete > 0 && <>&nbsp;: {taux(i.impotAnneeProjetee / i.caProjete)} de chaque euro encaissé</>}.
        </Phrase>
        <Phrase><b>Déjà prélevé</b>&nbsp;: tout ce qui est sorti de ton compte pro pour l’impôt {i.annee}, prélèvement ou virement. Une même somme ne compte qu’une fois.</Phrase>
        <Phrase>Seuls les paiements qui règlent {i.annee} sont retirés, pas ceux des années d’avant.</Phrase>
        {i.baremeEstime && <Phrase>Estimé&nbsp;: le barème des revenus {i.annee} n’est pas encore publié.</Phrase>}
      </>
    ),
    nombre: <Eur m={i.reste} />,
    corps: (
      <>
        <p className={p.bloc}>Depuis janvier</p>
        <Equation>
          <Ligne nom={<>Impôt sur tes <Montant>{eur(i.encaisse)}</Montant> encaissés</>}><Eur m={i.impot} /></Ligne>
          <Ligne nom="− Déjà prélevé"><Eur m={i.preleve} /></Ligne>
          <Ligne nom="= Provisionné" total><Eur m={i.reste} /></Ligne>
        </Equation>
        <p className={p.bloc}>Dont {mois}</p>
        <Equation>
          <Ligne nom={<>Impôt sur tes <Montant>{eur(i.mois.encaisse)}</Montant> encaissés</>}><Eur m={i.mois.impot} /></Ligne>
          <Ligne nom="− Déjà prélevé"><Eur m={i.mois.preleve} /></Ligne>
          {duMois >= 0
            ? <Ligne nom={`= À provisionner en ${mois}`} total><Eur m={duMois} /></Ligne>
            : <Ligne nom={`= Payé en plus de la part ${deMois(mois)}`} total><Eur m={-duMois} /></Ligne>}
        </Equation>
        {i.soldePrecedent > 0 && (
          <p className={p.texte}>
            Ton compte garde aussi <Montant>{eur(i.soldePrecedent)}</Montant> pour le solde de l’impôt {i.annee - 1}, dont l’avis n’est pas encore saisi.
          </p>
        )}
      </>
    )
  };
}

/* ── Les paiements ──────────────────────────────────────────────────────── */

function detailPaiements(faits: Faits, aujourdhui: DateISO): Detail {
  const factures = facturesAEncaisser(faits, aujourdhui);
  const total = (l: typeof factures): number => l.reduce((t, f) => t + recuDe(f.recette), 0);
  const ht = factures.reduce((t, f) => t + f.recette.montant, 0);
  return {
    titre: TITRES.paiements,
    surtitre: 'Factures envoyées, pas encore payées',
    info: <Phrase>Seulement des factures envoyées. Le planning pas encore facturé n’y est pas.</Phrase>,
    nombre: <Eur m={total(factures)} />,
    corps: (
      <>
        <Equation>
          {factures.map((f) => (
            <Ligne key={f.recette.id} nom={(
              <>{f.recette.clientNom}, {f.recette.numero}<br />
                <small className={p.texte}>{f.statut === 'en_retard' ? <Etat ton="mauvais">en retard de {f.joursDeRetard} jour{f.joursDeRetard > 1 ? 's' : ''}</Etat>
                  : f.echeanceLe === null ? 'sans date' : `le ${leJour(f.echeanceLe, aujourdhui)}`}</small></>
            )}><Eur m={recuDe(f.recette)} /></Ligne>
          ))}
        </Equation>
        <Equation>
          <Ligne nom="Hors taxes"><Eur m={ht} /></Ligne>
          <Ligne nom="TVA"><Eur m={total(factures) - ht} /></Ligne>
          <Ligne nom="En retard"><Eur m={total(factures.filter((f) => f.statut === 'en_retard'))} /></Ligne>
        </Equation>
        <a className={st.secondaire} href="#/factures">Voir les factures</a>
      </>
    )
  };
}

/* ── La clôture ─────────────────────────────────────────────────────────── */

const ETAPES = [
  ['journees', 'Journées'], ['comptesRendus', 'Comptes rendus'], ['factures', 'Factures'], ['declaration', 'Déclaration']
] as const;
const ETAT_DE_CLOTURE: Readonly<Record<EtatEtape, readonly ['bon' | 'attention' | 'neutre' | 'mauvais', string]>> = {
  fait: ['bon', 'fait'], a_faire: ['attention', 'à faire'], a_venir: ['neutre', 'à venir'], en_retard: ['mauvais', 'en retard']
};

function detailCloture(faits: Faits, aujourdhui: DateISO): Detail {
  const m = moisACloturer(aujourdhui) ?? aujourdhui.slice(0, 7) as Mois;
  const c = clotureDuMois(faits, m, aujourdhui);
  return {
    titre: `Clôturer ${moisSeul(m)}`,
    surtitre: 'Du 25 au 5',
    info: <Phrase>Cette ligne n’apparaît sur le Pilote que du 25 au 5 du mois suivant.</Phrase>,
    nombre: `${c.faites} sur 4`,
    corps: (
      <>
        <Equation>
          {ETAPES.map(([cle, nom]) => {
            const [ton, mot] = ETAT_DE_CLOTURE[c[cle].etat];
            return <Ligne key={cle} nom={nom}><Etat ton={ton}>{mot}</Etat></Ligne>;
          })}
        </Equation>
        <a className={st.secondaire} href={`#/activite/${sousRouteDeLaCloture(m)}`}>Ouvrir la clôture</a>
      </>
    )
  };
}

/* ── L'année ────────────────────────────────────────────────────────────── */

const auJour = (aujourdhui: DateISO): string => `${aujourdhui.slice(0, 4)}, au ${leJour(aujourdhui, aujourdhui)}`;

function detailBenefice(faits: Faits, aujourdhui: DateISO): Detail {
  const annee = Number(aujourdhui.slice(0, 4));
  const b = beneficeNetDeLAnnee(faits, annee);
  if (b.statut === 'refuse') return refus(TITRES.benefice, b.motif);
  const c = b.valeur.composition;
  const cfe = cfeDeLAnnee(faits, annee);
  // Un avis dont l'échéance est après le mois compté n'est pas encore retiré.
  const aVenir = cfe.avis.filter((a) => a.echeanceLe.slice(0, 7) > b.valeur.au);
  return {
    titre: c.impot === null ? 'Bénéfice avant impôt' : TITRES.benefice,
    surtitre: auJour(aujourdhui),
    info: aVenir.length === 0 && !b.valeur.tauxEstime && !(cfe.due && cfe.avis.length === 0) ? null : (
      <>
        {aVenir.map((a) => <Phrase key={a.echeanceLe}>La CFE de <Montant>{eur(a.montant)}</Montant>, due le {leJour(a.echeanceLe, aujourdhui)}, n’est pas encore retirée.</Phrase>)}
        {cfe.due && cfe.avis.length === 0 && <Phrase>La CFE {annee} n’est pas comptée&nbsp;: son avis n’est pas saisi.</Phrase>}
        {b.valeur.tauxEstime && <Phrase>Estimé&nbsp;: un barème de {annee} n’est pas encore publié.</Phrase>}
      </>
    ),
    nombre: <Eur m={c.benefice} />,
    corps: (
      <>
        <Equation>
          <Ligne nom="Encaissé hors taxes"><Eur m={c.encaisse} /></Ligne>
          <Retraits lignes={[
            { nom: 'Cotisations et CFP', montant: c.cotisations + c.formation },
            ...(c.cfe > 0 ? [{ nom: 'CFE', montant: c.cfe }] : []),
            { nom: 'Dépenses', montant: c.depenses }
          ]} />
          <Ligne nom="= Avant impôt" total={c.impot === null}><Eur m={c.beneficeAvantImpot} /></Ligne>
          {c.impot !== null && <Ligne nom="− Impôt sur le revenu"><Eur m={c.impot} /></Ligne>}
          {c.impot !== null && <Ligne nom="= Après impôt" total><Eur m={c.benefice} /></Ligne>}
        </Equation>
        {b.valeur.avantImpot !== null && <p className={p.texte}>{b.valeur.avantImpot}</p>}
      </>
    )
  };
}

/** Une demi-journée près : le planning pose des demi-journées, pas des dixièmes. */
const demi = (j: number): string => formaterJours(Math.round(j * 2) / 2);

function detailCa(faits: Faits, aujourdhui: DateISO): Detail {
  const a = activiteDeLAnnee(faits);
  const c = comparaisonAnPasse(faits);
  const { occupation: occ, objectif: o } = a;
  /* En décembre, l'année n'a plus rien à trouver : on regarde celle qui vient. */
  const s = aujourdhui.slice(5, 7) === '12' ? capaciteDeLAnneeSuivante(faits) : null;
  const debut = c.statut === 'refuse' ? null : c.valeur.anPasse.debutActivite;
  return {
    titre: TITRES.ca,
    surtitre: auJour(aujourdhui),
    info: (
      <>
        {c.statut === 'refuse' && <Phrase>{c.motif}</Phrase>}
        {debut !== null && <Phrase>{debut.slice(0, 4)} est ton année de création&nbsp;: l’activité y commence le {dateLongue(debut).replace(/ \d{4}$/u, '')}.</Phrase>}
        <Phrase>
          Ta capacité {o.annee} est de {formaterJours(Math.round(o.vises))} jours&nbsp;: les jours ouvrés, moins le repos de tes réglages.
          {o.horsDAtteinte >= 0.5 && <> {demi(o.horsDAtteinte)} sont passés sans mission et ne se rattrapent plus.</>}
        </Phrase>
      </>
    ),
    nombre: <Eur m={a.encaisse} />,
    corps: (
      <>
        <Equation>
          <Ligne nom="Projeté au 31 décembre">≈ <Eur m={a.projete} /></Ligne>
          {c.statut !== 'refuse' && <Ligne nom={`Encaissé en ${c.valeur.anPasse.au.slice(0, 4)}, à la même date`}><Eur m={c.valeur.anPasse.encaisse} /></Ligne>}
          <Ligne nom="Jours travaillés">{formaterJours(occ.travailles)} sur {formaterJours(occ.ouvrables)} ouvrés</Ligne>
          <Ligne nom="Occupation">{occ.taux === null ? '—' : `${Math.round(occ.taux * 100)}\u00a0%`}</Ligne>
          <Ligne nom="Jours signés d’ici décembre">{formaterJours(o.signes)}</Ligne>
          <Ligne nom="Jours encore à trouver">{demi(o.aTrouver)}</Ligne>
        </Equation>
        {s !== null && (
          <>
            <p className={p.bloc}>{s.annee}</p>
            <Equation>
              <Ligne nom="Capacité">{formaterJours(Math.round(s.vises))} jours</Ligne>
              <Ligne nom="Jours signés">{formaterJours(s.signes)}</Ligne>
              <Ligne nom="Jours à trouver">{demi(s.aTrouver)}</Ligne>
            </Equation>
          </>
        )}
      </>
    )
  };
}

/* ── Le seuil ───────────────────────────────────────────────────────────── */

function detailSeuil(faits: Faits, aujourdhui: DateISO): Detail {
  const r = plafondDeLAnnee(faits);
  if (r.statut === 'refuse') return refus(TITRES.seuil, r.motif);
  const s = r.valeur;
  const franchi = s.encaisse > s.plafond;
  return {
    titre: nomDuSeuil(s),
    surtitre: `${franchi ? auJour(aujourdhui) : 'Si la prévision se réalise'}, montants hors taxes`,
    info: (
      <>
        <Phrase>
          La prévision compte tes factures envoyées et ton planning signé.
          {s.projete <= s.plafond && <> Au-delà de <Montant>{eur(s.plafond - s.projete)}</Montant> encaissés en plus d’ici le 31 décembre, tu dépasses.</>}{' '}
          Ce seuil se compte hors TVA, comme ton chiffre d’affaires&nbsp;; celui de la franchise de TVA est un autre seuil, plus bas.
        </Phrase>
        <Phrase>Un seul dépassement ne te sort pas du micro si tu repasses sous le seuil l’année suivante&nbsp;; deux années de suite, oui.</Phrase>
        {s.anneePrecedente?.depasse === true && <Phrase>Tu as déjà dépassé le seuil en {s.anneePrecedente.annee}.</Phrase>}
      </>
    ),
    nombre: <Eur m={ecartAuSeuil(s)} />,
    corps: (
      <Equation>
        <Ligne nom={`Encaissé HT au ${leJour(aujourdhui, aujourdhui)}`}><Eur m={s.encaisse} /></Ligne>
        <Attendus faits={faits} aujourdhui={aujourdhui} annee={s.annee} journees={s.attenduPlanning} />
        <Ligne nom="= Prévu au 31 décembre" total><Eur m={s.projete} /></Ligne>
        <Ligne nom="Seuil du régime micro, HT"><Eur m={s.plafond} /></Ligne>
        <Ligne nom={s.projete > s.plafond ? '= Au-dessus du seuil' : '= Marge prévue'} total><Eur m={Math.abs(s.plafond - s.projete)} /></Ligne>
      </Equation>
    )
  };
}

function Attendus({ faits, aujourdhui, annee, journees }: {
  readonly faits: Faits; readonly aujourdhui: DateISO; readonly annee: number; readonly journees: number;
}) {
  return (
    <>
      {facturesAttenduesDansLAnnee(faits, annee).map((f) => (
        <Ligne key={f.recette.id} nom={`+ Facture ${f.recette.numero}${f.statut === 'en_retard' ? ', en retard'
          : f.echeanceLe === null ? '' : `, attendue le ${leJour(f.echeanceLe, aujourdhui)}`}`}><Eur m={f.recette.montant} /></Ligne>
      ))}
      {journees > 0 && <Ligne nom="+ Journées signées, pas encore facturées"><Eur m={journees} /></Ligne>}
    </>
  );
}

function detailDepassement(faits: Faits, aujourdhui: DateISO): Detail {
  const r = plafondDeLAnnee(faits);
  const d = r.statut === 'refuse' ? null : depassementDuSeuil(faits, r.valeur);
  if (r.statut === 'refuse' || d === null) return refus(TITRES.depassement, 'La prévision ne dépasse plus le seuil.');
  const s = r.valeur;
  const seule = d.factures.length === 1 && d.journees === 0 ? d.factures[0] : undefined;
  const quoi = seule !== undefined ? `Si ${seule.recette.numero} est payée en janvier` : 'Si elles sont payées en janvier';
  return {
    titre: seule === undefined ? TITRES.depassement : 'La facture qui fait dépasser',
    surtitre: seule === undefined ? 'À décaler pour repasser sous le seuil' : `${seule.recette.clientNom} · ${seule.recette.numero}`,
    info: (
      <>
        <Phrase>C’est la date du paiement qui compte, pas celle de la facture. Une facture envoyée en décembre et payée en janvier compte en {s.annee + 1}.</Phrase>
        <Phrase>Un paiement déjà reçu compte cette année, même un chèque que tu n’as pas encore déposé.</Phrase>
        <Phrase>Les factures sont classées par date de paiement attendue&nbsp;; s’il en faut plusieurs pour repasser sous le seuil, elles sont toutes listées.</Phrase>
      </>
    ),
    nombre: <Eur m={d.journees + d.factures.reduce((t, f) => t + f.recette.montant, 0)} />,
    corps: (
      <>
        {seule === undefined && (
          <>
            <p className={p.bloc}>À décaler</p>
            <Equation>
              {d.journees > 0 && <Ligne nom="Journées signées, pas encore facturées"><Eur m={d.journees} /></Ligne>}
              {d.factures.map((f) => <Ligne key={f.recette.id} nom={`${f.recette.numero}, ${f.recette.clientNom}`}><Eur m={f.recette.montant} /></Ligne>)}
            </Equation>
          </>
        )}
        <p className={p.bloc}>Si tout est payé en {s.annee}</p>
        <Equation>
          <Ligne nom={`Encaissé HT au ${leJour(aujourdhui, aujourdhui)}`}><Eur m={s.encaisse} /></Ligne>
          <Attendus faits={faits} aujourdhui={aujourdhui} annee={s.annee} journees={s.attenduPlanning} />
          <Ligne nom="= Prévu au 31 décembre" total><Eur m={s.projete} /></Ligne>
          <Ligne nom={<>Au-dessus du seuil de <Montant>{eur(s.plafond)}</Montant> HT</>} total><Eur m={d.montant} /></Ligne>
        </Equation>
        <p className={p.bloc}>{quoi}</p>
        <Equation>
          <Ligne nom="Prévu au 31 décembre"><Eur m={d.projeteSans} /></Ligne>
          <Ligne nom="= Marge sous le seuil" total><Eur m={s.plafond - d.projeteSans} /></Ligne>
        </Equation>
      </>
    )
  };
}
