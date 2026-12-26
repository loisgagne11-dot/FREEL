import { describe, expect, it } from 'vitest';
import { decoderOfx, lireOfx, ressembleAOfx } from './releveOfx';
import { lireFichierReleve } from './releve';
import { importerMouvements } from '../domain/calculs/banque';
import { lireReleve } from './releveCsv';

const ENTETE_1X = 'OFXHEADER:100\r\nDATA:OFXSGML\r\nVERSION:102\r\nSECURITY:NONE\r\nENCODING:USASCII\r\nCHARSET:1252\r\nCOMPRESSION:NONE\r\nOLDFILEUID:NONE\r\nNEWFILEUID:NONE\r\n\r\n';
const corps = (transactions: string, compte = 'ACCT-DEMO-0001') =>
  `<OFX><SIGNONMSGSRSV1><SONRS><STATUS><CODE>0<SEVERITY>INFO</STATUS><DTSERVER>20260801</SONRS></SIGNONMSGSRSV1>`
  + `<BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>EUR<BANKACCTFROM><BANKID>BANQUE-DEMO<ACCTID>${compte}<ACCTTYPE>CHECKING</BANKACCTFROM>`
  + `<BANKTRANLIST><DTSTART>20260701<DTEND>20260731${transactions}</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
const sgml = (transactions: string, compte?: string) => ENTETE_1X + corps(transactions, compte);

const trn = (champs: string) => `<STMTTRN>${champs}</STMTTRN>`;

describe('lecture d’un relevé OFX 1.x (SGML)', () => {
  it('lit des feuilles qui ne se ferment pas, avec les deux écritures du montant', () => {
    const r = lireOfx(sgml(
      trn('<TRNTYPE>DEBIT<DTPOSTED>20260715120000<TRNAMT>-12.50<FITID>A1<NAME>PRLV DEMO')
      + trn('<TRNTYPE>DEBIT<DTPOSTED>20260716<TRNAMT>-12,50<FITID>A2<NAME>CB DEMO')
      + trn('<TRNTYPE>CREDIT<DTPOSTED>20260717<TRNAMT>4160.00<FITID>A3<NAME>VIR CLIENT DEMO')
    ));
    expect(r.statut).toBe('lu');
    if (r.statut !== 'lu') return;
    expect(r.rapport.lignes.map((l) => [l.date, l.montant, l.libelle])).toEqual([
      ['2026-07-15', -12.5, 'PRLV DEMO'], ['2026-07-16', -12.5, 'CB DEMO'], ['2026-07-17', 4160, 'VIR CLIENT DEMO']
    ]);
    expect(r.rapport.interpretation.separateur).toBe('OFX');
  });

  it('la date est les huit premiers caractères, sans jamais passer par un `Date` : fuseau et heure ne la déplacent pas', () => {
    const lire = (dt: string) => {
      const r = lireOfx(sgml(trn(`<DTPOSTED>${dt}<TRNAMT>-1.00<NAME>X`)));
      return r.statut === 'lu' ? r.rapport.lignes[0]?.date : null;
    };
    expect(lire('20260715235959.000[-8:PST]')).toBe('2026-07-15');
    expect(lire('20260715000000[+9:JST]')).toBe('2026-07-15');
  });

  it('écarte, en le disant, une date impossible, un montant illisible ou nul, et un sens contradictoire', () => {
    const r = lireOfx(sgml(
      trn('<DTPOSTED>20260231<TRNAMT>-1.00<NAME>FEVRIER')
      + trn('<DTPOSTED>20260715<TRNAMT>douze<NAME>TEXTE')
      + trn('<DTPOSTED>20260715<TRNAMT>0.00<NAME>NUL')
      + trn('<TRNTYPE>DEBIT<DTPOSTED>20260715<TRNAMT>25.00<NAME>SENS')
      + trn('<TRNTYPE>DEBIT<DTPOSTED>20260715<TRNAMT>-25.00<NAME>BON')
    ));
    expect(r.statut).toBe('lu');
    if (r.statut !== 'lu') return;
    expect(r.rapport.lignes).toHaveLength(1);
    expect(r.rapport.ignorees.map((i) => i.motif)).toEqual([
      expect.stringMatching(/date illisible/), 'montant illisible ou absent', 'montant nul', expect.stringMatching(/sens ambigu/)
    ]);
  });

  it('le numéro de ligne rendu est celui du fichier physique', () => {
    const contenu = ENTETE_1X + '<OFX><ACCTID>A\r\n<STMTTRN>\r\n<DTPOSTED>x\r\n<TRNAMT>-1\r\n</STMTTRN>\r\n<STMTTRN>\r\n<DTPOSTED>20260701\r\n<TRNAMT>-2\r\n<NAME>OK\r\n</STMTTRN></OFX>';
    const r = lireOfx(contenu);
    expect(r.statut).toBe('lu');
    if (r.statut === 'lu') expect(r.rapport.ignorees[0]?.ligne).toBe(12);
  });

  it('refuse un fichier de plusieurs comptes plutôt que de les verser dans un seul', () => {
    const deux = sgml(trn('<DTPOSTED>20260715<TRNAMT>-1.00<NAME>X')) + '<ACCTID>ACCT-DEMO-0002';
    const r = lireOfx(deux);
    expect(r).toMatchObject({ statut: 'refuse' });
    if (r.statut === 'refuse') expect(r.motif).toMatch(/2 comptes/);
  });

  it('refuse un fichier sans opération, et un contenu qui n’est pas de l’OFX', () => {
    expect(lireOfx(sgml(''))).toMatchObject({ statut: 'refuse', motif: expect.stringMatching(/Aucune opération/) });
    expect(lireOfx('Date;Libellé;Montant')).toMatchObject({ statut: 'refuse' });
  });
});

describe('lecture d’un relevé OFX 2.x (XML)', () => {
  it('lit les balises fermées comme les ouvertes', () => {
    const xml = '<?xml version="1.0" encoding="UTF-8"?><OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKACCTFROM><ACCTID>ACCT-DEMO-0001</ACCTID></BANKACCTFROM><BANKTRANLIST>'
      + '<STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20260715</DTPOSTED><TRNAMT>-12.50</TRNAMT><FITID>1</FITID><NAME>PRLV DEMO</NAME><MEMO>PRLV DEMO</MEMO></STMTTRN>'
      + '</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>';
    const r = lireOfx(xml);
    expect(r.statut).toBe('lu');
    // Le mémo qui répète le nom ne double pas le libellé.
    if (r.statut === 'lu') expect(r.rapport.lignes[0]?.libelle).toBe('PRLV DEMO');
  });
});

describe('un libellé choisi par un tiers', () => {
  it('décode les entités, replie les espaces et ôte les caractères de contrôle', () => {
    const r = lireOfx(sgml(trn('<DTPOSTED>20260715<TRNAMT>-1.00<NAME>A &amp; B  &lt;b&gt;<MEMO>suite&#9;&#0;fin')));
    expect(r.statut).toBe('lu');
    if (r.statut === 'lu') expect(r.rapport.lignes[0]?.libelle).toBe('A & B <b> suite fin');
  });

  it('`&amp;lt;` donne `&lt;` et non `<` : l’échappement ne se défait qu’une fois', () => {
    const r = lireOfx(sgml(trn('<DTPOSTED>20260715<TRNAMT>-1.00<NAME>&amp;lt;script&amp;gt;')));
    if (r.statut === 'lu') expect(r.rapport.lignes[0]?.libelle).toBe('&lt;script&gt;');
  });

  it('un libellé démesuré est tronqué', () => {
    const r = lireOfx(sgml(trn(`<DTPOSTED>20260715<TRNAMT>-1.00<NAME>${'x'.repeat(5000)}`)));
    if (r.statut === 'lu') expect(r.rapport.lignes[0]?.libelle.length).toBe(200);
  });
});

describe('encodage', () => {
  const octets = (texte: string, table: (c: string) => number): ArrayBuffer =>
    new Uint8Array([...texte].map(table)).buffer;
  const latin = (c: string): number => (c === '€' ? 0x80 : c === 'é' ? 0xe9 : c.charCodeAt(0));

  it('CHARSET:1252 : « é » et « € » sont lus comme Windows-1252', () => {
    const texte = sgml(trn('<DTPOSTED>20260715<TRNAMT>-1.00<NAME>CAFÉ 3€'.replace('É', 'é')));
    expect(decoderOfx(octets(texte, latin))).toContain('CAFé 3€');
  });

  it('sans déclaration, de l’UTF-8 valide est lu en UTF-8', () => {
    const buf = new TextEncoder().encode(corps(trn('<DTPOSTED>20260715<TRNAMT>-1.00<NAME>CAFÉ'))).buffer as ArrayBuffer;
    expect(decoderOfx(buf)).toContain('CAFÉ');
  });

  it('sans déclaration, des octets qui ne sont pas de l’UTF-8 retombent en Windows-1252', () => {
    expect(decoderOfx(octets(corps(trn('<DTPOSTED>20260715<TRNAMT>-1.00<NAME>CAFé')), latin))).toContain('CAFé');
  });
});

describe('dispatch CSV / OFX et identité commune', () => {
  const blob = (texte: string) => new Blob([texte]);

  it('reconnaît l’OFX au contenu, même sous une autre extension, et le CSV sinon', async () => {
    expect(ressembleAOfx(sgml(''))).toBe(true);
    expect(ressembleAOfx('Date;Libellé;Montant\n')).toBe(false);
    const ofx = await lireFichierReleve(blob(sgml(trn('<DTPOSTED>20260715<TRNAMT>-12.50<NAME>PRLV DEMO'))));
    expect(ofx.statut).toBe('lu');
    const csv = await lireFichierReleve(blob('Date;Libellé;Montant\n15/07/2026;PRLV DEMO;-12,50\n'));
    expect(csv.statut).toBe('lu');
  });

  it('la même opération en CSV puis en OFX est la même opération : aucun doublon au second format', async () => {
    const csv = lireReleve('Date;Libellé;Montant\n15/07/2026;PRLV DEMO;-12,50\n');
    const ofx = lireOfx(sgml(trn('<TRNTYPE>DEBIT<DTPOSTED>20260715<TRNAMT>-12.50<FITID>BANQUE-1<NAME>PRLV DEMO')));
    if (csv.statut !== 'lu' || ofx.statut !== 'lu') throw new Error('lecture attendue');
    const premier = importerMouvements([], csv.rapport.lignes, 'cpt-pro');
    const second = importerMouvements(premier.mouvements, ofx.rapport.lignes, 'cpt-pro');
    expect(second.ajoutes).toBe(0);
    expect(second.mouvements).toHaveLength(1);
  });
});

describe('la lecture reste linéaire', () => {
  /*
   * LE CONTRE-EXEMPLE. Le numéro de ligne de chaque bloc se recomptait depuis
   * le début du fichier : 3,9 Mo et 10 000 opérations, sous les bornes
   * acceptées, figeaient la page 101 secondes.
   */
  it('lit 2 000 opérations (≈ 800 Ko) en moins d’une seconde, et numérote juste', () => {
    const bloc = (i: number): string => `<STMTTRN>\n<TRNTYPE>DEBIT\n<DTPOSTED>20260105\n<TRNAMT>-12.50\n`
      + `<FITID>${i}\n<NAME>${'Libellé '.repeat(40)}\n</STMTTRN>\n`;
    const contenu = '<OFX>\n<ACCTID>1\n' + Array.from({ length: 2000 }, (_, i) => bloc(i)).join('')
      + '<STMTTRN>\n<DTPOSTED>xx\n</STMTTRN>\n</OFX>';
    const debut = performance.now();
    const r = lireOfx(contenu);
    expect(performance.now() - debut).toBeLessThan(1000);
    expect(r.statut === 'lu' && r.rapport.lignes.length).toBe(2000);
    // Le bloc fautif commence après 2 lignes d'en-tête et 2 000 blocs de 7 lignes.
    expect(r.statut === 'lu' && r.rapport.ignorees[0]?.ligne).toBe(3 + 2000 * 7);
  });
});

describe('le solde écrit dans le fichier', () => {
  const avecSolde = (arrete: string): string => sgml(trn('<TRNTYPE>DEBIT<DTPOSTED>20260715<TRNAMT>-10.00<FITID>1<NAME>A'))
    .replace('</BANKTRANLIST>', `</BANKTRANLIST><LEDGERBAL><BALAMT>970.50<DTASOF>${arrete}</LEDGERBAL>`);
  const solde = (contenu: string) => {
    const r = lireOfx(contenu);
    return r.statut === 'lu' ? r.rapport.soldeFinal : r.motif;
  };

  it('se lit quand il est arrêté dans la période du fichier', () => {
    expect(solde(avecSolde('20260731'))).toEqual({ le: '2026-07-15', montant: 970.5 });
  });

  /* Juillet exporté en décembre porte le solde de décembre. */
  it('ne se lit pas quand il est du jour de l’export, ni d’avant la dernière opération', () => {
    expect(solde(avecSolde('20261205'))).toBeNull();
    expect(solde(avecSolde('20260710'))).toBeNull();
    expect(solde(sgml(trn('<TRNTYPE>DEBIT<DTPOSTED>20260715<TRNAMT>-10.00<FITID>1<NAME>A')))).toBeNull();
  });
});
