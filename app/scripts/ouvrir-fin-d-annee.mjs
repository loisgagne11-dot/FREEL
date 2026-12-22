/**
 * Ouvre « Avant le 31 décembre » sur le Pilote, et dit si la liste est là.
 *
 * La liste vivait à découvert (lot 80) ; elle est maintenant derrière la ligne
 * qui la porte dans « À faire ». Trois contrôles l'attendent : responsive,
 * confidentialité, accessibilité. Chacun avec son propre chemin, le premier
 * changement de la carte en laisserait un attendre une liste que personne
 * n'ouvre plus, ou passer au vert sans l'avoir vue.
 */
export async function ouvrirFinDAnnee(page) {
  const telephone = (page.viewportSize()?.width ?? 1440) < 761;
  const cadre = telephone ? '[role="dialog"] ' : '';
  try {
    if (telephone) {
      await page.locator('button[aria-haspopup="dialog"]:has-text("À faire")').first().click({ timeout: 10000 });
    }
    const bouton = page.locator(`${cadre}li:has-text("Avant le 31 décembre") button`).first();
    await bouton.waitFor({ state: 'attached', timeout: 10000 });
    // Au bureau, la quatrième ligne et les suivantes sont repliées.
    await page.evaluate(() => document.querySelectorAll('main details').forEach((d) => { d.open = true; }));
    await bouton.click({ timeout: 10000 });
    await page.waitForSelector('#fin-d-annee', { state: 'visible', timeout: 10000 });
    return true;
  } catch {
    return false;
  }
}
