import { useEffect, useState } from 'react';
import { useFaits } from '../../state/store';
import { moisEtAnnee } from './Tresorerie.lecture';

/**
 * « argent jusqu’en ≈ mars 2028 », sous « Te verser 3 000 € par mois : oui ».
 *
 * Le calcul est celui de la Trésorerie, téléchargé et joué une fois la page
 * peinte : il apporte la projection au jour, que le Pilote ne montre pas. Tant
 * qu'il n'est pas là, ou quand il n'a pas de date à donner, l'ancienne note reste.
 */
export function JusquA() {
  const faits = useFaits((e) => e.faits);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    let vivant = true;
    void import('../../state/selecteurs.moisParMois').then(({ SANS_SCENARIO, baseDeLaSuite, moisPrevus, relais }) => {
      if (!vivant) return;
      const base = baseDeLaSuite(faits, SANS_SCENARIO);
      const s = relais(base, moisPrevus(base, faits.besoinMensuel), faits.besoinMensuel);
      setNote(s.cas === 'compte' ? `argent jusqu’en ${s.approche ? '≈ ' : ''}${moisEtAnnee(s.jusque)}`
        : s.cas === 'couvert' ? `au moins jusqu’en ${moisEtAnnee(s.jusque)}` : null);
    });
    return () => { vivant = false; };
  }, [faits]);
  return <>{note ?? 'avec tes missions signées'}</>;
}
