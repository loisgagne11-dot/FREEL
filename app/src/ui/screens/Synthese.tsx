import { Suspense, useEffect, useMemo, type ReactNode } from 'react';
import type { Mois } from '../../domain/types';
import { useFaits } from '../../state/store';
import {
  type LigneDesAnnees, type Synthese as ModeleSynthese, porteLeLosange, synthese
} from '../../state/selecteurs.synthese';
import { adresseCourante, composantALaDemande, sousRouteSiEcran } from '../composantALaDemande';
import { Greet } from '../components/Greet';
import { Montant } from '../components/Montant';
import { BarreRepartition, type PartRepartition } from '../components/BarreRepartition';
import { dateLongue, eur, formaterJours, moisTexte } from '../format';
import { useRoute } from '../useRoute';
import { centaine } from './Activite.analyse.lecture';
import { imprimerEnCalme } from './Synthese.impression';
import { AvecInfo } from '../components/Intitule';
import st from './Synthese.module.css';

/* La version banque (lot 72) : un morceau à part, chargé à l'adresse
   `#/synthese/banque`. Dans le morceau de la Synthèse, ses règles et son
   carnet le portaient au-delà du budget d'un écran différé ; et la Synthèse
   qu'on ouvre tous les jours n'a pas à les télécharger. */
const SyntheseBanque = composantALaDemande(() => import('./Synthese.banque').then((m) => m.SyntheseBanque));
if (sousRouteSiEcran('synthese', adresseCourante()) === 'banque') SyntheseBanque.lancer();

/**
 * La Synthèse (lot 70, planche `synthese.html`) : la situation de l'entreprise
 * en une minute — quatre réponses, le chiffre d'affaires, les clients, le
 * futur signé, la solidité, puis deux ans de résultat. L'ordre est celui que
 * le propriétaire a validé le 14/12.
 *
 * Aucun nombre n'est calculé ici : tout vient de `selecteurs.synthese`, qui
 * lit les sélecteurs des autres écrans. Une hypothèse porte ◇, un projeté ≈,
 * un refus se dit avec son motif — jamais un zéro à sa place : c'est la page
 * qu'on tend à un banquier.
 *
 * Imprimable par le navigateur (`window.print()`), qui sait aussi enregistrer
 * en PDF : aucune bibliothèque, rien d'externe.
 */
export function Synthese() {
  const { ecran, sousRoute } = useRoute();
  if (ecran.id === 'synthese' && sousRoute === 'banque') {
    return (
      <Suspense fallback={<p role="status" className={st.motif}>Chargement…</p>}>
        <SyntheseBanque />
      </Suspense>
    );
  }
  return <SynthesePourToi />;
}

function SynthesePourToi() {
  const faits = useFaits((e) => e.faits);
  const s = useMemo(() => synthese(faits), [faits]);
  useEffect(imprimerEnCalme, []);
  return (
    <div className={st.page} data-page="synthese">
      <Greet
        titre={`Synthèse ${s.annee}`}
        sousTitre={<SousTitre s={s} />}
        aide="Les chiffres d’affaires sont tes encaissements hors taxes : la base que tu déclares à l’URSSAF."
        actions={(
          <div className={st.actions}>
            {/* La page que l'on tend au banquier, à côté de celle-ci : mêmes
                faits, autre lecteur (lot 72). Celle-ci reste au tutoiement. */}
            <a className={st.boutonSecondaire} href="#/synthese/banque">Version banque</a>
            <button type="button" className={st.bouton} onClick={() => window.print()}>
              Imprimer ou enregistrer en PDF
            </button>
          </div>
        )}
      />

      <section aria-labelledby="sy-reponses">
        <p id="sy-reponses" className={st.q}>Les quatre réponses</p>
        <div className={st.g4}>
          <CarteCaADate s={s} />
          <CarteCaPrevu s={s} />
          <CarteReste s={s} />
          <CarteDeclaration s={s} />
        </div>
      </section>

      <div className={st.g2}>
        <CarteCaParMois s={s} />
        <CarteCumul s={s} />
      </div>

      <div className={st.g3}>
        <CarteClients s={s} />
        <CarteFutur s={s} />
        <CarteSolidite s={s} />
      </div>

      <CarteDeuxAns s={s} />
    </div>
  );
}

/* ---------- mise en mots ---------- */

const NOM_DU_MOIS = new Intl.DateTimeFormat('fr-FR', { month: 'long' });
/* Des parts entières, comme la planche : « 50,4 % » d'un client ou « 35,0 % »
   d'une règle prêteraient une précision que la lecture d'un banquier n'a pas. */
const POURCENT_ENTIER = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 });
const pct = (part: number): string => POURCENT_ENTIER.format(part);
const JOUR_ET_MOIS = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' });
const nomDuMois = (m: Mois): string => NOM_DU_MOIS.format(new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1));
const jourEtMois = (d: string): string => JOUR_ET_MOIS.format(new Date(`${d}T12:00:00`)).replace(/^1 /u, '1ᵉʳ ');
const initiale = (m: Mois): string => nomDuMois(m).slice(0, 1).toUpperCase();

/** ◇ et son mot : le signe seul ne se lit pas à voix haute. */
function Estime() {
  return <span className={st.estime}>◇ Estimé</span>;
}


function SousTitre({ s }: { readonly s: ModeleSynthese }) {
  return (
    <>
      Au {jourEtMois(s.aujourdhui)} · encaissé, hors taxes
      {s.premierMois !== null && s.moisDActivite < 24 && (
        <> · activité depuis {nomDuMois(s.premierMois)} {s.premierMois.slice(0, 4)}&nbsp;: {s.moisDActivite} mois, moins de deux ans</>
      )}
    </>
  );
}

function Carte({ titre, aide, children, classe }: {
  readonly titre: ReactNode;
  /** Ce que la carte compte, derrière le « i » de son titre. */
  readonly aide?: ReactNode;
  readonly children: ReactNode; readonly classe?: string | undefined;
}) {
  return (
    <section className={`${st.carte} ${classe ?? ''}`}>
      {aide === undefined
        ? <h2 className={st.titreCarte}>{titre}</h2>
        : <AvecInfo libelle="Comment lire cette carte" info={aide}><h2 className={st.titreCarte}>{titre}</h2></AvecInfo>}
      {children}
    </section>
  );
}

function Reponse({ titre, children }: { readonly titre: string; readonly children: ReactNode }) {
  return (
    <section className={st.carte}>
      <h2 className={st.lab}>{titre}</h2>
      {children}
    </section>
  );
}

function Motif({ children }: { readonly children: ReactNode }) {
  return <p className={st.motif}>{children}</p>;
}

/* ---------- les quatre réponses ---------- */

function CarteCaADate({ s }: { readonly s: ModeleSynthese }) {
  const debut = s.premierMois !== null && s.premierMois > `${s.annee}-01` ? `${s.premierMois}-01` : `${s.annee}-01-01`;
  return (
    <Reponse titre="CA fait à ce jour">
      <p className={st.v}><Montant>{eur(s.caADate)}</Montant><small>HT</small></p>
      <p className={st.p}>du {jourEtMois(debut)} au {jourEtMois(s.aujourdhui)}</p>
    </Reponse>
  );
}

function CarteCaPrevu({ s }: { readonly s: ModeleSynthese }) {
  const p = s.projete;
  return (
    <Reponse titre="CA prévu sur l’année">
      {p.statut === 'refuse' ? <Motif>{p.motif}</Motif> : (
        <>
          <p className={st.v}>≈&nbsp;<Montant>{eur(p.valeur.composition.encaisse)}</Montant><small>HT</small></p>
          <p className={st.p}>encaissé + factures envoyées + planning signé</p>
        </>
      )}
    </Reponse>
  );
}

/*
 * « Bénéfice après impôt », l'avant-impôt dessous (décision 39, 21/12 — le
 * propriétaire : « Après impôt en tête ») : les deux nombres de « Ton année »
 * et du héros de l'Analyse, dans le même ordre. Le « par mois » des mois
 * entiers se dit après impôt — ce qu'on compare à son besoin —, et le projeté
 * au 31/12 aussi, à la centaine comme au Pilote. Sans impôt calculable, le
 * titre dit « avant impôt » : il nomme le nombre affiché (décision 38 : deux
 * mesures sous un seul nom se lisaient comme une).
 */
function CarteReste({ s }: { readonly s: ModeleSynthese }) {
  const r = s.resteADate;
  const avantImpot = r.statut !== 'refuse' && r.valeur.avantImpot !== null;
  return (
    <Reponse titre={avantImpot ? 'Bénéfice avant impôt' : 'Bénéfice après impôt'}>
      {r.statut === 'refuse' ? <Motif>{r.motif}</Motif> : (
        <>
          <p className={st.v}><Montant>{eur(r.valeur.composition.benefice)}</Montant></p>
          <p className={st.p}>
            {s.parMoisAnnee.statut === 'refuse'
              ? s.parMoisAnnee.motif
              /* Le « par mois » dit sa base : 18 077 € courent jusqu'à aujourd'hui, le
                 par mois sur les seuls mois entiers — sans elle, 3 025 × 5 ou × 6 ne
                 retombait sur rien de ce que la carte affiche. */
              /* Pas « dont » : le mois en cours peut être négatif — ses charges
                 courent avant ses encaissements. Au 15 décembre du jeu d'essai,
                 la carte affichait 44 324 € « dont janvier à novembre :
                 44 538 € », une partie plus grande que son tout (lot 72). */
              : <>sur les mois entiers, {nomDuMois(s.parMoisAnnee.valeur.benefice.du)} à {nomDuMois(s.parMoisAnnee.valeur.benefice.au)}&nbsp;: <Montant>{eur(s.parMoisAnnee.valeur.benefice.composition.benefice)}</Montant> {avantImpot ? 'avant' : 'après'} impôt, soit <Montant>{eur(s.parMoisAnnee.valeur.parMois)}</Montant> par mois sur {s.parMoisAnnee.valeur.benefice.mois} mois{porteLeLosange(s.parMoisAnnee) && <> <Estime /></>}</>}
            {s.projete.statut !== 'refuse' && (
              <> · ≈&nbsp;<Montant>{eur(centaine(s.projete.valeur.composition.benefice))}</Montant> {s.projete.valeur.composition.impot === null ? 'avant' : 'après'} impôt projetés au 31/12 <Estime /></>
            )}
          </p>
          {/* Après le « par mois », qui suit le chiffre dont il est tiré : au-dessus,
              « Avant impôt : 54 589 € » s'intercalait entre 44 324 € et son par mois. */}
          {!avantImpot && (
            <p className={st.p}>
              Avant impôt sur le revenu&nbsp;: <b className={st.montant}><Montant>{eur(r.valeur.composition.beneficeAvantImpot)}</Montant></b>
            </p>
          )}
          {r.valeur.avantImpot !== null && <Motif>{r.valeur.avantImpot}</Motif>}
          {r.statut === 'hypothese' && r.valeur.avantImpot === null && <p className={st.p}><Estime /> {r.source}</p>}
        </>
      )}
    </Reponse>
  );
}

function CarteDeclaration({ s }: { readonly s: ModeleSynthese }) {
  const o = s.prochaineDeclaration;
  if (o === null) {
    return <Reponse titre="Prochaine déclaration"><Motif>Rien à déclarer d’ici fin {s.annee + 1}.</Motif></Reponse>;
  }
  const m = o.montant;
  const limite = o.declaration?.limite;
  return (
    <Reponse titre="Prochaine déclaration">
      {m === null || m.statut === 'refuse'
        ? <p className={st.v}>—</p>
        : <p className={st.v}>{m.statut === 'hypothese' && <>≈&nbsp;</>}<Montant>{eur(m.valeur)}</Montant></p>}
      <p className={st.p}>
        {o.libelle}
        {o.assiette !== undefined && <> · sur <Montant>{eur(o.assiette)}</Montant> encaissés</>}
        {limite !== undefined && limite.statut !== 'refuse' && <> · avant le {jourEtMois(limite.valeur)}</>}
      </p>
      {m !== null && m.statut === 'refuse' && <Motif>{m.motif}</Motif>}
      {limite !== undefined && limite.statut === 'refuse' && <Motif>Date à préciser&nbsp;: {limite.motif}</Motif>}
      <SansDate liste={s.declarationsSansDate} />
    </Reponse>
  );
}

/**
 * Les déclarations dont le jour manque, en une ligne : elles ne sont pas « la
 * prochaine », mais les taire laisserait croire qu'il n'y a rien d'autre.
 * Leur motif complet vit aux Obligations, où il se corrige.
 */
function SansDate({ liste }: { readonly liste: ModeleSynthese['declarationsSansDate'] }) {
  const [premiere] = liste;
  if (premiere === undefined) return null;
  const m = premiere.montant;
  const autres = liste.length - 1;
  return (
    <p className={st.p}>
      Date à préciser&nbsp;: {premiere.libelle}
      {m !== null && m.statut !== 'refuse' && <> ({m.statut === 'hypothese' && <>≈&nbsp;</>}<Montant>{eur(m.valeur)}</Montant>)</>}
      {autres > 0 && <>, et {autres} autre{autres > 1 ? 's' : ''}</>} · <a href="#/obligations">Obligations</a>
    </p>
  );
}

/* ---------- le chiffre d'affaires ---------- */

function CarteCaParMois({ s }: { readonly s: ModeleSynthese }) {
  const plus = Math.max(1, ...s.caParMois.map((m) => m.encaisse + m.attendu));
  const attendu = s.caParMois.reduce((t, m) => t + m.attendu, 0);
  return (
    <Carte titre="Ton chiffre d’affaires, mois par mois" aide="Encaissé hors taxes ; hachuré, l’attendu : factures envoyées et planning signé.">
      <p className={st.note}>Hachuré&nbsp;: attendu.</p>
      <div className={st.barres} role="img" aria-label="Chiffre d’affaires de l’année, mois par mois : encaissé, puis attendu">
        {s.caParMois.map((m) => (
          <div key={m.mois} className={st.colonne}>
            <div className={st.pile}>
              {m.attendu > 0 && <i className={st.prevu} style={{ height: `${(m.attendu / plus) * 100}%` }} />}
              {m.encaisse > 0 && <i className={st.reel} style={{ height: `${(m.encaisse / plus) * 100}%` }} />}
            </div>
            <span data-axe="">{initiale(m.mois)}</span>
          </div>
        ))}
      </div>
      <p className={st.p}>
        Encaissé&nbsp;: <Montant>{eur(s.caADate)}</Montant> · attendu d’ici décembre&nbsp;: <Montant>{eur(attendu)}</Montant>
      </p>
    </Carte>
  );
}

/** Les points d'une courbe cumulée, sur un cadre de 300 × 120. */
function points(valeurs: readonly number[], plus: number): string {
  let cumul = 0;
  return valeurs.map((v, i) => {
    cumul += v;
    return `${(i * 300) / 11},${118 - (cumul / plus) * 110}`;
  }).join(' ');
}

function CarteCumul({ s }: { readonly s: ModeleSynthese }) {
  const cetteAnnee = s.caParMois.filter((m) => m.mois <= s.moisCourant).map((m) => m.encaisse);
  const total = (l: readonly number[]): number => l.reduce((t, v) => t + v, 0);
  const plus = Math.max(1, total(cetteAnnee), total(s.anPasseParMois));
  const c = s.comparaison;
  return (
    <Carte titre="Cumulé, cette année et l’an passé" aide="À la même date, encaissé hors taxes. Douze mois d’activité au moins pour comparer.">
      <svg className={st.courbe} viewBox="0 0 300 120" preserveAspectRatio="none" aria-hidden="true">
        {s.anPasseParMois.length > 0 && <polyline className={st.courbePassee} points={points(s.anPasseParMois, plus)} />}
        <polyline className={st.courbeCourante} points={points(cetteAnnee, plus)} />
      </svg>
      <p className={st.legende}>
        <span><i className={st.traitPlein} />{s.annee}</span>
        {s.anPasseParMois.length > 0 && <span><i className={st.traitPointille} />{s.annee - 1}</span>}
      </p>
      {c.statut === 'refuse' ? <Motif>{c.motif}</Motif> : (
        <div className={st.li}>
          <span>Sur l’an passé, au {jourEtMois(s.aujourdhui)}</span>
          <b>
            {s.progression !== null
              ? `${s.progression >= 0 ? '+' : '−'} ${pct(Math.abs(s.progression))}`
              : <><Montant>{eur(c.valeur.cetteAnnee.encaisse)}</Montant> contre <Montant>{eur(c.valeur.anPasse.encaisse)}</Montant></>}
          </b>
        </div>
      )}
      {c.statut !== 'refuse' && c.valeur.anPasse.debutActivite !== null && (
        <p className={st.note}>L’an passé commençait le {jourEtMois(c.valeur.anPasse.debutActivite)}&nbsp;: pas de pourcentage, il comparerait des durées différentes.</p>
      )}
    </Carte>
  );
}

/* ---------- clients, futur, solidité ---------- */

const TEINTES: readonly PartRepartition['teinte'][] = ['vert', 'vertLeger', 'retrait'];

function CarteClients({ s }: { readonly s: ModeleSynthese }) {
  const premier = s.clients[0];
  const trois = s.clients.slice(0, 3).reduce((t, c) => t + c.part, 0);
  return (
    <Carte titre="Tes clients" aide="Au-delà de 50 % pour un client, un banquier pose la question de la dépendance.">
      {premier === undefined ? <Motif>Aucun encaissement cette année.</Motif> : (
        <>
          <div className={st.repartition}>
            <BarreRepartition
              libelle="Part de chaque client dans le chiffre d’affaires encaissé de l’année"
              parts={s.clients.map((c, i) => ({ cle: c.nom, montant: c.part, teinte: TEINTES[Math.min(i, 2)] ?? 'retrait', libelle: c.nom }))}
            />
          </div>
          <div className={st.li}><span>Premier client</span><b>{pct(premier.part)}</b></div>
          <div className={st.li}><span>Trois premiers</span><b>{pct(trois)}</b></div>
        </>
      )}
    </Carte>
  );
}

function CarteFutur({ s }: { readonly s: ModeleSynthese }) {
  const v = s.visibilite;
  const aEncaisser = s.creances.reduce((t, c) => t + c.montant, 0);
  const enRetard = s.creances.filter((c) => c.anciennete !== 'non_echue').reduce((t, c) => t + c.montant, 0);
  return (
    <Carte titre="Le futur signé">
      <div className={st.li}>
        <span>Carnet de commandes</span>
        <b>{formaterJours(s.carnet.jours)}&nbsp;j · <Montant>{eur(s.carnet.euros)}</Montant></b>
      </div>
      {(s.carnet.sansTarif.length > 0 || s.carnet.sansFinFixee.length > 0) && (
        <p className={st.note}>
          {s.carnet.sansFinFixee.length > 0 && <>Sans date de fin, non comptées&nbsp;: {s.carnet.sansFinFixee.join(', ')}. </>}
          {s.carnet.sansTarif.length > 0 && <>Sans tarif, leurs jours comptent mais pas leurs euros&nbsp;: {s.carnet.sansTarif.join(', ')}.</>}
        </p>
      )}
      <div className={st.li}>
        <span>Couvert jusqu’au</span>
        <b>{v.type === 'date' ? jourEtMois(v.date) : v.type === 'sans_fin' ? 'sans date de fin' : 'rien de signé'}</b>
      </div>
      <div className={st.li}>
        <span>Clients qui paient</span>
        <b>{s.delaiMedian === null ? 'pas encore mesuré' : `${s.delaiMedian} j médiane`}</b>
      </div>
      <div className={st.li}><span>À encaisser</span><b><Montant>{eur(aEncaisser)}</Montant></b></div>
      <div className={st.li}><span>dont en retard</span><b><Montant>{eur(enRetard)}</Montant></b></div>
    </Carte>
  );
}

function Jauge({ libelle, part }: { readonly libelle: string; readonly part: number }) {
  return (
    <div className={st.jaugeBloc}>
      <p className={st.lab}>{libelle}</p>
      <div className={st.jauge} aria-hidden="true"><i style={{ width: `${Math.min(100, Math.max(0, part * 100))}%` }} /></div>
    </div>
  );
}

/**
 * La TVA une fois la franchise dépassée : depuis quand elle est due, ou à
 * compter de quand. `null` sous la franchise — la jauge dit alors la marge.
 */
function phraseDeTva(tva: ModeleSynthese['tva']): string | null {
  if (tva.statut === 'refuse' || tva.valeur.cas === 'sous_franchise') return null;
  return tva.valeur.cas === 'perte_franchise'
    ? `due à compter du ${dateLongue(tva.valeur.depuisLe)}`
    : `due depuis le ${dateLongue(tva.valeur.depuisLe)}`;
}

function CarteSolidite({ s }: { readonly s: ModeleSynthese }) {
  const plafond = s.seuils.find((l) => l.nom === 'plafond');
  const franchise = s.seuils.find((l) => l.nom === 'franchise');
  const tvaDue = phraseDeTva(s.tva);
  return (
    <Carte titre="Ta solidité">
      {/* Le nom du héros du Pilote, pour le même nombre (même source,
          `etatPilote().tresorerie.dispo`) : « Disponible aujourd'hui » collait un
          second nom sur un stock que le Pilote appelle autrement, et le nom
          définitif attend l'arbitrage du propriétaire. */}
      <div className={st.li}><span>Disponible</span><b><Montant>{eur(s.disponible)}</Montant></b></div>
      <div className={st.li}>
        <span>Tenable chaque mois</span>
        <b>{s.tenable.statut === 'refuse' ? '—' : <Montant>{eur(s.tenable.valeur)}</Montant>}</b>
      </div>
      {s.tenable.statut === 'refuse' && <Motif>{s.tenable.motif}</Motif>}
      {/* Ce que tu peux te verser, compté en mois de ton besoin (lot 75). « De
          quoi tenir, à ton besoin » taisait sa base ; l'audit proposait
          « Réserve : 1,9 mois de besoin », faux : la réserve est un autre
          montant, gardé à part — le compte part de ce que tu peux te verser. */}
      {s.autonomie !== null && (
        <div className={st.li}><span>Tu peux te verser</span><b>{moisTexte(s.autonomie)} de ton besoin</b></div>
      )}
      {plafond !== undefined && <Jauge libelle={`Plafond micro · ${pct(plafond.encaisse / plafond.seuil)}`} part={plafond.encaisse / plafond.seuil} />}
      {/* Passé la franchise, une jauge pleine à « 193 % » ne mesure plus rien
          (audit du 19/12) : la date à laquelle la TVA est due la remplace. */}
      {tvaDue !== null
        ? <div className={st.li}><span>TVA</span><b>{tvaDue}</b></div>
        : franchise !== undefined && (
          <Jauge libelle={`Seuil de TVA · ${pct(franchise.encaisse / franchise.seuil)} · sur l’encaissé`} part={franchise.encaisse / franchise.seuil} />
        )}
      {/* « À jour » se tait quand un dossier s'abstient : `null`, aucune ligne. */}
      {s.declarations !== null && (
        <div className={st.li}>
          <span>Déclarations</span>
          <b className={s.declarations.statut === 'en_retard' ? st.retard : undefined}>
            {s.declarations.statut === 'a_jour' ? 'à jour ✓' : `${s.declarations.nombre} en retard`}
          </b>
        </div>
      )}
    </Carte>
  );
}

/* ---------- sur deux ans ---------- */

function libelleDeLaLigne(l: LigneDesAnnees): ReactNode {
  switch (l.nature) {
    case 'close': return `${l.annee}${l.creation ? ' — création' : ''}, réel`;
    case 'en_cours': return l.resultat.statut === 'refuse'
      ? `${l.annee} — réel`
      : `${l.annee} — réel, ${nomDuMois(l.resultat.valeur.benefice.du)} à ${nomDuMois(l.resultat.valeur.benefice.au)}`;
    case 'projete': return <>{l.annee} — projeté au 31/12 <span className={st.estime}>◇</span></>;
    case 'vision': return l.creation ? 'Depuis la création, réel' : '24 derniers mois, réel';
    default: {
      const jamais: never = l.nature;
      return jamais;
    }
  }
}

function LigneAnnee({ l }: { readonly l: LigneDesAnnees }) {
  const r = l.resultat;
  // Espace fine insécable : le « ≈ » colle à son montant, et la colonne garde
  // les quelques pixels qui manquaient au téléphone.
  const environ = l.nature === 'projete' ? '≈\u202f' : '';
  /* Un bénéfice projeté s'arrondit à la centaine, comme au Pilote et dans
     l'Analyse (lot 78) : « ≈ 48 538 € » ici, « ≈ 48 500 € » là, pour le
     même calcul, laissaient croire à deux projections. */
  const benef = (v: number): number => (l.nature === 'projete' ? centaine(v) : v);
  return (
    <tr className={l.nature === 'vision' ? st.total : undefined}>
      <th scope="row">{libelleDeLaLigne(l)}</th>
      {r.statut === 'refuse' ? <td colSpan={5} className={st.motifCellule}>{r.motif}</td> : (
        <>
          <td>{r.valeur.benefice.mois}</td>
          <td>{environ}<Montant>{eur(r.valeur.benefice.composition.encaisse)}</Montant></td>
          <td>{environ}<Montant>{eur(benef(r.valeur.benefice.composition.beneficeAvantImpot))}</Montant></td>
          {/* Sans impôt calculable, l'après-impôt et son « par mois » se taisent :
              le même nombre sous la colonne « Après impôt » aurait menti. */}
          {r.valeur.benefice.composition.impot === null
            ? <td colSpan={2} className={st.motifCellule}>impôt sur le revenu non calculé</td>
            : (
              <>
                <td>{environ}<Montant>{eur(benef(r.valeur.benefice.composition.benefice))}</Montant></td>
                <td>{environ}<Montant>{eur(r.valeur.parMois)}</Montant>{l.nature !== 'projete' && porteLeLosange(r) && <> <span className={st.estime}>◇</span></>}</td>
              </>
            )}
        </>
      )}
    </tr>
  );
}

function CarteDeuxAns({ s }: { readonly s: ModeleSynthese }) {
  const lus = s.moisReels.filter((m) => m.resultat.statut !== 'refuse')
    .map((m) => ({
      mois: m.mois,
      montant: m.resultat.statut === 'refuse' ? 0 : m.resultat.valeur.composition.benefice,
      sansImpot: m.resultat.statut !== 'refuse' && m.resultat.valeur.composition.impot === null,
      estime: m.auBareme || m.resultat.statut === 'hypothese'
    }));
  /* Le nom des barres dit ce qu'elles comptent : sans impôt calculable, le
     reste d'un mois est son bénéfice AVANT impôt (décision 38). */
  const nomDesBarres = lus.every((m) => !m.sansImpot) ? 'Bénéfice après impôt'
    : lus.every((m) => m.sansImpot) ? 'Bénéfice avant impôt' : 'Bénéfice, après impôt quand il se calcule';
  const plus = Math.max(1, ...lus.map((m) => m.montant));
  const bas = lus.reduce<(typeof lus)[number] | null>((b, m) => (b === null || m.montant < b.montant ? m : b), null);
  const moyenne = s.moyenneReelle;
  const unEstime = lus.some((m) => m.estime);
  return (
    <Carte titre="Sur deux ans — ce que ton activité te dégage" classe={st.large} aide={<>
      Chaque période, son chiffre d’affaires, son bénéfice avant puis après impôt sur le revenu, et ce que
      l’après-impôt fait par mois — sur des mois entiers. Le réel d’abord, le prévu ensuite, toujours dit comme
      tel&nbsp;; les mois à venir ne sont pas dessinés.
      {s.tauxHcsf.statut !== 'refuse' && <> Repère pour un crédit immobilier personnel&nbsp;: {pct(s.tauxHcsf.valeur)} des revenus nets avant impôt du foyer, toutes
        mensualités et assurance comprises (HCSF). La banque retient tes avis d’imposition.</>}
    </>}>
      <div className={st.defile}>
        <table className={st.table}>
          {/* Décision 38 : les deux bénéfices côte à côte, l'avant-impôt d'abord —
              une seule colonne « résultat net » laissait la banque deviner lequel. */}
          <thead>
            <tr><th scope="col">Période</th><th scope="col">Mois</th><th scope="col">CA HT</th><th scope="col">Bénéfice avant impôt</th><th scope="col">Après impôt</th><th scope="col">Par mois</th></tr>
          </thead>
          <tbody>{s.annees.map((l) => <LigneAnnee key={`${l.nature}-${l.annee}`} l={l} />)}</tbody>
        </table>
      </div>

      <div className={st.g2bas}>
        <div>
          <p className={st.lab}>{nomDesBarres}, mois par mois — {lus.length} mois{unEstime && <> <span className={st.estime}>◇</span></>}</p>
          {lus.length === 0 ? <Motif>Pas encore un mois entier d’activité.</Motif> : (
            <div className={`${st.barres} ${st.barresBas}`} role="img" aria-label={`${nomDesBarres}, chaque mois entier`}>
              {moyenne.statut !== 'refuse' && moyenne.valeur.parMois > 0 && (
                <div className={st.zoneMoyenne} aria-hidden="true">
                  <span className={st.moyenne} style={{ bottom: `${(moyenne.valeur.parMois / plus) * 100}%` }} />
                </div>
              )}
              {lus.map((m) => (
                <div key={m.mois} className={st.colonne}>
                  <div className={st.pile}><i className={st.reel} style={{ height: `${(Math.max(0, m.montant) / plus) * 100}%` }} /></div>
                  <span data-axe="">{initiale(m.mois)}</span>
                </div>
              ))}
            </div>
          )}
          {moyenne.statut !== 'refuse' && (
            <p className={st.note}>Pointillé&nbsp;: la moyenne des mois réels, <Montant>{eur(moyenne.valeur.parMois)}</Montant>.</p>
          )}
        </div>
        <div>
          <p className={st.lab}>Ce qu’un banquier en tire</p>
          <div className={st.li}>
            <span>Revenu mensuel moyen, réel{moyenne.statut !== 'refuse' && porteLeLosange(moyenne) && <> <span className={st.estime}>◇</span></>}</span>
            <b>{moyenne.statut === 'refuse' ? '—' : <Montant>{eur(moyenne.valeur.parMois)}</Montant>}</b>
          </div>
          {bas !== null && (
            <div className={st.li}>
              <span>Le mois le plus bas, réel ({nomDuMois(bas.mois)})</span>
              <b><Montant>{eur(bas.montant)}</Montant></b>
            </div>
          )}
          <RepereHcsf s={s} />
        </div>
      </div>
    </Carte>
  );
}

function RepereHcsf({ s }: { readonly s: ModeleSynthese }) {
  // Sans taux sourcé, rien : ni repère, ni phrase.
  if (s.tauxHcsf.statut === 'refuse') return null;
  const taux = pct(s.tauxHcsf.valeur);
  const h = s.hcsf;
  return (
    <>
      {h.statut !== 'refuse' && (
        <div className={st.li}>
          <span>Mensualité au plus, repère {taux} <Estime /></span>
          <b>≈&nbsp;<Montant>{eur(h.valeur.mensualite)}</Montant></b>
        </div>
      )}
      {h.statut !== 'refuse' && (
        <p className={st.note}>
          Sur ton activité seule, avant impôt&nbsp;: <Montant>{eur(h.valeur.revenuAvantImpot)}</Montant> par mois.
        </p>
      )}
    </>
  );
}
