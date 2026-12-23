import { useFaits } from '../../state/store';
import { zoneFeriesDe } from '../../state/schema';
import { euros } from '../../domain/types';
import { eur, formaterJours } from '../format';
import { Montant } from '../components/Montant';
import { Ligne, Segments, TitreSection } from './Config.ligne';
import styles from './Config.module.css';

/**
 * Réglages › Objectifs de l'année : ce que l'année doit rapporter, ce qu'il te
 * faut pour vivre, et les jours où tu ne travailles pas.
 *
 * Trois faits que le Pilote et le TJM plancher de l'Analyse lisent ENSEMBLE ;
 * ils étaient partagés entre « Trésorerie & versements » et « Activité ».
 */
export function Objectifs() {
  const faits = useFaits((e) => e.faits);
  const definirObjectif = useFaits((e) => e.definirObjectifCaAnnuel);
  const definirBesoin = useFaits((e) => e.definirBesoinMensuel);
  const definirRepos = useFaits((e) => e.definirJoursDeRepos);
  const modifierEntreprise = useFaits((e) => e.modifierEntreprise);
  const { objectifCaAnnuel, besoinMensuel, joursDeReposParAn } = faits;
  const zone = zoneFeriesDe(faits);
  return (
    <section className={styles.carte}>
      <TitreSection titre="Objectifs de l’année" />
      {/* Vide quand aucun objectif n'est fixé, et non « 0 » : un zéro se lirait
          comme un objectif de zéro euro, et le graphe tracerait sa ligne. */}
      <Ligne id="ca" libelle="Chiffre d’affaires visé" chiffre
        valeur={objectifCaAnnuel === null ? null : <Montant>{eur(objectifCaAnnuel)}</Montant>} vide="aucun objectif"
        {...(objectifCaAnnuel === null ? {} : { detail: 'sur l’encaissé, hors taxes' })}
        aide="Sur l’encaissé hors taxes, comme les plafonds et l’impôt : un objectif sur le facturé serait atteint sans que le compte l’ait vu passer. Laisse vide pour ne pas en fixer.">
        <input aria-label="Chiffre d’affaires visé" type="number" inputMode="decimal" step="1000" min="0"
          placeholder="Aucun objectif" value={objectifCaAnnuel ?? ''}
          onChange={(e) => definirObjectif(e.target.value === '' ? null : euros(Number(e.target.value) || 0))} />
      </Ligne>
      <Ligne id="besoin" libelle="Besoin par mois" chiffre
        valeur={besoinMensuel === 0 ? null : <Montant>{eur(besoinMensuel)}</Montant>} vide="à zéro, pas d’autonomie calculée"
        aide="Ce qu’il te faut pour vivre chaque mois. Sert à calculer ton autonomie ; à zéro, elle reste à zéro mois.">
        <input aria-label="Besoin par mois" type="number" inputMode="decimal" step="1" value={besoinMensuel}
          onChange={(e) => definirBesoin(euros(Number(e.target.value) || 0))} />
      </Ligne>
      {/* Stocké en jours ouvrés, dit en semaines : « 25 » seul ne dit pas que
          c'est cinq semaines, « 5 semaines » seul ne dit pas ce qu'on retire. */}
      <Ligne id="repos" libelle="Jours de repos" chiffre valeur={`${formaterJours(joursDeReposParAn)} jours ouvrés`}
        detail={`soit ${formaterJours(joursDeReposParAn / 5)} semaines`}
        aide="Tes congés posés s’en décomptent, ils ne s’y ajoutent pas. Ils fixent l’objectif en jours du Pilote, ton TJM plancher et le CA prévu de l’Analyse.">
        <input aria-label="Jours de repos sur l’année" type="number" inputMode="numeric" step="1" min="0" max="261"
          value={joursDeReposParAn}
          onChange={(e) => definirRepos(e.target.value === '' ? Number.NaN : Number(e.target.value))} />
      </Ligne>
      {/* Le calendrier savait l'Alsace-Moselle, aucun réglage ne la choisissait :
          le Vendredi saint et le 26 décembre s'y comptaient facturables. */}
      <Ligne id="feries" libelle="Jours fériés" valeur={zone === 'alsace_moselle' ? 'Alsace-Moselle' : 'France'}
        aide="Ceux que le planning, le compte rendu et le TJM plancher sautent. L’Alsace-Moselle ajoute le Vendredi saint et le 26 décembre.">
        <Segments libelle="Jours fériés" valeur={zone}
          options={[['general', 'France'], ['alsace_moselle', 'Alsace-Moselle']]}
          onChange={(v) => modifierEntreprise({ zoneFeries: v })} />
      </Ligne>
    </section>
  );
}
