import { useId, useMemo, useState } from 'react';
import { useFaits } from '../../state/store';
import {
  ajouterCompte, viderReleve
} from '../../state/ecritures.achats';
import {
  type FiltreCompte, TOUS_LES_COMPTES, aDesLignesSansCompte, filtreEffectif
} from '../../state/selecteurs.achats.compte';
import { libelleDuCompte } from '../../domain/calculs/comptes';
import { classerLesSures } from '../../state/ecritures.classement';
import { importerReleve } from '../../state/ecritures.carnet';
import { etatAchats } from '../../state/selecteurs.achats';
import { ecartAvecLaBanque } from '../../state/selecteurs.reglages';
import type { MouvementBancaire } from '../../domain/calculs/banque';
import { classeeSeule, estATraiter } from '../../domain/calculs/banque.etat';
import { motifReleveTropVolumineux } from '../../infra/releveCsv';
import type { RapportLecture } from '../../infra/releveCsv';
import { Info } from '../components/Info';
import { CartePliable } from '../components/CartePliable';
import { SegmentCompte } from '../components/SegmentCompte';
import { ConfirmationSurPlace } from '../components/ConfirmationSurPlace';
import { dateCourte, eur } from '../format';
import styles from './Releve.module.css';
import { Montant } from '../components/Montant';
import { LignesDuReleve } from './Releve.lignes';
import { ComptesDuReleve } from './Releve.comptes';
import { LIBELLE_COMPTE_MAX, libelleCompteValide } from '../../domain/calculs/comptes';

/** Valeur de la liste des comptes qui demande à en créer un. */
const NOUVEAU = '__nouveau__';

/**
 * Relevé bancaire — import et rapprochement.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUI EST SÛR SE CLASSE SEUL, LE RESTE SE DEMANDE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'ancienne application appariait automatiquement les opérations et écrivait
 * le résultat sans poser d'état consultable. Un appariement faux devenait donc
 * invisible, et « chaque opération est rapprochée » ne renvoyait à aucun fait
 * vérifiable.
 *
 * Ici, une ligne ne se classe seule que sur deux signes à la fois : le montant
 * au centime, et la date de l'échéance ou une règle posée (décision 41, voir
 * `banque.sure`). Elle s'affiche à part, dit ses signes, et s'annule d'un
 * geste. Un seul signe, même s'il n'y a qu'un candidat : l'écran demande.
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
  const enAttente = etat.mouvements.filter(estATraiter).length;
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
      const { ajoutes, deja, rattaches, nouvelles } = importerReleve(lecture.rapport.lignes, compteId);
      const seules = classerLesSures(nouvelles);
      const nomCompte = libelleDuCompte(useFaits.getState().faits.comptes, compteId);
      setRetour({
        ton: 'succes',
        // Le nombre d'opérations déjà connues est dit explicitement : c'est
        // ce qui rassure sur le fait qu'un réimport n'a pas doublé le solde.
        texte: `${ajoutes} opération(s) ajoutée(s)`
          + (deja > 0 ? `, ${deja} déjà présente(s) et non dupliquée(s)` : '')
          + (rattaches > 0 && nomCompte !== null ? `, dont ${rattaches} rattachée(s) au compte « ${nomCompte} »` : '')
          + (seules > 0 ? `, ${seules} classée(s) seule(s)` : '')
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
        <Chiffre libelle="Classées seules" valeur={String(etat.mouvements.filter(classeeSeule).length)} />
        <Chiffre libelle="À toi de dire" valeur={String(enAttente)} ton={enAttente > 0 ? 'attention' : 'neutre'} />
      </div>

      {ecart !== null && (
        <p role="status">
          {ecart.ecart === 0
            ? <>Du {dateCourte(ecart.du)} au {dateCourte(ecart.au)}, ta banque et tes faits tombent d’accord : <Montant>{eur(ecart.banque)}</Montant> de mouvement.</>
            : <>Du {dateCourte(ecart.du)} au {dateCourte(ecart.au)}&nbsp;: écart de <Montant>{eur(ecart.ecart)}</Montant> entre ta banque
              (<Montant>{eur(ecart.banque)}</Montant>) et tes faits (<Montant>{eur(ecart.faits)}</Montant>).
              <Info libelle="D’où vient souvent cet écart">
                Une opération à traiter, ou une saisie absente du relevé.
              </Info></>}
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
          <div className={styles.releve}>
          <CartePliable
            id="rapprochement"
            ecran="achats"
            titre="Ton relevé"
            {...(enAttente === 0 ? {} : {
              actions: <span className={styles.pastilleAttend}>{enAttente} ligne{enAttente > 1 ? 's' : ''} t’attend{enAttente > 1 ? 'ent' : ''}</span>
            })}
            aide={<Info libelle="Ce qui se classe seul, et ce que FREEL demande">
                  À l’import, FREEL compare chaque ligne à ce qu’il attend&nbsp;: tes
                  échéances, tes encaissements, tes règles. Elle se classe seule
                  avec deux signes à la fois — le montant au centime, et la date de
                  l’échéance ou une règle que tu as posée —, et s’annule d’un geste.
                  Un seul signe ne fait pas une certitude&nbsp;: FREEL te demande. Ta
                  réponse devient une règle quand le même libellé revient au même
                  montant&nbsp;; tes règles se relisent et s’effacent dans Réglages,
                  Trésorerie & versements.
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
            <LignesDuReleve faits={faits} etat={etat} />
          </CartePliable>
          </div>
        )}

      {/* Après les lignes : au téléphone, elles attendaient sous l'import ET les comptes. */}
      <ComptesDuReleve faits={faits} compteChoisi={compteChoisi} onRetire={() => setCompteChoisi('')} />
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
  // Pas celles que FREEL a classées : un nouvel import les classerait de même.
  return mouvements.filter((m) => !estATraiter(m) && !classeeSeule(m)).length;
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
  return `${enAttente} opération${enAttente > 1 ? 's' : ''} à classer `
    + `sur ${mouvements.length}.${suite}`;
}
