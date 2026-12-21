import { useId, useMemo } from 'react';
import { useFaits } from '../../state/store';
import { dateDuJour, moisCourant } from '../../state/selecteurs';
import {
  type Anciennete, beneficeNetDeLAnnee, comparaisonAnPasse, encoursParAnciennete, resultatParMoisEntier
} from '../../state/selecteurs.analyse';
import { joursNecessaires, journeeFacturee, objectifEnNet, tarifPlancher, tarifPourObjectif } from '../../state/selecteurs.analyse.besoin';
import { poidsParClientEntre, previsionDuMoisParMission, rapportParMissionEntre } from '../../state/selecteurs.activite';
import {
  type Bornes, type Periode, bornesDeLaPeriode, exerciceDeLaPeriode, moisDessines
} from '../../state/selecteurs.periode';
import { type PlafondDeLAnnee, plafondDeLAnnee } from '../../state/selecteurs.tresorerie';
import type { Faits } from '../../state/schema';
import type { Mois } from '../../domain/types';
import { HORS_DE_PORTEE } from '../../domain/calculs/seuilsPipeline';
import { BarreRepartition, type TeintePart } from '../components/BarreRepartition';
import { Montant } from '../components/Montant';
import { eur, formaterJours, initiales } from '../format';
import {
  dixieme, etiquettePeriode, finDuMois, jourEtMoisLong, libellePeriode, lireLeTaux, moisSeul, surUneJournee, taux
} from './Activite.analyse.lecture';
import { CartePrevision } from './Activite.prevision';
import st from './Activite.analyse.module.css';

/**
 * Les cartes de l'Analyse sous le bénéfice : le plafond, une journée
 * facturée, ce qu'il te faut, ce qu'on te doit, l'an passé, les clients et les
 * missions. Aucun chiffre n'est calculé ici.
 *
 * Elles lisent l'année EN COURS, ou aujourd'hui : la commande d'année ne
 * gouverne que le bénéfice et sa répartition (maquette, « Ce qui part, ce qui
 * reste »). Un plafond de 2025 lu en juin 2026 ne dirait plus combien de jours
 * on peut encore travailler.
 */
export function CartesDeLAnalyse(
  { telephone, mois, periode, onDetailJournee }: {
    readonly telephone: boolean;
    /** Le mois de l'application : seule la prévision du mois le lit. */
    readonly mois: Mois;
    readonly periode: Periode;
    readonly onDetailJournee: () => void;
  }
) {
  return (
    <>
      <div className={st.rangee}>
        <CarteJournee telephone={telephone} onDetail={onDetailJournee} />
        <CarteBesoin telephone={telephone} />
      </div>
      <div className={st.rangee}>
        <CarteDoit telephone={telephone} />
        <CarteAnPasse telephone={telephone} periode={periode} />
      </div>
      <SectionClients periode={periode} telephone={telephone} mois={mois} />
    </>
  );
}

/** Un signe et un mot : l'état ne se lit jamais par la couleur seule. */
function Pastille({ ton, children }: { readonly ton: 'ok' | 'attention' | 'retard' | 'neutre'; readonly children: string }) {
  const classe = ton === 'ok' ? st.pastilleOk : ton === 'attention' ? st.pastilleAttention : ton === 'retard' ? st.pastilleRetard : '';
  return <span className={`${st.pastille} ${classe}`}>{children}</span>;
}

/* ─────────────────────────────────────────────────────────────────────────
   Le plafond de la micro-entreprise
   ───────────────────────────────────────────────────────────────────────── */

const ETAT_DU_PLAFOND = (p: PlafondDeLAnnee): { ton: 'ok' | 'attention' | 'retard'; mot: string } => {
  switch (p.alerte) {
    case 'aucune': return { ton: 'ok', mot: '● Sous le plafond' };
    case 'cette_annee': return { ton: 'attention', mot: `◇ ${p.annee} au-dessus` };
    case 'annee_precedente': return { ton: 'attention', mot: `◇ ${p.annee - 1} au-dessus` };
    case 'deux_annees': return { ton: 'retard', mot: '▲ Deux années au-dessus' };
  }
};

/**
 * Le plafond de l'année, l'année projetée en face — « sur la projection de
 * l'année, combien de jours je peux poser pour être sous mon plafond de CA.
 * Avec une alerte si j'ai dépassé l'année N-1 » (décision 27). Le même
 * nombre que la carte « Tes seuils » de la Trésorerie (`plafondDeLAnnee` lit
 * `seuilsDeLAnnee`).
 */
export function CartePlafond({ telephone, periode }: { readonly telephone: boolean; readonly periode: Periode }) {
  const faits = useFaits((e) => e.faits);
  /* Le seuil se juge sur l'exercice, par la loi (CGI, art. 102 ter) : la carte
     prend l'exercice de la période choisie, et le dit. Depuis la création, il
     n'a pas de sens. */
  const exercice = exerciceDeLaPeriode(periode);
  const r = useMemo(() => (exercice === null ? null : plafondDeLAnnee(faits, new Date(), exercice)), [faits, exercice]);
  const id = useId();
  const aujourdhui = dateDuJour();
  const titre = telephone ? 'Seuil de CA micro' : 'Seuil de CA du régime micro';
  if (r === null || r.statut === 'refuse') {
    return (
      <section className={st.carte} aria-labelledby={`${id}-titre`}>
        <div className={st.entete}><h2 id={`${id}-titre`} className={st.titreCarte}>{titre}</h2></div>
        <p className={st.indication}>
          {r === null ? 'Sans objet depuis la création : le seuil se juge exercice par exercice.' : r.motif}
        </p>
      </section>
    );
  }
  const p = r.valeur;
  const etat = ETAT_DU_PLAFOND(p);
  const dessus = p.projete > p.plafond;
  const jours = dessus ? p.joursAPoser : p.joursFacturables;
  // Le dépassement vient de factures déjà envoyées : dire « pose N jours »
  // promettrait un effet que ces jours n'ont pas (voir `joursAPoserSousLeSeuil`).
  const horsDePortee = dessus && jours.statut === 'refuse' && jours.motif === HORS_DE_PORTEE;
  const exces = p.projete - p.plafond;
  const n1 = p.anneePrecedente;
  const reduit = n1 !== null && faits.entreprise.debutActivite?.startsWith(String(n1.annee)) === true;

  return (
    <section className={st.carte} aria-labelledby={`${id}-titre`}>
      <div className={st.entete}>
        <h2 id={`${id}-titre`} className={st.titreCarte}>{titre}</h2>
        <Pastille ton={etat.ton}>{etat.mot}</Pastille>
      </div>
      <p className={st.portee}>Exercice {p.annee}</p>
      <p className={st.lab}>
        {horsDePortee ? 'Au-dessus du plafond de' : dessus ? 'Pour rester sous le plafond, pose' : 'Tu peux encore travailler'}
      </p>
      {horsDePortee
        ? <p className={st.num}><Montant>{eur(exces)}</Montant></p>
        : jours.statut === 'refuse'
          ? <p className={st.indication} style={{ marginTop: 6 }}>Pas de compte en jours&nbsp;: {jours.motif}.</p>
          : <p className={st.num}>{jours.valeur}&nbsp;jour{jours.valeur > 1 ? 's' : ''}</p>}
      <p className={st.indication}>
        {horsDePortee
          ? <>Ton année {p.annee}, projetée à <Montant>{eur(p.projete)}</Montant>, passe les{' '}
            <Montant>{eur(p.plafond)}</Montant> de son plafond, et <Montant>{eur(exces - p.attenduPlanning)}</Montant> de
            ce dépassement viennent de factures déjà envoyées&nbsp;: poser des jours n’y change rien. Seul leur
            paiement après le 31 décembre les ferait compter pour {p.annee + 1}.</>
          : dessus
          ? <>Ton année {p.annee}, projetée à <Montant>{eur(p.projete)}</Montant>, passe les{' '}
            <Montant>{eur(p.plafond)}</Montant> de son plafond.</>
          : telephone
            ? <>payés avant le 31 décembre{p.tarifMoyen !== null && <>, à <Montant>{eur(p.tarifMoyen)}</Montant> la journée en moyenne</>}.</>
            : <>payés avant le 31 décembre{p.tarifMoyen !== null && <>, au TJM moyen de l’année
              (<Montant>{eur(p.tarifMoyen)}</Montant>)</>}&nbsp;: en prévision, il reste <Montant>{eur(p.plafond - p.projete)}</Montant> sous
              les <Montant>{eur(p.plafond)}</Montant> de {p.annee}.</>}
      </p>

      <JaugeDuPlafond p={p} telephone={telephone} />

      <ul className={st.lignes}>
        <li className={st.li}><span className={st.liNom}>Encaissé au {jourEtMoisLong(aujourdhui, aujourdhui)}</span>
          <span className={st.liValeur}><Montant>{eur(p.encaisse)}</Montant></span></li>
        <li className={st.li}>
          {/* « Attendu », pas « À encaisser » : la carte du même écran nomme ainsi
              toutes les factures envoyées (9 000 € HT au jeu d'essai), et celle-ci
              ce qui en arrive avant le 31/12 (7 200 €) — lot 78. */}
          <span className={st.liNom}>Attendu d’ici le 31 décembre
            {!telephone && <small><Montant>{eur(p.attenduFactures)}</Montant> de factures envoyées,{' '}
              <Montant>{eur(p.attenduPlanning)}</Montant> de planning signé</small>}</span>
          <span className={st.liValeur}><Montant>{eur(p.attenduFactures + p.attenduPlanning)}</Montant></span>
        </li>
        <li className={st.li}><span className={st.liNom}>Ton année, projetée</span>
          <span className={st.liValeur}><Montant>{eur(p.projete)}</Montant></span></li>
        {telephone && (
          <li className={st.li}><span className={st.liNom}>Plafond {p.annee}</span>
            <span className={st.liValeur}><Montant>{eur(p.plafond)}</Montant></span></li>
        )}
      </ul>

      <p className={st.indication} style={{ marginTop: 10 }}>
        C’est l’encaissement qui compte, pas la facture&nbsp;: une facture de décembre payée en janvier compte pour
        l’année suivante.
      </p>

      {p.alerte === 'deux_annees' && (
        <>
          <p className={`${st.alerte} ${st.alerteRouge}`}>
            ▲ <span>Deux années de suite au-dessus&nbsp;: tu sortiras de la micro-entreprise le 1ᵉʳ janvier {p.annee + 1}.</span>
          </p>
          <p className={st.indication} style={{ marginTop: 8 }}>
            Ou laisse <Montant>{eur(p.projete - p.plafond)}</Montant> s’encaisser en janvier&nbsp;: c’est
            l’encaissement qui compte.
          </p>
        </>
      )}
      {p.alerte === 'annee_precedente' && (
        <p className={st.alerte}>
          ◇ <span>{p.annee - 1} a dépassé son plafond&nbsp;: si {p.annee} le dépasse aussi, tu sortiras de la
            micro-entreprise le 1ᵉʳ janvier {p.annee + 1}.</span>
        </p>
      )}

      {n1 !== null && n1.plafond.statut !== 'refuse' && (
        <div className={st.pied}>
          <p className={st.indication}>
            {n1.annee}&nbsp;: <Montant>{eur(n1.encaisse)}</Montant>, {n1.depasse ? 'au-dessus de' : 'sous'} son
            plafond{reduit ? ' réduit' : ''} de <Montant>{eur(n1.plafond.valeur)}</Montant>. Deux années de suite
            au-dessus te feraient sortir de la micro.
          </p>
        </div>
      )}
    </section>
  );
}

/** L'encaissé plein, l'attendu en pointillé, sur la piste du plafond. */
function JaugeDuPlafond({ p, telephone }: { readonly p: PlafondDeLAnnee; readonly telephone: boolean }) {
  const l = telephone ? 322 : 412;
  const echelle = Math.max(p.plafond, p.projete);
  const x = (v: number): number => Math.min(l, (v / echelle) * l);
  const encaisse = x(p.encaisse);
  const projete = x(p.projete);
  const marge = p.plafond - p.projete;
  const phrase = `Plafond ${p.annee} : ${eur(p.plafond)}. ${eur(p.encaisse)} encaissés, `
    + `${eur(p.attenduFactures + p.attenduPlanning)} à encaisser d’ici décembre, soit ${eur(p.projete)} ; `
    + (marge >= 0 ? `${eur(marge)} de marge prévue` : `${eur(-marge)} au-dessus, en prévision`);
  return (
    <svg className={st.graphe} viewBox={`0 0 ${l} 64`} role="img" aria-label={phrase} style={{ margin: '14px 0 6px' }}>
      {/* Calé à droite, au-dessus de la marge : centré sur un segment étroit
          (le projeté près du plafond), « 3 920 € de marge » sortait de la
          carte au jeu d'essai (contrôle du lot 30). */}
      <text className={st.texteMuet} x={marge >= 0 ? l : x(p.plafond) - 4} y={18}
        textAnchor="end" data-montant="">
        {marge >= 0 ? `${eur(marge)} de marge prévue` : `${eur(-marge)} au-dessus`}
      </text>
      <rect className={st.piste} x={0} y={26} width={l} height={12} rx={6} />
      {encaisse > 0 && <rect className={`${st.pisteVerte} ${st.trace}`} x={0} y={26} width={Math.max(12, encaisse)} height={12} rx={6} />}
      {projete - encaisse > 6 && (
        <rect className={`${st.barrePrevue} ${st.trace}`} x={encaisse + 3.75} y={26.75} width={projete - encaisse - 4.5} height={10.5} rx={5.25} />
      )}
      {marge < 0 && <line className={st.seuilBesoin} x1={x(p.plafond)} x2={x(p.plafond)} y1={20} y2={44} />}
      <text className={st.texteVert} x={0} y={58}>encaissé</text>
      {projete - encaisse > 60 && <text className={st.texteMuet} x={encaisse + 4} y={58}>à encaisser</text>}
      <text className={st.texteMuet} x={marge >= 0 ? l : x(p.plafond)} y={58} textAnchor="end">plafond</text>
    </svg>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   Sur une journée facturée
   ───────────────────────────────────────────────────────────────────────── */

const AVATARS = [st.k1, st.k2, st.k3] as const;

/**
 * « Sur mon HT de TJM, j'ai combien après toutes mes charges, que je peux me
 * verser » (décision 27) : une ligne par mission en cours, le tarif à gauche,
 * ce qui reste en vert. La colonne « dès octobre » n'existe que si le taux
 * légal change dans l'année qui vient.
 */
function CarteJournee({ telephone, onDetail }: { readonly telephone: boolean; readonly onDetail: () => void }) {
  const faits = useFaits((e) => e.faits);
  const r = useMemo(() => journeeFacturee(faits), [faits]);
  const id = useId();
  const aujourdhui = dateDuJour();
  /* « Après impôt », plus « Il te reste » (décision 38) : le nom du même
     reste dans l'équation du bénéfice, une journée à la fois. « À te verser »
     disait autre chose — ce que le compte permet de sortir aujourd'hui. */
  const indication = 'ce qui reste d’une journée, charges et impôt sur le revenu payés';
  return (
    <section className={`${st.carte} ${st.colonne}`} aria-labelledby={`${id}-titre`}>
      <div className={st.entete}>
        <h2 id={`${id}-titre`} className={st.titreCarte}>TJM&nbsp;: du brut au net</h2>
        {!telephone && <p className={st.indication}>{indication}</p>}
      </div>
      <p className={st.portee}>Prévisionnel 12 mois</p>
      {telephone && <p className={st.indication}>{indication}</p>}
      {r.statut === 'refuse' ? <p className={st.indication}>{r.motif}</p> : (() => {
        const j = r.valeur;
        const des = j.tauxEnsuite === null ? null : `dès ${moisSeul(j.tauxEnsuite.mois)}`;
        const premiere = j.missions[0];
        return (
          <>
            {telephone
              ? (
                <ul className={st.lignes}>
                  {j.missions.map((m, i) => (
                    <li key={m.missionId} className={st.li}>
                      <span className={`${st.avatar} ${AVATARS[i % 3]}`} aria-hidden="true">{initiales(m.clientNom)}</span>
                      <span className={st.liNom}><Montant>{eur(m.tjm)}</Montant> HT
                        <small>{m.libelle}{m.ensuite !== null && des !== null && <> · {des} <Montant>{eur(m.ensuite.reste)}</Montant></>}</small>
                      </span>
                      <span className={`${st.liValeur} ${st.reste}`} style={{ fontSize: 18 }}><Montant>{eur(m.maintenant.reste)}</Montant></span>
                    </li>
                  ))}
                </ul>
              )
              : (
                <div className={st.defile}>
                  <table className={st.tableau}>
                    <thead>
                      <tr><th scope="col">Mission</th><th scope="col" className={st.d}>Ta journée</th>
                        <th scope="col" className={st.d}>Après impôt</th>
                        {des !== null && <th scope="col" className={st.d}>{des.replace(/^d/u, 'D')}</th>}</tr>
                    </thead>
                    <tbody>
                      {j.missions.map((m, i) => (
                        <tr key={m.missionId}>
                          <th scope="row"><span className={st.qui}>
                            <span className={`${st.avatar} ${AVATARS[i % 3]}`} aria-hidden="true">{initiales(m.clientNom)}</span>
                            <span>{m.libelle}<small>{m.clientNom}{m.fin !== null && <>, jusqu’au {jourEtMoisLong(m.fin, aujourdhui)}</>}</small></span>
                          </span></th>
                          <td className={`${st.d} ${st.m}`}><Montant>{eur(m.tjm)}</Montant>&nbsp;HT</td>
                          <td className={`${st.d} ${st.m} ${st.reste} ${st.fort}`}><Montant>{eur(m.maintenant.reste)}</Montant></td>
                          {des !== null && <td className={`${st.d} ${st.m}`}>{m.ensuite === null ? '—' : <Montant>{eur(m.ensuite.reste)}</Montant>}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            <p className={st.indication} style={{ marginTop: 14 }}>
              {telephone
                ? <>Au taux légal de {moisSeul(j.taux.mois)}{j.taux.acre ? ', avec l’ACRE' : ''}
                  {j.tauxEnsuite !== null && <>&nbsp;; {des}, {j.taux.acre && !j.tauxEnsuite.acre ? 'sans elle' : `à ${taux(j.tauxEnsuite.total)}`}</>}.</>
                : <>Au taux légal de {moisSeul(j.taux.mois)}&nbsp;: {lireLeTaux(j.taux)}, et{' '}
                  <Montant>{eur(j.depensesParJour)}</Montant> de dépenses par journée facturée
                  {j.cfeParJour > 0 && <>, <Montant>{eur(j.cfeParJour)}</Montant> de CFE</>}.
                  {j.tauxEnsuite !== null && (j.taux.acre && !j.tauxEnsuite.acre
                    ? <> L’ACRE s’arrête le {finDuMois(decaler(j.tauxEnsuite.mois), aujourdhui)}&nbsp;: {des}, les cotisations passent à {taux(j.tauxEnsuite.cotisations)}.</>
                    : <> {des?.replace(/^d/u, 'D')}, le taux passe à {taux(j.tauxEnsuite.total)}.</>)}
                  {j.cfeSansAvis && <> La CFE {aujourdhui.slice(0, 4)} n’y est pas encore, faute d’avis.</>}</>}
            </p>
            <div className={st.pied}>
              {!telephone && premiere !== undefined && <p className={st.indication}><Montant>{surUneJournee(premiere.maintenant)}</Montant></p>}
              <button type="button" className={st.plus} aria-haspopup="dialog" onClick={onDetail}>Le détail d’une journée</button>
            </div>
          </>
        );
      })()}
    </section>
  );
}

/** Le mois d'avant : la fin de l'ACRE est le dernier jour du mois qui précède le changement. */
function decaler(m: Mois): Mois {
  const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 2, 1));
  return d.toISOString().slice(0, 7) as Mois;
}

/* ─────────────────────────────────────────────────────────────────────────
   Ce qu'il te faut
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Combien de jours il faut facturer pour vivre, au taux légal des mois qui
 * viennent : la fin de l'ACRE se lit AVANT d'arriver — 5,6 jours, puis 6,6.
 */
function CarteBesoin({ telephone }: { readonly telephone: boolean }) {
  const faits = useFaits((e) => e.faits);
  const id = useId();
  const j = useMemo(() => joursNecessaires(faits), [faits]);
  const plancher = useMemo(() => tarifPlancher(faits), [faits]);
  const objectif = useMemo(() => objectifEnNet(faits), [faits]);
  const pourObjectif = useMemo(() => tarifPourObjectif(faits), [faits]);
  const annee = Number(dateDuJour().slice(0, 4));
  const benefice = useMemo(() => beneficeNetDeLAnnee(faits, annee), [faits, annee]);
  // Sur les mois entiers, comme le héros et la Synthèse (lot 78) : la même règle, le même nombre.
  const entiers = useMemo(
    () => (benefice.statut === 'refuse' ? null : resultatParMoisEntier(faits, benefice.valeur.du, new Date())),
    [faits, benefice]
  );
  const parMois = entiers === null || entiers.statut === 'refuse' ? null : entiers.valeur.parMois;
  // Sans parts fiscales, l'impôt n'est pas calculé et ce bénéfice est celui d'avant impôt : la jauge le dit.
  const apresImpot = benefice.statut !== 'refuse' && benefice.valeur.composition.impot !== null;
  const lien = <a className={st.plus} href="#/reglages/reserve">Changer mon besoin</a>;

  return (
    <section className={st.carte} aria-labelledby={`${id}-titre`}>
      <div className={st.entete}>
        <h2 id={`${id}-titre`} className={st.titreCarte}>CA cible et TJM plancher</h2>
        {!telephone && lien}
      </div>
      <p className={st.portee}>Prévisionnel 12 mois</p>
      {j.statut === 'refuse' ? <p className={st.indication}>{j.motif}</p> : (() => {
        const [p0, p1] = j.valeur.periodes;
        if (p0 === undefined) return null;
        const fixes = j.valeur.depensesMensuelles + j.valeur.cfeMensuelle;
        return (
          <>
            <p className={st.lab}>Jours à facturer par mois</p>
            <p className={st.num}>{dixieme(p0.jours)}&nbsp;jours</p>
            <p className={st.indication}>
              {p1 !== undefined && <>puis {dixieme(p1.jours)}{telephone ? '' : ' jours'} dès {moisSeul(p1.du)}
                {p0.acre && !p1.acre ? (telephone ? ', sans l’ACRE' : ', quand l’ACRE s’arrête') : ''}. </>}
              Pour te verser{telephone ? '' : ' tes'} <Montant>{eur(j.valeur.besoin)}</Montant> et payer
              {telephone ? '' : ' tes'} <Montant>{eur(fixes)}</Montant> de dépenses
              {j.valeur.cfeMensuelle > 0 && ' et de CFE'}&nbsp;: <Montant>{eur(p0.caMensuel)}</Montant> de chiffre
              d’affaires par mois{!telephone && <> au tarif de tes contrats (<Montant>{eur(j.valeur.tarif)}</Montant>)</>}
              {p1 !== undefined && !telephone && <>, <Montant>{eur(p1.caMensuel)}</Montant> dès {moisSeul(p1.du)}</>}.
              {j.valeur.avantImpot && ' Avant impôt : il ne se calcule pas sans tes parts fiscales.'}
            </p>
            <JaugeDuBesoin
              besoin={j.valeur.besoin} parMois={parMois} apresImpot={apresImpot} annee={annee} telephone={telephone}
              objectif={objectif.statut === 'refuse' ? null : objectif.valeur.netParMois}
            />
          </>
        );
      })()}
      <ul className={st.lignes}>
        <li className={st.li}>
          <span className={st.liNom}>TJM plancher — couvre ton besoin
            <small>{plancher.statut === 'refuse' ? plancher.motif
              : telephone ? 'le plus bas qui couvre tes douze mois à venir'
                : `Le plus bas qui couvre tes douze mois à venir : besoin, dépenses et charges au taux légal de chaque mois, sur ${formaterJours(plancher.valeur.joursFacturables)} jours facturables, tes jours de repos retirés.`}</small>
          </span>
          {plancher.statut !== 'refuse' && <span className={st.liValeur}><Montant>{eur(plancher.valeur.tarif)}</Montant></span>}
        </li>
        {/* Absente sans objectif (planche P6) : la ligne suivante dit déjà où
            le fixer, et un tarif pour un objectif qui n'existe pas n'en est pas un. */}
        {pourObjectif.statut !== 'refuse' && (
          <li className={st.li}>
            <span className={st.liNom}>TJM pour ton objectif
              <small>ce qu’il faut pour atteindre <Montant>{eur(pourObjectif.valeur.netParMois)}</Montant> par mois {j.statut !== 'refuse' && j.valeur.avantImpot ? 'avant' : 'après'} impôt
                {!telephone && <>, sur les mêmes {formaterJours(pourObjectif.valeur.joursFacturables)} jours facturables</>}</small>
            </span>
            <span className={st.liValeur}>
              <Montant>{pourObjectif.statut === 'hypothese' ? <>≈&nbsp;</> : null}{eur(pourObjectif.valeur.tarif)}</Montant>
            </span>
          </li>
        )}
        <li className={st.li}>
          {/* « En net » ne disait pas quoi : l'impôt y est retiré quand il se calcule (lot 78).
              Le drapeau est celui des douze mois à venir (`joursNecessaires`),
              l'horizon de ces deux lignes — pas celui de l'année écoulée. */}
          <span className={st.liNom}>Ton objectif, {j.statut !== 'refuse' && j.valeur.avantImpot ? 'avant' : 'après'} impôt
            <small>{objectif.statut === 'refuse' ? objectif.motif
              : <><Montant>{eur(objectif.valeur.objectif)}</Montant>
                {telephone ? ' sur douze mois te laissent, par mois' : ' de chiffre d’affaires sur les douze mois à venir, une fois tout payé : par mois'}</>}</small>
          </span>
          {objectif.statut !== 'refuse' && <span className={st.liValeur}><Montant>≈&nbsp;{eur(objectif.valeur.netParMois)}</Montant></span>}
        </li>
      </ul>
      {telephone && lien}
    </section>
  );
}

/** Ton bénéfice par mois, sur la piste du besoin et de l'objectif — deux repères libellés sur le trait. */
function JaugeDuBesoin(
  { besoin, parMois, apresImpot, objectif, annee, telephone }: {
    readonly besoin: number; readonly parMois: number | null; readonly apresImpot: boolean; readonly objectif: number | null;
    readonly annee: number; readonly telephone: boolean;
  }
) {
  const l = telephone ? 322 : 412;
  const max = Math.ceil((Math.max(besoin, parMois ?? 0, objectif ?? 0) * 1.3) / 1000) * 1000;
  const x = (v: number): number => Math.max(0, Math.min(l, (v / max) * l));
  /* Décision 38 : « résultat net » désignait tantôt l'avant-impôt, tantôt
     l'après ; la jauge l'écrivait encore après le lot 77, que le vérificateur
     ne voyait pas — son jeu n'a pas de planning, et la carte s'y abstient. */
  const nom = apresImpot ? 'bénéfice après impôt' : 'bénéfice avant impôt';
  const phrase = `Par mois : ${parMois === null ? 'pas encore de bénéfice' : `ton ${nom} de ${annee}, ${eur(parMois)},`} `
    + `${parMois !== null && parMois >= besoin ? 'dépasse' : 'face à'} ton besoin de ${eur(besoin)}`
    + (objectif === null ? '' : ` ; ton objectif en laisserait ${eur(objectif)}`);
  return (
    <svg className={st.graphe} viewBox={`0 0 ${l} 70`} role="img" aria-label={phrase} style={{ margin: '16px 0 8px' }}>
      <rect className={st.piste} x={0} y={30} width={l} height={12} rx={6} />
      {parMois !== null && parMois > 0 && <rect className={`${st.pisteVerte} ${st.trace}`} x={0} y={30} width={Math.max(12, x(parMois))} height={12} rx={6} />}
      <line className={st.seuilBesoin} x1={x(besoin)} x2={x(besoin)} y1={22} y2={50} />
      <text className={st.texteAmbre} x={x(besoin)} y={15} textAnchor="middle">besoin</text>
      {objectif !== null && objectif > 0 && (
        <>
          <line className={st.seuilObjectif} x1={x(objectif)} x2={x(objectif)} y1={22} y2={50} />
          <text className={st.texteMuet} x={x(objectif)} y={15} textAnchor="middle">objectif</text>
        </>
      )}
      {parMois !== null && parMois > 0 && (
        <text className={st.texteVert} x={Math.max(x(parMois), telephone ? 130 : 220)} y={64} textAnchor="end">
          {telephone ? `${apresImpot ? 'après' : 'avant'} impôt, par mois` : `${nom}, par mois, ${annee}`}
        </text>
      )}
    </svg>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   Ce qu'on te doit, l'an passé
   ───────────────────────────────────────────────────────────────────────── */

const TRANCHES: Readonly<Record<Anciennete, { readonly nom: string; readonly signe: string; readonly teinte: TeintePart }>> = {
  non_echue: { nom: 'Pas encore dues', signe: '◇', teinte: 'ambre' },
  retard_1_30: { nom: '1 à 30 jours de retard', signe: '▲', teinte: 'rouge' },
  retard_31_60: { nom: '31 à 60 jours', signe: '▲', teinte: 'rouge' },
  retard_au_dela: { nom: 'Au-delà de 60 jours', signe: '▲', teinte: 'rouge' }
};

const factures = (n: number): string => (n === 0 ? 'aucune' : `${n} facture${n > 1 ? 's' : ''}`);

/** Le reste à encaisser rangé par retard : en route, ou à relancer. */
function CarteDoit({ telephone }: { readonly telephone: boolean }) {
  const faits = useFaits((e) => e.faits);
  const id = useId();
  const tranches = useMemo(() => encoursParAnciennete(faits), [faits]);
  const total = tranches.reduce((t, x) => t + x.montant, 0);
  const nombre = tranches.reduce((t, x) => t + x.nombre, 0);
  const enRetard = tranches.filter((x) => x.anciennete !== 'non_echue').reduce((t, x) => t + x.nombre, 0);
  return (
    <section className={st.carte} aria-labelledby={`${id}-titre`}>
      <div className={st.entete}>
        {/* « À encaisser », le nom de cette notion partout (lot 70, P2) : le
            Facturier disait « Reste à rentrer », l'Analyse « Créances
            clients », pour les mêmes factures. */}
        <h2 id={`${id}-titre`} className={st.titreCarte}>À encaisser</h2>
        {enRetard > 0
          ? <Pastille ton="retard">{telephone ? `▲ ${enRetard > 1 ? `${enRetard} relances` : 'Une relance'}`
            : `▲ ${enRetard > 1 ? `${enRetard} relances` : 'Une relance'} à faire`}</Pastille>
          : total > 0 && <Pastille ton="ok">● Rien en retard</Pastille>}
      </div>
      <p className={st.portee}>Situation au {jourEtMoisLong(dateDuJour(), dateDuJour())}</p>
      <p className={st.num} style={{ marginTop: 0 }}><Montant>{eur(total)}</Montant> <small>HT</small></p>
      {total <= 0
        ? <p className={st.indication}>Rien ne t’est dû&nbsp;: toutes tes factures envoyées sont payées.</p>
        : (
          <>
            {!telephone && (
              <p className={st.indication}>
                {nombre > 1 ? `${nombre} factures envoyées et pas encore payées` : 'Une facture envoyée et pas encore payée'},
                rangées par retard.
              </p>
            )}
            <BarreRepartition
              parts={tranches.map((t) => ({ cle: t.anciennete, montant: t.montant, teinte: TRANCHES[t.anciennete].teinte }))}
              libelle={`${eur(total)} dus : ${tranches.map((t) => `${TRANCHES[t.anciennete].nom.toLowerCase()} ${eur(t.montant)}`).join(', ')}`}
            />
            <dl className={`${st.leg} ${st.legSansFilet}`}>
              {tranches.map((t) => (
                <div key={t.anciennete}>
                  <dt>
                    <i className={st.signe} style={{ color: t.anciennete === 'non_echue' ? 'var(--amber)' : 'var(--red)' }} aria-hidden="true">
                      {TRANCHES[t.anciennete].signe}
                    </i>
                    {TRANCHES[t.anciennete].nom}
                  </dt>
                  <dd className={t.montant === 0 ? st.vide : undefined}>
                    <Montant>{eur(t.montant)}</Montant><small>{factures(t.nombre)}</small>
                  </dd>
                </div>
              ))}
            </dl>
            <div className={st.pied}>
              {!telephone && <p className={st.indication}>Les quatre font ton reste à encaisser.</p>}
              {enRetard > 0 && (
                <a className={st.plus} href="#/factures">{enRetard > 1 ? 'Voir les factures en retard' : 'Voir la facture en retard'}</a>
              )}
            </div>
          </>
        )}
    </section>
  );
}

/** Même période, pas l'année entière ; refusé sous douze mois, et dit quand. */
function CarteAnPasse({ telephone, periode }: { readonly telephone: boolean; readonly periode: Periode }) {
  const faits = useFaits((e) => e.faits);
  const id = useId();
  const c = useMemo(() => comparaisonAnPasse(faits, new Date(), periode), [faits, periode]);
  const aujourdhui = dateDuJour();
  const annee = Number(periode.debut.slice(0, 4));
  const libelle = periode.pas === 'exercice' ? null : libellePeriode(periode);
  const libelleAnPasse = libelle === null ? null : libellePeriode({ ...periode, debut: `${annee - 1}${periode.debut.slice(4)}` as Mois });
  return (
    <section className={st.carte} aria-labelledby={`${id}-titre`}>
      <div className={st.entete}>
        <h2 id={`${id}-titre`} className={st.titreCarte}>Comparaison N−1</h2>
        {c.statut === 'refuse' && periode.pas !== 'creation' && <Pastille ton="neutre">○ À venir</Pastille>}
      </div>
      <p className={st.portee}>{etiquettePeriode(periode)}</p>
      {c.statut === 'refuse'
        ? <p className={st.indication} style={{ color: 'var(--text)', fontWeight: 600 }}>{c.motif}</p>
        : null}
      {!telephone && (
        <p className={st.indication} style={{ margin: '8px 0 10px' }}>
          {c.statut === 'refuse' ? 'Elle mettra' : 'Elle met'} côte à côte la période choisie et la même l’an passé,
          coupées au même jour si elle est en cours&nbsp;: ce que tu as encaissé et les jours travaillés.
        </p>
      )}
      {(!telephone || c.statut !== 'refuse') && periode.pas !== 'creation' && (
        <ul className={st.lignes}>
          <li className={st.li}>
            <span className={st.liNom}>Encaissé<small>{libelle === null ? `${annee} contre ${annee - 1}` : `${libelle} contre ${libelleAnPasse}`}{c.statut !== 'refuse' && c.valeur.cetteAnnee.au === aujourdhui ? `, au ${jourEtMoisLong(aujourdhui, aujourdhui)}` : ''}</small></span>
            <span className={`${st.liValeur} ${c.statut === 'refuse' ? st.vide : ''}`}>
              {c.statut === 'refuse' ? '—' : <><Montant>{eur(c.valeur.cetteAnnee.encaisse)}</Montant> contre{' '}
                <Montant>{eur(c.valeur.anPasse.encaisse)}</Montant></>}
            </span>
          </li>
          <li className={st.li}>
            <span className={st.liNom}>Jours travaillés<small>au planning, même période</small></span>
            <span className={`${st.liValeur} ${c.statut === 'refuse' ? st.vide : ''}`}>
              {c.statut === 'refuse' ? '—' : `${dixieme(c.valeur.cetteAnnee.jours)} contre ${dixieme(c.valeur.anPasse.jours)}`}
            </span>
          </li>
        </ul>
      )}
      {c.statut !== 'refuse' && c.valeur.anPasse.debutActivite !== null && (
        <p className={st.indication}>
          L’an passé est ton année de création&nbsp;: l’activité y commence le{' '}
          {jourEtMoisLong(c.valeur.anPasse.debutActivite, aujourdhui)}. La comparaison porte donc sur moins de jours
          d’activité l’an passé que cette année.
        </p>
      )}
    </section>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   Tes clients et tes missions
   ───────────────────────────────────────────────────────────────────────── */

function SectionClients(
  { periode, telephone, mois }: { readonly periode: Periode; readonly telephone: boolean; readonly mois: Mois }
) {
  const faits = useFaits((e) => e.faits);
  /* Les missions se lisent sur les mois DESSINÉS (planning à venir compris,
     comme avant le lot 52 quater sur l'année) ; l'encaissé, sur les mois
     écoulés de la période. */
  const dessines = useMemo(() => moisDessines(faits, periode), [faits, periode]);
  const bornes = useMemo(() => bornesDeLaPeriode(faits, periode), [faits, periode]);
  const previsions = useMemo(() => previsionDuMoisParMission(faits, mois), [faits, mois]);
  const id = useId();
  return (
    <>
      <div className={st.section}>
        <h2 id={`${id}-section`}>Tes clients et tes missions</h2>
        <p className={st.indication}>{etiquettePeriode(periode)} · d’où vient ce que tu encaisses, et ce que chaque mission produit au planning.</p>
      </div>
      <div className={st.rangee}>
        <CarteMissions faits={faits} bornes={dessines} libelle={libellePeriode(periode)} telephone={telephone} />
        <CarteEncaisse faits={faits} bornes={bornes} libelle={libellePeriode(periode)} />
      </div>
      <CartePrevision previsions={previsions} mois={mois} />
    </>
  );
}

/**
 * Ce que chaque mission rapporte, face à ce qu'elle prend de temps — trié par
 * euro-jour : une mission qui pèse 15 % du chiffre d'affaires en consommant
 * 40 % du temps est un problème que sa part ne montre pas.
 */
function CarteMissions(
  { faits, bornes, libelle, telephone }: {
    readonly faits: Faits; readonly bornes: Bornes | null; readonly libelle: string; readonly telephone: boolean;
  }
) {
  const id = useId();
  const rapports = useMemo(() => (bornes === null ? [] : rapportParMissionEntre(faits, bornes.du, bornes.au)), [faits, bornes]);
  const aVenir = bornes !== null && bornes.au >= moisCourant();
  const missions = new Map(faits.missions.map((m) => [m.id, m]));
  let rang = 0;
  const avatar = (missionId: string): string => {
    const m = missions.get(missionId);
    if (m === undefined || m.statut !== 'active') return st.k0 ?? '';
    rang += 1;
    return AVATARS[(rang - 1) % 3] ?? '';
  };
  return (
    <section className={st.carte} aria-labelledby={`${id}-titre`}>
      <div className={st.entete}>
        <h2 id={`${id}-titre`} className={st.titreCarte}>Rentabilité par mission</h2>
        {/* La base se dit, téléphone compris : sur l'exercice en cours, les jours
            comptent le planning jusqu'à décembre. « Réalisé » sur 28,5 j de la
            Refonte contredisait les 15,5 j faits que l'onglet Missions affiche
            le même jour — deux nombres justes, dont un mal nommé. */}
        <p className={st.indication}>
          au planning, {libelle}{aVenir ? ', mois à venir compris' : ''}{!telephone && ' — de la mieux payée à la moins bien'}
        </p>
      </div>
      {rapports.length === 0
        ? <p className={st.indication}>Aucune journée au planning sur la période ({libelle}).</p>
        : telephone
          ? (
            <ul className={st.lignes}>
              {rapports.map((r) => {
                const m = missions.get(r.missionId);
                return (
                  <li key={`${r.missionId}-${r.entiteId}`} className={st.li}>
                    <span className={`${st.avatar} ${avatar(r.missionId)}`} aria-hidden="true">{initiales(m?.clientNom ?? r.libelle)}</span>
                    <span className={st.liNom}>{r.libelle}
                      <small>{dixieme(r.jours)} j · <Montant>{eur(r.produit)}</Montant> · {Math.round(r.partDuTemps * 100)}&nbsp;% du temps</small>
                    </span>
                    <span className={st.liValeur}>{r.parJour === null ? '—' : <Montant>{eur(r.parJour)}</Montant>}</span>
                  </li>
                );
              })}
            </ul>
          )
          : (
            <div className={st.defile}>
              <table className={st.tableau}>
                <caption className={st.horsEcran}>Missions, {libelle}, de la mieux à la moins bien rémunérée par journée</caption>
                <thead>
                  <tr><th scope="col">Mission</th><th scope="col" className={st.d}>Jours</th>
                    <th scope="col" className={st.d}>Au planning</th><th scope="col" className={st.d}>Par jour</th>
                    <th scope="col" style={{ paddingLeft: 16 }}>Part du temps</th></tr>
                </thead>
                <tbody>
                  {rapports.map((r) => {
                    const m = missions.get(r.missionId);
                    return (
                      <tr key={`${r.missionId}-${r.entiteId}`}>
                        <th scope="row"><span className={st.qui}>
                          <span className={`${st.avatar} ${avatar(r.missionId)}`} aria-hidden="true">{initiales(m?.clientNom ?? r.libelle)}</span>
                          <span>{r.libelle}{m !== undefined && <small>{m.clientNom}</small>}</span>
                        </span></th>
                        <td className={`${st.d} ${st.m}`}>{dixieme(r.jours).replace(/,0$/u, '')}</td>
                        <td className={`${st.d} ${st.m}`}><Montant>{eur(r.produit)}</Montant></td>
                        <td className={`${st.d} ${st.m}`}>{r.parJour === null ? '—' : <Montant>{eur(r.parJour)}</Montant>}</td>
                        <td style={{ paddingLeft: 16 }}>
                          <span className={st.part2}>{Math.round(r.partDuTemps * 100)}&nbsp;%
                            <i aria-hidden="true"><b style={{ width: `${Math.round(r.partDuTemps * 100)}%` }} /></i></span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
    </section>
  );
}

/**
 * D'où vient ce que tu encaisses — la dépendance client, en euros et sur
 * l'année : perdre un client qui pèse 60 % ne se rattrape pas en un trimestre.
 * Aucun seuil n'est posé : les parts sont dites, le lecteur juge.
 */
function CarteEncaisse(
  { faits, bornes, libelle }: { readonly faits: Faits; readonly bornes: Bornes | null; readonly libelle: string }
) {
  const id = useId();
  const poids = useMemo(() => (bornes === null ? [] : poidsParClientEntre(faits, bornes.du, bornes.au)), [faits, bornes]);
  const teintes: readonly TeintePart[] = ['vert', 'vertLeger', 'retrait'];
  const points = [st.vert, st.vertLeger, st.retrait];
  const resume = `Encaissé, ${libelle} : ${poids.map((p) => `${p.nom} ${eur(p.montant)}, ${Math.round(p.part * 100)} %`).join(' ; ')}`;
  return (
    <section className={st.carte} aria-labelledby={`${id}-titre`}>
      <div className={st.entete}>
        <h2 id={`${id}-titre`} className={st.titreCarte}>CA encaissé par client</h2>
      </div>
      {poids.length === 0
        ? <p className={st.indication}>Aucun encaissement sur la période ({libelle})&nbsp;: la dépendance client ne se mesure pas.</p>
        : (
          <>
            <BarreRepartition
              parts={poids.map((p, i) => ({ cle: p.nom, montant: p.montant, teinte: teintes[Math.min(i, 2)] ?? 'retrait' }))}
              libelle={resume}
            />
            <ul className={st.lignes}>
              {poids.map((p, i) => (
                <li key={p.nom} className={st.li}>
                  <i className={`${st.point} ${points[Math.min(i, 2)] ?? ''}`} aria-hidden="true" />
                  <span className={st.liNom}>{p.nom}
                    <small><span>{Math.round(p.part * 100)}&nbsp;%</span>{i === 0 ? ' de ton encaissé' : ''}</small>
                  </span>
                  <span className={st.liValeur}><Montant>{eur(p.montant)}</Montant></span>
                </li>
              ))}
            </ul>
          </>
        )}
    </section>
  );
}
