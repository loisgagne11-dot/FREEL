/**
 * Le papier en thème Calme, quel que soit celui de l'écran : la page tendue à
 * un banquier imprimait les verts pâles de Nuit, les pistes de jauge
 * transparentes de Sombre — clairs sur fond sombre à l'écran, ils
 * disparaissaient sur le blanc du papier. Le thème se change le temps de
 * l'impression et se rend après ; les jetons restent ceux du thème, rien n'est
 * recopié en dur dans la feuille d'impression.
 *
 * Le document prend aussi le nom que le navigateur propose au fichier PDF. Les
 * listes cachées de « Ton activité » s'impriment par la feuille de
 * `UnEtatALaFois`.
 */
export function imprimerEnCalme(nomDuFichier: string | null = null): () => void {
  const racine = document.documentElement;
  let avant: { theme: string | null; titre: string } | null = null;
  const debut = (): void => {
    if (avant !== null) return;
    avant = { theme: racine.getAttribute('data-theme'), titre: document.title };
    racine.setAttribute('data-theme', 'calme');
    if (nomDuFichier !== null) document.title = nomDuFichier;
  };
  const fin = (): void => {
    if (avant === null) return;
    if (avant.theme === null) racine.removeAttribute('data-theme');
    else racine.setAttribute('data-theme', avant.theme);
    document.title = avant.titre;
    avant = null;
  };
  window.addEventListener('beforeprint', debut);
  window.addEventListener('afterprint', fin);
  return () => {
    window.removeEventListener('beforeprint', debut);
    window.removeEventListener('afterprint', fin);
    fin();
  };
}
