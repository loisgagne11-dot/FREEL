import { DocumentPdf, FilPdf, couperEnLignes, type Police } from '../../infra/pdf';
import type { LigneRapport, ModeleRapport } from './modeleRapport';

/**
 * Le rapport de synthèse en PDF (lot 66), dessiné d'après la feuille A4 de la
 * planche `rapport-synthese.html` : Helvetica, noir et gris, comme le compte
 * rendu — la palette de l'écran ne passe pas au papier.
 *
 * La planche mesure sa feuille à 655 px pour 595 pt (A4 à 72 dpi × 1,1) :
 * chaque mesure d'ici est la sienne divisée par 1,1. Ce module ne décide
 * d'aucun mot ; il place ceux de `modeleDuRapport`.
 *
 * Chargé au clic sur « Télécharger le PDF », avec ses sélecteurs : ni
 * l'Analyse ni l'entrée n'ont à porter l'écrivain (budgets du lot 66).
 */

const PT = 1 / 1.1;
const pt = (px: number): number => px * PT;

const MARGE = { gauche: pt(50), droite: pt(50), haut: pt(46), bas: pt(46) } as const;

const STYLE = {
  encre: '#111111',
  sous: '#555555',
  gris: '#666666',
  portee: '#777777',
  filet: '#bbbbbb',
  pied: '#888888',
  titre: pt(19),
  sousTitre: pt(11),
  bloc: { taille: pt(12), haut: pt(22), bas: pt(6), filet: pt(3) },
  ligne: { taille: pt(11), vertical: pt(3) },
  note: { taille: pt(10), retrait: pt(12) },
  porteeTaille: pt(9.5),
  piedTaille: pt(8.5),
  piedDepuisLeBas: pt(26),
  /** La part de la largeur que prend le libellé (`td:first-child { width: 58% }`). */
  colonne: 0.58
} as const;

const interligne = (taille: number): number => taille * 1.4;

interface Contexte {
  readonly pdf: DocumentPdf;
  readonly fil: FilPdf;
  readonly x: number;
  readonly l: number;
}

/** Une ligne de texte à la position du fil, qui avance d'une interligne. */
function ecrire(c: Contexte, texte: string, taille: number, police: Police, couleur: string, x = c.x): void {
  const h = interligne(taille);
  c.fil.reserver(h);
  c.pdf.texte(x, c.fil.y + taille, texte, { taille, police, couleur });
  c.fil.y += h;
}

function ligne(c: Contexte, l: LigneRapport): void {
  const t = STYLE.ligne.taille;
  const libelles = couperEnLignes(l.libelle, 'normal', t, c.l * STYLE.colonne - pt(8));
  const police: Police = l.abstention === true ? 'italique' : l.gras === true ? 'gras' : 'normal';
  const valeurs = couperEnLignes(l.valeur, police, t, c.l * (1 - STYLE.colonne));
  const hauteur = Math.max(libelles.length, valeurs.length) * interligne(t) + 2 * STYLE.ligne.vertical;
  c.fil.reserver(hauteur);
  const haut = c.fil.y + STYLE.ligne.vertical;
  libelles.forEach((s, i) => c.pdf.texte(c.x, haut + t + i * interligne(t), s, { taille: t, couleur: STYLE.encre }));
  valeurs.forEach((s, i) => c.pdf.texte(c.x + c.l, haut + t + i * interligne(t), s, {
    taille: t, police, couleur: l.abstention === true ? STYLE.gris : STYLE.encre
  }, 'droite'));
  c.fil.y += hauteur;
  for (const n of l.notes ?? []) {
    for (const s of couperEnLignes(n, 'normal', STYLE.note.taille, c.l - STYLE.note.retrait)) {
      ecrire(c, s, STYLE.note.taille, 'normal', STYLE.gris, c.x + STYLE.note.retrait);
    }
  }
}

export function pdfDuRapport(modele: ModeleRapport, creation: Date): Uint8Array<ArrayBuffer> {
  const pdf = new DocumentPdf({
    titre: `${modele.titre} — ${modele.sousTitre}`,
    creation,
    pied: { taille: STYLE.piedTaille, couleur: STYLE.pied, depuisLeBas: STYLE.piedDepuisLeBas, droite: MARGE.droite }
  });
  const fil = new FilPdf(pdf, { haut: MARGE.haut, bas: MARGE.bas });
  const c: Contexte = { pdf, fil, x: MARGE.gauche, l: pdf.largeur - MARGE.gauche - MARGE.droite };

  // Le pied gauche se pose sur chaque page, à son ouverture : la légende des
  // marques doit être sous les yeux de qui lit la deuxième page.
  const pied = (): void => {
    pdf.texte(c.x, pdf.hauteur - STYLE.piedDepuisLeBas, modele.pied, { taille: STYLE.piedTaille, couleur: STYLE.pied });
  };
  pied();
  fil.enTete = pied;

  ecrire(c, modele.titre, STYLE.titre, 'gras', STYLE.encre);
  for (const s of couperEnLignes(modele.sousTitre, 'normal', STYLE.sousTitre, c.l)) {
    ecrire(c, s, STYLE.sousTitre, 'normal', STYLE.sous);
  }

  for (const b of modele.blocs) {
    const t = STYLE.bloc.taille;
    // Un intitulé ne reste jamais seul en bas de page : il emporte sa première ligne.
    fil.reserver(STYLE.bloc.haut + interligne(t) + STYLE.bloc.bas + interligne(STYLE.ligne.taille) * 2);
    fil.y += STYLE.bloc.haut;
    pdf.texte(c.x, fil.y + t, b.titre, { taille: t, police: 'gras', couleur: STYLE.encre });
    pdf.texte(c.x + c.l, fil.y + t, b.portee, { taille: STYLE.porteeTaille, couleur: STYLE.portee }, 'droite');
    fil.y += interligne(t) + STYLE.bloc.filet;
    pdf.filet(c.x, fil.y, c.x + c.l, fil.y, { epaisseur: 0.75, couleur: STYLE.filet });
    fil.y += STYLE.bloc.bas;
    for (const l of b.lignes) ligne(c, l);
  }
  return pdf.terminer();
}

