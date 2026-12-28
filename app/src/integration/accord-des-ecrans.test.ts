import { describe, expect, it } from 'vitest';
import type { DateISO, Resolution } from '../domain/types';
import { facturesAEncaisser } from '../state/selecteurs.aEncaisser';
import { bilanDe, dansLaListe } from '../domain/calculs/partiesDesFactures';
import { periodeCourante } from '../domain/calculs/periode';
import { etatDesFactures } from '../state/selecteurs.factures';
import { suivisDesPaiements } from '../state/selecteurs.ecartsPaiement';
import { beneficeNetDeLAnnee, beneficeNetProjete, realiseEtEncaisse } from '../state/selecteurs.analyse';
import { etatDuCarnet } from '../state/selecteurs.carnet';
import { vueClients } from '../state/selecteurs.clients';
import { resteASortir } from '../state/selecteurs.dette';
import { moisConnus } from '../state/selecteurs.moisParMois';
import { etatPilote } from '../state/selecteurs.pilote';
import { caDeLAnnee } from '../state/selecteurs.pipeline';
import { revenuDeLAnnee } from '../state/selecteurs.simulateurs';
import { synthese } from '../state/selecteurs.synthese';
import { syntheseBanque } from '../state/selecteurs.synthese.banque';
import { plafondDeLAnnee } from '../state/selecteurs.tresorerie';
import { isoDe, jeuAu, le } from '../test/jeu-d-essai';
import { compositionAToi } from '../ui/partsDuCompte';

/**
 * UN MÊME NOM, UN MÊME MONTANT, SUR TOUTES LES PAGES ET À TOUTE DATE.
 *
 * `verifier-fonctions-cles` relit les écrans au 15 décembre seulement. Deux
 * calculs d'une même notion peuvent s'accorder ce jour-là et pas en juin : le
 * bénéfice de la Trésorerie différait de l'Analyse de la CFE, de l'avis à son
 * paiement, et décembre ne pouvait pas le montrer.
 */
const valeur = <T,>(r: Resolution<T>): T => {
  if (r.statut === 'refuse') throw new Error(r.motif);
  return r.valeur;
};
const memes = (lus: Readonly<Record<string, number>>, ecart = 1): void => {
  const v = Object.values(lus);
  expect(Math.max(...v) - Math.min(...v), JSON.stringify(lus)).toBeLessThanOrEqual(ecart);
};
const DATES = [le(2026, 5, 15), le(2026, 6, 28), le(2026, 8, 3), le(2026, 10, 15), le(2026, 11, 30), le(2026, 12, 15), le(2027, 1, 5)];

describe.each(DATES.map((d) => ({ jour: isoDe(d) as string, d })))('les pages s’accordent, au $jour', ({ d }) => {
  const f = jeuAu(isoDe(d) as DateISO);
  const annee = d.getFullYear();
  const s = synthese(f, d);
  const b = syntheseBanque(f, d);
  const pilote = etatPilote(f, undefined, d).tresorerie;

  it('à toi, et provisionné', () => {
    memes({ pilote: pilote.dispo, tresorerie: moisConnus(f, annee, d).at(-1)?.aToi ?? NaN, synthese: s.disponible, banque: b.comptes.disponible });
    memes({ pilote: pilote.provisions, dette: resteASortir(f, d).total, synthese: s.dues });
  });

  it('chiffre d’affaires encaissé, et projeté au 31 décembre', () => {
    const p = valeur(plafondDeLAnnee(f, d));
    memes({ pilote: p.encaisse, analyse: valeur(beneficeNetProjete(f, d)).encaisse, synthese: s.caADate });
    // Une seule source : le CA de l'année, encaissé, attendu, projeté (28/12).
    const ca = caDeLAnnee(f, annee, d);
    memes({ source: ca.encaisse, pilote: p.encaisse, analyse: realiseEtEncaisse(f, d).encaisseADate, simulateur: revenuDeLAnnee(f, annee, {}, d).caEncaisse });
    memes({ source: ca.projete, compte: ca.encaisse + ca.attendu });
    memes({ pilote: p.projete, synthese: s.projeteSeuils, simulateur: revenuDeLAnnee(f, annee, {}, d).ca ?? 0 });
  });

  it('bénéfice de l’année, et ce qui reste à encaisser', () => {
    const analyse = valeur(beneficeNetDeLAnnee(f, annee, d)).composition.benefice;
    const lignes = compositionAToi(moisConnus(f, annee, d), annee, analyse);
    // Une ligne à zéro ne s'écrit pas : le 5 janvier, rien n'est encore gagné.
    memes({ analyse, tresorerie: lignes.find((l) => l.nom.startsWith('Bénéfice après impôt'))?.montant ?? 0 });
    memes({ aToi: pilote.dispo, sesLignes: lignes.reduce((t, l) => t + l.montant, 0) });
    const c = vueClients(f, annee, d);
    memes({
      factures: facturesAEncaisser(f, isoDe(d)).reduce((t, x) => t + x.recette.montant, 0),
      clients: [...c.actifs, ...c.autres].reduce((t, x) => t + x.du, 0),
      synthese: s.creances.reduce((t, x) => t + x.montant, 0)
    });
  });

  /* « Dans Factures, le payé est différent de l'Analyse » (23/12) : l'un comptait
     à l'émission, l'autre au paiement. La même année ne donne qu'un encaissé. */
  it('l’encaissé et l’à encaisser de Factures', () => {
    const p = periodeCourante('annee', d);
    const { encaisse, aEncaisser } = bilanDe(etatDesFactures(f, d).factures.filter((x) => dansLaListe(x, p)));
    memes({ factures: encaisse.total, analyse: valeur(beneficeNetDeLAnnee(f, annee, d)).composition.encaisse }, 0.01);
    memes({ factures: aEncaisser.total, synthese: s.creances.reduce((t, x) => t + x.montant, 0) });
  });

  /* L'alerte d'écarts compare le prélèvement à l'encaissé du trimestre : compté
     autrement qu'à la page Factures, elle accuserait l'URSSAF à tort. */
  it('l’encaissé de chaque trimestre, à l’alerte d’écarts et à Factures', () => {
    const periodes = suivisDesPaiements(f, d).filter((x) => x.charge === 'urssaf').flatMap((x) => x.periodes);
    expect(periodes.length).toBeGreaterThan(0);
    for (const x of periodes) {
      const [an, t] = x.id.split('-T').map(Number) as [number, number];
      const p = periodeCourante('trimestre', new Date(an, t * 3 - 2, 15));
      const { encaisse } = bilanDe(etatDesFactures(f, d).factures.filter((y) => dansLaListe(y, p)));
      memes({ ecarts: x.encaisse, factures: encaisse.total }, 0.01);
    }
  });

  it('carnet de commandes', () => {
    const { jours, euros } = etatDuCarnet(f, d).carnet;
    expect(jours).toBeGreaterThan(0);
    for (const p of [s.planning, b.planning]) expect(p).toMatchObject({ jours, montant: euros });
  });
});
