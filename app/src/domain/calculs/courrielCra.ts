import type { Mois } from '../types';

/**
 * Le courriel qui accompagne un compte rendu d'activité (lot 44).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * IL PART CHEZ LE CLIENT : IL VOUVOIE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'application tutoie son utilisateur ; ce texte, lui, est adressé au
 * client qui signe le compte rendu — la même exception que les lettres de
 * `relance.ts`. Un « Tu trouveras ci-joint » envoyé à un donneur d'ordre est
 * une faute, pas un style.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * RIEN NE PART D'ICI
 * ─────────────────────────────────────────────────────────────────────────
 *
 * FREEL n'a pas de service d'envoi, et la politique de contenu n'en veut pas :
 * le courriel s'ouvre dans la messagerie de l'utilisateur par un lien
 * `mailto:`, ou le PDF part par le menu « Partager » du téléphone. Un lien
 * `mailto:` ne sait pas joindre de fichier (RFC 6068) : le texte le dit au
 * destinataire, et l'écran le dit à l'utilisateur — le PDF est téléchargé à
 * côté, à joindre à la main.
 */

export interface Courriel {
  /** L'adresse du destinataire, vide quand elle n'est pas connue ou pas valable. */
  readonly a: string;
  readonly objet: string;
  readonly corps: string;
}

const MOIS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'
];

function moisEnToutesLettres(m: Mois): string {
  return `${MOIS[Number(m.slice(5, 7)) - 1] ?? ''} ${m.slice(0, 4)}`;
}

/**
 * Une adresse qu'on peut mettre dans un lien sans qu'elle en change le sens.
 *
 * L'adresse vient d'une saisie, éventuellement d'un fichier importé : elle est
 * hostile. Une « adresse » comme `a@b.fr?bcc=tiers@x.fr` ajouterait un
 * destinataire caché si elle passait telle quelle ; encodée, elle ne passerait
 * plus pour une adresse. On n'accepte donc qu'une forme simple — une arobase,
 * pas d'espace ni de séparateur d'URL —, et le reste laisse le champ vide :
 * l'utilisateur la tape dans sa messagerie.
 */
export function adresseValable(brute: string): string {
  const a = brute.trim();
  return /^[^\s@?&#/\\,;:<>"']+@[^\s@?&#/\\,;:<>"']+\.[^\s@?&#/\\,;:<>"']+$/.test(a) ? a : '';
}

export interface EntreeCourrielCra {
  readonly mois: Mois;
  /** Le client opérationnel qui signe, ou `null` pour le document tous clients. */
  readonly destinataire: string | null;
  readonly adresse: string;
  /** Le nom de l'émetteur, tel qu'il signe. */
  readonly emetteur: string;
  /** Les jours du mois portés au document. */
  readonly jours: number;
}

const jours = (n: number): string => `${String(n).replace('.', ',')} jour${n > 1 ? 's' : ''}`;

export function courrielDuCra(e: EntreeCourrielCra): Courriel {
  const periode = moisEnToutesLettres(e.mois);
  const signature = e.emetteur.trim();
  return {
    a: e.destinataire === null ? '' : adresseValable(e.adresse),
    objet: `Compte rendu d’activité — ${periode}${signature === '' ? '' : ` — ${signature}`}`,
    corps: [
      'Bonjour,',
      '',
      `Vous trouverez en pièce jointe le compte rendu d’activité de ${periode} : ${jours(e.jours)}.`,
      'Je vous remercie de me le retourner signé.',
      '',
      'Bien cordialement,',
      signature
    ].join('\n').trimEnd()
  };
}

/**
 * Le lien `mailto:` du courriel. L'adresse, déjà réduite à une forme sûre, passe telle quelle ; le reste est encodé pour un lien (règle 2
 * de CLAUDE.md : échappé selon la sortie) ; les retours à la ligne s'écrivent
 * `%0D%0A`, comme le demande la RFC 6068 — un `\n` seul est mal lu par
 * certaines messageries.
 */
export function lienMailto(c: Courriel): string {
  const encoder = (t: string): string => encodeURIComponent(t.replace(/\r?\n/g, '\r\n'));
  return `mailto:${c.a}?subject=${encoder(c.objet)}&body=${encoder(c.corps)}`;
}
