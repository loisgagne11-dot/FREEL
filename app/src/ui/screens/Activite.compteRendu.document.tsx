import { useEffect, useMemo, useRef, useState } from 'react';
import type { DateISO, Mois } from '../../domain/types';
import { type SemaineCra, type VolumeClient, pourDestinataire, syntheseHebdomadaire } from '../../domain/calculs/cra';
import { nommerFeries } from '../../domain/calculs/calendrier.noms';
import { type StatutCra, statutCra, suiviDe } from '../../domain/calculs/suiviCra';
import { adresseDuDestinataire, destinatairesDuMois, journeesDuMois } from '../../state/selecteurs.cra';
import { lieuxDuMois } from '../../state/selecteurs.planning';
import { dateDuJour } from '../../state/selecteurs';
import { zoneFeriesDe } from '../../state/schema';
import { courrielDuCra, lienMailto } from '../../domain/calculs/courrielCra';
import { partagerFichier, peutPartagerFichier } from '../../infra/partage';
import { ouvrirMessagerie } from '../../infra/messagerie';
import { useFaits } from '../../state/store';
import { daterEtapeCra, noterSemaineCra } from '../../state/ecritures.activite';
import { DocumentCra } from '../documents/DocumentCra';
import { enJours, modeleDuCra } from '../documents/modeleCra';
import { Apercu, useSortieDocument } from '../documents/Apercu';
import { nomDeFichier, telecharger } from '../../infra/telechargement';
import { useToast } from '../components/Toasts';
import { moisLong } from '../format';
import styles from './Activite.compteRendu.module.css';

/**
 * Le compte rendu d'un mois, pour un client.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LES JOURS NE SE SAISISSENT PAS ICI, ET C'EST VOULU
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Une saisie des jours créerait exactement ce que l'invariant n° 4 interdit —
 * une SECONDE source pour les journées travaillées, à côté du planning. Le
 * défaut serait concret : « 2 jours de télétravail cette semaine » ne dit pas
 * LESQUELS. Les répartir pour pouvoir les enregistrer inventerait des faits ;
 * ne pas les enregistrer donnerait un document qui contredit le planning dès
 * qu'on y touche — et un CRA qui ne correspond pas au plan de charge ne prouve
 * rien. L'utilisateur l'a posé dans ces termes : « quand je mets à jour
 * l'activité, ça ajuste les factures et le CRA ? C'est impératif que tout soit
 * aligné. »
 *
 * Les jours viennent donc du planning, en lecture seule. « Préciser » y ramène,
 * les jours sans lieu déjà choisis. Une seule chose se saisit : la phrase de
 * tâches accomplies, qui ne se déduit d'aucun fait enregistré.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN DOCUMENT PAR CLIENT, PAR DÉFAUT
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le CRA se remet au client, qui le signe. Le document « tous clients » existe
 * — il sert de récapitulatif interne — mais il n'est pas le défaut, et son
 * choix s'accompagne d'un avertissement : l'envoyer expose à chaque client le
 * volume consacré aux autres.
 */
export interface ProprietesDocument {
  readonly mois: Mois;
  /** `null` : tous les clients, le récapitulatif interne. */
  readonly client: string | null;
  readonly onClient: (nom: string | null) => void;
  readonly onPreciser: (mois: Mois, dates: readonly DateISO[]) => void;
  /** Au téléphone, le document prend la page : de quoi revenir à la liste. */
  readonly onRetour: (() => void) | null;
}

/** Valeur du sélecteur de destinataire pour le document tous clients. */
const TOUS = '\u0000tous';

/*
 * Ce que l'utilisateur pose, c'est une DATE — celle du jour — et non un statut :
 * le libellé se lit des dates (`statutCra`), et « Annuler » défait la dernière
 * étape sans qu'aucun autre champ ne reste à corriger.
 */
const ETAPES = [
  { statut: 'a_envoyer', nom: 'À envoyer', etape: null, geste: '', annuler: '' },
  { statut: 'envoye', nom: 'Envoyé', etape: 'envoyeLe', geste: 'Marquer comme envoyé', annuler: 'Annuler l’envoi' },
  { statut: 'valide', nom: 'Validé', etape: 'valideLe', geste: 'Marquer comme validé', annuler: 'Annuler la validation' },
  { statut: 'archive', nom: 'Archivé', etape: 'archiveLe', geste: 'Archiver', annuler: 'Annuler l’archivage' }
] as const satisfies readonly { readonly statut: StatutCra; readonly [cle: string]: unknown }[];

const JOUR_ET_MOIS = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const jourCourt = (d: DateISO): string => JOUR_ET_MOIS.format(new Date(`${d}T00:00:00Z`));
const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export function DocumentDuMois({ mois: m, client, onClient, onPreciser, onRetour }: ProprietesDocument) {
  const faits = useFaits((e) => e.faits);
  const sortie = useSortieDocument();
  const toast = useToast();
  const [apercu, setApercu] = useState(false);
  const titre = useRef<HTMLHeadingElement | null>(null);
  const seul = onRetour !== null;

  // Au téléphone, le document remplace la liste : le focus était sur une ligne
  // qui n'existe plus, et la tabulation repartait du haut de la page.
  useEffect(() => { if (seul) titre.current?.focus(); }, [seul]);

  const destinataires = useMemo(() => destinatairesDuMois(faits, m), [faits, m]);
  /* Le destinataire suit le mois : un client qui n'a pas travaillé en juillet ne
     peut pas rester sélectionné sur le CRA de juillet. Dérivé, plutôt qu'un
     état à remettre d'accord. */
  const destinataire = client === null && destinataires.length > 1
    ? null
    : (destinataires.find((d) => d.nom === client)?.nom ?? destinataires[0]?.nom ?? null);

  const synthese = useMemo(
    () => pourDestinataire(syntheseHebdomadaire(m, journeesDuMois(faits, m)), destinataire), [faits, m, destinataire]
  );
  const lieux = useMemo(() => lieuxDuMois(faits, m, dateDuJour(), destinataire), [faits, m, destinataire]);
  const feries = useMemo(() => nommerFeries(Number(m.slice(0, 4)), zoneFeriesDe(faits)), [faits, m]);

  const cleNotes = destinataire ?? '';
  const taches = useMemo(() => {
    const par: Record<string, string> = {};
    for (const n of faits.notesCra) {
      if (n.destinataire === cleNotes) par[n.semaine] = n.texte;
    }
    return par;
  }, [faits.notesCra, cleNotes]);

  const modele = useMemo(
    () => modeleDuCra(synthese, faits.entreprise, destinataire, taches),
    [synthese, faits.entreprise, destinataire, taches]
  );
  const vide = synthese.semaines.length === 0;

  const imprimer = (): void => sortie(
    'imprimer', `CRA ${moisLong(m)}${destinataire === null ? '' : ` — ${destinataire}`}`, modele.morceauxDuNom, 'PDF'
  );

  /*
   * LE PDF SE FABRIQUE AU CLIC, DEPUIS LE MODÈLE QUE L'APERÇU AFFICHE.
   *
   * L'écrivain et la mise en page arrivent à ce moment-là : on ouvre
   * le document pour relire, et la plupart des ouvertures ne téléchargent
   * rien. Le fichier lit `modele`, le même objet que `DocumentCra` vient de
   * rendre — pas une seconde lecture des faits qui pourrait diverger.
   *
   * Un module différé peut manquer (déploiement entre l'ouverture de la page
   * et le clic, réseau coupé) : on le DIT, au lieu d'un bouton qui ne fait
   * rien, et « Imprimer » reste là pour s'en passer.
   */
  async function fabriquerPdf(): Promise<{ readonly nom: string; readonly contenu: Blob } | null> {
    try {
      const { pdfDuCra } = await import('../documents/craPdf');
      const nom = `${nomDeFichier(...modele.morceauxDuNom)}.pdf`;
      return { nom, contenu: new Blob([pdfDuCra(modele, new Date())], { type: 'application/pdf' }) };
    } catch {
      toast('Le PDF n’a pas pu être préparé — réessaie, ou passe par « Imprimer »');
      return null;
    }
  }

  async function telechargerPdf(): Promise<void> {
    const pdf = await fabriquerPdf();
    if (pdf === null) return;
    telecharger(pdf.nom, pdf.contenu);
    toast(`${pdf.nom} téléchargé`);
  }

  /*
   * ENVOYER, C'EST PRÉPARER : FREEL N'EXPÉDIE RIEN (lot 44).
   *
   * Au téléphone, le menu « Partager » emporte le PDF dans la messagerie, avec
   * l'objet et le texte. Ailleurs, un lien `mailto:` ouvre un courriel prêt à
   * partir — mais il ne sait pas joindre de fichier : le PDF se télécharge à
   * côté, et le message le dit. Ni l'un ni l'autre ne confirme l'envoi : le
   * compte rendu ne se marque donc pas « envoyé » tout seul : « Marquer comme
   * envoyé » le note.
   */
  async function envoyer(): Promise<void> {
    const pdf = await fabriquerPdf();
    if (pdf === null) return;
    const courriel = courrielDuCra({
      mois: m,
      destinataire,
      adresse: destinataire === null ? '' : adresseDuDestinataire(faits, destinataire),
      emetteur: faits.entreprise.nom,
      jours: synthese.total
    });
    const fichier = new File([pdf.contenu], pdf.nom, { type: 'application/pdf' });
    if (peutPartagerFichier(fichier)) {
      const issue = await partagerFichier(fichier, navigator, { title: courriel.objet, text: courriel.corps });
      if (issue !== 'indisponible') return;
    }
    telecharger(pdf.nom, pdf.contenu);
    ouvrirMessagerie(lienMailto(courriel));
    toast(courriel.a === ''
      ? `${pdf.nom} téléchargé — joins-le au courriel, et ajoute l’adresse du client`
      : `${pdf.nom} téléchargé — joins-le au courriel qui s’ouvre`);
  }

  return (
    <article className={styles.carte} aria-labelledby="titre-du-cra">
      {onRetour !== null && (
        <button type="button" className={styles.lien} onClick={onRetour}>‹ Tous les mois</button>
      )}
      <header className={styles.tete}>
        <div>
          <h2 id="titre-du-cra" ref={titre} tabIndex={-1}>{majuscule(moisLong(m))}</h2>
          {destinataires.length > 1
            ? (
              <select
                className={styles.selecteur} aria-label="Destinataire"
                value={destinataire ?? TOUS}
                onChange={(e) => onClient(e.target.value === TOUS ? null : e.target.value)}
              >
                {destinataires.map((d) => <option key={d.id} value={d.nom}>Pour {d.nom}, {enJours(d.jours)}</option>)}
                <option value={TOUS}>Tous clients (récapitulatif interne)</option>
              </select>
            )
            : destinataire !== null && <p>Pour {destinataire}</p>}
        </div>
        {!vide && <strong>{enJours(synthese.total)}</strong>}
      </header>

      {vide
        ? (
          <p className={styles.vide}>
            Aucune journée travaillée sur ce mois. Le document se remplit depuis le planning, à partir du rythme de tes
            missions. <a href={`#/activite/planning-${m}`}>Voir le planning</a>
          </p>
        )
        : (
          <>
            {destinataire === null
              ? (
                <p className={styles.avertissement} role="status">
                  Ce document expose à chaque client le volume consacré aux autres. Il sert de récapitulatif ; pour
                  l’envoyer, choisis un client.
                </p>
              )
              : <Suivi mois={m} destinataire={destinataire} />}

            <div className={styles.gestes}>
              <button type="button" className={styles.plein} onClick={() => { void envoyer(); }}>Envoyer par courriel</button>
              <button type="button" aria-expanded={apercu} onClick={() => setApercu(!apercu)}>Aperçu</button>
              {/* Le seul fichier : le HTML autonome qu'on téléchargeait ici ne
                  s'ouvrait proprement que dans un navigateur, et un client
                  attend un PDF qu'il signe et archive. */}
              <button type="button" aria-label="Télécharger le PDF" onClick={() => { void telechargerPdf(); }}>PDF</button>
              <button type="button" onClick={imprimer}>Imprimer</button>
              {destinataire !== null && <EtapeSuivante mois={m} destinataire={destinataire} />}
            </div>

            {/* Toujours dans le document, même replié : « Imprimer » lit ce
                nœud, et l'aperçu montré est celui qui part. */}
            <div className={styles.apercu} hidden={!apercu}>
              <Apercu><DocumentCra modele={modele} /></Apercu>
            </div>

            <div className={styles.lieux}>
              <Lieux teletravail={lieux.teletravail} surSite={lieux.surSite} sansLieu={lieux.sansLieu} />
              {lieux.datesSansLieu.length > 0 && (
                <button type="button" className={styles.lien} onClick={() => onPreciser(m, lieux.datesSansLieu)}>Préciser ›</button>
              )}
            </div>

            {synthese.semaines.map((s) => (
              <section key={s.lundi} className={styles.semaine} aria-label={`Semaine ${s.rang}`}>
                <div>
                  <h3>Semaine {s.rang}</h3>
                  <p>{plage(s)}</p>
                  <LieuxDeLaSemaine volumes={s.volumes} parClient={destinataire === null} />
                  {[...feries].filter(([d]) => d.slice(0, 7) === m && lundiDe(d as DateISO) === s.lundi)
                    .map(([d, n]) => <p key={d}>{jourCourt(d as DateISO)}, férié, {n.nom}</p>)}
                </div>
                <textarea
                  rows={2} value={taches[s.lundi] ?? ''} aria-label={`Tâches accomplies, semaine ${s.rang}`}
                  placeholder="Ce que tu as fait cette semaine-là"
                  onChange={(e) => noterSemaineCra(s.lundi, cleNotes, e.target.value)}
                />
                <strong>{enJours(s.total)}</strong>
              </section>
            ))}
            <p className={styles.provenance}>
              Les jours viennent du planning : corrige une journée <a href={`#/activite/planning-${m}`}>là-bas</a>, le
              document suit. Seules les tâches s’écrivent ici.
            </p>
          </>
        )}
    </article>
  );
}

const lundiDe = (d: DateISO): string => {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
  return t.toISOString().slice(0, 10);
};

/** « 2 au 5 nov. » : la même semaine que le document, dans les mots de l'écran. */
const plage = (s: SemaineCra): string => (s.premierJour === s.dernierJour
  ? jourCourt(s.premierJour) : `${Number(s.premierJour.slice(8, 10))} au ${jourCourt(s.dernierJour)}`);

function LieuxDeLaSemaine({ volumes, parClient }: { readonly volumes: readonly VolumeClient[]; readonly parClient: boolean }) {
  return (
    <>
      {volumes.map((v) => (
        <p key={v.client}>
          {parClient && <>{v.client}, {enJours(v.total)} : </>}
          <Lieux teletravail={v.teletravail} surSite={v.surSite} sansLieu={v.nonPrecise} />
        </p>
      ))}
    </>
  );
}

function Lieux({ teletravail, surSite, sansLieu }: {
  readonly teletravail: number; readonly surSite: number; readonly sansLieu: number;
}) {
  const parts = ([[teletravail, 'télétravail', false], [surSite, 'sur site', false], [sansLieu, 'sans lieu', true]] as const)
    .filter(([n]) => n > 0).sort((a, b) => b[0] - a[0]);
  return (
    <span>
      {parts.map(([n, nom, manque], i) => (
        <span key={nom} className={manque ? styles.manque : undefined}>{i > 0 && ', '}{enJours(n)} {nom}</span>
      ))}
    </span>
  );
}

/** Où en est ce compte rendu, et quand : quatre étapes, la date sous chacune. */
function Suivi({ mois, destinataire }: { readonly mois: Mois; readonly destinataire: string }) {
  const suivi = suiviDe(useFaits((e) => e.faits.suiviCra), mois, destinataire);
  const rang = ETAPES.findIndex((e) => e.statut === statutCra(suivi));
  return (
    <ol className={styles.etapes} aria-label="Suivi de ce compte rendu">
      {ETAPES.map((e, i) => {
        const date = e.etape === null ? null : (suivi?.[e.etape] ?? null);
        return (
          <li key={e.statut} aria-current={i === rang ? 'step' : undefined} className={i > rang ? undefined : rang === 0 ? styles.enAttente : styles.passee}>
            {e.nom}{date !== null && <small>le {jourCourt(date)}</small>}
          </li>
        );
      })}
    </ol>
  );
}

function EtapeSuivante({ mois, destinataire }: { readonly mois: Mois; readonly destinataire: string }) {
  const suivi = suiviDe(useFaits((e) => e.faits.suiviCra), mois, destinataire);
  const rang = ETAPES.findIndex((e) => e.statut === statutCra(suivi));
  const [faite, suite] = [ETAPES[rang], ETAPES[rang + 1]];
  return (
    <span className={styles.suite}>
      {faite !== undefined && faite.etape !== null && (
        <button type="button" className={styles.lien} onClick={() => daterEtapeCra(mois, destinataire, faite.etape, null)}>{faite.annuler}</button>
      )}
      {suite !== undefined && suite.etape !== null && (
        <button type="button" onClick={() => daterEtapeCra(mois, destinataire, suite.etape, dateDuJour())}>{suite.geste}</button>
      )}
    </span>
  );
}
