/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { dateISO, euros } from '../../domain/types';
import { chargerJeu } from '../../test/jeu-d-essai';
import type { Faits } from '../../state/schema';
import { useFaits } from '../../state/store';
import { ListeFinDAnnee } from './Pilote.finDAnnee';

/* La planche `fin-d-annee.html`, sur le jeu d'essai au 15 décembre 2026. */
const jeu = chargerJeu();

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-15T09:00:00'));
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

const texteDe = (e: Element | null | undefined): string => (e?.textContent ?? '').replace(/[\u00a0\u202f]/gu, ' ');

/** Les quatre lignes, dans l'ordre : CFE, factures, PER, options. */
function lignes(modif: Partial<Faits> = {}, entreprise: Partial<Faits['entreprise']> = {}): readonly string[] {
  useFaits.setState({ faits: { ...jeu, ...modif, entreprise: { ...jeu.entreprise, ...entreprise } } });
  render(<ListeFinDAnnee />);
  const carte = screen.getByRole('list', { name: 'Avant le 31 décembre' });
  return within(carte).getAllByRole('listitem').map(texteDe);
}

describe('les points « Avant le 31 décembre »', () => {
  it('dit les quatre lignes de la planche', () => {
    const [cfe, factures, per, options] = lignes();
    expect(cfe).toMatch(/^CFE 2026.*pas encore payéeLe paiement est dans « À faire »/u);
    expect(factures).toMatch(/Tes factures à encaisser : 2026 ou 2027 \?/u);
    expect(factures).toMatch(/Agence Démo Conseil, 7 200 € HT, échéance le 31 décembre\. Payée en décembre, 3 920 € HT de marge prévue sous le plafond de 2026 ; payée en janvier, 11 120 € HT de marge prévue sous le plafond, et elle compte pour 2027\./u);
    expect(factures).toMatch(/Société Démo Direct, 1 800 € HT, échéance le 9 janvier : payée à cette date, elle comptera pour 2027\./u);
    expect(per).toMatch(/dans la limite du plafond écrit sur ton avis d’impôt.*Recopier mon plafond/u);
    expect(options).toMatch(/✓rien ne ferme/u);
    expect(options).toMatch(/fermé pour 2027 depuis le 30 septembre\. Pour 2028, demande-le au plus tard le 30 septembre 2027\./u);
    expect(options).toMatch(/Régime réel pour 2026 : ouvert jusqu’au 20 mai 2027\./u);
    expect(options).not.toMatch(/TVA/u);
  });

  // « À faire » porte déjà son montant et « Payer » : la
  // première planche la répétait.
  it('ne redit ni le montant ni le geste de la CFE', () => {
    const [cfe] = lignes();
    expect(cfe).not.toMatch(/214|Payer|Pointer/u);
  });

  it('dit la CFE payée, avec sa date', () => {
    const [cfe] = lignes({
      echeances: jeu.echeances.map((e) => (e.nature === 'cfe' ? { ...e, payeeLe: dateISO('2026-12-12') } : e))
    });
    expect(cfe).toMatch(/payéePayée le 12 décembre 2026\.$/u);
  });

  it('écrit un dépassement comme un dépassement, pas comme un reste négatif', () => {
    const premiere = jeu.recettes.find((r) => r.id === 'rec-2026-011');
    const [, factures] = lignes({
      recettes: [...jeu.recettes, { ...premiere as never as Faits['recettes'][number], id: 'x', numero: '2026-900', montant: euros(5000) }]
    });
    expect(factures).toMatch(/2 factures, 12 200 € HT, échues ou à échéance d’ici le 31 décembre\. Payées en décembre, 1 080 € HT au-dessus du plafond de 2026 ;/u);
    expect(factures).toMatch(/et elles comptent pour 2027/u);
  });

  it('dit un versement PER noté, et ce qu’il ne fait pas sous versement libératoire', () => {
    const [, , per, options] = lignes({ versementPerDeductible: euros(1500) }, { versementLiberatoire: true, historiqueVl: [] });
    expect(per).toMatch(/1 500 € déjà versés/u);
    expect(per).toMatch(/il ne réduit que l’impôt des autres revenus/u);
    expect(options).toMatch(/tu y es\. Pour en sortir en 2028, dis-le au plus tard le 30 septembre 2027/u);
  });

  it('plafond recopié : ce qui reste déductible, et ce qui se perd le 31', () => {
    const [, , per] = lignes({
      versementPerDeductible: euros(3000),
      plafondsPer: [{ annee: 2026, deLAnnee: euros(4710), nonUtilises: [{ annee: 2023, montant: euros(1900) }] }]
    });
    expect(per).toMatch(/1 900 € se perdent le 31/u);
    expect(per).toMatch(/3 610 € encore déductibles sur 6 610 €/u);
    expect(per).toMatch(/verse 3 610 € d’ici là/u);
  });

  // Créée en septembre : l'option se ferme le 31 décembre. « Rien ne
  // ferme » ferait manquer la seule date du mois.
  it('prévient quand l’option de création se ferme en décembre', () => {
    const [, , , options] = lignes({}, { debutActivite: dateISO('2026-09-10') });
    expect(options).toMatch(/une se ferme le 31/u);
    expect(options).toMatch(/tu peux encore le demander pour 2026, au plus tard le 31 décembre 2026/u);
  });

  it('parle de la TVA en franchise, et avoue une date pas encore publiée', () => {
    vi.setSystemTime(new Date('2027-12-15T09:00:00'));
    const [, , , options] = lignes({ recettes: [] });
    expect(options).toMatch(/TVA : tu es en franchise\..*Prise ce mois-ci, elle couvre 2027 et 2028, puis se reconduit de deux ans en deux ans\./u);
    expect(options).toMatch(/Régime réel pour 2027 : ouvert jusqu’au dépôt de ta déclaration, au printemps 2028\. La date n’est pas encore publiée\./u);
  });

  it('au téléphone, montre la phrase courte et replie le détail', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({
      matches: q.includes('max-width'), media: q, addEventListener: () => undefined, removeEventListener: () => undefined
    }));
    lignes();
    const resumes = Array.from(document.querySelectorAll('summary')).map(texteDe);
    expect(resumes[1]).toMatch(/7 200 € HT comptent pour 2026 si l’argent arrive d’ici le 31\. 1 800 € HT, attendus le 9 janvier, pour 2027\./u);
    expect(resumes[3]).toMatch(/Prochaine date : 20 mai 2027, le régime réel/u);
    expect(document.querySelectorAll('details[open]')).toHaveLength(0);
  });
});
