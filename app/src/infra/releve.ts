/**
 * Le point d'entrée de la lecture d'un relevé : CSV ou OFX.
 *
 * Le format se reconnaît au CONTENU, pas à l'extension : une banque exporte
 * parfois de l'OFX sous `.txt`, et un CSV renommé `.ofx` ne doit pas être
 * refusé pour son nom. `releveOfx` n'est chargé qu'au choix d'un fichier, comme
 * `craPdf` — il n'a rien à faire dans le paquet de premier rendu.
 */
import { decoderFichier, lireReleve, type ResultatLecture } from './releveCsv';

export async function lireFichierReleve(fichier: Blob): Promise<ResultatLecture> {
  const octets = await fichier.arrayBuffer();
  const { decoderOfx, lireOfx, ressembleAOfx } = await import('./releveOfx');
  const enOfx = decoderOfx(octets);
  if (ressembleAOfx(enOfx)) return lireOfx(enOfx);
  return lireReleve(await decoderFichier(new Blob([octets])));
}
