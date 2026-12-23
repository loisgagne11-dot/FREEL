import { useState } from 'react';
import type { ARenseigner } from '../../state/schema';
import { neRienRappeler } from '../../state/ecritures.demarrage';
import { resteARenseigner } from '../../state/selecteurs.demarrage';
import { useFaits } from '../../state/store';
import { useTelephone } from '../useTelephone';
import { Titre } from './Pilote.pieces';
import p from './Pilote.pieces.module.css';
import st from './Pilote.demarrage.module.css';

const LIGNES: Readonly<Record<ARenseigner, { readonly nom: string; readonly pourquoi: string; readonly href: string }>> = {
  entreprise: { nom: 'Ton entreprise', pourquoi: 'Ouvre tes déclarations', href: '#/pilote/demarrage-entreprise' },
  regime: { nom: 'Ton régime', pourquoi: 'Fixe tes cotisations, ton impôt et ta TVA', href: '#/pilote/demarrage-regime' },
  vl: { nom: 'Versement libératoire : oui ou non', pourquoi: 'FREEL compte « non » en attendant', href: '#/pilote/demarrage-regime' },
  mission: { nom: 'Ta mission en cours', pourquoi: 'Remplit ton planning et tes factures', href: '#/pilote/demarrage-mission' },
  annee: { nom: 'Ce que tu as encaissé', pourquoi: 'Débloque ton compte, ton plafond et ton impôt', href: '#/pilote/demarrage-annee' },
  foyer: { nom: 'Ton foyer fiscal', pourquoi: 'Pour estimer ton impôt', href: '#/pilote/demarrage-foyer' },
  iban: { nom: 'Ton IBAN', pourquoi: 'Pour l’écrire sur tes factures', href: '#/reglages/factures/iban' }
};

/**
 * « Il reste 2 choses à renseigner » (planche `demarrage.html`, 6).
 *
 * Elle s'en va avec la dernière réponse, ou sur demande. Un dossier commencé
 * sans le démarrage n'en a pas : il ne lui manque rien qu'il ne sache.
 */
export function CarteARenseigner() {
  const reste = useFaits((e) => e.faits.aRenseigner === undefined ? AUCUNE : resteARenseigner(e.faits).join(' '));
  const telephone = useTelephone();
  const [tout, setTout] = useState(false);
  if (reste === AUCUNE) return null;
  const cles = reste.split(' ') as readonly ARenseigner[];
  // Au téléphone, deux lignes : « À faire » doit rester sur le premier écran.
  const visibles = tout ? cles : cles.slice(0, telephone ? 2 : 4);
  const caches = cles.length - visibles.length;
  return (
    <section className={`${p.carte} ${st.carte}`} aria-labelledby="a-renseigner">
      <Titre id="a-renseigner" lien={(
        <button type="button" className={`${p.lienBouton} ${st.discret}`} onClick={neRienRappeler}>Masquer</button>
      )}>{cles.length === 1 ? 'Il reste une chose à renseigner' : `Il reste ${cles.length} choses à renseigner`}</Titre>
      <ul className={st.liste}>
        {visibles.map((c) => (
          <li key={c}>
            <a className={p.porte} href={LIGNES[c].href}>
              <span className={p.porteNom}>{LIGNES[c].nom}<small>{LIGNES[c].pourquoi}</small></span>
              <span className={p.porteGeste}>Remplir</span>
            </a>
          </li>
        ))}
      </ul>
      {caches > 0 && (
        <button type="button" className={`${p.lienBouton} ${st.suite}`} onClick={() => setTout(true)}>
          Voir {caches === 1 ? 'la dernière' : `les ${caches} autres`}
        </button>
      )}
    </section>
  );
}

const AUCUNE = '';

/** À la place de « 0 € de trésorerie nette » : un zéro se lit comme une réponse. */
export function AttenteDuCompte({ annee }: { readonly annee: boolean }) {
  return (
    <section className={p.carte} aria-labelledby="ton-compte">
      <Titre id="ton-compte">{annee ? 'Ton compte et ton année' : 'Ton compte'}</Titre>
      <p className={st.attente}>{annee ? 'S’affichent' : 'S’affiche'} dès que tu as rempli <a href="#/pilote/demarrage-annee">ce que tu as encaissé</a>.</p>
    </section>
  );
}
