import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DateISO, Mois } from '../../domain/types';
import type { SemaineCra } from '../../domain/calculs/cra';
import { nommerFeries } from '../../domain/calculs/calendrier.noms';
import { type DestinataireCra, type StatutCra, TOUT_LE_MOIS, memeDestinataire, statutCra, suiviDe } from '../../domain/calculs/suiviCra';
import { type PartDuDocument, adresseDuDestinataire, documentChoisi, documentsDuMois, partsDuDocument } from '../../state/selecteurs.cra';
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
import { Pour, clientsReunis } from './Activite.compteRendu.pour';
import styles from './Activite.compteRendu.module.css';

/**
 * Le compte rendu d'un mois, pour un destinataire.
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
 * RÉUNI POUR L'AGENCE, SEUL POUR SON CLIENT, ET UNE SEULE SAISIE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le client facturé peut demander tous ses clients finaux ; l'un d'eux, le
 * sien seulement. Les deux documents lisent les mêmes phrases, rangées par
 * client facturé et client final : écrites sur l'un, elles sont sur l'autre.
 * Une phrase par DOCUMENT aurait fait raconter deux fois la même semaine, et
 * la seconde fois autrement.
 *
 * Aucun document envoyé ne cite un client étranger à son destinataire : un
 * client final n'y voit que lui, une agence que les siens. « Tout le mois »
 * mélange les agences, et n'a donc ni envoi ni suivi.
 */
export interface ProprietesDocument {
  readonly mois: Mois;
  /** `null` : pas de choix, le premier document qu'on envoie chaque mois. */
  readonly choix: DestinataireCra | null;
  readonly onChoix: (d: DestinataireCra) => void;
  /** Le panneau « Pour qui ? » : la liste des comptes rendus l'ouvre aussi. */
  readonly pourQui: boolean;
  readonly onPourQui: (ouvert: boolean) => void;
  readonly onPreciser: (mois: Mois, dates: readonly DateISO[]) => void;
  /** Au téléphone, le document prend la page : de quoi revenir à la liste. */
  readonly onRetour: (() => void) | null;
}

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

export function DocumentDuMois({ mois: m, choix, onChoix, pourQui, onPourQui, onPreciser, onRetour }: ProprietesDocument) {
  const faits = useFaits((e) => e.faits);
  const sortie = useSortieDocument();
  const toast = useToast();
  const [apercu, setApercu] = useState(false);
  const titre = useRef<HTMLHeadingElement | null>(null);
  const seul = onRetour !== null;

  // Au téléphone, le document remplace la liste : le focus était sur une ligne
  // qui n'existe plus, et la tabulation repartait du haut de la page. Le panneau
  // « Pour qui ? », ouvert d'emblée depuis la liste, garde le sien.
  const aLArrivee = useRef(seul && !pourQui);
  useEffect(() => { if (aLArrivee.current) titre.current?.focus(); }, []);

  const documents = useMemo(() => documentsDuMois(faits, m), [faits, m]);
  const d = documentChoisi(documents, choix) ?? TOUT_LE_MOIS;
  const vide = documents.length === 0;
  const toutLeMois = memeDestinataire(d, TOUT_LE_MOIS);
  const possible = documents.find((x) => memeDestinataire(x, d));
  // `null` : le récapitulatif, qui ne porte le nom de personne.
  const nom = toutLeMois ? null : (possible?.nom ?? null);

  const parts = useMemo(
    () => partsDuDocument(faits, m, { clientFacture: d.clientFacture, destinataire: d.destinataire }),
    [faits, m, d.clientFacture, d.destinataire]
  );
  const total = parts.reduce((t, p) => t + p.synthese.total, 0);
  const lieux = useMemo(
    () => lieuxDuMois(faits, m, dateDuJour(), { clientFacture: d.clientFacture, destinataire: d.destinataire }),
    [faits, m, d.clientFacture, d.destinataire]
  );
  const feries = useMemo(() => nommerFeries(Number(m.slice(0, 4)), zoneFeriesDe(faits)), [faits, m]);

  /* Les phrases écrites pour tout le mois avant qu'elles ne se rangent par
     client : elles restent lisibles et corrigeables là où elles servaient. */
  const { notesDuMois, jours: joursDuMoisEntier } = useMemo(() => {
    const tout = partsDuDocument(faits, m, TOUT_LE_MOIS);
    const lundis = new Set<string>(tout.flatMap((p) => p.synthese.semaines.map((x) => x.lundi)));
    return {
      notesDuMois: faits.notesCra.filter((n) => memeDestinataire(n, TOUT_LE_MOIS) && lundis.has(n.semaine)),
      jours: tout.reduce((t, p) => t + p.synthese.total, 0)
    };
  }, [faits, m]);
  const plusieursFactures = new Set(documents.map((x) => x.clientFacture)).size > 1;

  const nommer = toutLeMois || d.destinataire === '';
  const parties = useMemo(() => parts.map((p) => ({
    cle: `${p.clientFacture}\u0000${p.destinataire}`,
    // Le même client final chez deux agences : deux parties, à distinguer.
    client: toutLeMois && p.destinataire !== p.clientFacture ? `${p.destinataire}, via ${p.clientFacture}` : p.destinataire,
    synthese: p.synthese,
    taches: Object.fromEntries(faits.notesCra.filter((n) => memeDestinataire(n, p)).map((n) => [n.semaine, n.texte])),
    part: p
  })), [parts, toutLeMois, faits.notesCra]);

  const modele = useMemo(
    () => modeleDuCra({
      mois: m, destinataire: nom, nommerLesClients: nommer, parties, ...(toutLeMois ? { notesDuMois } : {})
    }, faits.entreprise),
    [m, nom, nommer, parties, toutLeMois, notesDuMois, faits.entreprise]
  );

  /* Le document montré sans choix est le premier qu'on envoie chaque mois :
     toucher un interrupteur l'aurait remplacé sous le panneau. Ouvrir fige. */
  const ouvrirPourQui = useCallback((ouvert: boolean) => {
    if (ouvert && choix === null) onChoix({ clientFacture: d.clientFacture, destinataire: d.destinataire });
    onPourQui(ouvert);
  }, [choix, onChoix, onPourQui, d.clientFacture, d.destinataire]);

  const imprimer = (): void => sortie(
    'imprimer', `CRA ${moisLong(m)}${nom === null ? '' : ` — ${nom}`}`, modele.morceauxDuNom, 'PDF'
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
      destinataire: nom,
      adresse: adresseDuDestinataire(faits, d),
      emetteur: faits.entreprise.nom,
      jours: total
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
          {!vide && (
            <>
              <Pour
                mois={m} documents={documents} choisi={d} nom={nom ?? 'toi, tout le mois'}
                toutLeMois={plusieursFactures || notesDuMois.length > 0 ? joursDuMoisEntier : null}
                ouvert={pourQui} onOuvert={ouvrirPourQui} onChoisir={onChoix}
              />
              <p>
                {possible === undefined ? 'tous clients confondus'
                  : possible.genre === 'direct' ? 'en direct'
                    : possible.genre === 'final' ? `client final, via ${possible.clientFacture}`
                      : `client facturé, ${possible.clientsFinaux > 1 ? `ses ${clientsReunis(possible.clientsFinaux)}` : 'son client final'}`}
              </p>
            </>
          )}
        </div>
        {!vide && <strong>{enJours(total)}</strong>}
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
            {toutLeMois
              ? (
                <p className={styles.avertissement} role="status">
                  Ce document montre le volume de chaque client à côté des autres. Il est pour toi ; pour en envoyer
                  un, choisis un destinataire.
                </p>
              )
              : <Suivi mois={m} destinataire={d} />}

            <div className={styles.gestes}>
              {!toutLeMois && (
                <button type="button" className={styles.plein} onClick={() => { void envoyer(); }}>Envoyer par courriel</button>
              )}
              <button type="button" aria-expanded={apercu} onClick={() => setApercu(!apercu)}>Aperçu</button>
              {/* Le seul fichier : le HTML autonome qu'on téléchargeait ici ne
                  s'ouvrait proprement que dans un navigateur, et un client
                  attend un PDF qu'il signe et archive. */}
              <button type="button" aria-label="Télécharger le PDF" onClick={() => { void telechargerPdf(); }}>PDF</button>
              <button type="button" onClick={imprimer}>Imprimer</button>
              {!toutLeMois && <EtapeSuivante mois={m} destinataire={d} />}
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

            {parties.map((p, i) => {
              const semaines = <Semaines mois={m} part={p.part} taches={p.taches} feries={feries} client={nommer ? p.client : null} />;
              if (!nommer) return <div key={p.cle}>{semaines}</div>;
              const ecrites = p.synthese.semaines.filter((x) => (p.taches[x.lundi] ?? '') !== '').length;
              return (
                <details key={p.cle} className={styles.partie} open={i === 0}>
                  <summary>
                    <span>
                      <b>{p.client}</b>
                      <small>{ecrites === 0 ? 'aucune tâche écrite'
                        : `tâches écrites ${ecrites} semaine${ecrites > 1 ? 's' : ''} sur ${p.synthese.semaines.length}`}</small>
                    </span>
                    <strong>{enJours(p.synthese.total)}</strong>
                  </summary>
                  {semaines}
                </details>
              );
            })}
            {toutLeMois && notesDuMois.length > 0 && (
              <details className={styles.partie}>
                <summary><span><b>Toutes missions</b><small>écrit pour le mois entier</small></span></summary>
                {notesDuMois.map((n) => (
                  <section key={n.semaine} className={styles.semaine} aria-label={`Toutes missions, semaine du ${jourCourt(n.semaine)}`}>
                    <div><h3>Semaine du {jourCourt(n.semaine)}</h3></div>
                    <Taches semaine={n.semaine} pour={TOUT_LE_MOIS} texte={n.texte} nom={`Tâches accomplies, semaine du ${jourCourt(n.semaine)}, toutes missions`} />
                  </section>
                ))}
              </details>
            )}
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

/** Les semaines d'un client final : ses jours, lus au planning, et ce qui y a été fait. */
function Semaines({ mois, part, taches, feries, client }: {
  readonly mois: Mois; readonly part: PartDuDocument; readonly taches: Readonly<Record<string, string>>;
  readonly feries: ReturnType<typeof nommerFeries>;
  /** Le client à nommer quand le document en réunit plusieurs. */
  readonly client: string | null;
}) {
  const dit = client === null ? '' : `, ${client}`;
  return part.synthese.semaines.map((s) => (
    <section key={s.lundi} className={styles.semaine} aria-label={`Semaine ${s.rang}${dit}`}>
      <div>
        <h3>Semaine {s.rang}</h3>
        <p>{plage(s)}</p>
        {s.volumes.map((v) => (
          <p key={v.client}><Lieux teletravail={v.teletravail} surSite={v.surSite} sansLieu={v.nonPrecise} /></p>
        ))}
        {[...feries].filter(([d]) => d.slice(0, 7) === mois && lundiDe(d as DateISO) === s.lundi)
          .map(([d, n]) => <p key={d}>{jourCourt(d as DateISO)}, férié, {n.nom}</p>)}
      </div>
      <Taches semaine={s.lundi} pour={part} texte={taches[s.lundi] ?? ''} nom={`Tâches accomplies, semaine ${s.rang}${dit}`} />
      <strong>{enJours(s.total)}</strong>
    </section>
  ));
}

/**
 * La phrase d'une semaine.
 *
 * La frappe se garde ici : l'enregistrement retire les blancs de fin, et le
 * champ relu depuis les faits effaçait l'espace à mesure qu'on le tapait —
 * « Cadrage et recette » s'écrivait « Cadrageetrecette ».
 */
function Taches({ semaine, pour, texte, nom }: {
  readonly semaine: DateISO; readonly pour: DestinataireCra; readonly texte: string; readonly nom: string;
}) {
  const [frappe, setFrappe] = useState<string | null>(null);
  return (
    <textarea
      rows={2} value={frappe !== null && frappe.trim() === texte ? frappe : texte} aria-label={nom}
      placeholder="Ce que tu as fait cette semaine-là"
      onChange={(e) => { setFrappe(e.target.value); noterSemaineCra(semaine, pour, e.target.value); }}
      onBlur={() => setFrappe(null)}
    />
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
function Suivi({ mois, destinataire }: { readonly mois: Mois; readonly destinataire: DestinataireCra }) {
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

function EtapeSuivante({ mois, destinataire }: { readonly mois: Mois; readonly destinataire: DestinataireCra }) {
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
