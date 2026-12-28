# Direction visuelle — « Calme, graphiques retravaillés »

**Retenue par le propriétaire le 13 novembre 2026** (décision 20), après deux
propositions écartées : « Registre » (propre mais terne) et quatre styles
nouveaux (il préférait ses propres couleurs).

Ce document et les maquettes de `docs/design/direction/` sont **la référence de
style**. Le handoff (`docs/design/captures/`) ne l'est plus : il reste la
mémoire de l'ancien dessin. L'organisation des écrans, elle, vient de
`AUDIT-PRODUIT-ET-INTERFACE.md` (§8) et des mêmes maquettes.

## Ce qui a été demandé, mot pour mot

- « J'aime les modes que j'avais déjà mis sur l'ancienne appli et mon préféré
  était le thème calme. »
- « Le style de tes graphes, des gros blocs et tout, ne faisait pas très front
  end incroyable. »

Donc : **les couleurs ne changent pas, le dessin change.**

## Les maquettes

| Fichier | Écran | Captures versionnées |
|---|---|---|
| `direction/planche.html` | Pilote — planche de référence : tous les types de composants y figurent | `planche-calme.png`, `planche-nuit.png` |
| `direction/tresorerie.html` | Trésorerie, remplacée par la suivante (lot 90) | `tresorerie-calme.png` |
| `direction/tresorerie-ton-compte.html` | Trésorerie, bureau, 390 px et fenêtre du relevé, **validée par le propriétaire le 22/12, codée au lot 101**. Remplace le dessin de `tresorerie-versement.html`, dont les nombres et les questions restent. Au bureau, le compte et ses questions sur une rangée, puis le graphe avec le détail du mois choisi à sa droite, sans cadre ; seul le mois choisi porte les couleurs de l'anneau. Les groupes se replient et gardent leur montant. Au téléphone, « Aujourd'hui / Par mois » à côté du titre. Le relevé tient dans une fenêtre : importer, « À toi de dire », « C'est rapproché », « Tes comptes » | `tresorerie-ton-compte-calme.png` |
| `direction/tresorerie-mois-en-cascade.cjs` | Trésorerie, « Mois par mois », bureau et 390 px : les mouvements du mois en cascade jusqu'à la trésorerie nette, chaque ligne ouvrant son détail, et la barre choisie qui porte le montant de chaque provision. **Demandée et commentée par le propriétaire le 28/12, codée au lot 138**. Remplace le volet de droite de `tresorerie-ton-compte.html`. Le script dessine sur la page réelle d'avant le lot | — |
| `direction/tresorerie-versement.html` | Trésorerie, bureau et 390 px, **validée le 22/12, codée au lot 90, redessinée au lot 101** : le solde de la banque et son anneau (à toi, impôt, URSSAF, TVA, CFE) dont chaque ligne ouvre sa composition, le déjà payé en ✓, les questions du rapprochement auxquelles on répond sur place et les lignes déjà rapprochées (« Tu peux te verser », le disponible et le dû sont au Pilote ; les échéances, dans Obligations). Le graphe montre ce qu’il y a sur le compte à la fin de chaque mois, depuis zéro : ce qui est « à toi » (le bénéfice net accumulé, même nom que dans l’anneau) en bas, les provisions au-dessus, le réel en plein et le prévu en hachuré. Le versement n’est qu’un « minimum souhaité » qu’on change sous le graphe ; le net du mois et le net moyen restent à l’Analyse. Au survol, au toucher ou aux flèches, chaque partie de barre donne sous le graphe sa valeur et sa composition en barres (à toi : déjà là, bénéfice net, versé ; provisions : impôt, URSSAF, TVA, CFE). Au téléphone, une seule carte porte le graphe en petit et l’ouvre. La trésorerie de sécurité est un trait pointillé, réglable sous le graphe (le même fait que Réglages › Réserve) ; un mois à venir où « à toi » passe dessous est en ambre. Un rond marque le point le plus bas d’ici un an, jour par jour au clic. « ▲ en retard » s’écrit sur la part de l’anneau concernée. Le solde et l’anneau sont à l’instant t ; tout le reste s’inscrit dans une année qu’on choisit, ‹ 2026 › (propriétaire, 22/12). Demandé par lui le 22/12 : le graphe part des missions renseignées, dites en une ligne sous le graphe et repliées derrière « Et si ? » (à décocher, à raccourcir, un prospect à compter ou non) ; le dernier mois positif est encadré et donne le temps qui reste pour retrouver une mission. Remplace la courbe du disponible, le graphe des flux et le flux du mois (au clic sur un mois) ; le seuil de CA reste au Pilote et à l’Analyse | `tresorerie-versement-calme.png` |
| `direction/obligations.html` | Obligations | `obligations-calme.png` |
| `direction/obligations-telephone.html` | Obligations à 390 px, un dossier en volet, une pièce modifiée (validée le 17/11, ses écarts appliqués au bureau) | `obligations-telephone-calme.png` |
| `direction/obligations-a-faire.html` | Obligations, première version du 22/12, **remplacée le même jour par `obligations-trois-vues.html`** : ce qui est à faire par urgence et son dossier en trois pas, le calendrier d’une année (un mois par colonne, le prévu en tirets), les pièces et les registres au clic ; au bureau et à 390 px, où un bouton « À faire / Calendrier » ne montre qu’une vue à la fois. **Validée par le propriétaire le 22/12**, à cette condition. Un paiement URSSAF y demande toujours son trimestre | `obligations-a-faire-calme.png` |
| `direction/obligations-trois-vues.html` | Obligations, bureau et 390 px, trois vues, une à la fois : ce qui est à faire et son dossier, la roadmap (un organisme par ligne, le temps de gauche à droite), les documents. **Validée par le propriétaire le 22/12, codée au lot 93** (décision 49) | `obligations-trois-vues-calme.png` |
| `direction/achats.html` | Achats, bureau et 390 px : une carte (dépensé, TVA récupérée, sans pièce, barre par poste), puis les achats par état, repliables avec leur montant, le détail sous la ligne ; le poids des frais dessous. **Validée par le propriétaire le 22/12, codée au lot 102** (décision 55). L’écran porte en plus ce que la planche oubliait : achats sans date, à vérifier sur le relevé, TVA à autoliquider, dépenses récurrentes. Remplace `achats-poids-frais.html` pour l’allure | `achats-calme.png` |
| `direction/activite.html` | Activité — missions et carnet, **remplacée par `missions.html`** | `activite-calme.png` |
| `direction/missions.html` | Activité › Missions, bureau et 390 px : quatre nombres, les douze mois avec une ligne par mission, la fiche à côté ; au téléphone la liste, la fiche au toucher, les douze mois, et les périodes du formulaire. **Validée par le propriétaire le 23/12, codée au lot 110** (décision 62) | `missions-calme.png` |
| `direction/missions-par-annee.html` | Activité › Missions, bureau et 390 px : une année civile à la fois, le calcul du planning aux jours à produire, la fiche avec sa période et ses congés retirés. **Validée par le propriétaire le 28/12, codée au lot 140** (décision 87) ; remplace les douze mois et la fiche de `missions.html`, dont le reste fait foi | `missions-par-annee-calme.png` |
| `direction/planning.html` | Activité › Planning et Compte rendu, au bureau et à 390 px : le mois, les jours choisis, deux clients le même jour, la semaine, la liste des comptes rendus et le document. **Validée le 22/12**, codée au lot 98 | `planning-calme.png` |
| `direction/listes-groupees.html` | Toute liste rangée par état (Factures, Comptes rendus, Achats, relevé, Synthèse) : l’ancien dessin et trois propositions, au bureau et à 390 px. **La 2, « un état à la fois », retenue le 23/12**, codée au lot 109 (décision 61). Elle remplace les parties repliables de `factures-parties.html`, `achats.html`, `tresorerie-ton-compte.html`, `synthese-une-page.html` et `planning.html` | `listes-groupees-calme.png` |
| `direction/rapprochement.html` | Le relevé bancaire : trois états (« À toi de dire », « Pas encore passé », « C’est rapproché »), une question en clair par ligne, deux virements pour trois prélèvements, « C’est quoi ? » et la dépense qui revient, au bureau et à 390 px. **Validée par le propriétaire le 23/12, codée au lot 111** (décision 63). Elle remplace `mouvements.html` pour les mots des réponses | `rapprochement-calme.png` |
| `direction/releve-par-rubrique.html` | Le relevé bancaire, un mois à la fois : prévu et passé par rubrique, les seuls doutes « À vérifier », un « Enregistrer » pour tout, au bureau et à 390 px. **Validée par le propriétaire le 23/12, codée au lot 112** (décision 64). Elle remplace les trois états de `rapprochement.html`, dont restent la dépense qui revient et le paiement depuis l’autre compte | `releve-par-rubrique-calme.png` |
| `direction/avis-d-impot.html` | Repérer une erreur d'impôt, à 390 px : les cases à remplir et à laisser vides, l'avis comparé au calcul de FREEL, le prélèvement anormal au relevé. **Validée par le propriétaire le 23/12, codée au lot 116** (décision 68) | `avis-d-impot-calme.png` |
| `direction/termes-comptables.html` | Les noms de l'argent, à 390 px : « bénéfice après impôt » d'une facture en tête du Pilote, avec « reste à te verser » dessous, « trésorerie nette » au compte, « versé sur ton compte perso ». **Validée par le propriétaire le 23/12, codée au lot 118** (décision 69). Elle remplace « à toi » dans toutes les planches plus anciennes | `termes-comptables-calme.png` |
| `direction/per-foyer-doublons.html` | Le plafond du PER et ce qui se perd au 31 décembre, le foyer d'une année, les dépenses en double, les intérêts du compte, à 390 px. Validée le 23/12, codée au lot 119 |
| `direction/pilote-telephone.html` | Pilote à 390 px | `pilote-telephone-calme.png` |
| `direction/pilote-un-montant.html` | Pilote, bureau et 390 px, un seul montant à te verser : ta part sur la facture reçue (décision 41), l’impôt pris au simulateur comme dans l’Analyse, le détail au clic. **Validée par le propriétaire le 22/12** (« ok je valide en l'etat »), codée le même jour (décision 43). Remplace `pilote-telephone.html` et la page du lot 74. Au téléphone, la Synthèse passe dans « Ton année » | `pilote-un-montant-calme.png` |
| `direction/pilote-releve-a-trancher.html` | Pilote › À faire, un groupe « Ton relevé » pour les lignes à trancher (demande du 22/12) ; on répond dans la Trésorerie. **Validée par le propriétaire le 22/12**, codée au lot 88 | `pilote-releve-a-trancher-calme.png` |
| `direction/reglages.html` | Réglages, bureau et 390 px, **validée par le propriétaire le 22/12, codée au lot 97** : dix sections, chaque réglage se lit sur une ligne et s'ouvre au toucher, « À régler » en tête, la synchronisation en cinq états | `reglages-calme.png` |
| `direction/theme-et-classement.html` | Barre du haut et Réglages › Trésorerie, bureau et 390 px, **validée par le propriétaire le 28/12, codée au lot 135** : le thème se change depuis la barre du haut ; « Règles de classement » devient « Ce que FREEL classe tout seul » | `theme-et-classement-calme.png` |
| `direction/pilote-v2.cjs` | Pilote, bureau et 390 px, deuxième dessin : ce qui reste à te verser en tête et la barre qui dit où est passé le reste, « À faire » en trois groupes, deux colonnes indépendantes. **Validé par le propriétaire le 22/12** (« ok pour tout, tu peux tout coder »), codé le même jour. Remplace `pilote-un-montant.html` et `pilote-releve-a-trancher.html`. Le script dessine sur la page réelle | `pilote-v2-bureau-facture-recue.png`, `pilote-v2-bureau-facture-attendue.png`, `pilote-v2-telephone.png` |
| `direction/ecarts-de-paiement.html` | L'alerte « Erreurs probables » du Pilote et la page « Prévu et payé », URSSAF et impôt, au bureau et à 390 px, avec tous les cas. **Validée par le propriétaire le 23/12, codée au lot 123** (décision 74) | `ecarts-de-paiement-calme.png` |
| `direction/connexion.html` | L'ouverture sur un navigateur neuf et Réglages › Compte sans session : courriel et mot de passe, sans adresse ni clé. **Validée le 23/12**, codée au lot 120 (décision 71) | `connexion-calme.png` |
| `direction/demarrage.html` | Le démarrage guidé d'un compte neuf : cinq étapes, le refus d'une société, ce qui reste sur le Pilote, l'ordinateur. **Validée le 23/12**, codée au lot 121 (décision 72 ; écarts dans `AUDIT-REDESIGN-V1.11.md`) | `demarrage-calme.png` |
| `direction/invitations.html` | Inviter un ami, l'adresse non invitée, supprimer son compte et l'écran d'après. **Validée le 24/12**, codée au lot 122 (décision 73 ; écarts dans `AUDIT-REDESIGN-V1.11.md`) | `invitations-calme.png` |
| `direction/premier-envoi.html` | Le mode démo à côté de la connexion, sa sortie, et la fenêtre qui propose le premier envoi sur un compte vide, au téléphone et à l'ordinateur. **Validée le 28/12**, codée au lot 137 (décision 86 ; écarts dans `AUDIT-REDESIGN-V1.11.md`) | `premier-envoi-calme.png` |
| `direction/factures-encaisse.html` | Factures à l'encaissement : trois nombres (encaissé, à encaisser, payé en), les états en boutons, une année passée, une facture payée sans date d'émission. **Validée le 24/12**, codée au lot 124 (décision 75) ; remplace les indicateurs de `factures-parties.html` | `factures-encaisse-calme.png` |
| `direction/factures-ponctualite.html` | Factures, chaque paiement en avance, le jour prévu ou en retard : le statut sous la date, le compte en tête de « C'est réglé », au bureau et à 390 px. **Validée le 28/12**, codée au lot 130 (décision 77) ; complète `factures-encaisse.html` | `factures-ponctualite-calme.png` |
| `direction/clients-annee.html` | Clients : l'année de tous les clients à l'ouverture, l'anneau par client final, et le même sur la fiche d'une agence. **Validée le 28/12**, codée au lot 141 (décision 88) | `clients-annee-calme.png` |
| `direction/solde-cale-sur-le-releve.html` | Trésorerie, le solde calé sur le relevé : la vérification contre la banque en trois états, un écart et ses deux gestes, les écarts de provisions par charge. **Validée le 26/12**, codée au lot 126 |
| `direction/compte.html` | Réglages › Compte & synchronisation : le parcours de première connexion en cinq étapes vérifiées, puis l'état d'un compte relié — fusionnée par le propriétaire le 22/11, codée le 22/11 (écarts dans `AUDIT-REDESIGN-V1.11.md`) | `compte-calme.png` |
| `direction/analyse.html` | Activité › Analyse, « Ce que tu gagnes vraiment » (lot 50), **version 2, validée le 29/11 (PR #376) et codée le même jour** (écarts dans `AUDIT-REDESIGN-V1.11.md`) : refaite le 29/11 d'après les réponses du propriétaire à la première (décision 27), l'allure gardée. Le bénéfice net après impôt de l'année et son projeté au 31 décembre, la répartition de l'encaissé en % et en €, chaque part ouvrant son détail (volet au bureau, panneau à 390 px : cotisations au taux légal de chaque mois, dépenses par poste) ; réalisé et encaissé mois par mois ; plafond de la micro-entreprise, état d'alerte en pied ; une journée facturée par mission ; ce qu'il te faut au taux des mois à venir ; ce qu'on te doit, l'an passé, clients et missions. Plus de « net de poche » ni de tarif effectif. Nombres des calculs existants sur la démonstration, ceux d'une règle nouvelle composés à la main (pied) | `analyse-calme.png` |
| `direction/analyse-trois-sections.html` | Activité › Analyse en trois onglets — « Ce qu’il te reste », « Ce que tu te verses », « Tes journées » —, au bureau et à 390 px, le détail au clic. **Validée par le propriétaire le 22/12** ; le versable y suit l’impôt du simulateur, réparti sur l’encaissé, comme le bénéfice. Répondu le 21/12 : l’encaissé en anneau (règle « Anneau » plus bas), trois onglets et non une page, la balance du mois en courbe sur les entrées et sorties, « moyenne versable » et « moyenne versée par mois » (dépenses retirées ; le glossaire et le contrôle de lexique, qui refusent « versable », sont à réviser avec le code), le versé en rémunération en surbrillance dans l’anneau, les montants de chaque mois écrits en k€ sur les graphes, la balance toujours chiffrée sous son mois (vert, ou rouge avec son signe) et cumulable depuis janvier ; le chiffre d’affaires encaissé toujours affiché, le réalisé en option, les deux cumulables ; l’anneau titré « Chiffre d’affaires encaissé », montant et dates ; « CA cible et TJM plancher » devient « Jours à travailler par mois », pour l’objectif net, arrondi au jour entier au-dessus. La période passe dans un menu, une pastille marque l’onglet où quelque chose attend. Le deuxième onglet suit la planche des mouvements (décision 41) : il se code après elle | `analyse-trois-sections-calme.png` |
| `direction/simulateurs-un-a-la-fois.html` | Simulateurs, bureau et 390 px : un bouton par simulateur, un seul affiché ; l’impôt prérempli d’après la prévision, puis les tranches et la somme finale ; le versement libératoire répond oui ou non. **Validée par le propriétaire le 22/12**, codée au lot 94 (écarts dans `AUDIT-REDESIGN-V1.11.md`) | `simulateurs-un-a-la-fois-calme.png` |
| `direction/analyse-prevu-paye.html` | Activité › Analyse, « Ce qu’il te reste » : la carte « Impôts et cotisations », prévu, payé et ce qui cloche, au bureau et à 390 px. **Validée le 22/12**, codée au lot 91 | — |
| `direction/analyse-prevu-encaisse.html` | Activité › Analyse, « Tes journées » : le prévu en face de l’encaissé, et les causes de l’écart. Remplacée le 22/12 par la suivante | — |
| `direction/analyse-propositions.html` | Activité › Analyse, les trois onglets refaits, au bureau et à 390 px : une seule liste des parts avec leur payé, le détail du mois sous le graphe des flux, le prévu en face de l’encaissé et ses causes. **Validée le 22/12**, à condition de retirer du prévu un nombre de congés par an ; codée au lot 92. Remplace `analyse-trois-sections.html`, `analyse-prevu-paye.html` et `analyse-prevu-encaisse.html` | — |
| `direction/analyse-retours-28-decembre.html` | Activité › Analyse, retours du 28/12, au bureau et à 390 px : les moyennes versable et versée en travers du graphe, trois cartes à toucher sous les graphes, « À encaisser » facture par facture, « D’où vient le prévu », le CA de chaque client en anneau éclaté, une colonne de droite à sa hauteur. **Validée par le propriétaire le 28/12**, codée au lot 139 (décision 81) | — |
| `direction/analyse-prevu-encaisse.html` | Activité › Analyse, « Tes journées » : le prévu en face de l’encaissé, et les causes de l’écart. **Soumise le 22/12, pas encore validée** | — |
| (images de la planche, hors dépôt) | Factures › Clients : la liste et la fiche, au bureau et à 390 px. **Validée le 22/12**, codée au lot 96 ; `node scripts/capturer-app.mjs --ecran=factures-clients` la rend | — |
| `direction/synthese-une-page.html` | Synthèse en deux vues, « Ton activité » et « Emprunter » (quatre onglets, téléphone, PDF de trois pages) ; se clique. **Validée le 22/12**, codée au lot 99. Remplace `synthese.html`. Le projet d'emprunt est inventé | `synthese-une-page-calme.png` |
| `direction/achats-categories.html` | Achats par catégorie et par récurrence, bureau (trois vues) et 390 px (quatre) : cinq chiffres, les mois empilés (ce qui revient, ce qui est ponctuel) et leur moyenne, une barre par catégorie, puis « À ranger », « Par catégorie », « Ce qui revient ». **Validée par le propriétaire le 28/12 (« Nickel »), codée au lot 136** (décision 82). L’écran porte en plus : le compte et la TVA de chaque achat dans « À ranger », la question « un billet ? », la TVA récupérée d’une catégorie. « Transport » y reste « Billet de transport », distinct de « Péage et parking » : leur TVA ne suit pas la même règle. Remplace `achats.html` pour le haut de la page | `achats-categories-calme.png` |

Chaque maquette s'ouvre seule dans un navigateur ; `?mode=nuit` (ou `sombre`,
`clair`) change de thème. `direction/calme.css` **fait foi pour les mesures** :
ce document dit les règles, la feuille dit les pixels.

```
cd app && node scripts/capturer-direction.mjs              # calme, + planche en nuit
cd app && node scripts/capturer-direction.mjs --mode=tous  # les quatre thèmes
```

Données fictives (Camille Demo), horloge au 10 juin 2026.

## Cinq règles

1. **Tes thèmes, tels quels.** Calme, Nuit, Sombre, Clair : fonds, textes,
   verts, ambres, rayons, ombres et dégradés de carte sont ceux de
   `app/src/styles/tokens.css`. Rien ne s'invente ; un besoin nouveau devient
   un jeton, dans les quatre thèmes à la fois.
2. **Un chiffre par écran.** Chaque écran répond d'abord à une question par un
   nombre — 64 px sur le Pilote — et tout le reste l'explique.
3. **Des traits, pas des blocs.** Une donnée se dessine avec le moins d'encre
   possible : barre de 12 à 14 px à bouts ronds, courbe de 3 px, anneau de 8 px.
   Aucun aplat de couleur plus grand qu'une pastille.
4. **La couleur veut dire quelque chose.** Vert : ce qui te reste. Ambre : à surveiller.
   Rouge : en retard. Les quatre charges ont chacune la leur. Un état ne se lit
   jamais par la couleur seule : toujours un signe et un mot (● Encaissée,
   ▲ En retard, ◇ À émettre, → Envoyée).
5. **Les chiffres s'alignent.** Tout montant est en JetBrains Mono, chiffres
   tabulaires, espace insécable avant « € ».

## Jetons ajoutés aux thèmes

Les quatre couleurs de charges d'origine se confondaient pour un lecteur
daltonien (TVA et impôt surtout). Celles-ci passent le validateur de palette
sur la surface de chaque thème, **dans cet ordre d'empilement** : impôt,
URSSAF, TVA, CFE. Changer l'ordre ou une teinte demande de relancer le
validateur.

| Jeton | Calme, Clair | Nuit, Sombre |
|---|---|---|
| `--c-impot` | `#7a58a8` | `#9085e9` |
| `--c-urssaf` | `#b9862b` | `#c98500` |
| `--c-tva` | `#2f7fb0` | `#3987e5` |
| `--c-cfe` | `#bb5870` | `#d55181` |

S'y ajoutent, par thème et dans `calme.css` : `--bar-soft` (la série en
retrait d'une paire de barres), `--chip-ok` et `--chip-warn` (texte des
pastilles), `--k1` à `--k3` et leur texte (clients du planning).

Le 28/11, dans `tokens.css` seulement (aucune maquette ne dessine le
planning) : `--ferie` et `--ferie-t`, la case d'un jour férié et son texte —
une ardoise, ni un client ni l'ambre du congé. La paire passe 4,5:1 dans les
quatre thèmes (`verifier:contraste`). À soumettre au propriétaire sur capture.

Le 23/12, pour les rubriques du relevé (lot 112), dans `tokens.css` seulement :
`--c-revient` (dépenses qui reviennent) et `--c-depense` (autres dépenses). Les
autres rubriques reprennent la couleur de leur charge : l'URSSAF a la même teinte
au relevé et dans l'anneau de la Trésorerie.

## Composants

| Composant | Règle |
|---|---|
| Carte | Dégradé `--card-a` → `--card-b`, filet `--line`, rayon `--r`, ombre `--sh-2`, marge intérieure 22 × 24 px. Titre 16,5 px, graisse 650 |
| Chiffre héros | 76 px, vert, graisse 700 ; le « € » plus petit, à la même ligne de base |
| Tuile d'indicateur | Étiquette en capitales Mono 12 px ; valeur Mono 30 px ; une ligne d'explication ; **une courbe de tendance** à droite, sans axe, point final marqué |
| Répartition | Barre de 12 px en segments à bouts ronds séparés de 3 px ; légende dessous, pastille + libellé + montant |
| Pastille d'état | Signe + mot, fond teinté, hauteur 26 px |
| Liste, tableau | Lignes d’environ 58 px, séparées d'un filet ; initiales du client dans un rond teinté ; montant aligné à droite |
| Bouton | Hauteur 46 px, pilule ; le vert plein est réservé à **une** action par écran |
| Commande de période | Un seul segment par écran, dans l'en-tête de la carte qu'il gouverne |

## Graphiques

| Graphique | Règle |
|---|---|
| Courbe | Lissage **monotone** : la courbe ne dépasse jamais ses points, sinon elle invente un pic ou un creux. Constaté : trait plein 3 px. Prévu : pointillé rond 2,5 px. Dégradé dessous, plus léger pour le prévu |
| Repères | « aujourd'hui » : filet vertical et pastille sombre. Seuils (réserve, objectif) : pointillé de leur couleur, libellé posé sur le trait, jamais en légende à part |
| Annotations | Deux points au plus sont nommés sur une courbe : le pic et le creux, par une petite carte ou un libellé. Le reste se lit au survol |
| Axes | Trois graduations, pointillées, en Mono 12 px ; un seul axe vertical, toujours ; les mois en toutes lettres abrégées, le mois courant en gras |
| Barres | 14 px, bouts ronds, par paires (en retrait / pleine) ; le mois courant sur un fond teinté avec sa valeur ; l'objectif en trait pointillé libellé |
| Anneau | Une seule valeur, un seul arc de 8 px, le pourcentage au centre. **Ou les parts d’un tout** (règle E12 révisée, propriétaire, 21/12/2026) : trois à cinq parts, toutes connues et positives, qui font exactement le tout ; arcs de 14 px séparés de 3 px, la part qui compte au centre, les montants en liste à côté ; un seul par écran. Une part, et une seule, peut porter un « dont » en surbrillance : même arc, plein et plus épais de 5 px, le reste de la part éclairci, borné à la part. Sinon la barre ou une phrase : un dû peut dépasser le solde, et un anneau ne sait pas le dessiner |
| Frise | Trait fin, rond plein = fait, rond creux = à venir, « auj. » en pastille ; l'échéance la plus proche porte une carte |
| Survol et clavier | Chaque point se lit au survol **et** au clavier ; chaque graphique a une phrase de résumé (`aria-label`) et ses nombres existent ailleurs en texte |
| Mouvement | Tracé en 400 ms à l'apparition ; rien si « réduire les animations » est demandé |

À ne pas faire : double axe, 3D, aplat plein écran, dégradé arc-en-ciel,
légende détachée quand un libellé direct tient, plus de quatre séries par
graphique.

## L'ordre d'une liste de montants

**Toujours du plus grand au plus petit, partout** (propriétaire, 22/12/2026) : les
parts d'un anneau, d'une bande ou d'une barre, et les lignes qui les détaillent.
Un montant retiré se range à sa taille, sans son signe : −3 000 € passe avant
+123 €. L'ordre se recalcule avec les montants : figé, « Impôt, URSSAF, TVA »
affichait 5 983 € au-dessus de 9 218 €. Une liste datée (relevé, échéances)
reste dans l'ordre des dates, un total reste en dernier.

## Une liste rangée par état : un état à la fois

Demande du propriétaire (23/12/2026) : « ya peu de contraste et tout est un peu
confus ». Les parties repliables empilées avaient des titres et des lignes de
même graisse, séparés par un filet à 1,23 de contraste. Un seul composant,
`UnEtatALaFois.tsx`, pour les cinq écrans :

- un bouton par état, avec son nom, son total et son unité (HT, TTC, documents) ;
  **tous les totaux restent à l'écran**, une seule liste se lit dessous ;
- l'état montré est en négatif, texte sur fond inversé : le seul écart de
  contraste franc de la page ;
- l'état se lit à son nom et à son signe, jamais à la seule couleur ; ce qui
  presse s'écrit sur le bouton (« en retard »), visible quand on regarde ailleurs ;
- des sujets qui ne sont pas des états (la Synthèse) n'ont pas de signe ;
- deux boutons par rangée au téléphone, une seule rangée au bureau ;
- à l'impression, les boutons s'effacent et toutes les listes de la Synthèse
  sortent, chacune sous son titre et son montant.

Un seul pli dans une carte (la composition d'un montant) reste un pli.

## Le texte derrière un « i »

Demande du propriétaire (21/12/2026), pour **tous les écrans** : ce qu'on relit
chaque matin sans l'apprendre fatigue l'œil et cache les chiffres.

| Reste visible | Passe derrière le « i » |
|---|---|
| Le chiffre, son nom, sa date ou son unité | Une définition, une règle de calcul |
| Un état ou une alerte, en quelques mots : « Estimé », « rien en retard », « 47 € à classer » | Pourquoi cet état, ce qu'il change |
| Ce qu'il faut faire, et le bouton qui le fait | Toute explication de plus de 70 caractères |

- Un seul « i » par carte, à droite de son titre : rond de 20 px, cible de 44 px.
- Il s'ouvre au clic et au clavier, dans le flux sous le titre, jamais au survol
  seul : c'est `Info.tsx`, qui existe déjà.
- Une alerte ne se cache jamais derrière un « i », et un total retombe juste sans
  avoir à l'ouvrir.
- **Dans un formulaire ou une ligne de réglage, l'unité est le champ** : son
  explication longue va derrière un « i » à droite de l'étiquette (`Champ`,
  `Intitule`). Une aide de 70 caractères ou moins reste sous le champ.
- Le « i » est à côté du titre, jamais dedans (`AvecInfo`) : dedans, il en change
  le nom pour un lecteur d'écran ; dans une étiquette, son clic activerait le champ.
- Le sous-titre qui explique un écran passe derrière le « i » de son titre
  (`Greet`, `aide`).
- Un document imprimé n'a rien à ouvrir : ses « i » s'effacent, leurs textes
  s'impriment.
- Appliqué partout au lot 86, et au Pilote au lot 87, avec sa refonte.

## Téléphone (décision 19)

Tout écran se livre à 390 px. La maquette `pilote-telephone.html` fixe la règle :
une colonne ; le rail devient une barre basse de cinq entrées ; le chiffre héros
passe à 52 px ; les tuiles défilent à l'horizontale ; un graphique garde sa
hauteur et réduit ses graduations ; un tableau devient une liste de cartes ;
toute cible fait 44 px au moins.

## Polices

Les maquettes sont dessinées en Hanken Grotesk (texte) et JetBrains Mono
(chiffres), toutes deux sous licence libre OFL, chargées d'un CDN pour que le
fichier s'ouvre seul. **L'application ne les embarque pas, et ne les embarquera
pas : c'est la pile système qui reste** (décision 6, 16/11).

La mesure qui a tranché : les deux familles, en `woff2`, sous-ensemble latin,
pèsent **≈ 75 Ko** — pour **9,7 Ko de marge** dans le budget du premier rendu.
Elles ne tiennent pas, et le budget ne se relève pas (invariant n° 7). Les
charger d'un CDN est exclu : la politique de contenu ne s'ouvre à aucun domaine
tiers.

Conséquence pour qui compare une capture de l'application à une maquette : la
police diffère, c'est attendu et ce n'est pas un écart à corriger. Les mesures
(tailles, graisses, interlignes) de `calme.css` valent quand même ; seule la
fonte change. Rouvrir la question demanderait d'abord de libérer la place dans
le budget — pas de le relever.

## Thème par défaut

**« Calme »** pour un nouvel utilisateur (décision 5, confirmée le 16/11) : c'est
le préféré du propriétaire, et la direction est dessinée dans ce thème d'abord.
Il était « sombre ». Le thème déjà choisi reste mémorisé : le défaut ne vaut que
pour qui n'a rien choisi.

Le défaut est écrit à trois endroits qui ne peuvent pas partager une constante —
`THEME_PAR_DEFAUT` dans `app/src/ui/theme.ts`, le script en ligne de
`app/index.html` (qui le pose avant React ; son empreinte est dans la politique
de contenu) et le repli `:where(:root)` de `app/src/styles/tokens.css`.
`app/src/ui/theme.test.ts` les relit tous les trois.

Le thème se choisit dans la **barre du haut** (décision 84) et dans **Réglages › Affichage** (décision 4), quatre cartes dans
l'ordre Calme, Nuit, Sombre, Clair ; « Calme sombre » s'appelle désormais
**« Nuit »** (décision 7) — l'identifiant mémorisé, `nuit`, ne change pas.
