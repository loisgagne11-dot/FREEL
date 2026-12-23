import { useState } from 'react';
import { definirFoyerFiscal } from '../../state/ecritures.foyer';
import { marquerRenseigne } from '../../state/ecritures.demarrage';
import type { FoyerDeLAnnee } from '../../state/schema';
import { dateDuJour } from '../../state/selecteurs';
import { useFaits } from '../../state/store';
import { euros } from '../../domain/types';
import { montantLu } from './Demarrage.lecture';
import { Champ, Choix, Deux, Etape, Question } from './Demarrage.pieces';

const RIEN_NE_REDUIT = {
  versementPerDeductible: euros(0), pensionsAlimentaires: euros(0), reductionsImpot: euros(0), creditsImpot: euros(0)
} satisfies Partial<FoyerDeLAnnee>;

export function EtapeFoyer({ onSuite, onPasser }: { readonly onSuite: () => void; readonly onPasser: () => void }) {
  const f = useFaits((x) => x.faits);
  const [parts, setParts] = useState(f.partsFiscales === null ? '' : String(f.partsFiscales).replace('.', ','));
  const [commune, setCommune] = useState<'seul' | 'deux' | null>(f.impositionCommune === null ? null : f.impositionCommune ? 'deux' : 'seul');
  const [autres, setAutres] = useState(f.autresRevenusFoyer === null ? '' : String(f.autresRevenusFoyer));
  /* Une question pour quatre montants. Laissés sans réponse, ils refusent tout
     calcul d'impôt : on finissait l'étape, et le Pilote redemandait le foyer. */
  const [reductions, setReductions] = useState<'non' | 'oui' | null>(() => {
    const dits = [f.versementPerDeductible, f.pensionsAlimentaires, f.reductionsImpot, f.creditsImpot];
    return dits.some((x) => (x ?? 0) > 0) ? 'oui' : dits.includes(null) ? null : 'non';
  });
  const [erreur, setErreur] = useState<string | null>(null);

  function valider(): void {
    const n = Number(parts.trim().replace(',', '.'));
    // Les parts vont par quarts (garde alternée), et l'on en a au moins une.
    if (!(n >= 1 && n <= 20) || !Number.isInteger(n * 4)) { setErreur('Écris ton nombre de parts, de 1 en quarts : 1, 1,5, 2…'); return; }
    if (commune === null) { setErreur('Dis si tu es imposé seul ou à deux.'); return; }
    const revenus = montantLu(autres);
    // Zéro s'écrit : deviné, il ferait baisser l'impôt d'un foyer qui a un salaire.
    if (revenus === null) { setErreur('Écris les autres revenus du foyer, 0 s’il n’y en a pas.'); return; }
    if (reductions === null) { setErreur('Dis si quelque chose réduit ton impôt.'); return; }
    definirFoyerFiscal(Number(dateDuJour().slice(0, 4)), {
      partsFiscales: n, impositionCommune: commune === 'deux', autresRevenusFoyer: revenus,
      ...(reductions === 'non' ? RIEN_NE_REDUIT : {})
    });
    marquerRenseigne('foyer');
    onSuite();
  }

  return (
    <Etape action="Terminer" erreur={erreur} onValider={valider} second={{ libelle: 'Passer cette étape', onClic: onPasser }}>
      <Question titre="Ton foyer fiscal">Seulement pour estimer ton impôt.</Question>
      <Deux>
        <Champ libelle="Parts" valeur={parts} onChange={setParts} inputMode="decimal" />
        <Choix libelle="Imposition" valeur={commune} onChange={setCommune} options={[['seul', 'Seul'], ['deux', 'À deux']]} />
      </Deux>
      <Champ libelle="Autres revenus du foyer" precision="par an, net imposable" valeur={autres} onChange={setAutres} inputMode="decimal" placeholder="€" />
      <Choix libelle="PER, pension versée, réduction ou crédit d’impôt" valeur={reductions} onChange={setReductions} options={[['non', 'Rien de tout ça'], ['oui', 'Oui']]}
        note={reductions === 'oui' ? 'Tu écriras les montants dans Réglages, Foyer. L’impôt s’affiche ensuite.' : undefined} />
    </Etape>
  );
}
