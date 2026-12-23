import { describe, expect, it } from 'vitest';
// @ts-expect-error — un script de publication, sans déclarations de types.
import { motifRefusProjet } from '../../scripts/verifier-projet-integre.mjs';

const refus = motifRefusProjet as (url?: string, cle?: string) => string | null;
const URL_DEMO = 'https://freel-demo.supabase.co';
const jeton = (role: string): string => `e30.${btoa(JSON.stringify({ role })).replace(/=+$/, '')}.factice`;

describe('ce qui part dans la page publiée', () => {
  it('accepte une clé publique, ou rien du tout', () => {
    expect(refus(URL_DEMO, 'sb_publishable_factice')).toBeNull();
    expect(refus(URL_DEMO, jeton('anon'))).toBeNull();
    expect(refus('', '')).toBeNull();
  });
  it.each([
    ['la clé secrète', URL_DEMO, 'sb_secret_factice'],
    ['la clé service_role', URL_DEMO, jeton('service_role')],
    ['une clé inconnue', URL_DEMO, 'nimporte'],
    ['une adresse sans clé', URL_DEMO, ''],
    ['une adresse d’ailleurs', 'https://exemple.test', 'sb_publishable_factice']
  ])('refuse %s', (_n, url, cle) => { expect(refus(url, cle)).not.toBeNull(); });
});
