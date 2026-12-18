/** @vitest-environment jsdom */

import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { PanneauDetailDette } from './DetailDette';
import { AUTOLIQUIDEE_EXPLIQUEE } from '../../domain/calculs/autoliquidation.libelle';
import { euros } from '../../domain/types';
import type { DetailDette } from '../../domain/calculs/detailDette';

afterEach(cleanup);

/*
 * P8 : « TVA autoliquidée » restait nue dans le détail du dû, quand les
 * Obligations l'expliquent. Sans l'explication, l'utilisateur lit une TVA
 * qu'il « doit » sur une facture qui n'en porte pas, et ne sait pas pourquoi.
 * Même phrase qu'aux Obligations : une source, pour qu'elles ne divergent pas.
 */
describe('le détail du dû de TVA', () => {
  it('explique la part autoliquidée avec la phrase des Obligations', () => {
    const detail: DetailDette = {
      nature: 'tva', reste: euros(40), horsLignes: [], ecart: euros(0), paye: euros(0), annees: [],
      nonCalculables: [], impotRevenu: null,
      tvaAutoliquidee: { statut: 'hypothese', valeur: euros(40), raison: 'essai' } as never
    };
    render(<PanneauDetailDette detail={detail} />);
    const ligne = screen.getByText(/dont TVA autoliquidée/u);
    expect(ligne.textContent).toContain(AUTOLIQUIDEE_EXPLIQUEE);
  });
});
