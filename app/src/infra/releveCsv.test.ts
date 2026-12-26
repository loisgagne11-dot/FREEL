import { describe, expect, it } from 'vitest';
import {
  decoderFichier, decouper, detecterSeparateur, formatDe, lireDate,
  lireMontant, lireReleve
} from './releveCsv';

/** Raccourci : les lignes lues, ou l'échec si la lecture a refusé. */
function lignes(csv: string) {
  const r = lireReleve(csv);
  if (r.statut !== 'lu') throw new Error(`lecture refusée : ${r.motif}`);
  return r.rapport;
}

describe('découpage', () => {
  // Un libellé contenant une virgule ferait choisir le mauvais séparateur si
  // l'on se contentait d'un ordre de préférence.
  it('choisit le séparateur le plus fréquent dans la ligne de titres', () => {
    expect(detecterSeparateur('Date;Libellé;Montant')).toBe(';');
    expect(detecterSeparateur('Date,Libellé,Montant')).toBe(',');
    expect(detecterSeparateur('Date\tLibellé\tMontant')).toBe('\t');
  });

  // Les libellés bancaires contiennent régulièrement le séparateur ; un split
  // naïf décalerait toutes les colonnes suivantes en silence.
  it('respecte les guillemets', () => {
    expect(decouper('2026-07-15;"VIR SEPA DUPONT; JEAN";-120,50', ';'))
      .toEqual(['2026-07-15', 'VIR SEPA DUPONT; JEAN', '-120,50']);
  });

  it('rend un guillemet doublé comme un guillemet', () => {
    expect(decouper('a;"dit ""bonjour""";c', ';')).toEqual(['a', 'dit "bonjour"', 'c']);
  });
});

describe('lecture des montants', () => {
  it('lit la virgule décimale française', () => {
    expect(lireMontant('-120,50')).toBe(-120.5);
    expect(lireMontant('1 234,56')).toBe(1234.56);
  });

  it('lit la notation anglo-saxonne', () => {
    expect(lireMontant('1,234.56')).toBe(1234.56);
    expect(lireMontant('-1234.56')).toBe(-1234.56);
  });

  // « 1.234,56 » et « 1,234.56 » se distinguent par le dernier séparateur.
  it('distingue le séparateur décimal du séparateur de milliers', () => {
    expect(lireMontant('1.234,56')).toBe(1234.56);
  });

  it('accepte le symbole euro et les espaces insécables', () => {
    expect(lireMontant('1 234,56 €')).toBe(1234.56);
    expect(lireMontant('1 234,56€')).toBe(1234.56);
  });

  it('lit un négatif entre parenthèses', () => {
    expect(lireMontant('(120,50)')).toBe(-120.5);
  });

  // Un montant lu à zéro fausserait le solde en silence.
  it('rend null sur ce qu’il ne comprend pas, jamais zéro', () => {
    expect(lireMontant('')).toBeNull();
    expect(lireMontant('n/a')).toBeNull();
    expect(lireMontant('—')).toBeNull();
  });
});

describe('lecture des dates', () => {
  it('reconnaît les trois formats acceptés', () => {
    expect(formatDe('15/07/2026')).toBe('JJ/MM/AAAA');
    expect(formatDe('2026-07-15')).toBe('AAAA-MM-JJ');
    expect(formatDe('15-07-26')).toBe('JJ-MM-AA');
    expect(formatDe('juillet 2026')).toBeNull();
  });

  it('convertit vers l’ISO', () => {
    expect(lireDate('15/07/2026', 'JJ/MM/AAAA')).toBe('2026-07-15');
    expect(lireDate('2026-07-15', 'AAAA-MM-JJ')).toBe('2026-07-15');
    expect(lireDate('15-07-26', 'JJ-MM-AA')).toBe('2026-07-15');
  });

  // Une date syntaxiquement correcte mais inexistante entrerait au grand
  // livre sans que rien ne la signale.
  it('rejette le 31 février', () => {
    expect(lireDate('31/02/2026', 'JJ/MM/AAAA')).toBeNull();
  });

  it('accepte le 29 février d’une bissextile', () => {
    expect(lireDate('29/02/2028', 'JJ/MM/AAAA')).toBe('2028-02-29');
  });
});

describe('relevé à colonne de montant signée', () => {
  const CSV = [
    'Date;Libellé;Montant',
    '15/07/2026;VIR SEPA CLIENT A;4 000,00',
    '16/07/2026;PRLV ABONNEMENT;-120,50'
  ].join('\n');

  it('lit les opérations avec leur signe', () => {
    const r = lignes(CSV);
    expect(r.lignes).toHaveLength(2);
    expect(r.lignes[0]).toMatchObject({ date: '2026-07-15', montant: 4000 });
    expect(r.lignes[1]).toMatchObject({ date: '2026-07-16', montant: -120.5 });
  });

  // Un import qui échoue sans dire pourquoi conduit à ressaisir un relevé à
  // la main. Ce qui a été compris doit pouvoir être relu.
  it('rend compte de ce qu’il a compris', () => {
    expect(lignes(CSV).interpretation).toMatchObject({
      separateur: ';',
      colonneDate: 'Date',
      colonneLibelle: 'Libellé',
      colonneMontant: 'Montant',
      formatDate: 'JJ/MM/AAAA'
    });
  });
});

describe('relevé à retenue à la source (colonnes tax et fee)', () => {
  // Forme d'un export de banque en ligne : intérêts bruts dans `amount`,
  // impôt prélevé dans `tax`. Lu sur `amount` seul, le solde d'un relevé
  // réel dépassait celui de la banque exactement de la somme de `tax`.
  const CSV = [
    '"date","type","amount","fee","tax","currency","description"',
    '"2026-03-01","INTEREST_PAYMENT","10.000000","","-3.00","EUR","Interets du mois"',
    '"2026-03-31","INTEREST_PAYMENT","0.000000","","-0.40","EUR","Correction d impot"',
    '"2026-04-02","TRANSFER_INBOUND","1500.000000","","","EUR","Virement client fictif"'
  ].join('\n');

  it('déduit la retenue du montant : le net est ce qui entre sur le compte', () => {
    const r = lignes(CSV);
    expect(r.lignes.map((l) => l.montant)).toEqual([7, -0.4, 1500]);
  });

  it('juge une ligne nulle sur son net : la correction d’impôt est une sortie', () => {
    const r = lignes(CSV);
    expect(r.lignes).toHaveLength(3);
    expect(r.ignorees).toEqual([]);
  });

  it('annonce la somme lue', () => {
    expect(lignes(CSV).interpretation.colonneMontant).toBe('amount + tax + fee');
  });

  it('écarte une retenue illisible plutôt que de la compter pour zéro', () => {
    const r = lignes(CSV.replace('"-3.00"', '"n/a"'));
    expect(r.lignes).toHaveLength(2);
    expect(r.ignorees).toEqual([{ ligne: 2, motif: 'retenue illisible' }]);
  });

  it('ne lit aucune retenue à côté de colonnes Débit et Crédit, de signe inconnu', () => {
    const r = lignes(['Date;Débit;Crédit;tax', '01/03/2026;;10,00;-3,00'].join('\n'));
    expect(r.lignes[0]?.montant).toBe(10);
  });
});

describe('relevé à colonnes Débit et Crédit', () => {
  // Certaines banques exportent le débit positif, d'autres négatif :
  // additionner les deux conventions donnerait un solde faux une fois sur deux.
  it('rend le débit négatif, qu’il soit exporté positif ou négatif', () => {
    const positif = lignes([
      'Date;Nature;Débit;Crédit',
      '15/07/2026;ACHAT;120,50;',
      '16/07/2026;VIREMENT;;4000,00'
    ].join('\n'));
    expect(positif.lignes.map((l) => l.montant)).toEqual([-120.5, 4000]);

    const negatif = lignes([
      'Date;Nature;Débit;Crédit',
      '15/07/2026;ACHAT;-120,50;'
    ].join('\n'));
    expect(negatif.lignes[0]?.montant).toBe(-120.5);
  });

  it('nomme les deux colonnes dans son interprétation', () => {
    const r = lignes([
      'Date;Nature;Débit;Crédit',
      '15/07/2026;ACHAT;120,50;'
    ].join('\n'));
    expect(r.interpretation.colonneMontant).toBe('Débit / Crédit');
  });
});

describe('en-têtes décoratifs', () => {
  // Plusieurs banques font précéder leurs exports d'un bloc d'identification
  // du compte.
  it('trouve la ligne de titres au-delà de la première ligne', () => {
    const r = lignes([
      'Relevé de compte',
      'Compte n° 0000000000',
      'Période du 01/07/2026 au 31/07/2026',
      '',
      'Date;Libellé;Montant',
      '15/07/2026;VIR SEPA;4 000,00'
    ].join('\n'));
    expect(r.lignes).toHaveLength(1);
  });

  it('refuse un fichier sans colonnes reconnaissables, en disant ce qu’il attend', () => {
    const r = lireReleve('Colonne A;Colonne B\n1;2');
    expect(r.statut).toBe('refuse');
    if (r.statut === 'refuse') expect(r.motif).toMatch(/date.*montant/i);
  });
});

describe('lignes écartées', () => {
  const CSV = [
    'Date;Libellé;Montant',
    '15/07/2026;VIR SEPA;4 000,00',
    'TOTAL;;4 000,00',
    '16/07/2026;REGULARISATION;0,00',
    '17/07/2026;SANS MONTANT;'
  ].join('\n');

  // Les écarter en silence ferait croire à un relevé complet.
  it('les compte et dit pourquoi', () => {
    const r = lignes(CSV);
    expect(r.lignes).toHaveLength(1);
    expect(r.ignorees).toHaveLength(3);
    expect(r.ignorees.map((i) => i.motif).join(' ')).toMatch(/date illisible/);
    expect(r.ignorees.map((i) => i.motif).join(' ')).toMatch(/montant nul/);
    expect(r.ignorees.map((i) => i.motif).join(' ')).toMatch(/montant illisible/);
  });

  it('donne le numéro de ligne, pour la retrouver dans le fichier', () => {
    expect(lignes(CSV).ignorees[0]?.ligne).toBe(3);
  });

  it('refuse quand rien n’est exploitable, plutôt que de rendre un relevé vide', () => {
    const r = lireReleve('Date;Libellé;Montant\nTOTAL;;100,00');
    expect(r.statut).toBe('refuse');
  });
});

describe('encodage', () => {
  // Plusieurs banques françaises exportent encore en ISO-8859-1 ; décodé en
  // UTF-8, le libellé devient illisible.
  it('relit en latin-1 un fichier que l’UTF-8 ne sait pas décoder', async () => {
    const latin1 = new Uint8Array([
      ...'Date;Libell'.split('').map((c) => c.charCodeAt(0)),
      0xe9, // é en ISO-8859-1
      ...';Montant\n15/07/2026;SOCI'.split('').map((c) => c.charCodeAt(0)),
      0xc9, // É
      ...'T'.split('').map((c) => c.charCodeAt(0)),
      0xc9,
      ...';100,00'.split('').map((c) => c.charCodeAt(0))
    ]);
    const texte = await decoderFichier(new Blob([latin1]));
    expect(texte).toContain('Libellé');
    expect(texte).toContain('SOCIÉTÉ');
    expect(texte).not.toContain('�');
  });

  it('laisse l’UTF-8 intact', async () => {
    const texte = await decoderFichier(new Blob(['Date;Libellé;Montant']));
    expect(texte).toBe('Date;Libellé;Montant');
  });
});

describe('robustesse de la lecture', () => {
  // Sans cela, `parseFloat` lirait « 1e5 » comme 100 000 € : un solde faussé
  // d'un facteur 100 000 sans la moindre alerte.
  it('refuse la notation scientifique au lieu de la lire comme un grand nombre', () => {
    expect(lireMontant('1e5')).toBeNull();
    expect(lireMontant('2E3')).toBeNull();
  });

  // `parseFloat('12abc')` vaut 12 : une cellule qui n'est pas un montant
  // entrerait dans les comptes sous un montant inventé.
  it('refuse un montant suivi de texte au lieu de le tronquer', () => {
    expect(lireMontant('12abc')).toBeNull();
    expect(lireMontant('12,50 EUR')).toBeNull();
    expect(lireMontant('1,234.56')).toBe(1234.56);
  });

  it('dit dans le compte rendu la ligne écartée pour montant illisible', () => {
    const rapport = lignes(
      'Date;Libellé;Montant\n15/07/2026;OK;-10,00\n16/07/2026;Douteux;12abc\n17/07/2026;Autre;1e5\n'
    );
    expect(rapport.lignes).toHaveLength(1);
    expect(rapport.ignorees).toEqual([
      { ligne: 3, motif: 'montant illisible ou absent' },
      { ligne: 4, motif: 'montant illisible ou absent' }
    ]);
  });

  // Un split sur les sauts de ligne couperait le libellé en deux et ferait
  // disparaître l'opération (la seconde moitié n'a pas de date).
  it('garde en un seul libellé un champ cité qui contient un saut de ligne', () => {
    const rapport = lignes(
      'Date;Libellé;Montant\r\n15/07/2026;"VIR SEPA\r\nLOYER JUILLET";-500,00\r\n16/07/2026;Café;-3,00\r\n'
    );
    expect(rapport.lignes).toHaveLength(2);
    expect(rapport.lignes[0]?.libelle).toBe('VIR SEPA LOYER JUILLET');
    expect(rapport.lignes[0]?.montant).toBe(-500);
    expect(rapport.ignorees).toEqual([]);
  });

  it('numérote les lignes écartées selon le fichier, saut de ligne cité compris', () => {
    const rapport = lignes(
      'Date;Libellé;Montant\n15/07/2026;"A\nB";-5,00\n99/99/2026;X;-1,00\n16/07/2026;Ok;-2,00\n'
    );
    expect(rapport.ignorees[0]?.ligne).toBe(4);
  });
});

describe('le solde écrit dans le fichier', () => {
  const T = 'Date;Libellé;Montant;Solde\n';
  const vieuxDabord = ['01/07/2026;A;-10,00;990,00', '15/07/2026;B;-20,00;970,00', '15/07/2026;C;100,00;1070,00'];

  /* Deux opérations le même jour : la mauvaise des deux donnait un écart de 100 €. */
  it('est celui d’après la dernière opération, dans les deux ordres', () => {
    const attendu = { le: '2026-07-15', montant: 1070 };
    expect(lignes(T + vieuxDabord.join('\n')).soldeFinal).toEqual(attendu);
    expect(lignes(T + [...vieuxDabord].reverse().join('\n')).soldeFinal).toEqual(attendu);
  });

  it('ne se lit pas quand les soldes ne se suivent pas, quand une ligne est écartée ou sans colonne', () => {
    expect(lignes(`${T}01/07/2026;A;-10,00;990,00\n15/07/2026;B;-20,00;800,00`).soldeFinal).toBeNull();
    expect(lignes(`${T}${vieuxDabord[0]}\n${vieuxDabord[1]}\n16/07/2026;D;illisible;970,00`).soldeFinal).toBeNull();
    expect(lignes('Date;Libellé;Montant\n01/07/2026;A;-10,00').soldeFinal).toBeNull();
  });
});
