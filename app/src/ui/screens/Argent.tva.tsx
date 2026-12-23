import { useMemo, useState } from 'react';
import { useFaits } from '../../state/store';
import { dossierTvaDuTrimestre } from '../../state/selecteurs.argent';
import type { DossierTva } from '../../domain/calculs/dossierTva';
import {
  type PeriodeTva, bornesPeriodeTva, decalerPeriodeTva, libellePeriodeTva
} from '../../domain/calculs/casesDeDeclaration.periode';
import { casesDeTva } from '../../state/selecteurs.obligations';
import { limiteCa12 } from '../../domain/calculs/obligations.tva';
import type { DateISO, Mois } from '../../domain/types';
import { nombreFr } from '../../domain/nombres';
import { Statut } from '../components/Statut';
import { Info } from '../components/Info';
import { Montant } from '../components/Montant';
import { dateCourte, eur } from '../format';
import { dateDuJour, regimeTvaAu } from '../../state/selecteurs';
import styles from './Argent.module.css';
import t from './Argent.tva.module.css';
import g from './Obligations.gestes.module.css';
import { useToast } from '../components/Toasts';
import { PiecesSansTva } from '../components/PiecesSansTva';

/**
 * Le dossier de déclaration de TVA.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE CRITÈRE DE RÉUSSITE N'EST PAS UN AFFICHAGE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « Je dois déclarer ma TVA pour un trimestre. Au clic, j'ai toutes les
 * informations pour remplir ma déclaration. » L'exigence est d'usage : le
 * critère est qu'on puisse remplir le formulaire officiel sans quitter l'écran
 * ni chercher ailleurs. Les listes de pièces sont donc rendues en ENTIER, et
 * non résumées — un total seul oblige à rouvrir le facturier pour vérifier une
 * ligne, et tout est perdu.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI UN PANNEAU, ET SON PROPRE MODULE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * On déclare quatre fois par an. Une carte permanente ferait porter à chaque
 * consultation de la trésorerie le poids d'un écran qu'on ouvre un jour par
 * trimestre — et le budget de l'écran différé l'a dit en dépassant. C'est
 * aussi ce que demande l'énoncé : le dossier s'atteint DEPUIS son jalon, pas
 * en permanence.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LA PÉRIODE EST CELLE DE LA DÉCLARATION, CASE PAR CASE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le panneau s'ouvre sur la période de l'obligation dont on vient — l'année
 * d'une CA12, le mois ou le trimestre d'une CA3 — et ‹ › avancent du même
 * pas. Il ouvrait toujours le trimestre écoulé : pour une CA12, un quart de
 * l'année, sans que rien le dise. Et il ne donnait que trois totaux, qu'aucune
 * case ne reçoit tels quels : il donne désormais une ligne par case du
 * formulaire, d'où vient chaque montant, pièces dépliables (lot 68).
 */

/** Le trimestre civil décalé de `decalage` par rapport à celui de `d`. */
export function trimestreDe(
  d: Date, decalage = 0
): { readonly du: DateISO; readonly au: DateISO; readonly libelle: string } {
  const rang = Math.floor(d.getUTCMonth() / 3) + decalage;
  // Division euclidienne : un décalage négatif doit reculer d'une année, pas
  // produire un « T0 ». `Math.floor` sur un quotient négatif fait le travail,
  // le modulo doit être ramené dans [0, 4[ à la main.
  const annee = d.getUTCFullYear() + Math.floor(rang / 4);
  const t = ((rang % 4) + 4) % 4;
  const premierMois = t * 3 + 1;
  const dernierJour = new Date(Date.UTC(annee, premierMois + 2, 0)).getUTCDate();

  return {
    du: `${annee}-${String(premierMois).padStart(2, '0')}-01` as DateISO,
    au: `${annee}-${String(premierMois + 2).padStart(2, '0')}-${dernierJour}` as DateISO,
    libelle: `T${t + 1} ${annee}`
  };
}

export function DossierTvaPanneau({ periode: initiale }: { readonly periode: PeriodeTva }) {
  const faits = useFaits((e) => e.faits);
  const { regimeTva, ca3Mensuelle } = faits.entreprise;
  const [periode, setPeriode] = useState(initiale);
  const aujourdhui = dateDuJour(new Date());
  const { du, au } = bornesPeriodeTva(periode);
  const dossier = useMemo(() => dossierTvaDuTrimestre(faits, du, au), [faits, du, au]);
  const cases = useMemo(() => casesDeTva(faits, periode.sorte, du, au, aujourdhui), [faits, periode.sorte, du, au, aujourdhui]);
  const ca12 = periode.sorte === 'ca12';
  const limite = ca12 ? limiteCa12(Number(periode.debut.slice(0, 4))) : null;
  const libelle = libellePeriodeTva(periode);
  const enFranchise = dossier.autoliquidations.some((a) => a.regime === 'franchise');
  const motifBrute = cases.groupes[0]?.cases.find((c) => c.valeur.statut === 'refuse')?.valeur;
  const signaler = useToast();
  // Un franchisé toute l'année ne dépose pas de CA12 : des zéros case par
  // case se liraient comme une déclaration néant à faire.
  const sansDeclaration = ca12 && Array.from({ length: 12 }, (_, i) => `${periode.debut.slice(0, 4)}-${String(i + 1).padStart(2, '0')}` as Mois)
    .every((m) => regimeTvaAu(faits, m) !== 'assujetti');
  const unite = ca12 ? 'Année' : periode.pas === 3 ? 'Trimestre' : 'Mois';

  return (
    <div className={styles.dossier}>
      <div className={styles.navigationMois}>
        <button type="button" className={styles.pas}
          onClick={() => setPeriode((p) => decalerPeriodeTva(p, -1, { regimeTva, ca3Mensuelle }))}
          aria-label={`${unite} précédent${unite === 'Année' ? 'e' : ''}`}>
          ‹
        </button>
        <span className={styles.moisCourant} role="status" aria-label="Période déclarée">{libelle}</span>
        <button type="button" className={styles.pas}
          onClick={() => setPeriode((p) => decalerPeriodeTva(p, 1, { regimeTva, ca3Mensuelle }))}
          aria-label={`${unite} suivant${unite === 'Année' ? 'e' : ''}`}>
          ›
        </button>
        <Info libelle="Quelle date fait entrer une facture dans la déclaration">
          Celle de l’<strong>encaissement</strong>, et non de l’émission&nbsp;:
          sur les prestations de services, la TVA est exigible au paiement
          (art. 269-2-c du CGI). Une facture émise en juin et réglée en août
          relève de la période d’août. C’est l’inverse de la règle qui range les
          factures partout ailleurs ici. La TVA déductible suit la même logique&nbsp;:
          elle se déduit sur la période de <em>paiement</em> de la dépense.
        </Info>
      </div>

      <div className={t.entete}>
        <p className={t.sous}>
          Formulaire {ca12 ? '3517-S-SD' : '3310-CA3-SD'}
          {/* La date de dépôt, comme la maquette `declarer` : le volet disait
              quoi remplir, pas pour quand (contrôle du lot 30). Seulement si
              elle est publiée — une date calculée se lit sur la frise. */}
          {limite?.statut === 'publie' && <> · à déposer avant le {dateLongue(limite.valeur)}</>}
          {' '}· <strong>tous les montants à l’euro</strong>,
          sans centimes, comme le formulaire le demande. Seules les cases que FREEL sait remplir
          apparaissent&nbsp;; les autres restent vides.
        </p>
        <Statut libelle="Estimée" ton="attente" />
      </div>

      {/* Variante refusée (planche, bandeau) : tant qu'une facture encaissée
          en régime de TVA n'a pas de TVA connue, tout ce qui découle de la
          TVA brute se tait — un total qui a l'air complet partirait sur un
          formulaire officiel. */}
      {motifBrute?.statut === 'refuse' && (
        <p className={t.bandeau} role="status">◇ {motifBrute.motif} Tout ce qui en découle affiche ◇ au lieu d’un chiffre.</p>
      )}
      {motifBrute?.statut === 'refuse' && <PiecesSansTva dossier={dossier} />}

      {sansDeclaration && (
        <p className={t.bandeau} role="status">
          En franchise de TVA toute l’année&nbsp;: aucune CA12 à déposer pour {periode.debut.slice(0, 4)}.
        </p>
      )}
      {!sansDeclaration && cases.groupes.map((g) => (
        <section key={g.titre} aria-label={g.titre}>
          <h3 className={t.groupe}>{g.titre}</h3>
          <ul className={t.table}>
            {g.cases.map((c, i) => (
              <li key={`${c.cases}-${i}`}
                className={`${t.ligne}${c.total === true ? ` ${t.total}` : ''}${c.doute !== undefined || c.valeur.statut === 'refuse' ? ` ${t.doute}` : ''}`}>
                <span className={t.case}>{c.cases}</span>
                <span className={t.lib}>{c.libelle}</span>
                <span className={t.val}>
                  {c.valeur.statut === 'refuse' ? '◇' : <Montant>{`${c.doute === undefined ? '' : '◇ '}${entier(c.valeur.valeur)}`}</Montant>}
                </span>
                <p className={t.pourquoi}>
                  {c.valeur.statut === 'refuse' ? c.valeur.motif : c.rationnel}
                  {c.doute !== undefined && <> ◇ {c.doute}</>}
                </p>
                {c.pieces !== undefined && <Pieces sorte={c.pieces} dossier={dossier} />}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {/* Copier, pour coller à côté du formulaire en ligne : une case refusée
          part en « ◇ », jamais en 0 — un zéro collé serait déclaré. */}
      {!sansDeclaration && <div className={g.actions}>
        <button type="button" className={g.bouton} onClick={() => {
          const texte = cases.groupes.flatMap((gr) => gr.cases).map((c) =>
            `${c.cases}\t${c.libelle}\t${c.valeur.statut === 'refuse' ? '◇' : String(c.valeur.valeur)}`).join('\n');
          void navigator.clipboard?.writeText(texte)
            .then(() => signaler('Montants copiés, une case par ligne.'), () => signaler('Copie refusée par le navigateur.'));
        }}>
          Copier les montants
        </button>
      </div>}

      {/* Aucune date : l'échéance de dépôt d'un franchisé n'est pas sourcée. */}
      {enFranchise && ca12 && (
        <p className={t.bandeau} role="status">
          Des services achetés hors de France pendant ta franchise sont dus et non
          déductibles&nbsp;: ils se déclarent sur une CA3 à part, pas ici.
        </p>
      )}
    </div>
  );
}

/** Les pièces d'une ligne, dépliables (▾) : vérifier une ligne sans rouvrir le facturier. */
function Pieces({ sorte, dossier }: { readonly sorte: 'encaissements' | 'achats' | 'autoliquidations'; readonly dossier: DossierTva }) {
  const lignes = sorte === 'encaissements'
    ? dossier.encaissements.map((e) => ({
      id: e.id,
      nom: `${libelleDePiece(e)} · ${e.clientNom || 'Client non renseigné'} · encaissée le ${dateCourte(e.encaisseeLe)}${e.tva === null ? ' · TVA inconnue' : ''}`,
      montant: e.montantHt
    }))
    : sorte === 'achats'
      ? dossier.achats.map((a) => ({ id: a.id, nom: `${a.libelle || 'Sans libellé'} · payé le ${dateCourte(a.payeeLe)}`, montant: a.tvaRecuperable }))
      : dossier.autoliquidations.filter((a) => a.regime === 'assujetti').map((a) => ({
        id: a.id,
        nom: `${a.libelle || 'Sans libellé'} · ${a.fournisseur || 'Fournisseur non renseigné'}${a.provenance === 'hors_ue' ? ' (hors Union)' : ' (Union)'} · payé le ${dateCourte(a.payeeLe)}`,
        montant: a.baseHt
      }));
  if (lignes.length === 0) return null;
  const quoi = sorte === 'encaissements' ? 'hors taxe' : sorte === 'achats' ? 'TVA récupérable' : 'base hors taxe';
  return (
    <details className={t.pieces}>
      <summary>Les {lignes.length} pièce{lignes.length > 1 ? 's' : ''} ({quoi})</summary>
      <ul className={t.listePieces}>
        {lignes.map((l) => (
          <li key={l.id}><span>{l.nom}</span><b><Montant>{eur(l.montant)}</Montant></b></li>
        ))}
      </ul>
    </details>
  );
}

/** « 38 400 » : l'euro entier, comme le formulaire le reçoit. */
const entier = nombreFr({ maximumFractionDigits: 0 });

/** « 4 mai 2027 » : la date de dépôt dans la phrase, avec son année. */
function dateLongue(d: DateISO): string {
  return new Date(`${d}T00:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/**
 * Le nom d'une pièce encaissée. Un avoir qui a son numéro (lot 73) se nomme
 * « Avoir 2026-014 sur 2026-013 » ; celui d'avant recopiait le numéro de la
 * facture annulée, et reste « Avoir sur 2026-013 ».
 */
function libelleDePiece(e: { readonly numero: string; readonly avoir?: boolean; readonly annule?: string | null }): string {
  const numero = e.numero || 'Sans numéro';
  if (e.avoir !== true) return numero;
  const annule = e.annule ?? null;
  return annule !== null && annule !== '' && annule !== e.numero ? `Avoir ${numero} sur ${annule}` : `Avoir sur ${numero}`;
}
