/**
 * Client Supabase — authentification et lecture des données du compte.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI UN CLIENT ÉCRIT À LA MAIN
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `@supabase/supabase-js` pèse environ 120 Ko une fois compressé — plus de la
 * moitié du budget « bibliothèques » du projet, pour un usage qui se réduit à
 * quatre appels HTTP. L'ancienne application chargeait la bibliothèque depuis
 * un CDN, avec la double conséquence d'un blocage au premier rendu et d'une
 * dépendance à un tiers pour ouvrir l'application.
 *
 * L'API REST de Supabase est directement utilisable : PostgREST pour les
 * données, GoTrue pour l'authentification. Ce module s'en tient là.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUI N'EST PAS DANS CE FICHIER, ET POURQUOI
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Ni URL de projet, ni clé. La clé « anon » est publique par conception — la
 * protection vient des règles RLS, pas de son secret — mais l'adresse d'un
 * projet n'a rien à faire dans un dépôt public : elle désigne le compte de
 * quelqu'un. Elle vient donc soit d'une variable de build, soit d'une saisie
 * de l'utilisateur, conservée sur son poste.
 *
 * Le mot de passe n'est jamais conservé : seuls les jetons le sont, et ils
 * expirent.
 */

/*
 * La session — forme, clé, lecture, validité — vit dans `session.ts`, pour que
 * la barre du haut puisse dire si le compte est relié sans embarquer tout ce
 * client dans le paquet d'entrée. Réexportée ici : rien ne change pour les
 * appelants.
 */
export {
  CLE_SESSION, type Session, type StockageLocal,
  ecrireSession, lireSession, sessionValide
} from './session';
import { type Session, type StockageLocal, ecrireSession, lireSession, sessionValide } from './session';

/** Où se connecter. Ni l'un ni l'autre n'est écrit dans le code. */
export interface ConfigSupabase {
  readonly url: string;
  readonly cleAnon: string;
}

export type Resultat<T> =
  | { readonly statut: 'ok'; readonly valeur: T }
  | {
    readonly statut: 'erreur';
    readonly motif: string;
    /**
     * Code HTTP, absent quand aucune réponse n'est parvenue.
     *
     * Le message ne suffit pas à décider : un 409 sur l'écriture signifie
     * « la ligne existe déjà », ce qui n'est pas une panne mais un conflit à
     * traiter. Distinguer les deux sur le texte du message serait fragile.
     */
    readonly code?: number;
    /**
     * Le code d'erreur de GoTrue (`error_code` : `weak_password`,
     * `signup_disabled`…), quand la réponse en porte un de forme sage.
     *
     * Le corps d'une réponse est HOSTILE : son texte est choisi par le serveur,
     * ou par quiconque se fait passer pour lui à cette adresse. On en lit un
     * code, qu'on compare à une liste connue pour choisir NOTRE phrase — jamais
     * un texte qu'on afficherait tel quel.
     */
    readonly codeErreur?: string;
    /**
     * Aucune réponse : `reseau` (rien n'a répondu), `delai` (trop lent).
     *
     * La vérification d'un projet ne dit pas la même chose des deux : une
     * adresse qui ne répond pas est mal saisie ; un projet qui tarde est
     * peut-être en pause. Comparer le texte du motif serait fragile.
     */
    readonly panne?: 'reseau' | 'delai';
  };

/**
 * Délai maximal d'une requête.
 *
 * Sans lui, un serveur qui accepte la connexion et ne répond jamais laisse le
 * bouton « Se connecter » tourner indéfiniment : l'utilisateur ne sait pas
 * s'il doit attendre ou recommencer.
 */
export const DELAI_MAX_MS = 15_000;

/**
 * Pourquoi une adresse de projet est refusée, ou `null` si elle est acceptable.
 *
 * Seul `https:` passe, sans exception pour `localhost` : le code n'en a jamais
 * toléré, et la clé et le jeton partent dans chaque requête. Sur du `http:`
 * ils circuleraient en clair, et une adresse saisie à la main (ou collée depuis
 * un message) est exactement l'endroit où une faute passe inaperçue.
 */
export function motifUrlRefusee(url: string): string | null {
  let analysee: URL;
  try { analysee = new URL(url); } catch { return 'Adresse du projet invalide.'; }
  if (analysee.protocol !== 'https:') {
    return 'L’adresse du projet doit commencer par https:// : ta clé et ta session '
      + 'ne doivent pas circuler en clair.';
  }
  return null;
}

/**
 * L'adresse d'un projet ramenée à son origine : `https://<projet>.supabase.co`.
 *
 * Tout appel ajoute lui-même son chemin (`/rest/v1/…`, `/auth/v1/…`) : une
 * adresse qui en porte déjà un les double. Le tableau de bord de Supabase
 * montre aussi l'adresse de l'API REST, `…supabase.co/rest/v1/` — collée
 * telle quelle le 21/11, elle a fait demander `/rest/v1/rest/v1/freel_faits` et
 * `/rest/v1/auth/v1/token` : 404 partout, « table absente » sur les trois
 * tables d'un projet pourtant préparé, connexion impossible, et aucun champ
 * pour corriger. Ramenée à l'origine, l'adresse collée avec ou sans chemin
 * fonctionne, et une configuration déjà enregistrée ainsi se répare à la
 * lecture, sans rien ressaisir.
 */
export function adresseDuProjet(url: string): string {
  try { return new URL(url.trim()).origin; } catch { return url.trim(); }
}

/**
 * La réponse est-elle un REFUS d'authentification ?
 *
 * C'est le seul cas où la session locale doit être effacée : 400 (jeton de
 * renouvellement révoqué ou invalide) ou 401. Une erreur réseau, un 5xx ou un
 * délai dépassé n'ont rien dit sur la validité de la session — l'effacer
 * déconnecterait l'utilisateur à chaque coupure de wifi, et lui ferait
 * ressaisir son mot de passe pour une panne qui n'était pas la sienne.
 */
export function estRefusDAuthentification(r: Resultat<unknown>): boolean {
  return r.statut === 'erreur' && (r.code === 400 || r.code === 401);
}

/** Clé de conservation de la configuration de connexion. */
export const CLE_CONFIG = 'freel.config.supabase.v1' as const;

/**
 * La configuration de build, si elle existe.
 *
 * Permet de déployer une instance déjà reliée sans que l'adresse traverse le
 * dépôt : elle est injectée à la compilation.
 */
export function configDeBuild(): ConfigSupabase | null {
  const url = import.meta.env['VITE_SUPABASE_URL'];
  const cle = import.meta.env['VITE_SUPABASE_ANON_KEY'];
  return typeof url === 'string' && url !== '' && typeof cle === 'string' && cle !== ''
    && motifUrlRefusee(url) === null
    ? { url: adresseDuProjet(url), cleAnon: cle.trim() }
    : null;
}

/* ── Appels ────────────────────────────────────────────────────────────── */

/** Exportée pour `supabase.memoire.ts` : un second client HTTP dirait les erreurs autrement. */
export async function appeler(
  config: ConfigSupabase,
  chemin: string,
  options: RequestInit & { readonly jeton?: string } = {}
): Promise<Resultat<unknown>> {
  const { jeton, ...reste } = options;
  const refus = motifUrlRefusee(config.url);
  if (refus !== null) return { statut: 'erreur', motif: refus };

  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), DELAI_MAX_MS);
  try {
    const reponse = await fetch(`${config.url}${chemin}`, {
      ...reste,
      signal: controle.signal,
      headers: {
        apikey: config.cleAnon,
        Authorization: `Bearer ${jeton ?? config.cleAnon}`,
        'Content-Type': 'application/json',
        ...(reste.headers ?? {})
      }
    });

    const texte = await reponse.text();
    // Un corps illisible (page HTML d'un 502, par exemple) ne doit pas masquer
    // le code HTTP : c'est lui qui décide si la session est à effacer.
    let corps: unknown = null;
    try { corps = texte === '' ? null : JSON.parse(texte); } catch { corps = null; }
    if (reponse.ok && texte !== '' && corps === null) {
      return { statut: 'erreur', motif: 'Réponse du serveur illisible.', code: reponse.status };
    }

    if (!reponse.ok) {
      return {
        statut: 'erreur', motif: messageDErreur(reponse.status, corps), code: reponse.status,
        ...codeErreurDe(corps)
      };
    }
    return { statut: 'ok', valeur: corps };
  } catch {
    // Une panne réseau et un refus du serveur n'appellent pas la même
    // réaction : l'un se réessaie, l'autre demande une correction.
    const delai = controle.signal.aborted;
    return {
      statut: 'erreur',
      motif: delai
        ? 'Le serveur met trop de temps à répondre. Vérifie ta connexion, puis réessaie.'
        : 'Le serveur est injoignable. Vérifie ta connexion, puis réessaie.',
      panne: delai ? 'delai' : 'reseau'
    };
  } finally {
    clearTimeout(minuteur);
  }
}

/**
 * Un message que l'utilisateur puisse comprendre.
 *
 * Les messages de GoTrue sont en anglais et techniques : « Invalid login
 * credentials » n'aide pas à savoir s'il faut corriger l'adresse ou le mot de
 * passe. On traduit les cas courants et on laisse passer le reste, plutôt que
 * d'afficher « Une erreur est survenue » qui n'apprend rien.
 */
function messageDErreur(code: number, corps: unknown): string {
  const brut = typeof corps === 'object' && corps !== null
    ? String(
      (corps as Record<string, unknown>)['error_description']
      ?? (corps as Record<string, unknown>)['msg']
      ?? (corps as Record<string, unknown>)['message']
      ?? (corps as Record<string, unknown>)['error']
      ?? ''
    )
    : '';

  if (code === 400 && /invalid login credentials/i.test(brut)) {
    return 'Adresse ou mot de passe incorrect.';
  }
  if (code === 400 && /email not confirmed/i.test(brut)) {
    // Tutoyé : `infra/` échappe à `verifier:tutoiement`, et ce « ouvrez »
    // s'affichait sur l'écran Compte, seul vouvoiement de l'application.
    return 'Adresse non confirmée : ouvre le courriel de confirmation reçu à l’inscription, '
      + 'clique le lien, puis reviens te connecter.';
  }
  if (code === 401 || code === 403) {
    return 'Accès refusé. La session a peut-être expiré : reconnecte-toi.';
  }
  if (code === 404) {
    // Le message a d'abord dit « exécutez docs/supabase.sql », et la première
    // personne à le lire a collé ce CHEMIN dans l'éditeur SQL — d'où un
    // « syntax error at or near "docs" ». Un message qui nomme un fichier sans
    // dire quoi en faire se lit comme une commande à taper.
    return 'Table introuvable côté serveur : la base n’est pas encore préparée pour '
      + 'cette version. Ouvre le fichier « docs/supabase.sql » du dépôt, copie '
      + 'son CONTENU dans l’éditeur SQL du projet Supabase, exécute-le, puis '
      + 'réessaie.';
  }
  if (code === 429) {
    return 'Trop de tentatives. Attends une minute avant de réessayer.';
  }
  // Ligne 225 : le texte du serveur, tel quel, s'affichait seul — en anglais,
  // et choisi par un tiers. Une phrase d'abord ; le texte brut, borné, ne sert
  // qu'à le signaler à qui saurait le lire.
  const detail = brut === '' ? '' : ` Détail du serveur : « ${brut.slice(0, 120)} ».`;
  return code >= 500
    ? `Le serveur ne répond pas correctement (erreur ${code}). Réessaie dans un moment.${detail}`
    : `La demande a été refusée par le serveur (erreur ${code}).${detail}`;
}

/**
 * Le `error_code` de GoTrue, s'il a la forme d'un identifiant — rien d'autre ne passe.
 *
 * Nos propres refus (`freel_non_invite`…) arrivent dans le MESSAGE : ni une
 * fonction SQL ni une règle d'inscription ne choisissent le code. Seul un
 * message qui est tout entier un de ces mots est pris ; il passe devant.
 */
function codeErreurDe(corps: unknown): { readonly codeErreur?: string } {
  const o = (typeof corps === 'object' && corps !== null ? corps : {}) as Record<string, unknown>;
  const notre = [o['msg'], o['message']].find((m) => typeof m === 'string' && /^freel_[a-z_]{1,58}$/.test(m));
  const c = notre ?? o['error_code'];
  return typeof c === 'string' && /^[a-z0-9_]{1,64}$/.test(c) ? { codeErreur: c } : {};
}

/** Exportée pour `supabase.inscription.ts` : une inscription ou un lien rendent la même session. */
export function sessionDepuis(corps: unknown): Resultat<Session> {
  const o = (corps ?? {}) as Record<string, unknown>;
  const utilisateur = (o['user'] ?? {}) as Record<string, unknown>;
  const jeton = o['access_token'];
  const id = utilisateur['id'];

  if (typeof jeton !== 'string' || typeof id !== 'string') {
    return { statut: 'erreur', motif: 'Réponse d’authentification inattendue.' };
  }

  const duree = typeof o['expires_in'] === 'number' ? o['expires_in'] : 3600;
  return {
    statut: 'ok',
    valeur: {
      jeton,
      jetonRafraichissement: typeof o['refresh_token'] === 'string' ? o['refresh_token'] : '',
      expireLe: Date.now() + duree * 1000,
      utilisateurId: id,
      email: typeof utilisateur['email'] === 'string' ? utilisateur['email'] : ''
    }
  };
}

/** Connexion par adresse et mot de passe. */
export async function seConnecter(
  config: ConfigSupabase,
  email: string,
  motDePasse: string
): Promise<Resultat<Session>> {
  const r = await appeler(config, '/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: JSON.stringify({ email, password: motDePasse })
  });
  return r.statut === 'erreur' ? r : sessionDepuis(r.valeur);
}

/**
 * Renouvelle une session avant qu'elle expire.
 *
 * Sans cela, l'application se déconnecterait au bout d'une heure au milieu
 * d'une saisie, et l'utilisateur perdrait ce qu'il était en train de faire.
 */
export async function rafraichir(
  config: ConfigSupabase,
  session: Session
): Promise<Resultat<Session>> {
  if (session.jetonRafraichissement === '') {
    return { statut: 'erreur', motif: 'Aucun jeton de renouvellement.' };
  }
  const r = await appeler(config, '/auth/v1/token?grant_type=refresh_token', {
    method: 'POST',
    body: JSON.stringify({ refresh_token: session.jetonRafraichissement })
  });
  return r.statut === 'erreur' ? r : sessionDepuis(r.valeur);
}

/**
 * Un verrou partagé par les onglets du navigateur : `travail` ne s'exécute
 * qu'une fois le précédent terminé, dans quelque onglet que ce soit.
 */
export type Verrou = <T>(nom: string, travail: () => Promise<T>) => Promise<T>;

/**
 * L'API Web Locks quand le navigateur la porte. Sans elle (navigateur ancien),
 * le travail part sans attendre : la relecture sous `reprendreSession` limite
 * alors le dégât à l'onglet qui arrive second, sans toucher à l'autre.
 */
export const verrouDuNavigateur: Verrou = (nom, travail) => {
  const verrous = typeof navigator === 'undefined' ? undefined : navigator.locks;
  // `request` rend la promesse du rappel : le type de la bibliothèque DOM
  // l'enveloppe une fois de trop.
  return verrous === undefined ? travail() : verrous.request(nom, travail) as Promise<never>;
};

const VERROU_SESSION = 'freel.session';

/**
 * La session conservée, renouvelée si elle approche de son terme ; `null` si
 * elle manque, est refusée, ou si le serveur ne répond pas.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DEUX ONGLETS SE DÉCONNECTAIENT L'UN L'AUTRE (lot 59, S9)
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Deux onglets ouverts sur une session expirée renouvelaient en même temps,
 * avec le MÊME jeton de renouvellement. Le serveur n'en accepte l'usage
 * qu'une fois : le premier recevait une session neuve et l'écrivait ; le
 * second, refusé, effaçait la session… que le premier venait d'écrire. Les
 * deux onglets étaient déconnectés, et le mot de passe à ressaisir.
 *
 * Le renouvellement passe donc sous un verrou commun aux onglets, et la
 * session est RELUE une fois le verrou obtenu : le second onglet trouve celle
 * que le premier a écrite, valide, et ne renouvelle pas. Sans verrou, un refus
 * n'efface que si la session conservée est encore celle qu'on a présentée.
 */
export async function reprendreSession(
  config: ConfigSupabase, stockage: StockageLocal, verrou: Verrou = verrouDuNavigateur,
  attenteMs: number = ATTENTE_AUTRE_ONGLET_MS, refusee: Session | null = null
): Promise<Session | null> {
  return verrou(VERROU_SESSION, async () => {
    const session = lireSession(stockage);
    if (session === null) return null;
    // `refusee` : le serveur vient de répondre 401 avec cette session, que
    // l'horloge disait encore valide (jeton révoqué, horloge de l'appareil en
    // avance). On la renouvelle quand même ; si un autre onglet l'a déjà
    // remplacée, c'est la sienne qu'on prend.
    if (sessionValide(session) && session.jeton !== refusee?.jeton) return session;
    const r = await rafraichir(config, session);
    if (r.statut === 'ok') {
      ecrireSession(stockage, r.valeur);
      return r.valeur;
    }
    // Seul un REFUS du serveur (400, 401) périme la session. Effacer sur
    // toute erreur déconnectait l'utilisateur à chaque coupure de wifi.
    if (!estRefusDAuthentification(r)) return null;
    const remplacee = await sessionRemplacee(stockage, session.jetonRafraichissement, attenteMs);
    if (remplacee !== undefined) return remplacee;
    if (lireSession(stockage)?.jetonRafraichissement === session.jetonRafraichissement) {
      ecrireSession(stockage, null);
    }
    return null;
  });
}

/**
 * Le temps laissé à l'écriture d'un autre onglet pour arriver jusqu'ici.
 *
 * Le verrou ne suffisait pas : dans Chromium, l'annonce « verrou libre » et
 * la session que l'autre onglet vient d'écrire voyagent par deux canaux
 * distincts, sans ordre garanti. Trois fois sur dix, le second onglet lisait
 * encore l'ancienne session, la renouvelait, se faisait refuser — le jeton
 * venait de servir — et l'effaçait : déconnecté (constaté par
 * `verifier:onglets`). Un refus, juste après un renouvellement ailleurs, est
 * justement le signe que la bonne session est en route.
 */
const ATTENTE_AUTRE_ONGLET_MS = 1500;
const PAS_ATTENTE_MS = 50;

/**
 * La session qu'un autre onglet a écrite à la place de celle qu'on a
 * présentée ; `null` si elle n'est plus valable ; `undefined` si rien n'est
 * venu dans le délai — la session présentée était bien la dernière.
 */
async function sessionRemplacee(
  stockage: StockageLocal, presente: string, attenteMs: number
): Promise<Session | null | undefined> {
  for (let attendu = 0; ; attendu += PAS_ATTENTE_MS) {
    const lue = lireSession(stockage);
    if (lue !== null && lue.jetonRafraichissement !== presente) return sessionValide(lue) ? lue : null;
    if (attendu >= attenteMs) return undefined;
    await new Promise((r) => setTimeout(r, PAS_ATTENTE_MS));
  }
}

/** Une session encore valable, avec une marge pour l'appel en cours. */
export async function seDeconnecter(
  config: ConfigSupabase,
  session: Session
): Promise<void> {
  // L'échec est sans conséquence : la session locale est effacée de toute
  // façon, et le jeton expirera de lui-même.
  await appeler(config, '/auth/v1/logout', { method: 'POST', jeton: session.jeton });
}

/* ── Données ───────────────────────────────────────────────────────────── */

/** Table de l'ancienne application. Lue, jamais écrite. */
export const TABLE_LEGACY = 'user_data';

/**
 * Ce que l'ancienne application conservait, tel qu'elle le conservait.
 *
 * Ces colonnes portent la structure du bundle local d'origine. On les lit pour
 * reprendre les données du compte ; on n'y écrit jamais — à une exception
 * près, demandée expressément : l'effacement (`effacerDonneesLegacy`).
 */
export interface DonneesLegacy {
  readonly company: unknown;
  readonly missions: unknown;
  readonly clients: unknown;
  readonly treasury: unknown;
  readonly ir_config: unknown;
  readonly updated_at: string | null;
}

/**
 * Charge les données de l'ancienne application depuis le compte.
 *
 * Rend `null` quand le compte existe mais n'a encore rien enregistré — ce qui
 * n'est pas une erreur, et ne doit pas s'afficher comme telle.
 */
export async function chargerDonneesLegacy(
  config: ConfigSupabase,
  session: Session
): Promise<Resultat<DonneesLegacy | null>> {
  // `select=*` et non la liste des colonnes voulues. Le schéma de l'ancienne
  // application a gagné des colonnes au fil du temps — `ir_config` est arrivée
  // par une migration séparée. Nommer une colonne qu'une installation donnée
  // n'a jamais ajoutée fait échouer la lecture ENTIÈRE en 400, alors que les
  // autres colonnes sont là et suffisent. On prend la ligne telle qu'elle est ;
  // les champs absents ressortent `undefined`, ce que la conversion sait déjà
  // traiter.
  const chemin = `/rest/v1/${TABLE_LEGACY}`
    + `?user_id=eq.${encodeURIComponent(session.utilisateurId)}`
    + '&select=*';

  const r = await appeler(config, chemin, { jeton: session.jeton });
  if (r.statut === 'erreur') return r;

  const lignes = Array.isArray(r.valeur) ? r.valeur : [];
  const premiere = lignes[0] as Record<string, unknown> | undefined;
  if (premiere === undefined) return { statut: 'ok', valeur: null };

  return {
    statut: 'ok',
    valeur: {
      company: premiere['company'],
      missions: premiere['missions'],
      clients: premiere['clients'],
      treasury: premiere['treasury'],
      ir_config: premiere['ir_config'],
      updated_at: typeof premiere['updated_at'] === 'string' ? premiere['updated_at'] : null
    }
  };
}

/**
 * Reconstitue le bundle attendu par le module de migration.
 *
 * Les données arrivent en colonnes séparées côté serveur et en un seul objet
 * côté local. Passer par la même conversion que la migration locale garantit
 * qu'une donnée venue du réseau et la même donnée venue du navigateur
 * produisent exactement les mêmes faits — sans quoi l'application dirait deux
 * choses différentes selon l'origine.
 */
export function bundleDepuisLegacy(donnees: DonneesLegacy): Record<string, unknown> {
  return {
    c: donnees.company,
    m: donnees.missions,
    cl: donnees.clients,
    t: donnees.treasury,
    ir: donnees.ir_config
  };
}

/* ── Faits de la nouvelle application ──────────────────────────────────── */

/**
 * Table de la nouvelle application.
 *
 * DISTINCTE de `user_data`, et ce n'est pas un détail d'organisation : tant
 * que les deux versions coexistent, écrire dans la table de l'ancienne
 * signifierait qu'un essai de la nouvelle peut abîmer des données comptables
 * dont l'ancienne se sert encore. Deux tables, deux vies, aucune interférence.
 *
 * Le script de création est dans `docs/supabase.sql`.
 */
export const TABLE_FAITS = 'freel_faits';

/**
 * Les états précédents du compte (lot 57), remplis par le SERVEUR à chaque
 * remplacement — voir `docs/supabase.sql`. L'application n'y écrit jamais ;
 * elle les lit, en revient, et les efface avec le reste.
 */
export const TABLE_HISTORIQUE = 'freel_faits_historique';

export interface InstantaneDistant {
  /** Le bloc de faits, non validé : c'est au schéma de dire s'il est lisible. */
  readonly faits: unknown;
  /**
   * Compteur d'écritures. Le garde-fou contre l'écrasement silencieux.
   *
   * Une écriture ne s'applique que si la version distante est encore celle
   * qu'on a lue. Sinon, quelqu'un a écrit entre-temps, et poursuivre
   * effacerait son travail sans que personne le voie.
   */
  readonly version: number;
  readonly schema: number;
  /**
   * Horloge de l'appareil qui a écrit. INDICATIF, affiché seulement.
   *
   * Ne sert jamais à arbitrer : deux appareils dont les horloges divergent
   * de quelques minutes désigneraient le mauvais gagnant. C'est le compteur
   * de version, et lui seul, qui tranche.
   */
  readonly majLe: string | null;
}

/**
 * L'issue d'une écriture.
 *
 * `conflit` n'est pas une erreur : rien n'est cassé, l'écriture a simplement
 * été refusée parce que le compte a bougé. Les confondre conduirait à
 * proposer « réessayez », qui écraserait justement ce qu'il fallait préserver.
 */
export type ResultatEcriture =
  | { readonly statut: 'ok'; readonly instantane: InstantaneDistant }
  | {
    readonly statut: 'conflit';
    /** L'état distant au moment du refus, ou `null` s'il n'a pas pu être relu. */
    readonly distant: InstantaneDistant | null;
  }
  | {
    readonly statut: 'erreur';
    readonly motif: string;
    /**
     * Repris de `Resultat` (lot 42) : la synchronisation automatique doit
     * distinguer une coupure — on réessaie au retour du réseau — d'un jeton
     * refusé — on demande de se reconnecter. Sur le seul texte du motif, elle
     * aurait réessayé indéfiniment une session morte.
     */
    readonly code?: number;
    readonly panne?: 'reseau' | 'delai';
  };

export function instantaneDepuis(ligne: Record<string, unknown>): InstantaneDistant {
  const version = ligne['version'];
  const schema = ligne['schema'];
  return {
    faits: ligne['faits'],
    // Une version illisible devient 0, qui ne correspondra à aucune ligne :
    // la prochaine écriture sera refusée plutôt que d'écraser à l'aveugle.
    version: typeof version === 'number' && Number.isFinite(version) ? version : 0,
    schema: typeof schema === 'number' && Number.isFinite(schema) ? schema : 0,
    majLe: typeof ligne['maj_le'] === 'string' ? ligne['maj_le'] : null
  };
}

function cheminDuCompte(session: Session): string {
  return `/rest/v1/${TABLE_FAITS}?user_id=eq.${encodeURIComponent(session.utilisateurId)}`;
}

/**
 * Lit les faits enregistrés sur le compte.
 *
 * Rend `null` quand le compte n'a encore rien : un compte neuf n'est pas une
 * erreur, et l'afficher comme telle découragerait la première écriture.
 */
export async function tirerFaits(
  config: ConfigSupabase,
  session: Session
): Promise<Resultat<InstantaneDistant | null>> {
  const r = await appeler(
    config,
    `${cheminDuCompte(session)}&select=version,schema,faits,maj_le`,
    { jeton: session.jeton }
  );
  if (r.statut === 'erreur') return r;

  const lignes = Array.isArray(r.valeur) ? r.valeur : [];
  const premiere = lignes[0] as Record<string, unknown> | undefined;
  return {
    statut: 'ok',
    valeur: premiere === undefined ? null : instantaneDepuis(premiere)
  };
}

/** Relit l'état distant après un refus, sans convertir un échec en erreur. */
async function relireApresRefus(
  config: ConfigSupabase,
  session: Session
): Promise<InstantaneDistant | null> {
  const r = await tirerFaits(config, session);
  return r.statut === 'ok' ? r.valeur : null;
}

/**
 * Enregistre les faits sur le compte, SANS jamais écraser à l'aveugle.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE VERROU EST DANS LA REQUÊTE, PAS DANS L'APPLICATION
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `versionAttendue` est celle lue au dernier échange. L'écriture porte le
 * filtre `version=eq.<attendue>` : c'est le SERVEUR qui vérifie, en une seule
 * opération atomique. Une vérification côté application — lire, comparer,
 * écrire — laisserait entre la lecture et l'écriture une fenêtre où l'autre
 * appareil se glisse. C'est exactement la perte qu'on cherche à empêcher.
 *
 * Aucune ligne modifiée signifie que la version distante a changé : refus.
 *
 * `versionAttendue` à `null` déclare une première écriture. Si une ligne
 * existe déjà, le serveur rejette l'insertion (clé primaire) : là encore un
 * conflit, pas une erreur — le compte contient quelque chose qu'on croyait
 * absent, et l'utilisateur doit voir quoi avant de décider.
 */
export async function pousserFaits(
  config: ConfigSupabase,
  session: Session,
  faits: unknown,
  schema: number,
  versionAttendue: number | null,
  /**
   * `keepalive` : la requête survit à la fermeture de la page (lot 42, envoi
   * en partant). Le navigateur la plafonne à 64 Kio de corps : c'est à
   * l'appelant de ne la demander que pour un dossier qui y tient.
   */
  options: { readonly keepalive?: boolean } = {}
): Promise<ResultatEcriture> {
  const commun = {
    faits,
    schema,
    // Horloge du poste : affichée, jamais utilisée pour arbitrer.
    maj_le: new Date().toISOString()
  };
  const entete = { Prefer: 'return=representation' };
  const garder = options.keepalive === true ? { keepalive: true } : {};

  const r = versionAttendue === null
    ? await appeler(config, `/rest/v1/${TABLE_FAITS}`, {
      method: 'POST',
      jeton: session.jeton,
      headers: entete,
      body: JSON.stringify({ ...commun, user_id: session.utilisateurId, version: 1 }),
      ...garder
    })
    : await appeler(config, `${cheminDuCompte(session)}&version=eq.${versionAttendue}`, {
      method: 'PATCH',
      jeton: session.jeton,
      headers: entete,
      body: JSON.stringify({ ...commun, version: versionAttendue + 1 }),
      ...garder
    });

  if (r.statut === 'erreur') {
    // 409 : violation de clé primaire — la ligne existait déjà.
    if (r.code === 409) return { statut: 'conflit', distant: await relireApresRefus(config, session) };
    return {
      statut: 'erreur', motif: r.motif,
      ...(r.code === undefined ? {} : { code: r.code }),
      ...(r.panne === undefined ? {} : { panne: r.panne })
    };
  }

  const lignes = Array.isArray(r.valeur) ? r.valeur : [];
  const ecrite = lignes[0] as Record<string, unknown> | undefined;
  if (ecrite === undefined) {
    return { statut: 'conflit', distant: await relireApresRefus(config, session) };
  }
  return { statut: 'ok', instantane: instantaneDepuis(ecrite) };
}

/* ── Effacement (droit à l'effacement) ─────────────────────────────────── */

/**
 * Ce que l'effacement a CONSTATÉ, relecture faite.
 *
 * Le serveur ne dit pas « refusé » quand une règle d'accès manque : la règle
 * filtre la ligne, la suppression n'atteint rien, et la réponse est un
 * succès vide. Un effacement qui ne relirait pas annoncerait « effacé » à
 * quelqu'un dont les données sont toujours là — l'erreur la plus grave
 * possible pour ce geste-là.
 */
export type ResultatEffacement =
  | { readonly statut: 'efface' }
  | { readonly statut: 'deja-vide' }
  /** La ligne est toujours là : la règle de suppression n'est pas installée. */
  | { readonly statut: 'regle-absente' }
  | { readonly statut: 'erreur'; readonly motif: string };

async function effacerLigne(
  config: ConfigSupabase,
  session: Session,
  table: string,
  /** Une table que le SQL n'a pas encore créée ne contient rien à effacer. */
  absenteVautVide = false
): Promise<ResultatEffacement> {
  const chemin = `/rest/v1/${table}?user_id=eq.${encodeURIComponent(session.utilisateurId)}`;
  const r = await appeler(config, chemin, {
    method: 'DELETE',
    jeton: session.jeton,
    headers: { Prefer: 'return=representation' }
  });
  if (r.statut === 'erreur') {
    if (absenteVautVide && r.code === 404) return { statut: 'deja-vide' };
    return { statut: 'erreur', motif: r.motif };
  }

  // La relecture est la seule preuve : voir ci-dessus.
  const relu = await appeler(config, `${chemin}&select=user_id`, { jeton: session.jeton });
  if (relu.statut === 'erreur') {
    return {
      statut: 'erreur',
      motif: `L’effacement a été demandé, mais la relecture a échoué (${relu.motif}). `
        + 'Recharge l’écran pour vérifier ce qui reste.'
    };
  }
  if (Array.isArray(relu.valeur) && relu.valeur.length > 0) return { statut: 'regle-absente' };
  return Array.isArray(r.valeur) && r.valeur.length > 0 ? { statut: 'efface' } : { statut: 'deja-vide' };
}

/**
 * Efface du compte la copie des données de CETTE version.
 *
 * Les données de cet appareil ne sont pas touchées : elles s'effacent dans
 * Données, « Repartir de zéro ». Et l'identifiant de connexion reste : il
 * part avec le compte entier (`supprimerCompte`, `supabase.comptes.ts`).
 */
export async function effacerFaitsDuCompte(config: ConfigSupabase, session: Session): Promise<ResultatEffacement> {
  const faits = await effacerLigne(config, session, TABLE_FAITS);
  if (faits.statut === 'regle-absente' || faits.statut === 'erreur') return faits;
  /*
   * Les états précédents partent avec la copie, et la relecture le prouve
   * pour eux aussi : un effacement qui laisserait vingt copies du dossier sur
   * le serveur n'en serait pas un. Après la copie, pas avant — c'est son
   * REMPLACEMENT qui archive, jamais sa suppression : rien ne se recrée.
   */
  const historique = await effacerLigne(config, session, TABLE_HISTORIQUE, true);
  if (historique.statut === 'regle-absente' || historique.statut === 'erreur') return historique;
  return faits.statut === 'efface' || historique.statut === 'efface'
    ? { statut: 'efface' } : { statut: 'deja-vide' };
}

/**
 * Efface du compte les données de l'ANCIENNE application.
 *
 * La seule écriture que cette version fasse jamais dans `user_data`, et
 * seulement sur demande expresse : la reprise s'en sert, et l'ancienne
 * version, en lecture seule depuis la bascule, les affiche encore.
 */
export function effacerDonneesLegacy(config: ConfigSupabase, session: Session): Promise<ResultatEffacement> {
  return effacerLigne(config, session, TABLE_LEGACY);
}

/* ── Conservation locale ───────────────────────────────────────────────── */

export function lireConfig(stockage: StockageLocal): ConfigSupabase | null {
  try {
    const brut = stockage.getItem(CLE_CONFIG);
    if (brut === null) return null;
    const o = JSON.parse(brut) as Record<string, unknown>;
    return typeof o['url'] === 'string' && typeof o['cleAnon'] === 'string'
      && motifUrlRefusee(o['url']) === null
      ? { url: adresseDuProjet(o['url']), cleAnon: o['cleAnon'].trim() }
      : null;
  } catch {
    return null;
  }
}

export function ecrireConfig(stockage: StockageLocal, config: ConfigSupabase | null): void {
  try {
    if (config === null) stockage.removeItem(CLE_CONFIG);
    else stockage.setItem(CLE_CONFIG, JSON.stringify(config));
  } catch {
    // Sans conservation, l'adresse sera à ressaisir à la prochaine ouverture.
  }
}

/**
 * La configuration effective : le projet choisi sur ce poste, sinon celui de
 * FREEL, intégré à la publication.
 *
 * L'ordre compte. Le projet intégré passait devant : quelqu'un déjà relié à
 * son propre projet aurait vu, le jour de la mise en ligne, sa session
 * présentée à un projet qui ne la connaît pas — refusée, donc effacée.
 */
export function configEffective(stockage: StockageLocal): ConfigSupabase | null {
  return lireConfig(stockage) ?? configDeBuild();
}

/** Ce projet est-il celui de FREEL ? L'écran ne parle alors ni d'adresse, ni de clé. */
export function estProjetFreel(config: ConfigSupabase | null): boolean {
  const freel = configDeBuild();
  return freel !== null && config !== null && config.url === freel.url;
}
