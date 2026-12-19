/**
 * Le papier en thème Calme, quel que soit celui de l'écran : la page tendue à
 * un banquier imprimait les verts pâles de Nuit, les pistes de jauge
 * transparentes de Sombre — clairs sur fond sombre à l'écran, ils
 * disparaissaient sur le blanc du papier. Le thème se change le temps de
 * l'impression et se rend après ; les jetons restent ceux du thème, rien n'est
 * recopié en dur dans la feuille d'impression.
 *
 * Partagé par la Synthèse et sa version banque (lot 72) : deux copies de ce
 * geste finiraient par rendre le thème à deux moments différents.
 */
export function imprimerEnCalme(): () => void {
  const racine = document.documentElement;
  let avant: string | null = null;
  const debut = (): void => {
    avant = racine.getAttribute('data-theme');
    racine.setAttribute('data-theme', 'calme');
  };
  const fin = (): void => {
    if (avant === null) return;
    racine.setAttribute('data-theme', avant);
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
