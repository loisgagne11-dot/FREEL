import type { Euros, Mois } from '../domain/types';
import { euros } from '../domain/types';
import type { MoisDeTresorerie, PartDuMois } from './selecteurs.tresorerie';

/**
 * Ce qui entre et ce qui sort, par nature, et la balance du mois — la carte de
 * l'Analyse (planche `analyse-trois-sections.html`, onglet « Ce que tu te
 * verses »). Rien n'est recalculé : les mois viennent de `tresorerieDeLAnnee`,
 * la même lecture que la Trésorerie.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LA BALANCE COMPTE TON VERSEMENT, PAS LES LIGNES À CLASSER
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Elle répond à « le compte a-t-il monté ou baissé » : ce que tu te verses en
 * sort, la TVA encaissée y entre. Une ligne du relevé pas encore classée reste
 * dehors : on ignore si elle double une échéance déjà comptée (en-tête de
 * `solde.ts`). La compter ferait une balance fausse du double le jour où c'est
 * le prélèvement URSSAF ; l'écran la dessine à part et la nomme.
 */

export interface Natures {
  /** Tout ce qui est entré, TVA comprise : ce n'est pas le chiffre d'affaires. */
  readonly entrees: Euros;
  /** La part de TVA des entrées ; le reste est le CA encaissé, hors taxes. */
  readonly tvaRecue: Euros;
  /** Cotisations et CFP : un seul prélèvement de l'URSSAF. */
  readonly urssaf: Euros;
  readonly tva: Euros;
  /** Acomptes payés du compte, et la part d'impôt comprise dans tes virements. */
  readonly impot: Euros;
  /** Dépenses payées, CFE et autres débits nommés du relevé. */
  readonly achats: Euros;
  /** Ce que tu t'es versé, sans la part d'impôt. */
  readonly versement: Euros;
  readonly sorties: Euros;
}

export interface FluxDuMois {
  readonly mois: Mois;
  /** Ce qui est arrivé : un mois clos en entier, le mois courant à ce jour. */
  readonly arrive: Natures | null;
  readonly attendu: Natures | null;
  /** Entrées moins sorties de ce qui est arrivé ; `null` pour un mois à venir. */
  readonly balance: Euros | null;
  readonly aClasser: { readonly nombre: number; readonly montant: Euros };
}

function natures(p: PartDuMois): Natures {
  const de = (...n: readonly string[]): number => p.charges
    .filter((c) => n.includes(c.nature)).reduce((t, c) => t + c.montant, 0);
  return {
    entrees: p.entrees,
    tvaRecue: p.tvaRecue,
    urssaf: euros(de('urssaf', 'cfp')),
    tva: euros(de('tva')),
    impot: euros(de('impot') + p.impotMisDeCote),
    achats: euros(p.depenses + de('cfe') + p.autresSorties),
    versement: p.pourToi,
    // Le total du sélecteur d'origine, pas la somme des cinq : une nature
    // ajoutée demain et oubliée ici se verrait au test, pas dans la balance.
    sorties: euros(p.chargesActivite + p.pourToi)
  };
}

const RIEN = { nombre: 0, montant: euros(0) } as const;

export function fluxParNature(mois: readonly MoisDeTresorerie[]): readonly FluxDuMois[] {
  return mois.map((m) => {
    const arrive = m.arrive === null ? null : natures(m.arrive);
    return {
      mois: m.mois,
      arrive,
      attendu: m.attendu === null ? null : natures(m.attendu),
      balance: arrive === null ? null : euros(arrive.entrees - arrive.sorties),
      aClasser: m.arrive?.aClasser ?? RIEN
    };
  });
}

/** Les mois d'un même exercice additionnés : depuis la création, vingt-quatre barres ne se liraient plus. */
export function fluxParExercice(flux: readonly FluxDuMois[]): readonly FluxDuMois[] {
  const somme = (a: Natures | null, b: Natures | null): Natures | null => {
    if (a === null) return b;
    if (b === null) return a;
    return Object.fromEntries((Object.keys(a) as (keyof Natures)[])
      .map((k) => [k, euros(a[k] + b[k])])) as unknown as Natures;
  };
  const parAn = new Map<string, FluxDuMois>();
  for (const f of flux) {
    const an = f.mois.slice(0, 4);
    const x = parAn.get(an);
    parAn.set(an, x === undefined ? { ...f, mois: `${an}-01` as Mois } : {
      mois: x.mois,
      arrive: somme(x.arrive, f.arrive),
      attendu: somme(x.attendu, f.attendu),
      balance: x.balance === null ? f.balance : f.balance === null ? x.balance : euros(x.balance + f.balance),
      aClasser: { nombre: x.aClasser.nombre + f.aClasser.nombre, montant: euros(x.aClasser.montant + f.aClasser.montant) }
    });
  }
  return [...parAn.values()];
}

/**
 * La balance cumulée depuis le premier mois. Un mois à venir n'en a pas, et la
 * courbe s'arrête là : la prolonger à plat dirait « rien ne bougera ».
 */
export function balanceCumulee(flux: readonly FluxDuMois[]): readonly (Euros | null)[] {
  let total = 0;
  return flux.map((f) => {
    if (f.balance === null) return null;
    total += f.balance;
    return euros(total);
  });
}
