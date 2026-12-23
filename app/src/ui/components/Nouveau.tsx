import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { EVENEMENT_RACCOURCI, type ActionRaccourci } from '../raccourcis.evenement';
import { useTelephone } from '../useTelephone';
import styles from './Nouveau.module.css';
import menu from './Nouveau.menu.module.css';

/**
 * Le bouton « + Nouveau » de la barre du haut : créer, d'où que l'on soit.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CHAQUE ENTRÉE OUVRE LA SAISIE, PAS L'ÉCRAN
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « Nouvelle facture » qui déposerait sur la liste des factures obligerait à
 * chercher le bouton une seconde fois — le reproche exact fait à l'ancienne
 * version. Chaque entrée vise donc la sous-route qui OUVRE la saisie : la
 * rédaction, le panneau d'encaissement du Pilote, le formulaire de dépense,
 * celui de mission, la carte des congés.
 *
 * Il vit dans `BarreActions`, déjà différé : il n'a pas besoin d'un second
 * chargement à la demande pour un menu de quelques liens.
 */
const ENTREES: readonly { readonly libelle: string; readonly href: string }[] = [
  { libelle: 'Facture', href: '#/facture/nouvelle' },
  { libelle: 'Encaissement', href: '#/pilote/encaissements' },
  { libelle: 'Dépense', href: '#/achats/depense' },
  // « Ajouter mon export de la banque » se cherche ici aussi (propriétaire, 23/12).
  { libelle: 'Relevé bancaire', href: '#/tresorerie/releve' },
  { libelle: 'Mission', href: '#/activite/nouvelle-mission' },
  { libelle: 'Congés', href: '#/activite/conges' },
  // Un avis reçu, un paiement déjà parti : le « + Saisir » d'Obligations vit ici.
  { libelle: 'Échéance', href: '#/obligations/saisir' }
];

/* Au téléphone, les gestes fréquents en tête (décision 43) : ils avaient leur
   bandeau sous le chiffre du Pilote, qui poussait tout le reste sous le pli.
   Au bureau, « À faire » et les écrans les portent déjà. */
const AU_TELEPHONE: typeof ENTREES = [
  { libelle: 'Achat en photo', href: '#/achats/photo' },
  { libelle: 'Ma journée', href: '#/activite' },
  { libelle: 'Compte rendu', href: '#/activite/compte-rendu' },
  ...ENTREES
];

const sansAccent = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

export function Nouveau() {
  const [ouvert, setOuvert] = useState(false);
  const entrees = useTelephone() ? AU_TELEPHONE : ENTREES;
  const enveloppe = useRef<HTMLDivElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const liste = useRef<HTMLDivElement>(null);

  const elements = (): HTMLElement[] =>
    Array.from(liste.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

  // `n`, depuis n'importe où (lot 45) : le Shell le demande par un événement,
  // pour ne pas importer ce menu dans son paquet.
  useEffect(() => {
    function surRaccourci(e: Event): void {
      if ((e as CustomEvent<ActionRaccourci>).detail?.type === 'nouveau') setOuvert(true);
    }
    window.addEventListener(EVENEMENT_RACCOURCI, surRaccourci);
    return () => window.removeEventListener(EVENEMENT_RACCOURCI, surRaccourci);
  }, []);

  useEffect(() => {
    if (!ouvert) return undefined;
    elements()[0]?.focus();
    // Le clic dehors ferme ; un clic sur le bouton est traité par sa propre
    // bascule, sinon le menu se fermerait puis se rouvrirait.
    function dehors(e: MouseEvent): void {
      if (e.target instanceof Node && enveloppe.current?.contains(e.target) === true) return;
      setOuvert(false);
    }
    document.addEventListener('mousedown', dehors);
    return () => document.removeEventListener('mousedown', dehors);
  }, [ouvert]);

  function fermer(rendreLeFocus: boolean): void {
    setOuvert(false);
    if (rendreLeFocus) bouton.current?.focus();
  }

  function surTouche(e: KeyboardEvent): void {
    const items = elements();
    const i = items.indexOf(document.activeElement as HTMLElement);
    const aller = (n: number): void => { e.preventDefault(); items[(n + items.length) % items.length]?.focus(); };
    switch (e.key) {
      case 'Escape': e.preventDefault(); fermer(true); break;
      case 'ArrowDown': aller(i + 1); break;
      case 'ArrowUp': aller(i - 1); break;
      case 'Home': aller(0); break;
      case 'End': aller(items.length - 1); break;
      case 'Tab': fermer(false); break;
      default: {
        // L'initiale d'une entrée y mène (le motif « menu » de l'ARIA) : « n »
        // puis « d » pour une dépense — ce que faisait « c » dans l'ancienne
        // version, sans une touche par formulaire à retenir. Les accents ne
        // comptent pas : « e » trouve « Encaissement », pas « Dépense ».
        if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) break;
        const lettre = sansAccent(e.key);
        const cible = items.find((el) => sansAccent(el.textContent ?? '').startsWith(lettre));
        if (cible !== undefined) { e.preventDefault(); cible.focus(); }
      }
    }
  }

  return (
    <div className={styles.enveloppe} ref={enveloppe}>
      <button
        ref={bouton}
        type="button"
        className={styles.bouton}
        aria-haspopup="menu"
        aria-expanded={ouvert}
        onClick={() => setOuvert((o) => !o)}
      >
        <span className={styles.plus} aria-hidden="true">+</span>
        <span>Nouveau</span>
      </button>
      {ouvert && (
        <div className={menu.menu} role="menu" aria-label="Créer" ref={liste} onKeyDown={surTouche}>
          {entrees.map((e) => (
            <a key={e.href} role="menuitem" tabIndex={-1} className={menu.entree}
              href={e.href} onClick={() => fermer(false)}>
              {e.libelle}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
