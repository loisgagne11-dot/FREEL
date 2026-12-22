import { useId, useState } from 'react';
import { raccourcisActifs, reglerRaccourcis } from '../raccourcis';
import { AvecInfo } from '../components/Intitule';
import { type Theme, appliquerTheme, lireTheme, themesDisponibles } from '../theme';
import { useTelephone } from '../useTelephone';
import { useConfidentialite } from '../useConfidentialite';
import { SousTitre, TitreSection } from './Config.ligne';
import styles from './Config.module.css';
import affichage from './Config.affichage.module.css';

/**
 * Réglages › Affichage : le thème, le masquage des montants (lot 51,
 * décision 4 — maquette `docs/design/direction/navigation.html`), et les
 * raccourcis clavier (lot 45 — planche `docs/design/direction/raccourcis.html`).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI LE THÈME QUITTE LA BARRE DU HAUT
 * ─────────────────────────────────────────────────────────────────────────
 *
 * On le choisit une fois. Un menu « Palette » sur tous les écrans occupait la
 * place de ce qu'on touche tous les jours, et ne montrait que des noms — un
 * nom de thème ne dit pas à quoi il ressemble. Ici, chaque carte porte trois
 * pastilles : le fond, l'accent et l'alerte du thème.
 *
 * Les pastilles ne portent AUCUNE couleur écrite : chacune est posée sous un
 * `data-theme` à elle, et lit les jetons de ce thème dans `tokens.css`. Une
 * teinte changée là change ici, sans qu'on y pense.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * « MASQUER LES MONTANTS » EST AUSSI DANS LA BARRE DU HAUT
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Là-haut pour le geste — on partage son écran, on masque, tout de suite —,
 * ici pour le trouver en cherchant ce qui règle l'affichage. Les deux
 * commandes suivent le même état (`useConfidentialite`) : basculer l'une se
 * voit sur l'autre.
 */
export function Affichage() {
  const [theme, setTheme] = useState<Theme>(() => lireTheme());
  const [confidentiel, setConfidentiel] = useConfidentialite();
  const [raccourcis, setRaccourcis] = useState<boolean>(() => raccourcisActifs());
  const telephone = useTelephone();
  const id = useId();

  function basculerRaccourcis(actifs: boolean): void {
    reglerRaccourcis(actifs);
    setRaccourcis(actifs);
  }

  function choisir(valeur: Theme): void {
    appliquerTheme(valeur);
    setTheme(valeur);
  }

  return (
    <section className={styles.carte}>
      <TitreSection titre="Affichage" />
      <div>
        <SousTitre><span id={`${id}-theme`}>Thème</span></SousTitre>
        <div className={affichage.themes} role="group" aria-labelledby={`${id}-theme`}>
          {themesDisponibles.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`${affichage.theme} ${t.id === theme ? affichage.choisi : ''}`}
              aria-pressed={t.id === theme}
              onClick={() => choisir(t.id)}
            >
              <span className={affichage.pastilles} data-theme={t.id} aria-hidden="true">
                <i className={affichage.fond} />
                <i className={affichage.accent} />
                <i className={affichage.alerte} />
              </span>
              <span className={affichage.nom}>{t.libelle}</span>
              <small className={affichage.description}>{t.description}</small>
            </button>
          ))}
        </div>
        {/* Le choix survit à la fermeture : sans le dire, on le referait à
            chaque ouverture par précaution. */}
        <p className={styles.aide}>Le thème choisi reste mémorisé sur cet appareil.</p>
      </div>

      <div className={styles.rangBascule}>
        {/* Ce que le mode fait vraiment : un flou, que le survol lève le temps
            de lire. Promettre « des points » ou « illisible » ferait croire à
            une protection qu'un passage de souris défait. */}
        <div className={styles.interrupteur}>
          <AvecInfo libelle="Ce que fait « Masquer les montants »" info={<span id={`${id}-montants-aide`}>
            Pour ouvrir l’application dans un lieu public ou partager ton écran&nbsp;: les
            montants se floutent, et le survol de l’un d’eux le rend lisible le temps de le lire.
          </span>}>
            <label htmlFor={`${id}-montants`}>Masquer les montants</label>
          </AvecInfo>
          <input
            id={`${id}-montants`}
            type="checkbox"
            role="switch"
            checked={confidentiel}
            onChange={(e) => setConfidentiel(e.target.checked)}
            aria-describedby={`${id}-montants-aide`}
          />
        </div>
      </div>

      {/* Au téléphone, pas d'interrupteur : les raccourcis y sont coupés
          d'office (`raccourcis.ecoute.ts`), faute de clavier en général. */}
      {!telephone && (
        <div className={styles.rangBascule}>
          <div className={styles.interrupteur}>
            {/* Pourquoi on les couperait, dit à qui en a besoin : un raccourci
                d'une lettre se déclenche tout seul chez qui dicte (WCAG 2.1.4). */}
            <AvecInfo libelle="Ce que font les raccourcis clavier" info={<span id={`${id}-raccourcis-aide`}>
              Une lettre suffit&nbsp;: <kbd className={affichage.touche}>g</kbd> puis <kbd className={affichage.touche}>f</kbd> ouvre Factures, <kbd className={affichage.touche}>?</kbd> les montre
              tous. Coupe-les si tu dictes ou si une touche t’échappe.
            </span>}>
              <label htmlFor={`${id}-raccourcis`}>Raccourcis clavier</label>
            </AvecInfo>
            <input
              id={`${id}-raccourcis`}
              type="checkbox"
              role="switch"
              checked={raccourcis}
              onChange={(e) => basculerRaccourcis(e.target.checked)}
              aria-describedby={`${id}-raccourcis-aide`}
            />
          </div>
        </div>
      )}
    </section>
  );
}
