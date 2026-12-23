import { useEffect, useId, useState } from 'react';
import type { ConfigSupabase, Session } from '../../infra/supabase';
import { type Invite, type IssueGeste, inviter, lireInvites, retirerInvitation } from '../../infra/supabase.comptes';
import { adresseDeRetour } from '../../infra/supabase.inscription';
import { Info } from '../components/Info';
import { Statut } from '../components/Statut';
import { nombreDe } from '../pluriel';
import styles from './Compte.module.css';

/** « 22/12 », au jour de l'appareil. */
function jour(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Le message que le propriétaire envoie lui-même. L'application ne l'envoie
 * pas : sans service d'envoi réglé, Supabase n'écrit qu'aux membres du projet,
 * et une invitation qui n'arrive jamais ne se voit pas.
 */
export function messageDInvitation(adresse: string): string {
  return 'Je t’invite à essayer FREEL, l’application qui tient ta micro-entreprise : '
    + 'factures, TVA, cotisations, et ce que tu peux te verser.\n\n'
    + `Ouvre ${adresse}, choisis « Créer mon compte », et prends l’adresse courriel `
    + 'où tu reçois ce message : c’est elle que j’ai invitée. FREEL te guide ensuite.';
}

/**
 * « Invités » (lot 122, planche `direction/invitations.html`) : la carte
 * n'existe que chez le propriétaire du projet — le serveur le dit, pas l'écran.
 */
export function Invites({ config, session }: { readonly config: ConfigSupabase; readonly session: Session }) {
  const id = useId();
  const [invites, setInvites] = useState<readonly Invite[] | null>(null);
  const [courriel, setCourriel] = useState('');
  const [enCours, setEnCours] = useState(false);
  const [bilan, setBilan] = useState<{ readonly echec: boolean; readonly texte: string } | null>(null);

  async function relire(): Promise<void> {
    const r = await lireInvites(config, session);
    if (r.statut === 'ok') setInvites(r.valeur);
    else setBilan({ echec: true, texte: r.motif });
  }

  useEffect(() => {
    let vivant = true;
    // Un premier échec se tait : chez un invité, il parlerait d'une carte
    // qu'il ne voit pas et qui n'est pas pour lui.
    void lireInvites(config, session).then((r) => { if (vivant && r.statut === 'ok') setInvites(r.valeur); });
    return () => { vivant = false; };
  }, [config, session]);

  if (invites === null) return null;

  /** Le geste, puis la relecture : la liste affichée est celle du serveur. */
  async function faire(geste: () => Promise<IssueGeste>, fait: string): Promise<boolean> {
    setEnCours(true);
    setBilan(null);
    const r = await geste();
    if (r.statut === 'ok') setBilan({ echec: false, texte: fait });
    else setBilan({ echec: true, texte: r.motif });
    await relire();
    setEnCours(false);
    return r.statut === 'ok';
  }

  async function ajouter(): Promise<void> {
    const adresse = courriel.trim();
    if (await faire(() => inviter(config, session, adresse), `${adresse} peut créer son compte. Envoie-lui le message.`)) {
      setCourriel('');
    }
  }

  function copier(): void {
    const texte = messageDInvitation(adresseDeRetour());
    navigator.clipboard.writeText(texte).then(
      () => setBilan({ echec: false, texte: 'Message copié : colle-le dans un courriel ou un SMS.' }),
      () => setBilan({ echec: true, texte: 'Copie impossible ici : ton navigateur la refuse.' })
    );
  }

  const inscrits = invites.filter((i) => i.confirmeLe !== null).length;

  return (
    <section className={styles.carte} aria-labelledby={`${id}-titre`}>
      <div className={styles.enTete}>
        <h3 id={`${id}-titre`} className={styles.titreCarte}>
          Invités
          <Info libelle="Ce que fait une invitation">
            Seules les adresses de cette liste peuvent créer un compte&nbsp;; toi seul la vois.
            FREEL n’envoie rien&nbsp;: tu copies le message et tu l’envoies. Chacun ne voit que
            son propre dossier, mais tu administres la base&nbsp;: dis à tes invités que tu
            pourrais techniquement lire le leur.
          </Info>
        </h3>
        {invites.length > 0 && (
          <span className={styles.consequence}>{nombreDe(inscrits, 'inscrit')} sur {invites.length}</span>
        )}
      </div>
      <form className={styles.formulaire} onSubmit={(e) => { e.preventDefault(); void ajouter(); }}>
        <p className={styles.champ}>
          <label htmlFor={`${id}-courriel`}>Courriel de ton ami</label>
          <input id={`${id}-courriel`} type="email" autoComplete="off" required
            value={courriel} onChange={(e) => setCourriel(e.target.value)} />
        </p>
        <button type="submit" className={`${styles.actionPrincipale} ${styles.actionVerte} ${styles.pleineLargeur}`} disabled={enCours}>
          Inviter
        </button>
      </form>
      {bilan !== null && (
        <p role={bilan.echec ? 'alert' : 'status'} className={bilan.echec ? styles.echec : styles.succes}>{bilan.texte}</p>
      )}
      {invites.length > 0 && (
        <>
          <ul className={styles.invites} aria-label="Adresses invitées">
            {invites.map((i) => (
              <li key={i.courriel}>
                <span>
                  {i.courriel}
                  <small>
                    {i.confirmeLe !== null ? `Compte créé le ${jour(i.confirmeLe)}`
                      : i.creeLe !== null ? `Compte créé le ${jour(i.creeLe)}, courriel pas encore confirmé`
                        : `Invité le ${jour(i.inviteLe)}`}
                  </small>
                </span>
                {i.confirmeLe !== null ? <Statut libelle="Inscrit" ton="ok" />
                  : i.creeLe !== null ? <Statut libelle="À confirmer" ton="attente" />
                    : (
                      <button type="button" className={styles.lien} disabled={enCours} aria-label={`Retirer ${i.courriel}`}
                        onClick={() => void faire(
                          () => retirerInvitation(config, session, i.courriel),
                          `${i.courriel} ne peut plus créer de compte.`
                        )}>
                        Retirer
                      </button>
                    )}
              </li>
            ))}
          </ul>
          <button type="button" className={`${styles.actionPrincipale} ${styles.pleineLargeur}`} onClick={copier}>
            Copier le message d’invitation
          </button>
        </>
      )}
    </section>
  );
}
