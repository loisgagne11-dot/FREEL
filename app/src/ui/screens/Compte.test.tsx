/** @vitest-environment jsdom */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { VERSION_SCHEMA, faitsVides } from '../../state/schema';
import { useFaits } from '../../state/store';
import { CLE_CONFIG } from '../../infra/supabase';
import { sansInvites } from '../../test/sansInvites';
import { Compte } from './Compte';

/*
 * Le bloc « Règles d'accès » sonde le projet à l'ouverture. Ces tests décrivent
 * des échanges de connexion rangés dans l'ordre des appels à `fetch` : une
 * sonde qui s'y glisserait leur volerait leurs réponses. La sonde a ses propres
 * tests (`supabase.acces.test.ts`, `Compte.acces.test.tsx`).
 */
vi.mock('../../infra/supabase.acces', async (original) => ({
  ...(await original<typeof import('../../infra/supabase.acces')>()),
  sonderAccesAnonyme: async () => ({
    faits: { statut: 'protegee' }, legacy: { statut: 'protegee' }, historique: { statut: 'protegee' },
    le: '2026-11-08T10:00:00.000Z'
  })
}));
/*
 * La santé du projet relit aussi ses réglages (`/auth/v1/settings`) : même
 * raison, elle a ses propres tests (`supabase.verification.test.ts`,
 * `Compte.sante.test.tsx`). Ici, un projet en bonne santé.
 */
vi.mock('../../infra/supabase.verification', async (original) => ({
  ...(await original<typeof import('../../infra/supabase.verification')>()),
  verifierProjet: async () => ({
    reglages: { statut: 'ok', valeur: { inscriptionsFermees: true, confirmationAutomatique: false } },
    acces: {
      faits: { statut: 'protegee' }, legacy: { statut: 'protegee' }, historique: { statut: 'protegee' },
      le: '2026-11-08T10:00:00.000Z'
    },
    cleDeService: false,
    le: '2026-11-08T10:00:00.000Z'
  })
}));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

beforeEach(() => {
  vi.unstubAllGlobals();
  // L'étape du guide vit dans le stockage de l'onglet : un test ne la lègue pas au suivant.
  window.sessionStorage.clear();
  useFaits.setState({ faits: faitsVides() });
  useFaits.getState().initialiser(null);
  useFaits.setState({ faits: faitsVides() });
});

function stockage(initial: Record<string, string> = {}) {
  const contenu = { ...initial };
  return {
    contenu,
    getItem: (c: string) => (c in contenu ? contenu[c] as string : null),
    setItem: (c: string, v: string) => { contenu[c] = v; },
    removeItem: (c: string) => { delete contenu[c]; }
  };
}

const CONFIGURE = () => stockage({
  [CLE_CONFIG]: JSON.stringify({ url: 'https://exemple.test', cleAnon: 'cle' })
});

/**
 * Enchaîne des réponses HTTP, dans l'ordre des appels.
 *
 * La dernière vaut pour tous les appels suivants : un test qui décrit trois
 * échanges n'a pas à énumérer ceux que l'écran fait pour se rafraîchir.
 */
function reponses(...corps: { corps: unknown; statut?: number }[]) {
  const appel = vi.fn();
  corps.forEach((c) => {
    appel.mockResolvedValueOnce({
      ok: (c.statut ?? 200) < 300,
      status: c.statut ?? 200,
      text: async () => JSON.stringify(c.corps)
    });
  });
  appel.mockResolvedValue({ ok: true, status: 200, text: async () => '[]' });
  vi.stubGlobal('fetch', sansInvites(appel));
  return appel;
}

const SESSION_OK = {
  corps: {
    access_token: 'jeton', refresh_token: 'refresh', expires_in: 3600,
    user: { id: 'user-1', email: 'demo@exemple.test' }
  }
};

/** Le compte ne contient encore rien pour cette version. */
const COMPTE_VIDE = { corps: [] };

/** Une ligne de la table de cette version. */
const ligneDistante = (version: number, faits: unknown = { version: VERSION_SCHEMA }) => ({
  corps: [{ version, schema: VERSION_SCHEMA, faits, maj_le: '2026-08-10T08:00:00Z' }]
});

const BUNDLE_LEGACY = {
  corps: [{
    updated_at: '2026-08-01T10:00:00Z',
    company: { nom: 'Démo', typeActivite: 'BNC' },
    missions: [{
      id: 'M1', client: 'ClientA', description: 'Mission', tjm: 400,
      factures: [{ id: 'F1', numero: '2026-001', ht: 4000, dateEnvoi: '2026-06-30' }]
    }],
    clients: [{ id: 'C1', nom: 'ClientA' }],
    treasury: { soldeInitial: 5000 },
    ir_config: {}
  }]
};

/** Les gestes rares sont repliés sous leur nom : on ouvre, puis on touche. */
async function ouvrirRepli(titre: RegExp): Promise<void> {
  const bouton = await screen.findByRole('button', { name: titre });
  if (bouton.getAttribute('aria-expanded') !== 'true') fireEvent.click(bouton);
}

/** « Ton compte » arrive à la demande : on l'attend avant d'y taper. */
async function seConnecter() {
  const utilisateur = userEvent.setup();
  await utilisateur.type(await screen.findByLabelText('Courriel'), 'demo@exemple.test');
  await utilisateur.type(screen.getByLabelText('Mot de passe'), 'motdepasse');
  await utilisateur.click(screen.getByRole('button', { name: 'Me connecter' }));
  return utilisateur;
}

/**
 * Les appels qui modifient des DONNÉES côté serveur.
 *
 * Les échanges d'authentification (`/auth/v1/...`) sont des POST eux aussi,
 * mais ils n'écrivent aucune donnée du compte : les compter fausserait chaque
 * assertion sur ce qui a été enregistré.
 */
function ecritures(appel: ReturnType<typeof vi.fn>) {
  return (appel.mock.calls as [string, RequestInit | undefined][])
    .map(([url, o]) => ({ url, methode: String(o?.method ?? 'GET').toUpperCase() }))
    .filter((a) => a.methode !== 'GET' && !a.url.includes('/auth/v1/'));
}

describe('configuration du compte', () => {
  // L'adresse d'un projet désigne le compte de quelqu'un : elle n'a rien à
  // faire dans le dépôt, elle se saisit — mais plus d'emblée : l'écran
  // commence par le pourquoi et deux portes (maquette, état 1).
  it('sans projet relié, dit le pourquoi et ouvre deux portes, sans champ technique', () => {
    render(<Compte stockage={stockage()} />);
    expect(screen.getByRole('heading', { name: 'Tes données sont sur cet appareil' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Me guider pas à pas' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'J’ai déjà un projet Supabase' })).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByLabelText(/Mot de passe/)).toBeNull();
  });

  /*
   * La saisie de l'adresse et de la clé, leur vérification et leur
   * enregistrement sont testés avec le guide (`Compte.parcours.test.tsx`) :
   * « Enregistrer » est devenu « Vérifier », qui n'enregistre qu'un projet
   * joint avec une clé acceptée.
   */

  // Une adresse enregistrée par erreur ne se corrigeait plus : l'écran ne
  // montrait que courriel et mot de passe (21/11).
  it('dit le projet relié et permet d’en changer', async () => {
    const local = CONFIGURE();
    render(<Compte stockage={local} />);
    expect(await screen.findByText('exemple.test')).toBeTruthy();

    await ouvrirRepli(/^Santé du projet/);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Changer de projet' }));

    expect(local.contenu[CLE_CONFIG]).toBeUndefined();
    expect(await screen.findByRole('textbox', { name: /Adresse du projet/ })).toBeTruthy();
  });
});

describe('connexion', () => {
  it('affiche l’adresse connectée après authentification', async () => {
    reponses(SESSION_OK, COMPTE_VIDE);
    render(<Compte stockage={CONFIGURE()} />);
    await seConnecter();
    expect(await screen.findByText('demo@exemple.test')).toBeTruthy();
  });

  it('dit ce qui ne va pas plutôt que « une erreur est survenue »', async () => {
    reponses({ corps: { error_description: 'Invalid login credentials' }, statut: 400 });
    render(<Compte stockage={CONFIGURE()} />);
    await seConnecter();
    expect((await screen.findByRole('alert')).textContent).toMatch(/mot de passe incorrect/i);
  });

  // Sans reprise de session, il faudrait se reconnecter à chaque ouverture.
  it('reprend une session encore valable au chargement', async () => {
    reponses(COMPTE_VIDE);
    const local = CONFIGURE();
    local.contenu['freel.session.supabase.v1'] = JSON.stringify({
      jeton: 'j', jetonRafraichissement: 'r', expireLe: Date.now() + 3_600_000,
      utilisateurId: 'user-1', email: 'repris@exemple.test'
    });
    render(<Compte stockage={local} />);

    expect(await screen.findByText('repris@exemple.test')).toBeTruthy();
    // La reprise va aussi lire l'état du compte : on attend que ce second
    // rendu ait eu lieu, sinon il surviendrait hors du test et le rendrait
    // instable pour celui qui suit.
    await ouvrirRepli(/^Dans un sens précis/);
    expect(await screen.findByRole('button', { name: 'Enregistrer cet appareil sur le compte' })).toBeTruthy();
  });
});

describe('envoi sur le compte', () => {
  it('enregistre les faits de l’appareil sur un compte encore vide', async () => {
    const appel = reponses(SESSION_OK, COMPTE_VIDE, ligneDistante(1));
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Dans un sens précis/);
    await utilisateur.click(await screen.findByRole('button', { name: 'Enregistrer cet appareil sur le compte' }));

    expect((await screen.findByRole('status')).textContent).toMatch(/enregistrées sur le compte/i);
    const envoi = ecritures(appel).at(-1);
    expect(envoi?.methode).toBe('POST');
    expect(envoi?.url).toContain('freel_faits');
  });

  // Le verrou : l'envoi porte la version lue, et c'est le serveur qui vérifie.
  it('conditionne l’envoi à la version lue', async () => {
    const appel = reponses(SESSION_OK, ligneDistante(3), ligneDistante(4));
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Dans un sens précis/);
    await utilisateur.click(await screen.findByRole('button', { name: 'Enregistrer cet appareil sur le compte' }));

    const envoi = ecritures(appel).at(-1);
    expect(envoi?.methode).toBe('PATCH');
    expect(envoi?.url).toContain('version=eq.3');
  });

  /**
   * Tant qu'on ignore ce que contient le compte, on n'écrit pas dessus.
   * Envoyer « au cas où » recouvrirait des données sans que rien ne l'annonce.
   */
  it('interdit l’envoi tant que l’état du compte est inconnu', async () => {
    reponses(SESSION_OK, { corps: { message: 'boom' }, statut: 500 });
    render(<Compte stockage={CONFIGURE()} />);
    await seConnecter();

    await ouvrirRepli(/^Dans un sens précis/);
    const bouton = await screen.findByRole('button', { name: 'Enregistrer cet appareil sur le compte' });
    expect((bouton as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/L’envoi reste indisponible/)).toBeTruthy();
  });
});

/**
 * Le piège le plus naturel de tout l'écran.
 *
 * On installe l'application sur un appareil neuf, elle ne contient rien, et
 * « enregistrer sur le compte » est le bouton qui semble le plus utile — il
 * effacerait tout. Le compteur de version ne protège pas de cela : la version
 * distante est bien celle qu'on a lue, l'écriture est parfaitement légitime
 * pour le serveur. Seule une personne peut trancher sur l'intention.
 */
describe('envoi d’un appareil vide', () => {
  const COMPTE_PLEIN = ligneDistante(3, {
    version: VERSION_SCHEMA,
    recettes: [{ id: 'r1' }, { id: 'r2' }],
    clients: [{ id: 'c1' }]
  });

  it('n’écrase pas un compte plein sans confirmation', async () => {
    const appel = reponses(SESSION_OK, COMPTE_PLEIN);
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Dans un sens précis/);
    await utilisateur.click(
      await screen.findByRole('button', { name: 'Enregistrer cet appareil sur le compte' })
    );

    expect(await screen.findByText(/aucune donnée/i)).toBeTruthy();
    // Rien n'est parti : la confirmation vient AVANT l'écriture, pas après.
    expect(ecritures(appel)).toEqual([]);
  });

  // Dire ce qu'on efface, et pas seulement qu'on efface quelque chose.
  it('chiffre ce que l’envoi ferait disparaître', async () => {
    reponses(SESSION_OK, COMPTE_PLEIN);
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Dans un sens précis/);
    await utilisateur.click(
      await screen.findByRole('button', { name: 'Enregistrer cet appareil sur le compte' })
    );

    expect((await screen.findByText(/2 recettes/)).textContent).toMatch(/1 client\b/);
  });

  it('laisse revenir en arrière sans rien envoyer', async () => {
    const appel = reponses(SESSION_OK, COMPTE_PLEIN);
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Dans un sens précis/);
    await utilisateur.click(
      await screen.findByRole('button', { name: 'Enregistrer cet appareil sur le compte' })
    );
    await utilisateur.click(await screen.findByRole('button', { name: 'Revenir en arrière' }));

    expect(ecritures(appel)).toEqual([]);
    await ouvrirRepli(/^Dans un sens précis/);
    expect(
      await screen.findByRole('button', { name: 'Enregistrer cet appareil sur le compte' })
    ).toBeTruthy();
  });

  // L'effacement délibéré reste possible : le garde-fou informe, il n'interdit pas.
  it('envoie quand même si l’utilisateur confirme', async () => {
    const appel = reponses(SESSION_OK, COMPTE_PLEIN, ligneDistante(4));
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Dans un sens précis/);
    await utilisateur.click(
      await screen.findByRole('button', { name: 'Enregistrer cet appareil sur le compte' })
    );
    await utilisateur.click(
      await screen.findByRole('button', { name: /Effacer quand même/ })
    );

    expect(ecritures(appel).at(-1)?.url).toContain('version=eq.3');
  });

  /**
   * Le contrôle est étroit à dessein. Un appareil qui contient quelque chose
   * envoie sans confirmation, même vers un compte plus fourni : une règle
   * « refuser si le compte a plus de lignes » se déclencherait à chaque
   * suppression volontaire, et une confirmation qu'on voit tout le temps ne
   * se lit plus.
   */
  it('ne demande rien quand l’appareil contient des données', async () => {
    const appel = reponses(SESSION_OK, COMPTE_PLEIN, ligneDistante(4));
    useFaits.setState({
      faits: { ...faitsVides(), clients: [{ id: 'c9', nom: 'Client de démo' }] as never }
    });
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    // Deux côtés différents : les deux sens sont déjà ouverts, rien à déplier.
    await utilisateur.click(
      await screen.findByRole('button', { name: 'Enregistrer cet appareil sur le compte' })
    );

    expect((await screen.findByRole('status')).textContent).toMatch(/enregistrées sur le compte/i);
    expect(ecritures(appel).at(-1)?.methode).toBe('PATCH');
  });
});

/**
 * LE SECOND DANGER, QUI N'ÉTAIT PAS COUVERT.
 *
 * Un appareil rempli du jeu de démonstration n'est PAS vide : le garde-fou
 * précédent le laissait donc passer sans rien demander. Charger la
 * démonstration pour regarder, puis « enregistrer sur le compte », écrasait des
 * données réelles par des factures fictives — en silence, et sans que le
 * compteur de version y voie quoi que ce soit d'anormal.
 */
describe('envoi d’un appareil rempli de la démonstration', () => {
  const COMPTE_PLEIN = ligneDistante(3, {
    version: VERSION_SCHEMA,
    recettes: [{ id: 'r1' }, { id: 'r2' }],
    clients: [{ id: 'c1' }]
  });

  /** L'identité que le jeu de démonstration porte, telle qu'il est livré. */
  const poserLaDemonstration = (): void => {
    const base = faitsVides();
    useFaits.setState({
      faits: {
        ...base,
        entreprise: {
          ...base.entreprise,
          nom: 'Atelier de démonstration',
          siret: '000 000 000 00000'
        },
        clients: [{ id: 'c9', nom: 'Studio Lumen' }] as never
      }
    });
  };

  it('n’écrase pas un compte plein sans confirmation', async () => {
    const appel = reponses(SESSION_OK, COMPTE_PLEIN);
    poserLaDemonstration();
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Dans un sens précis/);
    await utilisateur.click(
      await screen.findByRole('button', { name: 'Enregistrer cet appareil sur le compte' })
    );

    expect(await screen.findByText(/jeu de démonstration/i)).toBeTruthy();
    // Rien n'est parti : la confirmation vient AVANT l'écriture.
    expect(ecritures(appel)).toEqual([]);
  });

  /**
   * LE DANGER SE NOMME. L'écran est plein de factures — rien n'y ressemble à
   * une perte de données, et « cet appareil est vide » n'expliquerait rien.
   */
  it('dit que ces factures sont fictives, et ce que l’envoi remplacerait', async () => {
    reponses(SESSION_OK, COMPTE_PLEIN);
    poserLaDemonstration();
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Dans un sens précis/);
    await utilisateur.click(
      await screen.findByRole('button', { name: 'Enregistrer cet appareil sur le compte' })
    );

    // Le libellé est dans un `<strong>` : c'est le PARAGRAPHE qu'on veut lire,
    // pas le mot en gras qui n'en porte qu'une moitié.
    const marqueur = await screen.findByText(/jeu de démonstration/i);
    const avertissement = marqueur.closest('p') as HTMLElement;
    expect(avertissement.textContent).toMatch(/fictifs/);
    expect(avertissement.textContent).toMatch(/2 recettes/);
  });

  /** Le garde-fou informe, il n'interdit pas : le remplacement reste possible. */
  it('envoie quand même si l’utilisateur confirme', async () => {
    const appel = reponses(SESSION_OK, COMPTE_PLEIN, ligneDistante(4));
    poserLaDemonstration();
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Dans un sens précis/);
    await utilisateur.click(
      await screen.findByRole('button', { name: 'Enregistrer cet appareil sur le compte' })
    );
    await utilisateur.click(
      await screen.findByRole('button', { name: /Remplacer quand même/ })
    );

    expect(ecritures(appel).at(-1)?.url).toContain('version=eq.3');
  });

  /**
   * QUI RENOMME SON ENTREPRISE SORT DE LA RECONNAISSANCE, et c'est voulu : à
   * ce moment-là il s'est approprié le dossier. La confirmation qu'on voit
   * pour rien est celle qu'on cesse de lire.
   */
  it('ne demande plus rien une fois l’entreprise renommée', async () => {
    const appel = reponses(SESSION_OK, COMPTE_PLEIN, ligneDistante(4));
    const base = faitsVides();
    useFaits.setState({
      faits: {
        ...base,
        entreprise: { ...base.entreprise, nom: 'Mon activité', siret: '000 000 000 00000' },
        clients: [{ id: 'c9', nom: 'Studio Lumen' }] as never
      }
    });
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await utilisateur.click(
      await screen.findByRole('button', { name: 'Enregistrer cet appareil sur le compte' })
    );

    expect((await screen.findByRole('status')).textContent).toMatch(/enregistrées sur le compte/i);
    expect(ecritures(appel).at(-1)?.methode).toBe('PATCH');
  });
});

describe('conflit d’écriture', () => {
  /**
   * Zéro ligne modifiée : le compte a bougé. L'écran doit s'arrêter et
   * montrer les deux côtés, pas réessayer — réessayer écraserait justement ce
   * qu'il fallait préserver.
   */
  it('s’arrête et montre les deux états quand le compte a bougé', async () => {
    reponses(
      SESSION_OK,
      ligneDistante(3),
      { corps: [] },                                              // le PATCH ne touche rien
      ligneDistante(9, { version: VERSION_SCHEMA, recettes: [{ id: 'r1' }, { id: 'r2' }] })
    );
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Dans un sens précis/);
    await utilisateur.click(await screen.findByRole('button', { name: 'Enregistrer cet appareil sur le compte' }));

    expect(await screen.findByText(/Rien n’a été enregistré/)).toBeTruthy();
    expect(screen.getByText('Le compte').nextSibling?.textContent).toMatch(/2 recette/);
    expect(screen.getByRole('button', { name: /Écraser le compte/ })).toBeTruthy();
  });

  it('laisse abandonner l’envoi sans rien modifier', async () => {
    const appel = reponses(SESSION_OK, ligneDistante(3), { corps: [] }, ligneDistante(9));
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Dans un sens précis/);
    await utilisateur.click(await screen.findByRole('button', { name: 'Enregistrer cet appareil sur le compte' }));
    const avant = ecritures(appel).length;
    await utilisateur.click(await screen.findByRole('button', { name: 'Abandonner l’envoi' }));

    expect((await screen.findByRole('status')).textContent).toMatch(/Rien n’a été modifié/);
    expect(ecritures(appel)).toHaveLength(avant);
  });

  // Le choix d'écraser existe, mais il est explicite et porte la version
  // relue : un « réessayer » qui ignore la version serait le bug d'origine.
  it('réenvoie sur la version relue quand l’utilisateur choisit d’écraser', async () => {
    const appel = reponses(
      SESSION_OK, ligneDistante(3), { corps: [] }, ligneDistante(9), ligneDistante(10)
    );
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Dans un sens précis/);
    await utilisateur.click(await screen.findByRole('button', { name: 'Enregistrer cet appareil sur le compte' }));
    await utilisateur.click(await screen.findByRole('button', { name: /Écraser le compte/ }));

    expect(ecritures(appel).at(-1)?.url).toContain('version=eq.9');
  });
});

/**
 * UN APPAREIL EN RETARD N'ÉCRASE PAS UN COMPTE PLUS RÉCENT.
 *
 * Si la garde sautait, un appareil resté sur une ancienne version lirait un
 * compte écrit par une plus récente, n'en comprendrait rien — et l'envoi
 * partirait quand même, le serveur l'acceptant puisque le compteur de version
 * est le bon. Le travail fait sur la version récente serait remplacé.
 */
describe('envoi vers un compte plus récent', () => {
  const futur = { version: VERSION_SCHEMA + 1, recettes: [] };

  it('désactive l’envoi et dit pourquoi', async () => {
    const appel = reponses(SESSION_OK, ligneDistante(3, futur));
    useFaits.setState({
      faits: { ...faitsVides(), clients: [{ id: 'c9', nom: 'Client de démo' }] as never }
    });
    render(<Compte stockage={CONFIGURE()} />);
    await seConnecter();

    await ouvrirRepli(/^Dans un sens précis/);
    const bouton = await screen.findByRole('button', { name: 'Enregistrer cet appareil sur le compte' });
    expect((bouton as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/version plus récente/).textContent).toMatch(/mets d’abord/);
    expect(ecritures(appel)).toHaveLength(0);
  });

  // Le conflit relit le compte : s'il a été réécrit entre-temps par une
  // version plus récente, « écraser » retomberait dans le même cas.
  it('interdit d’écraser quand le conflit révèle un compte plus récent', async () => {
    reponses(SESSION_OK, ligneDistante(3), { corps: [] }, ligneDistante(9, futur));
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Dans un sens précis/);
    await utilisateur.click(await screen.findByRole('button', { name: 'Enregistrer cet appareil sur le compte' }));

    const ecraser = await screen.findByRole('button', { name: /Écraser le compte/ });
    expect((ecraser as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('récupération depuis le compte', () => {
  it('montre ce qui serait chargé avant de remplacer quoi que ce soit', async () => {
    const faits = {
      version: VERSION_SCHEMA,
      recettes: [{ id: 'r1' }, { id: 'r2' }],
      clients: [{ id: 'c1' }]
    };
    reponses(SESSION_OK, ligneDistante(3, faits), ligneDistante(3, faits));
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Dans un sens précis/);
    await utilisateur.click(
      await screen.findByRole('button', { name: 'Charger le compte sur cet appareil' })
    );

    expect(await screen.findByText(/remplaceront/)).toBeTruthy();
    expect(screen.getByText('Recettes').nextSibling?.textContent).toBe('2');
    // Rien n'a bougé tant que rien n'est confirmé.
    expect(useFaits.getState().faits.recettes).toHaveLength(0);
  });

  it('remplace les faits à la confirmation', async () => {
    const faits = {
      version: VERSION_SCHEMA,
      recettes: [{ id: 'r1', montant: 4000 }],
      entreprise: { nom: 'Entreprise de démo' },
      soldeInitial: 5000
    };
    reponses(SESSION_OK, ligneDistante(3, faits), ligneDistante(3, faits));
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Dans un sens précis/);
    await utilisateur.click(
      await screen.findByRole('button', { name: 'Charger le compte sur cet appareil' })
    );
    await utilisateur.click(
      await screen.findByRole('button', { name: /Remplacer les données de cet appareil/ })
    );

    const etat = useFaits.getState().faits;
    expect(etat.recettes).toHaveLength(1);
    expect(etat.entreprise.nom).toBe('Entreprise de démo');
    expect(etat.soldeInitial).toBe(5000);
    // Les champs absents du bloc distant sont comblés, pas laissés indéfinis.
    expect(etat.mouvementsBancaires).toEqual([]);
  });

  /**
   * Une version ancienne qui charge un bloc récent en ignorerait les champs
   * inconnus, puis les effacerait au premier renvoi. Elle refuse.
   */
  it('refuse un bloc écrit par une version plus récente', async () => {
    const futur = { version: VERSION_SCHEMA + 1, recettes: [] };
    reponses(SESSION_OK, ligneDistante(3, futur), ligneDistante(3, futur));
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Dans un sens précis/);
    await utilisateur.click(
      await screen.findByRole('button', { name: 'Charger le compte sur cet appareil' })
    );

    expect((await screen.findByRole('alert')).textContent).toMatch(/plus récente/i);
    expect(screen.queryByText(/remplaceront/)).toBeNull();
  });

  // Un compte neuf n'est pas une erreur.
  it('dit qu’un compte est vide sans crier à l’erreur', async () => {
    reponses(SESSION_OK, COMPTE_VIDE, COMPTE_VIDE);
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Dans un sens précis/);
    await utilisateur.click(
      await screen.findByRole('button', { name: 'Charger le compte sur cet appareil' })
    );
    expect((await screen.findByRole('status')).textContent).toMatch(/aucune donnée/i);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('cohabitation avec l’ancienne application', () => {
  it('reprend les données de l’ancienne application sur demande', async () => {
    reponses(SESSION_OK, COMPTE_VIDE, BUNDLE_LEGACY);
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Plus rarement/);
    await utilisateur.click(
      await screen.findByRole('button', { name: /Reprendre les données de l’ancienne application/ })
    );
    await utilisateur.click(
      await screen.findByRole('button', { name: /Remplacer les données de cet appareil/ })
    );

    const faits = useFaits.getState().faits;
    expect(faits.entreprise.nom).toBe('Démo');
    expect(faits.recettes).toHaveLength(1);
    expect(faits.soldeInitial).toBe(5000);
  });

  /**
   * L'invariant de la cohabitation. L'écran écrit désormais — mais jamais
   * dans `user_data`, sinon un essai de cette version pourrait abîmer les
   * données dont l'ancienne se sert encore.
   */
  it('n’écrit jamais dans la table de l’ancienne application', async () => {
    const appel = reponses(
      SESSION_OK, COMPTE_VIDE, BUNDLE_LEGACY, ligneDistante(1)
    );
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Plus rarement/);
    await utilisateur.click(
      await screen.findByRole('button', { name: /Reprendre les données de l’ancienne application/ })
    );
    await utilisateur.click(
      await screen.findByRole('button', { name: /Remplacer les données de cet appareil/ })
    );
    await ouvrirRepli(/^Dans un sens précis/);
    await utilisateur.click(await screen.findByRole('button', { name: 'Enregistrer cet appareil sur le compte' }));

    const versLegacy = ecritures(appel).filter((e) => e.url.includes('user_data'));
    expect(versLegacy).toEqual([]);
  });
});

/**
 * LE DROIT À L'EFFACEMENT, DEPUIS L'APPLICATION.
 *
 * « Repartir de zéro » ne vidait que ce navigateur. L'effacement du compte se
 * confirme, se fait copie par copie, et se PROUVE en relisant : un serveur
 * sans règle de suppression répond « succès » sans rien effacer.
 */
describe('effacer mes données du compte', () => {
  it('efface la copie de cette version, après confirmation, et dit ce que la relecture constate', async () => {
    const appel = reponses(SESSION_OK, ligneDistante(3), ligneDistante(3), COMPTE_VIDE, COMPTE_VIDE);
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Plus rarement/);
    await utilisateur.click(await screen.findByRole('button', { name: 'Effacer la copie de cette version' }));
    expect(ecritures(appel)).toEqual([]);
    expect(screen.getByRole('group', { name: /états précédents, seront effacés, puis relus pour le prouver/ })).toBeTruthy();
    await utilisateur.click(screen.getByRole('button', { name: 'Effacer du compte' }));

    await screen.findByText(/Données de cette version et états précédents effacés du compte\. Relu après coup/);
    // La copie, PUIS ses états précédents : vingt copies laissées sur le
    // serveur feraient de l'effacement un mensonge.
    const effacements = ecritures(appel);
    expect(effacements.map((e) => e.methode)).toEqual(['DELETE', 'DELETE']);
    expect(effacements[0]?.url).toContain('freel_faits?user_id=eq.user-1');
    expect(effacements[1]?.url).toContain('freel_faits_historique?user_id=eq.user-1');
  });

  it('ne dit pas « effacé » quand la ligne est toujours là : la règle de suppression manque', async () => {
    reponses(SESSION_OK, ligneDistante(3), { corps: [] }, ligneDistante(3), ligneDistante(3));
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Plus rarement/);
    await utilisateur.click(await screen.findByRole('button', { name: 'Effacer la copie de cette version' }));
    await utilisateur.click(screen.getByRole('button', { name: 'Effacer du compte' }));

    expect((await screen.findByRole('alert')).textContent).toMatch(/Rien n’a été effacé.*docs\/supabase\.sql/s);
    expect(screen.queryByText(/effacées du compte/)).toBeNull();
  });

  it('efface les données de l’ancienne application dans SA table, et seulement sur demande', async () => {
    const appel = reponses(SESSION_OK, COMPTE_VIDE, BUNDLE_LEGACY, COMPTE_VIDE);
    render(<Compte stockage={CONFIGURE()} />);
    const utilisateur = await seConnecter();

    await ouvrirRepli(/^Plus rarement/);
    await utilisateur.click(await screen.findByRole('button', { name: 'Effacer les données de l’ancienne application' }));
    expect(screen.getByRole('group', { name: /Fais d’abord la reprise/ })).toBeTruthy();
    await utilisateur.click(screen.getByRole('button', { name: 'Effacer du compte' }));

    await screen.findByText(/Données de l’ancienne application effacées du compte/);
    expect(ecritures(appel).map((e) => e.url)).toEqual([expect.stringContaining('user_data?user_id=eq.user-1')]);
  });

  it('dit que l’identifiant de connexion reste, et où il se supprime', async () => {
    reponses(SESSION_OK, COMPTE_VIDE);
    render(<Compte stockage={CONFIGURE()} />);
    await seConnecter();
    await ouvrirRepli(/^Plus rarement/);
    await screen.findByText('Effacer mes données du compte');
    const notes = screen.getAllByRole('note').map((n) => n.textContent).join(' ');
    expect(notes).toMatch(/identifiant de connexion reste.*«\s*Supprimer mon compte\s*»/);
  });
});

/**
 * UNE COUPURE RÉSEAU NE DÉCONNECTE PAS.
 *
 * La session expirée se renouvelle au chargement ; l'écran l'effaçait sur TOUT
 * échec du renouvellement. Une coupure de wifi ou une panne passagère du
 * serveur obligeait à se reconnecter pour rien. Seul un refus (400, 401)
 * périme la session.
 */
describe('le renouvellement de session', () => {
  const sessionExpiree = () => JSON.stringify({
    jeton: 'j', jetonRafraichissement: 'r', expireLe: Date.now() - 1000,
    utilisateurId: 'user-1', email: 'demo@exemple.test'
  });

  it('garde la session quand le serveur est seulement indisponible', async () => {
    const appel = reponses({ corps: { message: 'indisponible' }, statut: 503 });
    const local = CONFIGURE();
    local.contenu['freel.session.supabase.v1'] = sessionExpiree();
    render(<Compte stockage={local} />);
    await vi.waitFor(() => expect(appel).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(local.contenu['freel.session.supabase.v1']).toBeDefined();
  });

  it('efface la session quand le serveur la refuse', async () => {
    reponses({ corps: { message: 'jeton invalide' }, statut: 401 });
    const local = CONFIGURE();
    local.contenu['freel.session.supabase.v1'] = sessionExpiree();
    render(<Compte stockage={local} />);
    // Avant d'effacer, un refus laisse 1,5 s à un autre onglet pour écrire la
    // session qu'il vient de renouveler (`reprendreSession`) : l'effacement
    // arrive donc après ce délai, pas avant.
    await vi.waitFor(
      () => expect(local.contenu['freel.session.supabase.v1']).toBeUndefined(),
      { timeout: 3000 }
    );
  });
});

/*
 * « Une adresse en clair est refusée avant d'être enregistrée » vit désormais
 * avec l'étape 3 du guide (`Compte.parcours.test.tsx`).
 */
