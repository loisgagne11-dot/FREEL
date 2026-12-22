import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent, PointerEvent } from 'react';
import type { Portee } from '../../domain/calculs/planning';
import { decaler } from '../../domain/calculs/calendrier';
import type { DateISO } from '../../domain/types';
import type { JourDeLaSemaine } from '../../state/selecteurs.activite';
import { type MotifDeSaut, sautSurUnePlage } from '../../state/pinceau';

/** Une case de la grille, telle que ses attributs la désignent : un jour, ou l'une de ses moitiés. */
export interface CaseVisee {
  readonly date: DateISO;
  readonly portee: Portee;
}

/** Les jours d'une plage, et ceux qu'elle a laissés de côté. */
export interface Plage {
  readonly dates: readonly DateISO[];
  readonly sautes: readonly { readonly motif: MotifDeSaut; readonly nom: string | null }[];
}

/**
 * Combien de temps le doigt reste posé avant que le glissé ne prenne la main.
 *
 * Au téléphone, glisser le doigt sur une page FAIT DÉFILER : c'est le geste le
 * plus fréquent de l'appareil, et le voler pour choisir des jours ferait d'une
 * grille qu'on traverse en lisant une grille qu'on sélectionne par erreur. Le
 * glissé n'est donc armé qu'après un appui immobile ; bouger avant, c'est
 * défiler. Un peu moins que le menu contextuel d'Android (~500 ms).
 */
const APPUI_LONG = 450;
/** Au-delà, le doigt a bougé : c'est un défilement, pas un appui. */
const TOLERANCE = 10;

interface Glisse {
  readonly debut: CaseVisee;
  fin: CaseVisee;
  readonly doigt: boolean;
  arme: boolean;
  readonly x0: number;
  readonly y0: number;
  minuteur: number | null;
}

/**
 * Les jours qu'une plage choisit, bornés à ce qui est affiché : un glissé ne
 * touche jamais un jour qu'on ne voit pas — le compte rendu d'un autre mois
 * changerait sans que rien ne l'ait montré.
 *
 * Glisser du lundi au lundi suivant veut dire « mes jours ouvrés » : les
 * week-ends, les fériés et les congés posés sont laissés de côté
 * (`sautSurUnePlage`). SAUF quand la plage ne porte rien d'autre : glisser sur
 * trois jours de congé pour les libérer ne choisissait rien, et il fallait les
 * toucher un par un.
 */
export function joursDeLaPlage(jours: readonly JourDeLaSemaine[], a: DateISO, b: DateISO): Plage {
  const [du, au] = a <= b ? [a, b] : [b, a];
  const dedans = jours.filter((j) => j.date >= du && j.date <= au);
  const gardes = dedans.filter((j) => sautSurUnePlage(j) === null);
  if (gardes.length === 0) return { dates: dedans.map((j) => j.date), sautes: [] };
  return {
    dates: gardes.map((j) => j.date),
    sautes: dedans.flatMap((j) => {
      const motif = sautSurUnePlage(j);
      return motif === null ? [] : [{ motif, nom: j.nomDuFerie?.nom ?? null }];
    })
  };
}

/** La case sous un élément, d'après `data-date` et `data-portee`. */
function lireCase(cible: EventTarget | Element | null): CaseVisee | null {
  const el = cible instanceof Element ? cible.closest<HTMLElement>('[data-date]') : null;
  const date = el?.dataset['date'];
  const portee = el?.dataset['portee'];
  return date !== undefined && (portee === 'matin' || portee === 'apresMidi' || portee === 'journee')
    ? { date: date as DateISO, portee }
    : null;
}

/**
 * Choisir des jours sur la grille : toucher, glisser, Maj + clic, clavier.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LES JOURS D'ABORD, LE GESTE ENSUITE (décision 57)
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le pinceau demandait de choisir ce qu'on pose AVANT de savoir où : une barre
 * de puces au-dessus d'une grille, et un clic qui faisait deux choses selon
 * qu'un pinceau était en main ou non. Ici le clic ne fait qu'une chose —
 * choisir le jour — et ce qu'on peut en faire s'affiche avec lui.
 *
 * Délégué au conteneur, pour les deux vues : la semaine et le mois ne savent
 * que dire quel jour est sous le pointeur. Deux reconnaissances du glissé, une
 * par vue, auraient fini par ne pas laisser de côté les mêmes jours.
 */
export function useChoixDesJours({ jours, onToucher, onPlage, onFermer }: {
  /** Les jours affichés : une plage ne déborde jamais de ce qu'on voit. */
  readonly jours: readonly JourDeLaSemaine[];
  /** Un jour seul : il se choisit même chômé — c'est ainsi qu'on déclare une astreinte. */
  readonly onToucher: (c: CaseVisee) => void;
  readonly onPlage: (p: Plage) => void;
  /** Échap : plus aucun jour choisi. */
  readonly onFermer: () => void;
}) {
  const [etendue, setEtendue] = useState<{ readonly a: DateISO; readonly b: DateISO } | null>(null);
  const glisse = useRef<Glisse | null>(null);
  /** Le clic qui suit un glissé a déjà été traité. */
  const ignorerClicDepuis = useRef(0);
  /** Le dernier jour touché, d'où part Maj + clic. */
  const dernier = useRef<DateISO | null>(null);
  /** L'origine d'une sélection au clavier (Maj + flèches). */
  const ancre = useRef<DateISO | null>(null);
  const conteneur = useRef<HTMLDivElement | null>(null);

  // Les écouteurs du document lisent les derniers rappels sans être recréés à
  // chaque rendu : un glissé en cours ne doit pas perdre son `pointerup`.
  const rappels = useRef({ onPlage, jours });
  useEffect(() => { rappels.current = { onPlage, jours }; });

  useEffect(() => {
    const terminer = (): void => {
      const g = glisse.current;
      glisse.current = null;
      if (g === null) return;
      if (g.minuteur !== null) window.clearTimeout(g.minuteur);
      setEtendue(null);
      if (!g.arme || g.fin.date === g.debut.date) return; // le clic s'en charge
      ignorerClicDepuis.current = Date.now();
      rappels.current.onPlage(joursDeLaPlage(rappels.current.jours, g.debut.date, g.fin.date));
      dernier.current = g.fin.date;
    };
    const abandonner = (): void => {
      const g = glisse.current;
      if (g?.minuteur != null) window.clearTimeout(g.minuteur);
      glisse.current = null;
      setEtendue(null);
    };
    /*
     * Une fois le glissé armé, le doigt ne fait plus défiler la page. Il faut
     * un écouteur NON passif, et React n'en pose pas pour `touchmove`. Il ne
     * retient rien tant qu'aucun appui long n'a armé le geste.
     */
    const retenirLeDefilement = (e: TouchEvent): void => {
      if (glisse.current?.doigt === true && glisse.current.arme) e.preventDefault();
    };
    const grille = conteneur.current;
    document.addEventListener('pointerup', terminer);
    document.addEventListener('pointercancel', abandonner);
    grille?.addEventListener('touchmove', retenirLeDefilement, { passive: false });
    return () => {
      document.removeEventListener('pointerup', terminer);
      document.removeEventListener('pointercancel', abandonner);
      grille?.removeEventListener('touchmove', retenirLeDefilement);
      abandonner();
    };
  }, []);

  /** Les jours que le geste en cours va choisir : l'aperçu ne promet que ceux-là. */
  const apercu = useMemo(
    () => (etendue === null ? null : new Set<string>(joursDeLaPlage(jours, etendue.a, etendue.b).dates)),
    [etendue, jours]
  );

  const proprietes = {
    ref: conteneur,
    onPointerDown(e: PointerEvent<HTMLDivElement>): void {
      ignorerClicDepuis.current = 0;
      if (e.shiftKey || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const c = lireCase(e.target);
      if (c === null) return;
      const doigt = e.pointerType === 'touch';
      const g: Glisse = { debut: c, fin: c, doigt, arme: !doigt, x0: e.clientX, y0: e.clientY, minuteur: null };
      if (doigt) {
        g.minuteur = window.setTimeout(() => {
          g.arme = true;
          g.minuteur = null;
          setEtendue({ a: c.date, b: c.date });
        }, APPUI_LONG);
      }
      glisse.current = g;
    },
    onPointerMove(e: PointerEvent<HTMLDivElement>): void {
      const g = glisse.current;
      if (g === null) return;
      if (!g.arme) {
        if (Math.hypot(e.clientX - g.x0, e.clientY - g.y0) > TOLERANCE) {
          if (g.minuteur !== null) window.clearTimeout(g.minuteur);
          glisse.current = null; // le doigt défile
        }
        return;
      }
      // Le doigt reste capturé par la case où il s'est posé : c'est le point
      // sous lui, et non la cible de l'événement, qui dit où il est.
      const c = lireCase(g.doigt ? document.elementFromPoint(e.clientX, e.clientY) : e.target);
      if (c === null || c.date === g.fin.date) return;
      g.fin = c;
      setEtendue({ a: g.debut.date, b: c.date });
    },
    onClick(e: MouseEvent<HTMLDivElement>): void {
      const c = lireCase(e.target);
      if (c === null) return;
      if (ignorerClicDepuis.current !== 0 && Date.now() - ignorerClicDepuis.current < 1000) {
        ignorerClicDepuis.current = 0;
        return;
      }
      const depuis = e.shiftKey ? dernier.current : null;
      if (depuis !== null && depuis !== c.date && jours.some((j) => j.date === depuis)) {
        onPlage(joursDeLaPlage(jours, depuis, c.date));
      } else {
        onToucher(c);
      }
      dernier.current = c.date;
    },
    onContextMenu(e: MouseEvent<HTMLDivElement>): void {
      // L'appui long d'Android ouvrirait son menu par-dessus le glissé.
      if (glisse.current?.doigt === true && lireCase(e.target) !== null) e.preventDefault();
    },
    onKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
      const c = lireCase(e.target);
      if (c === null) return;
      const case_ = (date: DateISO, portee: Portee | null): HTMLElement | null =>
        conteneur.current?.querySelector<HTMLElement>(
          `[data-date="${date}"]${portee === null ? '' : `[data-portee="${portee}"]`}`
        ) ?? null;
      const pas = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as Record<string, number | undefined>)[e.key];
      if (pas !== undefined) {
        e.preventDefault();
        // Une journée coupée en deux se parcourt d'abord de haut en bas, avant
        // de passer à la semaine d'à côté — l'ordre où l'œil lit la case.
        const moitie = pas === 7 && c.portee === 'matin' ? case_(c.date, 'apresMidi')
          : pas === -7 && c.portee === 'apresMidi' ? case_(c.date, 'matin') : null;
        const date = decaler(c.date, pas);
        const voisine = moitie ?? case_(date, c.portee) ?? case_(date, null);
        if (voisine === null) return;
        voisine.focus();
        if (e.shiftKey && moitie === null) {
          ancre.current ??= c.date;
          setEtendue({ a: ancre.current, b: date });
        } else {
          ancre.current = null;
          setEtendue(null);
        }
        return;
      }
      if ((e.key === 'Enter' || e.key === ' ') && ancre.current !== null) {
        e.preventDefault();
        // L'Espace active un bouton au relâchement : ce clic-là est déjà traité.
        ignorerClicDepuis.current = Date.now();
        onPlage(joursDeLaPlage(jours, ancre.current, c.date));
        dernier.current = c.date;
        ancre.current = null;
        setEtendue(null);
        return;
      }
      if (e.key === 'Escape') {
        if (ancre.current !== null) { ancre.current = null; setEtendue(null); } else onFermer();
      }
    }
  };

  return { apercu, proprietes };
}
