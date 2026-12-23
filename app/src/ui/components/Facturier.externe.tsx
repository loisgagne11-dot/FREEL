import { useState } from 'react';
import { type EtatDesLignes, type LigneDuFacturier, facturesARattacher } from '../../state/selecteurs.lignes';
import { rattacherAuMois } from '../../state/ecritures.recettes';
import { cleDuNom } from '../../domain/calculs/lignesFacturation';
import { dateCourte, eur, formaterJours, moisLong } from '../format';
import { CarteAFacturer, LigneAFacturer } from './Facturier.aFacturer';
import { Info } from './Info';
import { useToast } from './Toasts';
import styles from './Facturier.parties.module.css';

/** Combien de mois à émettre se montrent d'emblée : au-delà, un oubli ancien noierait le mois qu'on vient émettre. */
const DABORD = 3;

/**
 * « À facturer » quand les factures s'émettent dans un autre logiciel : les
 * lignes que FREEL tire du planning et qui attendent la leur.
 *
 * « Les lignes sont générées par FREEL et attendent que je leur donne des
 * statuts d'avancement et le PDF de la facture envoyée » (28/11). Aucun bouton
 * ne recopie une facture sans ligne : la recette orpheline qu'il créait n'était
 * rattachée à rien, et c'est par elle que des mois facturés ont paru à
 * facturer. Une fois émise, la facture rejoint les trois parties, comme une
 * facture de FREEL (lot 95).
 *
 * Chargé à la demande : avec FREEL, personne ne le télécharge.
 */
export function LignesAFacturer(
  { etat, onEmettre }: { readonly etat: EtatDesLignes; readonly onEmettre: (l: LigneDuFacturier) => void }
) {
  const signaler = useToast();
  const [toutes, setToutes] = useState(false);
  const lignes = etat.lignes.filter((l) => l.statut === 'a_emettre');
  const visibles = toutes ? lignes : lignes.slice(0, DABORD);

  return (
    <CarteAFacturer seul={lignes.length === 1} info={(
      <Info libelle="D’où viennent ces lignes, et ce qui les couvre">
        Une ligne par mois travaillé, par mission et par client facturé&nbsp;: FREEL la tire
        du <strong>planning</strong>. Elle attend la facture émise dans ton
        logiciel. Une facture la couvre quand elle est de ce mois et au nom du
        client facturé, d’un client final ou de celui que désigne une plage.
      </Info>
    )}>
      {lignes.length === 0 && <li className={styles.duRien}>Tous les mois travaillés ont leur facture.</li>}
      {visibles.map((l) => {
        // Le client final se dit à côté du payeur : c'est lui qu'on a en tête.
        const chez = l.entites.filter((e) => e !== '' && cleDuNom(e) !== cleDuNom(l.payeur));
        return (
          <LigneAFacturer key={l.cle} montant={eur(l.montant)} nom={l.nom}
            precision={`${l.payeur}${chez.length > 0 ? `, chez ${chez.join(', ')}` : ''}, ${formaterJours(l.jours)} j`}
            /* La facture est peut-être déjà au livre, sans mois dit :
               l'enregistrer de nouveau en ferait un doublon. On la désigne. */
            detail={facturesARattacher(etat, l).map((r) => (
              <button key={r.id} type="button" className={styles.autre}
                onClick={() => {
                  const motif = rattacherAuMois(r.id, l.mois);
                  signaler(motif ?? `La facture ${r.numero || 'sans numéro'} couvre désormais ${moisLong(l.mois)}.`);
                }}>
                C’est la {r.numero || 'facture sans numéro'}, émise le {dateCourte(r.emiseLe)}
              </button>
            ))}>
            <button type="button" className={styles.geste} aria-label={`Émise : ${l.nom}, ${l.payeur}`} onClick={() => onEmettre(l)}>
              Émise
            </button>
          </LigneAFacturer>
        );
      })}
      {lignes.length > DABORD && (
        <li className={styles.duRien}>
          <button type="button" className={styles.autre} aria-expanded={toutes} onClick={() => setToutes((t) => !t)}>
            {toutes ? 'Voir moins' : `Voir les ${lignes.length} mois à facturer`}
          </button>
        </li>
      )}
    </CarteAFacturer>
  );
}
