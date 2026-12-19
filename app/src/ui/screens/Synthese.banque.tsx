import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import type { DateISO, Mois, Resolution, TypeActivite } from '../../domain/types';
import { useFaits } from '../../state/store';
import {
  type CapaciteDEmprunt, type MoisDeChiffre, type RevenuRetenu, type SaisiesDEmprunt,
  type SyntheseBanque as ModeleBanque, capaciteDEmprunt, syntheseBanque
} from '../../state/selecteurs.synthese.banque';
import { Greet } from '../components/Greet';
import { Montant } from '../components/Montant';
import { eur, formaterJours } from '../format';
import { imprimerEnCalme } from './Synthese.impression';
import st from './Synthese.banque.module.css';

/**
 * La version banque de la Synthèse (lot 72) : la même entreprise, lue par
 * celui qui prête — d'après la maquette de l'audit du 19/12 (« une page A4 qui
 * parle comme un banquier ») et, pour le panneau, la liste « à traiter avant
 * d'envoyer » d'un outil de budget prévisionnel que le propriétaire utilise.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DEUX PUBLICS SUR UN MÊME ÉCRAN
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La feuille parle au banquier : à l'impersonnel, dans sa langue — revenu
 * imposable, trésorerie, encours —, sans « tenable » ni « il te reste », sans
 * losange posé sur un chiffre réel. Imprimée telle quelle, la Synthèse était
 * anonyme, montrait « 1 en retard » et un carnet signé à 0 € : ses défauts
 * passaient chez le banquier avant ses qualités.
 *
 * Le panneau parle à l'entrepreneur, au tutoiement, et ne s'imprime jamais :
 * ce qui est à régulariser avant d'envoyer, le calendrier qui change la
 * réponse de la banque, et les saisies du projet. Les saisies ne sont pas
 * des faits : elles vivent le temps de la page, comme celles des Simulateurs.
 *
 * Aucun nombre n'est calculé ici : tout vient de `selecteurs.synthese.banque`.
 */
export function SyntheseBanque() {
  const faits = useFaits((e) => e.faits);
  const s = useMemo(() => syntheseBanque(faits), [faits]);
  useEffect(imprimerEnCalme, []);

  const avecPossible = s.revenuAvecAnneeEnCours.statut !== 'refuse';
  const [lecture, setLecture] = useState<'avec' | 'closes'>(avecPossible ? 'avec' : 'closes');
  const revenu = lecture === 'avec' && avecPossible ? s.revenuAvecAnneeEnCours : s.revenuAnneesCloses;
  const dureeMax = s.dureeMax.statut === 'refuse' ? null : s.dureeMax.valeur;
  const [saisies, setSaisies] = useState<SaisiesDEmprunt>({
    mensualitesEnCours: 0, tauxAnnuelPourcent: null, dureeAnnees: dureeMax ?? 20, apport: 0
  });
  const capacite = revenu.statut === 'refuse' || s.tauxEffort.statut === 'refuse'
    ? null
    : capaciteDEmprunt(revenu.valeur.mensuel, s.tauxEffort.valeur, saisies);

  return (
    <div className={st.page} data-page="synthese-banque">
      <div className={st.ecranSeul}>
        <Greet
          titre="Version banque"
          sousTitre="Ta Synthèse lue par celui qui prête : une page A4, à imprimer ou à enregistrer en PDF. Le panneau « Avant de l’envoyer » reste à l’écran."
          actions={(
            <div className={st.actions}>
              <a className={st.boutonSecondaire} href="#/synthese">Retour à la Synthèse</a>
              <button type="button" className={st.bouton} onClick={() => window.print()}>Imprimer ou enregistrer en PDF</button>
            </div>
          )}
        />
      </div>
      <div className={st.mise}>
        <Panneau
          s={s}
          lecture={lecture}
          onLecture={setLecture}
          saisies={saisies}
          onSaisies={setSaisies}
          dureeMax={dureeMax}
        />
        <Feuille s={s} revenu={revenu} capacite={capacite} saisies={saisies} />
      </div>
    </div>
  );
}

/* ---------- mise en mots ---------- */

const JOUR_MOIS_ANNEE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const MOIS_ANNEE = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
const JOUR_ET_MOIS = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' });
const NOM_DU_MOIS = new Intl.DateTimeFormat('fr-FR', { month: 'long' });
const POURCENT_ENTIER = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 });
const DEUX_DECIMALES = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const premierDuMois = (texte: string): string => texte.replace(/^1 /u, '1ᵉʳ ');
const dateLongue = (d: DateISO): string => premierDuMois(JOUR_MOIS_ANNEE.format(new Date(`${d}T12:00:00`)));
const jourEtMois = (d: DateISO): string => premierDuMois(JOUR_ET_MOIS.format(new Date(`${d}T12:00:00`)));
const dateDuMois = (m: Mois): Date => new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1);
const moisEtAnnee = (m: Mois): string => MOIS_ANNEE.format(dateDuMois(m));
const nomDuMois = (m: Mois): string => NOM_DU_MOIS.format(dateDuMois(m));
const initiale = (m: Mois): string => nomDuMois(m).slice(0, 1).toUpperCase();
const pct = (part: number): string => POURCENT_ENTIER.format(part);
const sirenLisible = (siren: string): string => siren.replace(/^(\d{3})(\d{3})(\d{3})$/u, '$1 $2 $3');

/* Les mots du régime, tels qu'un banquier les lit sur un avis de situation. */
const ACTIVITE: Readonly<Record<TypeActivite, string>> = {
  BNC: 'bénéfices non commerciaux (BNC)',
  BIC_service: 'prestations de services (BIC)',
  BIC_vente: 'vente de marchandises (BIC)'
};

/** « 2025 et 2026 », « 2024, 2025 et 2026 ». */
function listeDAnnees(annees: readonly number[]): string {
  if (annees.length <= 1) return annees.join('');
  return `${annees.slice(0, -1).join(', ')} et ${annees[annees.length - 1] ?? ''}`;
}

/** Une saisie française : virgule ou point décimal, espaces de milliers tolérés. */
function lireNombre(texte: string): number | null {
  const propre = texte.replace(/[\s\u202f\u00a0]/gu, '').replace(',', '.');
  if (propre === '') return null;
  const n = Number(propre);
  return Number.isFinite(n) ? n : null;
}

/* ---------- le panneau, pour toi seul ---------- */

interface Controle {
  readonly cle: string;
  readonly ok: boolean;
  /** Un nœud, pas une chaîne : un montant s'y floute comme partout (`Montant`). */
  readonly texte: ReactNode;
  readonly lien?: { readonly href: string; readonly libelle: string };
}

/** Un relevé plus vieux que cela ne dit plus la trésorerie du jour. */
const RELEVE_RECENT_JOURS = 35;

function controlesDe(s: ModeleBanque): readonly Controle[] {
  const c: Controle[] = [];
  const id = s.identite;
  c.push(id.manque.length === 0
    ? { cle: 'identite', ok: true, texte: 'En-tête complet : nom, SIRET et date de début d’activité.' }
    : { cle: 'identite', ok: false, texte: `À compléter avant d’imprimer : ${id.manque.join(', ')}.`, lien: { href: '#/reglages', libelle: 'Réglages' } });
  if (s.declarations === null) {
    c.push({ cle: 'declarations', ok: false, texte: 'Une déclaration ne peut pas être dite à jour : vérifie-la avant d’envoyer.', lien: { href: '#/obligations', libelle: 'Obligations' } });
  } else if (s.declarations.statut === 'en_retard') {
    const n = s.declarations.nombre;
    c.push({ cle: 'declarations', ok: false, texte: `${n} déclaration${n > 1 ? 's' : ''} en retard : à régulariser avant d’envoyer le dossier.`, lien: { href: '#/obligations', libelle: 'Obligations' } });
  } else {
    c.push({ cle: 'declarations', ok: true, texte: 'Déclarations à jour.' });
  }
  c.push(s.clients.enRetard > 0
    ? { cle: 'factures', ok: false, texte: <><Montant>{eur(s.clients.enRetard)}</Montant> de factures en retard : relance avant d’envoyer.</>, lien: { href: '#/factures', libelle: 'Factures' } }
    : { cle: 'factures', ok: true, texte: 'Aucune facture en retard.' });
  const releve = s.comptes.dernierReleve;
  const age = releve === null ? null : Math.round((Date.parse(s.aujourdhui) - Date.parse(releve)) / 86_400_000);
  c.push(releve === null
    ? { cle: 'releve', ok: false, texte: 'Aucun relevé importé : la trésorerie imprimée est reconstituée de tes saisies.', lien: { href: '#/tresorerie/releve', libelle: 'Importer un relevé' } }
    : age !== null && age > RELEVE_RECENT_JOURS
      ? { cle: 'releve', ok: false, texte: `Dernier relevé importé le ${jourEtMois(releve)} : importe le plus récent.`, lien: { href: '#/tresorerie/releve', libelle: 'Importer un relevé' } }
      : { cle: 'releve', ok: true, texte: `Relevé importé jusqu’au ${jourEtMois(releve)}.` });
  c.push(s.moisDActivite >= 24
    ? { cle: 'anciennete', ok: true, texte: `${s.moisDActivite} mois d’activité : le cap des deux ans est passé.` }
    : { cle: 'anciennete', ok: false, texte: `${s.moisDActivite} mois d’activité : beaucoup de banques attendent deux ans.` });
  return c;
}

function Panneau({ s, lecture, onLecture, saisies, onSaisies, dureeMax }: {
  readonly s: ModeleBanque;
  readonly lecture: 'avec' | 'closes';
  readonly onLecture: (l: 'avec' | 'closes') => void;
  readonly saisies: SaisiesDEmprunt;
  readonly onSaisies: (s: SaisiesDEmprunt) => void;
  readonly dureeMax: number | null;
}) {
  const id = useId();
  const controles = controlesDe(s);
  const aRegler = controles.filter((x) => !x.ok).length;
  const j = s.jalons;
  const avenir = (d: DateISO | null): boolean => d !== null && d > s.aujourdhui;
  return (
    <aside className={st.panneau} aria-labelledby={`${id}-titre`}>
      <h2 id={`${id}-titre`} className={st.titrePanneau}>Avant de l’envoyer</h2>
      <p className={st.note}>{aRegler === 0 ? 'Rien à régler : le dossier peut partir.' : `${aRegler} point${aRegler > 1 ? 's' : ''} à regarder. Rien de ce panneau ne s’imprime.`}</p>
      <ul className={st.controles}>
        {controles.map((x) => (
          <li key={x.cle} className={x.ok ? st.ok : st.aRegler}>
            <span aria-hidden="true" className={st.puce}>{x.ok ? '✓' : '▲'}</span>
            <span>{x.texte}{x.lien !== undefined && <> <a href={x.lien.href}>{x.lien.libelle}</a></>}</span>
          </li>
        ))}
      </ul>

      {(j.deuxAns !== null || j.premiereAnneePleine !== null) && (
        <section className={st.blocPanneau} aria-labelledby={`${id}-calendrier`}>
          <h3 id={`${id}-calendrier`} className={st.sousTitrePanneau}>Le calendrier qui change la réponse</h3>
          <ul className={st.jalons}>
            {j.deuxAns !== null && <li><b>{avenir(j.deuxAns) ? dateLongue(j.deuxAns) : 'atteints'}</b> deux ans d’activité</li>}
            {j.premiereAnneePleine !== null && (
              <li><b>en {j.premiereAnneePleine + 1}</b> l’avis d’imposition d’une année entière (revenus {j.premiereAnneePleine})</li>
            )}
            {j.troisAns !== null && <li><b>{avenir(j.troisAns) ? dateLongue(j.troisAns) : 'atteints'}</b> trois ans d’activité</li>}
          </ul>
        </section>
      )}

      {/* Le filet est porté par le bloc, pas par le groupe : une bordure de
          `fieldset` passe derrière sa légende et barrait le titre. */}
      <div className={st.blocPanneau}>
        <fieldset className={st.groupe}>
          <legend className={st.sousTitrePanneau}>Le revenu imprimé</legend>
          <ChoixLecture
            nom={`${id}-lecture`}
            valeur="avec"
            coche={lecture === 'avec'}
            onChoix={onLecture}
            revenu={s.revenuAvecAnneeEnCours}
            libelle="Avec l’année en cours, projetée"
          />
          <ChoixLecture
            nom={`${id}-lecture`}
            valeur="closes"
            coche={lecture === 'closes'}
            onChoix={onLecture}
            revenu={s.revenuAnneesCloses}
            libelle="Années closes seulement"
          />
          <p className={st.note}>Une banque ne retient l’année en cours qu’une fois son avis d’imposition reçu.</p>
        </fieldset>
      </div>

      <div className={st.blocPanneau}>
        <fieldset className={st.groupe}>
          <legend className={st.sousTitrePanneau}>Ton projet</legend>
          <Champ
            id={`${id}-encours`}
            libelle="Mensualités de crédit en cours (€ par mois)"
            valeur={saisies.mensualitesEnCours === 0 ? '' : String(saisies.mensualitesEnCours)}
            onValeur={(t) => onSaisies({ ...saisies, mensualitesEnCours: Math.max(0, lireNombre(t) ?? 0) })}
          />
          <Champ
            id={`${id}-taux`}
            libelle="Taux du crédit, assurance comprise (%)"
            valeur={saisies.tauxAnnuelPourcent === null ? '' : String(saisies.tauxAnnuelPourcent).replace('.', ',')}
            onValeur={(t) => {
              const n = lireNombre(t);
              onSaisies({ ...saisies, tauxAnnuelPourcent: n === null || n < 0 ? null : n });
            }}
          />
          <Champ
            id={`${id}-duree`}
            libelle={dureeMax === null ? 'Durée (années)' : `Durée (années, ${dureeMax} au plus)`}
            valeur={String(saisies.dureeAnnees)}
            onValeur={(t) => {
              const n = Math.round(lireNombre(t) ?? 0);
              // La règle borne la durée : au-delà, le montant serait un leurre.
              const borne = dureeMax === null ? n : Math.min(n, dureeMax);
              onSaisies({ ...saisies, dureeAnnees: Math.max(1, borne) });
            }}
          />
          <Champ
            id={`${id}-apport`}
            libelle="Apport personnel (€)"
            valeur={saisies.apport === 0 ? '' : String(saisies.apport)}
            onValeur={(t) => onSaisies({ ...saisies, apport: Math.max(0, lireNombre(t) ?? 0) })}
          />
          <p className={st.note}>Ces saisies ne sont pas enregistrées : elles servent à cette page.</p>
        </fieldset>
      </div>

      <button type="button" className={st.bouton} onClick={() => window.print()}>Imprimer ou enregistrer en PDF</button>
    </aside>
  );
}

function ChoixLecture({ nom, valeur, coche, onChoix, revenu, libelle }: {
  readonly nom: string;
  readonly valeur: 'avec' | 'closes';
  readonly coche: boolean;
  readonly onChoix: (l: 'avec' | 'closes') => void;
  readonly revenu: Resolution<RevenuRetenu>;
  readonly libelle: string;
}) {
  const refuse = revenu.statut === 'refuse';
  return (
    <label className={st.choix}>
      <input type="radio" name={nom} value={valeur} checked={coche} disabled={refuse} onChange={() => onChoix(valeur)} />
      <span>
        {libelle}
        {revenu.statut === 'refuse'
          ? <span className={st.note}> — {revenu.motif}</span>
          : <> : <b><Montant>{eur(revenu.valeur.mensuel)}</Montant></b> par mois</>}
      </span>
    </label>
  );
}

function Champ({ id, libelle, valeur, onValeur }: {
  readonly id: string;
  readonly libelle: string;
  readonly valeur: string;
  readonly onValeur: (texte: string) => void;
}) {
  return (
    <div className={st.champ}>
      <label htmlFor={id}>{libelle}</label>
      <input id={id} type="text" inputMode="decimal" autoComplete="off" value={valeur} onChange={(e) => onValeur(e.target.value)} />
    </div>
  );
}

/* ---------- la feuille, pour le banquier ---------- */

function Feuille({ s, revenu, capacite, saisies }: {
  readonly s: ModeleBanque;
  readonly revenu: Resolution<RevenuRetenu>;
  readonly capacite: CapaciteDEmprunt | null;
  readonly saisies: SaisiesDEmprunt;
}) {
  const id = useId();
  const nom = s.identite.nom ?? 'Entreprise individuelle';
  return (
    <article className={st.feuille} aria-labelledby={`${id}-nom`}>
      <Entete s={s} idNom={`${id}-nom`} nom={nom} />
      <p className={st.resume}><Resume s={s} /></p>
      <Reperes s={s} revenu={revenu} />
      <section className={st.bloc} aria-labelledby={`${id}-ca`}>
        <h3 id={`${id}-ca`} className={st.titreBloc}>Chiffre d’affaires hors taxes encaissé, par mois</h3>
        <GrapheCa mois={s.caParMois} courant={s.moisCourant} premier={s.premierMois} />
      </section>
      <Annees s={s} idTitre={`${id}-annees`} />
      <div className={st.deux}>
        <Missions s={s} idTitre={`${id}-missions`} />
        <Clients s={s} idTitre={`${id}-clients`} />
      </div>
      <div className={st.deux}>
        <Comptes s={s} idTitre={`${id}-comptes`} />
        <Capacite s={s} revenu={revenu} capacite={capacite} saisies={saisies} idTitre={`${id}-capacite`} />
      </div>
      <Pieces s={s} idTitre={`${id}-pieces`} />
      <p className={st.pied}>
        Établi le {dateLongue(s.aujourdhui)} à partir des encaissements et des dépenses enregistrés. Document déclaratif, non certifié par un expert-comptable.
      </p>
    </article>
  );
}

function Entete({ s, idNom, nom }: { readonly s: ModeleBanque; readonly idNom: string; readonly nom: string }) {
  const id = s.identite;
  const tva = id.tvaDepuisLe === null || id.tvaDepuisLe > s.aujourdhui
    ? 'TVA : franchise en base'
    : `TVA : redevable depuis le ${dateLongue(id.tvaDepuisLe)}`;
  const impot = id.versementLiberatoire ? 'impôt sur le revenu : versement libératoire' : 'impôt sur le revenu : barème progressif';
  return (
    <header className={st.entete}>
      <div className={st.identite}>
        <h2 id={idNom} className={st.nom}>{nom}</h2>
        <p className={st.ligneIdentite}>
          {[
            id.siren === null ? null : `SIREN ${sirenLisible(id.siren)}`,
            id.codeApe === null ? null : `code APE ${id.codeApe}`,
            id.adresse
          ].filter((x): x is string => x !== null).join(' · ')}
        </p>
        <p className={st.ligneIdentite}>
          Micro-entreprise, {ACTIVITE[id.typeActivite]}
          {id.debutActivite !== null && <> · début d’activité le {dateLongue(id.debutActivite)}</>}
          {' · '}{tva} · {impot}
        </p>
      </div>
      <p className={st.situation}>Situation au<br /><b>{dateLongue(s.aujourdhui)}</b></p>
    </header>
  );
}

/**
 * La phrase qui conclut avant les chiffres : un banquier lit d'abord ce
 * qu'on lui affirme, puis il vérifie.
 */
function Resume({ s }: { readonly s: ModeleBanque }) {
  if (s.premierMois === null) return <>Aucune activité enregistrée.</>;
  const debut = s.identite.debutActivite;
  const parties: ReactNode[] = [];
  parties.push(
    <span key="anciennete">
      Activité exercée depuis {debut !== null ? `le ${dateLongue(debut)}` : moisEtAnnee(s.premierMois)}, soit {s.moisDActivite} mois.
    </span>
  );
  if (s.annees.length > 0) {
    parties.push(
      <span key="ca">
        {' '}Chiffre d’affaires hors taxes encaissé&nbsp;:{' '}
        {s.annees.map((a, i) => (
          <span key={a.annee}>
            {i > 0 && (i === s.annees.length - 1 ? ' et ' : ', ')}
            <Montant>{eur(a.chiffreDAffaires)}</Montant> en {a.annee}
            {a.creation && !a.enCours && <> ({a.mois} mois)</>}
            {a.enCours && <> au {jourEtMois(s.aujourdhui)}</>}
          </span>
        ))}.
      </span>
    );
  }
  const [mission] = s.missions;
  if (s.missions.length === 1 && mission !== undefined) {
    parties.push(
      <span key="mission">
        {' '}Une mission en cours{mission.depuis !== null && <> depuis {moisEtAnnee(mission.depuis.slice(0, 7) as Mois)}</>}
        {mission.fin === null ? ', sans date de fin.' : <>, jusqu’au {dateLongue(mission.fin)}.</>}
      </span>
    );
  } else if (s.missions.length > 1) {
    parties.push(<span key="missions"> {s.missions.length} missions en cours.</span>);
  }
  parties.push(
    <span key="retard">
      {' '}{s.clients.enRetard > 0 ? <><Montant>{eur(s.clients.enRetard)}</Montant> de factures en retard.</> : 'Aucune facture en retard.'}
    </span>
  );
  return <>{parties}</>;
}

function Reperes({ s, revenu }: { readonly s: ModeleBanque; readonly revenu: Resolution<RevenuRetenu> }) {
  const enCours = s.annees.find((a) => a.enCours);
  const precedente = s.annees.filter((a) => !a.enCours).at(-1);
  return (
    <div className={st.reperes}>
      <div className={st.tuile}>
        <p className={st.lab}>Chiffre d’affaires HT</p>
        {enCours === undefined ? <p className={st.v}>—</p> : (
          <>
            <p className={st.v}><Montant>{eur(enCours.chiffreDAffaires)}</Montant></p>
            <p className={st.p}>en {enCours.annee}, au {jourEtMois(s.aujourdhui)}</p>
          </>
        )}
        {precedente !== undefined && (
          <p className={st.p}><Montant>{eur(precedente.chiffreDAffaires)}</Montant> en {precedente.annee}{precedente.creation && <> ({precedente.mois} mois)</>}</p>
        )}
      </div>
      {/* Le seul bloc en accent : le chiffre sur lequel la banque calcule, et celui
          qui diffère le plus de ce que l'Analyse appelle un revenu. */}
      <div className={`${st.tuile} ${st.accent}`}>
        <p className={st.lab}>Revenu retenu</p>
        {revenu.statut === 'refuse' ? <p className={st.p}>{revenu.motif}</p> : (
          <>
            <p className={st.v}>{revenu.valeur.avecAnneeEnCours && '≈\u202f'}<Montant>{eur(revenu.valeur.mensuel)}</Montant></p>
            <p className={st.p}>
              par mois : moyenne des revenus imposables {listeDAnnees(revenu.valeur.annees)}
              {revenu.valeur.avecAnneeEnCours && <> ({revenu.valeur.annees.at(-1)} projetée)</>}
            </p>
          </>
        )}
      </div>
      <div className={st.tuile}>
        <p className={st.lab}>Ancienneté</p>
        <p className={st.v}>{s.moisDActivite}<small> mois</small></p>
        {s.identite.debutActivite !== null && <p className={st.p}>depuis le {dateLongue(s.identite.debutActivite)}</p>}
      </div>
      <div className={st.tuile}>
        <p className={st.lab}>Encours clients</p>
        <p className={st.v}><Montant>{eur(s.clients.aEncaisser)}</Montant></p>
        <p className={st.p}>
          {s.clients.enRetard > 0
            ? <>à encaisser, dont <Montant>{eur(s.clients.enRetard)}</Montant> en retard</>
            : 'à encaisser, aucun retard'}
        </p>
      </div>
    </div>
  );
}

/** Un pas de graduation « rond » : 1, 2, 2,5 ou 5 fois une puissance de dix, pour quatre traits environ. */
export function pasDeGraduation(max: number): number {
  if (max <= 0) return 1;
  const brut = max / 4;
  const puissance = 10 ** Math.floor(Math.log10(brut));
  const n = brut / puissance;
  const facteur = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return facteur * puissance;
}

/**
 * Le chiffre d'affaires de chaque mois, sur un axe chiffré, années séparées.
 *
 * Imprimées sans axe ni valeur, les barres de la Synthèse ne disaient rien sur
 * papier : on ne relit pas un graphe au survol. Ici, quatre graduations en
 * euros, l'année sous ses mois, le premier mois et le mois en cours nommés en
 * légende — le mois en cours n'est pas fini, et le premier ne compte que
 * quelques jours : leurs barres basses ne sont pas des creux.
 */
function GrapheCa({ mois, courant, premier }: { readonly mois: readonly MoisDeChiffre[]; readonly courant: Mois; readonly premier: Mois | null }) {
  if (mois.length === 0) return <p className={st.p}>Aucun encaissement encore.</p>;
  const max = Math.max(...mois.map((m) => m.encaisse));
  const pas = pasDeGraduation(max);
  const haut = Math.max(pas, Math.ceil(max / pas) * pas);
  const graduations = Array.from({ length: Math.round(haut / pas) + 1 }, (_, i) => i * pas);
  const annees: { annee: string; nombre: number }[] = [];
  for (const m of mois) {
    const a = m.mois.slice(0, 4);
    const derniere = annees.at(-1);
    if (derniere !== undefined && derniere.annee === a) derniere.nombre += 1;
    else annees.push({ annee: a, nombre: 1 });
  }
  const premierAffiche = mois[0]?.mois;
  const libelle = `Chiffre d’affaires hors taxes encaissé chaque mois, de ${premierAffiche === undefined ? '' : moisEtAnnee(premierAffiche)} à ${moisEtAnnee(courant)} ; graduations de 0 à ${eur(haut)}.`;
  return (
    <figure className={st.graphe}>
      <div className={st.cadre} role="img" aria-label={libelle}>
        <div className={st.axe} data-axe="" aria-hidden="true">
          {graduations.map((g) => <span key={g} style={{ bottom: `${(g / haut) * 100}%` }}>{eur(g)}</span>)}
        </div>
        <div className={st.barres} aria-hidden="true">
          {graduations.map((g) => <i key={g} className={st.grille} style={{ bottom: `${(g / haut) * 100}%` }} />)}
          {mois.map((m, i) => (
            <div key={m.mois} className={`${st.colonne} ${i > 0 && m.mois.endsWith('-01') ? st.nouvelleAnnee : ''}`}>
              <i
                className={m.mois === courant ? st.enCours : st.barre}
                style={{ height: `${(Math.max(0, m.encaisse) / haut) * 100}%` }}
              />
            </div>
          ))}
        </div>
        <div className={st.mois} data-axe="" aria-hidden="true">
          {mois.map((m) => <span key={m.mois}>{initiale(m.mois)}</span>)}
        </div>
        <div className={st.annees} data-axe="" aria-hidden="true">
          {annees.map((a) => <span key={a.annee} style={{ flexGrow: a.nombre }}>{a.annee}</span>)}
        </div>
      </div>
      <figcaption className={st.legende}>
        {premier !== null && premier === premierAffiche && <>{moisEtAnnee(premier)}&nbsp;: premier mois d’activité. </>}
        {moisEtAnnee(courant)}&nbsp;: mois en cours, hachuré.
      </figcaption>
    </figure>
  );
}

function Annees({ s, idTitre }: { readonly s: ModeleBanque; readonly idTitre: string }) {
  const taux = s.abattement.statut === 'refuse' ? null : s.abattement.valeur;
  const motifs = s.annees.flatMap((a) => [a.revenuImposable, a.projete?.revenuImposable])
    .flatMap((r) => (r !== undefined && r.statut === 'refuse' ? [r.motif] : []));
  const enCours = s.annees.find((a) => a.enCours);
  const cellule = (r: Resolution<number>, environ: boolean): ReactNode => (r.statut === 'refuse'
    ? '—'
    : <>{environ && '≈\u202f'}<Montant>{eur(r.valeur)}</Montant></>);
  return (
    <section className={st.bloc} aria-labelledby={idTitre}>
      <h3 id={idTitre} className={st.titreBloc}>Années fiscales</h3>
      <table className={st.table}>
        <thead>
          <tr>
            <th scope="col">Année</th>
            <th scope="col">Mois d’activité</th>
            <th scope="col">Chiffre d’affaires HT</th>
            <th scope="col">Revenu imposable</th>
          </tr>
        </thead>
        <tbody>
          {s.annees.map((a) => (
            <Rangees key={a.annee} a={a} aujourdhui={s.aujourdhui} cellule={cellule} />
          ))}
        </tbody>
      </table>
      <p className={st.note}>
        Revenu imposable&nbsp;: le chiffre d’affaires après l’abattement forfaitaire{taux !== null && <> de {pct(taux)}</>} du régime micro.
        {enCours !== undefined && <> L’année {enCours.annee} sera confirmée par l’avis d’imposition reçu en {enCours.annee + 1}.</>}
        {motifs.length > 0 && <> {[...new Set(motifs)].join(' ')}</>}
      </p>
    </section>
  );
}

function Rangees({ a, aujourdhui, cellule }: {
  readonly a: ModeleBanque['annees'][number];
  readonly aujourdhui: DateISO;
  readonly cellule: (r: Resolution<number>, environ: boolean) => ReactNode;
}) {
  return (
    <>
      <tr>
        <th scope="row">
          {/* Le blanc hors du `span` : dedans, le nom accessible le perdait (« 2025— année de création »). */}
          {a.annee}
          {a.creation && <>{' '}<span className={st.precision}>— année de création</span></>}
          {a.enCours && <>{' '}<span className={st.precision}>— au {jourEtMois(aujourdhui)}</span></>}
        </th>
        <td>{a.mois}</td>
        <td><Montant>{eur(a.chiffreDAffaires)}</Montant></td>
        <td>{cellule(a.revenuImposable, false)}</td>
      </tr>
      {a.projete !== null && (
        <tr className={st.projete}>
          <th scope="row">{a.annee}{' '}<span className={st.precision}>— projection au 31 décembre</span></th>
          <td>12</td>
          <td>≈&#8239;<Montant>{eur(a.projete.chiffreDAffaires)}</Montant></td>
          <td>{cellule(a.projete.revenuImposable, true)}</td>
        </tr>
      )}
    </>
  );
}

function Ligne({ libelle, children }: { readonly libelle: ReactNode; readonly children: ReactNode }) {
  return (
    <div className={st.li}>
      <span>{libelle}</span>
      <b>{children}</b>
    </div>
  );
}

function Missions({ s, idTitre }: { readonly s: ModeleBanque; readonly idTitre: string }) {
  const p = s.planning;
  return (
    <section className={st.bloc} aria-labelledby={idTitre}>
      <h3 id={idTitre} className={st.titreBloc}>{s.missions.length > 1 ? 'Missions en cours' : 'Mission en cours'}</h3>
      {s.missions.length === 0 && <p className={st.p}>Aucune mission en cours.</p>}
      {s.missions.map((m) => (
        <div key={`${m.client}-${m.depuis ?? ''}`} className={st.mission}>
          <Ligne libelle="Client">{m.client}</Ligne>
          {m.depuis !== null && <Ligne libelle="Depuis le">{dateLongue(m.depuis)}</Ligne>}
          <Ligne libelle="Tarif journalier">
            <Montant>{eur(m.tjm)}</Montant> HT
            {m.prochainTarif !== null && <>, puis <Montant>{eur(m.prochainTarif.tjm)}</Montant> dès le {dateLongue(m.prochainTarif.depuis)}</>}
          </Ligne>
          <Ligne libelle="Contrat">{m.fin === null ? 'sans date de fin' : `jusqu’au ${dateLongue(m.fin)}`}</Ligne>
        </div>
      ))}
      {s.missions.length > 0 && (
        p.jusquA === null
          ? <p className={st.note}>Aucun jour posé au planning.</p>
          : (
            <Ligne libelle={<>Planning, {nomDuMois(p.du)}{p.du.slice(0, 4) !== p.jusquA.slice(0, 4) && <> {p.du.slice(0, 4)}</>} à {moisEtAnnee(p.jusquA)}</>}>
              {formaterJours(p.jours)}&nbsp;j · <Montant>{eur(p.montant)}</Montant> HT
            </Ligne>
          )
      )}
    </section>
  );
}

function Clients({ s, idTitre }: { readonly s: ModeleBanque; readonly idTitre: string }) {
  const c = s.clients;
  return (
    <section className={st.bloc} aria-labelledby={idTitre}>
      <h3 id={idTitre} className={st.titreBloc}>Clients</h3>
      {c.premier === null ? <p className={st.p}>Aucun encaissement sur douze mois.</p> : (
        <>
          <Ligne libelle="Premier client, sur douze mois">{pct(c.premier.part)} du chiffre d’affaires</Ligne>
          {c.premier.depuis !== null && <Ligne libelle="Client depuis">{moisEtAnnee(c.premier.depuis.slice(0, 7) as Mois)}</Ligne>}
          <Ligne libelle="Clients sur douze mois">{c.nombre}</Ligne>
        </>
      )}
      <Ligne libelle="Délai de paiement médian">{c.delaiMedian === null ? 'pas encore mesuré' : `${c.delaiMedian} jours`}</Ligne>
      <Ligne libelle="Factures en retard">{c.enRetard > 0 ? <Montant>{eur(c.enRetard)}</Montant> : 'aucune'}</Ligne>
    </section>
  );
}

function Comptes({ s, idTitre }: { readonly s: ModeleBanque; readonly idTitre: string }) {
  const c = s.comptes;
  return (
    <section className={st.bloc} aria-labelledby={idTitre}>
      <h3 id={idTitre} className={st.titreBloc}>Comptes</h3>
      <Ligne libelle={`Trésorerie professionnelle au ${jourEtMois(s.aujourdhui)}`}><Montant>{eur(c.solde)}</Montant></Ligne>
      {/* « Charges dues », pas « provisions » : le mot est retiré du texte de
          l'application (règle des cinq mots), qui dit le dû. */}
      <Ligne libelle="dont charges dues : URSSAF, TVA, impôt, CFE"><Montant>{eur(c.provisions)}</Montant></Ligne>
      <Ligne libelle="Trésorerie disponible"><Montant>{eur(c.disponible)}</Montant></Ligne>
      <p className={st.note}>
        {c.dernierReleve === null
          ? 'Solde reconstitué des encaissements et des dépenses enregistrés.'
          : `Solde reconstitué des opérations enregistrées ; dernier relevé bancaire importé le ${dateLongue(c.dernierReleve)}.`}
      </p>
    </section>
  );
}

function Capacite({ s, revenu, capacite, saisies, idTitre }: {
  readonly s: ModeleBanque;
  readonly revenu: Resolution<RevenuRetenu>;
  readonly capacite: CapaciteDEmprunt | null;
  readonly saisies: SaisiesDEmprunt;
  readonly idTitre: string;
}) {
  if (capacite === null || revenu.statut === 'refuse' || s.tauxEffort.statut === 'refuse') {
    return (
      <section className={st.bloc} aria-labelledby={idTitre}>
        <h3 id={idTitre} className={st.titreBloc}>Capacité d’emprunt</h3>
        <p className={st.p}>{revenu.statut === 'refuse' ? revenu.motif : 'Aucun taux d’effort connu pour estimer une mensualité.'}</p>
      </section>
    );
  }
  const taux = saisies.tauxAnnuelPourcent;
  return (
    <section className={st.bloc} aria-labelledby={idTitre}>
      <h3 id={idTitre} className={st.titreBloc}>Capacité d’emprunt, estimation</h3>
      <Ligne libelle="Revenu retenu">{revenu.valeur.avecAnneeEnCours && '≈\u202f'}<Montant>{eur(revenu.valeur.mensuel)}</Montant> par mois</Ligne>
      <Ligne libelle={`Mensualité au plus, ${pct(s.tauxEffort.valeur)} du revenu`}><Montant>{eur(capacite.mensualiteMax)}</Montant></Ligne>
      {/* Sans crédit en cours, « mensualité possible » répétait la ligne du dessus. */}
      {saisies.mensualitesEnCours > 0 && (
        <>
          <Ligne libelle="Mensualités de crédit en cours"><Montant>{eur(saisies.mensualitesEnCours)}</Montant></Ligne>
          <Ligne libelle="Reste pour un nouveau crédit"><Montant>{eur(capacite.mensualitePossible)}</Montant></Ligne>
        </>
      )}
      {capacite.montant !== null && taux !== null && (
        <Ligne libelle={`Montant empruntable, ${saisies.dureeAnnees} ans à ${DEUX_DECIMALES.format(taux)} %`}><Montant>{eur(capacite.montant)}</Montant></Ligne>
      )}
      {saisies.apport > 0 && <Ligne libelle="Apport personnel"><Montant>{eur(saisies.apport)}</Montant></Ligne>}
      {saisies.apport > 0 && capacite.budget !== null && <Ligne libelle="Budget, apport compris"><Montant>{eur(capacite.budget)}</Montant></Ligne>}
      <p className={st.note}>
        Règle du HCSF&nbsp;: {pct(s.tauxEffort.valeur)} des revenus au plus pour l’ensemble des mensualités, assurance comprise
        {s.dureeMax.statut !== 'refuse' && <>, sur {s.dureeMax.valeur} ans au plus</>}. La banque calcule sur les avis d’imposition et les revenus du foyer.
      </p>
    </section>
  );
}

function Pieces({ s, idTitre }: { readonly s: ModeleBanque; readonly idTitre: string }) {
  const closes = s.annees.filter((a) => !a.enCours).map((a) => a.annee);
  const toutes = s.annees.map((a) => a.annee);
  const pieces = [
    ...closes.map((a) => `Avis d’imposition ${a + 1} sur les revenus ${a}`),
    ...(toutes.length > 0 ? [`Attestations de chiffre d’affaires de l’URSSAF, ${listeDAnnees(toutes)}`] : []),
    'Avis de situation au répertoire SIRENE',
    'Relevés des trois derniers mois, comptes professionnel et personnel',
    ...(s.missions.length > 0 ? ['Contrat de mission ou bon de commande en cours'] : []),
    'Attestation d’assurance de responsabilité civile professionnelle'
  ];
  return (
    <section className={st.bloc} aria-labelledby={idTitre}>
      <h3 id={idTitre} className={st.titreBloc}>Pièces jointes</h3>
      <ul className={st.pieces}>
        {pieces.map((x) => <li key={x}>{x}</li>)}
      </ul>
    </section>
  );
}
