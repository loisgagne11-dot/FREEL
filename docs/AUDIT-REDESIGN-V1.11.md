# Audit de refonte — Freel V1.11

**Date** : 26 juillet 2026
**Objet** : recréer les 6 écrans du handoff design `design_handoff_freel_v1.11` dans une stack cible responsive PC + mobile, à partir de la base de code existante.
**Méthode** : orchestration de 6 agents spécialisés. Aucun code produit à ce stade.

Les neuf rapports détaillés qui ont produit cette synthèse ont été retirés du
dépôt le 12/08/2026 : leur substance est ici, et 400 Ko d'analyses figées
n'aidaient plus à travailler. Ils restent consultables dans l'historique git :

```
git show 9d97b6b:docs/audit/07-critique-technique.md
```

Ils portaient :

| # | Rapport | Périmètre |
|---|---|---|
| 01 | [`01-vision.md`](./audit/01-vision.md) | Vision, modèle de données, règles de calcul |
| 02 | [`02-inventaire-existant.md`](./audit/02-inventaire-existant.md) | Cartographie du monolithe existant |
| 03 | [`03-design-system.md`](./audit/03-design-system.md) | 53 tokens, 4 palettes, 8 media queries, shell |
| 04 | [`04-audit-cablage.md`](./audit/04-audit-cablage.md) | Analyse d'écart existant → cible |
| 05 | [`05-spec-ecrans.md`](./audit/05-spec-ecrans.md) | Spécification d'implémentation des 6 écrans |
| 06 | [`06-critique-comptable.md`](./audit/06-critique-comptable.md) | Revue de conformité micro-BNC |
| 07 | [`07-critique-technique.md`](./audit/07-critique-technique.md) | Revue d'architecture |

---

## Le constat qui commande tous les autres

Trois agents, partis de trois angles différents, ont convergé sur un même point sans se concerter :

- L'**expert-comptable** constate que l'app **affiche des affirmations fausses** : « Barèmes 2026 à jour · vérifiés le 11 juil. 2026 » alors que la couche système déclare `bareme:'2025'` ; « TVA déductible 760 € » alors que l'utilisateur est en franchise en base et n'a droit à rien ; bascule TVA à 37 500 € présentée comme une « obligation légale » alors que ce n'est pas le seuil qui déclenche l'assujettissement immédiat.
- Le **Reconcepteur d'écrans** découvre que les coquilles HTML d'**Outils et Config ne chargent ni `freel-etat.js` ni `freel-depenses.js`** — ces deux écrans ne sont branchés à **aucun** store, alors que Config prétend « piloter tous les calculs de l'app ».
- L'**architecte** mesure **1 825 objets `style:{}` et 2 796 appels `el()`**, et des constantes numériques dispersées dans la couche de présentation.

Ces trois observations sont le même fait vu de trois côtés : **l'affichage n'est pas dérivé de l'état.** Chaque écran réaffirme des nombres qu'il détient en propre. C'est pour cela que le taux de cotisations URSSAF existe en quatre valeurs concurrentes, que Config est un panneau de réglages qui ne règle rien, et que l'app peut certifier une conformité qu'elle ne vérifie pas.

**La conséquence est un risque de conformité, mais la cause est architecturale.** Une refonte qui traiterait les nombres faux un par un dans l'UI les reproduirait. Une refonte qui installe une source unique de vérité les élimine par construction. C'est ce qui justifie l'ordre de marche proposé en partie 5 : le noyau de calcul avant tout écran.

---

## 1. Synthèse de la vision lue

### Ce que Freel est

Le poste de pilotage d'un indépendant en **micro-BNC français**. L'app répond à quatre questions, dans cet ordre de priorité :

1. **Combien puis-je me verser sans me mettre en danger ?**
2. Que dois-je à l'URSSAF et au fisc, et quand ?
3. Où en suis-je de mes seuils (plafond micro, seuils de TVA) ?
4. Ma comptabilité tient-elle ? (justificatifs, rapprochement bancaire, livre des recettes)

**Six écrans** : Pilote · Activité & congés · Argent · Achats · Outils · Config.

### L'architecture voulue

Une **source unique de vérité**, avec séparation stricte entre **faits saisis** et **valeurs dérivées**. Deux stores : `freel-etat.js` (financier) et `freel-depenses.js` (dépenses et rapprochement). Le dérivé n'est jamais stocké.

Le cœur du calcul :

```
dispo()    = solde − provisions()
versable() = max(0, dispo() − reserve)
```

Et l'invariant de conformité central, correctement câblé dans `freel-depenses.js:117-121` : **la TVA n'est récupérable que si `piece === true`**. Pas de justificatif, pas de récupération. C'est la bonne règle, et c'est la meilleure idée du modèle.

### La couche transverse

- **4 palettes commutables** (`data-theme` : `sombre` / `nuit` / `clair` / `calme`), appliquées avant le premier rendu pour éviter le flash. 53 tokens, dont 41 rethémés.
- **Couche « indicateurs système »** : 4 pastilles (Cloud, Documents, Qonto, Palette).
- **Alertes à deux niveaux** : badge par onglet, puis panneau « À traiter » filtré par écran — et non filtré sur Pilote, qui montre tout.
- **Motif « texte replié derrière un i »** : tout texte d'explication de plus de 70 caractères passe derrière un bouton `.info`.

### Le responsive, tel qu'exigé

| Régime | Comportement |
|---|---|
| **Portrait ≤ 760 px** | Dock flottant en pilule centrée en bas, `backdrop-filter: blur(16px)`, rayon 100 px. **Seul l'onglet actif porte son libellé** (six onglets dans 340 px). Barre du haut sur un rang. Tableaux larges à défilement horizontal dans leur carte. Config en grille 2 colonnes (236 px au lieu de ~700). |
| **Intermédiaire** | 1150 px : « Exporter » se réduit à son icône. 1320 px : les libellés des pastilles système disparaissent. |
| **Desktop** | Rail latéral 212 px, grille 12 colonnes, panneau latéral 580 px. |

**Exigence vérifiable** : aucun débordement horizontal de page à 390 px, sur les six écrans.

### Le statut réel du bundle

Le handoff le dit lui-même : **« Ce n'est pas du code de production à copier tel quel. »** Les écrans JSX sont transpilés par Babel dans le navigateur — les prototypes chargent **4 327 910 octets de JS** (React dev + Babel standalone à 2,99 Mo) avant la première ligne d'application. Les données de démo (`FACTS`, `seedExpenses`, `seedBank`, `FLOW`, `CA`, `CAP`, `allTodos()`) sont à remplacer, et `TODAY = 2026-06-10` est figé.

### Ce que la cible ne tranche pas

Six décisions produit restent ouvertes, et **quatre d'entre elles portent sur des nombres opposables** (détaillées en partie 4.1) : le taux URSSAF canonique, le facteur `× 1,56`, la sémantique de `provisions()`, l'emplacement de la réserve. S'y ajoutent le sort de la section « Propositions Claude Code » (roadmap interne laissée dans le proto ?) et deux blocs de code mort dans la cible elle-même (`Charges()` dans Activité, `tpl-time`/`tpl-real` dans Pilote).

---

## 2. Écrans : complétude existant vs cible

### 2.1 La topologie change

L'existant a six écrans, la cible en a six — **mais pas les mêmes**. Ce n'est pas un reskin, c'est une redistribution.

| Écran CIBLE | Porté aujourd'hui par | Nature du travail |
|---|---|---|
| **Pilote** | Cockpit (`renderCockpit:23124`, hero `:16092`, indicateurs `:15163`) | Recâblage + assemblage neuf |
| **Activité & congés** | Activité (`renderActivite:23219`) + calendrier congés en **modale** (`showMonthCongesModal:10679`) | Remonter le calendrier en composant de page ; rapatrier occupation et DSO depuis Cockpit |
| **Argent** | Trésorerie (`renderTresorerie:21798`) **+** Finances (`renderFinances:18081`) | Fusion propre de deux écrans entiers — correspondance quasi 1:1 avec les sous-onglets `tres`/`perf` |
| **Achats** | **Aucun écran dédié** — réparti entre Trésorerie (import bancaire `:10197`, rapprochement `:10381`) et une modale du FAB (`showChargeModal:10016`) | Extraction et création d'écran |
| **Outils** | Dispersé : simulateurs IR/CFE **dans Config** (`:8692`, `:8855`), CRA en modale FAB (`:12671`) | Les 3 simulateurs doivent **sortir** de Config |
| **Config** | Config (4 sous-onglets) **+** une partie de Compte | Les simulateurs sortent, le contenu de Compte entre |
| *(sans destination)* | **Compte** (`renderCompte:23253`) | L'écran **disparaît** de la nav à 6 onglets — à retirer, pas à reskiner |

Un seul écran cible (**Argent**) correspond à une fusion propre. Les cinq autres impliquent une redistribution fine de fonctions venant de 3 à 4 écrans existants différents.

### 2.2 Complétude

| Écran cible | Complétude | Déjà là | Manque | Verdict |
|---|---|---|---|---|
| **Pilote** | ~35 % | Chiffres clés, alertes seuils (`computeAlerts:6129`), timeline | Carte « Décisions du jour » sur requête réelle, curseur réserve unifié, feuilles latérales | À recâbler |
| **Activité & congés** | ~55 % | Missions, factures, occupation (`tauxOccupation:6510`), DSO par client | Calendrier **intégré en page** — la fonction candidate `renderCongesCalendar:15597` est du **code mort**, jamais appelée | À recâbler |
| **Argent** | ~60 % | Solde, mouvements, provisions, échéancier `CHARGE_TYPES`, graphe CA Prévu/Réalisé/Encaissé avec toggle Mensuel/Cumulé | Enveloppes de provision au sens cible, modales de déclaration conformes, taux canonique unique | À recâbler *(le plus complet)* |
| **Achats** | ~40 % | 14 catégories de dépense, saisie montant/TVA/récurrence, rapprochement automatique | **Justificatif**, champ fournisseur, état de rapprochement explicite stocké | À recâbler **+ compléter** |
| **Outils** | ~80 % | IR par tranches, CFE, comparateur de versement libératoire, **et le générateur de CRA (lot P)** | Le troisième onglet du handoff, « Compte pro & banque » — chez nous, l'import de relevé est un onglet d'**Achats** et non d'Outils | Deux onglets sur trois |
| **Config** | ~50 % *(65 % avec Compte)* | Régime fiscal, ACRE, livre des recettes (`:3603`), export FEC (`:3643`), sync Supabase | Section Réserve & versements, bandeau fraîcheur barème, fusion avec Compte | À recâbler |

**Aucun écran n'est à créer de zéro.** Chacun a un socle de calcul ou d'UI réel. Le travail dominant est la redistribution et le complément.

### 2.3 Ce qui existe déjà et qu'il ne faut pas recréer

Trois éléments que l'audit a identifiés comme des faux manques :

- Le **graphe CA réalisé vs encaissé** existe (`mainChart` dans Finances/Évolution, `:18121-18134`) — à **relocaliser** vers Argent > Performance, pas à écrire.
- Le mécanisme d'**onglets de section** est vivant et fonctionnel (`ACTIVITE_TAB`, `FINANCES_TAB`, `CONFIG_TAB`) — socle à harmoniser visuellement.
- Le **calendrier mensuel** de `showMonthCongesModal:10679` est un vrai calendrier avec pastilles par jour et bascule activité/congés — mal exposé (en modale), pas absent.

---

## 3. Fonctions manquantes

### 3.1 Bloquant — sans elles, l'app n'est pas fonctionnelle ou pas conforme

| Fonction | Écran | Pourquoi | Effort |
|---|---|---|---|
| **Justificatif de dépense** (fichier réel) + invariant « pas de TVA sans pièce » | Achats | Déduction sans preuve = risque en contrôle. C'est un invariant explicite de la cible, et le champ n'existe pas dans l'existant (0 occurrence, 2 formulations testées) | M |
| **Arbitrage du taux URSSAF + réserve unifiée** pilotant `versable()` | Pilote | La promesse centrale de l'app. Câbler par-dessus des formules contradictoires reproduirait le bug historique 3 010 €/3 180 € | S *(surtout décision produit)* |
| **Requête réelle derrière `allTodos()`** | Pilote | Sans elle, l'écran qui est la raison d'être du redesign affiche une carte factice. Aujourd'hui : des constantes du shell | M |
| **État de rapprochement explicite et stocké** (`matched`/`pending`/`nobank`) | Achats | `reconcileTransactions:10381` réconcilie par candidats mais ne pose aucun état persistant, consultable ni corrigeable. « Chaque opération est rapprochée » n'est donc pas vérifiable | M |
| **Livre des recettes conforme** — `paidAt` + `modeReglement`, journal en ajout seul | Argent/Config | *Ajouté par l'expert-comptable :* c'est la **seule obligation comptable du régime**, et elle est bâclée (voir 4.2 R2) | M |
| **Migration des données `freel_v50_*`** | Transverse | *Élevé en bloquant :* sans elle, tout utilisateur existant perd ses données — **dont son livre des recettes et ses pièces**, à conservation obligatoire | M |

### 3.2 Recommandé

Cycle de statut d'échéance enrichi (à déclarer → déclarée → payée, daté) · sysbar unifiée à 4 pastilles *(aujourd'hui 4 icônes hétérogènes, `:1867-1870`, dont 2 hors périmètre cible : centre de notifications et mode confidentialité)* · emplacement réel des documents *(0 intégration : ni Drive, ni OneDrive, ni Dropbox, ni coffre)* · bandeau fraîcheur du barème *(`LEGAL_BY_YEAR` contient déjà 2025/2026, rien ne l'expose)* · 4 palettes `data-theme` *(existant = binaire, un seul variant `light` trouvé)* · détection de conflit de synchro *(aujourd'hui `upsert(onConflict:'user_id')` = dernier écrit gagne, silencieusement)* · autoliquidation TVA sur achats hors de France · deux seuils de TVA avec règle N-1/N-2 · devis et acomptes · relances d'impayés.

### 3.3 Confort — reskin pur, aucune capacité bloquée

Dock en pilule *(la barre fixe pleine largeur `.bottom-nav` assure déjà le rôle)* · sheet latéral *(les modales centrées assurent déjà le détail)* · motif `.info`/`.explain` · `.tblscroll` dédié *(`overflow-x:auto` déjà posé au cas par cas)*.

### 3.4 États non gérés

| État | Aujourd'hui |
|---|---|
| Vide | **Partiel** — nombreux messages ad hoc (« Aucune charge », « Aucune mission ce mois ») et une classe `.empty-state`, mais pas de motif systématisé |
| Chargement | **Partiel** — un seul texte, spécifique au chargement de la lib Supabase |
| Erreur | **Partiel** — toasts éphémères, aucun état d'erreur persistant en carte |
| Hors-ligne | **Non** — le badge « Hors ligne » reflète l'absence d'utilisateur connecté, pas le réseau. **0 occurrence de `navigator.onLine`** |
| Barème périmé | **Non** — et le bandeau affirme le contraire (4.2 R4) |
| Conflit de synchro | **Non** — écrasement silencieux |
| Permissions refusées | **Non** |

---

## 4. Critique experte — double compétence croisée

### 4.1 Verdict comptable : trésorerie juste, fiscalité fausse

L'ossature est celle d'un comptable : comptabilité de trésorerie, seuils calculés sur les encaissements, TVA conditionnée au justificatif. **Mais tous les nombres opposables sont erronés.**

#### Le taux URSSAF : aucune des quatre valeurs n'est bonne

| Valeur | Ce qu'elle est réellement |
|---|---|
| **21,2 %** | Taux **micro-BIC services**, plein — pas un taux BNC |
| **24,6 %** | Taux BNC plein **2025** — millésime périmé |
| **10,6 %** | ACRE sur le BNC d'**avant juillet 2024** |
| **11,6 %** | ≈ ACRE sur le taux du **S2 2024** |

Le taux à retenir pour un micro-BNC libéral non réglementé en 2026 serait **26,1 %** (trajectoire 21,1 → 23,1 → 24,6 → 26,1). **Confiance moyenne-haute : à confirmer sur `urssaf.fr` avant implémentation.** Et l'ACRE de la persona de démo (début 01/02/2025) est **éteinte depuis le T1 2026** — le trimestre affiché est à taux plein.

**Écart chiffré** : −390 €/trimestre, soit **−3 636 €/an**. Jusqu'à **−11 500 €/an** si l'utilisateur se fie au 10,6 %.

#### Le facteur `× 1,56` n'a aucun fondement légal

`cotisIR() = base × tauxIR × 1,56`. Le versement libératoire micro-BNC est un **plat de 2,2 % des recettes brutes**. Origines possibles du 1,56 : `1/0,66 = 1,515` (dégrossissement d'abattement — opération inverse et hors sujet), `1/0,64 = 1,5625` (colle au chiffre mais ne correspond à aucun abattement du régime), ou un calage sur maquette. **Sur-provision de +56 %, soit +914 €/an.**

Pire, deux anomalies s'ajoutent : l'app **cumule** versement libératoire (`cotisIR`) **et** acompte de prélèvement à la source (échéance `ir` 620 € au 15/05) — **ces deux régimes sont exclusifs**, +720 €/trimestre immobilisés à tort. Et `prelevT2` **omet** le VL, sous-annonçant le débit réel de 566 € (−25 %).

#### Les trois risques de conformité majeurs

- **R1 — Sous-provisionnement social.** Taux BIC appliqué à un BNC, présenté comme un taux ACRE alors que l'ACRE est éteinte, sur un millésime périmé. Jusqu'à 11 500 € de dette non provisionnée.
- **R2 — Livre des recettes non conforme.** Ni date d'encaissement ni mode de règlement dans le modèle ; `toggleFacture` dé-encaisse **sans laisser de trace** ; et **trois totaux différents pour les mêmes recettes** (15 760 € / total des factures / 32 400 €). Conséquence : rejet du registre en contrôle, reconstitution des recettes par l'administration, majoration de 40 % en cas de manquement délibéré.
- **R3 — Autoliquidation de la TVA ignorée.** Un micro en franchise qui achète des services à un prestataire étranger est **redevable de la TVA française**, doit la déclarer par CA3 et la payer **sans pouvoir la déduire**. La démo contient Adobe (Irlande) et GitHub (US). La Config affiche un n° de TVA intracom sans jamais l'utiliser. Symétriquement, la **DES** manque sur les ventes de services à des professionnels de l'UE.

#### Une échéance externe non négociable

**Réception obligatoire des factures électroniques au 1er septembre 2026 — dans cinq semaines.** Couverture actuelle : zéro. C'est le seul élément de cet audit dont la date ne dépend pas du plan de charge.

#### Les trois manques métier les plus criants

**Devis et acomptes** — absents de l'existant *et* de la cible, alors que c'est le cœur du cycle commercial (et l'acompte encaissé est une recette du jour). **Relances d'impayés** avec pénalités et indemnité forfaitaire de 40 €. **Surveillance du seuil majoré de TVA en cours d'année** : sans le « reste facturable avant franchissement », l'utilisateur qui dépasse doit la TVA sur des factures déjà émises sans elle — **~1 667 € à sortir de sa poche pour 10 000 € facturés trop tard**.

### 4.2 Verdict technique : réécrire l'UI et l'état, porter le noyau fiscal sous test

La recommandation est argumentée par la mesure, pas par préférence : **1 825 objets `style:{}` et 2 796 appels `el()`**. Appliquer les 53 tokens des 4 palettes exigerait de rouvrir ~1 900 sites de style. **Modulariser coûte donc plus cher que réécrire, pour un résultat qui n'est même pas la cible.**

Modalité retenue : **coexistence au niveau du déploiement**, ancienne app figée en lecture seule sous un chemin dédié.

#### Stack recommandée

| Couche | Choix | Justification |
|---|---|---|
| Framework | **React 19** | Cible déjà exprimée en JSX |
| Langage | **TypeScript strict** | Décisif ici, pas par principe : types nominaux Euro/Ratio/Pourcentage, unions de statuts, barème typé par millésime. On manipule des règles fiscales |
| Build | **Vite** | Supprime Babel navigateur |
| Style | **CSS natif** — tokens en variables + CSS Modules | Tailwind **écarté** : les 53 tokens et 4 palettes sont déjà un système cohérent |
| État | **Zustand**, 3 stores, **dérivé jamais stocké** | Respecte l'invariant faits/dérivé de la cible |
| Validation | Zod/Valibot **à la frontière de persistance** | Les données viennent de `localStorage`, donc d'une source non fiable |
| Tests | Vitest + Testing Library + Playwright | |
| Persistance | `localStorage` derrière un **dépôt versionné** ; **IndexedDB** pour les justificatifs | Les fichiers n'ont rien à faire en `localStorage` |
| Graphes / PDF | **SVG maison** au lieu de Chart.js ; jsPDF **différé** | Voir perf ci-dessous |

#### Performance — ce qui est mesuré

- **jsPDF + Chart.js = 627 856 octets, soit 34 % du fichier** — bloquants et **non cachables**, servis avec `no-store` dans le `<head>`.
- Prototypes : **4,3 Mo de JS** avant la première ligne d'application.

#### Responsive — un bug vérifié qui résume le problème

`adaptMobileGrids()` : **élargir la fenêtre au-delà de 600 px ne restaure jamais les grilles.** C'est la conséquence directe du responsive recalculé en JS via `window.innerWidth` — et la démonstration qu'il faut le sortir entièrement du JS.

Pour tenir la promesse « PC et mobile » de façon **vérifiable et non déclarative** : mobile-first en couches `min-width`, container queries, mise en page **hors du JS**, matrice Playwright avec **assertion automatisée de zéro-débordement à 390 px**. Plus les points d'exécution mobile trop souvent oubliés : retirer `user-scalable=no`, ajouter `viewport-fit=cover` pour la safe-area iOS sous un dock flottant, `dvh` pour le clavier virtuel, cibles tactiles à 44 px (le `.info` de la cible est à 18 px).

#### Les tests sont un anti-pattern à nommer

`smoke-test.js` annonce « 47 passés, 0 échoués ». En réalité il **avale l'exception de son seul bloc comportemental** et fait un `eval()` **sur jsPDF, pas sur l'application**. Un vert non informatif est plus dangereux qu'une absence de tests : il autorise à avancer. La perte silencieuse d'un export légal ou d'une numérotation de facture ne serait détectée par rien.

#### Sécurité

Clé Supabase anon **en clair** · données financières en `localStorage` non chiffré · pas d'export/suppression RGPD · et sur l'agrégation bancaire DSP2 : elle impose un **agrégateur agréé** et **un composant serveur** — ce n'est pas une intégration front, c'est un changement de nature de l'application.

### 4.3 Les points où les deux experts se contredisent — arbitrage

C'est ici que le croisement produit plus que la somme des deux revues.

| Sujet | Comptable | Technique | Arbitrage |
|---|---|---|---|
| **Export FEC** | À **abandonner** (#25) : le FEC n'est pas une obligation en micro-BNC ; réallouer l'effort vers l'export du livre des recettes | Harnais différentiel sur le FEC = **critique (légal)** | **Le comptable a raison sur le droit**, la prudence technique reste fondée sur l'usage. Donc : garder le FEC en non-régression tant qu'on ne sait pas si un utilisateur s'en sert, **ne rien y investir**, et porter l'effort sur le livre des recettes. Ne pas le traiter comme une obligation légale dans les priorités. |
| **Migration des données** | P2, impact « moyen » (#17) | **P0, critique** (#6) | **P0.** Le comptable se contredit lui-même : son R12 qualifie la perte de « livre des recettes et justificatifs — c'est-à-dire ses pièces comptables », à conservation obligatoire. C'est donc un risque de conformité, pas un confort. |
| **Gel des fonctions nouvelles** | Veut devis, acomptes, relances en P1 | **Interdit toute fonction nouvelle avant le jalon 6**, exception faite des justificatifs | **Gel maintenu**, avec une frontière nette : corriger une affirmation fausse déjà affichée (seuils de TVA, TVA déductible en franchise, bandeau de barème) n'est **pas** une fonction nouvelle — c'est une correction. Devis et acomptes sont de vraies fonctions : après bascule. |
| **Harnais différentiel** | Le livre des recettes actuel est **non conforme** | Exige des sorties **identiques** à l'ancienne app | **Contradiction réelle à outiller.** Un harnais qui exige l'identité échouerait précisément là où l'on corrige. Il doit donc classer chaque écart en *régression* ou *correction intentionnelle*, cette dernière adossée à une décision datée du registre. Sans cette distinction, le harnais bloque la conformité au lieu de la protéger. |

### 4.4 Ce sur quoi les deux convergent — donc le plus solide

**Le barème doit être une donnée datée et versionnée, appliquée par période déclarative — jamais des constantes dans le code.** Le comptable y arrive par le droit : rouvrir un trimestre 2024 en 2026 avec le barème de 2026 réécrirait l'historique déclaré. L'architecte y arrive par la testabilité : un noyau fiscal pur, sans DOM, avec des jeux de référence par millésime. Même conclusion, deux chemins indépendants. **C'est la décision d'architecture la plus sûre de tout cet audit.**

Convergence secondaire : les périodes codées en dur (`y:2026`, `TODAY='2026-06-10'`). Le comptable en mesure l'effet — **au 1er janvier 2027, les dépenses tombent à 0 et l'autonomie bondit de 5,3 à 9,3 mois sans cause réelle.**

---

## 5. Priorisation

Effort : **S** ≤ 2 jours · **M** ≤ 2 semaines · **L** > 2 semaines, pour une personne assistée par IA.

### P0 — rien de fiable ne peut être construit avant

| # | Action | Effort | Pourquoi en premier |
|---|---|---|---|
| 1 | **Arbitrer et consigner** les 4 ambiguïtés numériques dans un registre de décisions daté : taux URSSAF canonique, sort du `× 1,56`, sémantique de `provisions()`, emplacement unique de la réserve | S | Coder une formule avant d'avoir arbitré son taux, c'est fabriquer la contradiction suivante |
| 2 | **Réparer le harnais de tests** : échec sur exception, garde-fou de compte d'assertions, tester l'application et non jsPDF | S | Tant que le vert ne signifie rien, tous les chantiers avancent sans filet |
| 3 | **Socle technique** : build, TypeScript strict, lint à frontières, CI | M | Parallélisable avec 1 et 2 |
| 4 | **Noyau fiscal pur, typé, testé, versionné par millésime**, avec jeux de référence par année | L | Un écran câblé sur un domaine non testé transforme une erreur de calcul en erreur d'affichage introuvable |
| 5 | **Harnais différentiel** ancienne/nouvelle app — classant chaque écart en régression ou correction intentionnelle (voir 4.3) | M | Sans lui, la perte d'un export légal ne se découvre qu'au contrôle |
| 6 | **Migration `freel_v50_*`** : rapport à blanc, instantané exporté, idempotence, invariant d'absence de perte | M | Point de rupture n°1 pour les utilisateurs en production |
| 7 | **Corrections gratuites de conformité** : `provisions() = sortiesAVenir()`, suppression du `× 1,56`, chaîne TVA conditionnée au régime, retrait de la mention « obligation légale » à 37 500 € | S | Effort minime, corrige des affirmations fausses affichées. `provisions()` seule rend +620 € de versable et l'autonomie juste (5,3 → 6,6 mois) |
| 8 | **Avertissement facturation électronique** (réception au 01/09/2026) | S | **Cinq semaines.** Seule échéance de cet audit qui ne dépend pas du plan de charge |

### P1 — le premier écran livrable et la promesse responsive

Tokens et 4 palettes, échelle d'espacement manquante, correction des 4 couleurs jamais rethémées (**M**) · primitives d'UI avec accessibilité intégrée — `role="dialog"`, piège de focus, sémantique d'onglets, région live, cible 44 px (**L**) · routage réel, suppression de la détection par `document.title` (**S**) · **responsive mobile-first, mise en page entièrement hors du JS** (**M**) · matrice Playwright avec assertion zéro-débordement à 390 px (**M**) · `viewport-fit=cover`, `dvh`, retrait de `user-scalable=no` (**S**) · sélecteur `todos` et alertes à 2 niveaux (**M**) · **écran Pilote câblé sur sélecteurs réels, zéro littéral numérique** (**M**) · livre des recettes conforme (**M**) · deux seuils de TVA et règle N-1/N-2 (**M**) · échéancier aux vraies dates, déclaration à zéro incluse (**M**) · réserve unifiée `max(plancher, pct × dispo)` après provisions, un seul writer (**S**).

### P2 — couverture fonctionnelle complète

Les 5 écrans restants (**L**) · justificatifs sur IndexedDB avec empreinte et horodatage (**M**) · autoliquidation TVA et DES (**M**) · cycle d'échéance enrichi (**M**) · suppression de Chart.js, jsPDF différé, retrait des méta anti-cache (**M**) · synchro v2 versionnée avec UI de conflit (**L**) · gel de l'ancienne app en lecture seule puis suppression du code mort (**S**) · périodes dérivées de l'horloge (**S**).

### P3 — peut attendre sans léser personne

Devis, acomptes, relances d'impayés, avoirs · PWA réelle · coffre chiffré · agrégation bancaire par agrégateur agréé (**et son composant serveur**) · comparateur micro-BNC vs déclaration contrôlée · écran de préparation 2042-C-PRO · multi-activité BNC/BIC.

### Séquentiel — non négociable

- **1 avant 4** — arbitrer avant de coder.
- **4 avant tout écran** — le domaine avant l'affichage.
- **5 avant la bascule** — le filet avant le saut.
- **6 avant tout écran en écriture** — sinon deux vérités coexistent.
- **Tokens avant primitives** — des primitives sur tokens provisoires seront à refaire.

### Parallélisable — le principal levier de compression

Deux fils indépendants dès le jalon fiscal : **(a)** domaine et tests fiscaux, **(b)** tokens, primitives d'UI et matrice visuelle. Ils ne touchent pas les mêmes fichiers et n'ont pas la même nature de vérification. Les migrations sont parallélisables au domaine dès que **les types** sont figés — les types précèdent les formules.

### Deux pièges de calendrier

1. **L'effet « second système. »** L'audit identifie des fonctions absentes des deux côtés et beaucoup d'enrichissements souhaitables. Chaque exception accordée repousse la bascule, et **une réécriture qui ne bascule jamais est un échec**, quelle que soit la qualité du code. Seule exception admise : les justificatifs, qui sont un invariant de conformité de la cible et non un confort.
2. **La double maintenance.** Entre la coquille et la bascule, toute correction en production doit être portée deux fois. Geler l'ancienne app **explicitement** dès que la nouvelle coquille tient, sauf correctif de sécurité ou de calcul erroné. Un gel non décidé devient une double maintenance de fait — le mode d'échec le plus fréquent des coexistences.

---

## 6. Ce qui doit être décidé avant d'écrire la première ligne

Six décisions, dont quatre portent sur des nombres opposables. Aucune n'est technique : ce sont des choix produit et métier.

1. **Le taux de cotisations URSSAF canonique** — et la vérification à la source. Un seul taux, servi par le store, appliqué par période déclarative.
2. **Le sort du `× 1,56`** — et le choix du régime d'imposition comme **discriminant de calcul** : versement libératoire ⇒ ligne 2,2 % et **aucun** acompte PAS ; barème ⇒ acomptes PAS et **aucune** ligne VL.
3. **La sémantique de `provisions()`** — toutes les échéances, ou seulement celles à venir. Le commentaire du code dit aujourd'hui l'inverse de ce que fait le code.
4. **Où vit la réserve** — trois implémentations concurrentes existaient (montant absolu sur Pilote, curseur % dans Argent > Performance, pourcentage dans Config). **Tranché** : ce sont *deux notions*, et les confondre fabrique une rétroaction — un plancher exprimé en pourcentage du disponible descend à mesure qu'on vide le compte, et le versement soutenable finit par tout autoriser. Le fait `reserve` est un **seuil de sécurité en euros**, réglé dans Config ; `partGardeeAuVersement` est une **part**, réglée au curseur d'Argent > Performance comme dans Config — même action de magasin, source unique. Le montant gardé se dérive, il ne se stocke jamais.
5. **Le sort de la section « Propositions Claude Code »** de Pilote — roadmap interne laissée dans le prototype, ou fonctionnalité produit ?
6. **Le maintien ou l'abandon de l'export FEC** — hors obligation en micro-BNC, mais peut-être utilisé.

Ces décisions sont peu coûteuses à prendre et très coûteuses à différer : chacune est un endroit où l'app affirme aujourd'hui deux choses à la fois.

---

## 7. Contrôle visuel du 21/08 — Activité et Trésorerie

Premier passage image contre image sur ces deux écrans depuis leur livraison :
notre rendu (`docs/design/captures-app/`) contre le handoff
(`docs/design/captures/`), dans les deux thèmes.

**Verdict : NON CONFORME sur les deux.** Aucun écart n'est propre à un thème.

Ce contrôle aurait dû précéder la fusion des lots B et C. Il ne l'a pas fait, et
c'est la raison pour laquelle il figure ici comme une section datée plutôt que
comme une case cochée : ce qui suit n'est pas un reste à faire découvert par le
plan, c'est un écart découvert après coup.

### 7.1 L'écart structurant, commun aux deux écrans

**La référence est une page à deux colonnes ; nous rendons une colonne unique.**

Sur Activité, la référence pose la grille de charge à gauche sur environ trois
quarts de la largeur, et une colonne latérale droite qui porte « Le mois en
chiffres », le compte rendu d'activité et « Ce que Freel remarque ». Toute la
page tient dans un écran. Chez nous tout s'empile sur près de 4 000 pixels de
haut, et « Le mois en chiffres » n'arrive qu'en quatrième position.

Ce n'est pas un défaut de carte : c'est la charpente de l'écran. Il coûte plus
cher que la somme des autres écarts, et il les explique en partie — une colonne
unique force un ordre de lecture que la référence n'a pas à choisir.

### 7.2 Ce qui est bien là

Les formes livrées aux lots B et C sont présentes et correctement dessinées : le
graphe combiné entrées / sorties / niveau, le donut de répartition, la frise avec
son repère « auj. », les deux grilles à créneaux, et les cinq indicateurs du
panneau « Le mois en chiffres ». Le contrôle ne conteste aucune de ces formes.

### 7.3 Défauts réels, à corriger

Ceux-ci ne sont pas des choix de conception : ils sont faux ou incohérents.

| # | Écran | Constat |
|---|---|---|
| D1 | Activité | Un créneau occupé par DEUX clients garde le contour du premier : contour vert, contenus bleu et violet. La convention « couleur = client », annoncée dans le sous-titre, ne tient plus sur cette cellule |
| D2 | Trésorerie | La phrase du donut renvoie aux enveloppes « ci-dessous » ; elles sont deux cartes plus bas, derrière les seuils et un graphe de versement. Le renvoi est cassé |
| D3 | Trésorerie | La frise inverse la convention de la référence : chez nous le point se creuse quand l'échéance est réglée, chez elle le plein marque le passé et l'anneau ce qui vient. L'axe de la référence est vert jusqu'au repère puis gris ; le nôtre est gris uniforme, donc le repère ne sépare plus rien |
| D4 | Trésorerie | Les entrées et les sorties de chaque mois ne sont lisibles NULLE PART sur le graphe qui les dessine. Elles étaient en texte hors écran ; le vérificateur de confidentialité les a signalées, elles sont passées en `aria-label` — et personne ne les voit plus. La correction a déplacé le problème |
| D5 | Trésorerie | Le mois a disparu du sous-titre de la vue mois ; la référence l'y met (« Juin 2026 · couleur = client · 22 j ouvrés ») |

**D4 mérite d'être noté pour ce qu'il enseigne.** Un vérificateur automatique a
signalé un vrai problème, la correction l'a fait taire, et l'information a disparu
de l'écran sans qu'aucun contrôle ne s'en aperçoive — ni les tests, ni le
vérificateur, ni les deux premiers inventaires. Seul un œil posé sur l'image l'a
vu. C'est le même mécanisme que le V9 de l'inventaire des indicateurs.

### 7.4 Écarts de conception, à arbitrer

Ni fautes ni conformités : des choix qui demandent une décision.

- **Activité** : ~~titre « Activité » contre « Ton plan de charge »~~ ; ~~trois cartes
  KPI d'en-tête contre une pastille « 18,5 j travaillés · 84 % occupé »~~ ; ~~bascule
  `[Mois | Semaine]` contre `[Semaine | Mois]`~~ ; ~~navigation de période remontée
  dans l'en-tête de page au lieu de l'en-tête de carte~~ ; ~~créneaux en pastilles
  détourées contre bandes contiguës pleine largeur~~ ; congé hachuré en vue mois là
  où la référence pose un aplat ; ~~compteurs absents sur les onglets~~.
  **Tous arbitrés et alignés sur la référence, sauf le congé hachuré**, écart
  assumé : la référence hachure en vue semaine et pose un aplat en vue mois, et
  suivre les deux importerait SON incohérence — une même journée changerait
  d'aspect selon l'onglet, et on chercherait la différence qu'elle signale. Elle
  n'en signale aucune : c'est le même congé.
- **Trésorerie** : ordre des cartes (seuils et enveloppes permutés) ; enveloppes
  « TVA à venir » et « Réserve matelas » sans tuile, « CFE » en tuile alors
  qu'elle n'est qu'une pastille de frise dans la référence ; trois jauges de seuil
  au lieu de deux ; chiffres des seuils remplacés par des phrases ; « Réserve
  matelas » renommée « Seuil de sécurité » ; capacité de versement posée sur
  Trésorerie alors que la référence la met sur Performance ; indications d'en-tête
  (`solde 8 120 €`, `clic = détail`, `plafonds annuels`) remplacées par une
  pastille « i » — dont la perte de « clic = détail », seule indication que les
  enveloppes s'ouvrent.

### 7.5 Chez nous et pas dans la référence — assumé

Le handoff ne dessine pas tout ce que l'ancienne application faisait. Ces cartes
restent, et leur absence du dessin n'est pas un argument pour les retirer :
« Échéances reçues » et ses actions, « Périodes URSSAF », la barre TVA / livre des
recettes / DES, la pose d'une PLAGE de congés, « Revenir au rythme »,
les quatre cartes d'analyse, les lignes d'alerte contextuelles.

## 8. Contrôle du 22/08 — le plan de charge revient à une seule grille

La « carte des congés et sa pose à un clic » figurait ci-dessus parmi ce qui
reste malgré son absence du dessin. Elle n'y figure plus, et le motif mérite
d'être écrit : ce n'est pas la référence qui a tranché, c'est l'usage.

L'écran portait DEUX trames de trente cases pour le même mois — le plan de
charge, puis un calendrier des congés en dessous. Notre propre commentaire
justifiait la séparation par le geste qu'une fusion aurait supprimé : poser un
congé d'un clic. C'était vrai tant que le clic sur le plan de charge ne savait
que basculer du travail.

Le dessin, lui, n'a jamais eu qu'une grille, et une phrase le dit en toutes
lettres : « clique n'importe quelle demi-journée pour l'attribuer, poser un
congé ou la libérer ». Son éditeur de créneau — portée matin / après-midi /
journée, type travail / congé / libre, puis client et lieu — est ce qui rendait
la seconde grille inutile. Nous ne l'avions pas repris.

Ce qui change en le reprenant :

- le congé se pose à la DEMI-JOURNÉE. Le calendrier disparu basculait le jour
  entier : une matinée de congé gonflait le solde de moitié, en silence ;
- une moitié peut être RETIRÉE à un client. La bascule ne savait qu'ajouter, ce
  qui laissait sans recours une journée et demie posée sur un seul vendredi —
  deux rythmes qui prévoient tous deux ce jour-là ;
- le lieu se saisit au moment où l'on déclare la demi-journée, plutôt que nulle
  part.

Ce qui se perd : le clic unique. Il faut désormais confirmer. L'éditeur s'ouvre
pré-rempli sur ce que la moitié porte déjà, de sorte qu'ouvrir par erreur ne
coûte qu'une fermeture.

Écart restant à la référence : son quatrième type, « Indispo », n'est pas
repris. Le schéma ne connaît que le congé, et rien ne distingue les deux dans
un calcul. Inventer un statut stocké contredirait l'invariant qui veut que les
statuts se dérivent ; le poser comme un congé sous un autre nom mentirait sur
le solde de congés. On s'abstient, et on le note.

## 9. Lot L1 — le graphe « Évolution du compte », refait sur le solde réel

Trois défauts remontés directement par l'utilisateur sur la carte « Évolution
du compte » de Trésorerie, tous corrigés dans le même lot :

- **lisibilité** : les étiquettes de niveau arrondissaient à l'entier dès
  10 k€, ce qui répétait « 11 k€ » sur plusieurs colonnes consécutives dont les
  valeurs réelles différaient de plusieurs centaines d'euros — corrigé en
  gardant une décimale quelle que soit l'ampleur du solde ;
- **année ignorée** : le graphe tournait toujours sur douze mois glissants
  depuis aujourd'hui, indifférent au sélecteur d'année livré au lot J2. Il suit
  désormais `etat.annee`, de janvier à décembre ;
- **« sans rien te verser » retiré** : la courbe traçait le disponible projeté
  sur les douze mois, avec cette phrase. Le solde PASSÉ se dérivant maintenant
  des faits exactement, les mois clos tracent le solde réel (trait plein) ; les
  mois à venir restent une hypothèse de disponible (pointillés, mot « prévu »
  sous la colonne) — jamais un solde deviné.

Ce changement n'a pas été confronté image contre image à la référence après
coup (le contrôle du 21/08, §7, précède ce lot) : **un contrôle visuel sur la
carte « Évolution du compte », dans les deux thèmes, reste à faire** avant de
considérer ce lot conforme au sens de ce document. Les captures du handoff
elles-mêmes ne montrent qu'un solde continu sans distinction fait/hypothèse
(§ voir `sombre-argent-tresorerie.png`) — c'est un écart assumé, pas une
conformité ratée : la référence ne distingue pas le passé de l'avenir sur cette
courbe, et l'écart est documenté dans le composant (`GrapheEvolution.tsx`) et
dans `AUDIT-GRAPHES-ET-INDICATEURS.md` (V7).

## 10. Lot J3 — la composition d'un chiffre, au clic sur sa tuile

Quatre chiffres commandent toutes les décisions de l'application, et ils
s'enchaînent : le solde donne le disponible, le disponible donne le versable.
L'écran n'en montrait que les résultats. Après un import de données réelles,
l'utilisateur trouvait quatre nombres qu'il ne pouvait recouper ni entre eux ni
contre sa banque, et concluait qu'il ne comprenait pas les données.

Ce que le lot ajoute, sur le Pilote et sur Argent › Trésorerie :

- **la formule en toutes lettres**, avant tout montant. La colonne de chiffres
  ne s'interprète pas sans la règle qui la produit ;
- **les termes**, avec le nombre de faits que chacun recouvre — « 12
  encaissements » permet de recouper son propre dossier, un montant seul ne se
  vérifie contre rien ;
- **ce que le chiffre veut dire**, distinct de la formule : savoir que
  « disponible = solde − provisions » ne dit pas encore qu'on peut le dépenser ;
- **ce qu'il tait** : un solde non daté qui ne suit pas les saisies, un impôt
  sur le revenu non provisionné, un versable ramené à zéro par le seuil.

### Écarts assumés avec la référence

Le handoff ne dessine pas ce panneau. Trois décisions n'ont donc pas d'appui
dans le dessin, et sont prises ici :

1. **Deux tuiles s'ouvrent, deux non**, sur Trésorerie. « À encaisser » est une
   liste de factures, qui se lit au facturier ; l'autonomie est un rapport à un
   besoin mensuel que son propre libellé énonce. Rendre les quatre cliquables
   pour l'uniformité ferait ouvrir deux panneaux sans rien à montrer — et on
   cesserait de cliquer sur les deux autres. Même motif pour le seuil de
   sécurité sur le Pilote : c'est un réglage, pas un résultat.
2. **Le chiffre principal du Pilote s'ouvre aussi.** C'est celui sur lequel on
   décide, donc celui qu'on a le plus de raisons de vouloir vérifier avant de
   virer l'argent.
3. **Le Pilote garde sa propre tuile**, distincte de `components/Chiffre`. Les
   deux se ressemblent, mais le dessin met les libellés du Pilote en capitales
   espacées et ceux d'Argent en casse ordinaire (§7 les y avait fait retirer).
   Les fondre imposerait une casse aux deux écrans.

### Ce que le contrôle visuel a rattrapé, et que les tests ne voyaient pas

Deux défauts, tous deux invisibles au test et corrigés dans le lot :

- le chevron du chiffre principal, aligné sur la ligne de base d'un nombre de
  46 px, se posait au pied du montant et se lisait comme une virgule mal
  placée — « 0 €› ». Centré sur la hauteur du nombre, il redevient une flèche à
  côté ;
- le net du relevé, seule part dont le sens n'est pas connu d'avance,
  s'affichait « + Mouvements du relevé … −3 182 € ». Le lecteur venu vérifier
  une colonne devait additionner un négatif de tête. C'est désormais
  l'OPÉRATEUR qui bascule, jamais le montant.

Le script de capture gagne pour cela une vue `pilote-composition` : le panneau
ne s'ouvre qu'au clic, donc aucune capture d'écran ne le montrait — exactement
le cas où les tests sont verts et personne n'a regardé.

### Budget

Le panneau et son sélecteur vivent dans leur propre morceau différé (7,2 Ko),
et le `Sheet` qu'ils tirent reste dans son morceau partagé. Le paquet d'entrée
passe de 78,13 à 79,34 Ko pour 80 — la marge est mince, et le prochain lot qui
touche au Pilote devra extraire avant d'ajouter. L'écran différé le plus lourd
reste inchangé à 39,89 Ko : c'est ce que le report du panneau hors du paquet de
Trésorerie a préservé.

## 11. Lot M1 — le jeu de démonstration était un document ancien

Trouvé en relisant les captures du lot J3, et invisible jusque-là.

`public/jeu-de-demonstration.json` se déclarait **schéma 13** quand le schéma
courant était 16. Rien ne cassait : `completerFaits` comble les champs
manquants au chargement. Mais l'un d'eux — `soldeInitialAu` — **ne peut pas se
combler**, et c'est délibéré : aucune date n'est devinable pour un solde de
départ, ni celle du jour de la migration ni `debutActivite` (voir la migration
v14 → v15). Il était donc comblé à `null`, `soldeDerive` s'abstenait, et la
démonstration ignorait en silence ses **sept recettes et ses neuf dépenses**.

Le solde affiché n'était que le montant saisi diminué des mouvements du relevé.
Toutes les captures montraient donc un compte en détresse — disponible négatif,
provisions couvertes à 65 %, rien à se verser, zéro mois d'autonomie — qui
n'était pas ce que les faits du jeu décrivent. Il a fallu que le panneau de
composition du lot J3 écrive la colonne en toutes lettres pour que quelqu'un le
voie ; aucun test ne pouvait l'attraper, puisque le calcul était juste et que
c'est la DONNÉE qui mentait.

Ce que le lot change :

- le jeu devient un document **complet du schéma courant** : les vingt champs
  que la migration comblait sont écrits, `version` passe à 16 ;
- son solde de départ est daté au **30 mars 2026**, la veille de son premier
  fait — exactement ce que `veilleDuPremierFait` pose à la migration d'un vrai
  dossier ;
- trois tests tiennent la propriété (`schema.test.ts`) : le jeu se déclare au
  schéma courant, ne laisse aucun champ à combler, et date son solde. **Toute
  migration future les fera échouer**, ce qui est précisément le moment où il
  faut regarder ce qu'elle ne sait pas deviner.

La démonstration devient cohérente : 8 120 + 12 960 − 1 161 − 2 360 − 7 342 =
10 217 €, provisions couvertes à 100 %, et le donut de répartition somme au
solde. Les vingt-deux captures sont regénérées.

## 12. Lot N1 — le taux de recouvrement, et une capture qui pointait dans le vide

### L'indicateur

Le facturier disait « reste à rentrer », « dont en retard », « encaissé sur la
période ». Trois montants, et aucun ne répond à la question qu'on se pose en
les regardant : **est-ce que c'est beaucoup ?** 6 010 € en attente sur un
trimestre à 8 000 € facturés est une alerte ; les mêmes 6 010 € sur un
trimestre à 60 000 € sont la respiration normale d'un délai de paiement.

Une quatrième tuile répond, sur la même assiette que les trois autres — les
factures de la période, faute de quoi un taux calculé sur toute l'histoire
répondrait à une autre question que celle que la barre de période pose, sans
que rien à l'écran ne dise laquelle.

### Écart assumé avec la référence

**Le handoff ne dessine pas cette tuile.** Sa vue « Factures » porte
« 6 factures · 3 610 € en attente d'encaissement » et s'arrête là. La tuile est
donc une addition, au même titre que le panneau de composition du lot J3 — et
pour la même raison : ce que l'ancienne application savait dire et que le
dessin ne reprend pas ne disparaît pas pour autant du besoin.

### Ce que le contrôle visuel a rattrapé

Deux défauts, tous deux invisibles au test :

- **la tuile virait au rouge à 68 % pendant que sa voisine annonçait « dont en
  retard : 0 € »**. Deux tuiles côte à côte disant le contraire l'une de
  l'autre. Elles ne se contredisaient pas vraiment : un taux bas SANS retard ne
  dit pas que l'argent ne rentre pas, il dit qu'on vient de facturer — l'état
  normal d'un trimestre qui se termine sur une grosse facture émise le 30.
  Le rouge est désormais réservé à ce qui est réellement en retard ;
- « 68,32 % ». `pct`, le formateur partagé, garde une à deux décimales — ce
  qu'il faut pour un taux de cotisations où 2,2 % et 2 % diffèrent, ce qui est
  du bruit sur un taux de recouvrement. La tuile emploie l'arrondi entier, celui
  de l'occupation et des jauges.

### La capture qui pointait dans le vide

Le script cherchait la vue `activite-factures` en cliquant un onglet
« Factures » sur l'écran Activité. Cet onglet n'existe plus : les factures sont
devenues un écran à part, atteint par le rail. Le script le signalait **à
chaque exécution depuis plusieurs lots**, et le message avait fini par se lire
comme du décor — pendant ce temps, l'écran Facturer n'avait aucun contrôle
visuel du tout.

La vue pointe maintenant sur `#/facture`. Son NOM de fichier ne change pas :
c'est lui qui apparie notre capture à celle du handoff, et les deux montrent
bien le même écran. Seul l'endroit où on va le chercher a bougé.

## 13. Lot O1 — le sélecteur d'année agit enfin sur tous les écrans

Le sélecteur livré au lot J2 ne s'affichait que sur Argent (`if (ecran.id !==
'argent') return null`) et n'était passé qu'à lui (`Ecran(annee)`). Remonté
directement par l'utilisateur : **« faut que le filtre d'année soit actif sur
tous les onglets, pas sur un seul ».**

### L'année ANCRE la période, elle ne s'y ajoute pas

C'est la décision du lot, et elle évite un défaut que l'empilement aurait créé.
La barre du haut dit QUELLE ANNÉE, les barres de période des écrans (Mois /
Trimestre / Année / Tout) disent QUELLE FINESSE. Deux filtres successifs
donneraient « le mois d'août, dans l'année 2025 » alors que la barre pointe sur
août 2026 : un ensemble vide présenté comme un résultat.

L'année déplace donc l'ancre à partir de laquelle `periodeCourante` compte son
décalage (`ancreDeLAnnee`). Une seule source pour l'année, une pour la
granularité, et toute combinaison des deux désigne un intervalle réel.

- année courante → ancre = aujourd'hui. Ancrer au 31 décembre y ferait ouvrir
  Facturer sur un mois qui n'est pas encore arrivé, donc vide ;
- autre année → ancre = **31 décembre**, le dernier mois qui peut porter des
  faits. Le 1ᵉʳ janvier obligerait à avancer onze fois pour atteindre ce qu'on
  vient chercher.

Sur **Activité**, le mois reste un état d'écran — il doit survivre à un
aller-retour vers Argent — mais suit l'année en ne changeant que son millésime :
mars 2026 devient mars 2025, pas décembre. C'est le mois qu'on regardait, dans
l'année qu'on vient de demander.

Sur **Outils**, l'année commande le BARÈME : simuler son impôt 2025 au barème
2026 donnerait un impôt que personne ne paiera.

### Deux écrans ne le reçoivent pas, et c'est voulu

**Pilote** est le poste de pilotage d'AUJOURD'HUI. « Combien je peux me verser »
n'a pas d'année, et le rendre actif ferait lire « tu peux te verser 3 000 € »
sur 2025 — un montant qu'on ne peut pas se verser, puisque l'année est passée.
**Config** ne porte que des réglages.

Le sélecteur y disparaît plutôt que d'y rester inerte : un contrôle affiché sans
effet se tourne une fois, ne fait rien, et on cesse de s'en servir sur les cinq
écrans où il marche. `ECRANS_DATES` (dans `SelecteurPeriode`) et le `switch` de
`Ecran` portent la même liste et doivent rester d'accord — faute de quoi on
afficherait un sélecteur sans effet, ou un effet sans sélecteur.

### Ce que la capture ne peut pas montrer

`SelecteurAnnee` se masque quand il n'a qu'une année à proposer — « un seul
choix n'est pas un choix ». Le jeu de démonstration ne porte que 2026 : **aucune
capture ne montre donc ce contrôle**, ni avant ce lot ni après. La conformité
est tenue par un test de porte (`SelecteurPeriode.test.tsx`, sept écrans) plutôt
que par l'image, et c'est un manque du jeu de démonstration à porter au bilan,
pas une conformité ratée.

### Budget

L'écran Activité, déjà le plus lourd des écrans différés, a franchi son plafond
de **0,02 Ko** en gagnant l'ancrage. C'est un dépassement ridicule, et c'est
exactement le moment où la règle vaut : la relever une fois pour vingt octets,
c'est la relever. Le formulaire « Poser une plage » de congés est parti dans
`Activite.conges`, chargé à la demande — on pose ses vacances trois ou quatre
fois par an, on ouvre le plan de charge tous les matins. L'écran retombe à
**38,76 Ko** pour 40.

---

## 11. Lot P (29/08) — le générateur de compte rendu d'activité

### 11.1 Ce que le handoff demandait

`pilote-cra` et `outils-cra` posent une modale large en deux colonnes : la
saisie à gauche, l'aperçu du document à droite, et un pied
`Envoyer · Imprimer · Télécharger le PDF`. Le texte de la carte est explicite
sur la règle du document : « Pas de montants — c'est un suivi d'activité, la
facture s'occupe des € ».

### 11.2 Ce qui est livré, et qui correspond

* L'**atelier** — une variante de `Sheet`, et non un second composant de
  dialogue : le piège de focus, la fermeture par Échap, le verrou de
  défilement et la restitution du focus sont ceux qui existaient. Deux
  implémentations de dialogue auraient fini par n'en respecter qu'une sur deux.
* Le **document**, par semaine, ventilé télétravail / sur site, avec la phrase
  de tâches, les totaux par client et le grand total.
* **Aucun montant** sur le document, conformément au texte du handoff. La
  valorisation au TJM reste sur l'écran Activité, où elle s'adresse à
  l'utilisateur.
* L'onglet **CRA** dans Outils, et l'action rapide **« Télécharger le CRA »**
  sur le Pilote — deuxième de la rangée, comme dans le handoff.
* `Imprimer` et `Télécharger`, tous deux servis par **le nœud de l'aperçu**.
  Reconstruire le document une seconde fois pour le fichier aurait laissé les
  deux diverger, et l'utilisateur aurait envoyé au client un papier qu'il n'a
  pas relu. *Le 27/11, `Télécharger` devient « Télécharger le PDF », comme le
  pied du handoff : le PDF se dessine à part, mais d'après le MODÈLE que
  l'aperçu affiche — voir la section du 27/11 en fin de document.*

### 11.3 Les trois écarts assumés, et leur motif

| Écart au handoff | Motif |
|---|---|
| **Les jours ne se saisissent pas.** Le handoff pose des champs `Télétrav.` / `Sur site` par semaine et par client ; chez nous ils sont en lecture seule | « 2 jours de télétravail cette semaine » ne dit pas LESQUELS. Les répartir pour les enregistrer inventerait des faits ; ne pas les enregistrer donnerait un document qui contredit le planning. C'est l'invariant n°4 — une seule source par notion — et la question posée en toutes lettres : « quand je mets à jour l'activité, ça ajuste les factures et le CRA ? » |
| **Pas de bouton « Envoyer ».** Le handoff en pose un | Il n'envoie rien dans le handoff non plus : il ferme la modale sur un message. Un bouton qui prétend envoyer sans envoyer est pire qu'un bouton absent |
| **« CRA récents » devient « Mois à documenter ».** Le handoff liste des CRA avec un statut — « envoyé le 02/06 », « validé », « archivé » | Aucun des trois n'est un fait enregistré : un CRA n'est pas un objet du modèle, c'est une vue du planning. La colonne montre donc les mois qui ont produit des journées, leur volume et le nombre de documents à produire. La même liste, remplie de faits |

### 11.4 Ce que la capture a trouvé et qu'aucun test ne cherchait

Deux défauts, tous deux invisibles à la suite de tests :

1. **Le générateur s'ouvrait sur juillet le 10 juin.** Le planning est rempli
   d'office par le rythme, donc un mois à venir porte déjà des journées. Rien
   n'était faux — seulement prématuré : le document attestait d'un travail qui
   n'avait pas eu lieu. Corrigé, et tenu par un test nommé.
2. **La ventilation sortait du cadre** — « 0,5 j sans lie », coupé net au bord
   de la colonne de saisie.

Un troisième défaut a été trouvé sur la capture *manquante* : le script
photographiait l'écran pendant que le module différé arrivait encore, et
rendait une image d'apparence normale où l'atelier était simplement absent.
Le script accepte désormais un sélecteur `attendre`.

### 11.5 Ce que ce lot laisse ouvert sur cet écran

Le troisième onglet du handoff, **« Compte pro & banque »**, n'est pas dans
Outils : l'import de relevé vit dans Achats. Le déplacer est un arbitrage
d'architecture de l'information, pas un défaut de cet écran — et il touche
deux écrans, donc il n'appartient pas à ce lot.

---

## 12. Lot Q (29/08) — la facture se voit pendant qu'on l'écrit

### 12.1 Ce que le handoff demandait

`pilote-nouvelle-facture` pose le même atelier que le CRA : client, numéro et
période en haut à gauche, les lignes de prestation éditables en dessous, le
total HT en pied de colonne — et l'aperçu du document à droite, vivant. Le
pied porte `Enregistrer brouillon · Imprimer · Télécharger le PDF`.

### 12.2 Ce qui est livré

* L'**aperçu vivant**. Le document ne s'affichait qu'APRÈS l'émission : on
  remplissait à l'aveugle, on émettait — geste irréversible, une facture
  irrégulière ne se corrige pas —, et on découvrait ensuite ce qu'on venait de
  produire. C'est le seul écart de fond avec le handoff, et il est corrigé.
* Le **document sur la feuille partagée** (`documents/DocumentFacture`), la
  même que le compte rendu d'activité, et la même que le fichier téléchargé
  emporte. Un module CSS ne voyage pas : ses noms de classes sont hachés.
* **Imprimer** et **Télécharger** à trois endroits : sur le brouillon, sur la
  facture émise, et sur une facture rééditée depuis le livre des recettes.
* Le **bandeau « brouillon »**, qui part avec le fichier.
* Les **deux montants** — HT, TVA, net à payer — réclamés en toutes lettres.
* L'action rapide **« Télécharger une facture »** sur le Pilote, qui mène au
  facturier : télécharger, c'est reprendre une facture déjà émise, et le
  facturier est le seul écran qui les liste.

### 12.3 Les écarts assumés

| Écart au handoff | Motif |
|---|---|
| Ce n'est pas une **modale** mais un écran | Le facturier est un écran à part entière chez nous, là où le handoff en fait un onglet d'Activité. Changer cela relève du choix de rail (§ le bilan visuel), pas de ce lot. La disposition, elle, est celle du handoff |
| Pas de bouton **« Enregistrer brouillon »** | Il n'enregistre rien dans le handoff. Chez nous un brouillon se télécharge et s'imprime ; le conserver dans les faits demanderait de stocker les lignes, ce que le schéma refuse aujourd'hui — voir 12.5 |

### 12.4 L'extraction que le budget a imposée

L'ajout d'**une seule** action rapide a fait dépasser le paquet d'entrée :
80,12 Ko pour un plafond de 80. L'invariant n°7 dit d'extraire, pas de
relever — cinq écritures ont donc quitté le magasin pour
`state/ecritures.carnet` : celles du carnet (ajout, modification, suppression
d'un client, suppression d'une mission) et l'import de relevé. Leurs gardes
emportaient `calculs/carnet` et `calculs/banque` dans le premier rendu, pour
des écrans chargés à la demande. **77,09 Ko** après extraction.

Deux solutions plus rapides ont été écartées, et il faut dire pourquoi :

* **déplacer les gardes dans les écrans** aurait rapporté les mêmes octets, et
  échangé un invariant contre un budget : un second point d'entrée — un
  import, une restauration de sauvegarde — serait passé à côté du contrôle, et
  le carnet aurait accepté deux clients homonymes ;
* **ouvrir un second magasin** aurait donné deux copies des faits, qui
  divergent à la première écriture.

`verifier-cablage` lit désormais aussi les modules d'écriture. Sans cela, un
déplacement de fichier aurait suffi à faire sortir cinq écritures du contrôle
— précisément le défaut que ce script existe pour rendre impossible.

### 12.5 Ce que ce lot laisse ouvert

**Les lignes d'une facture ne sont pas conservées.** Une facture rééditée
depuis le livre des recettes se rétablit en UNE désignation, et l'écran le dit.
C'est défendable — le livre porte ce qui compte fiscalement — mais une facture
est un document que l'on doit pouvoir reproduire à l'identique pendant dix ans.
Les conserver serait un schéma 18, et un lot à soi seul.

---

## 13. Lot R — les graphes de l'écran Argent

Le bilan visuel relevait cinq causes à « les graphes ne ressemblent pas au
handoff et sont moins bien ». Voici ce qu'elles sont devenues après mesure —
deux d'entre elles n'existaient pas.

| Écart annoncé | Après vérification |
|---|---|
| Les mois vides mangent la moitié de la largeur | **Faux.** Le graphe de CA borne déjà au mois courant (`slice(0, indexCourant + 1)`). Ce qu'on prenait pour des mois vides, ce sont janvier et février réellement à zéro dans le jeu de démonstration |
| Barres fines et à angle droit | **Vrai, corrigé.** 11 px → 14 px, rayon 2 px → 4 px, valeurs relevées dans la feuille du handoff |
| Le tracé ne remplit pas la hauteur de sa carte | **Vrai en partie.** La bande passe de 175 à 200 px, comme le handoff. Le vide RESTANT sous la carte est un écart de hauteur entre les deux colonnes du rang, documenté au §13.2 |
| La colonne de droite se vide | **Inversé.** C'est la colonne de GAUCHE qui se termine plus tôt : la composition est plus riche chez nous que dans le handoff |
| Sept mois hachurés à `−0,1 k€` | **Vrai, corrigé à la source.** Voir §13.1 |

### 13.1 La correction qui compte

Un mois **à venir** dont rien n'est encore attendu n'a pas une capacité
négative : il n'a pas de capacité. `capaciteDuMois` s'abstient, et la colonne
porte un tiret avec son motif — désormais en texte, et non dans un `title` que
seule la souris atteignait.

La règle distingue trois cas, et c'est ce qui la rend juste : un mois **vécu**
garde son négatif (c'est un fait), un mois **à venir qui attend un
encaissement** aussi (il repose sur quelque chose), et le **mois courant** est
constaté, donc ne s'abstient jamais.

### 13.2 Deux choses délibérément non corrigées

**Le graphe de trésorerie garde ses `−100 €` projetés.** Le symptôme ressemble
à celui du §13.1 ; la cause est l'inverse. Ici le nombre vient d'une hypothèse
ÉCRITE À L'ÉCRAN — « dépenses courantes : 100 € par mois, moyenne des six
derniers mois » — et chaque colonne porte le mot « prévu ». Corriger reviendrait
à masquer une prévision juste.

**Le vide sous le graphe de CA.** `align-items: stretch` a été essayé et
repoussé : le vide passe alors dans la carte, au-dessus des barres, et se lit
comme un chargement inachevé. L'alternative — des barres qui s'étirent à la
hauteur reçue — empêcherait la ligne d'objectif de se poser sur la même échelle
sans mesurer le conteneur en JavaScript. Un repère faux coûte plus qu'un vide.

## 14. Lot 1 (06/11) — rien ne se perd

Lot de sûreté, sans changement de dessin. Trois effets visibles, à connaître
au contrôle visuel :

| Où | Ce qui change à l'écran | Pourquoi |
|---|---|---|
| Tous les écrans | « Tes saisies ne sont pas conservées » quitte le Pilote pour s'afficher au-dessus de l'écran courant | Un stockage plein se découvre en pleine saisie, pas en revenant au Pilote |
| Tous les écrans | Un écran qui lève une exception affiche un cadre « Cet écran n'a pas pu s'afficher », avec téléchargement des données brutes et « Réessayer » | Remplace la page blanche, dont on ne sortait qu'en vidant le stockage |
| Réglages → Données | « Revenir à l'état d'avant » apparaît après une restauration ou une récupération de compte | L'aperçu montrait ce qui arrivait, jamais ce qui partait |
| Réglages → Compte | L'onglet se charge à la demande ; l'envoi est désactivé, avec son motif, face à un compte d'une version plus récente | Budget de Réglages (39,92 / 40 Ko) et invariant n°5 |

Aucun de ces états n'apparaît sur les captures de référence : ils ne
surviennent qu'en cas d'incident. Ils sont tenus par des tests nommés.

## 15. Lot 2 (07/11) — un chiffre, une source

Changements visibles, contrôlés sur capture (thème sombre, jeu de démonstration) :

| Écran | Changement |
|---|---|
| Argent → enveloppes | Une enveloppe « CFP — formation professionnelle » apparaît à côté de l'URSSAF |
| Argent → périodes URSSAF | Les trimestres clos sans recette s'affichent « Rien encaissé : à déclarer à zéro, c'est obligatoire » (sans montant en clair : le mode confidentiel l'aurait laissé lisible), avec « Marquer déclarée » ; une fois déclarés, « Rien encaissé » seul |
| Argent → note d'impôt | Une ligne « Solde de l'impôt N » entre janvier et la saisie de l'avis |
| Saisie d'une échéance | Pour l'impôt : « Ce qu'elle règle » (acompte / solde de l'année précédente) |
| Barre du haut | « à traiter » compte les sujets : le Pilote dit désormais le même nombre partout (2 sur la démo) |
| Activité → tarif journalier | « nets avant impôt » au barème |

Le Pilote garde ses écarts au handoff (doublons, « Décisions du jour »), traités au lot 5.

## 16. Lot 3 (07/11) — TVA franchie en cours d'année, décote

Changements visibles, contrôlés sur capture dans les deux thèmes. Le jeu de
démonstration n'est pas assujetti à la TVA : le contrôle des écrans de TVA
s'est fait sur un jeu fictif monté pour l'occasion (facture de 1 000 € HT +
200 € de TVA encaissée en août, avoir en octobre, foyer de deux parts), hors
du dépôt.

| Écran | Changement |
|---|---|
| Réglages → Profil | Le champ TVA devient « Option pour la TVA depuis (facultatif) » et dit le mois déduit des encaissements |
| Barre du haut, Pilote | Sujet « N factures émises sans TVA à régulariser » après un franchissement |
| Argent → dossier de TVA | L'avoir apparaît au trimestre où il est émis, « Avoir sur 2026-090 — … », en négatif ; le trimestre affiche « Crédit de TVA à reporter » quand l'avoir l'emporte |
| Argent → solde, enveloppes | Pour un assujetti : solde TTC, enveloppe de TVA collectée non reversée |
| Réglages → Trésorerie | Nouveau champ « Situation du foyer » (non renseignée / seul·e / marié·e ou pacsé·e) entre les parts et les autres revenus |
| Outils → comparateur | Mêmes champs du foyer, préremplis depuis Réglages ; note « Ta situation change le montant au barème » quand elle manque et compte ; la décote ne figure plus parmi « Ce que ce calcul ne dit pas » |
| Partout | Treize phrases d'aide passées au tutoiement |

Le Pilote garde ses écarts au handoff, traités au lot 5. Le code d'entrée
pèse 78,89 Ko pour 80 : le lot 5, qui touche le Pilote, devra extraire avant
d'ajouter.

## 17. Lot 4 (07/11) — démonstration sereine, jeu d'essai

Captures regénérées dans les deux thèmes (jeu de démonstration, 10 juin 2026)
et relues ; le jeu d'essai a ses propres captures (`captures-app/essai/`,
15 décembre 2026), qui ne se comparent à aucune capture du handoff.

| Écran | Changement |
|---|---|
| Pilote | La démonstration ne montre plus « 4 périodes en retard » ni un versable de 140 € : 7 556 € versables, 3,3 mois d'autonomie, deux sujets (une facture à relancer, l'information de la facturation électronique). Le handoff, lui, annonce 4,2 mois et quatre décisions |
| Argent → enveloppes | Provisions 1 970 €, au niveau de l'« URSSAF T2 1 980 € » du handoff ; frise et échéances reçues : URSSAF de janvier (841 €) et d'avril (1 484 €), chacune au montant de son trimestre |
| Argent → périodes URSSAF | T4 2025 et T1 2026 déclarés, T2 2026 en cours |
| Pilote, barre du haut | Le rappel de la facturation électronique dit « en vigueur depuis N jours » un mois après le 1er septembre 2026, au lieu de rester « en retard » |
| Réglages → Données | « Charger un jeu de démonstration » le recale sur la date du jour |

Le Pilote garde ses écarts au handoff (doublons, « Décisions du jour »),
traités au lot 5. Le jeu d'essai montre que le Pilote annonce « en retard »
une période close encore dans sa fenêtre de déclaration : inscrit au lot 5.

## 18. Lot 5 (07/11) — le Pilote du handoff

Captures regénérées dans les deux thèmes et relues ; contrôle image contre
image par l'agent contrôleur (`docs/design/captures/*-pilote.png`) : conforme
avec réserves, les réserves gênantes corrigées dans le lot.

| Zone | Avant | Après |
|---|---|---|
| Salutation | « Bonjour Atelier de démonstration » + « 2 décisions t'attendent en juin 2026 » | « Bonjour Camille — deux décisions t'attendent. » + « Ton mois en un coup d'œil… » |
| Raccourcis | Une rangée coupée au bord droit à 1 440 px | Passent à la ligne en grand écran (défilement conservé sur téléphone) |
| Carte « Je peux me verser » | Demi-largeur, vide à côté | Retirée : le versable est dans la colonne Rémunération |
| Le flux du mois | Totaux seuls, détail replié | Surtitre « → LE FLUX DU MOIS · JUIN 2026 », étiquettes colorées, lignes avec pastilles cliquables (encaissé / en attente / en retard ; payé / à venir / à provisionner), versable cliquable, déjà versé, bouton dans la colonne |
| Santé | Carte, bandeau orange, trois rangées | Barre : phrase de synthèse, constats en ligne, autonomie en chiffre clé avec la réserve nommée |
| Tuiles Solde / À garder / Disponible / Seuil | Sous la santé | Retirées (en-tête d'Argent) |
| « Ce que je dois » | Carte demi-largeur | Retirée (colonne Sorties) |
| Décisions du jour | « À traiter », demi-largeur, lignes plates | Pleine largeur, surtitre, rangées bordées, tuile de gravité, retard souligné, ligne « levier → » |
| Argent → périodes URSSAF | Base encaissée seule | « À payer X € · avant le … » / « date limite dépassée » |

Ce qui reste du handoff hors du lot : la barre du haut et le rail (lot 6) ;
les modules « Dépendance client » et « CRA prêt » ; les feuilles de détail
des décisions (renoncé, écrit dans la liste de sortie).

## Lot 6 (07/11) — barre du haut et rail

Rail en formule A (décision n° 2) et barre du haut du handoff.

| Zone | Avant | Après |
|---|---|---|
| Rail | Sept entrées, dont « Facturer » | Six, comme le handoff ; une facture ouverte allume « Activité & congés » ; compteurs des factures additionnés sur Activité |
| Pied du rail | — | « Livre des recettes » (ouvre le registre d'Argent) et carte « Camille — Micro-BNC · ACRE », vers Réglages. Grand écran seulement, comme le handoff |
| Activité | Trois onglets | Quatre, dans l'ordre du handoff : Plan de charge · Missions · Factures · Clients. L'onglet suit l'adresse ; « Tes factures » en titre sur l'onglet Factures (le handoff garde « Ton plan de charge » : un titre qui ne décrit pas l'onglet ouvert apprend à ne plus le lire) |
| Barre du haut | Nom de l'écran, sélecteur d'année hors Pilote | « ‹ Juin 2026 › » à gauche (le nom de l'écran revient là où le mois n'a pas de sens : Réglages, rédaction), année à côté, pastilles, « Rechercher… ⌘K », « Exporter », « + Nouveau » |
| Barre du haut, téléphone | Une rangée | **Deux rangées, et plus collante** — écart assumé au handoff (« barre du haut sur un rang ») : 390 px ne tiennent pas le mois, trois pastilles et trois actions ; tout se chevauchait |
| « Exporter » | — | Livre des recettes (CSV), sauvegarde (JSON), compte rendu d'activité, factures. **Pas d'export FEC** (décision D6, et §8 ci-dessus) |

Contrôle image contre image par l'agent contrôleur, deux thèmes, sur Pilote,
Activité (plan de charge, factures), Argent et Réglages. Premier passage :
**non conforme** sur la barre du haut. À 1 440 px, avec plusieurs années de
données, la flèche « › » passait sous le libellé « Année » et la palette sous la
recherche : les libellés des pastilles ne se repliaient que sous 1 320 px, et la
barre portait trois contrôles de plus. Corrigé : repli sous 1 680 px, le mois ne
se comprime plus. Relevés et corrigés aussi : le mot « freel » manquait en tête
du rail (posé en CSS, l'entrée étant à 0,1 Ko de son budget), l'avatar est un
disque, et la capture de l'onglet Factures montrait « Chargement… » (le script
attend désormais la liste). Captures regénérées et relues.

Écarts restants, assumés : pastilles « Cloud / Google Drive / Qonto » du
handoff refusées (rien ne les alimente, ligne `Pastilles` de l'inventaire des
fonctions) ; pas de pastille « build » sous la carte utilisateur ; icônes du
rail et des onglets différentes de celles du handoff, et onglet actif souligné
plutôt que vert (mineurs) ; pas de compte sur l'onglet Factures (le facturier
compte lui-même, par période — deux nombres pour « combien de factures » se
contrediraient) ; « Exporter » et « + Nouveau » sur la rangée de la recherche en
grand écran ; sur Réglages, « Exporter » et « + Nouveau » restent là où le
handoff met « Enregistrer » (Réglages enregistre au fil de la saisie).

## Lot 7 (07/11) — finitions

| Zone | Avant | Après |
|---|---|---|
| Thème clair | Cartes blanches posées sur un fond presque blanc : on ne les distinguait pas | Fond de page teinté (`#eef2ee`), cartes détachées — capture relue |
| Contraste, quatre palettes | `--muted-2` et `--green` sous 4,5:1 (thème calme à 3,2) | Six jetons relevés à teinte constante ; un contrôle de `verifier` le tient désormais |
| Pastille « à traiter » | Dans le paquet d'entrée | Différée, comme les pastilles système (budget) |
| Facturier | Brouillon du mois avec ses propres flèches | Ses flèches déplacent le mois de la barre |

Contrôle image contre image par l'agent contrôleur, deux thèmes (Pilote,
Achats, Argent Trésorerie et Performance, Factures) : **aucune régression du
lot**. Textes secondaires lisibles, verts conservés, cartes claires
détachées, étiquettes en k€ sans chevauchement. La pastille « à traiter »
absente d'Argent et d'Achats ne montre que les sujets de l'écran ouvert, et la
démonstration n'en a aucun là : c'est voulu. Les écarts relevés sur Achats
(registre en tableau, rapprochement, filtre par compte), sur l'échéancier
(jalons réglementaires à venir) et sur trois libellés du handoff (« Réserve
matelas », « CA réalisé », « Réserve auto gardée ») sont antérieurs au lot et
déjà portés à la liste de sortie, sauf les libellés : ajoutés ci-dessous.

## Lot 8 (07/11) — l'écran Achats du handoff

| Zone | Avant | Après |
|---|---|---|
| Titre, période | « Achats », période « Tout » par défaut | « Achats & justificatifs », repère des pièces manquantes ; période « Mois », ancrée sur le mois de la barre |
| Tuiles | Total TTC, TVA récupérable, TVA perdue, à autoliquider | Les quatre du handoff : dépenses, TVA déductible, à rapprocher, justificatifs manquants (liseré ambre quand non nulles) ; l'autoliquidation en bandeau |
| Rapprochement bancaire | Seulement dans l'onglet Relevé | Bloc du handoff sur l'onglet Dépenses : opérations sans dépense avec l'action proposée, dépenses en attente de leur opération |
| Dépenses | Liste de cartes à pastilles | Registre en tableau, total, dépenses récurrentes « ↻ » et leur total, lien vers le dossier de TVA |
| Filtre par compte | — | **Lot 39 (5/12)** : segment « Tous · comptes · Non précisé » à droite de la barre de période (handoff `PeriodBar`/`acctseg`), colonne « Compte » dans le registre, liste « Compte » dans le formulaire, ligne « Compte » du détail. Même mouvement pour la **catégorie** (liste « Catégorie » du formulaire, ligne grise sous le fournisseur, ligne du détail) et le bouton « Photographier la pièce ». Le compte vient du schéma 32 ; le choix se fait à l'import du relevé (aucune maquette : soumis et validé par le propriétaire le 5/12) |
| Gestion des comptes, pièces sans fait, archive d'une année, achat en photo | — | **Lot 40 (5/12)** : planche `docs/design/direction/comptes-pieces.html` (aucune maquette existante ; dessinée d'après `compte.html` et la feuille calme, validée par le conseiller sur délégation du propriétaire, à revoir avant fusion). Écrans : « Tes comptes » (Relevé), « Pièces que plus rien ne désigne » et « Archive d'une année » (Données, rangées de la liste existante), champ « Photo de la pièce » en tête du formulaire d'ajout. **Lot 40 quinquies (6/12, #405)** : « Retirer » pour le seul compte choisi (décision du propriétaire), nom et « Renommer » côte à côte, archive d'une année selon la planche (sélecteur segmenté, comptes alignés, encadré ambré, bouton plein), contrôles natifs du Relevé stylés. *Écarts restants* : les vues sans données de démonstration (pièces orphelines, achat avec pièce) ne sont pas photographiées — lot 30 ; la confirmation du retrait l'est au jeu d'essai (`tresorerie-releve-retirer`), en rouge comme toute `ConfirmationSurPlace` (la planche la montrait en carte calme). *Écarts d'origine* : « Retirer » était offert sur chaque compte (corrigé) ; les écrans réutilisent les rangées et cartes existantes plutôt que les cartes de la planche ; contrôle visuel de l'application fait à la livraison (bureau et 390 px, calme et nuit ; la rangée « Pièces que plus rien ne désigne » photographiée avec des pièces semées) |
| Lien vers la facture rangée ailleurs (détail d'un achat, fiche d'une facture) | — | **Lot 40 bis (5/12)** : bloc « Lien vers la facture » sous le justificatif, titre en petites capitales comme les blocs voisins, champ + « Enregistrer le lien », puis « Ouvrir la facture (hôte) ». Aucune planche : calqué sur le bloc Justificatif, avertissement sur le lien de partage avant le collage ; captures `achats-detail` et `factures-piece` (vue ajoutée au lot 40 ter), bureau et 390 px, calme et nuit, relues ; **accord du propriétaire le 5/12** |
| Partage de la photo d'une pièce (détail d'un achat) | — | **Lot 40 ter (5/12)** : case « Pour la photo : garder aussi une copie dans FREEL » avant le champ photo, bouton « Partager la photo… (OneDrive, par exemple) », invitation à coller le lien au retour. Capture `achats-detail` relue (case visible), au bureau et à 390 px, calme et nuit — la vue rallongée pour que le bloc du lien entre dans le cadre ; **l'état « bouton visible » ne se capture pas** : le Chromium sans affichage ne partage pas de fichier, il est couvert par des tests d'écran |

Contrôle image contre image du lot 8 (agent contrôleur, deux thèmes et
téléphone) : conforme avec réserves, les réserves gênantes corrigées dans le
lot (navigation de mois en double, en-têtes chiffrés, indication de clic,
icônes, sous-ligne de franchise). Captures regénérées et relues.

## Lot 9 (08/11) — les Réglages du handoff

| Zone | Avant | Après |
|---|---|---|
| Organisation | Quatre onglets ; « Profil » mêlait l'entreprise, la trésorerie et le foyer fiscal | « Configuration » en deux colonnes : sept sections à gauche (icône, titre, sous-titre, chevron), le panneau à droite ; la section dans l'adresse |
| ACRE, versement libératoire | Cases à cocher | Interrupteurs, comme le handoff (`role="switch"`) |
| Facturation | IBAN et BIC perdus dans le profil | Section à part ; « Ta prochaine facture portera … » se LIT (lot 41, planche `reglages-facturation.html`) — aucun champ, un numéro tapé crée un trou ou un doublon |
| Champs du handoff absents | — | Code APE, préfixe, délai, logo : non dessinés, assumé (le propriétaire, 5/12 : « garder la même suite », taux « indiqué par mes factures »). Lot 41 : le prochain numéro se lit, le taux des pénalités s'écrit, le régime de TVA et l'option CA3 mensuelle se règlent dans Fiscal, le nom de famille au Profil |
| Lot 41 — écart à la planche `reglages-facturation.html` (contrôle visuel, 5/12) | — | Cartes « Numérotation », « Ta TVA » et « Toi », liste des régimes et interrupteur de l'option CA3 : conformes. Seul écart assumé : l'aide du nom de famille ne donne pas les jours de dépôt (« 15 ou 17, 16 ou 19 »), non revérifiés ici |
| Paramètres fiscaux | Liste déroulante de périodicité, puis la table des cotisations | Carte « Barèmes {année} en vigueur » (six valeurs en lecture seule, sans le bouton « Mettre à jour » : les barèmes sont dans le code) ; périodicité en bouton à deux positions Mensuelle / Trimestrielle ; la source d'un taux (adresse Légifrance) s'enroule au lieu de passer sur « vérifié le » |
| Données & export | Tableau de comptes, bouton isolé, champ fichier natif (« Choose File ») | Une ligne par geste, titre et explication à gauche, bouton à droite : livre des recettes (CSV), sauvegarde complète (JSON), restauration, démonstration, « Repartir de zéro » en rouge |
| Facturation | « Mentions posées d'office » | Les mentions se lisent, dans la forme où elles s'impriment, et suivent le régime (la mention 293 B disparaît au passage à la TVA) |
| Écarts assumés (second contrôle visuel) | — | « Mise à jour automatique des barèmes », « Alerte d'approche des seuils » (l'alerte existe, sans réglage), « Provisionner automatiquement », « Me rappeler le versement », « Synchronisation bancaire », « Export FEC » : aucun ne correspond à une fonction — non dessinés. « Effacer toutes les données » devient « Repartir de zéro » : rien n'efface le compte distant, et ce qui part est mis de côté. L'état « compte relié » de la section Compte n'est pas capturable sans projet Supabase |

## Lot 10 (08/11) — les justificatifs se sauvegardent

| Zone | Avant | Après |
|---|---|---|
| Réglages → Données & export | Sauvegarde « complète (JSON) » qui ne contenait aucune pièce | « Archive complète (ZIP) » en tête : nombre et poids des justificatifs, « Dernière archive le … » (vert) ou « Jamais archivés depuis ce navigateur » / « N déposés depuis » (ambre). La sauvegarde JSON devient « Sauvegarde des données (JSON) » et dit qu'elle n'emporte pas les pièces |
| Restauration | JSON seulement | JSON ou ZIP par le même bouton ; pour une archive, la confirmation donne sa date, ce qu'elle contient, les pièces d'ici qui seraient détachées, et deux gestes : « Tout remplacer par cette archive » et « Ajouter seulement les pièces manquantes » ; les pièces refusées sont listées une par une |
| Achats | — | Bandeau ambre « N justificatifs pas encore archivés : ils n'existent que dans ce navigateur » avec « Créer une archive », tant qu'il en reste ; chargé à part (l'écran est à 39,5 / 40 Ko) |

## Lot 11 (08/11) — le compte ne fuit pas

| Zone | Avant | Après |
|---|---|---|
| Réglages → Compte & synchronisation | — | Bloc « Règles d'accès », dès qu'un projet est configuré : un verdict par table (vert « ne se lisent pas sans connexion », rouge « EXPOSÉES : N ligne(s) », neutre « table absente », ambre « vérification impossible » et sa raison), « Vérifier », « vérifié le … » ; en cas d'exposition, alerte rouge avec le SQL à appliquer et « Copier le SQL » |

## Lot 12 (09/11) — l'impôt au taux de l'année

| Zone | Avant | Après |
|---|---|---|
| Argent → hypothèses de l'impôt | « restant à mettre de côté … soit Y € par mois » | « à mettre de côté aujourd'hui », taux moyen de l'année projetée, impôt estimé et chiffre d'affaires projeté, reste sur les encaissements à venir |
| Composition du versable | « Impôt sur le revenu » | « dont provision au taux de l'année projetée » |
| Pilote, premier rendu | Salutation, santé et décisions calculées d'emblée | Salutation neutre et phrase de santé vide un instant, le temps que le calcul « à traiter » arrive ; la carte Santé est en place dès le premier rendu |

## Lot 13 (09/11) — ce qui est dû

| Zone | Avant | Après |
|---|---|---|
| Détail de l'enveloppe TVA | Collectée et réglée | + « dont TVA autoliquidée sur tes achats de services dans l'Union : X € — date de dépôt à confirmer auprès de ton service des impôts », quand il y en a |
| Détail de la dette « impôt » | Taux sur les encaissements | + « Impôt sur le revenu à mettre de côté : X € (estimation) », ou le motif d'abstention |

## Lot 14 (11/11) — les écrans s'ouvrent d'un coup

| Zone | Avant | Après |
|---|---|---|
| Changement d'écran | « Chargement… » ~300 ms à chaque ouverture, même code déjà arrivé | Écran rendu directement une fois préchargé (au repos, après le premier rendu) : 25 à 170 ms selon l'écran ; le repli ne paraît plus que sur un lien direct ou un réseau lent |

## Lot 15 (11/11) — dossier de TVA

| Zone | Avant | Après |
|---|---|---|
| Préparer ma déclaration de TVA | Collectée et déductible | + bloc « Achats de services à l'étranger (autoliquidation) » : la liste, la ligne A3, les achats hors Union à part ; chez un redevable « la même TVA est déductible », chez un franchisé « une déclaration est à déposer… date à confirmer auprès de ton service des impôts » |

## Lot 16 (11/11) — pointer un encaissement depuis le Pilote

| Zone | Avant | Après |
|---|---|---|
| Panneau « Encaissements » (capture `pilote-encaissements`) | Absent : « clique un statut » emmenait au facturier | Atelier centré : à gauche « Reste à encaisser » (N factures · total) et une astuce ; à droite les factures émises non réglées, en retard d'abord (initiales, client, numéro · émise le · échéance, pastille « en retard », montant, « Marquer payé ») ; brouillons grisés « à émettre » ; pied « Encaissé ≠ facturé » et « Terminé ». Plein écran sur téléphone |
| « Marquer payé » | — | Ouvre sur la ligne la date (aujourd'hui, jamais future) et le mode (celui du dernier règlement du client, sinon virement) ; « Confirmer le règlement » écrit, « Annuler » referme |
| Pastilles des entrées du flux | Liens vers le facturier | Boutons qui ouvrent le panneau sur la facture cliquée, saisie déjà ouverte ; mêmes boutons dans le détail déplié (téléphone). Pastilles « encaissé » et sorties inchangées |
| Actions rapides, « + Nouveau » | — | « Pointer un encaissement » / « Encaissement » ouvrent le panneau de n'importe quel écran (`#/pilote/encaissements`) |
| Facturier › Enregistrer le règlement | Formulaire propre | Le même formulaire que le panneau (`FormulaireEncaissement`), mode proposé selon le client, date future refusée |

## Lot 17 (11/11) — pointer une échéance payée depuis le Pilote

| Zone | Avant | Après |
|---|---|---|
| Panneau « Sorties » (pas d'écran au handoff) | Absent : les pastilles des sorties menaient à l'échéancier | Atelier jumeau du panneau d'encaissement : « Reste à payer ce mois-ci » (N échéances · total), renvoi « N autres plus tard — voir l'échéancier », astuce ; lignes sigle de nature, libellé, « échéance le … », pastille « en retard », montant, « Marquer payée » ; pied « Payée, l'échéance sort des provisions » et « Terminé » |
| Pastilles des sorties du flux | Liens vers l'échéancier | Boutons qui ouvrent le panneau sur l'échéance cliquée (aussi dans le détail déplié) ; « payé » et « Charges sur encaissements » gardent leur lien |
| Détail de la dette › Enregistrer le paiement | « Payé aujourd'hui » / « Annuler » | Date du débit et montant débité sur la ligne, « Confirmer le paiement » |
| Échéancier › Enregistrer le paiement | Formulaire propre | Le même formulaire (`FormulairePaiement`) ; date future refusée |

## Lot 18 (11/11) — les lignes d'une facture se conservent

| Zone | Avant | Après |
|---|---|---|
| Facturier › Revoir la facture | Une seule ligne au prix du total ; refus pour une facture à deux taux ; refus pour toute facture de la démonstration (TVA « inconnue ») | Les lignes du document émis, telles que le client les a reçues ; les factures d'avant le schéma 20 gardent l'ancien comportement |
| Bandeau de la réédition | « le détail des lignes n'est pas conservé » toujours | Deux phrases : « avec les lignes conservées à l'émission : c'est celui que ton client a reçu », ou l'aveu du détail perdu pour une facture d'avant le schéma 20 (trouvé au contrôle visuel : le bandeau mentait sur un document à deux lignes) |

## Lot 19 (11/11) — le brouillon du mois passe par l'éditeur

| Zone | Avant | Après |
|---|---|---|
| Activité › Factures › La facture du mois | « Émettre cette facture », en un clic, quel que soit le régime | En franchise : « Émettre cette facture » et « Ajuster avant d'émettre » ; hors franchise : « Rédiger cette facture » seulement |
| Nouvelle facture | Toujours vierge | Préremplie depuis le brouillon (`#/facture/brouillon:<mois>:<client>`), avec un bandeau qui dit d'où viennent les lignes, ou que le brouillon n'existe plus |

## Lot 20 (11/11) — le dossier de TVA ventile par taux

| Zone | Avant | Après |
|---|---|---|
| Argent › Préparer ma déclaration de TVA | Base et TVA collectée en total seulement | + « Collectée, par taux » (base et TVA, du plus fort au plus faible) ; bandeau qui nomme les factures mêlées à répartir à la main ; aide corrigée (les lignes sont conservées depuis le schéma 20) |

## Lot 21 (11/11) — le relevé ne s'efface plus d'un clic

| Zone | Avant | Après |
|---|---|---|
| Achats › Relevé › Effacer les opérations importées | Un clic vidait tout | Confirmation sur place : combien d'opérations partent, combien étaient rapprochées ou pointées, et que les dépenses et recettes restent |
| Achats › Relevé › chaque opération | Aucun retrait possible | « Retirer du relevé », confirmé sur la ligne |

## Lot 22 (11/11) — rien ne s'annule ni ne s'efface d'un clic

Une seule confirmation sur place (`ConfirmationSurPlace`), rouge pâle, qui
dit la conséquence et pose le focus sur « Garder ». Contrôle visuel sur le
jeu de démonstration, sombre 1440 et clair 390 : facturier, détail d'une
dépense, échéancier, barème, relevé — aucun débordement, aucune erreur.

| Zone | Avant | Après |
|---|---|---|
| Activité › Factures › Annuler par un avoir | Un clic émettait l'avoir ; absent d'une facture envoyée | Confirmation sous la rangée d'actions, qui distingue facture encaissée (remboursement au livre) et facture due ; offert aussi sur une facture envoyée |
| Activité › Factures › Supprimer le brouillon | Un clic | Confirmé, avec le montant, le client et le numéro libéré |
| Argent › Livre des recettes › Annuler par écriture inverse | Un clic ; le bouton restait sur une écriture déjà annulée | Confirmé ; disparaît une fois l'écriture inverse inscrite |
| Achats › détail d'une dépense › Supprimer | Un clic | Confirmé, montant au centime comme la fiche |
| Argent › Échéances › Repasser à payer, Supprimer cette échéance | Un clic | Confirmés |
| Activité › Carnet › Supprimer ce client / cette mission | Un clic, refus après coup | Refus avant la confirmation ; sinon confirmé |
| Config › Fiscal › Retirer une période saisie | Un clic | Confirmation SOUS le tableau : posée dans la dernière cellule, elle élargissait le tableau et poussait ses premières colonnes hors de la carte en grand écran |
| Activité › Semaine › Revenir au rythme | Un clic | Confirmé, en comptant les journées |
| Achats › Relevé | Confirmations propres au lot 21, focus perdu | Le composant commun ; le focus va sur « Garder » |
| Achats › détail d'une dépense, Factures › Pièce jointe › Détacher | Un clic | Confirmé, avec la TVA récupérable qui part |

## Lot 24 (11/11) — la bascule

| Zone | Avant | Après |
|---|---|---|
| Adresse du site | Ancienne version à la racine, nouvelle sous `/v2/` | Nouvelle à la racine ; `/v2/` y redirige en gardant l'écran |
| Ancienne version | Modifiable, à la racine | Sous `/legacy/`, en lecture seule, bandeau rouille « rien n'y est enregistré » collé sous son en-tête, lien vers la nouvelle (1440 et 390 relus, au repos et en défilement) |

## Lot 25 (11/11) — effacer ses données du compte

| Zone | Avant | Après |
|---|---|---|
| Config › Compte & synchronisation | Aucun moyen d'effacer le compte | Section « Effacer mes données du compte », sous un filet, après les gestes courants : deux boutons, chacun confirmé sur place ; bilan sous les boutons ; ce qui reste (identifiant, données de l'appareil) dit en clair |

## Lot 26 (12/11) — l'accueil à la première ouverture

Le handoff n'a pas d'écran d'accueil : celui-ci reprend le panneau « atelier »
des encaissements, trois cartes de chemin et un lien discret vers la
démonstration.

| Zone | Avant | Après |
|---|---|---|
| Première ouverture (dossier vide) | Pilote à zéro, aucune piste | Panneau « Bienvenue dans Freel » : commencer (six questions), reprendre l'ancienne application, restaurer une sauvegarde ; « Voir la démonstration » |
| Tous les écrans, jeu de démonstration chargé | Rien ne le distinguait d'un vrai dossier | Bandeau pointillé « Démonstration : ces données sont fictives », lien vers Données |

## Lot 27 (12/11) — l'impôt sur le revenu suit ses échéances réelles

| Zone | Avant | Après |
|---|---|---|
| Argent › Échéancier, frise | L'automne paraissait vide tant que l'avis de l'an passé n'était pas saisi | Le solde estimé de l'an passé posé à ses dates officielles, point en pointillé, étiquette « estimé », entrée de légende « estimé, avis à venir » ; jamais « en retard » |
| Argent › Échéancier, frise sur téléphone | Des jalons mensuels s'empilaient en une bouillie illisible (écart fixé en fraction d'année) | Écart mesuré en pixels ; deux rangs ; une étiquette qui ne tient nulle part se tait à l'écran (le point reste, le texte reste lu). Le point d'un jalon du second rang reste sur l'axe, relié à son étiquette par un trait pointillé — la référence pose les points sur l'axe |
| Argent › Provisions, note d'impôt | Un total, sans d'où il vient | Pli « L'impôt AAAA, mois par mois » : encaissé, impôt du mois, acomptes prélevés (s'il y en a), à garder fin de mois ; chargé au repos, dans son propre module |
| Saisir une échéance › Impôt › solde | Montant et date à saisir à la main, quatre fois | « Revenus de l'année », « Reste à payer sur l'avis », « Avis reçu tardivement » et l'aperçu des prélèvements (dates, montants) avant d'enregistrer ; bouton « Enregistrer les 4 prélèvements » |
| Saisir une échéance › Impôt › acompte | — | L'aide dit le 15 de chaque mois (ou au trimestre) et l'absence d'acompte la première année |

Le handoff n'a ni ce formulaire ni ce tableau ; la frise du handoff ne montre
aucun cas de jalons rapprochés. Contrôle visuel : sondes dans les deux thèmes
et à 390 px (frise, pli mois par mois, formulaire de l'avis).

## Lot 28 (13/11) — déclaration datée, opération ignorée

| Zone | Avant | Après |
|---|---|---|
| Argent › Échéancier, Périodes URSSAF | Pastille « Déclarée » et « Annuler » | Pastille « Déclarée », « le » et un champ de date ; dessous, « payée le … » ou « à payer avant / depuis le … » ; « Annuler la déclaration » — « Annuler » seul, collé à « payée le … », se lisait « annuler le paiement » |
| Achats › Relevé, une opération à traiter | Rémunération, sans contrepartie | Un troisième geste, « Ignorer » ; l'aide de la carte dit la différence avec « sans contrepartie » |
| Achats › Relevé, une opération ignorée | — | « Ignorée — ne compte pas dans ton solde » et « Reprendre » |

Pas de maquette pour le relevé ; l'échéancier sera redessiné au lot 53 d'après
`design/direction/obligations.html`, qui dit aussi l'avance ou le retard
(« deux jours avant la limite »). Contrôle visuel à 390 px, deux thèmes, sur
un jeu de démonstration complété le temps de la capture d'une ligne ignorée,
d'une ligne à traiter et d'une période à date inconnue. Les captures se
prennent désormais en français : le navigateur du bac à sable photographiait
les champs de date « mm/dd/yyyy ». Le relevé a sa capture (`achats-releve`).

Relevé en passant, hors du lot : les opérations du relevé ne sont pas triées
par date (ordre d'import) — à reprendre au lot 55 (listes).

## Lot 56 (14/11) — la chaîne qui publie

Aucun écran ne change : le lot ne touche pas le code servi. Pas de contrôle
visuel à faire ; les captures du `verifier` (responsive, bascule) passent
désormais aussi dans la chaîne, à chaque PR.

## Lot 57 (14/11) — le compte garde la mémoire

| Zone | Avant | Après |
|---|---|---|
| Config › Compte, connecté | Envoyer, charger, reprendre, effacer | Section « États précédents du compte » entre les gestes et l'effacement : la limite dite d'abord (écrasement par erreur, pas session volée), « Voir les états précédents » à la demande, une ligne par état (date du serveur, numéro dessous), « Revenir à cet état » confirmé sur place ; un état d'un schéma postérieur se dit, sans bouton |
| Config › Compte, SQL non exécuté | — | Alerte « Le serveur ne garde pas encore les états précédents », SQL copiable |
| Bloc SQL à copier (toutes les alertes) | Hauteur libre | Hauteur bornée, défile : le script de la mémoire passe cent lignes et repoussait « Copier le SQL » trois écrans plus bas |
| Règles d'accès | Deux tables | Trois : « États précédents du compte » |

Pas de maquette pour Compte : la section reprend les gestes de l'écran
(liste d'opérations, confirmation sur place). Contrôle visuel à 390 px, deux
thèmes, serveur simulé (liste avec un état confirmé et un état d'un schéma
postérieur ; table absente). Deux écarts corrigés au contrôle : le numéro
d'enregistrement qui tombait seul à la ligne, le SQL qui repoussait son
bouton.

## Lot 29 (14/11) — « Enregistrer en brouillon »

| Zone | Avant | Après |
|---|---|---|
| Rédaction › Totaux | « Émettre la facture » seul | « Enregistrer en brouillon » à côté (inactif sur une page vierge), puis « Enregistrer le brouillon » ; message sous les boutons. Les deux boutons alignés par le bas, 44 px chacun |
| Rédaction rouverte | — | Titre « Brouillon de facture », client et lignes repris ; un brouillon disparu le dit |
| Facturier, ligne d'un brouillon | « Supprimer le brouillon », « Joindre une pièce » | « Reprendre le brouillon » en tête ; « Sans numéro » à la place du numéro |

Contrôle visuel à 390 px, deux thèmes, jeu de démonstration complété le temps
de la capture d’un brouillon enregistré (capture ponctuelle, hors du script).
Deux écarts corrigés au contrôle : un bouton étiré à 56 px par la rangée, et
un brouillon déjà numéroté qui aurait été émis sous le numéro suivant.

## Lot 46 (14/11) — facture conforme 2026-2027

| Zone | Avant | Après |
|---|---|---|
| Document de facture | Nom seul ; trois mentions | « Nom EI » ; mentions datées, escompte, nature des opérations, option débits s'il y a lieu ; « SIREN … · SIRET … » pour le client ; « Référence de commande … » sous les dates |
| Rédaction › Destinataire | Client, date | + « Référence de commande » (facultative, préremplie depuis la mission) |
| Mission (formulaire) | — | « Référence de commande du client » |
| Réglages › Facturation | IBAN, BIC, mentions | + « Ma plateforme agréée » (et « Inscrit depuis le ») ; case « option débits » hors franchise ; sous-titre de section « RIB, mentions, plateforme agréée » |
| Pilote › Décisions | « Réception obligatoire », se taisait un mois après le 01/09 | Reste tant que la plateforme manque, lien « Renseigner ma plateforme » |

Contrôle visuel à 390 px, deux thèmes : rédaction (document), Réglages ›
Facturation, Pilote. Écart corrigé avant livraison : le lien d'action du
rappel débordait le Pilote (381 px, contrôle responsive).

## Lot 33 (14/11) — « Reste à sortir » : un seul total

| Zone | Avant | Après |
|---|---|---|
| Argent › détail d'une enveloppe | « Reste à sortir » différent de la vignette (impôt, TVA, CFP) ; « Impôt sur le revenu à mettre de côté : X en plus des lignes » | Même total que la vignette ; « dont … » pour les parts hors lignes ; écart affiché s'il existe |
| Lignes du détail | « CA Encaissé En 2026-04 » (une capitale par mot, mois en clé) | « CA encaissé en avril 2026 » |

Contrôle visuel à 390 px, deux thèmes, démonstration : détails « Impôt »
(285 €, comme la vignette) et « URSSAF » (1 659 €, comme la vignette).

## Lot 35 (15/11) — mis de côté pour l'impôt

| Zone | Avant | Après |
|---|---|---|
| Achats › Relevé, un débit à traiter | Rémunération, Sans contrepartie, Ignorer | + « Mis de côté pour l'impôt » ; la ligne classée se lit ainsi |
| Pilote › Flux, colonne Rémunération | Versable, déjà versé | + « À mettre de côté pour l'impôt : X » sous le versable |

Contrôle visuel à 390 px, deux thèmes : relevé (démonstration complétée le
temps de la capture d'un virement « impôt » et d'un débit à traiter), Pilote
du jeu d'essai (impôt au barème).

## Lot 58 (15/11) — aucun écran touché

Le lot pose une politique de contenu sur la copie publiée de l'ancienne
version et un refus du cadre dans le premier script des deux versions. Aucun
écran ne change : `verifier:bascule` constate que l'ancienne s'affiche
toujours, bandeau de lecture seule compris, et que la nouvelle se charge comme
avant à la racine.

## Lot 59 (15/11) — Données et Compte

| Zone | Avant | Après |
|---|---|---|
| Données | « Repartir de zéro » seul en zone sensible ; note « l'ancienne version n'est jamais effacée » | + « Ce qui protège tes données » (phrase sur le verrouillage et le chiffrement) ; + « Effacer cet appareil », panneau sous la liste (archive proposée d'abord) ; note corrigée |
| Compte, connecté | « Se déconnecter » | + « Se déconnecter et effacer cet appareil » ; une ligne dit ce que la déconnexion simple laisse |

Contrôle visuel à 390 px, deux thèmes, panneau ouvert : un écart corrigé avant
livraison (le panneau de Données s'encadrait dans un second cadre ; « tes 0
pièce » quand il n'y en a pas). Aucun débordement horizontal.

## Lot 31 (16/11) — Activité › formulaire de mission, liste des missions

Maquette `design/direction/mission-clients.html`, validée par le propriétaire
le 16/11.

| Zone | Avant | Après |
|---|---|---|
| Clients d'une mission | « Retirer » immédiat, sans retour ; aucun arrêt | « Arrêter ce client le… » avec confirmation chiffrée ; « arrêté le … » / « depuis le … » et pastille ; « Retirer » confirmé, « L'arrêter à la place » |
| Facturation (≥ 2 clients) | — | « Une facture commune » / « Une par client », payeur de chaque client pris dans le carnet |
| Liste des missions | Le client, seul | « Pour X jusqu'au 13 mars, puis Y » quand un client est arrêté |

Contrôle visuel à 390 et 1150 px, clair et sombre (formulaire, retrait, retrait
à trois choix, liste). Deux écarts corrigés avant livraison : « Retirer quand
même » prenait le bouton plein d'un geste conseillé sur un client déjà
arrêté ; passer à « Une par client » faisait disparaître la facture commune du
repérage. Écarts assumés à la maquette : libellés « Clients opérationnels » et
« Ajouter un client opérationnel » gardés (le carnet a déjà « Ajouter un
client »), libellés de champ en capitales comme le reste du formulaire.

## Lot 51, phase 1 (16/11) — la barre du haut, Réglages › Affichage

Maquette `design/direction/navigation.html`, validée le 16/11.

| Zone | Avant | Après |
|---|---|---|
| Barre du haut | Mois et année, thème, Exporter, « à traiter », recherche, + | Recherche, synchronisation écrite (icône nommée au téléphone), masquer les montants, « + Nouveau » |
| Période | Dans la barre, pour tous les écrans | Une seule par écran, dans son en-tête (Pilote : carte du flux ; Argent, Outils : l'année ; Achats : sa barre ; Activité : la grille) ; le mois reste partagé |
| Thème | Menu de la barre | Réglages › Affichage : quatre cartes Calme, Nuit, Sombre, Clair ; « Masquer les montants » ; Calme par défaut |
| Détail du dû | « Reste à sortir » | « Ce qui est dû » |

Contrôle visuel du Pilote et d'Affichage à 390 et 1 440 px, Calme et Nuit.
Écarts assumés : la synchronisation écrit l'état du compte, pas une heure
(aucune heure n'est conservée) ; « Masquer » reste en icône au téléphone en
attendant le volet « Plus » (phase 2) ; l'année se choisit dans un menu.

## Lot 51, phase 2 (16/11) — le rail, le volet « Plus », chaque contenu à sa place

Maquette `design/direction/navigation.html`, validée le 16/11. Les contenus
déménagent sans être redessinés : la composition de chaque écran selon sa
maquette appartient à son lot.

| Écran | Avant | Après |
|---|---|---|
| Rail | Pilote, Activité, Argent, Achats, Outils ; Config et le livre en pied | Pilote, Activité, Factures, Trésorerie, Obligations, Achats ; sous un filet, Simulateurs et Réglages ; la carte d'identité mène aux Réglages |
| Téléphone | Barre basse, un seul libellé en portrait | Pilote, Activité, Factures, Trésorerie, Plus — cinq entrées nommées ; « Plus » ouvre Obligations (compteur), Achats, Simulateurs, Réglages et l'interrupteur « Masquer les montants » |
| Activité | Planning, Missions, Factures, Clients | Planning, Missions, Compte rendu (venu des Outils), Analyse (venue d'Argent › Performance, avec les cartes d'analyse) ; l'année de l'Analyse dans l'en-tête de l'onglet |
| Factures | Deux onglets d'Activité | Un écran : Facturier, Clients |
| Trésorerie | Argent › Trésorerie | Le même corps, puis « Tu peux te verser » et la capacité de versement, puis une carte Banque (relevé et rapprochement, venus d'Achats) |
| Obligations | Argent › Échéancier | Un écran : frise, échéances, périodes URSSAF, l'année dans l'en-tête, liens vers la TVA, le livre des recettes, la DES |
| Achats | Dépenses, Relevé | Dépenses seules |
| Simulateurs | Outils : CRA, Impôt & CFE | Impôt & CFE |
| Réglages | Config, avec un lien seul « Livre des recettes » | Réglages, sans ce lien |

Contrôle visuel des huit écrans à 390 et 1 440 px en Calme, du Pilote en Nuit
et du volet « Plus » ouvert ; aucun débordement. Trois écarts corrigés avant
livraison : l'Analyse débordait au téléphone (422 px pour 390 — le texte replié
d'une note de tuile échappait au rognage ; le défaut existait sous Argent, rien
ne mesurait cet onglet au téléphone) ; la frise et la liste d'Obligations se
touchaient ; les cartes venues de deux écrans se collaient dans l'Analyse.
Écarts assumés : la composition des maquettes de Trésorerie (lot 49),
d'Obligations (lot 53) et d'Activité (lots 48 et 50) se fait dans leurs lots ;
« Échéances reçues » reste tronqué au téléphone par son bouton (la liste
disparaît au lot 53) ; le volet dit « déclarer, payer, tenir les registres »
tant que les pièces à fournir n'existent pas (lot 53).

## Lot 51, les cinq mots (16/11)

| Zone | Avant | Après |
|---|---|---|
| Onglets d'Activité, téléphone | Le quatrième (« Analyse ») coupé à 390 px | En portrait, les onglets se partagent la rangée et un libellé passe sur deux lignes si la police de l'appareil l'exige (mesuré avec une police plus large à 360 et 320 px) ; cibles de 44 px ; `verifier-responsive` refuse en portrait une rangée d'onglets qui glisse |
| Libellés d'argent | « Sorties », « dus », deux « tu peux te verser » | Les cinq mots ; un contrôle de lexique lit le texte rendu de chaque écran et de ses onglets |

Relu sur capture à 390 px, Calme : Pilote, Trésorerie, Activité › Analyse,
Obligations. Écart assumé : le titre de la carte de projection reste tronqué
au téléphone, comme l'était le précédent (lot 49).

## Lot 53, phase 3 (20/11) — Obligations, d'après ses deux maquettes

Maquettes `design/direction/obligations.html` (bureau) et
`obligations-telephone.html` (téléphone), validées le 17/11 avec leurs écarts
appliqués au bureau (décision 25). Captures `captures-app/{calme,nuit}-obligations{,-390}.png`
et `…-obligations-dossier{,-390}.png` (le dossier ouvert par son adresse ; au
téléphone, le volet), plus le jeu d'essai au 15/12 (`essai/calme-obligations*.png`)
qui montre ▲ et ◇.

| Zone | Avant | Après |
|---|---|---|
| En-tête | « Tes obligations », menu des années | Titre dérivé de la pastille du rail (« Trois choses à faire, dont une en retard. »), sous-titre de la maquette, segment des années, « Ajouter au calendrier » |
| Frise | Jalons nommés sur un axe, repère « auj. » | Une ligne par nature, un signe par mois, bande du mois courant, trait tenu, légende des quatre signes (en tête de carte au bureau, dessous au téléphone), mois en une lettre au téléphone |
| Liste | « Échéances reçues » par mois + « Périodes URSSAF » | « À faire et à venir » : bloc date (ambré le mois de la limite), intitulé et détail, montant (≈), pastille ; « + Saisir » en tête ; faites repliées |
| Dossier | Aucun (registres seulement) | À droite au bureau (5 contre 8), en volet au téléphone ; celui de la prochaine chose à faire par défaut |
| Pièces | Absentes | Grille de quatre au bureau, liste au téléphone, chacune modifiée sur place |
| Registres | Trois boutons en rangée | « Registres : livre des recettes · TVA · DES » en pied |

Relu sur capture, 390 et 1 440 px, Calme et Nuit, contre les deux maquettes.
Écarts corrigés avant livraison : « déclarable du 1ᵉʳ juillet au 31 juillet »
(la maquette : « du 1ᵉʳ au 31 juillet ») ; « de avril » ; le volet du dossier
photographié en pleine page flottait au milieu de l'image (le script prend
désormais l'écran). Écarts assumés, avec leur motif :

- la police est la pile système, pas Hanken Grotesk ni JetBrains Mono (décision 6) ;
- « URSSAF, T2 2026 » et non « 2ᵉ trimestre 2026 » : le libellé est celui du
  domaine, partagé avec le Pilote et « à traiter » — le changer est un lot de mots ;
- la liste ne porte pas la couleur de chaque charge : la maquette ne la dessine
  pas, la frise la porte (le filet de l'ancienne carte est parti avec elle) ;
- l'en-tête de la liste garde le chevron du pli : le résumé replié (reste à
  payer, prochaine limite) était une fonction de l'ancienne carte ;
- la date de la TVA autoliquidée vient des règles, pas de la maquette : sans
  nom d'exploitant, la démonstration la laisse sans jour (« — juin ») et
  demande le nom dans le dossier, plutôt que d'inventer l'initiale ;
- l'état « non suivi » (rond gris en pointillé, nommé par la légende quand la
  frise en porte un) vient des règles : une limite passée avant le 17/11, que
  l'application ne savait pas noter. **Corrigé à la relecture** : la
  démonstration figée au 10 juin en montrait sur une TVA de juin et de juillet
  et sur l'impôt — des limites qui n'étaient pas passées, ou une déclaration
  que la démonstration n'avait pas faite. Elle montre maintenant ce que dessine
  la maquette : la TVA de mai ◇ à déclarer, la déclaration de revenus ● faite ;
- **Pilote, au téléphone, corrigé à la relecture** : l'action d'une décision
  passe sous son texte sous 480 px — « Renseigner ma plateforme », à côté,
  réduisait le corps à un mot par ligne. Le Pilote reste à refaire au lot 52 ;
- au téléphone, ouvrir le volet par son adresse pose le focus sur sa poignée,
  dont l'anneau se voit sur la capture : c'est le `Sheet` commun, qui focalise
  son premier élément.

## Lot 34-bis (21/11) — Réglages › Profil, Paramètres fiscaux ; Simulateurs

Aucune maquette ne dessine ces trois ajouts : ils prennent les composants
existants de l'écran où ils se posent (`Champ`, `Interrupteur`,
`BlocConfirmation` en prudence, la note du comparateur), sans style nouveau
qu'une marge. Captures `captures-app/{calme,nuit}-reglages-profil{,-390}.png`,
`…-reglages-fiscal{,-390}.png` et `…-simulateurs{,-390}.png`. Les états qu'aucune
capture de démonstration ne montre — la question ouverte, le changement à venir,
un affilié Cipav — ont été photographiés à part, en Calme et Nuit, 1 440 et
390 px, et relus.

| Zone | Avant | Après |
|---|---|---|
| Réglages › Profil | Type d'activité, puis le numéro de TVA | + « Ta caisse de retraite » (SSI / Cipav) sous le type d'activité, en BNC seulement, avec l'aide de l'attestation d'affiliation |
| Réglages › Profil, versement libératoire | L'interrupteur écrivait au clic | La bascule ouvre sur place « Depuis quand ? », la règle du 30 septembre en une phrase, « À partir du 1ᵉʳ janvier … (je change d'option) » en bouton plein, « Depuis le début de mon activité (je corrige une erreur) » en contour, « Annuler » ; le résumé dit « À partir du 1ᵉʳ janvier … » tant que le changement n'a pas pris effet |
| Réglages › Paramètres fiscaux | Table de la SSI | Table de la caisse, et une phrase pour un affilié Cipav |
| Simulateurs › comparateur | « Ce que ce calcul ne dit pas » disait le plafond inconnu | Une note sous le comparatif : « Le versement libératoire n'est ouvert en 2027 que si ton revenu fiscal de référence de 2025 ne dépasse pas 29 579 € (1 part) — il figure en première page de ton avis d'impôt 2026. » ; la limite repliée ne parle plus que du revenu, que l'application ne lit pas |
| Réglages › Profil, « Depuis quand ? » (relu) | « À partir du 1ᵉʳ janvier suivant » en toute saison | Passé le 30 septembre : « À partir du 1ᵉʳ janvier » de l'année d'après, et « Demandé avant le 30 septembre » en lien dans la phrase |
| Pied du rail, sous-titre de Profil (relu) | « Micro-BNC · ACRE » | « Micro-BNC · Cipav · ACRE » pour un libéral de la Cipav |

Écarts assumés, avec leur motif :

- la caisse est dans Profil, à côté du type d'activité, de l'ACRE et du
  versement libératoire, et non dans Paramètres fiscaux : c'est là que vivent
  ces trois réglages (la feuille de route les plaçait dans `Config.fiscal`),
  et c'est le type d'activité qui la fait paraître ;
- l'option s'intitule « Sécurité sociale des indépendants », sans « (SSI) » :
  dans la colonne de 267 px du bureau, le sigle faisait couper le libellé
  (« … indépendants (S ») — **corrigé à la relecture de la capture** ;
- l'ordre des deux réponses est l'inverse de la feuille de route : le geste qui
  ne réécrit rien passe devant et plein, la correction — qui réécrit les années
  passées — reste possible en contour, comme les autres confirmations de
  l'application.

## Lot 48 (21/11) — Activité › Missions, le carnet de commandes

Maquette `design/direction/activite.html` (capture `direction/captures/activite-calme.png`).
Captures `captures-app/{calme,nuit}-activite-missions{,-390}.png`, et le jeu
d'essai au 15/12 (`essai/{calme,nuit}-activite-missions.png`), qui montre
« Couvert, sans fin fixée. » et une mission terminée sans facture rattachée.
Les autres captures changent d'un seul détail : la pastille « 1 » d'Activité
au rail (la fin de la refonte, à préparer).

| Zone | Avant | Après |
|---|---|---|
| En-tête | « Ton plan de charge » (le titre du planning), « Ajouter une mission » en bouton carré | « Couvert jusqu'au 31 juillet. » (ou « Couvert, sans fin fixée. », « Rien de signé. »), sous-titre de la maquette, « + Ajouter une mission » en pilule de 46 px |
| Tuiles | Aucune | Carnet signé (courbe des jours signés), Fin de visibilité (« ◇ À préparer »), Occupation du mois (courbe sur douze mois) — `components/Tuile`, la tuile à tendance de la planche, construite commune |
| Douze mois | Aucun | Frise : nom, client (« X, par Y » pour un intermédiaire), tarif ; barre de la teinte `--k1t`…`--k3t` jusqu'à l'échéance, rond au bout ; prospect en pointillé ; bande du mois courant, trait « aujourd'hui » ; rangée « Jours signés » ; légende en tête de carte ; bandeaux de fin annoncée et de reconduction |
| Liste | Une liste : nom, montant à droite, méta en ligne | Tableau « Toutes les missions » : filtres avec nombres, avatar teinté aux initiales du client, sous-titre (commande, clients finaux ou suite des clients, « Terminée en … », « À partir de … »), Facturée à (« intermédiaire »), Tarif, Jours faits et barre, Facturé, Encaissé, Fin, État ; chiffres en Mono, alignés à droite |
| Téléphone | La liste, pleine largeur | Tuiles qui défilent (84 %, accrochées) ; frise au gabarit serré (mois en une lettre, noms au-dessus des barres sur un liseré, même hauteur de ligne) ; tableau en cartes : nom, client, état, jours et fin, puis tarif · facturé · encaissé ; cibles de 44 px |
| Bureau étroit | — | Le tableau passe en cartes de deux rangées quand SA carte a moins de 940 px (requête de conteneur) : à 1 150 px de fenêtre, il débordait la page de 82 px |

Relu sur capture, 1 440 et 390 px, Calme et Nuit, démonstration et jeu
d'essai, contre la maquette. Écarts corrigés avant livraison : l'espace du
« + » rognée dans la pilule ; au téléphone, les filets de la frise et le trait
« aujourd'hui » barraient les noms (liseré de la carte, noms posés après), et
« 15,5 15,5 » se lisait « 15,515,5 » sous 30 px de colonne (un mois sur deux
descend d'une ligne) ; un nom coupé à 34 signes là où la carte en tenait 43 ;
le débordement à 1 150 px. La capture pleine page du téléphone montre la barre
basse, fixée, par-dessus la rangée des jours signés : photographiée seule, la
carte la porte entière. Écarts assumés, avec leur motif :

- la police est la pile système (décision 6) ;
- « + Ajouter une mission » en contour, pas en vert plein : « + Nouveau », dans
  la barre du haut que la maquette ne dessine pas, est déjà l'action pleine de
  l'écran (une seule par écran, `DIRECTION-VISUELLE.md`) ;
- la démonstration n'est pas celle de la maquette : la refonte finit le
  31 juillet (pas le 28 août), l'identité de marque est un client direct
  reconduit au mois, la carte & menus a fait une demi-journée sur trois au
  10 juin — d'où deux bandeaux (une fin, une reconduction) au lieu d'un ;
  changer les dates de la démonstration aurait changé tous les autres écrans ;
- « Commande n° BC-0142 » est porté par la démonstration ; « Devis envoyé le
  2 juin » ne l'est pas : le schéma n'a pas la date d'un devis, l'écran dit
  « À partir de septembre » (question au propriétaire, liste de sortie) ;
- sous l'encaissé, « reste … » en ambre et, sous le facturé, « partagé avec N
  autre(s) » : la maquette ne les dessine pas, l'ancienne liste les portait —
  aucun nombre ne se perd ;
- « Missions 6 » garde son compte dans l'onglet : la maquette n'en dessine sur
  aucun onglet, la règle de l'application en pose un sur les listes ;
- la courbe du carnet est la rangée des jours signés des douze mois à venir :
  la maquette ne dit pas ce qu'elle trace, et l'histoire du carnet ne se
  reconstitue pas (le statut d'une mission n'est pas daté).

## Lot 49 (21/11) — la Trésorerie, d'après sa maquette

Maquette `design/direction/tresorerie.html` (capture `direction/captures/tresorerie-calme.png`).
Captures `captures-app/{calme,nuit}-tresorerie{,-390}.png`, la vue Année
`captures-app/{calme,nuit}-tresorerie-annee{,-390}.png`, et le jeu d'essai au
15/12 (`essai/…tresorerie…`), qui montre le bandeau de la part gardée (10 %), un
trimestre URSSAF en retard sorti le mois courant et l'impôt prélevé à l'automne.

| Zone | Avant | Après |
|---|---|---|
| En-tête | « Ta trésorerie », étiquette « Dû · 100 % couvert », menu d'année | « Ton solde n'est pas tout à toi. », sous-titre de la maquette, bascule « 12 mois à venir \| Année 2026 » (segment de 44 px) |
| Tête de l'écran | Quatre tuiles, anneau du solde, enveloppes en vignettes | Rangée de la maquette : « Du solde à ce que tu peux te verser » (cascade de cinq lignes, barres de 12 px posées sur le solde, « 7 527 € » en vert 20 px, pied et bouton vert plein) et « Ce qui est dû » (total Mono 30 px, pastille, barre de répartition, quatre lignes à puce) |
| Projection | Graphe combiné de l'année, puis une carte pliée de projection | « Tu peux te verser 1 896 € par mois jusqu'en mai 2027 » : courbe monotone du disponible, constaté plein et prévu en pointillé, dégradés, réserve en pointillé ambre étiquetée, pastille « aujourd'hui », pic en carte, point bas en ambre, trois graduations en Mono ; les deux « et si » à droite du titre ; légende et « Voir en tableau » en pied |
| Entrées et sorties | Barres du graphe combiné | Carte à part, la maquette : barres de 14 px vers le haut et vers le bas, mois choisi sur fond teinté avec « +11,7 k€ / −4,1 k€ », phrase du mois et « Le détail de juillet » |
| Seuils †† | Carte pliée, trois jauges en barre | « Tes seuils de l'année » : trois anneaux de la planche (l. 168), réalisé sur seuil, dates, pastille « ◇ encore N jours facturables » |
| Capacité de versement †† | Carte sous la Trésorerie | Vue Année, colonnes de 14 px, versé à l'intérieur, futur hachuré |
| Banque | Carte titrée, bouton carré | Pied de la maquette : avatar « B », « Relevé du 4 juin · 4 opérations, toutes traitées. », « Ouvrir le relevé » en pilule |
| Téléphone | Les cartes empilées | Une colonne ; la cascade garde ses cinq lignes, la barre sous chaque libellé, montants à droite ; graphes à la même hauteur, mois en une lettre, graduations réduites ; les « et si » sous le titre ; titres qui passent à la ligne ; cibles de 44 px (libellés ouvrables compris) |

†† : sans maquette, dans le style de la planche — à montrer au propriétaire.

Relu sur capture, 1 440 et 390 px, Calme et Nuit, démonstration et jeu
d'essai, contre la maquette. Écarts corrigés avant livraison : un pic à
20 435 € montait l'axe à 30k (pas de graduation plus fin que 1, 2, 5 — la
courbe n'occupait que les deux tiers bas) ; au bureau, les deux « et si » se
rangeaient l'un sous l'autre à côté du titre ; dans le jeu d'essai, le troisième
trimestre non déclaré au 15 décembre se cachait derrière « à payer le 1ᵉʳ
février » (la ligne dit désormais la plus proche, « ▲ était à payer le
31 octobre ») ; dans la vue Année en décembre, la carte du pic recouvrait la
pastille « aujourd'hui » (elle passe sous le point). La capture pleine page du
téléphone montre la barre basse, fixée, au milieu de l'écran : c'est la
photographie, pas la page.

Écarts assumés, avec leur motif :

- la police est la pile système (décision 6) ;
- la courbe et les barres ne reprennent pas les nombres de la maquette au-delà de
  ceux de la démonstration : « fin août, prévu 13 400 € » y est un dessin ; la
  démonstration prévoit 20 435 € (la refonte est payée en juillet et août),
  « 6 010 € de factures » en juillet sont 4 810 € (la facture de 1 200 € tombe en
  juin) plus 6 840 € de planning, « 1 970 € d'URSSAF » sont 2 152 € (les
  cotisations du revenu de juin partent avec celles du trimestre), « 134 € de
  dépenses » sont 100 € (la moyenne des six derniers mois) ;
- le point bas : « 2 471 € » et non « 2 500 € » — le montant, pas un arrondi ;
- la TVA à reverser : « 30 juin » et non « 31 juillet » — la CA3 du mois
  suivant l'achat, comme la décision 25 l'a corrigé sur la maquette
  d'Obligations ;
- « aujourd'hui » se place à son jour (le 10 juin, au tiers entre la fin de mai
  et celle de juin), et non sur l'étiquette de juin : les points sont des fins
  de mois ;
- l'indication de la cascade et la banque disent « relevé du 4 juin » : c'est
  le dernier mouvement de la démonstration (la maquette dit le 9) ;
- les quatre lignes du dû s'ouvrent sur un détail (chevron « › ») : la maquette
  ne le dessine pas, les enveloppes d'avant le portaient ;
- « Verser sur mon compte » ouvre l'aide « le virement figure déjà sur ton
  relevé » avant de mener au relevé : se verser n'est pas une écriture ;
- les libellés « Solde du compte », « Disponible », « À te verser » sont des
  boutons soulignés en pointillé (la formule du chiffre) ;
- « + Compter le prospect » n'apparaît que si un prospect existe, « Et si une
  mission s'arrête… » que si une mission signée court : un geste qui ne ferait
  rien ne s'affiche pas (le jeu d'essai, sans prospect, n'a que le second).

## Lot 50, phase A (21/11) — aucun écran redessiné

Trois justesses de calcul (`AUDIT-GRAPHES-ET-INDICATEURS.md`, lot 50). Les
captures de la démonstration (`captures-app/{calme,nuit}-tresorerie{,-390}.png`,
`…-activite-missions{,-390}.png`, `calme-activite-analyse.png`) sont regénérées :
mêmes nombres — versement libératoire, franchise, factures émises pendant leurs
missions. Celles du jeu d'essai (`essai/…tresorerie…`, `essai/…activite-missions…`)
changent de nombres, pas de dessin, relues : l'audit ponctuel porte 2 400 €
facturés et encaissés, « Terminée, soldée » ; la Trésorerie dit « 3 770 € par
mois jusqu'en novembre 2027 », les entrées TVA comprise (« 2 160 € de factures
à échéance et 8 928 € du planning signé » en janvier). Sous « Voir en tableau »,
deux phrases conditionnelles (l'impôt et la TVA des encaissements à venir),
absentes de la démonstration.

## Correctif du 22/11 — Réglages › Compte & synchronisation

| Élément | Avant | Après |
|---|---|---|
| Projet relié | Rien ne le disait : l'écran ne montrait que courriel et mot de passe | « Projet relié : `<identifiant>.supabase.co` » au-dessus du formulaire, avec « Changer de projet » (bouton secondaire de l'écran, 44 px), déconnecté seulement, absent quand le projet est fixé au build |
| Saisie du projet | « URL du projet », aide renvoyant à un menu de Supabase qui a changé de nom | « Adresse du projet » ; l'explication dit les trois étapes ; l'aide dit la forme attendue (`https://identifiant.supabase.co`) — une adresse collée avec `/rest/v1/` est ramenée à son origine |

Pas de maquette pour cet écran à cette date : la ligne reprenait les styles existants de la carte (`explication`, `action`). Le parcours complet a été dessiné (`direction/compte.html`), fusionné et codé le même jour : voir la section « 22/11 — Réglages › Compte & synchronisation, d'après `direction/compte.html` », plus bas.

## Logo et icônes (22/11)

Le handoff n'a ni favicon ni icône d'écran d'accueil : la référence est la planche du logo validée par le propriétaire le 22/11 (piste 1, « le f » — un f blanc cassé sur tuile vert-noir, sa barre en vert). Dessin repris tel quel.

| Élément | Avant | Après |
|---|---|---|
| Onglet du navigateur | Icône générique | `favicon.svg`, tuile arrondie ; lisible à 16 px (vérifié sur fond clair et sombre) |
| Écran d'accueil iOS | Capture de la page, nom tiré du titre | `icone-180.png`, tuile **pleine** (iOS arrondit et noircirait des coins transparents), nom « Freel » |
| Installation Android / bureau | Aucun manifeste | `manifest.webmanifest` : « Freel », icônes 192 et 512 (`any`), 512 masquable (tuile pleine), couleur #090c0a |
| Tête du rail (grand écran) | Le mot « freel » seul | La tuile du f (28 px) à gauche du mot, alignée sur la colonne des icônes du rail ; même tuile sombre dans les quatre thèmes (contrôlé en calme, nuit, clair, sombre) |

Les PNG se regénèrent depuis le SVG (`app/scripts/generer-icones.mjs`), jamais à la main. `src/infra/icones.test.ts` tient les liens, les fichiers et le manifeste. Au téléphone, la barre basse ne porte pas de logo — comme la maquette.

## 22/11 — Réglages › Compte & synchronisation, d'après `direction/compte.html`

La maquette, fusionnée par le propriétaire le 22/11, fait foi pour le parcours
et les textes ; les cartes, champs et boutons restent ceux de l'écran
(`Compte.module.css`), et les onglets le composant `Onglets`. Captures :
`node scripts/capturer-app.mjs --ecran=reglages-compte` (et `--largeur=390`),
sept états — `reglages-compte` (rien relié), `-guide` (étape 2),
`-verifier` (étape 3, base absente), `-ton-compte` (étape 4), `-inscriptions`
(étape 5, ouvertes), `-deconnecte`, `-relie` —, en Calme et Nuit, à 1 440 et
390 px, sur un projet factice que le script simule (aucune requête ne sort).
Relues contre la maquette le 22/11.

| État de la maquette | Application | Écart, et pourquoi |
|---|---|---|
| 1. Tes données sont sur cet appareil | Même titre, même phrase, deux portes (la première en vert plein), « Sans compte » vers Données & export | — |
| 2. Relier FREEL en cinq étapes | Fil numéroté : fait ✓ sur fond `--green-deep`, en cours vert, à venir estompé ; « Ouvrir supabase.com ↗ » ; « Copier le script », « C'est fait » | Ajouté : « Il se relance sans rien perdre » (le script est idempotent), « ‹ Étape précédente » et « Quitter le guide » — la maquette ne dit pas comment sortir |
| 3. Relier FREEL | Carte « 3. Relier FREEL », aides sous les champs, « Vérifier » pleine largeur, constats ✓ / ✗ / · | Ajouté : « ‹ Revoir l'étape 2 » sous une base absente, « Continuer » quand tout tient ; un constat « non vérifié » (?, ambre) quand une table n'a pas pu être comptée |
| 4. Ton compte | Onglets « Me connecter » / « Créer mon compte », « Mot de passe oublié ? », la phrase des deux comptes | Onglets soulignés (composant `Onglets` de l'application) au lieu du segment en pilule ; ajouté sous « Créer mon compte » et « Mot de passe oublié ? » : l'adresse de retour à déclarer dans le projet, copiable |
| 4. Fermer les inscriptions | Carte « 5. Fermer les inscriptions », constat relu, « vérifié à … — FREEL relit ce réglage », « Vérifier à nouveau » | Ajouté : « Terminer » quand elles sont fermées, « Plus tard » sinon |
| 5. Sauvegardé ● à jour | Titre et pastille, « Dernier envoi à **9 h 41** », Projet, Connecté, « Synchroniser maintenant », « Me déconnecter » | « Tes autres appareils le reçoivent à leur prochaine ouverture » n'est pas écrit : c'est faux, la synchronisation est manuelle — remplacé par « Sur un autre appareil, « Charger le compte sur cet appareil » le récupère ». **Devenu vrai au lot 42 (22/11)** : la phrase est écrite, sur un appareil synchronisé — voir « Lot 42 » plus bas. Ajoutés pour ne perdre aucun geste : « Cet appareil » (recettes, dépenses), « Dans un sens précis » (les deux transferts, chacun avec sa conséquence) |
| 5. Santé du projet | Base préparée, Un inconnu ne lit rien (heure), Inscriptions fermées, Offre gratuite ; « Changer de projet », « États précédents » | Ajoutés : « Vérifier à nouveau » et « Le détail, table par table » (le verdict par table de l'ancien bloc « Règles d'accès ») ; le projet et la clé ne s'y montrent que lorsqu'ils cassent |
| 5. « les gestes rares descendent en pied de carte » | Carte « Plus rarement » : reprise de l'ancienne version, effacer l'appareil, effacer du compte | Une carte à part plutôt que le pied de la santé : quatre gestes et leurs conséquences l'auraient noyée |
| Boutons en pilule de 46 px | Boutons de l'écran (44 px, rayon `--r-sm`) ; un seul vert plein par vue | Styles de l'écran conservés, comme demandé ; la police est celle du système (décision 6) |

Défaut trouvé à la relecture et corrigé : « Le détail, table par table »
n'avait aucun signe de dépliage — un `<summary>` en `display: flex` perd le
triangle du navigateur. Un chevron, qui tourne à l'ouverture (test nommé,
mutation tuée). Le même défaut existe ailleurs dans l'application : liste de
sortie, « Hors lot ». À 390 px, la barre basse fixe recouvre une bande de la
capture en pleine page : artefact connu de toutes les captures au téléphone.

## Lot 42 (22/11) — la pastille du haut et Réglages › Compte, synchronisés

Avancé le 22/11 à la demande du propriétaire. Références : `navigation.html`
(« Synchronisé à 9 h 41 », écrit au bureau, icône nommée au téléphone) et
`compte.html`, état 5. Captures : `node scripts/capturer-app.mjs
--ecran=synchro` (et `--largeur=390`), cinq états produits par le VRAI moteur
face au projet factice — `synchro-a-jour`, `-envoi`, `-hors-ligne`,
`-a-choisir`, `-reconnecte-toi` — ; `--ecran=reglages-compte` pour
`-relie`, `-a-choisir` et `-a-choisir-garder`. Relues le 22/11 en Calme, à
1 440, 1 024, 800 et 390 px.

| Endroit | Avant | Maintenant |
|---|---|---|
| Pastille de la barre, bureau | « Compte relié », « Session expirée », « Non synchronisé » | Synchronisé : « Synchronisé à 11 h 00 » (comme la maquette, l'heure de la dernière synchronisation), « Envoi… », « Hors ligne — changements à envoyer » (« Hors ligne · à envoyer » de 761 à 1 000 px : à 800, le long écrasait la recherche à sa loupe), « À choisir », « Reconnecte-toi », « Mets FREEL à jour », « À vérifier », « Démonstration », « Mise à jour en attente ». Jamais synchronisé : les trois états d'avant |
| Pastille, téléphone | Coche, point d'exclamation, trait | Coche (synchronisé), flèche (envoi), barre (hors ligne), point d'exclamation (il faut agir), trait ; la couleur suit le ton, le nom accessible dit tout |
| Réglages › Compte, « Sauvegardé » | « Dernier envoi à … » et « Charger le compte sur cet appareil le récupère » | « Dernière synchronisation à **11 h 00**. Tes autres appareils reçoivent ce qui change ici à leur prochaine ouverture, ou quand tu y reviens. » — la phrase de la maquette, vraie désormais ; pastille « à jour / envoi… / à choisir / hors ligne / en échec » |
| « À choisir » | — | Carte en tête : « Cet appareil a été modifié à …, le compte à … depuis un autre appareil. FREEL ne mélange pas les deux : choisis lequel garder. », les deux contenus côte à côte, deux boutons de même poids (FREEL ne choisit pas) ; puis la conséquence, « Télécharger la version que tu écartes », la confirmation en vert, « Revenir » |

Écarts : l'heure des captures est 11 h 00 et non 9 h 41 (horloge figée des
captures, 09:00 UTC) ; la carte dit « Cet appareil », pas « Ce téléphone » —
la largeur ne dit pas l'appareil, et l'écran l'appelle ainsi partout. Défaut
trouvé à la relecture : à 390 px, l'heure se coupait en « 9 h » / « 41 » —
espaces insécables, comme la maquette.

## 27/11 — Activité › Compte rendu : « Télécharger le PDF »

Demandé par le propriétaire. Référence : le pied du handoff (`pilote-cra`,
`outils-cra`), `Envoyer · Imprimer · Télécharger le PDF` — l'envoi reste
écarté (§11.3). Captures : `node scripts/capturer-app.mjs
--ecran=activite-compte-rendu-atelier --port=4193`, démonstration et
`--jeu=essai`, Calme à 1 440 px et Nuit à 390 px, relues le 27/11.

| Endroit | Avant | Maintenant |
|---|---|---|
| Pied de l'atelier | `Imprimer` · `Télécharger` (principal), qui enregistrait un `.html` autonome | `Imprimer` · `Télécharger le PDF` (principal) : un `.pdf` A4, et le message « CRA_2026-06_Studio-Lumen.pdf téléchargé ». Au téléphone, le bouton passe sous la note, sans débordement |
| L'aperçu | — | Inchangé : `innerHTML` identique octet pour octet. Au pixel, l'anticrénelage de quelques « j » bouge d'une fraction de pixel : le modèle rend « Semaine 1 » en un nœud de texte là où l'ancien JSX en faisait deux, et Chrome arrondit la largeur des colonnes à 1/64 px près. Les nœuds recoupés comme avant, la capture est identique au pixel |
| Le PDF | — | Relu à côté de l'aperçu (démonstration, un client et tous clients ; jeu d'essai) : même contenu, même ordre, mêmes teintes et graisses. Écarts : Helvetica au lieu de la police système ; colonnes de lieu sur une grille fixe (59 % et 72 % de la largeur, l'aperçu les place selon le contenu, vers 57 % et 71 %) ; la flèche des plages vient de Symbol, plus appuyée ; les coupures de la note tombent ailleurs ; dans les totaux par client, les chiffres restent sur la grille des semaines là où l'aperçu les serre ; marges de page et « 1 / 2 » en pied |

Défaut trouvé à la relecture et corrigé : dans les totaux par client, le PDF
mettait les noms en retrait sous « Client » ; l'aperçu les place au bord
gauche (ce tableau-là n'a pas d'intitulés, sa première colonne vide ne prend
aucune place). Tenu par un test nommé, mutation tuée.

## 27/11 — Factures : les factures émises dans un autre logiciel (demandé le 22/11)

Aucune maquette ne dessine ces blocs : ils reprennent les composants de
l'écran (carte, ligne, volet, interrupteur de Réglages) et **se soumettent au
propriétaire sur capture** avant la fusion. Captures : `node
scripts/capturer-app.mjs --ecran=factures --port=4192` (et `--largeur=390`),
`--ecran=reglages-facturation`, Calme et Nuit, relues le 27/11. Les vues
`factures-externe*` et `reglages-facturation-externe` montrent le compte de
démonstration, le mode changé au profil.

| Endroit | Avant | Maintenant |
|---|---|---|
| Réglages › Facturation, en tête | IBAN, BIC, plateforme, mentions | « Tu émets tes factures avec » : FREEL / Un autre logiciel (l'interrupteur de la périodicité). Avec un autre logiciel : l'aide dit que la numérotation et la conformité relèvent de lui, les mentions et la numérotation de FREEL ne s'affichent plus, l'IBAN dit qu'il ne sert qu'aux factures de FREEL |
| Factures, haut de l'écran (mode externe) | « La facture de juin 2026 » : Émettre / Ajuster / Rédiger, écart facture / planning | « Les mois en attente » (une ligne par mois et par payeur, « Enregistrer », et « C'est la 2026-008, émise le 4 juin 2026 » quand une facture d'avant ne dit pas son mois), puis « À enregistrer : juin 2026 » (client, jours, montant HT, « Enregistrer la facture émise » ; « Facture … enregistrée pour juin 2026 » une fois faite). Ni « Émettre », ni « Rédiger », ni écart |
| Factures, en-tête de la liste (mode externe) | « Nouvelle facture » | « Enregistrer une facture » : le même volet, vierge |
| Volet « Enregistrer une facture émise » | — | Client, mois facturé et montant HT repris du planning ; TVA selon le régime ; numéro du logiciel ; date d'émission ; envoyée « le même jour » / « un autre jour » / « pas encore » ; échéance calculée, corrigeable ; le PDF, contrôlé au choix, et la phrase « elle reste sur cet appareil ». À 390 px, tout tient sans débordement. Relu : les champs étaient séparés de près de 50 px (marges des paragraphes) — resserrés |
| Ligne d'une facture émise ailleurs | — | Son numéro et « émise dans ton logiciel » ; **pas de « Revoir la facture »** ; « Ouvrir la pièce » quand elle en a une |
| Ligne de toute facture | « Marquer envoyée » écrivait la date du jour | « Marquer envoyée » ouvre un volet, aujourd'hui proposé ; « Corriger la date d'envoi » (en retrait) sur une facture partie qui attend son règlement ; « Ouvrir la pièce » dès qu'une pièce est jointe |
| Panneau « Pièce jointe » | Vérifier l'intégrité, Remplacer, Détacher ; la pièce déposée n'y apparaissait qu'après l'avoir refermé | « Ouvrir la pièce » d'abord ; une phrase : la pièce vit sur cet appareil ; le panneau suit la recette. Pour une facture d'un autre logiciel, il dit que la pièce est la seule copie que FREEL en garde |
| Rédaction (`#/facture/nouvelle`) en mode externe | La rédaction, d'office | « Tes factures s'émettent dans ton logiciel… » ; « Aller à Factures », et « Rédiger quand même avec FREEL — elle prendra un numéro de FREEL » |

**Reste à voir par le propriétaire** : la densité des gestes sur une facture
partie et en retard (six boutons : Revoir, Corriger la date d'envoi,
Enregistrer le règlement, Relancer, Annuler par un avoir, Joindre une pièce) ;
la place des mois en attente au-dessus du mois courant.

## 28/11 — Planning : les fériés lisibles, la saisie au pinceau (demandés le 22/11)

Aucune maquette ne dessine la barre de pinceaux ni la teinte du férié : la
barre reprend les filtres de la planche (`.e-filtres` — pilule, filet
`--line-2`, l'actif inversé), le segment de la bascule Semaine / Mois et la
pilule en contour des actions secondaires ; la teinte est un jeton nouveau
(`--ferie`, `--ferie-t`), ajouté aux quatre thèmes et vérifié par
`verifier:contraste`. **À soumettre au propriétaire sur capture.** Captures :
`node scripts/capturer-app.mjs --ecran=activite-planning --port=4194` et
`--ecran=activite-mois` (et `--largeur=390`), Calme et Nuit, relues le 28/11.
Deux vues nouvelles : `activite-planning-ferie` (semaine du 11 mai, pinceau
de Studio Lumen, « Toute la semaine » posé, l'Ascension sautée et dite) et
`activite-mois-ferie` (mai, pinceau d'Atelier Novak en main).

| Endroit | Avant | Maintenant |
|---|---|---|
| Case d'un férié, vue mois | Fond effacé et pointillé, comme un samedi | Teinte ardoise `--ferie`, numéro et nom (« Ascension », « 8 Mai 1945 ») en `--ferie-t`, en haut à droite. Sous 72 px de case — au téléphone, et entre 1 100 et 1 300 px quand la colonne des chiffres prend sa place —, « férié » : la largeur de la **case** décide (requête de conteneur), pas celle de la fenêtre |
| Colonne d'un férié, vue semaine | Créneaux ambre à 75 %, « libre » | Colonne teintée, nom sous la date (« férié » sous 64 px), pas de « libre » |
| Légendes | Clients, congé, lieux | + une entrée par férié de la période, nom entier (« 25 Lundi de Pentecôte ») — c'est là que le téléphone le lit |
| Au-dessus de la grille | — | « PINCEAU » et son « i » ; puces (une par mission en cours avec pastille de teinte et lieu habituel, Congé, Libre, Effacer). Pinceau en main : portée, lieu, « Toute la semaine » / « Jours ouvrés du mois » à droite, puis le message du geste et « Annuler » (souligné, vert). Au téléphone, puces et réglages passent à la ligne : la grille descend d'environ 350 px tant qu'un pinceau est en main |
| Pendant un glissé | — | Les moitiés que le geste posera s'encadrent de vert ; une plage n'allume pas ce qu'elle sautera |
| Curseur | Pointeur | « cellule » quand un pinceau est en main ; ni sélection de texte ni bulle d'iOS à l'appui long |
| La vue mois | Dans le fragment de l'écran | Chargée au repos (le fragment passait à 41,1 / 40 Ko) ; « Chargement… » ne se voit que si l'on clique « Mois » avant la fin du premier chargement |

**Au téléphone (Chromium, toucher émulé, 390 px)** : un balayage rapide sur
la grille fait défiler la page (340 px) sans rien poser ; un appui de 600 ms
puis un glissé du lundi au vendredi ne la fait pas défiler, allume six moitiés
et pose « 6 demi-journées · sautés : 2 jours de congé » ; un appui long
immobile ouvre l'éditeur sans rien poser ; un toucher bref pose la journée.

**Reste à voir par le propriétaire** : la hauteur de la barre au téléphone
(trois lignes de puces avec trois missions) ; la teinte ardoise, proche du
gris d'un jour désactivé en thème Calme.

## 28/11 — Factures (autre logiciel) : la liste est celle des lignes du mois

Un correctif devenu refonte : les factures reprises au nom du client final
n'étaient pas vues par « Les mois en attente », qui a fait enregistrer deux
fois des mois facturés. Aucune maquette ne dessine ces lignes : elles
reprennent les composants de l'écran (carte, filtres, ligne, pastille d'état,
volet) et **se soumettent au propriétaire sur capture**. Captures : `node
scripts/capturer-app.mjs --ecran=externe --port=4195` (et `--largeur=390`),
Calme et Nuit, relues le 28/11. Les vues `factures-externe*` montrent la
démonstration, le mode changé au profil, **et le cas mis en scène** :
l'identité de marque d'Atelier Novak passe par « Intermédiaire Démo », et sa
facture de mars est une reprise au nom du client final, numérotée
`2026-03-31-000001` (`faitsExternes` dans le script). Le mode FREEL est
inchangé.

| Endroit | Avant (27/11) | Maintenant |
|---|---|---|
| Factures, haut de l'écran (mode externe) | « Les mois en attente » puis « À enregistrer : juin 2026 », avec ses flèches de mois | Rien au-dessus des tuiles : la barre de période, les quatre tuiles, puis la liste |
| Factures, la liste (mode externe) | Toutes les factures, filtrées par état ; « Enregistrer une facture » en tête | **Les lignes** : une par mois, mission et payeur, « Refonte du site — mai 2026 », HT du planning à droite ; pastille (◇ À émettre, ◇ À envoyer, → Envoyée, ▲ En retard, ● Encaissée), payeur, « chez <client final> », jours. « À émettre » en tête, marquée d'un trait ambre à gauche (un trait, pas un aplat) ; puis la plus récente. Filtres Tout / À émettre / En retard / À encaisser / Encaissées ; la période range une ligne par son mois. Plus de bouton en tête |
| Une ligne à émettre | — | « Émise » ; et « C'est la 2026-008, émise le 4 juin 2026 » quand une facture d'avant, sans mois dit, la couvre peut-être |
| Une ligne couverte | — | Ses factures dessous, sur un filet : « Facture <numéro> » et ses montants, sa pastille, « au nom de <client final> » quand ce n'est pas le payeur, ses dates ; « Revoir la facture » (FREEL seulement), « Envoyée le… » / « Corriger la date d'envoi », « Encaissée le… », « Relancer », « Annuler par un avoir », « Joindre le PDF » / « Remplacer le PDF », « Corriger » (pas sur une facture de la suite de FREEL). Puis « Ajouter une facture complémentaire pour ce mois », en texte souligné — relu : bordé, il pesait autant qu'un geste courant sur chaque ligne |
| « Sans mission » | — | Une carte sous la liste : ce qu'aucune ligne ne reconnaît et les brouillons, rangées de la liste de FREEL, « Corriger » compris |
| Volet « Facture émise » | « Enregistrer une facture émise » : client, mois, montant saisis | Le rappel « <ligne> — <payeur> · 5 720 € HT au planning » ; client et mois **ne se saisissent plus** ; numéro, date d'émission, montant (du planning), TVA selon le régime, envoi, échéance, PDF. « Facture complémentaire » : un encadré dit ce qu'elle ajoute, montant vide |
| Volet « Corriger la facture » | — | Numéro, date d'émission, échéance (recalculée si la date change), payeur (« le payeur de cette ligne est … »), mois facturé ; une phrase : la correction remplace l'ancienne valeur, sans historique |
| Téléphone (390 px) | Liste à filets | Une ligne est une **carte** (filet, rayon, fond `--panel-2`), ses factures dedans ; cibles de 44 px, « facture complémentaire » comprise |

**Reste à voir par le propriétaire** : la répétition de la pastille d'état
sur la ligne et sur sa facture quand elle n'en a qu'une ; la densité des
gestes d'une facture partie (jusqu'à six boutons) ; « Sans mission » sur la
démonstration, qui y range six factures ponctuelles sans planning.

## 29/11 — Factures (autre logiciel) : l'écart entre la facture et le planning

Demandé le 29/11 (décision 26) : un écart est toujours une erreur, dans la
facture ou dans le planning, et il ne se voyait qu'en comparant deux nombres à
l'œil. Aucune maquette ne dessine le signal : il reprend la pastille d'état
(signe + mot, direction visuelle règle 4), le trait ambre de « À émettre » et
les boutons de ligne, et **se soumet au propriétaire sur capture**. Captures :
`node scripts/capturer-app.mjs --ecran=factures-externe --port=4197` (et
`--largeur=390`), Calme et Nuit, relues le 29/11. La démonstration du mode
externe est mise en scène dans le script : ses factures valent leur planning,
sauf celle de mai de l'identité de marque, recopiée avec une journée de trop
(`F-2026-0007`, émise dans l'autre logiciel). Le mode FREEL est inchangé.

| Endroit | Avant (28/11) | Maintenant |
|---|---|---|
| Une ligne couverte dont les factures ne disent pas le planning | Rien : « 2 160 € HT au planning » sur la ligne, « 2 640 € » sur sa facture, à comparer de tête | Sous la ligne : pastille ambre « ▲ Écart avec le planning », puis « facture 2 640 € · planning 2 160 € — **+480 €**, soit 1 j » (« environ » quand la division ne tombe pas juste ; rien en jours avec deux tarifs dans le mois ; « pour 2 lignes » quand une facture couvre deux missions). Trait ambre à gauche, comme « À émettre ». Deux boutons : « Voir le planning de mai 2026 », « Corriger la facture » (une par facture corrigeable, son numéro dit s'il y en a plusieurs) |
| Une ligne juste | — | Rien de plus : pas de « rien à signaler » sur chaque ligne, le signal n'en serait plus un |
| Filtres | Tout / À émettre / En retard / À encaisser / Encaissées | « Écarts n » après « À émettre », **seulement quand il y en a** (ou qu'il est choisi). Vide : « Aucun écart sur cette période : chaque facture dit ce que porte le planning. » |
| Info du titre « Factures » | D'où viennent les lignes, ce qui les couvre | + une phrase : quand les factures ne disent pas le montant du planning, la ligne le signale |
| Volet « Corriger la facture » | Numéro, émission, échéance, payeur, mois ; « corrige ici ce que porte la facture réelle » | Même volet, plus **Montant HT** (rappel dessous : « Au planning de la ligne : 4,5 j pour 2 160 € ») et la **TVA selon le régime** — le taux en TVA française, au taux que portait la facture ; « Pas de TVA : tu es en franchise en base » sinon. Phrase : « une faute de saisie se corrige ici, une facture réellement fausse se corrige dans ton logiciel, par un avoir ». Facture encaissée : le montant s'écrit sans champ, « son montant ne se corrige plus ici. Fausse, elle s'annule par un avoir » |
| Activité, arrivée depuis « Voir le planning de… » | — | `#/activite/planning-2026-05` : Planning, **vue mois**, mai 2026, page en haut ; l'adresse redevient `#/activite`. Sondé dans Chromium (sonde, non versionnée) |
| Téléphone (390 px) | — | La phrase passe à la ligne sous la pastille, les deux boutons s'empilent ; « soit 1 j » insécable — relu : le « j » passait seul à la ligne. « Écarts » défile avec les autres filtres |

**Reste à voir par le propriétaire** : le signal lui-même (pastille ambre au
triangle, que la direction réserve au rouge du retard dans son exemple ; la
spécification du 29/11 le demande ainsi) ; « Corriger la facture » sur la ligne
et « Corriger » sur sa facture, qui ouvrent le même volet ; la capture
`-corriger` montre désormais la facture en écart, plus la reprise au nom du
client final (son volet est le même, montant en lecture seule : elle est
encaissée).

## 29/11 — Activité › Analyse, d'après `direction/analyse.html` (lot 50, PR 2)

Maquette `design/direction/analyse.html`, version 2, validée le 29/11 (capture
`direction/captures/analyse-calme.png`). Captures
`captures-app/{calme,nuit}-activite-analyse{,-390}.png`, une part ouverte
`…-activite-analyse-cotisations{,-390}.png` (volet au bureau, panneau au
téléphone) et `…-activite-analyse-depenses{,-390}.png`. Relues à côté de la
capture de la maquette, Calme et Nuit, 1 440 et 390 px.

| Zone | Avant | Après |
|---|---|---|
| En-tête | « Ce que ton activité rapporte », menu d'année dans l'en-tête | « Ce que tu gagnes vraiment. » et son sous-titre ; plus de commande dans l'en-tête |
| Tête de l'écran | Quatre tuiles (CA facturé, encaissé, à encaisser, résultat projeté) | Carte héros : étiquette Mono, chiffre de 76 px en vert (52 au téléphone), « soit … par mois », définition, commande d'année `e-seg` dans l'en-tête de la carte ; encadré vert du projeté (`e-aside`) ; répartition de 12 px et six parts cliquables. **Le vide sous le chiffre, relevé sur la maquette, est corrigé** : la colonne se range de haut en bas, l'encadré prend sa hauteur |
| Graphe | « CA facturé vs encaissé », colonnes HTML | « Réalisé et encaissé, mois par mois » en SVG : paires de 14 px (8 au téléphone), mois courant teinté, prévu en pointillé, une carte annotée, « rien de signé après juillet », trois graduations Mono, mois abrégés (une lettre au téléphone) ; trois totaux et « Voir en tableau » |
| Plafond | — | Carte de la maquette, pastille d'état, jauge de 12 px, lignes `e-li`, alerte `e-alerte` en rouge pour deux années |
| Journée facturée | « Ce qu'une journée te rapporte » (carte pliée) | Table de la maquette : avatar teinté, tarif HT, reste en vert 18 px, « Dès octobre » ; au téléphone, une liste |
| Ce qu'il te faut, ce qu'on te doit, l'an passé | — | Cartes de la maquette (`e-num`, piste avec repères, barre ambre et rouge, « ○ À venir ») |
| Clients et missions | Dépendance client et rapport par mission, cartes pliées | Intertitre de 21 px, table « Ce que chaque mission rapporte » avec barre de part du temps, « D'où vient ce que tu encaisses » |
| Détail d'une part | — | `Sheet` : volet à droite au bureau, panneau qui monte du bas au téléphone (le nom de la part écrit dans le contenu, l'en-tête du volet étant masqué) |

Écarts corrigés avant livraison, vus sur capture : l'année au téléphone élargissait la page à 594 px sur un compte de sept ans (la commande défile dans sa pilule) ; le panneau des cotisations coupait sa dernière colonne à 390 px (cellules resserrées) ; « rien de signé après août » se lisait sur l'encaissé attendu, il se lit sur le réalisé (« après juillet ») ; à 390 px, la date poussait la commande d'année sur une seconde ligne (elle ne s'écrit plus au téléphone, comme la maquette) ; une phrase « Sur 520 € : … » restait lisible en mode confidentiel (`verifier:confidentialite`).

Écarts assumés, avec leur motif :

- la police est la pile système (décision 6) ;
- le volet fait 580 px (le `Sheet` de l'application), la maquette 480 ; son
  bouton est la croix du `Sheet`, pas « Fermer » en pilule ;
- au téléphone, « Ce qu'on te doit » garde sa légende en deux colonnes au lieu
  des lignes de la maquette ; le libellé du bénéfice se replie de lui-même
  (« Bénéfice net après / impôt ») ;
- le pied du volet des cotisations dit la périodicité, pas « le deuxième,
  ≈ 1 659 € à ce jour, avant le 31 juillet » : la date de la déclaration se lit
  sur les obligations, et la recalculer ici aurait fait une seconde source ;
- le graphe garde ses graduations rondes (`graduations`) et non 4k / 8k / 12k
  fixes ; les barres sont proportionnelles aux nombres, pas au dessin ;
- « Ce que le mois devrait rapporter » reste en pied, dans son ancien habillage
  (carte pliable) : la maquette ne la range ni dans ce qui part ni dans ce qui
  reste — à trancher ;
- l'alerte des deux années n'apparaît pas sur la démonstration (2025 est sous
  son plafond réduit) : elle est tenue par des tests sur des faits composés, sans
  capture.

## 29/11 — Obligations : un prélèvement déclaré est « ◐ En cours »

Demandé le 29/11 : « quand j'ai un prélèvement que j'ai déclaré et qui n'est
pas encore payé, j'aimerais qu'il bascule dans une catégorie "en cours" et pas
qu'il reste dans "à faire" ». Aucune maquette ne dessine cet état : il suit la
planche et la règle 4 (signe + mot), et **se soumet au propriétaire sur
capture**. Captures : `node scripts/capturer-app.mjs --ecran=obligations
--port=4200` (et `--largeur=390`), Calme et Nuit ; les vues
`obligations-en-cours` et `obligations-en-cours-dossier` mettent la
démonstration en scène au 20 juillet (T2 déclaré le 15, appel non payé), sans
toucher au jeu partagé. Relues le 29/11.

| Zone | Avant (28/11) | Maintenant |
|---|---|---|
| Pastille d'une ligne déclarée, prélèvement attendu | « ◇ À payer », ambre | « ◐ En cours », ton neutre ; le signe est **dessiné** (le même rond à moitié plein que la frise) |
| Sous l'intitulé | Le détail de la période (« Avril à juin · … encaissés ») | « Prélèvement attendu le 31 juillet · déclarée le 15 juillet » |
| Bloc date | Ambré le mois de la limite | Plus d'ambre pour une ligne en cours |
| Ordre de la liste | Par date | Ce qui demande un geste, puis ce qui est en cours, puis ce qui vient — par date dans chaque palier |
| Frise | ◇ au mois du prélèvement | ◐ de la couleur de la ligne ; « ◐ en cours » dans la légende quand la frise en porte un |
| Dossier URSSAF | « Déclarée le …, avance. » ; pied « À payer le … » | « … ; prélèvement attendu le 31 juillet. » ; pied « Prélèvement attendu le 31 juillet » ; « Enregistrer le paiement » inchangé |
| Dossier TVA | « Limite le … » ; pied « À payer » | Déposée : « Déclarée le …, prélèvement attendu le … » à la place de la limite ; pied « Prélèvement attendu » |
| Liste repliée | « prochaine limite » : la première ligne | La plus proche limite de ce qui attend, hors prélèvement en cours |

Écarts corrigés avant livraison, vus sur capture : le caractère ◐, écrit,
sortait de la pile de polices système comme un « ‹ » de quatre pixels, dans
la pastille et dans la légende — il est dessiné ; au téléphone, « Déclarée le
15 juillet, prélèvement attendu l… » perdait sa date à la troncature de deux
lignes — la ligne dit le prélèvement d'abord ; la barre basse, fixe, tombait en
pleine page sur la ligne à montrer — la vue se photographie au téléphone dans
une fenêtre aussi haute que la page.

Écarts assumés, avec leur motif — **à valider par le propriétaire** :

- ◐ et non « → », l'exemple de la spécification : posée sur l'axe de la frise,
  la flèche se confondait avec le trait de sa ligne, et deux signes pour un
  état (« → » dans la liste, ◐ sur la frise) auraient défait la légende ; « → »
  reste celui d'une facture envoyée ;
- la légende ne nomme « en cours » que quand la frise en porte un, comme « non
  suivi » : la maquette garde ses quatre signes le reste de l'année ;
- l'ordre par palier s'écarte de la maquette, rangée par date seule (au 10 juin,
  la démonstration n'a qu'une chose à faire, et sa capture ne change pas) ;
- « En cours » se lit aussi « ● En cours », en vert, sur les missions
  d'Activité : même mot, autre état (une mission active), autre signe.

## 4/12 — Lot 52 : Pilote (bureau et 390 px)

Référence : `AUDIT-PRODUIT-ET-INTERFACE` §8.2 (bureau) et `direction/pilote-telephone.html`. Captures : `pilote`, `pilote-390`, `tresorerie`, `tresorerie-390` (Calme et Nuit), relues.

| Point | État |
|---|---|
| Héros seul en tête : chiffre 76 px, barre d'équation, quatre montants, tenable, « Verser sur mon compte » | ✅ |
| Quatre cases en grille 2 × 2 : douze mois, activité, échéances, à faire | ✅ |
| Douze mois : « auj. » posé à son jour dans le mois, comme la Trésorerie | ✅ |
| Douze mois : courbe constatée / prévue sur aplat, repère « auj. », axe des mois, étiquettes réserve et point bas, phrase « si tu te verses X € par mois » — **sans infobulle** ni pic légendé (la Trésorerie les porte) ; **axe vertical à trois graduations ajouté au lot 30 (12/12)** | ◐ écart assumé |
| Héros : chiffre 76 px en gras, « € » à 36 px (`.e-big`) ; au téléphone, légende en lignes et phrase « Tenable : … » sous le bouton | ✅ — **corrigé au lot 30 (12/12)** : la coche était fausse, le « € » sortait à 76 px — `Chiffre` coupait sur l'espace ordinaire, `eur()` pose une insécable ; test nommé, mutation faite |
| « À faire » : même grammaire de titre que les autres cases ; ligne compacte de la maquette depuis le 6/12 — intitulé, sous-ligne « ▲ en retard · contexte » (contexte **jamais tronqué**), action à droite ; tuile de gravité, carte bordée et « levier → » retirés (propriétaire). Au téléphone, l'action passe sous le texte (décision du 20/11) | ✅ 6/12 |
| « À déclarer, à payer » (titre et lien « Tout » de la maquette) : tuile de date, montant **avec « ≈ » quand il est estimé**, état de déclaration en sous-ligne (« ◇ à déclarer », « déclarable le 1ᵉʳ juillet ») — lit la liste d'Obligations, une ligne par période. Écarts restants : l'intitulé dit « URSSAF, T2 2026 » (celui d'Obligations), la maquette « URSSAF, 2ᵉ trimestre » ; la TVA autoliquidée s'affiche par période « ≈ 14 € » (statut `hypothese` du domaine), la maquette « 29 € » sans « ≈ » — hors du lot, le statut vient du domaine | ✅ 6/12 |
| Tuile à tendance (courbe sur douze mois) reprise ici | ⬜ non reprise : la case Activité écrit ses nombres sans courbe |
| Carte héros commune (`e-hero`) construite comme composant | ⬜ le héros est local à l'écran |
| Téléphone : gestes sous le chiffre, tenable sous la barre | ✅ |

### Lot 54 — Graphiques (4/12)

Corps remonté à 12 px dans les graphes (Pilote : repères de la courbe ; Activité › Missions : valeurs de la frise ; Trésorerie : carte du flux, capacités de l'année ; mois en chiffres). Les étiquettes d'axe restent à 10,5 px, déclarées par `data-axe`. À relire sur capture au contrôle visuel du lot.

### Lot 55 — Simulateurs, Factures, Clôture (4/12)

| Écran | Maquette | Conformité |
|---|---|---|
| Simulateurs | `direction/simulateurs-colonnes.html` | ✅ gabarit commun aux trois cartes (`Simulateur`) : saisie à gauche, résultat collant à droite au bureau ; bandeau collant au téléphone. Capture relue (bureau et 390 px) |
| Factures | `direction/factures-liste.html` (remplacée au lot 95 par `factures-parties.html`) | ✅ une action visible par ligne selon l'état, détail au clic (cible de 44 px), vraie `<table>` à en-têtes au bureau (Facture, Client, Émise, Échéance, Montant, État, action), cartes au téléphone, la même table pour « Sans mission » avec un autre logiciel — ✅ 6/12 (lot 55, PR #404). Écarts assumés : l'en-tête dit « Montant » et non « HT » (une facture avec TVA s'y lit TTC) ; le chevron reste sur chaque rangée (confirmé par le propriétaire le 6/12 : « faut garder l'accès »), sans quoi les gestes secondaires d'une facture envoyée (revoir, avoir, pièce) n'auraient plus d'entrée ; « ○ Brouillon » garde le signe de `Statut` |
| Clôturer le mois | `direction/cloture-du-mois.html` | ✅ quatre étapes dérivées, 2 × 2 au bureau ; entrée par « Clôturer <mois> » dans le planning (pas un cinquième onglet : les quatre sont ceux de `activite.html`). **Écart** : la maquette dit « le chiffre à déclarer se fixe quand les factures sont émises » ; la règle micro-BNC déclare l'ENCAISSÉ — l'écran le dit ainsi |

### Lot 55 bis — Pilote, Trésorerie, Réserve (4/12)

| Écran | Maquette | Conformité |
|---|---|---|
| Pilote, héros | planche existante, découpage sous le chiffre | ◐ « Disponible » en tête, lien vers la Trésorerie, découpage complet en légende. **Pas de maquette dédiée** à la légende allongée ; capture à relire par le propriétaire |
| Trésorerie, carte Banque | aucune | ◐ un second bouton « Mouvements du compte » ouvre un volet (`Sheet` panneau) : formulaire à quatre champs, liste, limite dite. À soumettre au propriétaire |
| Réglages › Réserve | aucune | ◐ la date du solde ne s'écrit plus à la volée : aperçu puis « Dater le solde » |
| Relevé, phrase d'écart avec la banque | aucune | ◐ une phrase sous les quatre chiffres ; absente quand le contrôle est impossible. **À soumettre au propriétaire** (aucune maquette) |


### Lot 37 (4/12) — générateur de compte rendu : ligne « Suivi »

Une ligne sous le sélecteur de destinataire : pastille de statut (À envoyer / Envoyé le … / Validé le … / Archivé le …), bouton de l'étape suivante, « Annuler ». Dessinée d'après la planche et soumise au propriétaire avant d'être codée (accord reçu le 4/12). Absente du récapitulatif tous clients. Capture : `calme-activite-compte-rendu-atelier.png`, relue.

## Lot 52 ter (6/12) — réponses du propriétaire

| Écran | Changement | État |
|---|---|---|
| Pilote › « À faire » | Ligne compacte de la maquette (voir la ligne du lot 52) | ✅ |
| Trésorerie › « Le flux du mois » | Deux colonnes (Entrées, Dû) ; plus de commande de mois — la Trésorerie dit l'instant t, les périodes iront à l'Analyse (2b, planche à venir) | ✅ |
| Trésorerie › « Ce qui est dû » | « Dont … d'impôt à mettre de côté sur ton compte personnel » sous la liste | ✅ |
| Trésorerie › solde | « — il manque … pour ton besoin » après le versé | ✅ |

## Lot 52 quater (6/12) — case Activité, périodes de l'Analyse

D'après `direction/pilote-activite.html`, `analyse-periodes.html` et `lot52quater-tour2.html`, validées.

| Écran | Changement | État |
|---|---|---|
| Pilote › Activité | Taux d'occupation au jour, objectif en jours (faits · signés · à trouver, barre hachurée pour le signé), couverture et part de l'objectif, CA encaissé et projeté ; lien « Analyse » | ✅ capture `captures-app/calme-pilote.png` relue |
| Réglages › Activité | Nouvelle section : jours de repos de l'année (25 par défaut), dits en semaines | ✅ |
| Activité › Analyse | Commande Exercice · Trimestre · Mois · Depuis la création, en tête ; « ‹ période › » à 44 px | ✅ |
| Activité › Analyse | Vocabulaire du tour 2 : Résultat et rentabilité, Résultat net, CA réalisé et encaissé (tranché le 6/12 : le facturé n'existe qu'à l'envoi de la facture), Seuil de CA du régime micro, TJM : du brut au net, CA cible et TJM plancher, Créances clients, Comparaison N−1, Rentabilité par mission, CA encaissé par client, Rémunération : capacité et versé | ✅ |
| Activité › Analyse | Étiquettes de portée : « Période : … », « Exercice N », « Situation au … », « Prévisionnel 12 mois » | ✅ |
| Trésorerie | Plus de commande « 12 mois à venir · Année N » : l'instant t seul ; la vue Année est dans l'Analyse | ✅ |

## Lot 54 bis (6/12) — impôt et TVA nommés (décision 8 du propriétaire)

| Écran | Changement | État |
|---|---|---|
| Trésorerie › « Ce qui est dû » | Nom court sous chaque segment assez large pour lui (« Impôt », « URSSAF » sur la démonstration) ; la liste suit l'ordre de la barre (impôt, URSSAF, TVA, CFE). **Écart à la maquette** : `planche.html` met l'URSSAF en tête de liste et ne nomme pas les segments — l'ordre de la barre, validé pour le daltonisme, l'emporte | ✅ |
| Pilote › héros | Seules les quatre charges peuvent être nommées ; sur la démonstration, impôt (2 %) et TVA (0,2 %) sont trop étroits : la légende les nomme, dans l'ordre de la barre | ✅ |

## Lot fiscal (6/12)

| Écran | Changement | État |
|---|---|---|
| Réglages › Impôt | Nouvelle section, d'après la planche `lot52quater-tour2.html` (c) : le foyer, ce qui réduit le revenu imposable, ce qui réduit l'impôt ; « ◇ N à compléter » | ✅ |
| Réglages › Paramètres fiscaux | Le bloc « Foyer fiscal » en sort | ✅ |
| Pilote, Trésorerie | « ◇ À compléter : ton foyer fiscal » à la place du versable quand le foyer manque au barème | ✅ |
| Trésorerie › « Ce qui est dû » | CFE : « ◇ m/12 de l'avis de l'an passé » | ✅ |

## Foyer incomplet : le disponible en alerte (6/12, décision du propriétaire, PR #406)

| Zone | Avant | Après | État |
|---|---|---|---|
| Pilote (héros), Trésorerie (sous « Du solde à ce que tu peux te verser ») | « ◇ Sans ton impôt sur le revenu » en note, au Pilote en plus du bandeau « Montants sous-évalués » | Encadré ambré « ◇ Ton disponible est surévalué », ce qui manque, lien « Compléter ton foyer fiscal ». **Sans maquette** : l'encadré ambré de la planche `comptes-pieces.html` (« Non restaurable »), réutilisé ; captures soumises au propriétaire. Le bandeau du Pilote ne redit plus ce motif. Les autres mentions « ◇ » (ligne du dû, « douze mois devant », graphe) restent | ✅ |

## Lot 43 (6/12) — micro-BNC ou déclaration contrôlée

| Zone | Avant | Après | État |
|---|---|---|---|
| Simulateurs, sous le comparateur du versement libératoire | Rien | Carte « Micro-BNC ou déclaration contrôlée ? » d'après la planche `design/direction/comparateur-reel.html` validée par le propriétaire (« OK », 6/12) : gabarit `Simulateur` (saisie à gauche, résultat à droite, bandeau au téléphone), jauge du poids des frais, table des prélèvements, note ◇. Écart assumé : au téléphone, le bandeau collant recouvre le titre quand on défile, comme sur les autres simulateurs. Ligne du foyer sous la CFE (« Foyer : 1 part, sans autres revenus — repris de Réglages › Impôt »), comme sur la planche. Exercices : une note quand un seul est ouvert ; de janvier à mai, un choix de deux, l'année passée d'abord (c'est elle qui périme). Captures relues (bureau Calme, téléphone Nuit) | ✅ |

## Lot 44 (6/12) — la semaine sur le Pilote, le compte rendu par courriel

| Zone | Avant | Après | État |
|---|---|---|---|
| Pilote, colonne de gauche sous « À déclarer, à payer » | Vide sous la case, la colonne s'arrêtait plus tôt que celle d'« À faire » | Case « Cette semaine » d'après l'option A de `design/direction/pilote-semaine.html` validée (« OK », 6/12, décision 28) : période en surtitre, frise de cinq jours (client avec sa teinte, ½ j ou lieu, libre, férié, congé ; aujourd'hui au trait, jours passés estompés), échéances de paiement de la semaine, chiffre « Attendu sur le compte cette semaine ». Le week-end, titre « La semaine prochaine ». Au téléphone : noms abrégés par leur dernier mot (élision comprise), liste repliée dans le chiffre « Attendu cette semaine » (un toucher l'ouvre). Écarts assumés : la planche disait « Attendu d'ici vendredi », faux dès qu'une échéance tombe un samedi, qui compte (voir l'inventaire des indicateurs) ; la planche écrit « Rien d'autre de daté » sous la dernière échéance ; la case dit seulement qu'aucune facture n'arrive à échéance quand il n'y en a pas. Captures relues (bureau Calme, téléphone Nuit) | ✅ |
| Outils › Compte rendu | « Télécharger le PDF » seul | « Envoyer par courriel » à côté : menu « Partager » du téléphone avec le PDF joint, sinon la messagerie s'ouvre (objet et texte prêts) et le PDF se télécharge, ce que le message de confirmation dit. Au téléphone, les boutons du pied passent de 40 à 44 px (cible tactile). Captures relues (bureau Calme, téléphone Nuit) | ✅ |

## Lot 45 (6/12) — raccourcis clavier

| Zone | Avant | Après | État |
|---|---|---|---|
| Aide des raccourcis | Aucune (seul Ctrl K / ⌘K, affiché dans la recherche) | Panneau latéral « Raccourcis clavier » ouvert par « ? », d'après `design/direction/raccourcis.html` validée (« OK », 6/12, décision 28) : groupes « Partout » et « Aller à », une ligne par geste (« Ctrl K ou / »), « puis l'initiale » en suite discrète, note « Inactifs pendant la saisie dans un champ… ». Lu dans la table que l'écouteur applique (`lignesDAide`), chargé au premier « ? » | ✅ — capture `raccourcis-aide`, relue |
| Réglages › Affichage | Thème, Masquer les montants | Troisième carte « Raccourcis clavier », même interrupteur que les montants, coché = actifs, aide de la planche avec ses touches | ✅ — capture `reglages-affichage`, relue |
| Téléphone | — | Ni aide ni interrupteur, et aucun raccourci : les laisser actifs sans interrupteur aurait laissé des raccourcis d'une lettre impossibles à couper (WCAG 2.1.4). La planche disait « à confirmer » : tranché dans ce sens | ✅ |

## Lot 43 bis (7/12) — le poids des frais sur Achats

| Zone | Avant | Après | État |
|---|---|---|---|
| Achats, sous les tuiles | Rien | Bande « Poids de tes frais · exercice N » d'après l'option B de `design/direction/achats-poids-frais.html`, validée (« Oui », 6/12) : jauge partagée avec le comparateur, phrase, « Comparer micro et réel → ». Écart assumé : quand le comparateur s'abstient, la phrase redit son motif plutôt que « le comparateur le calcule » (il s'abstiendrait aussi) | ✅ — captures `achats` (calme, nuit, 390, jeu d'essai) relues ; la démonstration et le jeu d'essai sont sous ACRE en 2026, si bien que la capture montre l'abstention ; le trait d'équilibre a été vu sur un jeu retouché hors dépôt (ACRE éteinte, foyer complet), au bureau et à 390 px, conforme à la planche ; grille vue à 390 et 600 px |
| Simulateurs › comparateur micro / réel | Jauge propre au composant ; au téléphone, axe à trois libellés | Jauge extraite (`JaugeFrais`, partagée avec Achats), rendu inchangé au bureau ; au téléphone, l'axe se réduit à ses bornes comme sur sa planche du lot 43 (l'équilibre est dans la phrase) | ✅ — vu sur un jeu retouché hors dépôt (ACRE éteinte, foyer complet) : même équilibre, 10 123 €, sur Achats et au comparateur |
| Achats en franchise | Sous-titre sur la TVA, tuile « TVA déductible » à 0 €, colonne « dont TVA » à « — » | Sous-titre du micro (« Au micro, tes frais ne se déduisent pas… »), trois tuiles (la troisième prend la ligne au téléphone), registre sans colonne de TVA — décision « comme l'audit » (6/12) | ✅ |

## Lot 66 (8/12) — le rapport de synthèse en PDF

| Zone | Avant | Après | État |
|---|---|---|---|
| Activité › Analyse, commande de période | Pas (Exercice · Trimestre · Mois · Depuis la création) et flèches | Bouton « Rapport PDF » au bout de la commande, d'après `design/direction/rapport-synthese.html` validée (décisions 30 et 31) ; les flèches se calent à droite, à côté de lui ; au téléphone, pleine largeur sous les flèches | ✅ |
| Fenêtre « Rapport de synthèse — quelle période ? » | — | Les quatre pas de l'Analyse et la liste des périodes lisibles, ouverte sur celle que l'écran montre ; « Annuler », « Télécharger le PDF ». Fenêtre centrée de 420 px comme `.dlg` de la planche — variante `fenetre` de `Sheet`, même piège de focus — ; volet au téléphone | ✅ |
| Le PDF | — | Feuille A4 de la planche : Helvetica, noir et gris, cinq blocs avec leur portée à droite, pied légendé à gauche et numéroté à droite | ✅ relu en image (`pdftoppm`), exercice 2026 et T2 2025 |

## Lot 67 (8/12) — la TVA de l'année du passage

| Zone | Avant | Après | État |
|---|---|---|---|
| Obligations › dossier de TVA | « À payer — » sans raison quand le montant ne se calculait pas (jamais arrivé avant ce lot) | Sous le pied, « ◇ » et le motif, dans le style `refus` déjà employé par le dossier URSSAF | ✅ test nommé |
| Obligations › déclaration initiale de CFE, Simulateurs › carte CFE | « l'omettre fait perdre l'exonération de première année » | Phrase sourcée : CGI 1477 (la base), 1478 II (année de création, base réduite de moitié) | ✅ |

## Lot 68 (11/12) — la valeur à déclarer, case par case

Référence : `design/direction/declarer.html` (planche validée le 11/12, décision 33).

| Zone | Avant | Après | État |
|---|---|---|---|
| Obligations › « Les lignes de la déclaration » (TVA) | Trois totaux et des listes de pièces ; s'ouvrait toujours sur le trimestre écoulé, même devant une CA12 annuelle | Une ligne par case du formulaire, dans son ordre et par groupe (I, II, III) ; sous chaque montant, d'où il vient ; pièces dépliables ; ◇ et motif sur une case refusée ou douteuse ; s'ouvre sur la période de l'obligation, ‹ › du même pas | ✅ tests nommés |
| Obligations › dossier d'un acompte de TVA | Un montant | Calcul en trois lignes (A de la planche), lien « Voir la CA12 N−1 » | ✅ |
| Obligations › dossier de la CFE | Montant de l'avis | Calcul au douzième en trois lignes (D de la planche) ; phrase sur la 1447-C sans montant | ✅ |
| Boutons « Marquer déposée », « Copier les montants » de la planche | — | « Marquer déposée » reste au dossier, où il était ; « Copier les montants » au pied du panneau, une case par ligne, une case refusée copiée « ◇ », jamais 0 | ✅ |

## Lot 69 (11/12) — le passage à la TVA

| Zone | Avant | Après | État |
|---|---|---|---|
| Trésorerie › seuils, phrase de redevabilité | « Redevable de la TVA depuis le 1ᵉʳ {mois} — le seuil majoré a été franchi ce mois-là. » | Le jour exact, et la règle : « Depuis 2025, la franchise cesse à la date du dépassement, plus au premier du mois (CGI 293 B, III) ; tes prestations de ce mois-là la portent, celles d'avant non. » Même dessin | ✅ texte seul, aucun changement de mise en page |
| Réglages › fiscal, aide du champ « Option pour la TVA » | Le mois | Le jour du dépassement et le mois des prestations | ✅ texte seul |
| Obligations › motif d'abstention de la CA12 | « N encaissements reçus depuis ton passage… » | « N prestations d'après ton passage… », et la phrase sur le mois pris à l'émission quand il n'est pas dit | ✅ texte seul |

## Lot 69 bis (11/12, en cours)

| Zone | Avant | Après | État |
|---|---|---|---|
| Obligations › dossier de TVA, « Saisir le paiement » | Le paiement saisi se rangeait au mois de sa date | Il porte le lien à son obligation ; aucun changement visuel | ✅ |
| Factures, dossier de TVA, Obligations : geste « TVA à ta charge » | — | D'après la planche validée le 11/12 : état « ◇ Encaissée sans TVA » et son action, panneau en trois blocs (calcul, effets, bandeau URSSAF si le mois est déclaré), ligne au hors-taxes, « Défaire » au détail ; pièces du dossier vers le geste ; texte du compteur | ✅ capture `factures-tva-a-charge` |

## 12/12 — Activité › Planning : un congé travaillé (décision 35, lot 30)

Maquette de référence : `docs/design/direction/conge-travaille.html` (validée par le propriétaire le 12/12).

| Élément de la planche | État |
|---|---|
| 1 · Case du planning cerclée d'ambre, travail gardé à l'affichage | ✅ semaine et mois (`aTrancher`) ; pastille « ! » à partir de 761 px (lot 30 bis) — **adaptation** : au téléphone le contour seul, la pastille couvrirait le numéro du jour |
| 1 · Bandeau « congé posé et journée travaillée… Trancher » ; en-tête « · N à trancher » | ✅ `Activite.aTrancher` |
| 2 · Ligne « À faire » du Pilote, une seule pour tous les jours | ✅ — gravité « ◇ à faire » au lieu de « ▲ à trancher » (vocabulaire des gravités existant) |
| 3 · Choix à deux boutons, chacun avec sa conséquence | ✅ en place dans le bandeau, pas en fenêtre — « facture déjà émise nommée, avec l'avoir » : dit sans nommer la facture |
| 4 · Question au moment du geste (éditeur du jour, plage de congés) | ✅ plage de congés ; pinceau et éditeur du jour sans question, **décision du propriétaire (12/12)** : le dernier geste retire le congé de la même moitié |

## 12/12 — Contrôle visuel final (lot 30) : écrans corrigés

| Écran | Correction | Maquette |
|---|---|---|
| Pilote, héros | « € » à 36 px (coupe sur l'insécable) | `planche` |
| Pilote, « douze mois » | Axe vertical, trois graduations | `pilote-telephone` |
| Pilote, téléphone | « À faire » après « À déclarer, à payer », dans le DOM (clavier et lecteur d'écran suivent) | `pilote-telephone` |
| Pilote, « Cette semaine » | Plus de coupure en plein mot | `pilote-semaine` |
| Planning | Textes ≥ 10 px ; au téléphone, pas de lieu sur une bande à deux clients (option B du propriétaire) ; congé travaillé cerclé | `conge-travaille` |
| Obligations | Détail d'une ligne jamais coupé ; « N échéances d’ici <mois> » | `obligations` |
| Obligations, CA12 | « à déposer avant le … » ; « Marquer déposée » reste sur le dossier de l'obligation, d'où l'on ouvre toujours ce volet — **écart accepté** | `declarer` |
| Obligations, CA3 | Nom de famille : renvoi au Profil, plus de second champ | `reglages-facturation` |
| Analyse | « ● Calcul exact au versement libératoire » au mois et au trimestre | `analyse-periodes` |
| Factures | TVA à ta charge au centime sur la ligne | `tva-a-ta-charge` |
| Compte, Données | « 13 recettes », plus de « recette(s) » | `compte` |
| Achats, Relevé, Factures émises ailleurs | « Choisir un fichier » en pilule, partout | `comptes-pieces` |

## 12/12 — Lot 30 bis

| Écran | Correction | Maquette |
|---|---|---|
| Clôture, étape 3 | Facture déjà émise en écart : « émise X €, le planning dit Y € », écart signé ; brouillon enregistré signalé | `cloture-du-mois` |
| Factures, TVA fixée | « Défaire la TVA à ta charge » au deuxième rang | `tva-a-ta-charge` |
| Obligations, dossier CFE | Le pied suit le contenu | `obligations` |
| Simulateurs, comparateur VL | Libellés en casse normale | `simulateurs-colonnes` |
| Analyse, seuil de CA | « N € de marge » calé à droite, dans la carte | `analyse` |
| Trésorerie, « Le flux du mois » | Montant de chaque ligne (l'en-tête reste à l'ancien style : lot 70) | — sans maquette |
| Planning | Pastille « ! » sur bureau ; « Annuler » après un tranchage | `conge-travaille` |
| Compte | Boutons en pilules, côte à côte sur bureau ; « Me connecter / Créer mon compte » en sélecteur segmenté | `compte` |
| Pilote, héros | Légende : les montants d'une rangée alignés | `planche` |
| Rapport de synthèse | Une seule liste « Exercice 2026 » | `rapport-synthese` |
| Simulateurs | Carte de l'impôt préremplie (suit l'année et les faits) ; sources par le nom du site ; scène du comparateur chiffré | `simulateurs-colonnes`, `comparateur-reel` |
| Trésorerie, « Le flux du mois » | Montants en colonne après la pastille | — sans maquette |

Notes pour le prochain contrôleur : la scène `tvaFixee` (et `declarerRefus`) tourne au **11/12/2026** — les retards de 134 à 195 jours et « Dont en retard 6 010 € » de `factures-tva-fixee` sont attendus. La scène `declarerCfe` tourne au **31/03/2027** : URSSAF T3 et T4 2026 « En retard » pour 0 € sont justes (déclaration due même à chiffre d'affaires nul). Au téléphone, le trait vert en haut d'un volet ouvert est l'indicateur de focus de sa poignée — voulu. À 390 px, le repère « équilibre » de la jauge des frais disparaît **par choix** (commentaire de `JaugeFrais`) : le montant reste dans la phrase.

## 14/12 — Lot 71, les restes

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Tous les volets repliables (`<summary>`) | Un chevron « › » qui tourne à l'ouverture, posé une fois par `styles/base.css` (Relevé, TVA, mois par mois, comparateurs, Compte, filet d'erreur) | — sans maquette ; règle de la planche (un volet se dit) |
| Réglages › Activité | Champ « Jours fériés : France / Alsace-Moselle » sous les jours de repos | — sans maquette ; même gabarit que le champ voisin, **validé par le propriétaire le 14/12** |
| Factures › Corriger (autre logiciel) | « Corrigée le … — était : … » sous l'aide ; l'aide ne dit plus « FREEL n'en garde pas l'historique » | — sans maquette, **validé par le propriétaire le 14/12** |
| Activité › Clôture | Écart signé facturé − planning (« −7 000 € » pour du travail non facturé) | `activite-cloture` |
| Obligations, légende de la frise | « non suivi » dessiné (rond en pointillé) au lieu du caractère ◌ | `obligations` |
| Activité › Pinceau | La puce propose le lieu déclaré du client | `activite-planning` |
| Trésorerie › Voir en tableau | Hypothèse « Si le planning se réalise, tu passes à la TVA en … » quand c'est le cas | `tresorerie` |

## 15/12 — Lot 70, indicateurs

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Synthèse (nouvel écran) | Quatre réponses, CA mois par mois, clients, futur signé, solidité, « Sur deux ans », repère HCSF ; impression | `synthese` (validée le 14/12). Pas d'entrée au menu (**décision du 18/12**) ; écarts : pas de barres pour les mois à venir, un seul bouton d'impression. Impression en thème calme, bandeau de démonstration masqué ; tableau « Sur deux ans » tenu à 390 |
| Pilote | Case « Ton année » ; « À faire » porte l'encours et la TVA prévue, retard dit une fois ; grille en trois rangées au-dessus de 900 px ; lien « Synthèse de l'année » ; salutation « N choses à faire » (lignes de « À faire ») | `indicateurs` (validée le 14/12) |
| Trésorerie, Analyse › Année | Barres : charges de l'activité seules, arrivé plein, attendu hachuré ; détail du mois Arrivé / Attendu, « Versé à toi » ; titre « Tenable chaque mois » | `indicateurs` |
| Analyse › Rémunération | Mois touchables, détail « Versements de <mois> » (Fermer en pied), ligne des moyennes, trait de dépassement quand le versé passe la capacité | — sans maquette, **validé par le propriétaire le 18/12** |
| Analyse › CA cible | « TJM plancher — couvre ton besoin », « TJM pour ton objectif » | `indicateurs` |
| Libellés (Facturier, Planning, Analyse, Trésorerie, Obligations) | « À encaisser (HT) », « CA du mois », « Occupation sur l'année / en <mois> », CA3, DES, autoliquidée expliqués | `indicateurs`, tableau des noms |
| Analyse › Rentabilité par mission | « Au planning » au lieu de « Réalisé » (mois à venir compris) | `analyse` — écart au mot de la maquette, **décidé le 18/12** |
| Factures | Le filtre « À encaisser » compte comme la tuile ; « Reprendre le brouillon » au lieu d'« Émettre » quand un brouillon existe | `factures-liste` |
| Obligations | La ligne de la TVA d'un achat hors de France ne répète plus l'explication de l'autoliquidation (elle reste dans le dossier CA3) | `obligations` |
| Tous les montants | Séparateur des milliers en espace insécable, visible en gras (**décision du 18/12**) | — |
| Graphes de flux, Rémunération | Hachures en `--muted-2`, lisibles dans les quatre thèmes ; attendu ≥ 8 px | `indicateurs`, `synthese` |
| Pilote, Synthèse, Trésorerie, Factures | Aucun saut au chargement : bandeau de démonstration au premier rendu, barre du haut et salutation à hauteur réservée ; Synthèse « Sur deux ans » empilée à 390 ; brouillon sans « — · — » au téléphone | `pilote-semaine`, `synthese`, `factures-liste` |

## 19/12 — Lot 72, la version banque de la Synthèse

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Synthèse › Version banque (nouvel écran, `#/synthese/banque`) | Une feuille A4 à l'impersonnel : en-tête d'identité (nom, SIREN, code APE, adresse, régime, TVA au jour du franchissement, impôt), une phrase de conclusion, quatre repères dont le seul en accent est le revenu retenu, le CA HT par mois sur un axe chiffré avec les années séparées, les années fiscales (revenu imposable, projection au 31/12), la mission en cours (tarif du jour, hausse déjà posée, planning), les clients, les comptes, la capacité d'emprunt, les pièces à joindre, la mention « non certifié ». À gauche, le panneau « Avant de l'envoyer », jamais imprimé : points à régler, calendrier, lecture du revenu, saisies du projet. L'impression ne garde que la feuille, sur une page A4 nommée : elle tient sur une page | Maquette de l'audit du 19/12 (« une page A4 qui parle comme un banquier »), **demande du propriétaire du 19/12** ; le panneau reprend la liste « à traiter avant d'envoyer » d'un outil de budget prévisionnel. Pas de planche dans `design/direction/` : **à valider par le propriétaire sur les captures** (bureau, 390 px, Nuit, PDF) |
| Synthèse | Bouton « Version banque » à côté de l'impression. « sur les mois entiers, janvier à novembre : … » au lieu de « dont … » : le mois en cours peut être négatif, et la partie dépassait le tout | `synthese` |

## 19/12 — Lot 73, l'irréversible et le faux de l'audit

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Facture (réédition d'un avoir, `#/facture/<numéro>`) | « Facture d'avoir » sous son propre numéro, « Annule la facture X du … » à la place de l'échéance, « Montant de l'avoir », ni IBAN ni pénalités ; le titre et le fichier disent « Avoir » | Document de facture existant ; pas de planche nouvelle |
| Factures | Le message d'annulation dit le numéro de l'avoir créé ; « Revoir l'avoir » sur sa ligne, rien sur un avoir d'avant qui recopiait le numéro de la facture | — |
| Obligations | L'émission électronique du 1ᵉʳ septembre 2027 dans l'année 2027 ; la carte de la plateforme dit les deux dates (recevoir, émettre) | `obligations` |
| Réglages › Facturation | Champ « Tes factures en partent depuis le », sous la plateforme agréée | — |
| Pilote › Ton année | « Capacité 2026 · 227 jours » au lieu d'« Objectif » ; « À trouver » borné aux jours qui restent ; « Hors d'atteinte » en pointillé quand des jours passés ne se rattrapent plus ; en décembre, la capacité de l'année suivante (sans « Faits ») | `indicateurs` — **le mot « Capacité » est à valider** |
| Pilote › À faire | « Aujourd'hui. » et « Demain. » au lieu de « Dans 0 jour. » et « Dans 1 jour. » | — |
| Trésorerie › Tes seuils de l'année | Un seuil de TVA franchi quitte les anneaux ; la phrase de redevabilité, datée, le remplace | `tresorerie` |
| Synthèse › Ta solidité | « TVA · due depuis le … » au lieu de « Seuil de TVA · 193 % » | `synthese` |
| Simulateurs › Impôt sur le revenu | Ligne « Ton foyer » (parts, autres revenus) et « Impôt de ton activité », égal au comparateur ; sans foyer, la carte le dit et mène aux Réglages ; le détail par tranche seulement pour une personne seule | — |

## 19/12 — Lot 74, le Pilote par questions

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Pilote | Ordre de lecture : « À faire » et « Te verser, ce mois-ci » côte à côte en tête (7/12 et 5/12 au bureau ; l'un sous l'autre au téléphone, les gestes entre les deux) ; puis la courbe à douze mois et, du 25 au 5, la clôture dessous ; « Cette semaine » à droite ; « Ton année » sur toute la largeur | « Maquette du Pilote » de l'audit du 19/12 — **à soumettre sur captures** |
| Pilote › À faire | La plus urgente d'abord ; trois lignes en vue, « N autres décisions » replié ; lien « Échéances » vers les Obligations | Audit, ⑧ |
| Pilote › À déclarer, à payer | Case retirée : elle redisait l'URSSAF et la CFE d'« À faire » | Audit, ⑨ |
| Pilote › Te verser, ce mois-ci | Le tenable en chiffre héros (lien vers la Trésorerie), « tenable chaque mois, jusqu'en … » ; « Tu peux te verser jusqu'à … ce mois-ci, en gardant ta réserve de … » ; « Solde du compte …, d'après ton relevé du … et ce que tu as noté depuis » et « à mettre à jour » au-delà de sept jours ; « Ce que contient ton solde » replié (barre, descente ligne à ligne, « Le détail, ligne à ligne ») ; « Verser sur mon compte » cerné | Audit, ①–⑥ — **écart** : le titre de la maquette, « Ce mois-ci, tu peux te verser 3 667 € », redonnait au tenable le nom du versable (lot 70, P2) |
| Pilote › Clôturer <mois> | Carte nouvelle, du 25 au 5 : quatre étapes, leurs signes, « Ouvrir » vers l'étape Clôture d'Activité sur ce mois | Audit, action 8 |
| Pilote › Ton année | Deux moitiés : montants et an passé à gauche, occupation et capacité à droite | `indicateurs` — **écart à l'audit** (⑪ la réduisait à une ligne) : gardée entière, demande du 13/12 |
| Activité | `#/activite/cloture-AAAA-MM` ouvre l'étape Clôture sur ce mois | — |

## 19/12 — Lot 75, le texte qui oriente

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Activité › Plan de charge | Repère « 19,5 j au planning, dont 6,5 faits · 93 % occupé » (mois en cours ; « travaillés » pour un mois passé, « au planning » pour un mois à venir) ; sous-titre « Où tu travailles, jour par jour : tes comptes rendus et tes factures en partent. » ; totaux « Au planning cette semaine », « Au planning ce mois » ; le mois en chiffres « Jours au planning » | — |
| Activité › Vue semaine, au téléphone | Une ligne par jour : la date, puis le matin et l'après-midi côte à côte, le nom entier | Audit, ⑧ — **à soumettre sur captures** (la grille de sept colonnes reste au bureau) |
| Pilote › Cette semaine, au téléphone | Une ligne par jour, date et lieu compris, aujourd'hui marqué d'un trait | `pilote-semaine` — **écart au téléphone** : la planche dessinait cinq colonnes, que le bureau garde ; audit, ⑧ |
| Activité › Missions, Pilote › Ton année, Synthèse | « sans date de fin » au lieu de « sans fin fixée » ; « Couvert, sans date de fin. » | — |
| Trésorerie › Le flux du mois | « À payer plus tard, sur tes encaissements · pas encore appelé » | — |
| Synthèse | « Résultat net après impôt » (carte et tableau sur deux ans) ; « Tu peux te verser · 3,3 mois de ton besoin » dans « Ta solidité » | `synthese` |
| Factures, Obligations, À faire | Le geste « Payer la TVA moi-même » (bouton, panneau, lien des pièces) ; le montant reste « TVA à ta charge » | `tva-a-ta-charge` — **le mot du geste change** |

## 19/12 — Lot 76, Activité : ce qui sert

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Activité › Plan de charge | La carte « Congés » (pose d'une plage) est retirée — décision 37 ; « + Nouveau › Congés » met le pinceau « Congé » en main ; la bulle « Comment lire et remplir la grille » remplace celle de la grille et celle du pinceau ; le week-end sans travail resserré à une demi-colonne | `activite` — **à soumettre sur captures** |
| Activité › Le mois en chiffres | Plus de tuile « Jours au planning » (l'en-tête la porte) ; la bulle dit la règle de l'occupation | — |
| Activité › Missions | Quand aucune mission signée n'a de fin : « 2 missions » au carnet, « Sans date de fin » en fin de visibilité seulement | — |

## 21/12 — Lot 77, les mots justes (décision 38)

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Pilote › Ton année | « Bénéfice avant impôt » en chiffre, « à ce jour · après impôt X » en vert dans la note ; le projeté au 31/12 dans le même ordre. L'intitulé ne bascule plus entre « avant » et « après » | — (mots) |
| Pilote › héros, Trésorerie, Réglages | « Réserve » → « Trésorerie de sécurité » (« sécurité » sur la ligne des courbes) ; « TVA à reverser » → « TVA due » ; la section des réglages s'appelle « Trésorerie & versements » (adresse inchangée) | — |
| Analyse › héros | « Bénéfice avant impôt » en grand, sans le vert ; « Après impôt sur le revenu : X, soit Y par mois » dessous ; « Pas ton revenu imposable » remplace « Pas le bénéfice de ta déclaration » ; l'encadré et le duo projetés dans le même ordre | — |
| Analyse › barre de l'encaissé | L'impôt sur le revenu juste après ce qui reste (les deux premiers segments font le bénéfice avant impôt) ; « CFP », « Impôt sur le revenu », « Bénéfice après impôt » | — |
| Analyse › volets | Le bénéfice en équation dans l'ordre comptable (charges, avant impôt, impôt, après impôt) ; une journée pareil ; les dépenses « à leur coût réel : le TTC payé, moins la TVA que tu récupères » | — |
| Synthèse | Carte « Bénéfice avant impôt » + après impôt ; tableau des années : colonnes « Bénéfice avant impôt » et « Après impôt » ; barres « Bénéfice après impôt, mois par mois » ; « Carnet de commandes » | — |
| Activité › Missions | « Carnet signé » → « Carnet de commandes » | — |
| Rapport PDF | Deux lignes : « Bénéfice avant impôt — après cotisations, CFP, CFE et dépenses », puis « Bénéfice après impôt sur le revenu » | — |

## 21/12 — Lot 78, un chiffre, une règle

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Analyse › héros | « soit 4 049 € par mois sur les 11 mois entiers (de janvier à novembre) » au lieu de « 3 694 € par mois, de janvier à décembre, le mois en cours compté entier » | — (règle) |
| Analyse › seuil du régime | « au TJM moyen de l'année (484 €) », 8 jours ; « Attendu d'ici le 31 décembre » | — |
| Analyse › CA cible | La jauge sur les mois entiers ; « Ton objectif, après impôt », « par mois après impôt » | — |
| Analyse › rémunération | « Capacité moyenne avant impôt » | — |
| Trésorerie › seuils | « Marge prévue au 31 décembre » en tête, l'encaissé à ce jour dessous ; « Par ce qui est émis et signé » ne s'écrit plus que quand la marge prévue est nulle ; 8 jours | — |
| Trésorerie › dû › impôt | La phrase relie 10 265 € (sur l'encaissé), 600 € d'acomptes et 9 665 € à mettre de côté | — |
| Synthèse › sur deux ans | Le projeté à la centaine (≈ 59 800 €, ≈ 48 500 €) | — |
| Analyse › héros, encadré, duo ; Pilote › Ton année ; Synthèse › carte du bénéfice | Décision 39 : le bénéfice **après impôt** en tête, en vert à l'Analyse (44 324 €), son par mois dessous, puis « Avant impôt sur le revenu : 54 589 € » sans le vert ; la définition nomme l'impôt ; sans impôt calculable, le titre dit « avant impôt ». Retour à la maquette, qui titrait déjà l'après-impôt | `analyse.html` (« Bénéfice net après impôt ») |

## 21/12 — Lot 79, le flux du mois

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Trésorerie › Le flux du mois | La colonne de droite titre « À payer ce mois-ci » (214 € au jeu d'essai) au lieu de « Dû » (20 945 €) ; la note dit « déjà payé » et « à payer plus tard », somme de ses lignes ; une ligne « Échéances des mois suivants » (pastille « à venir », vers l'échéancier) quand une échéance est saisie après le mois ; la bulle borne au mois | — (aucune maquette ne dessine la carte ; mots du glossaire) |
| Trésorerie › flux mois par mois, courbe du solde ; Analyse › rémunération | Un dernier élément de légende : « montants TTC, TVA comprise » | — (règle des graphes) |

## 21/12 — Lot 80, la liste de fin d'année

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Pilote › À faire | Une échéance des sept prochains jours passe juste après les retards : au jeu d'essai du 15/12, la CFE est troisième, en vue, au lieu de cinquième et repliée | — (règle de l'audit du 19/12, « la plus urgente d'abord ») |
| Pilote › Avant le 31 décembre (nouvelle carte, en décembre) | Quatre lignes : CFE, factures à encaisser, PER, options et dates. Au bureau, toute la largeur, deux colonnes ; au téléphone, sous « À faire », la phrase courte et le détail au toucher | `fin-d-annee.html` ; écart voulu : la largeur, pour ne pas creuser un vide sous « Te verser » |
| Simulateurs › Versement libératoire ou barème | La date en toutes lettres et l'année ouverte (« pour 2028, au plus tard le 30 septembre 2027 »), l'année fermée dite | — (règle) |
| Simulateurs › Micro-BNC ou déclaration contrôlée | « jusqu'au 20 mai 2027 » au lieu de « de mai 2027 » | — (règle) |

## 21/12 — Lot 81, un mouvement du compte ne compte qu'une fois

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Trésorerie › Relevé, une ligne à traiter | Un débit propose l'échéance de même montant (« CFE, échéance du 15 déc. 2026 — la marquer payée ») ; un autre classement demande d'abord si c'est elle. Une ligne déjà classée du montant d'une échéance le dit. Les boutons longs passent à la ligne au téléphone au lieu de se couper | — (interface existante ; la file classée seule de `mouvements.html` attend l'accord du propriétaire) |
| Achats › Rapprochement bancaire | Un prélèvement URSSAF, TVA, CFE ou impôt propose « Marquer payée » ou « Associer », plus « Créer la dépense » | — |
| Analyse › Rémunération, détail d'un mois | « C'est un versement à moi » et « Mis de côté pour l'impôt » avertissent sur un débit du montant d'une échéance | — |
| Trésorerie et Analyse › flux mois par mois | La phrase du mois dit « N débits à classer, X € » (lien vers le relevé) ; le détail les porte à part, hors des totaux. Aucune barre ajoutée | — (le segment « à classer » de la planche attend l'accord) |

## 21/12 — L'alerte de suite de numérotation

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Obligations › Livre des recettes | Un écart de plus sous « À corriger » : deux factures dont les dates d'émission contredisent l'ordre des numéros. Sous les tuiles, une ligne quand des numéros ne se lisent pas : « 2 numéros non contrôlés : forme non reconnue ». Rien de neuf quand tout se lit | — (accord du propriétaire le 21/12) |

## 21/12 — Lot 82, à toi sur la facture reçue

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Pilote › À toi sur la facture reçue (nouvelle carte) | Sous « À faire » et « Te verser » : le chiffre, la facture, si le compte le couvre ; à droite la barre et l'équation. Plusieurs factures : le total, une ligne par facture qui s'ouvre. Aucune ce mois-ci : une phrase | `mouvements.html`, 3 ; écart voulu : toute la largeur en deux colonnes, la colonne du héros creusait 500 px de vide sous « À faire » |

## 21/12 — Lot 83, un virement perso qui comprend de l'impôt

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Trésorerie › Relevé, une ligne ; Analyse › Rémunération, détail d'un mois | « Versement à moi, impôt compris » et « Il comprend de l'impôt » ouvrent la part et l'année ; la ligne se lit « Pour toi 2 400 €, et 600 € d'impôt (revenus de 2026) » et se corrige. « Mis de côté pour l'impôt » est parti : c'est une part, qui peut être tout le virement | `mouvements.html`, 2 ; écarts voulus : « Ton dû baisse de » porte le montant calculé et non la part, la planche avait tort dès qu'un acompte est payé ; pas de case à cocher, le bouton qui ouvre dit la même chose |

## 21/12 — Lot 84, le relevé classe ce qui est sûr

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Trésorerie › Relevé | « Ton relevé » en trois groupes : à toi de dire (une question, sa réponse d'un clic, le reste derrière « Autre chose »), classées seules (leurs signes, « Annuler »), déjà classées par toi, repliées. « Tes comptes » passe après | `mouvements.html`, 1 ; écarts voulus : une facture pas encore encaissée se demande (le livre des recettes se tient en ajout seul, « Annuler » n'y tiendrait pas) ; la règle porte le montant, un virement perso n'en pose jamais (sa part d'impôt change) |
| Achats, saisie d'un achat | « Repas » : le ticket d'abord, le taux à lire, l'identification à écrire dessus. Une case retient l'achat qui revient | Sans maquette : champs existants |
| Achats › Rapprochement | Un virement à soi ou une cotisation renvoie au relevé, au lieu de « Créer la dépense » | Sans maquette |
| Réglages › Trésorerie & versements | « Tes règles de classement », à relire et effacer | Annoncé par `mouvements.html`, 1 |

## 22/12 — Lot 85, l'Analyse en trois onglets

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Activité › Analyse | Treize cartes empilées deviennent trois onglets : « Ce qu'il te reste », « Ce que tu te verses », « Tes journées ». Un onglet tient sur un écran de bureau ; chaque ligne ouvre un volet qui porte la carte entière. La période se choisit dans un menu. L'onglet vit dans l'adresse | `analyse-trois-sections.html` ; écarts voulus : la balance laisse les lignes « à classer » dehors (la planche les retirait), et la CFP rejoint les cotisations sur la même ligne, séparées dans le volet |
| Ce qu'il te reste | Le bénéfice après impôt, et un **anneau** à la place de la barre : trois à cinq parts connues et positives ; sinon la barre revient | idem |
| Ce que tu te verses | Versable et versé en k€, le dépassement hachuré et chiffré ; entrées et sorties par nature, la balance en courbe et en chiffres | idem, et `mouvements.html`, 4 |
| Tes journées | L'encaissé toujours, le réalisé d'un bouton, le cumul d'un autre ; cinq lignes à droite | idem |
| Volet « CA du mois, prévu » | La carte repliable « gardée hors maquette » (lot 50) trouve sa place : le prévu en tête, le retenu en face | idem |

## 22/12 — Lot 86, le texte derrière un « i »

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Factures, Trésorerie, Obligations, Achats, Simulateurs, Réglages, Synthèse, et Activité hors Analyse | L'explication de l'écran, de la carte ou du champ passe derrière un « i » ; chiffres, états, alertes et gestes restent | Règle « Le texte derrière un « i » » de `DIRECTION-VISUELLE.md`, demandée pour tous les écrans ; écart : un « i » par champ dans un formulaire |
| Pilote | Rien dans ce lot : ses « i » sont arrivés au lot 87, avec sa refonte (#436) | — |

## 22/12 — Lot 87, le Pilote, un seul montant à te verser

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Pilote, bureau | Cinq cartes : à toi sur la facture reçue et À faire en tête, puis Ton compte et Cette semaine, puis Ton année sur toute la largeur. Le tenable et « tu peux te verser jusqu'à » ne sont plus en tête ; la courbe à douze mois part (elle est à la Trésorerie) | `pilote-un-montant.html` ; écart : 1 € d'arrondi sur l'avoir et l'encore versable |
| Pilote, 390 px | Une page d'environ un écran : le montant, les deux sujets les plus urgents, trois lignes qui s'ouvrent. La Synthèse passe de l'en-tête à « Ton année » | idem ; écart voulu, pour la longueur demandée |
| Pilote › Avant le 31 décembre | Une ligne d'« À faire », la liste dans un volet | idem |
| Pilote › Ton année | Trois cases qui s'ouvrent ; la barre du seuil porte ses pourcentages et dit si la prévision dépasse | idem |
| Pilote › Cette semaine, volet du téléphone | Une ligne par jour, les noms entiers | **écart** : la planche dessinait cinq colonnes, qui coupaient les noms (déjà relevé au lot 75) |
| Activité › compte rendu | S'ouvre sur le mois demandé par l'adresse | — |

Captures Calme et Nuit, 1 440 et 390 px, relues ; scènes : compte trop bas, dépassement, plusieurs factures, fin d'année.

## 22/12 — Lot 88, le relevé dans « À faire »

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Pilote › À faire | Un groupe « Ton relevé » : le nombre de questions, trois lignes au plus avec leur montant, « Répondre » vers les questions de la Trésorerie. Au téléphone, une ligne sous les deux urgences. Rien quand tout est rapproché | `pilote-releve-a-trancher.html` (validée le 22/12) ; écart : les centimes sont toujours écrits, comme au relevé |
| Pilote, barres et soustractions | Du plus grand montant au plus petit, demandé pour tous les écrans | — |

## 22/12 — Lot 89, Obligations, ce qu'il y a à faire et quand

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Obligations, bureau | La liste « À faire » et le dossier côte à côte, le calendrier de l'année dessous, deux portes en pied. La frise à cinq lignes, « À faire et à venir » et les cartes de pièces partent | `obligations-a-faire.html` ; écart voulu : la TVA 2026 en « ◇ », la planche écrivait un montant que les factures sans TVA connue ne permettent pas |
| Obligations, 390 px | Un bouton « À faire / Calendrier », une vue à la fois ; le calendrier tient en deux rangées de six mois, celui qu'on touche s'écrit dessous | idem, avec la demande du 22/12 |
| Dossier URSSAF | Trois pas : le montant à recopier et le lien du site, ce qu'il demande de payer, la date | idem |
| Autres dossiers | Le nom et l'état, le montant, une phrase, un geste ; les sources derrière un « i » | idem |
| Saisir une échéance | Période obligatoire pour l'URSSAF, « Déjà payée le » ; par « + Nouveau » | idem |
| Relevé | Les autres périodes proposées à côté de la probable | — |

Captures Calme et Nuit, 1 440 et 390 px, relues ; scènes : trimestre déclaré, CA12, acompte, CFE.

## 22/12 — Lot 90, la Trésorerie

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Trésorerie, bureau | Deux cartes : « Sur ton compte » (solde, anneau, questions et lignes rapprochées) et « Mois par mois » (douze barres par année, détail, réglages, « Et si ? ») | `tresorerie-versement.html` (validée le 22/12) ; écarts : « Importer un relevé » est à droite du titre, sous la barre du haut commune ; les libellés du relevé sont ceux de la banque |
| Trésorerie, 390 px | Un écran : le compte, puis le graphe en petit qui ouvre la vue entière | idem |
| Trésorerie › volets | Le solde, chaque part, les questions, tous les mouvements par année, un mois à venir avec sa courbe au jour | idem ; écart : les prélèvements d'impôt sont un par ligne, avec leur date |
| Obligations › dossier de TVA | Une phrase de plus : depuis quand la TVA est due, et pourquoi | — |

Captures Calme et Nuit, 1 440 et 390 px, relues.

## 22/12 — Lot 91, impôts et cotisations de l'année

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Activité › Analyse › Ce qu'il te reste | Une seconde carte, « Impôts et cotisations » : le total payé sur prévu, puis une barre par charge à la même échelle (payé, en retard, reste) et son état en toutes lettres. Chaque ligne ouvre un volet, paiement par paiement, avec le geste qui règle le point | `analyse-prevu-paye.html` ; écart voulu : la planche montrait un second virement d'impôt de 600 €, inventé, que le jeu d'essai n'a pas |
| Volet « D'ici le 31 décembre » | Ce que les encaissements attendus ajouteront à provisionner, part par part | idem |
| L'anneau du bénéfice | Les parts suivent la règle du plus grand au plus petit | Demande du 22/12 |

## 22/12 — Lot 97, la page Réglages

| Écran | Ce qui change | Référence et écarts |
|---|---|---|
| Réglages, bureau | Liste de dix sections en trois groupes, chacune avec ce qui y est réglé ; la section à droite, une ligne par réglage | `reglages.html` (validée le 22/12) |
| Réglages, 390 px | La liste seule, puis la section seule avec « ‹ Réglages » | Écart : le titre ne se lit qu'une fois, dans la carte, avec son « i » |
| À régler | Nouvelle entrée, en tête tant qu'il reste quelque chose | `reglages.html` |
| Compte et synchronisation | État, projet, compte, contenu, deux boutons ; quatre replis | Écart : tant que l'appareil n'a jamais synchronisé et diffère du compte, les deux sens restent ouverts, car la phrase demande de choisir |
| Données et export | Trois groupes : exporter, restaurer, démonstration et effacement | `reglages.html` ; en plus : état de la dernière archive et pièces que plus rien ne désigne, absents de la planche |

## 22/12 — Lot 92, l'Analyse refaite

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Ce qu'il te reste | Une carte au lieu de deux : le montant, quatre chiffres, l'anneau, puis une ligne par part avec sa barre, son payé et son état | `analyse-propositions.html` (validée le 22/12) ; écart : au téléphone, le payé et l'état passent sous la barre |
| Ce que tu te verses | Versable, versé, laissé en tête ; le mois touché se lit ligne par ligne sous le graphe ; un pied avec « À toi sur ton compte », « À encaisser » et les lignes à classer | idem ; écart : « À encaisser », que la planche retirait, revient au pied, sur la demande de ne perdre aucune fonction |
| Tes journées | Le chiffre d'affaires en cumul : encaissé, projection, prévu, ▼ sur les mois en dessous ; à droite, quatre repères avec leur barre | idem ; ajout demandé : « Congés retirés du prévu », au-dessus de l'écart |
| Tête de l'Analyse | Le titre de l'écran n'est plus écrit deux fois : l'onglet « Analyse » le dit, un titre reste pour les lecteurs d'écran | idem |

Captures Calme et Nuit, 1 440 et 390 px, relues.

## 22/12 — Lot 93, Obligations en trois vues

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Obligations › À faire | Un panneau : la liste à gauche, le dossier à droite. L'état s'écrit en mots, sans pastille ni liseré ; le dossier URSSAF en deux pas | `obligations-trois-vues.html` ; écarts voulus : le montant au centime (celui à recopier), « À suivre » pour un paiement attendu |
| Obligations › Roadmap | Remplace les douze cases : une ligne par organisme, barres et formes à la date vraie, le passé au fond, un trait pour aujourd'hui. Un clic ouvre le dossier en panneau, en volet au téléphone | idem ; écart : la TVA 2026 sans montant, des factures n'ont pas de TVA connue |
| Obligations › Documents | Pièces et registres visibles, plus derrière deux portes | idem ; écart : états et dates des pièces gardés |
| Obligations, 390 px | Le même choix de trois vues ; cinq mois à l'écran, le mois en cours au centre | idem ; « Documents » dépasse d'une centaine de pixels quand une pièce est demandée par un client |

Captures Calme et Nuit, 1 440 et 390 px, plus 820 px, relues.

## 22/12 — Lot 94, Simulateurs, un à la fois

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Simulateurs | Quatre boutons sous le titre au lieu de quatre cartes empilées ; l'année à droite du titre, là où elle se choisit | `simulateurs-un-a-la-fois.html` (validée le 22/12) |
| Impôt sur le revenu | À gauche le revenu, ligne à ligne ; à droite un escalier à l'échelle, l'impôt écrit sur sa marche, posé sur la barre « autres revenus / ton activité » | idem ; écart : une marche trop étroite dit son montant sous l'escalier |
| Versement libératoire, frais réels | Une question, une réponse en une phrase, une barre et son seuil ; le calcul se déplie | idem ; écart : le libératoire dit quel revenu décide, et mène à lui |
| CFE | Ce qui la fait à gauche, la multiplication à droite, puis l'an passé, l'avis et l'an prochain | idem ; écart : base et taux viennent de la commune du siège, demandés seulement s'ils ne sont pas publiés |

Captures Calme, 1 440 et 390 px, relues, détails ouverts ; scènes : 30 novembre 2026, 10 février 2027, commune sans base publiée.

## 22/12 — Lot 95, la page Factures

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Factures, bureau | Période à côté du titre ; « À facturer » sur une ligne ; « Factures émises » avec son année, ses deux filtres, une barre et trois nombres, puis les parties pliables. Les rangées sont en colonnes : mois, facture, émise, attendue, payée, montant, geste | `factures-parties.html` (validée le 22/12) ; écarts : « Annulées » est une partie pliable, la planche la disait d'une ligne ; la rangée ouverte dit en plus l'envoi, la mission et le client final |
| Factures, 390 px | Trois lignes par facture — mois et montant, mission et client, état —, le reste au toucher ; le filtre derrière une icône | idem |
| Factures, autre logiciel | Les mois à facturer en tête, trois d'abord ; l'écart avec le planning est un souci, dit en mots | Sans maquette : les règles de la planche |

Captures Calme et Nuit, 1 440 et 390 px, relues.

## 22/12 — Lot 96, la page Clients

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Factures › Clients, bureau | La liste à gauche, la fiche du client choisi à droite ; elles remplacent les deux cartes « Carnet » et « Délai de paiement observé ». L'année se choisit à côté du titre | Planche validée le 22/12. Écarts voulus : une seule couleur de barre, celle du thème, au lieu d'une par client ; « Il n'a jamais dépassé la date prévue » au lieu de « toujours avant », faux pour une facture payée le jour même |
| Factures › Clients, téléphone | La liste, puis la fiche au toucher, ses parties repliées sous le nombre qui les résume. Le retour du téléphone ramène à la liste | idem |
| Entre 761 et 1180 px | La fiche passe sous la liste ; choisir un client y défile | Absent de la planche |

## 22/12 — Lot 99, la Synthèse en une page

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Synthèse › Ton activité | Un graphe à deux réglages (chiffre d'affaires ou bénéfice, par mois ou cumulé), le tableau année par année, et cinq parties repliables dont le montant reste lisible : carnet, trésorerie, clients, plafond, prochaine déclaration | `synthese-une-page` (validée le 22/12) |
| Synthèse › Emprunter | Quatre onglets : Synthèse, Résultats, Projet, Situation. « Pour toi, ne s'exporte pas » à côté de ce que lira la banque | idem. Écarts voulus : le bouton du PDF est dans l'en-tête, sur chaque onglet, aussi au téléphone ; « Budget possible » passe dans le plan de financement |
| Dossier imprimé | Trois pages A4 en Calme, numérotées, « non certifié » en pied | idem |
| Téléphone | Un écran de haut ou presque : les parties sont repliées, une année à la fois dans les résultats, douze barres couchées au lieu de trente-trois debout | idem |
| Nombres de 2027 | 92 116 € au lieu de 92 990 € sur la planche : les congés suivent la règle décidée après elle, un douzième par mois | écart voulu |

## 23/12 — Lot 113, le relevé se rapproche seul

Pas de nouvelle planche : la planche `releve-par-rubrique.html`, corrigée d'après son essai.

| Écran | Livré | Écart |
|---|---|---|
| Ton relevé | Un bandeau dit combien de lignes se sont rapprochées, avec « Annuler » | « Enregistrer » disparaît : demandé le 23/12 |
| Une question | Catégories en pastilles, réponse principale pleine | La planche n'avait qu'« Autre dépense » |
| C'est quoi ? | Cinq groupes : une dépense, la facture sous la main, une dépense qui revient, un prélèvement, un virement ou autre chose | La planche listait des rubriques à plat |
| Achats sans catégorie, Pas sur ton relevé | Deux cartes sous « À vérifier », seulement quand il y en a | Absentes de la planche : à voir par le propriétaire |

## 23/12 — Lot 112, le relevé rangé par rubrique

Planche `releve-par-rubrique.html`, comparée en image, bureau et 390 px.

| Écran | Livré | Écart |
|---|---|---|
| Ton relevé, bureau et 390 px | Le mois à gauche, prévu et passé par rubrique ; « À vérifier » et « Enregistrer » à droite, en haut au téléphone | « Pas encore passé » reste sous le mois, replié : la planche ne disait pas où iraient les mois suivants |
| Une question | Une phrase, les réponses en pastilles | — |
| Changer de rubrique | Les rubriques avec leur couleur | — |
| Trésorerie, carte du compte | « À vérifier », puis « Enregistrer » | — |
| Pilote | « Payée d'après ton relevé » et « Marquer payée » | Demandé en validant la planche, dessiné d'après elle : à voir par le propriétaire |

## 23/12 — Lot 111, le rapprochement du relevé

Planche `rapprochement.html`, comparée en image, bureau et 390 px.

| Écran | Livré | Écart |
|---|---|---|
| Ton relevé, bureau et 390 px | Trois états, leur nombre sur le bouton ; la question en gras, le libellé de la banque dessous | Au téléphone les réponses viennent au toucher de la ligne, comme avant |
| Payé depuis ton autre compte | Virements d'un côté, prélèvements de l'autre, le reste et « Valider » dessous | — |
| C'est quoi ? | Sept réponses, une par cas, avec ce qu'elles comptent | « Une facture » et « Un remboursement, un apport » pour un crédit : la planche ne montrait qu'un débit |
| Une dépense qui revient | Rythme, montant TTC, prochaine fois, catégorie, TVA | « Fournisseur en » et « Le montant change » s'ajoutent : la TVA d'un éditeur étranger s'autoliquide |
| Trésorerie, carte du compte | Les mêmes trois états, trois lignes chacun ; « dont … sur ton autre compte » sous le solde | — |

## 23/12 — Lot 110, la page Missions

Planche `missions.html`, comparée en image, bureau et 390 px.

| Écran | Livré | Écart |
|---|---|---|
| Missions, bureau | Bandeau de quatre nombres ; « Douze mois », une ligne par mission ; la fiche à droite | L'ouvert sans jour est hachuré et non un filet : le filet se perdait à 1 440 px. « Terminées » se replie avec son montant, règle commune aux listes |
| Missions, 390 px | Deux nombres, la liste, la fiche au toucher ; « Liste / 12 mois » et « + » près du titre | — |
| Formulaire de mission | « Chez lui / Chez un autre client », un bloc repliable par client final, ses périodes, ses coordonnées | Les périodes finies se rangent sous « N périodes passées » : elles repoussaient sous l'écran celle qu'on vient changer |

## 23/12 — Lot 109, un état à la fois

Planche `listes-groupees.html`, proposition 2, comparée en image, bureau et
390 px, quatre thèmes.

| Écran | Livré | Écart |
|---|---|---|
| Factures | Un souci, tu attends le paiement, c'est réglé, brouillons, annulées ; la liste sort de la carte des chiffres | — |
| Comptes rendus | À envoyer, tu attends la validation, validés, en cours, à venir ; la liste suit le document qu'on marque envoyé | — |
| Achats | Il manque la pièce, pas encore notés, c'est en ordre, et les états plus rares | — |
| Trésorerie, la page et la fenêtre du relevé | À toi de dire, c'est rapproché | Sur la page, la liste n'a pas de second cadre : la carte la cadre déjà. « Tout le relevé » reste sous les deux états |
| Synthèse, « Ton activité » | Les sujets du détail en boutons, sans signe sauf un retard ou un dépassement ; au bureau, dans la colonne de droite | La planche ne la dessinait qu'en proposition 1 |
| Synthèse, « Emprunter » | « Avant d'envoyer » partout ; Projet et Situation au téléphone | « Mois par mois », seul pli de son onglet, reste un pli |
| Trésorerie au bureau, 1 280 px | Corrigé au passage : « URSSAF » passait sous son pourcentage à côté de l'anneau | — |

## 23/12 — Lot 108, à qui va le compte rendu

Planche `clients-et-comptes-rendus.html`, comparée en image, bureau et 390 px.

| Écran | Livré | Écart |
|---|---|---|
| Compte rendu, la liste | Une ligne par document, « N clients finaux réunis », « via X » ou « en direct » ; totaux en documents | Le dessin des groupes change dans le lot des listes groupées |
| Compte rendu, le document | « Pour » ouvre le choix ; une partie par client final, repliable | « Marquer comme envoyé » sur sa ligne au téléphone, à la place du bouton partagé avec « Imprimer » |
| « Pour qui ? » | Panneau au bureau, volet au téléphone ; interrupteur éteint cerné, et non plein : plein, il se lisait allumé en Nuit | voulu |
| Papier et PDF | Colonnes Semaine, Tâches, Télétrav., Sur site, Total ; un bandeau par client final | — |

## 23/12 — Lot 106, le client d'une nouvelle mission

Formulaire de mission : un champ « Pays de ce nouveau client » paraît sous
« Client » quand le nom n'est pas au carnet, et annonce la fiche. Page Clients :
le client d'une mission sans fiche prend la ligne « Pas de fiche » de la planche
`clients-liste-et-fiche`. Pas de nouveau dessin.

## 23/12 — Lot 103, le contrôle final

Des mots, pas de dessin : Synthèse › Ton activité dit « À toi sur ton compte »,
« Provisionné » et « Seuil de CA » ; la tuile « Carnet de commandes » de
Missions porte ses jours et ses euros, mission sans date de fin comprise.

## 23/12 — Lot 105, l'import du relevé au téléphone

« Importer un relevé » sur la rangée du titre de « Sur ton compte », à droite,
à la place prévue pour un lien de carte. Écart avec la planche
`tresorerie-ton-compte.html`, qui ne le montrait qu'au bureau. Le bureau ne
change pas. À 320 px, il passe sous le titre.

## 22/12 — Lot 100, l'accord des montants

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Analyse, pied de « Où vont tes X € encaissés » | L'écart d'un paiement déjà soldé se dit après le reste, au lieu d'y être compté | Écart avec `analyse-propositions.html`, qui dessinait un seul nombre |

## 22/12 — Pilote, deuxième dessin

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Pilote, bureau | Deux colonnes qui descendent chacune à son rythme : à gauche ce qui reste à te verser puis Ton compte, à droite À faire puis Cette semaine ; Ton année dessous | `pilote-v2-bureau-facture-recue.png` |
| Pilote › Encore à te verser | Le chiffre de tête est celui du bouton ; la part entière est sur la barre, en morceaux (déjà versé, avoir, dépenses, à laisser, ce qui reste) | idem ; écart voulu : « provisionné », le dessin écrivait « à garder », deuxième nom pour la même notion |
| Pilote, rien reçu dans le mois | La part du prochain paiement, « ≈ », et le reste du mois d'avant | `pilote-v2-bureau-facture-attendue.png` |
| Pilote › À faire | Trois groupes comptés, en retard, à faire, à trancher ; l'état en titre, le montant dans sa colonne, le verbe en texte ; plus de cadre gris | idem ; écart voulu : cinq questions au 15/12, le dessin en montrait quatre, pour compter comme la Trésorerie |
| Pilote, 390 px | Les retards dépliés, le reste en une ligne qui s'ouvre, puis Répondre | `pilote-v2-telephone.png` ; écarts voulus : « rien reçu en décembre » et la première question restent écrits |

Comparé fonction par fonction avec la page précédente avant de coder : rien ne part. Remis dans le dessin, qui les oubliait : relevé à mettre à jour, dépenses du mois et « à laisser », demi-journées, congés, fériés et lieu, montant prévu face au seuil, alertes d'année précédente, paiements en retard.
Captures relues, 1 440 et 390 px : facture reçue, facture attendue, compte trop bas, dépenses, rien du tout.

## 22/12 — Lot 102, Achats

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Achats, bureau et 390 px | Une carte à la place des tuiles, du registre et du rapprochement : les chiffres, la barre des postes, puis les achats par état, repliables, chacun avec son montant. S'ouvre sur l'année | `achats.html` (validée le 22/12) ; écarts : groupes « Sans date de paiement » et « À vérifier », lignes de TVA à autoliquider et de dépenses récurrentes, que la planche oubliait |
| Achats › une ligne | S'ouvre dessous : TVA, provenance, compte, ligne du relevé, gestes. « Tout le détail » ouvre la fiche d'avant | idem |
| Achats, poids des frais | Une ligne et sa jauge, sous la carte | idem |
| Achats, rappel d'archive | Une ligne au pied de la carte, sans cadre ambre | idem |
| Achats, saisie d'un repas | « TVA du ticket (€) » à la place du taux ; la catégorie passe avant le montant | Sans maquette : un champ remplacé, à la demande du 22/12 |

## 22/12 — Lot 101, la Trésorerie, « Ton compte »

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Trésorerie, bureau | Le mois choisi se lit à droite du graphe, en groupes repliables ; repères et réglages sur une rangée ; « À toi de dire » et « C'est rapproché » à côté de l'anneau | `tresorerie-ton-compte.html` (validée le 22/12) ; ajouts : « Ce qui sort » pour le mois en cours, la balance du mois, la part de chaque provision en % |
| Trésorerie, 390 px | « Aujourd'hui / Par mois » à côté du titre, une vue à la fois | idem |
| Trésorerie › Ton relevé | Une fenêtre au lieu de trois | idem ; ajout : « Noter un mouvement à la main » |

Captures Calme et Nuit, 1 440 et 390 px, relues.

## 22/12 — Lot 98, le Planning et le Compte rendu

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Activité › Planning, bureau | Cinq nombres en tête ; le calendrier à gauche, une barre continue par client, pleine quand c'est fait et hachurée quand ça vient ; à droite, les clients et ce qu'il reste pour boucler le mois. Choisir un jour remplace cette colonne par le panneau « Où, Quand, Quoi ». La page s'ouvre sur le mois | `planning.html`. Écarts voulus : « Revenir au rythme » s'écrit « Remettre comme prévu » ; la bascule Mois / Semaine reste près du titre |
| Activité › Planning, semaine | Une journée d'un seul tenant est un bloc ; une journée partagée se coupe en deux, le matin au-dessus. Le week-end libre se resserre | idem |
| Activité › Compte rendu | Les mois par état à gauche, le document à droite, à la place de la page à un bouton et de sa fenêtre | idem |
| Téléphone | Une vue à la fois ; les jours choisis ouvrent une feuille en bas, au-dessus de la barre de navigation | idem |

## 23/12 — Lot 104, hors taxes ou TTC

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Pilote, Analyse, Synthèse, Missions, Obligations, Simulateurs, Réglages, livre des recettes | « HT » ou « TTC » à côté du montant ; « Seuil de CA micro, 83 600 € HT » | sans changement de dessin |
| Analyse › Ce qu'il te reste | Une ligne quand de la TVA due est encore dans le chiffre d'affaires | à soumettre |
| Factures › Payer la TVA moi-même | Une question en tête quand la TVA de la facture est inconnue | à soumettre |

Captures Calme, 1 440 px et 390 px, relues.

## 23/12 — Lot 107, TVA due ou pas

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Factures, panneau « Payée sans TVA » | Les faits, puis la question et ses réponses ; il s'ouvrait sur « Payer la TVA moi-même » | `tva-due-ou-pas.html`, vues 1, 2, 4 et 7 |
| Réglages › TVA | « Tu la factures depuis » s'ouvre sur le cumul et les encaissements | vues 3 et 5. Écart voulu : l'option avant le seuil garde sa ligne juste dessous, elle n'est pas répétée |
| Pilote, Obligations | « 1 facture sans TVA, à vérifier » | vue 6 |

Relu en Calme, 1 440 px et 390 px, sur le jeu d'essai.

## 23/12 — Lot 114, des montants justes

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Synthèse › Emprunter, et son PDF | « Dépassement du plafond micro prévu en 2026 » | sans changement de dessin |
| Pilote, Trésorerie | Des montants, pas le dessin | sans changement de dessin |

## 23/12 — Lot 119, foyer par année, PER, doublons, intérêts

Planche `direction/per-foyer-doublons.html`, validée le 23/12. Relu à 390 et 1 280 px. Écarts : pas de bouton « Enregistrer », la saisie s'écrit à la frappe comme dans tout Réglages ; « Si tu verses » se modifie ; les intérêts se lisent au relevé du mois, pas dans Achats.

## 23/12 — Lot 118, des termes comptables

Planche `direction/termes-comptables.html`, validée le 23/12. Pilote, Trésorerie, Analyse et Synthèse relus à 390 et 1 440 px. Écarts voulus : la carte garde la date et le client sous le montant, plutôt que dans le titre, et l'anneau de la Trésorerie reste, la planche n'en dessinait que la liste.

## 23/12 — Lot 117, la tablette

Relu à 768, 900 et 1 024 px. Aucune forme nouvelle : chaque écran reprend celle du téléphone, déjà validée, là où celle du bureau ne tenait pas.

| Écran | Jusqu'à | Ce qui change à l'écran |
|---|---|---|
| Achats | 1 149 px | La liste au lieu du tableau |
| Factures | 960 px | Émise, attendue et payée sous le nom, libellés compris |
| Réglages | 960 px | La liste, puis la section seule |
| Analyse | 1 100 px | Un graphe par rangée |

## 23/12 — Lot 116, repérer une erreur d'impôt

Planche `direction/avis-d-impot.html`, validée le 23/12. Obligations › Revenus relu à 390 et 1 440 px. Écarts voulus : l'avis se compare dans le dossier « Revenus », pas sur une page à part ; aucun montant à côté de 1AJ, 1AP et 6NS, que FREEL ne connaît pas pour l'année déclarée ; « 1AP » ajoutée pour l'ARCE et les allocations.

## 23/12 — Lot 115, CFE estimée et jours effectifs

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Obligations › CFE | « Estimée pour » et le nom de la commune, à la place de l'avis de l'an passé quand il manque | sans changement de dessin |
| Missions, Synthèse | « congés retirés » après les jours du carnet | sans changement de dessin |

## 23/12 — Lot 120, la connexion

| Écran | Planche `connexion.html` | Livré |
|---|---|---|
| Accueil, 1440 px | Deux colonnes sur la page | Les mêmes, dans la fenêtre « Bienvenue dans Freel » qui existait |
| Accueil | « Utiliser mon propre projet Supabase » en bas | Dans Réglages › Compte seulement : un lien pour très peu de monde, hors du premier écran |
| Réglages › Compte, sans session | Même formulaire | Conforme |

## 24/12 — Lot 122, inviter et supprimer son compte

| Écran | Planche `invitations.html` | Livré |
|---|---|---|
| Invités | Champ, bouton vert, une ligne par adresse, « Copier le message » | Conforme ; + l'état « À confirmer », pour un compte créé dont le courriel n'est pas validé : « Invité » aurait menti, et « Retirer » n'aurait rien fermé |
| Adresse non invitée | Encart ambre dans le formulaire | Conforme ; la carte « Sans invitation » est celle, déjà là, de l'accueil |
| Supprimer mon compte | Archive, mot de passe, case, bouton rouge | Conforme |
| Après | Constats cochés, continuer ou effacer l'appareil | Conforme ; un constat sans réponse du serveur se dit, au lieu d'être coché |
| Ordinateur | Deux colonnes | Une colonne : le volet des Réglages est plus étroit que la planche |

## 23/12 — Lot 121, le démarrage guidé

| Écran | Planche `demarrage.html` | Livré |
|---|---|---|
| Entreprise, trouvée, société, régime, mission, année, foyer | Un écran par question, barre de progression au téléphone, étapes à gauche sur ordinateur | Conforme |
| Mission | Sans la question | + « Déjà facturé jusqu'à », seulement si la mission a commencé un mois passé : le Pilote réclamait des mois facturés ailleurs |
| Année | Les deux derniers trimestres, ou « Aucune » | + « Avant », pour qui a du retard ; + « Ajouter 2025 » sous les totaux par mois |
| Foyer | Parts, imposition, autres revenus | + « PER, pension, réduction ou crédit d'impôt : rien de tout ça / oui » : sans réponse, l'impôt ne se calcule pas, et l'étape finissait sur « à compléter » |
| Régime | Des réponses déjà choisies | Rien de choisi d'avance pour qui commence : une réponse par défaut fixerait des montants |
| Pilote | « Remplir » en face de chaque question ; « S'affiche dès que… » à la place d'un zéro | Conforme ; « Ton année » attend avec le compte |

## 23/12 — Lot 123, prévu et payé

| Écran | Planche `ecarts-de-paiement.html` | Livré |
|---|---|---|
| Pilote | « Erreurs probables » en tête, deux lignes par alerte | Conforme |
| Prévu et payé, URSSAF et impôt | Courbes en escalier, repères numérotés, tableau, explication et geste | Conforme ; la pastille « aujourd'hui » porte la date, et « juillet, 774 € de trop » ne s'écrit que s'il ne recouvre ni une courbe ni un autre repère |
| Téléphone | Liste des mois, détail au toucher | Conforme ; l'écart du jour ne s'écrit pas sur la courbe, le grand chiffre le dit |
| Analyse, « Impôts et cotisations » | « Voir les courbes » | Conforme |

## 24/12 — Lot 124, Factures à l'encaissement

| Écran | Planche `factures-encaisse.html` | Livré |
|---|---|---|
| Factures, bureau et téléphone | Encaissé, à encaisser, payé en ; « C'est réglé » commence par la date de paiement | Conforme. L'aide « i » suit le titre : à côté de « Encaissé en 2026 », elle le coupait en deux à 390 px |
| Dates d'une autre année | « 31 déc. 2025 » à l'émission | L'année s'écrit sur la date qui n'est pas celle du mois de la rangée : « déc. 2025 », payée « 30 janv. 2026 » |
| Cartes | Les états dans la même carte que les nombres | La disposition en ligne, inchangée depuis le lot 109 |

## 26/12 — Lot 126, le solde calé sur le relevé

| Écran | Planche `solde-cale-sur-le-releve.html` | Livré |
|---|---|---|
| Trésorerie, « Sur ton compte » | La vérification sous le montant, en trois états | Conforme. « Reçu, à confirmer » s'ajoute aux parts quand une rentrée attend une réponse |
| « Compare avec ta banque » | Question, égal, écart | Conforme, au bureau et à 390 px |
| Écarts de provisions | Dépliés par charge | Conforme ; du plus gros au plus petit |
| Pilote | Hors planche | La carte la plus courte ne s'étire plus que de 56 px, les noms des parts ne se chevauchent plus |

## 28/12 — Lot 139, l'Analyse après les retours

Planche `direction/analyse-retours-28-decembre.html`, validée le 28/12.

| Élément | Écart avec la planche |
|---|---|
| Graphe du versable, trois cartes, volets | Conforme ; au téléphone, les titres des moyennes passent sur deux lignes |
| Anneau éclaté | Conforme ; au-delà de six clients, la liste en montre cinq et « Voir les autres » |
| Jours d'un client | Ceux que son montant paie : la planche écrivait les jours posés, 183 pour 146 facturés |
| Repères de droite | Conforme ; la précision passe sous la valeur quand la colonne est étroite |

## 28/12 — Lot 134, un seul chiffre d'affaires

| Écran | Ce qui change | Conformité |
|---|---|---|
| Analyse, « Ce qui entre et ce qui sort » | « en k€ TTC », « Entré, TTC » et une ligne dessous | Libellés seuls, relus au bureau et à 390 px |
| Simulateurs | La précision sous le chiffre d'affaires | Libellés seuls, relus au bureau et à 390 px |
| Pilote, Synthèse | « projetés au 31 décembre » | Libellés seuls |

## 28/12 — Lot 128, la commune de la CFE

| Écran | Ce qui change à l'écran | Maquette |
|---|---|---|
| Simulateurs › CFE | Une ligne « Commune du siège » en tête, sous laquelle un lien mène à l'adresse ; base et taux ne répètent plus son nom | Demande du 28/12, soumise sur capture |

## 28/12 — Lot 129, voir le mot de passe

Un œil de 44 px dans le champ, à droite, repris de celui qui masque les montants. La planche `connexion.html` ne le montre pas : ajout demandé par le propriétaire après sa validation.

## 28/12 — Lot 136, Achats par catégorie

Planche `direction/achats-categories.html`, validée le 28/12. Relu à 390, 1 024 et 1 440 px, en Calme et en Nuit.

| Écran | Ce qui change | Écart avec la planche |
|---|---|---|
| Achats, en-tête | Cinq chiffres, deux graphes, à la place de la barre par poste | Aucun |
| « À ranger » | Les états d'avant, avec la catégorie sur la ligne | Le compte et la TVA restent en colonnes : la planche les avait oubliés |
| « Par catégorie » | La raison du classement, la pièce, le choix sur la ligne | « Billet de transport » au lieu de « Transport » |
| « Ce qui revient » | Rythme, prochaine date, prix, coût par an | Une dépense suivie s'ouvre pour être modifiée ; les autres se disent « repérée dans tes achats » |
| Couleurs | `--achat-revient`, `--achat-ponctuel`, choisies par thème et contrôlées pour les daltonismes | Relevé de Trésorerie : ses couleurs de rubriques n'ont pas changé |

## 28/12 — Lot 135, le thème dans la barre du haut

| Écran | Ce qui change | Conforme à |
|---|---|---|
| Barre du haut | Un bouton de thème, à droite de « Masquer les montants » ; au téléphone, entre la synchronisation et « + Nouveau » | `theme-et-classement.html`, 1 |
| Réglages › Trésorerie | Deux lignes au lieu d'une : « Dépenses qui reviennent », « Ce que FREEL classe tout seul » | `theme-et-classement.html`, 2 |

## 28/12 — Lot 130, payée en avance ou en retard

| Écran | Planche `factures-ponctualite.html` | Livré |
|---|---|---|
| Factures, « C'est réglé », bureau | Statut coloré sous la date de paiement, compte en tête | Conforme |
| Factures, « C'est réglé », téléphone | Statut dans la ligne d'état | Conforme. Une ligne trop longue se coupe avant « 33 jours en avance », jamais au milieu |
| Factures, « Tu attends le paiement » | « dans 17 jours » en ambre | Conforme |
| Tablette, 820 et 1024 px | Hors planche | La colonne « Payée » s'élargit pour tenir le statut sur une ligne |

## 28/12 — Lot 141, Clients ouvre sur l'année

| Écran | Planche `clients-annee.html` | Livré |
|---|---|---|
| Clients, bureau | Total sélectionné à gauche, année à droite | Conforme. Le choix « Client final / Client facturé » passe sous le titre : à 1440 px il ne tenait pas à côté du « i » |
| Clients, téléphone | Une carte par sujet, paiements repliés | Conforme à 390 px ; à 360 px l'anneau passe au-dessus de sa liste |
| Fiche d'une agence | Anneau « Ses clients finaux » | Conforme ; absent quand elle n'en a qu'un |
| Tablette, 820 et 1024 px | Hors planche | L'année sous la liste |

## 28/12 — Lot 140, les missions par année

| Écran | Planche `missions-par-annee.html` | Livré |
|---|---|---|
| Missions, bureau et 390 px | L'année, le calcul sous les mois, la fiche datée | Conforme. « Congés à prendre » s'écrit « Congés à poser » : ceux déjà posés sont à prendre aussi, et déjà hors du planning |
| Mission sans date de fin | Hors planche | « Pas comptés » s'ajoute au calcul quand des jours sont posés au-delà de douze mois |

## 28/12 — Lot 137, le mode démo et le premier envoi

Planche `premier-envoi.html`. Écarts :

| Écran | Écart | Pourquoi |
|---|---|---|
| Accueil, ordinateur | La connexion reste à gauche, la démo à droite | L'ordre du lot 120 ; au téléphone, l'ordre est celui de la planche |
| Bandeau de la démo, ordinateur | Le bouton est sur la ligne du texte | La planche ne montre que le téléphone |
| Fenêtre, ordinateur | Une croix en plus des boutons | Celle de toutes les fenêtres de FREEL |
| Un autre appareil a écrit entre-temps | Un état que la planche ne montre pas | « Rien n'a été remplacé », et l'écran du compte fait choisir |

## 28/12 — Lot 142, la démo en chiffres ronds

Aucun écran redessiné : contrôlé sur le Pilote, le Planning, l'Analyse, Factures, Trésorerie et Obligations avec le nouveau dossier.

## 28/12 — Lot 138, le mois en cascade

| Écran | Planche `tresorerie-mois-en-cascade.cjs` | Livré |
|---|---|---|
| Trésorerie, volet du mois | Rentrées, sorties, balance, provisions, trésorerie nette ; détail au toucher | Conforme. « À confirmer » s'ajoute avant la trésorerie nette quand une rentrée attend une réponse ; le premier mois suivi commence par « Solde de départ » |
| Barre du mois choisi | Élargie, un montant par provision, en k€ | Conforme. Une part trop basse ne porte pas son montant : il se lit sous le graphe, à l'euro |
| Téléphone | Une ligne par mouvement, « TTC » seul | Conforme, à 390 et 360 px |
| Étiquette sous le graphe | « nette » | « trésorerie nette » recouvrait janvier ; la légende garde le nom entier |
