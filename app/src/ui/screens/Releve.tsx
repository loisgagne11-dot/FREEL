import { useId, useMemo, useState } from 'react';
import { useFaits } from '../../state/store';
import {
  ajouterCompte, ignorerMouvement, marquerSansContrepartie, rapprocherMouvement, retirerMouvement, viderReleve
} from '../../state/ecritures.achats';
import {
  type FiltreCompte, TOUS_LES_COMPTES, aDesLignesSansCompte, filtreEffectif
} from '../../state/selecteurs.achats.compte';
import { libelleDuCompte } from '../../domain/calculs/comptes';
import { importerReleve } from '../../state/ecritures.carnet';
import { etatAchats } from '../../state/selecteurs.achats';
import { ecartAvecLaBanque } from '../../state/selecteurs.reglages';
import type { EcritureRapprochable, MouvementBancaire } from '../../domain/calculs/banque';
import { estATraiter } from '../../domain/calculs/banque.etat';
import { motifReleveTropVolumineux } from '../../infra/releveCsv';
import type { RapportLecture } from '../../infra/releveCsv';
import { Info } from '../components/Info';
import { CartePliable } from '../components/CartePliable';
import { SegmentCompte } from '../components/SegmentCompte';
import { ConfirmationSurPlace } from '../components/ConfirmationSurPlace';
import { PartImpotDite, VirementAvecImpot } from '../components/VirementAvecImpot';
import { partsDuVirement } from '../../domain/calculs/banque.virement';
import { AvertirEcheance, echeanceDite } from '../components/AvertirEcheance';
import { dateCourte, eur } from '../format';
import styles from './Releve.module.css';
import { Montant } from '../components/Montant';
import { ComptesDuReleve } from './Releve.comptes';
import { LIBELLE_COMPTE_MAX, libelleCompteValide } from '../../domain/calculs/comptes';

/** Valeur de la liste des comptes qui demande à en créer un. */
const NOUVEAU = '__nouveau__';

/**
 * Relevé bancaire — import et rapprochement.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * L'ÉCRAN PROPOSE, L'UTILISATEUR TRANCHE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'ancienne application appariait automatiquement les opérations et écrivait
 * le résultat sans poser d'état consultable. Un appariement faux devenait donc
 * invisible, et « chaque opération est rapprochée » ne renvoyait à aucun fait
 * vérifiable.
 *
 * Ici, chaque mouvement affiche ses candidats et attend une décision. Un
 * candidat unique reste un candidat : le valider d'office ferait exactement ce
 * qu'on reproche à l'ancienne version, en plus discret.
 *
 * L'import dit aussi ce qu'il a COMPRIS du fichier — colonnes reconnues,
 * format de date, lignes écartées et pourquoi. Il n'existe pas de format
 * d'export bancaire, et une colonne mal interprétée entrerait sinon dans les
 * comptes sans que rien ne le signale.
 */

type Retour =
  | { readonly ton: 'succes'; readonly texte: string; readonly rapport: RapportLecture }
  | { readonly ton: 'echec'; readonly texte: string }
  | null;

export function Releve() {
  const faits = useFaits((e) => e.faits);
  /* Hors du magasin : elle emportait `calculs/banque` dans le paquet
     d'entrée. Voir `state/ecritures.carnet`. */

  const [retour, setRetour] = useState<Retour>(null);
  const [enCours, setEnCours] = useState(false);
  const pointeesALaMain = pointees(faits.mouvementsBancaires);
  const idChamp = useId();

  /* Le choix du compte de l'import. `''` : non précisé ; `NOUVEAU` : le nom se
     saisit juste dessous, et le compte n'est créé qu'une fois le fichier lu —
     un fichier refusé ne doit pas laisser derrière lui un compte vide. */
  const [compteChoisi, setCompteChoisi] = useState<string>(() => (faits.comptes.length === 1 ? faits.comptes[0]?.id ?? '' : ''));
  const [nomNouveau, setNomNouveau] = useState('');
  const [filtreChoisi, setFiltreCompte] = useState<FiltreCompte>(TOUS_LES_COMPTES);
  const filtreCompte = filtreEffectif(filtreChoisi, faits.comptes);
  const etat = useMemo(() => etatAchats(faits, new Date(), undefined, filtreCompte), [faits, filtreCompte]);
  const resume = etat.resumeBanque;
  const ecart = useMemo(() => ecartAvecLaBanque(faits), [faits]);

  async function importer(fichier: File): Promise<void> {
    setRetour(null);
    const tropLourd = motifReleveTropVolumineux(fichier);
    if (tropLourd !== null) { setRetour({ ton: 'echec', texte: tropLourd }); return; }
    // Le nom d'un nouveau compte se contrôle AVANT de lire le fichier : un nom
    // refusé se corrige tout de suite, pas après un import à refaire.
    if (compteChoisi === NOUVEAU) {
      const valide = libelleCompteValide(nomNouveau, faits.comptes);
      if ('motif' in valide) { setRetour({ ton: 'echec', texte: valide.motif }); return; }
    }
    setEnCours(true);
    try {
      // Chargé au choix du fichier, comme le lecteur de PDF : ni l'analyseur OFX
      // ni la bascule CSV/OFX n'ont à peser sur l'ouverture de l'écran.
      const { lireFichierReleve } = await import('../../infra/releve');
      const lecture = await lireFichierReleve(fichier);
      if (lecture.statut === 'refuse') {
        setRetour({ ton: 'echec', texte: lecture.motif });
        return;
      }
      let compteId: string | null = compteChoisi === '' ? null : compteChoisi;
      if (compteChoisi === NOUVEAU) {
        const cree = ajouterCompte(nomNouveau);
        if ('motif' in cree) { setRetour({ ton: 'echec', texte: cree.motif }); return; }
        compteId = cree.id;
        setCompteChoisi(cree.id);
        setNomNouveau('');
      }
      const { ajoutes, deja, rattaches } = importerReleve(lecture.rapport.lignes, compteId);
      const nomCompte = libelleDuCompte(useFaits.getState().faits.comptes, compteId);
      setRetour({
        ton: 'succes',
        // Le nombre d'opérations déjà connues est dit explicitement : c'est
        // ce qui rassure sur le fait qu'un réimport n'a pas doublé le solde.
        texte: `${ajoutes} opération(s) ajoutée(s)`
          + (deja > 0 ? `, ${deja} déjà présente(s) et non dupliquée(s)` : '')
          + (rattaches > 0 && nomCompte !== null ? `, dont ${rattaches} rattachée(s) au compte « ${nomCompte} »` : '')
          + '.',
        rapport: lecture.rapport
      });
    } catch {
      setRetour({ ton: 'echec', texte: 'Le fichier n’a pas pu être lu.' });
    } finally {
      setEnCours(false);
    }
  }

  return (
    <>
      <div className={styles.grille}>
        <Chiffre libelle="Opérations" valeur={String(resume.total)} />
        <Chiffre libelle="Rapprochées" valeur={String(resume.rapproches)} ton="accent" />
        <Chiffre
          libelle="À trancher"
          valeur={String(resume.propositionsEvidentes + resume.ambigus)}
          ton={resume.propositionsEvidentes + resume.ambigus > 0 ? 'attention' : 'neutre'}
        />
        <Chiffre libelle="Sans candidat" valeur={String(resume.sansCandidat)} />
      </div>

      {ecart !== null && (
        <p role="status">
          {ecart.ecart === 0
            ? <>Du {dateCourte(ecart.du)} au {dateCourte(ecart.au)}, ta banque et tes faits tombent d’accord : <Montant>{eur(ecart.banque)}</Montant> de mouvement.</>
            : <>Du {dateCourte(ecart.du)} au {dateCourte(ecart.au)}, ta banque a bougé de <Montant>{eur(ecart.banque)}</Montant> et tes
              faits de <Montant>{eur(ecart.faits)}</Montant> : écart de <Montant>{eur(ecart.ecart)}</Montant>. Une opération
              à traiter ou une saisie absente du relevé l’explique souvent.</>}
        </p>
      )}

      <section className={styles.carte} aria-labelledby={`${idChamp}-import`}>
        <h2 id={`${idChamp}-import`} className={styles.titreCarte}>
          Importer un relevé
          <Info libelle="Ce que l’import accepte, et ce qu’il en fait">
            Un fichier CSV ou OFX exporté depuis la banque. Il n’existe pas de
            format CSV commun&nbsp;: séparateur, format de date, montant signé
            ou réparti sur deux colonnes Débit et Crédit varient d’un
            établissement à l’autre. L’import dit ce qu’il a compris, pour que
            tu puisses le vérifier. Réimporter un relevé qui recouvre le
            précédent n’ajoute que ce qui manque&nbsp;: le solde ne double
            pas. Choisis le compte du relevé&nbsp;: un fichier OFX ou CSV
            ne dit pas de quel compte il vient. Réimporter un relevé d’avant
            les comptes, avec son compte, rattache ses opérations sans les
            dupliquer.
          </Info>
        </h2>

        <div className={styles.champCompte}>
          <label className={styles.champFichier} htmlFor={`${idChamp}-compte`}>Compte du relevé</label>
          <select
            id={`${idChamp}-compte`}
            value={compteChoisi}
            disabled={enCours}
            onChange={(e) => setCompteChoisi(e.target.value)}
          >
            <option value="">Non précisé</option>
            {faits.comptes.map((c) => <option key={c.id} value={c.id}>{c.libelle}</option>)}
            <option value={NOUVEAU}>Nouveau compte…</option>
          </select>
          {compteChoisi === NOUVEAU && (
            <>
              <label className={styles.champFichier} htmlFor={`${idChamp}-nom`}>Nom du nouveau compte</label>
              <input
                id={`${idChamp}-nom`}
                value={nomNouveau}
                maxLength={LIBELLE_COMPTE_MAX}
                disabled={enCours}
                onChange={(e) => setNomNouveau(e.target.value)}
              />
            </>
          )}
        </div>

        <label className={styles.champFichier} htmlFor={`${idChamp}-fichier`}>
          Fichier du relevé (CSV ou OFX)
        </label>
        <input
          id={`${idChamp}-fichier`}
          type="file"
          accept=".csv,.ofx,.qfx,text/csv,text/plain,application/x-ofx"
          disabled={enCours}
          onChange={(e) => {
            const fichier = e.target.files?.[0];
            if (fichier) void importer(fichier);
          }}
        />

        {retour !== null && (
          <div role="status" className={styles.retour}>
            <p className={retour.ton === 'succes' ? styles.succes : styles.echec}>
              {retour.texte}
            </p>
            {retour.ton === 'succes' && <Interpretation rapport={retour.rapport} />}
          </div>
        )}

        {/*
          * EFFACER LE RELEVÉ DEMANDE UNE CONFIRMATION, QUI DIT CE QUI PART.
          *
          * Un clic vidait tout, sans retour possible : chaque rapprochement
          * fait à la main et chaque rémunération pointée avec. Les dépenses
          * et les recettes, elles, restent — on le dit aussi, pour qu'on ose
          * effacer un relevé importé par erreur.
          */}
        {resume.total > 0 && (
          <ConfirmationSurPlace
            libelle="Effacer les opérations importées"
            classeDeclencheur={styles.action}
            consequence={(
              <>
                {resume.total} opération{resume.total > 1 ? 's' : ''} quitteront le relevé
                {pointeesALaMain > 0 && (
                  <>, dont {pointeesALaMain} déjà rapprochée{pointeesALaMain > 1 ? 's' : ''} ou
                    pointée{pointeesALaMain > 1 ? 's' : ''} à la main — ce travail sera perdu</>
                )}. Tes dépenses et tes recettes restent, tes échéances payées aussi.
              </>
            )}
            libelleConfirmer="Tout effacer"
            libelleGarder="Garder le relevé"
            onConfirmer={() => { viderReleve(); setRetour(null); }}
          />
        )}
      </section>

      <ComptesDuReleve faits={faits} compteChoisi={compteChoisi} onRetire={() => setCompteChoisi('')} />

      {resume.total === 0
        ? (
          <section className={styles.carte}>
            <p className={styles.vide}>
              Aucun relevé importé. Tant qu’il n’y en a pas, le solde affiché
              reste le solde initial saisi&nbsp;: il n’est pas suivi, et les
              dépenses ne sont présentées comme rapprochées nulle part.
            </p>
          </section>
        )
        : (
          /*
           * La sixième et dernière carte que `05-spec-ecrans.md` nomme comme
           * pliable (`ReconCard`). Sa synthèse porte ce qui RESTE à traiter,
           * pas ce qui est fait : un rapprochement terminé n'appelle aucune
           * décision, et une carte repliée qui annoncerait « 42 opérations »
           * ne dirait pas s'il faut l'ouvrir.
           */
          <CartePliable
            id="rapprochement"
            ecran="achats"
            titre="Opérations"
            aide={<Info libelle="Pourquoi rien n’est rapproché automatiquement">
                  Une seule correspondance ne fait pas une certitude. L’ancienne
                  application appariait seule et n’en laissait aucune
                  trace&nbsp;: un appariement faux devenait invisible, et
                  « tout est rapproché » ne renvoyait à aucun fait vérifiable.
                  {' '}Une opération qu’aucune écriture ne porte se classe de
                  deux façons. « Sans contrepartie »&nbsp;: l’argent a bien
                  bougé — des frais bancaires, un remboursement — et elle
                  compte dans ton solde calculé. « Ignorer »&nbsp;: elle ne
                  regarde pas ton activité — un virement vers un autre de tes
                  comptes, une opération annulée — et elle ne compte nulle
                  part. Les deux se reprennent.
                </Info>}
            resume={syntheseRapprochement(etat.mouvements)}
          >
            <div className={styles.filtre}>
              <SegmentCompte
                comptes={faits.comptes}
                valeur={filtreCompte}
                sansCompte={aDesLignesSansCompte(faits)}
                onChoisir={setFiltreCompte}
              />
            </div>
            <ul className={styles.liste}>
              {etat.mouvements.map((m) => (
                <LigneMouvement
                  key={m.id}
                  mouvement={m}
                  candidats={etat.candidats.get(m.id) ?? []}
                  echeance={etat.echeancesEnFace.get(m.id) ?? null}
                  compte={faits.comptes.length === 0 ? null : (libelleDuCompte(faits.comptes, m.compteId) ?? 'Non précisé')}
                />
              ))}
            </ul>
          </CartePliable>
        )}
    </>
  );
}

/**
 * Ce que la lecture a compris du fichier.
 *
 * Affiché systématiquement, pas seulement en cas de doute : une colonne mal
 * interprétée produit des montants plausibles, et rien ne la signalerait.
 */
function Interpretation({ rapport }: { rapport: RapportLecture }) {
  const { interpretation: i, ignorees } = rapport;
  return (
    <>
      <dl className={styles.detail}>
        {/* Un OFX n'a ni séparateur ni colonnes : ce sont des balises. Le dire avec
            les mots du CSV ferait chercher des colonnes qui n'existent pas. */}
        {i.separateur === 'OFX'
          ? <div className={styles.ligne}><dt>Format</dt><dd>OFX</dd></div>
          : <div className={styles.ligne}><dt>Séparateur</dt><dd>{i.separateur}</dd></div>}
        <div className={styles.ligne}><dt>{i.separateur === 'OFX' ? 'Balise date' : 'Colonne date'}</dt><dd>{i.colonneDate}</dd></div>
        <div className={styles.ligne}><dt>{i.separateur === 'OFX' ? 'Balises libellé' : 'Colonne libellé'}</dt><dd>{i.colonneLibelle}</dd></div>
        <div className={styles.ligne}><dt>{i.separateur === 'OFX' ? 'Balise montant' : 'Colonne montant'}</dt><dd>{i.colonneMontant}</dd></div>
        <div className={styles.ligne}><dt>Format de date</dt><dd>{i.formatDate}</dd></div>
      </dl>
      {ignorees.length > 0 && (
        <details className={styles.repli}>
          <summary>{ignorees.length} ligne(s) écartée(s)</summary>
          <ul className={styles.ecartes}>
            {ignorees.slice(0, 20).map((l, rang) => (
              // Le rang s'ajoute au numéro : un OFX tenu sur une seule ligne donne le même « n° de ligne »
              // à toutes ses opérations écartées, et des clés identiques feraient disparaître des lignes.
              <li key={`${l.ligne}-${rang}`}>Ligne {l.ligne} — {l.motif}</li>
            ))}
            {ignorees.length > 20 && <li>…et {ignorees.length - 20} autre(s).</li>}
          </ul>
        </details>
      )}
    </>
  );
}

/** Les opérations sur lesquelles on a déjà tranché : rapprochées, pointées sans contrepartie, ou ignorées. */
function pointees(mouvements: readonly MouvementBancaire[]): number {
  return mouvements.filter((m) => !estATraiter(m)).length;
}

function LigneMouvement(
  { mouvement, candidats, echeance, compte }: {
    mouvement: MouvementBancaire;
    candidats: readonly EcritureRapprochable[];
    /** L'échéance que ce débit règle probablement : voir `echeanceDuDebit`. */
    echeance: EcritureRapprochable | null;
    /** Le libellé du compte — `null` tant qu'aucun compte n'est déclaré. */
    compte: string | null;
  }
) {
  const [refus, setRefus] = useState<string | null>(null);
  /* Le formulaire de la part d'impôt, ouvert sur cette ligne. */
  const [avecImpot, setAvecImpot] = useState(false);
  /* Le classement demandé, tenu en attente tant qu'on n'a pas répondu de
     l'échéance de même montant. */
  const [enSuspens, setEnSuspens] = useState<(() => void) | null>(null);
  const rapprocher = (id: string, ecritureId: string | null): void => {
    setEnSuspens(null);
    setRefus(rapprocherMouvement(id, ecritureId));
  };
  const saufEcheance = (classer: () => void): void => {
    if (echeance === null) classer(); else setEnSuspens(() => classer);
  };
  const marquerSans = marquerSansContrepartie;
  const ignorer = ignorerMouvement;
  const debit = mouvement.montant < 0;

  return (
    <li className={styles.mouvement}>
      <span className={styles.ligneTitre}>
        <span className={styles.ligneLibelle}>{mouvement.libelle || 'Sans libellé'}</span>
        <span className={`${styles.ligneMontant} ${debit ? styles.debit : styles.credit}`}>
          <Montant>{eur(mouvement.montant)}</Montant>
        </span>
      </span>
      <span className={styles.ligneMeta}>
        <span>{dateCourte(mouvement.date)}</span>
        <span aria-hidden="true">·</span>
        <span>{debit ? 'Débit' : 'Crédit'}</span>
        {compte !== null && <><span aria-hidden="true">·</span><span>{compte}</span></>}
      </span>

      {refus !== null && <p role="alert" className={styles.echec}>{refus}</p>}

      {avecImpot
        ? <VirementAvecImpot mouvement={mouvement} onFini={() => setAvecImpot(false)} />
        : mouvement.rapprocheAvec !== null
        ? (
          <span className={styles.actions}>
            <span className={styles.etatAccent}>Rapprochée</span>
            <button
              type="button"
              className={styles.action}
              onClick={() => rapprocher(mouvement.id, null)}
            >
              Défaire
            </button>
          </span>
        )
        : mouvement.sansContrepartie !== null
          ? (
            <span className={styles.actions}>
              <span className={styles.etat}>
                {mouvement.sansContrepartie === 'remuneration'
                  ? mouvement.impot == null
                    ? 'Rémunération versée'
                    : <>Pour toi <Montant>{eur(partsDuVirement(mouvement).pourToi)}</Montant>, et <PartImpotDite part={mouvement.impot} /></>
                  : 'Sans contrepartie'}
                {/* Les lignes classées avant que les échéances soient
                    proposées : rien d'autre ne dit qu'elles comptent en double. */}
                {echeance !== null && (
                  <> — même montant qu’une échéance ({echeanceDite(echeance)}). Si c’est elle, elle compte deux
                    fois&nbsp;: reprends la ligne pour l’y rattacher.</>
                )}
              </span>
              <button
                type="button"
                className={styles.action}
                onClick={() => marquerSans(mouvement.id, null)}
              >
                Reprendre
              </button>
              {mouvement.sansContrepartie === 'remuneration' && debit && (
                <button type="button" className={styles.action} onClick={() => setAvecImpot(true)}>
                  {mouvement.impot == null ? 'Il comprend de l’impôt' : 'Changer la part d’impôt'}
                </button>
              )}
            </span>
          )
          : mouvement.ignoree
            ? (
              <span className={styles.actions}>
                {/* Dit ce que l'état fait au solde : c'est toute la différence
                    avec « sans contrepartie », et elle ne se devine pas. */}
                <span className={styles.etat}>Ignorée — ne compte pas dans ton solde</span>
                <button
                  type="button"
                  className={styles.action}
                  onClick={() => ignorer(mouvement.id, false)}
                >
                  Reprendre
                </button>
              </span>
            )
          : enSuspens !== null && echeance !== null
            ? (
              <AvertirEcheance
                echeance={echeance}
                classes={{ cadre: styles.avertir, gestes: styles.actions, geste: styles.action }}
                onPointer={() => rapprocher(mouvement.id, echeance.id)}
                onQuandMeme={() => { enSuspens(); setEnSuspens(null); }}
                onAnnuler={() => setEnSuspens(null)}
              />
            )
          : (
            <>
              {candidats.length === 0
                ? (
                  <span className={styles.etat}>
                    Aucune écriture de même montant à {debit ? 'cette dépense' : 'cette recette'}
                    {' '}dans les jours voisins.
                  </span>
                )
                : (
                  <span className={styles.etat}>
                    {candidats.length === 1
                      ? 'Une écriture correspond :'
                      : `${candidats.length} écritures correspondent :`}
                  </span>
                )}
              <span className={styles.actions}>
                {/* Une sortie qu'aucune écriture n'explique est d'abord, le plus
                    souvent, un achat — un repas, un abonnement : la saisie de
                    l'achat s'ouvre préremplie et reliée à l'opération, pour sa
                    pièce et sa TVA. */}
                {debit && candidats.length === 0 && (
                  <a className={styles.action} href={`#/achats/depense:${encodeURIComponent(mouvement.id)}`}>
                    C’est un achat&nbsp;: créer la dépense
                  </a>
                )}
                {candidats.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={styles.action}
                    onClick={() => rapprocher(mouvement.id, c.id)}
                  >
                    {/* Une échéance impayée est payée par ce geste : il le dit. */}
                    {c.nature === 'echeance'
                      ? `${echeanceDite(c)}${c.aPayer === true ? ' — la marquer payée' : ''}`
                      : `${c.libelle || 'Sans libellé'} — ${dateCourte(c.date)}`}
                  </button>
                ))}
                {/* La rémunération est proposée sur les DÉBITS seulement :
                    un crédit ne peut pas être un virement qu'on s'est versé,
                    et l'offrir inviterait à mal classer une recette. */}
                {debit && (
                  <button
                    type="button"
                    className={styles.action}
                    onClick={() => saufEcheance(() => marquerSans(mouvement.id, 'remuneration'))}
                  >
                    Rémunération que je me suis versée
                  </button>
                )}
                {/* Décision 17 : on vire aussi de quoi payer l'impôt, qui se
                    règle depuis le compte personnel. Ce n'est pas une
                    rémunération. Les deux partent souvent ensemble : la part se dit
                    (décision 41). */}
                {debit && (
                  <button
                    type="button"
                    className={styles.action}
                    onClick={() => saufEcheance(() => setAvecImpot(true))}
                  >
                    Versement à moi, impôt compris
                  </button>
                )}
                <button
                  type="button"
                  className={styles.action}
                  onClick={() => saufEcheance(() => marquerSans(mouvement.id, 'autre'))}
                >
                  Sans contrepartie
                </button>
                {/* Ce que le geste fait au solde est dit dans l'aide de la
                    carte, puis sur la ligne une fois ignorée : des frais
                    bancaires ignorés laisseraient le solde calculé trop haut
                    de leur montant, et rien d'autre ne le signalerait. */}
                <button
                  type="button"
                  className={styles.action}
                  onClick={() => ignorer(mouvement.id, true)}
                >
                  Ignorer
                </button>
              </span>
            </>
          )}

      {/* Retirer UNE ligne — celle d'un autre compte, un doublon — sans
          effacer tout le relevé. Confirmée sur place, comme tout ce qui ne se
          défait pas. */}
      <ConfirmationSurPlace
        libelle="Retirer du relevé"
        precision={`${mouvement.libelle || 'sans libellé'}, ${dateCourte(mouvement.date)}`}
        classeDeclencheur={styles.actionDiscrete}
        consequence={(
          <>
            Cette ligne quittera le relevé
            {mouvement.rapprocheAvec !== null && ', avec son rapprochement — la pièce rapprochée reste au registre'}.
            {' '}Un nouvel import du même relevé la ramènerait.
          </>
        )}
        libelleConfirmer="Retirer la ligne"
        onConfirmer={() => retirerMouvement(mouvement.id)}
      />
    </li>
  );
}

function Chiffre(
  { libelle, valeur, ton = 'neutre' }: {
    libelle: string;
    valeur: string;
    ton?: 'neutre' | 'accent' | 'attention';
  }
) {
  const classe = ton === 'attention' ? styles.attention
    : ton === 'accent' ? styles.accent : '';
  return (
    <div className={styles.chiffre}>
      <span className={styles.libelle}>{libelle}</span>
      <span className={`${styles.montant} ${classe}`}><Montant>{valeur}</Montant></span>
    </div>
  );
}

/**
 * Ce que la carte de rapprochement dit une fois repliée.
 *
 * Elle porte ce qui RESTE à traiter, jamais ce qui est fait. Un rapprochement
 * terminé n'appelle aucune décision ; une carte repliée qui annoncerait
 * « 42 opérations » ne dirait pas s'il faut l'ouvrir, ce qui est précisément la
 * question à laquelle une synthèse doit répondre.
 *
 * Aucun montant ici, et ce n'est pas un oubli : le nombre d'opérations en
 * attente suffit à décider, et il se lit sans démasquer l'écran.
 */
function syntheseRapprochement(mouvements: readonly MouvementBancaire[]): string {
  const enAttente = mouvements.filter(estATraiter).length;
  if (mouvements.length === 0) return 'Aucune opération importée.';
  // Les ignorées se disent : « toutes traitées » ne doit pas laisser croire
  // que tout a été rapproché quand une part a été écartée.
  const ignorees = mouvements.filter((m) => m.ignoree).length;
  const suite = ignorees === 0 ? '' : ` ${ignorees} ignorée${ignorees > 1 ? 's' : ''}.`;
  if (enAttente === 0) {
    return `${mouvements.length} opération${mouvements.length > 1 ? 's' : ''}, toutes traitées.${suite}`;
  }
  return `${enAttente} opération${enAttente > 1 ? 's' : ''} à rapprocher `
    + `sur ${mouvements.length}.${suite}`;
}
