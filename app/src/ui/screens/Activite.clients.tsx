import { useEffect, useRef, useState } from 'react';
import type { VueClient, VueClients } from '../../state/selecteurs.clients';
import { Montant } from '../components/Montant';
import { Vide } from '../components/Vide';
import { eur, initiales } from '../format';
import { useTelephone } from '../useTelephone';
import { AnneeDesClients, ResumeDeLAnnee } from './Activite.clients.annee';
import { FicheClient } from './Activite.clients.fiche';
import { Chevron } from './Activite.clients.pieces';
import { type EtatDit, combien, enPart, etatsDuClient } from './Activite.clients.lecture';
import boutons from './Activite.module.css';
import styles from './Activite.clients.module.css';

/**
 * L'onglet Clients : la liste, et la fiche de celui qu'on regarde.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE LISTE ET UNE FICHE, PLUS DEUX CARTES
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le carnet et les « délais observés » montraient les mêmes clients deux fois,
 * l'un sans ce qu'ils doivent, l'autre sans leur adresse : pour savoir s'il
 * fallait relancer quelqu'un, on lisait les deux et on faisait le lien de tête.
 *
 * La page s'ouvre sur l'année, tous clients réunis (propriétaire, 28/12) : elle
 * s'ouvrait sur le premier client, et pour lire l'année il fallait additionner
 * les fiches. Le total de la liste est la ligne qui y ramène.
 *
 * Au bureau, la liste reste à côté de la fiche. Au téléphone la fiche prend la
 * place de la liste, et c'est l'ADRESSE qui dit laquelle des deux est
 * ouverte : le bouton « retour » du téléphone ramène à la liste, au lieu de
 * quitter l'écran.
 */
export function OngletClients({ vue, annee, cle, onChoisir, onOuvrirClient }: {
  readonly vue: VueClients;
  readonly annee: number;
  /** Le client que l'adresse désigne ; `''` quand elle n'en désigne pas. */
  readonly cle: string;
  readonly onChoisir: (cle: string) => void;
  /** Ouvre le formulaire : une fiche à modifier, ou une nouvelle, son nom proposé. */
  readonly onOuvrirClient: (id: string | null, nomPropose?: string) => void;
}) {
  const telephone = useTelephone();
  const tous = [...vue.actifs, ...vue.autres];
  const designe = tous.find((v) => v.cle === cle);
  // Une adresse périmée ne casse rien : elle ouvre l'année.

  /* Au téléphone, la liste et la fiche se remplacent : sans déplacer le focus,
     il retomberait en haut du document, et la lecture d'écran avec. */
  const conteneur = useRef<HTMLDivElement>(null);
  const precedente = useRef(designe?.cle);
  const actuelle = designe?.cle;
  useEffect(() => {
    const avant = precedente.current;
    precedente.current = actuelle;
    if (avant === actuelle) return;
    if (!telephone) {
      /* Entre 761 et 1180 px la fiche passe SOUS la liste : sans défiler, le
         clic paraissait sans effet. */
      const f = conteneur.current?.querySelector('[data-fiche]');
      if (f && f.getBoundingClientRect().top > window.innerHeight * 0.6) f.scrollIntoView?.({ block: 'start' });
      return;
    }
    const cible = actuelle !== undefined
      ? conteneur.current?.querySelector<HTMLElement>('h2')
      : [...(conteneur.current?.querySelectorAll<HTMLElement>('[data-cle]') ?? [])].find((e) => e.dataset['cle'] === avant);
    cible?.focus();
    // Absent de jsdom.
    cible?.scrollIntoView?.({ block: actuelle !== undefined ? 'center' : 'nearest' });
  }, [actuelle, telephone]);

  if (tous.length === 0) {
    return (
      <section className={styles.carte}>
        <Vide
          message="Aucun client enregistré. Sa fiche porte l’adresse et le délai de paiement que tes factures impriment, et le numéro de TVA que demande la déclaration européenne."
          action={(
            <button type="button" className={boutons.actionPrincipale} onClick={() => onOuvrirClient(null)}>
              Ajouter un client
            </button>
          )}
        />
      </section>
    );
  }

  const annuelle = <AnneeDesClients vue={vue} annee={annee} telephone={telephone} />;
  if (telephone) {
    return (
      <div ref={conteneur} className={styles.deux}>
        {designe === undefined ? (
          <>
            <Liste vue={vue} annee={annee} choisie="" telephone onChoisir={onChoisir} onAjouter={() => onOuvrirClient(null)} />
            {annuelle}
          </>
        ) : (
          <FicheClient key={designe.cle} vue={designe} annee={annee} aujourdhui={vue.aujourdhui} telephone
            onRetour={() => onChoisir('')} onOuvrirClient={onOuvrirClient} />
        )}
      </div>
    );
  }
  return (
    <div ref={conteneur} className={styles.deux}>
      <Liste vue={vue} annee={annee} choisie={designe?.cle ?? ''} telephone={false}
        onChoisir={onChoisir} onAjouter={() => onOuvrirClient(null)} />
      {designe === undefined ? annuelle : (
        <FicheClient key={designe.cle} vue={designe} annee={annee} aujourdhui={vue.aujourdhui} telephone={false}
          onRetour={() => onChoisir('')} onOuvrirClient={onOuvrirClient} />
      )}
    </div>
  );
}

function Liste({ vue, annee, choisie, telephone, onChoisir, onAjouter }: {
  readonly vue: VueClients;
  readonly annee: number;
  /** `''` : l'année, tous clients réunis. */
  readonly choisie: string;
  readonly telephone: boolean;
  readonly onChoisir: (cle: string) => void;
  readonly onAjouter: () => void;
}) {
  const [deplies, setDeplies] = useState(false);
  // Le client affiché n'est jamais caché dans un pli.
  const ouverts = deplies || vue.autres.some((v) => v.cle === choisie);
  const ligne = (v: VueClient) => (
    <LigneClient key={v.cle} vue={v} vueClients={vue} choisi={v.cle === choisie} onChoisir={onChoisir} />
  );
  const total = (
    <>
      Encaissé en {annee}
      <strong><Montant>{eur(vue.encaisse)}</Montant> <small>HT</small></strong>
      <b>Tous tes clients</b>
    </>
  );
  return (
    <section className={styles.carte} aria-label="Tes clients">
      <div className={styles.total}>
        {telephone ? <p>{total}</p> : (
          <button type="button" className={`${styles.annee} ${choisie === '' ? styles.choisi : ''}`}
            aria-current={choisie === '' || undefined} onClick={() => onChoisir('')}>{total}</button>
        )}
        {telephone && (
          <button type="button" className={styles.rond} aria-label="Ajouter un client" onClick={onAjouter}>+</button>
        )}
      </div>
      {telephone && <ResumeDeLAnnee annee={annee} />}
      <ul className={styles.liste}>{vue.actifs.map(ligne)}</ul>
      {vue.avantFreel !== 0 && (
        <p className={styles.avantFreel}><span>Encaissé avant FREEL</span><Montant>{eur(vue.avantFreel)}</Montant></p>
      )}
      {vue.autres.length > 0 && (
        <>
          <button type="button" className={styles.pli} aria-expanded={ouverts} onClick={() => setDeplies(!ouverts)}>
            <span>Rien reçu en {annee}</span>
            <span>{combien(vue.autres.length, 'client')}</span>
            <Chevron ouvert={ouverts} />
          </button>
          {ouverts && <ul className={styles.liste}>{vue.autres.map(ligne)}</ul>}
        </>
      )}
    </section>
  );
}

function LigneClient({ vue, vueClients, choisi, onChoisir }: {
  readonly vue: VueClient;
  readonly vueClients: VueClients;
  readonly choisi: boolean;
  readonly onChoisir: (cle: string) => void;
}) {
  return (
    <li>
      <button type="button" data-cle={vue.cle} className={`${styles.client} ${choisi ? styles.choisi : ''}`}
        aria-current={choisi || undefined} onClick={() => onChoisir(vue.cle)}>
        <span className={styles.pastille} aria-hidden="true">{initiales(vue.nom)}</span>
        <span className={styles.corps}>
          <span className={styles.entete}>
            <span>{vue.nom}</span>
            {vue.encaisse !== 0 && <Montant>{eur(vue.encaisse)}</Montant>}
          </span>
          {vue.part !== null && vue.part > 0 && (
            <span className={styles.part}>
              <span className={styles.piste} aria-hidden="true">
                <span style={{ width: `${vue.part * 100}%` }} />
              </span>
              <span>{enPart(vue.part)}</span>
            </span>
          )}
          {etatsDuClient(vue, vueClients.aujourdhui).map((e) => <Etat key={e.texte} etat={e} />)}
        </span>
      </button>
    </li>
  );
}

function Etat({ etat }: { readonly etat: EtatDit }) {
  return (
    <span className={`${styles.etat} ${styles[etat.ton]}`}>
      {etat.montant !== undefined && <><Montant>{eur(etat.montant)}</Montant> </>}{etat.texte}
    </span>
  );
}
