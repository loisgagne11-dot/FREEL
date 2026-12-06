import { useMemo } from 'react';
import { useFaits } from '../../state/store';
import { dateDuJour } from '../../state/selecteurs';
import { prerempliDuComparateurReel } from '../../state/selecteurs.comparateurReel';
import { anneesOuvertesAuReel, comparerMicroEtReel } from '../../domain/calculs/comparateurReel';
import { euros } from '../../domain/types';
import { JaugeFrais } from '../components/JaugeFrais';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import styles from './Achats.poidsFrais.module.css';

const pctRond = (r: number): string => `${Math.round(r * 100)} %`;

/**
 * Le poids des frais de l'exercice, sur Achats (lot 43 bis, F8 — planche
 * `docs/design/direction/achats-poids-frais.html`, option B validée le 6/12).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI L'ÉQUILIBRE, ET PAS LES 34 % SEULS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « Frais : 10 % des recettes, l'abattement est de 34 % » se lit « le micro
 * gagne de loin ». C'est faux : au réel, les cotisations se calculent sur le
 * bénéfice et l'impôt aussi, si bien que le basculement arrive bien avant
 * 34 % (13 % sur la démonstration du lot 43). La bande reprend donc le point
 * d'équilibre du comparateur — un seul calcul, `comparerMicroEtReel`, avec
 * le même prérempli — et renvoie vers lui.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * TOUJOURS SUR L'EXERCICE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Elle ignore la période choisie au-dessus : un poids de frais sur un mois ne
 * veut rien dire (un ordinateur acheté en juin ferait 80 % du mois). Son
 * étiquette nomme l'année, pour que personne ne la lise comme le mois.
 */
export function PoidsDesFrais() {
  const faits = useFaits((e) => e.faits);
  // L'année que le comparateur ouvre par défaut : le lien mène aux mêmes chiffres.
  const aujourdHui = dateDuJour();
  const annee = anneesOuvertesAuReel(aujourdHui)[0] ?? Number(aujourdHui.slice(0, 4));
  const lecture = useMemo(() => {
    const p = prerempliDuComparateurReel(faits, annee);
    if (p.recettes <= 0) return null;
    const r = comparerMicroEtReel({ ...p.contexte, recettes: p.recettes, frais: p.frais, cfe: p.cfe ?? euros(0) });
    return { recettes: p.recettes, frais: p.frais, comparaison: r.statut === 'refuse' ? null : r.valeur };
  }, [faits, annee]); // même prérempli, même CFE par défaut (0) que le comparateur : un seul équilibre

  if (lecture === null) {
    return (
      <section className={styles.bande} aria-label="Poids de tes frais">
        <p className={styles.phrase}>
          Pas encore de recettes encaissées en {annee}&nbsp;: le poids de tes frais se lira dès la première.
        </p>
      </section>
    );
  }

  const { recettes, frais, comparaison } = lecture;
  const equilibre = comparaison?.fraisDEquilibre ?? null;
  return (
    <section className={styles.bande} aria-label="Poids de tes frais">
      <JaugeFrais libelle={`Poids de tes frais · exercice ${annee}`} recettes={recettes} frais={frais} equilibre={equilibre} />
      <div className={styles.texte}>
        <p className={styles.phrase}>
          Tes frais&nbsp;: <strong><Montant>{eur(frais)}</Montant></strong>, {pctRond(frais / recettes)} de tes recettes.{' '}
          {comparaison === null
            ? <>Le point où le réel l’emporte dépend de tes cotisations et de ton impôt&nbsp;: le comparateur le calcule.</>
            : equilibre === null
              ? <>Le réel ne l’emporterait pas, même avec des frais égaux aux recettes.</>
              : frais > equilibre
                ? <>Au-delà de <strong><Montant>{eur(equilibre)}</Montant></strong>, le réel l’emporte&nbsp;: compare les deux régimes.</>
                : <>Le réel ne l’emporterait qu’<strong>au-delà de <Montant>{eur(equilibre)}</Montant></strong> — pas à 34&nbsp;%&nbsp;: il change aussi tes cotisations.</>}
        </p>
        <a className={styles.lien} href="#/simulateurs">Comparer micro et réel →</a>
      </div>
    </section>
  );
}
