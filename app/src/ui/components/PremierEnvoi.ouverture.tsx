import { useEffect, useRef, useState } from 'react';
import { useFaits } from '../../state/store';
import {
  type ConfigSupabase, type Session, configEffective, lireSession, reprendreSession, tirerFaits
} from '../../infra/supabase';
import { lireBase } from '../../infra/synchro.appareil';
import { PremierEnvoi } from './PremierEnvoi';
import { premierEnvoiAProposer } from './premierEnvoi.regle';

/**
 * À l'ouverture de FREEL : connecté, des données ici, et jamais rien d'envoyé ?
 *
 * Le compte se LIT avant de poser la question. Sans base sur cet appareil, il
 * peut être plein (écrit depuis un autre) : proposer d'y « sauvegarder » se
 * lirait comme une perte. Sur l'écran du compte, c'est lui qui pose la question.
 */
export function PremierEnvoiAOuverture() {
  const pret = useFaits((e) => e.chargement.phase === 'pret');
  const regarde = useRef(false);
  const [compte, setCompte] = useState<{ readonly config: ConfigSupabase; readonly session: Session } | null>(null);

  useEffect(() => {
    if (!pret || regarde.current) return;
    regarde.current = true;
    const local = window.localStorage;
    const config = configEffective(local);
    const surLeCompte = (): boolean => window.location.hash.startsWith('#/reglages/compte');
    const connue = lireSession(local);
    if (config === null || connue === null || surLeCompte()) return;
    const id = connue.utilisateurId;
    const aProposer = (): boolean =>
      lireBase(local, id) === null && premierEnvoiAProposer(useFaits.getState().faits, id);
    if (!aProposer()) return;
    void (async () => {
      const session = await reprendreSession(config, local);
      if (session === null) return;
      const lu = await tirerFaits(config, session);
      // Relu après la requête : on a pu passer sur l'écran du compte entre-temps.
      if (lu.statut === 'ok' && lu.valeur === null && aProposer() && !surLeCompte()) setCompte({ config, session });
    })();
  }, [pret]);

  return compte === null ? null
    : <PremierEnvoi {...compte} local={window.localStorage} onFermer={() => setCompte(null)} />;
}
