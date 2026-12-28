# Audit fonctionnel — ancienne application vs nouvelle

**Date :** 13/08/2026
**Méthode :** inventaire des 769 fonctions de `index.html` (24 287 lignes),
confronté au périmètre de `app/` — 35 actions de magasin, 32 sélecteurs,
14 modules de calcul, 9 écrans. Chaque verdict est vérifié dans le code, pas
supposé.

**Légende :** ✅ présent · 🟢 amélioré · ⚠️ partiel · ❌ absent · 🚫 retiré
volontairement, avec la décision qui le justifie

---

## Le défaut de cet inventaire, corrigé le 14/08

> « Je me questionne sur pourquoi tu ne l'avais pas pris en compte de base, vu
> qu'on vise non pas juste à refaire un visuel conforme mais à y ajouter toute
> l'intelligence de l'ancienne appli — et ça comprend les formules, les
> indicateurs et les graphes. »

La remarque porte, et voici la cause exacte.

L'unité de cet inventaire était **la fonction** : un écran, une action de
magasin, un module de calcul. Les trois vérificateurs automatiques mesurent les
mêmes objets. Cette unité attrape bien une fonction entière qui manque — c'est
ainsi qu'ont été trouvés la relance, la CFE, le contrôle des identifiants.

Mais **un indicateur n'est ni un écran, ni une action, ni un module** : c'est
une ligne dans un écran. Un graphe aussi. Quand l'ancienne application affichait
un ratio quelque part et que le nouvel écran ne le reprend pas, rien ne
s'allume : l'écran existe, le magasin est câblé, les tests sont verts. Le trou
est **invisible par construction**. Une formule portée mais jamais affichée est
du code mort qui passe tous les contrôles.

Ce n'était donc pas une erreur de périmètre — le périmètre était juste — mais
un **trou d'instrumentation** : il manquait un recensement dont l'unité soit
« un nombre que l'utilisateur lit à l'écran ». Ce recensement existe désormais
et vit dans `AUDIT-GRAPHES-ET-INDICATEURS.md`. Il a trouvé du premier coup
**trois indicateurs faux**, dont deux affichaient des euros — et deux
affirmations fausses de ce document-ci, corrigées ci-dessous.

---

## Ce qu'il faut retenir

La nouvelle application est **plus juste** que l'ancienne partout où elle la
recouvre : le barème est daté et versionné, le livre des recettes est
conforme, les justificatifs ont valeur probante, l'occupation se calcule sur
un dénominateur réel. Ce n'est pas le sujet de cet audit.

Le sujet, c'est ce qu'elle **ne fait pas encore**. Sept manques recensés, dont
trois bloquants pour un usage quotidien — **les deux premiers sont corrigés
depuis**, et le second a fait apparaître un huitième manque que l'audit avait
laissé passer : le rythme de travail n'était saisissable nulle part.

| # | Manque | Pourquoi c'est bloquant |
|---|---|---|
| 1 | ~~**Aucune échéance ne peut être saisie**~~ | ✅ **Corrigé le 13/08.** `echeances` est devenu un fait du schéma (v3), avec sa carte dans Argent, et `etatPilote` / `etatArgent` / `fluxDuMois` lisent désormais le compte au lieu d'une liste vide. La migration trie en prime les charges legacy : les fiscales et sociales deviennent des **échéances payées**, plus des dépenses — une cotisation n'est pas un achat |
| 2 | ~~**Pas de clients opérationnels par mission**~~ | ✅ **Corrigé le 13/08.** Schéma v4 : le rythme et les ajustements appartiennent au **client opérationnel**, pas à la mission. Une ligne de planning et un CRA par client qui signe. Découvert au passage : **le rythme n'était saisissable nulle part** — une mission créée dans l'application avait un planning vide à jamais |
| 3 | ~~**Pas de versement de rémunération**~~ | ✅ **Corrigé le 13/08, autrement que demandé.** Le versement ne devient PAS un fait : ce serait le compter deux fois, puisque le virement figure déjà au relevé. C'est un mouvement bancaire à **nommer** — `sansContrepartie` passe du booléen au motif, et le Pilote affiche « déjà versé ce mois » face au besoin mensuel |

Les quatre autres — objectif de CA, projection de franchissement des seuils,
import OFX, restauration d'une sauvegarde — sont réels mais pas quotidiens.
**La restauration est faite depuis** : un export qu'on ne sait pas réinjecter
n'est pas une sauvegarde, c'est un fichier qui rassure.

Une remarque de méthode : le manque n°1 ne se voyait pas en lisant le code,
parce que le code existait. `Echeance` était un type complet, `provisions()`
savait l'utiliser, et les tests passaient. Ce qui manquait, c'était le **chemin
entre l'écran et lui** — la même famille de défaut que les quatre actions
câblées le matin même. Un paramètre `= []` qu'aucun appelant ne renseigne est
un trou qui ne fait échouer aucun test.

---

## 1. Facturation

| Fonction de l'ancienne | Verdict | Détail |
|---|---|---|
| Créer une facture, aperçu, numérotation | 🟢 | Les mentions obligatoires sont constatées **à chaque frappe**, avec l'amende encourue, et l'émission est bloquée tant qu'il en manque une. L'ancienne laissait émettre |
| `getNextInvoiceNumber`, `formatInvoiceNumber` | ✅ | `numeroSuivant`, continuité vérifiée |
| `validateInvoiceNumbering`, `repairInvoiceNumbers`, `swapInvoiceNumbers` | ⚠️ | Les trous, les doublons et, depuis le 21/12, les numéros qui avancent quand les dates reculent sont **signalés** (`verifierConformite`), mais il n'existe pas d'outil pour les réparer ou permuter deux numéros. C'est probablement volontaire : réécrire un numéro émis est ce qu'un contrôle cherche |
| `setFactureStatus`, `togglePaid`, `markAllPaid`, `bulkSetFactureStatus` | 🟢 | Remplacés par `encaisserRecette` **avec date et mode de règlement obligatoires** (mentions du livre). Pas de passage en masse : chaque encaissement porte sa propre date |
| `logInvoiceAudit`, `getInvoiceRegistry` | 🟢 | Le registre est le livre lui-même, en ajout seul |
| `downloadInvoiceAsHTML`, `generateAndDownloadPDF` | 🟢 | Impression navigateur → PDF. 419 Ko de jsPDF en moins |
| `showSendInvoiceModal` — envoi par courriel | ❌ | Aucun envoi de facture : lot 47, en pause. Le compte rendu, lui, part par la messagerie ou le menu « Partager » depuis le lot 44 |
| `attachInvoiceDragHandlers` — réordonner par glisser | 🚫 | L'ordre d'une facture au registre est chronologique, il ne se choisit pas |
| Avoir / annulation | 🟢 | Écriture inverse datée, les deux lignes restent visibles. L'ancienne supprimait |
| Rattacher une pièce à une facture existante | 🆕 | **N'existe dans aucune des deux.** Signalé par un utilisateur : « je n'ai aucun moyen de relier une facture déjà existante ». `infra/justificatifs.ts` ne savait joindre un fichier qu'à une DÉPENSE ; une facture de vente établie hors de l'application, ou reprise de l'ancienne version, n'avait aucun moyen d'être jointe à sa recette. Le panneau « Pièce jointe » du Facturier fait le même geste que celui d'Achats — dépôt, remplacement, vérification d'intégrité, détachement — et dit explicitement qu'une facture émise ICI n'en a pas besoin : elle se reconstruit depuis les faits |

## 2. Missions, planning, CRA

| Fonction de l'ancienne | Verdict | Détail |
|---|---|---|
| `buildMission`, `showMissionModal`, statuts | ✅ | Carnet complet, statuts `active` / `terminee` / `prospect` / `perdue` |
| **`mission.entites[]` — clients opérationnels** | ✅ | **Corrigé le 13/08** (schéma v4). Chaque client opérationnel porte son nom, sa teinte, ses coordonnées et **son rythme**. `entiteByDay` — QUEL client travaillait QUEL jour — n'était pas repris : chaque client gardait sa semaine type sur toute la mission (un client arrêté continuait au planning), toutes les corrections allaient au premier, et un client sans semaine type recevait le rythme entier (jours comptés deux fois). **Repris jour par jour depuis le lot 31 (16/11)** : plages partagées sans recouvrement, journées attribuées en corrections, jour partagé à une demi-journée chacun, client évincé lu « arrêté », rapport qui compte et nomme |
| Déclarer le rythme d'une mission | ✅ | **Ajouté le 13/08.** Il n'existait AUCUN écran pour le saisir : `rythmes` ne pouvait venir que de la migration, donc toute mission créée dans l'application avait un planning vide, définitivement. Semaine type à sept boutons, tour journée → demi-journée → rien, le même geste qu'au planning |
| Capacité de versement d'un mois à venir | ✅ | **Lot R.** Elle s'abstient tant que rien n'y est attendu, au lieu d'afficher un négatif né de dépenses projetées. L'ancienne application n'avait pas cet indicateur du tout |
| `getScheduledDaysForMonth`, `joursParSemaine` | ✅ | `rythmes[]` par plages de dates, demi-journées comprises |
| `showDaysEditor`, `saveDaysFromEditor`, `recalcDaysTable` | ✅ | Vue semaine avec ajustement à la journée ; l'ajustement l'emporte sur le rythme, **y compris à zéro** |
| `fillAllDays` — remplir le mois d'un geste | 🟢 | ~~Sans objet ici~~ — vrai pour le rythme, qui remplit déjà le planning. Le besoin réel, nommé par le propriétaire le 22/11, était de poser **la même correction** sur beaucoup de jours : « Jours ouvrés du mois » au pinceau (28/11, voir la section en fin de document) |
| `resetReelsToTheorique` — revenir au rythme | ✅ | **Ajouté le 13/08**, à la maille de la semaine. Le bouton n'apparaît que si elle porte une correction |
| `buildCRAData`, `generateCRAHTMLContent`, `generateCRAPDF` | ✅ | **Lot P (29/08) : le générateur de CRA.** Atelier deux colonnes dans Outils › CRA — saisie à gauche, aperçu du document à droite, `Imprimer` et `Télécharger` en pied. Le document est une **synthèse hebdomadaire** : par semaine, les jours par client ventilés télétravail / sur site, la phrase de tâches, puis les totaux par client et le grand total. Le fichier téléchargé est **autonome** — il emporte sa feuille de style, parce qu'il s'ouvre chez le client sans notre application autour. **Depuis le 27/11, ce fichier est un vrai PDF** (« Télécharger le PDF », voir la section du 27/11) : le HTML autonome a quitté le CRA |
| Le CRA porte un montant | 🚫 | **Retiré au lot P.** La carte d'Activité affichait le total de jours ET sa valorisation au TJM sur le document. Un CRA qui porte un prix se renégocie au lieu de se signer. La valorisation reste sur l'écran Activité, où elle s'adresse à l'utilisateur, et ne figure sur aucun papier remis au client |
| La ventilation télétravail / sur site du CRA | ✅ | **Lot P.** Lue sur le `lieu` des journées du planning. Une journée dont le lieu n'a jamais été renseigné va dans une colonne `sans lieu` et **jamais** dans « télétravail » : une mission facturée « sur site » qui ne l'a pas été se conteste. Quand aucune journée du mois ne porte de lieu, les deux colonnes disparaissent au lieu d'afficher deux zéros |
| Les tâches accomplies de la semaine | ✅ | **Lot P, schéma 17 (`notesCra`).** Le seul fait du CRA qui se saisisse — tout le reste se dérive du planning. Enregistré par lundi ET par destinataire : la note d'un client ne suit pas sur le document d'un autre |
| Saisir les jours du CRA à la main | 🚫 | **Refusé au lot P**, contre le handoff qui pose des champs de saisie. « 2 jours de télétravail cette semaine » ne dit pas LESQUELS : les répartir inventerait des faits, ne pas les enregistrer donnerait un document qui contredit le planning. Les jours viennent du planning, en lecture seule, et se corrigent dans Activité |
| Aperçu de la facture PENDANT la saisie | ✅ | **Lot Q (29/08).** Le document ne s'affichait qu'APRÈS l'émission — geste irréversible : une facture irrégulière ne se corrige pas, elle s'annule par un avoir et se réémet sous un nouveau numéro. On remplissait donc à l'aveugle et on découvrait ensuite. L'atelier montre le papier à droite de la saisie, et il suit la frappe |
| Télécharger / imprimer une facture | ✅ | **Lot Q.** Depuis la rédaction (brouillon), après l'émission, et depuis la réédition d'une facture du livre. Fichier **autonome** : il emporte sa feuille de style, parce qu'il s'ouvre chez le client sans notre application autour |
| Le brouillon se distingue d'une facture émise | ✅ | **Lot Q.** Son numéro n'est pas encore attribué : deux brouillons du même jour portent le même, et l'un des deux deviendrait un doublon au livre de quelqu'un. Le bandeau part AVEC le fichier — c'est tout son intérêt |
| Montants HT **et** TTC sur la facture | ✅ | **Lot Q.** Total HT, TVA, net à payer. En franchise la ligne de TVA dit « — » plutôt que de disparaître : une ligne absente laisse croire à un oubli, une ligne assumée dit que la question a été traitée |
| `showCRAPreviewWithSend` — envoi au client | ✅ | Aperçu, impression et téléchargement au lot P ; envoi par la messagerie ou « Partager » au lot 44. Avant lui, l'envoi manquait, et avec lui les statuts « envoyé le », « validé », « archivé » que le handoff dessine dans sa liste « CRA récents » : les trois faits sont enregistrés et affichés (lot 37 : `suiviCra`, statut dérivé, ligne « Suivi » du générateur). La colonne montre donc les mois à documenter — ce qui est vrai — plutôt que des états simulés |
| Congés, demi-journées, jours fériés | 🟢 | Fériés **calculés** (comput de Pâques compris) ; l'ancienne divisait par 20, une constante. **Lot G** : le congé se pose depuis le plan de charge lui-même, à la demi-journée. Le calendrier séparé qui le portait arrondissait au JOUR — une matinée de congé gonflait le solde de moitié, en silence |
| `toggleConge` — poser un congé d'un clic | 🟢 | **Lot G** : le clic ouvre un éditeur au lieu de basculer. Un clic de plus sur le geste courant, et c'est le prix de trois choses que la bascule ne pouvait pas dire — le lieu, le client quand deux missions revendiquent la même moitié, et le congé à la demi-journée. Surtout, elle ne pouvait qu'AJOUTER une moitié, jamais la retirer à quelqu'un d'autre : une journée et demie posée sur un seul vendredi n'avait aucun geste pour la corriger. **28/11** : le congé d'un clic revient, au pinceau « Congé » — l'éditeur reste au double-clic |
| `showWeeklyBreakdownModal` | ✅ | Vue semaine |

## 3. Argent, charges, trésorerie

| Fonction de l'ancienne | Verdict | Détail |
|---|---|---|
| **`getChargesData`, `showChargeModal`, `getChargeTypesList`, `updateEcheance`, `togglePaid`** | ✅ | **Corrigé le 13/08.** Carte « Échéances reçues » dans Argent : saisir, corriger, supprimer, marquer payée. Cinq natures — URSSAF, TVA, impôt, CFE, CFP. « Impôt PL » n'en est pas une : en versement libératoire les 2,2 % sont prélevés **avec** les cotisations (D2), donc c'est une échéance URSSAF. « Autres » non plus : une dépense professionnelle est une dépense, elle vit dans Achats |
| `showChargeRecurrente` — échéance récurrente | 🟢 | **Ajouté le 13/08**, mais comme une commodité de SAISIE : la répétition crée N échéances ordinaires et s'efface. L'ancienne stockait une règle à côté de ses instances, sans dire laquelle fait foi quand un appel réel diffère — et il diffère |
| Suivi du paiement d'une échéance | 🟢 | **Ajouté le 13/08.** La date du débit ET le montant réellement parti, pas une case « payée ». L'écart au montant appelé est conservé : c'est lui qui explique un solde qui ne tombe pas juste |
| `getAbsoluteBalance`, `showEditSoldeInitial`, `showTresoSettings` | ✅ | Solde initial et besoin mensuel saisissables (ajoutés le 13/08 — ils n'avaient **aucune interface** jusque-là) |
| `showSalaireModal`, `computeSalaireProjections` | 🟢 | **Corrigé le 13/08, en refusant la forme demandée.** L'ancienne application SIMULAIT son solde (encaissements moins charges), elle devait donc enregistrer le salaire pour le retrancher. Ici le solde est réel : le virement est déjà au relevé, et le saisir une seconde fois le compterait deux fois. Il se **nomme** — « rémunération que je me suis versée » dans Achats › Relevé — et le Pilote affiche « déjà versé ce mois » face au besoin mensuel. Se verser de l'argent n'est pas une opération comptable en micro : la personne et l'entreprise sont la même |
| `setGoalCA`, `showGoalModal`, `renderGoalWidget` | 🟢 | **Livré** (V17, puis lot A6). Cette ligne annonçait « ❌ aucun objectif » alors que `AUDIT-GRAPHES-ET-INDICATEURS.md` le comptait parmi les livrés depuis des semaines&nbsp;: **deux documents en contradiction sur le même fait**, corrigé au bilan du 24/08 après vérification dans le code. `objectifCaAnnuel` est un fait réglé en Config, l'allure attendue se lit sur le graphe de Performance (repère mensuel) et l'écart s'exprime en JOURS d'avance ou de retard — pas en pourcentage, parce qu'un retard se rattrape en jours de travail |
| `computeProjections`, `showProjectionAutonomieModal` | ⚠️ | L'autonomie en mois existe (`autonomieMois`) ; la projection détaillée et son écran, non |
| `calculerRendementMensuel`, `showRendementConfig` | ❌ | Suivi de rendement / placements : absent |
| Provisions à deux volets | 🟢 | Décision D3. Les deux volets fonctionnent depuis le 13/08 |
| Périodes déclarées | 🟢 | Ajouté le 13/08, par mois ou par trimestre selon la périodicité |
| `showWaterfallDetail`, `showAbsoluteWaterfallDetail` | ✅ | Carte de répartition du solde |
| `data.tauxRecouvrement`, `data.dsoGlobal` | 🟢 | **Livré au lot N1.** L'ancienne affichait « Recouvrement 87 % · DSO moyen 42 j » ; la nouvelle n'avait que le délai PAR CLIENT (lot Q), sans rien qui l'agrège ni qui rapporte l'encaissé au facturé. Deux écarts assumés, et ce sont deux corrections&nbsp;: le taux porte sur les MONTANTS et non sur le nombre de factures (`nb payées / nb émises` donnait 50 % pour une facture de 300 € réglée et une de 12 000 € impayée), et le délai global est une MÉDIANE et non une moyenne (trois règlements à 30 jours et un à 151 donnent 60, un délai auquel rien n'est jamais arrivé). La moyenne reste affichée quand elle s'écarte de la médiane, parce que l'écart lui-même signale qu'un dossier traîne |
| Envoi vers le compte — garde-fou | 🟢 | **Élargi le 28/08.** Il ne se déclenchait que si l'appareil était VIDE. Un appareil rempli du JEU DE DÉMONSTRATION ne l'est pas&nbsp;: charger la démo pour regarder puis « enregistrer sur le compte » écrasait des données réelles par des factures fictives, sans confirmation, et le compteur de version n'y voyait rien d'anormal — la version distante était bien celle qu'on avait lue. La reconnaissance se DÉRIVE de l'identité de l'entreprise (nom et SIRET neutralisé, en conjonction)&nbsp;: aucun drapeau stocké, l'invariant n°1 l'interdirait. Qui renomme son entreprise sort de la reconnaissance, et c'est voulu — à ce moment-là il s'est approprié le dossier |
| **Composition d'un chiffre au clic** | 🟢 | **Ajouté au lot J3.** L'ancienne ouvrait la décomposition de « CA Encaissé HT » ou de « Marge Nette » ; la nouvelle n'affichait que quatre résultats de trésorerie, sans moyen de les recouper. Or ils s'enchaînent — le total de l'un est un terme du suivant — et c'est exactement ce que « je ne comprends pas les données » désignait après un import. Chaque tuile s'ouvre maintenant sur sa formule en toutes lettres, ses termes avec le nombre de faits qu'ils recouvrent, ce que le chiffre veut dire et ce qu'il tait. Deux écarts assumés avec l'ancienne : le panneau **mesure** l'écart entre sa colonne et le total au lieu de le supposer, et il **ne recalcule rien** — les parts du solde sortent de `soldeDerive` en même temps que le montant, jamais d'une copie des trois règles de tri qui ont déjà produit deux bugs |

## 4. Fiscal et social

| Fonction de l'ancienne | Verdict | Détail |
|---|---|---|
| `getUrssafRate`, `getUrssafRateAt`, `getUrssafPeriod` | 🟢 | Barème **par intervalle de dates**, avec source et date de vérification. L'ancienne tronquait le mois à son année — juillet 2026 était calculé au mauvais taux |
| Ajouter une période de barème | 🟢 | Depuis l'application, avec sa source. L'ancienne exigeait un redéploiement |
| `calculateIR`, `getIRForYear`, `getTranche`, `showIRDetail` | ✅ | Simulateur dans Outils, détail par tranche |
| `addIRMonthlyProvisions` | 🟢 (lot 27) | En versement libératoire, les 2,2 % sont intégrés ; au barème, l'acompte PAS est **saisi** et non calculé (décision D2 — le montant est notifié par la DGFiP). La provision de l'année se déplie mois par mois depuis le lot 27 (Argent › note d'impôt), avec la même règle que le total |
| `computeCFEEstimate`, `showCFESimulator`, `renderCFEResult` | ✅ | **Fait le 14/08, en refusant la grille.** `bareme/cfe.ts` porte les RÈGLES — exonération de création, base réduite de moitié la 1ʳᵉ année d'imposition, dispense sous 5 000 € de recettes N−2, calendrier, déclaration 1447-C. Aucune fourchette de base minimum n'est écrite : elle est fixée par la commune, et la grille en dur de l'ancienne était jugée non conforme par l'audit comptable. La carte demande l'avis et calcule base × taux, ou ne dit rien |
| Comparateur versement libératoire / barème | 🟢 | **Ajouté le 13/08. N'existait pas dans l'ancienne.** Le seul arbitrage du projet qui porte une date : l'option s'exerce avant le 30/09 pour l'année suivante. Il mesure ce que l'activité AJOUTE à l'impôt du foyer, et compare ce surcroît aux 2,2 %. L'éligibilité — plafond de revenu fiscal de référence — n'est **pas** vérifiée, et l'écran le dit ; **depuis le lot 34-bis**, le plafond lui-même est dit, lu sur le barème de l'impôt |
| `getAcreInfo` | ⚠️ | L'ACRE s'applique au calcul ; pas de grille par période (noté au journal comme non traité) |
| `renderTVAModule`, seuils, franchise | ✅ | Jauges de seuils dans Argent |
| `projectTVADate` — date de franchissement projetée | ✅ | **Présente**, contrairement à ce que cette ligne annonçait jusqu'au bilan du 24/08 — `franchissementPrevu` est calculée et affichée sur Argent&nbsp;› Trésorerie. Même contradiction que la ligne « objectif de CA » ci-dessus&nbsp;: l'inventaire des indicateurs la donnait pour livrée, celui-ci pour absente |
| `isTVAApplicable`, autoliquidation | 🟢 | Autoliquidation détectée à l'achat : TVA **due et non déductible** |
| Déclaration européenne de services (DES) | 🟢 | **N'existe pas dans l'ancienne.** 750 € d'amende par déclaration manquante, sans seuil |
| `exportFEC` | 🚫 | Décision D6, hors périmètre. Code conservé sur la branche de sauvegarde |
| `exportLivreRecettes`, `exportLivreRecettesPDF` | ✅ | Livre imprimable, et **conforme** — mentions obligatoires constatées une par une. **Lot 6 :** en CSV aussi, depuis « Exporter », pour un tableur français (`;`, BOM, virgule décimale), filtré sur l'année d'ENCAISSEMENT ; un nom de client qui commence comme une formule est neutralisé |
| `computeEcheancesReglementaires`, `getLegalMilestones`, `renderLegalTimeline` | 🟢 | Les échéances réglementaires alertent (facturation électronique au 01/09/2026) ; **depuis le lot 53, la frise de l'année les place** sur la ligne Formalités, avec les pièces qui expirent, et le calendrier `.ics` les exporte |

## 5. Achats, banque, justificatifs

| Fonction de l'ancienne | Verdict | Détail |
|---|---|---|
| Dépenses : ajouter, corriger, supprimer | ✅ | La correction a été câblée le 13/08 — elle **conserve** le justificatif et l'état de rapprochement |
| Justificatifs | 🟢 | Fichier conservé, empreinte SHA-256, horodatage. L'ancienne n'avait qu'un booléen `piece: true`, classé « sans valeur probante » par l'audit. Le rattachement, généralisé à une nature de fait (`dépense` ou `recette`, voir ligne « Rattacher une pièce à une facture existante » en section 1) — et une pièce liée à un fait encore existant, dépense ou recette, ne se supprime pas |
| Lien vers la facture rangée ailleurs (OneDrive…) | 🟢 nouveau | Un lien par facture émise et par achat, https seul, hôte réel affiché ; un repère, jamais une pièce : aucun calcul ne le lit ; avant le collage, le bloc avertit qu'un lien de partage ouvre le fichier à qui le détient et part avec l'export (lot 40 bis, schéma 33) |
| Partager la photo d'une pièce vers OneDrive | 🟢 nouveau | Menu « Partager » du téléphone (`navigator.share`) : FREEL ne reçoit pas l'adresse du fichier, le lien se colle ensuite ; copie dans FREEL facultative, sans empreinte ni TVA récupérable quand elle est décochée (lot 40 ter) |
| `parseCSV`, `parseBankFile` | ✅ | Import CSV qui **dit ce qu'il a compris** : séparateur, colonnes, format de date, lignes écartées et pourquoi ; **lot 32 bis (8/12)** : à côté d'un montant signé, les colonnes `tax` et `fee` sont ajoutées (intérêts bruts, impôt prélevé à part) — sur un relevé réel, le solde reconstitué tombe au centime sur celui de la banque, il le dépassait de la somme de `tax` |
| `parseOFX` | ✅ | **Lot 39 (5/12)** : OFX 1.x (SGML) et 2.x (XML) lus sans bibliothèque, au contenu et non à l'extension ; même compte rendu que le CSV, même empreinte (une opération vue dans les deux formats n'est pas doublée) ; un fichier de plusieurs comptes est refusé plutôt que versé dans un seul |
| Catégorie d'une dépense (liste de l'ancienne version) | ⚠️ changé | **Neuf catégories** du handoff + « non classée » (`null`, jamais « Autre »). À la reprise, seuls les noms de même sens se traduisent (`categorieDepuisLegacy` : « Déplacements » → Déplacement) ; « Autres », « Banque » et le reste restent non classés. `CHARGE_TYPES` ne liste que les charges fiscales et « Autres » ; une catégorie saisie librement ne se traduit que si son nom a le même sens. Le fournisseur reste, à la reprise, rempli du nom de l'ancienne catégorie. Schéma 32 |
| Achat en photo | 🟢 | Le raccourci du Pilote ouvre l'ajout **sur la photo** (`#/achats/photo`) : « Photo de la pièce » (appareil photo sur téléphone, sélecteur sur ordinateur) est le premier champ ; la photo reste en mémoire et n'est déposée qu'à l'enregistrement (lot 40). « Photographier la pièce » reste au détail. Pas de lecture automatique du ticket : aucun service externe |
| `reconcileTransactions`, `scoreCandidate` | 🟢 | L'écran **propose**, l'utilisateur tranche. Correspondance au centime — une tolérance masquerait un écart de règlement |
| `editMovement`, `deleteMovement` | ⚠️ | Un mouvement importé ne se corrige pas à la main ; on réimporte le relevé (qui n'ajoute que ce qui manque) |
| État de rapprochement | 🟢 | Stocké et non redéduit à l'affichage |

## 6. Analyse et indicateurs

| Fonction de l'ancienne | Verdict | Détail |
|---|---|---|
| `getClientsStats`, dépendance client | 🟢 | Concentration sur le CA **encaissé de l'année**, pas du mois : mesurée sur un mois, elle sauterait d'un client à l'autre au gré des règlements |
| `compositionDSO`, délai de paiement | 🟢 | **Médiane** et non moyenne : un client qui paie à 30 jours neuf fois et à 300 une fois n'est pas un client à 57 jours |
| `compositionTxOccupation` | 🟢 | Dénominateur réel : jours ouvrables, fériés calculés, congés déduits. **Lot C4** : le dénominateur est désormais ÉCRIT à l'écran sous la jauge, et l'occupation ne s'affiche plus qu'une fois par écran — elle était en tuile ET dans le panneau, avec deux calculs différents **Lot 30 (12/12)** : un congé posé sur un jour ensuite travaillé n'est plus déduit (`congesPris`) — le travail saisi l'emporte ; l'ancienne version ne rapprochait pas les deux. |
| Plan de charge — le créneau et le lieu | 🆕 | **N'existe dans aucune des deux.** L'ancienne stockait une quotité par jour : « 0,5 » ne disait ni quelle moitié ni où. Le schéma 14 pose les deux, et les vues semaine et mois les montrent — sans jamais les inventer sur une journée d'avant |
| `compositionTJMEffectif`, `compositionMargeNette` | 🟢 autrement (lot 50, 29/11) | **La marge nette** devient le bénéfice net après impôt d'Activité › Analyse, et sa composition au clic : chaque part de l'encaissé ouvre son détail (cotisations mois par mois, dépenses par poste, impôt et sa méthode, CFE, formation, l'équation du bénéfice). **Le TJM effectif** est retiré (décision 27, « inutile comme indicateur ») ; ce qu'une journée laisse se lit dans « Sur une journée facturée », décomposé euro par euro au clic. *Avant :* ⚠️ **Le mécanisme existe, ces deux-là n'y sont pas branchés.** Le lot J3 a livré la composition au clic — formule en toutes lettres, termes, ce que le chiffre tait — sur les quatre chiffres de TRÉSORERIE (solde, à garder de côté, disponible, versable). Le TJM effectif et la marge nette gardent leurs infobulles sans décomposition. Le coût de les ajouter est faible&nbsp;: `Composition` est générique, il n'y manque que les termes. Historique de la ligne&nbsp;: elle a annoncé « Présents » (faux), puis « Absents » (vrai alors), et voici son troisième état |
| `showKPIComposition` — d'où vient un chiffre | ⚠️ | Les motifs « i » expliquent les règles, mais on ne peut pas déplier le calcul ligne à ligne |
| `calculateHealthScore` — score /100 | 🚫 | Refusé : la spécification elle-même note que les valeurs sont **codées en dur** dans le prototype, sans fonction qui les calcule. Une jauge à 72/100 qui ne mesure rien ressemble à une information |
| `getInsights`, `renderInsightsCritiques` | ❌ | Pas de conseils automatiques |
| `getCompareData`, `compDelta`, `computeTrend`, `createSparkline` | 🚫 (la comparaison N−1, 🟢 au lot 50) | La comparaison avec l'an passé est à l'écran depuis le 29/11 (Analyse, « Par rapport à l'an passé ») : même période, encaissé et jours, refusée sous douze mois d'activité avec la date où elle parlera. Tendances et pourcentages restent refusés : **Refusés, motif écrit.** `computeTrend` comparait trois mois à trois mois sur une facturation irrégulière : un client qui règle deux factures le même mois produisait « +180 % » sans qu'aucune activité n'ait changé. Une flèche qui s'affole se cesse d'être lue, puis se met à rassurer quand elle est verte. La comparaison N−1 reste utile — la troisième année, pas la première |
| `drawMainChart` | ✅ | **Lot 50 (29/11)** : « Réalisé et encaissé, mois par mois » d'Activité › Analyse, d'après la maquette v2 — le RÉALISÉ (planning, ou facturé d'un mois sans planning) contre l'encaissé, l'attendu en pointillé ; un graphe focusable (survol et flèches) et « Voir en tableau ». **Le clic sur un mois n'ouvre plus de composition** : la maquette v2 la retire avec le facturé (voir la section du 29/11 plus bas). *Avant :* deux graphes, pas un ; des colonnes en HTML cliquables. 627 Ko de Chart.js en moins dans les deux cas |
| `drawPerfDonut` — destination du CA | 🚫 | Refusé : il redisait, en moins précis, ce que `Repartition` dit du solde |
| `drawSoldeChart` — courbe de solde | ✅ | **Livré au lot B, refait au lot L1** : un graphe combiné entrées / sorties / niveau, sur l'année CHOISIE (janvier à décembre, plus de « douze mois glissants »). Comme l'ancienne, il trace le SOLDE — mais seulement sur les mois CLOS, où c'est un fait exact dérivé des faits (`soldeAuDernierJourDe`) ; l'ancienne le prolongeait aussi sur l'avenir en devinant une auto-versement, ce que celui-ci refuse toujours. Les mois à venir restent le disponible projeté, visuellement distinct (pointillés, « prévu ») — jamais un solde deviné, pour la raison que la carte détaille |
| `getActionsList`, `markActionDone` | ✅ | `aTraiter` — la liste des sujets, réelle |

## 7. Système

| Fonction de l'ancienne | Verdict | Détail |
|---|---|---|
| Thème, palettes | 🟢 | 4 palettes, appliquées **avant le premier rendu** (vérifié par assertion sur 140 combinaisons) |
| Icône d'onglet, icône d'écran d'accueil, manifeste | 🟢 | L'ancienne les portait en `data:` (PNG 192 et manifeste en ligne, « Freel - Gestion Freelance »). La nouvelle : logo validé le 22/11 (piste 1), `favicon.svg`, icône Apple 180 pleine, manifeste « Freel » avec icônes 192, 512 et masquable — fichiers servis, chemins relatifs. Tenu par `icones.test.ts` |
| `togglePrivacy` | 🟢 | Mode confidentiel vérifié dans un vrai navigateur : **zéro montant lisible** sur les 7 écrans |
| Auth Supabase, synchro | 🟢 | Verrou optimiste **atomique côté serveur** ; l'ancienne écrasait. **Lot 1 (06/11)** : un appareil resté sur une version ancienne ne peut plus écraser un compte écrit par une plus récente |
| `_subscribeRealtime` — synchro temps réel | 🟢 autrement (lot 42, 22/11) | Pas de canal permanent (audit produit, F9) : FREEL regarde le compte à l'ouverture, au retour au premier plan et au retour du réseau, et envoie quelques secondes après chaque modification. Un ordinateur resté ouvert se met à jour quand on y revient ; les deux côtés modifiés : « À choisir », jamais de fusion silencieuse. Voir la section du 22/11 ci-dessous |
| `exportData` / `exportJSON` | ✅ | Export JSON complet |
| `exportPDFReport` | ✅ | **Lot 66 (8/12).** « Rapport PDF » en tête de l'Analyse : fenêtre de période (les quatre pas), vrai PDF par l'écrivain du compte rendu, morceau chargé au clic. Contenu choisi par le propriétaire (décisions 30 et 31), chaque ligne lue au sélecteur de l'écran — l'ancien comptait le CA TTC quand l'écran le comptait HT |
| `importData` / `importJSON` — **restauration** | ✅ | **Ajouté le 13/08.** Le fichier est lu, son contenu **annoncé** — tant de recettes, de dépenses, de missions —, et rien n'est écrasé avant confirmation. Le refus de fond (schéma plus récent que ce code) est relayé à l'écran plutôt qu'avalé. **Lot 1 (06/11)** : chaque élément de liste est contrôlé (un `[null]` faisait planter l'application à chaque ouverture) ; l'état local est **mis de côté** avant tout remplacement, et « Revenir à l'état d'avant » le rétablit |
| Sûreté de l'enregistrement local | 🟢 | **Lot 1 (06/11), absent de l'ancienne** : deux onglets ne s'effacent plus (écoute `storage`, contrôle de révision avant écriture) ; un stockage plein se signale sur tous les écrans au lieu d'avaler les saisies ; un écran qui plante affiche un filet avec téléchargement des données brutes au lieu d'une page blanche |
| `showOnboarding` et sa séquence | ❌ | Aucun parcours de première ouverture ; on arrive sur un Pilote vide |
| `createSearchOverlay`, `performSearch` | ✅ | **Lot 6.** ⌘K / Ctrl K : factures (brouillons compris), clients, missions, dépenses. Accents et casse ignorés ; un montant se cherche par sa valeur (« 1200 » trouve 1 200,50 €) ; le début d'un mot passe avant le milieu |
| `initKeyboardShortcuts`, `createKeyboardHelp` | ✅ | Lot 45. **Repris** : `?` (aide, panneau latéral), `/` et ⌘K / Ctrl K (recherche), `n` (menu Nouveau, puis l'initiale de l'entrée — couvre l'ancien `c` charge par « Dépense »), et « aller à » par `g` puis une lettre par écran du rail. **Corrigé** : en AZERTY, `/` et `?` se tapent tous deux avec Maj ; l'ancienne version testait `shiftKey` et ouvrait l'aide et la recherche à la fois. **Abandonnés** : `s` (versement de rémunération — un versement se fait depuis le bouton « Verser » de la Trésorerie, là où la somme versable est dite ; pas d'entrée dans le menu Nouveau), `e` (rapport PDF `exportPDFReport` — un export ne se déclenche pas d'une lettre tapée par erreur ; **le rapport lui-même n'a pas encore d'équivalent** : à refaire, lot 66, décision 29 du 7/12), `g` objectif (`g` devient le préfixe « aller à » ; l'objectif de CA se règle dans Réglages › Réserve & versements), flèches ← → du mois (la période n'est plus commune aux écrans depuis le lot 51, chaque écran porte sa commande). **Ajouté** : interrupteur dans Réglages › Affichage (WCAG 2.1.4) ; aucun raccourci au téléphone. Aide lue dans la table de l'écouteur, plus rédigée à part |
| `createNotifCenter`, `updateNotifBadge` | ⚠️ | Les badges par onglet existent ; pas de centre de notifications avec historique |
| `adaptMobileGrids` | 🟢 | **Supprimé volontairement** : l'ancienne recalculait les grilles en JS, avec un bug vérifié — élargir au-delà de 600 px ne les restaurait jamais. Tout est en CSS (invariant n°7) |
| `luhnCheck`, `ibanMod97Check` | ✅ | **Repris le 14/08**, dans `calculs/identifiants.ts`. Clé de Luhn sur le SIRET (avec l'exception La Poste), clé mod-97 sur l'IBAN, calculée par réduction au fil de la lecture — un `Number` sur la chaîne entière donnerait un modulo faux **sans lever d'erreur**. On signale, on ne bloque jamais : une clé dit « improbable », pas « faux » |
| Pastilles Cloud / Documents / Qonto | 🚫 | Refusées : aucune intégration ne les alimente. Une pastille verte qui ne mesure rien est pire qu'absente |

---

## Ordre de traitement proposé

1. ~~**Les échéances**~~ — ✅ **fait le 13/08.** Schéma v3, quatre actions de
   magasin, carte dans Argent, tri des charges legacy à la migration. Le volet 1
   des provisions et les sorties du flux du mois sont débloqués.
2. ~~**Les clients opérationnels par mission**~~ — ✅ **fait le 13/08.**
   Schéma v4, migration des entités legacy, planning et CRA ventilés, et
   l'éditeur de rythme qui manquait.
3. ~~**Le versement de rémunération**~~ — ✅ **fait le 13/08**, sous une autre
   forme que celle demandée : un nom sur un mouvement, pas un fait de plus.
4. ~~**La restauration d'une sauvegarde**~~ — ✅ **faite le 13/08.**
5. Le reste — objectif de CA, projection de seuil, OFX, onboarding, recherche,
   raccourcis — au fil de l'usage.

Trois choses ne reviendront pas, et c'est délibéré : l'export FEC (D6), le
score de santé sur 100 (il ne mesurait rien), et le recalcul des grilles en
JavaScript (invariant n°7).

---

## Revue du 14/08 — ce que la relecture a trouvé

L'audit listait ce que l'ancienne application faisait et la nouvelle non. Il ne
regardait pas la question inverse : **ce que la nouvelle prétend faire et
n'atteint pas.** Trois trous s'y cachaient, tous du même genre — un fait au
schéma, migré depuis l'ancienne version, et aucun chemin pour l'atteindre.

| Trou | Conséquence | État |
|---|---|---|
| **`entreprise.adresse`, `codePostal`, `ville` saisissables nulle part** | L'adresse est une mention obligatoire ; `etatFacture` bloque l'émission sans elle, et le message renvoyait « à renseigner dans Config → Profil » **où le champ n'existait pas**. Une entreprise créée dans la nouvelle version ne pouvait émettre **aucune** facture | ✅ corrigé |
| **`entreprise.iban` / `bic` invisibles** | Repris à la migration, jamais affichés, absents du document imprimé. Le client recevait une facture régulière sur laquelle **rien n'indiquait où payer** | ✅ corrigé — bloc « Règlement » sur la facture, champs dans Config, clé mod-97 |
| **`poserPlageDeConges` jamais appelée** | Le calendrier posait un jour à la fois : trois semaines de vacances = vingt et un clics, et la demi-journée — portée par le schéma depuis la v2, comptée correctement par le solde — était **inatteignable** | ✅ corrigé — panneau de plage, réduite aux jours ouvrés. **Lot G** : `poserPlageDeConges` est devenue la source UNIQUE de l'écriture d'un congé, `basculerConge` ayant disparu avec la carte qui était son seul appelant |

Une quatrième, sans conséquence pour l'utilisateur : `ajouterEcheance` au
singulier était morte, doublée par sa version au pluriel. Retirée — deux chemins
pour le même fait finissent par diverger, et celui que personne n'emprunte n'est
jamais testé.

### Le garde-fou qui manquait

Les quatre se ressemblent, et ressemblent aux quatre actions non câblées du
13/08. Le journal en avait tiré une règle et **une commande à lancer à la
main**. Une règle qu'on doit penser à appliquer n'est pas une règle.

`verifier:cablage` la lance désormais à chaque passage de la chaîne : il lit les
actions déclarées par le magasin et vérifie que chacune est appelée depuis
ailleurs que ses propres tests. Vérifié par mutation — une action fictive
ajoutée au contrat fait échouer le script.

Ce qu'il ne peut pas voir : un bouton derrière une condition toujours fausse le
satisferait. C'est un **plancher**, pas une preuve — mais un plancher qui aurait
attrapé les cinq occurrences connues.

---

## Annexe — l'écart de 2 060 € sur le CA encaissé

**Question posée :** l'ancienne application annonce 43 030 € encaissés sur
2026, la nouvelle 40 970 €. Est-ce un défaut de la nouvelle, ou une différence
de définition&nbsp;?

**Réponse : une différence de définition, et la nouvelle a la bonne.**
Vérifié en lisant les deux calculs côte à côte.

### Ce que chacune compte

L'ancienne (`getIRForYear`, ligne 4391 de `index.html`) parcourt les factures
des missions et applique **trois filtres** que la nouvelle n'a pas :

| Filtre de l'ancienne | Effet | Pourquoi c'est discutable |
|---|---|---|
| `if (mis.statut === 'prospect' \|\| mis.statut === 'perdue') return` | Écarte **toutes** les factures d'une mission marquée perdue | Une mission perdue a pu être payée en partie avant de l'être. Cet argent est bien entré sur le compte, et l'URSSAF le réclamera |
| `if (f.jours <= 0) return` | Écarte les factures sans jours saisis | Une facture porte un montant. Qu'on ait ou non renseigné son nombre de jours ne change pas ce qui est arrivé sur le compte |
| `if (f.status === 'payée' && paymentMonth > nowYm) paymentMonth = nowYm` | **Ramène au mois courant** une date de paiement future | C'est le plus lourd : une facture payée avec une date en 2027 est comptée dans l'année en cours. Le chiffre de l'année en est gonflé, et celui de l'année suivante vidé |

La nouvelle (`caEncaisseAnnee`) ne retient qu'une chose : les recettes dont la
**date d'encaissement** tombe dans l'année. Sans filtre de statut de mission,
sans filtre de jours, sans repli de date.

C'est la définition du chiffre d'affaires encaissé en micro — ce qui est
réellement arrivé sur le compte cette année-là — et c'est celle que l'URSSAF
et le livre des recettes emploient.

### Le sens de l'écart concorde

Les trois filtres poussent dans le même sens : le troisième **gonfle** l'année
en cours en y attirant des paiements futurs, les deux premiers en **retirent**
des montants réels. L'ancienne annonçant *plus* que la nouvelle, le troisième
domine — ce qui est cohérent avec les données observées le 12/08, où des
écritures étaient datées de **janvier 2027**.

### Ce qui reste à faire, et pourquoi ce n'est pas urgent

Dire **laquelle** des trois lignes explique les 2 060 € demande les données
réelles, que ce dépôt ne contient pas et ne doit pas contenir. C'est un
rapprochement à faire dans l'application, écran Facturer&nbsp;: filtrer sur
« Encaissées », période « Année », et comparer la liste au détail de l'ancienne
version.

**Ce n'est pas un correctif à écrire.** Aligner la nouvelle sur l'ancienne
reviendrait à réintroduire trois erreurs de définition pour retrouver un
chiffre faux.

## Lot 2 (07/11) — ce qui change dans les fonctions

| Fonction | Verdict | Détail |
|---|---|---|
| Saisie d'une échéance d'impôt | 🟢 | Nouveau choix « Ce qu'elle règle » : acompte de l'année, ou solde de l'impôt de l'année précédente (champ optionnel `exercice`). L'ancienne ne distinguait pas les deux |
| Déclarations URSSAF à zéro | 🟢 | Les périodes closes sans recette se marquent déclarées depuis l'échéancier ; l'alerte du Pilote peut enfin s'éteindre |
| Dates « aujourd'hui » | 🟢 | Date du calendrier local partout (une facture émise à 0 h 30 le 1er janvier n'est plus datée de l'année précédente) |

## Lot 3 (07/11) — ce qui change dans les fonctions

| Fonction | Verdict | Détail |
|---|---|---|
| Passage à la TVA en cours d'année | 🟢 | Le mois de TVA se déduit des encaissements (seuil majoré franchi, ou franchise perdue l'année d'avant) ; la saisie ne porte plus que l'option. Factures et dépenses lisent la même source : une facture émise après le franchissement porte la TVA sans attendre une saisie. L'ancienne exigeait la date à la main |
| Factures émises sans TVA après le franchissement | 🟢 | Nouveau sujet « à traiter » qui les compte ; il retombe quand elles sont annulées par un avoir |
| Annulation d'une facture avec TVA (avoir) | 🟢 | L'avoir reprend la TVA au signe opposé et entre au dossier de TVA du trimestre où il est émis, marqué « Avoir sur … ». Avant : la TVA de la facture annulée restait collectée |
| Situation du foyer (mariage ou Pacs) | 🟢 | Nouveau fait, facultatif, en Réglages → Trésorerie et dans le comparateur ; il fixe le plafond de la décote. L'ancienne ignorait la décote |
| Comparateur versement libératoire / barème | 🟢 | Reprend les parts, les autres revenus et la situation saisis en Réglages (il repartait de « 1 part, 0 € ») ; applique la décote |

## Lot 4 (07/11) — ce qui change dans les fonctions

| Fonction | Verdict | Détail |
|---|---|---|
| Reprise d'une sauvegarde de l'ancienne application | 🟢 | Les recettes reprises reçoivent désormais les champs apparus depuis (échéance, envoi, relances, TVA, pièce) : avant, l'échéance de chaque facture reprise était recalculée à chaque lecture. Une sauvegarde sans lieu sur les journées se reprend et se calcule (plan de charge, CRA) — testé |
| Jeu de démonstration (Réglages → Données) | 🟢 | Montre une activité sereine et se recale sur la date du jour ; l'ancienne n'en avait pas |
| Rappels réglementaires | 🟢 | La facturation électronique ne reste plus « en retard » pour toujours après sa date : « en vigueur », puis plus rien un mois après |

## Lot 5 (07/11) — ce qui change dans les fonctions

| Fonction | Verdict | Détail |
|---|---|---|
| Déclaration URSSAF | 🟢 | Date limite (dernier jour du mois suivant) ; « à faire avant le … » puis « en retard » ; base encaissée et montant à payer, sur le Pilote et dans l'échéancier. L'ancienne ne datait ni ne chiffrait la déclaration |
| Prénom | 🟢 | Saisi dans Réglages → Profil, pour la salutation seulement |
| Statuts du flux | 🟢 | Chaque facture et chaque échéance du mois a sa pastille, qui mène là où elle se met à jour |

## Lot 6 (07/11) — ce qui change dans les fonctions

| Fonction | Verdict | Détail |
|---|---|---|
| Mois parcouru | 🟢 | Un seul mois pour toute l'application, en tête de barre ; l'année n'en change que le millésime. L'ancienne avait une période par écran |
| Flux d'un mois passé ou à venir | 🟢 | **N'existe pas dans l'ancienne.** Passé : encaissé, payé, versé (au relevé). À venir : factures attendues à leur échéance, échéances dues. Aucun versable hors du mois courant |
| Création depuis n'importe quel écran | 🟢 | « + Nouveau » : facture, dépense, mission, congés — chaque entrée ouvre la saisie |
| Livre des recettes en CSV | 🟢 | Voir `exportLivreRecettes` |
| Recherche globale | ✅ | Voir `createSearchOverlay` |
| Liste des factures | 🟢 | Onglet « Factures » d'Activité (rail du handoff) ; les anciennes adresses y mènent |

## Lot 7 (07/11) — ce qui change dans les fonctions

| Fonction | Verdict | Détail |
|---|---|---|
| Synchronisation avec le compte | 🟢 | Une coupure réseau ne déconnecte plus (seul un refus 400/401 périme la session) ; 15 s au plus par requête ; une adresse en http est refusée à la saisie, avec le motif |
| Import de relevé CSV | 🟢 | « 1e5 » et « 12abc » ne sont plus lus comme des montants : la ligne est écartée et nommée ; un libellé cité sur plusieurs lignes reste un seul libellé ; deux opérations identiques le même jour restent deux (lot 40 quater) |
| Impression, téléchargement | 🟢 | Cadre d'impression isolé et retiré après l'impression ; l'URL d'un export n'est plus révoquée avant que le navigateur l'ait lue |
| Sécurité du contenu | 🆕 | Politique CSP sans script en ligne non déclaré — l'ancienne n'en avait aucune |
| Autoliquidation de la TVA (franchise) | 🟢 | Montant corrigé (base × 20 %) ; libellé juste selon le régime |
| ACRE, IR 2025, plafond du micro | 🟢 | Voir l'inventaire des indicateurs, lot 7 |
| Brouillon de la facture du mois | 🟢 | Suit le mois de la barre du haut |

## Lot 8 (07/11) — ce qui change dans les fonctions

| Fonction | Verdict | Détail |
|---|---|---|
| Créer une dépense depuis une opération du relevé | 🆕 | Formulaire pré-rempli (fournisseur tiré du libellé, montant, date), dépense reliée à l'opération. L'ancienne ne le faisait pas |
| Relier une dépense à son opération, depuis Achats | 🟢 | Proposé quand une opération compatible existe ; « hors compte » sinon |
| Dépenses récurrentes | 🟢 | Repérées sans saisie (même fournisseur, même montant, mois voisins) et totalisées sur la période ; jamais générées d'avance |

## Lot 9 (08/11) — ce qui change dans les fonctions

| Fonction | Verdict | Détail |
|---|---|---|
| Réglages | 🟢 | Sept sections, chacune à son adresse (un lien peut ouvrir directement « Réserve & versements ») ; aucun réglage ajouté ni retiré |
| Barèmes appliqués | 🟢 | Lisibles dans Paramètres fiscaux (abattement, cotisations, VL, CFP, plafond, franchise), relus dans les fonctions des calculs |
| Livre des recettes en CSV | 🟢 | Aussi dans Données & export, avec le choix de l'année |
| Repartir de zéro | 🟢 nouveau | Vide l'application dans ce navigateur après confirmation ; l'état d'avant est mis de côté et se rétablit. Le compte distant n'est pas touché |
| Mentions légales des factures | 🟢 | Lisibles dans Facturation, tirées de la fonction qui les imprime |

## Lot 10 (08/11) — ce qui change dans les fonctions

| Fonction | Verdict | Détail |
|---|---|---|
| Sauvegarde des justificatifs | 🟢 nouveau | L'ancienne application n'exportait aucune pièce (livre des recettes, PDF et FEC seulement). Archive ZIP : faits, pièces nommées et rangées par année du fait et par nature, manifeste à empreintes, LISEZMOI ; lisible sans l'application |
| Restauration des justificatifs | 🟢 nouveau | Pièces recontrôlées (CRC et SHA-256) avant d'être redéposées avec leur identifiant et leur date de dépôt ; jamais de doublon ni de suppression ; « Ajouter seulement les pièces manquantes » laisse les faits intacts |
| Rappel d'archive | 🟢 nouveau | « Dernière archive le … » et pièces déposées depuis, en Données et sur Achats ; la date vit dans ce navigateur, hors des faits |
| Gérer ses comptes bancaires | 🟢 nouveau | **Lot 40** : « Tes comptes » dans Trésorerie › Relevé — renommer sans toucher aux opérations (elles portent l'identifiant), retirer avec confirmation qui dit combien d'opérations et de dépenses passent à « non précisé » (compte effectif, le rapprochement l'emporte). L'ancienne filtrait par nom libre **Lot 40 quinquies (6/12, #405)** : « Retirer » ne s'offre plus que pour le compte choisi à l'import, au-dessus de la carte (décision du propriétaire) — sous chaque compte, ce geste rare et lourd se tenait à un doigt de « Renommer ». |
| Supprimer une pièce | 🟢 nouveau | **Lot 40** : Données › « Pièces que plus rien ne désigne ». Refusée tant qu'un fait la désigne ; sinon supprimable seulement si une archive complète faite ici la contient. L'ancienne n'avait pas de pièces conservées |
| Archive d'une année | 🟢 nouveau | **Lot 40** : Données › « Archive d'une année » — pour le comptable, non restaurable |

## Lot 11 (08/11) — ce qui change dans les fonctions

| Fonction | Verdict | Détail |
|---|---|---|
| Vérification des règles d'accès du projet | 🟢 nouveau | L'ancienne application documentait une règle pour `user_data` sans jamais vérifier qu'elle était appliquée. La nouvelle compte, sans session et sans rien lire, les lignes visibles avec la clé publique, sur ses deux tables |
| `docs/supabase.sql` | 🟢 | Porte aussi la règle de `user_data` (la même que l'ancienne documentait : l'ancienne application continue de fonctionner) |

## Lot 12 (09/11) — ce qui change dans les fonctions

| Fonction | Verdict | Détail |
|---|---|---|
| Provision d'impôt sur le revenu (`getIRForYear`, `addIRMonthlyProvisions`) | 🟢 | L'ancienne provisionnait l'impôt entier de l'année (encaissé + facturé) dès qu'une facture était connue, réparti sur les mois encaissés. La nouvelle prend la même assiette, planning compris, et met de côté le taux moyen de l'année sur ce qui est entré : rien n'est retenu sur un argent pas encore arrivé, et au 31 décembre l'impôt est entier |

## Lot 13 (09/11) — ce qui change dans les fonctions

| Fonction | Verdict | Détail |
|---|---|---|
| TVA autoliquidée d'un franchisé | 🟢 | L'ancienne application l'ignorait ; la nouvelle la calculait (lot 7) sans la provisionner. Elle entre dans la provision TVA, en hypothèse |
| Détail de la dette « impôt » | 🟢 | Montre la provision d'impôt sur le revenu que le versable retient |

## Lot 15 (11/11) — ce qui change dans les fonctions

| Fonction | Verdict | Détail |
|---|---|---|
| Dossier de déclaration de TVA | 🟢 | Porte les achats autoliquidés du trimestre, par provenance ; son solde retombe sur la provision |

## Lot 16 (11/11) — ce qui change dans les fonctions

| Fonction | Verdict | Détail |
|---|---|---|
| Pointer un encaissement depuis le Pilote | 🟢 | L'ancienne application basculait la facture « payée » d'un clic, sans date ni mode. La nouvelle le faisait seulement dans le facturier ; le Pilote le fait désormais, avec les deux mentions du livre des recettes |
| Encaisser une facture annulée par un avoir | 🟢 | Accepté jusqu'ici par l'écriture, et proposé par le rapprochement bancaire pour un virement du même montant ; le rapprochement ne la propose plus, et l'écriture la refuse, comme son écriture d'annulation |
| Date d'encaissement dans le futur | 🟢 | Acceptée ; refusée par le formulaire, au facturier comme au Pilote |

## Lot 17 (11/11) — ce qui change dans les fonctions

| Fonction | Verdict | Détail |
|---|---|---|
| Pointer une échéance payée depuis le Pilote | 🟢 | Seulement à l'échéancier et dans le détail de la dette jusqu'ici ; aussi depuis la colonne Sorties du flux |
| Date du paiement dans le détail de la dette | 🟢 | « Payé aujourd'hui » seulement : un débit d'hier tombait dans le mauvais mois le premier du mois. Date et montant saisis, comme à l'échéancier |
| Date de débit dans le futur | 🟢 | Acceptée à l'échéancier ; refusée partout |

## Lot 18 (11/11) — ce qui change dans les fonctions

| Fonction | Verdict | Détail |
|---|---|---|
| Conserver le détail d'une facture émise | 🟢 | Schéma 20 : les lignes (désignation, quantité, prix unitaire, taux appliqué) sont gardées à l'émission, depuis l'éditeur comme depuis le brouillon du mois en franchise |
| Rééditer une facture à plusieurs taux | 🟢 | Refusée faute de détail ; rétablie depuis ses lignes |
| Émettre depuis le brouillon du mois, en franchise | 🟢 | TVA non portée (« inconnue ») : la facture ne se revoyait pas. TVA nulle et lignes conservées |

## Lot 19 (11/11) — ce qui change dans les fonctions

| Fonction | Verdict | Détail |
|---|---|---|
| Émettre la facture du mois hors franchise | 🟢 | Portait au livre une facture sans TVA ni lignes, impossible ensuite à revoir ou à télécharger ; ouvre l'éditeur prérempli, où le taux se choisit |
| Ajuster le brouillon du mois avant de l'émettre | 🟢 | Aucun chemin : il fallait tout ressaisir dans une facture vierge |

## Lot 20 (11/11) — ce qui change dans les fonctions

| Fonction | Verdict | Détail |
|---|---|---|
| Ventiler la TVA collectée par taux pour la déclaration | 🟢 | Absent des deux versions ; depuis les lignes conservées, ou le taux unique d'une facture ; les factures mêlées sans détail sont signalées, jamais réparties au hasard |

## Lot 21 (11/11) — ce qui change dans les fonctions

| Fonction | Verdict | Détail |
|---|---|---|
| Effacer le relevé importé | 🟢 | Sans confirmation, avec la perte de tous les rapprochements faits à la main ; confirmé, et la perte est chiffrée |
| Retirer une opération importée | 🟢 | Impossible sans tout effacer ; retrait d'une ligne, la pièce rapprochée reste au registre |

## Lot 22 (11/11) — ce qui change dans les fonctions

| Fonction | Verdict | Détail |
|---|---|---|
| Annuler une facture par un avoir | 🟢 | Confirmé ; la conséquence distingue l'encaissée (remboursement au livre à la date du jour, chiffre d'affaires à déclarer en baisse) de la facture due (neutralisée) |
| Avoir sur une facture envoyée | 🟢 | Impossible jusqu'ici : « envoyée » manquait à la condition du bouton |
| Écriture inverse au livre des recettes | 🟢 | Confirmée ; plus offerte sur une écriture déjà annulée, dont le second clic était refusé en silence |
| Supprimer un brouillon, une échéance, un client, une mission | 🟢 | Confirmés ; client et mission refusés le disent avant |
| Supprimer une dépense | 🟢 | Confirmée ; le mouvement du relevé rapproché à elle revient « à traiter » — il restait « Rapprochée » à une écriture disparue |
| Repasser une échéance à payer | 🟢 | Confirmé : la date et le montant du débit se perdaient d'un clic |
| Retirer une période URSSAF saisie, revenir au rythme d'une semaine | 🟢 | Confirmés |
| Détacher une pièce d'une dépense ou d'une facture | 🟢 | Confirmé : le fichier ne se rattache qu'en le redéposant, et la TVA d'une dépense cesse d'être récupérable |

## Lot 24 (11/11) — la bascule

| Fonction | Verdict | Détail |
|---|---|---|
| Consulter l'ancienne application | 🟢 | Toujours possible, sous `/legacy/`, en lecture seule : aucune écriture dans le stockage ni vers le compte (`verifier:bascule`) |
| Saisir dans l'ancienne application | ⚪ retiré, voulu | Une saisie y serait perdue ou écraserait la reprise ; le bandeau mène à la nouvelle version |
| Reprise de l'ancienne vers la nouvelle | 🟢 | Inchangée : même origine, même stockage — éprouvée sur le site assemblé |

## Lot 25 (11/11) — effacer ses données du compte

| Fonction | Verdict | Détail |
|---|---|---|
| Effacer ses données du compte (RGPD) | 🟢 nouveau | L'ancienne application n'en avait pas. Copie par copie, confirmé, prouvé par relecture ; la règle de suppression manquante est détectée au lieu d'un faux « effacé » |

## Lot 26 (12/11) — l'accueil à la première ouverture

| Fonction | Verdict | Détail |
|---|---|---|
| Onboarding de première ouverture | 🟢 | L'ancienne application avait un parcours en quatre étapes ; la nouvelle propose trois chemins et un profil minimal de six questions — celles dont dépendent cotisations, impôts et TVA |
| Signaler la démonstration | 🟢 nouveau | Bandeau tant que le jeu livré est là |

## Lot 27 (12/11) — l'impôt sur le revenu suit ses échéances réelles

| Fonction | Verdict | Détail |
|---|---|---|
| Provision d'impôt répartie par mois (`addIRMonthlyProvisions`) | 🟢 | L'ancienne posait une ligne « IR Estimé » par mois encaissé, au prorata du CA HT. La nouvelle déplie la provision mois par mois (encaissé, impôt du mois, acomptes prélevés, à garder fin de mois) ; le dernier mois retombe sur la provision du jour, acomptes appelés compris. Pas de case « payé » par mois : c'est l'acompte saisi qui règle, pas la ligne de provision |
| Solde de l'avis d'impôt | 🟢 nouveau | Saisi tel qu'il est écrit (reste à payer) ; découpé selon la règle officielle — une fois sous 300 €, quatre prélèvements de septembre à décembre au-delà, deux pour un avis tardif ; enregistré sur l'exercice qu'il règle |
| Acomptes de TVA du régime simplifié (juillet, décembre) | 🟢 nouveau (lot 67) | L'ancienne n'en avait pas. Dus dès 1 000 € de TVA l'an passé (CGI 287, 3), montant ≈ 55 % / 40 % ; présents même quand l'année du passage à la TVA ne se calcule pas, montant ◇ — la CA12 de cette année s'abstient en nommant les encaissements sans TVA |
| Première année BNC, puis l'automne suivant | 🟢 nouveau | Aucun acompte la première année ; à l'automne suivant, solde de N-1 et acomptes de N les mêmes mois, chacun sur son exercice — test d'intégration de bout en bout |
| Solde estimé de l'an passé dans la frise | 🟢 nouveau | Aux dates officielles, tant que l'avis manque |

## Lot 28 (13/11) — déclaration datée, opération ignorée (schéma 21)

| Fonction | Verdict | Détail |
|---|---|---|
| Statut d'une période déclarée | 🟢 | L'ancienne cochait « déclaré » sans date. La nouvelle date la déclaration (du jour par défaut, corrigeable, jamais future) et lit le cycle à déclarer → déclarée le … → payée le … ; « Annuler la déclaration » la défait |
| Écarter une opération du relevé | 🟢 nouveau | « Ignorer » : un virement entre ses comptes, une opération annulée. Distinct de « sans contrepartie » : l'une compte au solde, l'autre nulle part. Se reprend |
| Migration 20 → 21 | 🟢 | Descend dans les listes : les mois déclarés deviennent des périodes à date inconnue (aucune date inventée, doublons fondus), chaque mouvement reçoit `ignoree: false` ; un mois nu est refusé au schéma courant |

## Lot 56 (14/11) — la chaîne qui publie est verrouillée

| Fonction | Verdict | Détail |
|---|---|---|
| Publication du site | 🟢 | L'ancienne application se publiait sans contrôle. Désormais : actions épinglées par empreinte, jeton en lecture seule, audit bloquant des dépendances servies, `verifier` complet avant toute fusion et tout déploiement |
| Signaler une faille | 🟢 nouveau | `SECURITY.md` : signalement privé de GitHub, aucune adresse de courriel publiée |

## Lot 57 (14/11) — le compte garde la mémoire

| Fonction | Verdict | Détail |
|---|---|---|
| Revenir à un état précédent du compte | 🟢 nouveau | L'ancienne application écrasait sa ligne (`upsert`, dernier écrit gagne) sans rien garder. Le serveur garde les 20 états remplacés ; « Revenir à cet état » écrit le compte puis l'appareil, chacun gardant son filet |
| Effacer ses données du compte | 🟢 | Emporte aussi les états précédents, relecture à l'appui |
| Règles d'accès | 🟢 | Rôle connecté nommé, taille bornée, version imposée par le serveur. Actif une fois le SQL exécuté par le propriétaire |

## Lot 29 (14/11) — « Enregistrer en brouillon »

| Fonction | Verdict | Détail |
|---|---|---|
| Garder une facture en cours de rédaction | 🟢 | L'ancienne gardait un brouillon numéroté. La nouvelle le garde avec ses lignes, sans numéro ; il se reprend depuis le facturier et s'émet sous son identifiant (pièce jointe comprise). Supprimer reste confirmé |

## Lot 46 (14/11) — facture conforme 2026-2027 (schéma 22)

| Fonction | Verdict | Détail |
|---|---|---|
| Mentions légales de la facture | 🟢 | L'ancienne imprimait « 293 B du CGI » en dur. La nouvelle date la mention (CIBS au 01/01/2027, hypothèse sourcée), accole « EI », porte l'escompte, la nature des opérations, l'option débits et le SIREN du client |
| Référence de commande | 🟢 nouveau | Portée par la mission, reprise et figée sur chaque facture |
| Facturation électronique : réception | 🟢 | Rappel devenu état : « ma plateforme agréée » en Réglages l'éteint |

## Lot 33 (14/11) — « Reste à sortir » : un seul total

| Fonction | Verdict | Détail |
|---|---|---|
| Détail d'une dette par nature | 🟢 | L'ancienne n'avait pas de détail. La nouvelle en avait un dont le total différait de la vignette pour l'impôt, la TVA et la CFP ; il lit désormais la même source |

## Lot 35 (15/11) — mis de côté pour l'impôt (schéma 23)

| Fonction | Verdict | Détail |
|---|---|---|
| Virement vers le compte personnel « pour l'impôt » | 🟢 nouveau | L'ancienne ne distinguait que le salaire simulé. Se nomme dans le relevé ; solde la provision d'impôt de son exercice ; n'est pas une rémunération |

## Lot 58 (15/11) — l'ancienne version bridée, le cadre refusé

| Fonction | Verdict | Détail |
|---|---|---|
| Consulter l'ancienne application | 🟢 | Toujours sous `/legacy/`, en lecture seule, et désormais sous politique de contenu : Supabase d'une seule source épinglée avec empreinte (elle en essayait trois, en `@2` flottant ; deux répondaient 404), aucun script d'un autre hôte. L'original `index.html` n'est pas touché, seule la copie publiée l'est |
| Affichage dans un cadre par une autre page | 🟢 | Ni l'ancienne ni la nouvelle ne s'y affichent : elles restent vides. L'ancienne n'avait aucune protection |

## Lot 59 (15/11) — appareil perdu, fichier piégé

| Fonction | Verdict | Détail |
|---|---|---|
| Effacer ses données d'un appareil | 🟢 nouveau | L'ancienne n'avait que « vider » le navigateur à la main. « Effacer cet appareil » (Données) et « Se déconnecter et effacer cet appareil » (Compte) proposent l'archive, déconnectent, effacent données, pièces, session, réglages — ceux de l'ancienne version compris — et le prouvent en relisant |
| Se déconnecter | 🟢 | Dit désormais ce qui reste sur l'appareil |
| Relier un compte, changer de projet | 🟢 22/11 | L'adresse collée avec le chemin de l'API (`/rest/v1/`) est ramenée à son origine — elle rendait la connexion impossible et ne se corrigeait plus ; l'écran dit le projet relié et offre « Changer de projet » (déconnecté seulement ; depuis le parcours de première connexion du 22/11, aussi connecté, après confirmation — voir la dernière section) |
| Importer un relevé, une sauvegarde, une archive, une pièce | 🟢 | Bornés avant lecture, contrôlés en profondeur ; un fichier fabriqué est refusé avec le champ en cause. L'ancienne lisait tout, sans borne |
| Rester connecté sur deux onglets | 🟢 | Les deux onglets ne se déconnectent plus l'un l'autre au renouvellement de la session |
| Annonce d'une sauvegarde à restaurer | 🟢 | Un fichier que l'adoption refuserait est refusé dès l'annonce, sans proposer « Remplacer » |

## Lot 31 (16/11, logique) — une mission à plusieurs clients

| Fonction | Verdict | Détail |
|---|---|---|
| Reprendre les journées attribuées par client (`entiteByDay`) | 🟢 | Voir la ligne des clients opérationnels ; la vérification d'absence de perte compare désormais les journées mission par mission, mois par mois |
| Arrêter un client à une date | 🟢 nouveau | L'ancienne ne savait pas arrêter un client sans réécrire son passé. Borner ses plages et ses corrections, avec une confirmation chiffrée ; « arrêté le … » dérivé ; « Retirer » confirmé propose l'arrêt à la place |
| Facturer une mission à plusieurs clients | 🟢 nouveau | Schéma 24 : facture commune par défaut, ou une par client avec le payeur choisi dans le carnet ; le brouillon du mois se découpe par payeur |

## Lot 51, phase 1 (16/11)

| Fonction | Verdict | Détail |
|---|---|---|
| Exporter (menu de la barre) | 🟢 | Le menu quitte la barre ; chaque export vit avec ses données : livre CSV, sauvegarde et archive dans Données, factures dans le facturier, compte rendu dans Outils |
| Choisir le thème | 🟢 | Dans Réglages › Affichage, avec masquer les montants ; Calme par défaut |

## Lot 51, phase 2 (16/11) — le rail et les contenus

| Fonction | Verdict | Détail |
|---|---|---|
| Retrouver un écran par une ancienne adresse (favori, lien) | 🟢 | `#/argent`, `#/outils`, `#/config/…`, `#/activite/factures`, `#/achats/releve`… mènent au nouvel écran, une ligne de test par adresse ; `/v2/#/argent` finit sur `#/tresorerie` |
| Importer un relevé, rapprocher | 🟢 | Sous Trésorerie › Banque (`#/tresorerie/releve`), plus sous Achats |
| Compte rendu d'activité | 🟢 | Sous Activité › Compte rendu ; un lien venu d'ailleurs ouvre l'atelier, le clic sur l'onglet ne l'ouvre pas |
| Livre des recettes, TVA, DES | 🟢 | Depuis Obligations (`#/obligations/livre`, `#/obligations/tva`) ; le lien seul du pied du rail et de Config disparaît |
| Masquer les montants au téléphone | 🟢 | Interrupteur du volet « Plus » |
| « À traiter » | 🟢 | Les compteurs du rail et du volet ; chaque alerte mène à l'écran qui la règle : échéances → Obligations, factures en retard → Factures, seuils → Trésorerie, barème → Réglages |

## Lot 51, les cinq mots (16/11)

Aucune fonction ne change. L'ancienne version nommait le même montant de six
façons (constat E3) ; la nouvelle n'en garde qu'une par grandeur, et un
contrôle de lexique sur le texte rendu empêche les anciens noms de revenir.

## Lot 53, phase 3 (20/11) — l'écran Obligations

« Échéances reçues » et « Périodes URSSAF » sont retirées. Contrôle ligne à
ligne : chaque fonction des deux cartes est ATTEINTE ailleurs, et son test a
été repris à travers l'écran (`Obligations.gestes.test.tsx`) avant le retrait.

| Fonction des anciennes cartes | Verdict | Où elle vit maintenant |
|---|---|---|
| Saisir une échéance (cinq natures), `getChargesData` & co. | 🟢 | « + Saisir » en tête de « À faire et à venir » : le même formulaire, chargé au clic ; un dossier sans avis offre « Saisir l'avis » / « Saisir le paiement », nature et date posées |
| Échéance récurrente (`showChargeRecurrente`) | 🟢 | La répétition du formulaire (douze au plus), inchangée ; chaque appel d'une série URSSAF reçoit sa période |
| Ce qu'elle règle — acompte ou solde (impôt) ; solde de l'avis découpé, avis tardif, aperçu | 🟢 | Le formulaire, inchangé |
| Période réglée par un appel URSSAF saisi à la main | 🆕 | Champ « Période réglée », proposé d'après la date, « Aucune — une régularisation » possible |
| Suivi du paiement : date et montant réellement parti, écart conservé, date future refusée | 🟢 | Dossier de l'obligation : « Enregistrer le paiement » (« Pointer le prélèvement » pour l'impôt) sur chaque appel |
| Repasser à payer (confirmé) | 🟢 | Dossier, sur l'appel payé |
| Corriger, supprimer (confirmé, conséquence chiffrée) | 🟢 | Dossier › « Corriger » ouvre le formulaire, « Supprimer cette échéance » y reste confirmé |
| Périodes déclarées, déclarer à une date — le geste unique « Déclarée le … pour … € » | 🟢 | Dossier URSSAF : « Je l'ai déclarée le… », montant prérempli, appel créé |
| Déclaration à zéro | 🟢 | Dossier URSSAF : « Rien encaissé : à déclarer à zéro, c'est obligatoire » |
| Période en cours, pas encore déclarable | 🟢 | Dossier URSSAF ; la ligne dit « Déclarable le 1ᵉʳ juillet » dans le mois qui vient |
| Date de déclaration corrigeable, jamais future, vide = non enregistrée | 🟢 | Dossier URSSAF (et DES, TVA, revenus, 1447-C pour leur propre date) |
| Annuler la déclaration (confirmé quand l'appel créé part) | 🟢 | Dossier URSSAF ; « Annuler la déclaration » pour les autres natures |
| Montant à payer « taux manquant » | 🟢 | Dossier URSSAF, et « — » sur la ligne |
| « À faire avant le … » / « en retard », base encaissée | 🟢 | Pastille de la ligne, détail « … € encaissés », titre de l'écran |
| Résumé replié (reste à payer, prochaine date) et message du vide | 🟢 | Liste repliée : dû saisi et prochaine limite ; « Aucune échéance saisie : … surestimés » sous la liste |
| Couleur fixe par type de charge | 🟢 | Sur la ligne de la frise ; la liste suit la maquette, sans filet |
| Pointer une échéance depuis le Pilote, la Trésorerie | 🟢 | Inchangé ; et le détail du flux, le flux d'un autre mois, la carte CFE et les sujets « à traiter » ouvrent le dossier concerné (`#/obligations/<id>`) |

| Fonction nouvelle | Verdict | Détail |
|---|---|---|
| Frise de l'année par nature | 🆕 | URSSAF, TVA (DES comprise), Impôt, CFE, Formalités ; ● ◇ ○ ▲ |
| Dossier par obligation | 🆕 | URSSAF, TVA, DES, CFE, impôt, déclaration de revenus (5TE / 5HQ), formalité, pièce |
| Pièces à fournir | 🆕 | Vigilance, RC pro, avis SIRENE, plateforme ; modifiées sur place |
| Calendrier `.ics` | 🆕 | « Ajouter au calendrier » : un fichier, pas un abonnement |
| Nom de l'exploitant (jour de la CA3) | 🆕 | Réglages › Profil, « Ton nom de famille » (lot 41) ; le dossier TVA le demande encore quand il manque, au même champ |
| Jeu de démonstration, recalé à la date du jour | 🟢 | Déclare aussi ses revenus des années passées, le 15 mai : recalé en juillet 2027, il annonçait la déclaration des revenus 2026 à faire, limite passée |

## Lot 34-bis (21/11) — caisse de retraite, plafond du versement libératoire, histoire de l'option (schéma 26)

L'ancienne application ne connaissait ni la Cipav, ni le plafond, ni l'histoire
de l'option : rien n'est perdu, tout est nouveau. La reprise de l'ancienne
version pose la SSI et une histoire vide — l'option reprise vaut depuis le
début, ce qu'elle disait.

| Fonction | Verdict | Détail |
|---|---|---|
| Caisse de retraite (`Entreprise.caisseRetraite`) | 🆕 | Réglages › Profil, en BNC seulement ; SSI par défaut et à la migration ; aucune liste de professions |
| Barème de la Cipav (`PERIODES_CIPAV`, `baremeDeLaCaisse`) | 🆕 | Daté et sourcé (décret n° 2024-484) ; seule source du barème appliqué avec les périodes saisies (`periodesUrssafEffectives`) ; l'ajout d'une période, le formulaire du barème et la fraîcheur d'« à traiter » ne lisent plus la table de la SSI |
| Plafond de revenu fiscal de référence du versement libératoire | 🆕 | `plafondRfrVersementLiberatoire`, lu sur `PERIODES_IR` ; refus motivé pour une année dont le barème manque ; sous le comparatif des Simulateurs |
| Option pour le versement libératoire | 🟢 | La case demande « Depuis quand ? » : « À partir du 1ᵉʳ janvier … (je change d'option) » garde l'année en cours ; « Depuis le début de mon activité (je corrige une erreur) » fait ce que faisait la case ; l'année de création, seulement la seconde. Passé le 30 septembre, le 1ᵉʳ janvier proposé est celui de l'année d'après, et « Demandé avant le 30 septembre » garde le suivant. Rien n'est écrit avant la réponse |
| Histoire de l'option (`Entreprise.historiqueVl`, `vlAu`) | 🆕 | Une lecture par mois pour la déclaration de revenus, la provision et le solde d'impôt, le versement libératoire au dû et à la déclaration URSSAF, le rail, Activité, Réglages |
| Contrôle d'un bloc venu d'ailleurs | 🟢 | Refuse une caisse inconnue, une histoire qui n'est pas une liste, une période sans mois lisible, des périodes dans le désordre |

## Lot 48 (21/11) — le carnet de commandes, Activité › Missions (schéma 27)

La liste des missions devient le tableau « Toutes les missions », sous trois
tuiles et la frise des douze mois. Contrôle ligne à ligne : chaque geste et
chaque lecture de l'ancienne liste est ATTEINT, et son test a été repris à
travers le tableau (`Activite.carnet.test.tsx`, `Activite.clientsMission.test.tsx`,
`Activite.test.tsx`) avant le remplacement.

| Fonction de l'ancienne liste | Verdict | Où elle vit maintenant |
|---|---|---|
| Ouvrir une mission (la ligne entière était le bouton) | 🟢 | Le nom de la mission, dans sa ligne ; au téléphone, une cible de 44 px |
| Modifier une mission (client, description, TJM, dates, délai, référence de commande, rythme) | 🟢 | Le formulaire, inchangé, ouvert depuis le nom |
| Arrêter une mission (statut terminée), la marquer perdue ou prospect | 🟢 | Le statut du formulaire ; la ligne passe sous « Terminées » |
| Supprimer une mission (refus motivé si une facture en relève, confirmation chiffrée) | 🟢 | Le formulaire, inchangé |
| Clients opérationnels : ajouter, arrêter à une date, retirer, facturer à part (lot 31) | 🟢 | Le formulaire, inchangé |
| « Pour A jusqu'au 13 mai, puis B » (lot 31) | 🟢 | Sous le nom de la mission, quand aucune référence de commande ne passe avant |
| Ajouter une mission | 🟢 | « + Ajouter une mission » en tête de l'écran ; le vide de l'onglet le propose ; « + Nouveau » et `#/activite/nouvelle-mission` inchangés |
| Facturé, encaissé, reste à rentrer | 🟢 | Colonnes Facturé et Encaissé ; « reste … » sous l'encaissé |
| « Chiffre du client, partagé avec N autre(s) » | 🟢 | « partagé avec N autre(s) » sous le facturé ; l'infobulle « Comment les montants sont rattachés » est gardée |
| Tarif, « TJM non renseigné » | 🟢 | Colonne Tarif |
| Statut | 🟢 | Colonne État, dérivée et plus riche (fin annoncée, à facturer, soldée…) |
| Compte de l'onglet (« Missions 6 ») | 🟢 | Inchangé |

| Fonction nouvelle | Verdict | Détail |
|---|---|---|
| Volume commandé (`Mission.joursCommandes`) | 🆕 | Demi-journées permises, refusé sinon ; vide = la mission suit son planning |
| Préavis de fin (`preavisFinJours`) | 🆕 | Vide = 60 jours (`PREAVIS_FIN_PAR_DEFAUT_JOURS`, la seule constante) |
| Reconduction tacite (`reconduction.dureeMois`) | 🆕 | `fin` reste l'échéance de la période en cours ; les suivantes se dérivent, jamais écrites |
| Probabilité d'un prospect (`probabilite`) | 🆕 | Demandée au seul prospect, effacée quand la mission n'en est plus un ; n'entre dans aucun total |
| Carnet signé, fin de visibilité, occupation du mois | 🆕 | Trois tuiles ; un prospect n'est jamais compté |
| Frise des douze mois et jours signés par mois | 🆕 | « 0 » tant qu'un contrat court, « — » au-delà |
| Filtres Toutes / En cours / Prospects / Terminées | 🆕 | Une perdue est rangée avec les terminées |
| Fin de mission annoncée | 🆕 | Bandeau de l'onglet ; sujet « à faire » sous Activité, « Préparer la suite » → `#/activite/mission-<id>` ; sort quand la fin est prolongée, la mission arrêtée ou la reconduction dite |
| Migration 26 → 27 | 🟢 | Descend dans chaque mission, quatre champs à `null` ; la reprise de l'ancienne version les pose à `null` ; un bloc venu d'ailleurs est refusé hors des bornes |

## Lot 49 (21/11) — la Trésorerie à douze mois (schéma 28)

L'écran est refait d'après `direction/tresorerie.html`. Contrôle ligne à ligne :
chaque geste de l'ancien écran est ATTEINT, son test repris à travers le nouveau
(`Tresorerie.test.tsx`, `Tresorerie.douze.test.tsx`, `Tresorerie.annee.test.tsx`,
`Obligations.gestes.test.tsx`) avant le retrait des modules (`Argent.tresorerie`,
`Argent.projection`, la moitié « versement » d'`Argent.performance`).

| Fonction de l'ancien écran | Verdict | Où elle vit maintenant |
|---|---|---|
| Ouvrir la formule du solde, du disponible (Composition) | 🟢 | Le libellé de la ligne de la cascade, et celui de « À te verser » en plus |
| « Pointer le versement au relevé », avec son aide | 🟢 | « Verser sur mon compte » ouvre l'aide et mène au relevé (`#/tresorerie/releve`) ; rien n'est enregistré |
| Régler la part gardée au curseur (carte « Tu peux te verser », Réglages › Réserve) | 🔴 retirée, décision 24 | Le fait `partGardeeAuVersement` quitte le schéma (28) ; la réserve porte seule la prudence ; un bandeau dit une fois l'ancien pourcentage, « Relever ma réserve » mène à Réglages › Réserve, « Compris » le fait taire (`modifierEntreprise`) |
| Ouvrir le détail d'une enveloppe du dû (déclarer un mois estimé, payer un appel) | 🟢 | Une ligne de « Ce qui est dû » ouvre le même détail (`PanneauDetailDette`), avec les volets et la couverture |
| Choisir l'année (menu « Année ») | 🟢 autrement | La bascule « 12 mois à venir \| Année N » ; dans la vue Année, « ‹ 2025 » et « 2027 › » quand l'année existe dans les faits |
| Déplier / replier les cartes (Répartition, Enveloppes, Seuils, Projection) | 🔴 retiré | Les cartes de la maquette ne se replient pas ; le détail du dû est à un clic, le tableau des douze mois aussi |
| Ouvrir le relevé, l'importer (carte Banque, `#/tresorerie/releve`) | 🟢 | Inchangé, en pied |
| L'impôt mois par mois (pli sous la note d'impôt) | 🟢 | Dans le détail de la ligne « Impôt sur le revenu » |

| Fonction nouvelle | Verdict | Détail |
|---|---|---|
| Douze mois glissants, trois mois constatés | 🆕 | Le passé recalculé depuis les faits de ce soir-là (`faitsAu`), jamais stocké |
| Le dû posé à sa date dans le solde prévu | 🆕 | URSSAF, formation et versement libératoire à la limite de la déclaration de leur période ; impôt au barème à ses prélèvements ; TVA à sa déclaration (lue sur les obligations) ; CFE avec son avis |
| Point bas annoté | 🆕 | Le mois le plus bas, versement tenable déduit |
| « + Compter le prospect », « Et si une mission s'arrête… » | 🆕 | État d'écran, jamais un fait, remis à zéro en quittant l'écran ; prospect compté en entier, jamais pondéré ; l'arrêt coupe le planning après la date |
| Seuils franchis par le pipeline, jours facturables | 🆕 | Factures émises à leur échéance, planning signé au délai du client ; jours au tarif moyen des missions signées de l'année, refusés sans tarif |
| Vue Année | 🆕 | Disponible de chaque fin de mois, entrées et sorties, capacité de versement |
| Migration 27 → 28 | 🟢 | Retire `partGardeeAuVersement`, pose `entreprise.partGardeeRetiree` (le pourcentage) quand il valait plus que 0 ; la reprise de l'ancienne version n'en pose aucune ; un pourcentage venu d'ailleurs hors de 1 à 100 est refusé ; un dossier 29 est refusé |

## Lot 50, phase A (21/11) — ce qui change dans les fonctions

Aucun écran, aucun geste retiré. Une règle déplacée, et la suppression d'une
mission qui la suit.

| Fonction | Verdict | Détail |
|---|---|---|
| Supprimer une mission (refus motivé si une facture en relève) | 🟢 plus juste | Le refus lit la règle du facturé (`rattacherFactures`) au lieu de sa propre fenêtre de dates : une facture partie après la fin retient la mission (l'audit du jeu d'essai se supprimait en laissant sa facture au registre sans rien qui l'explique) ; une facture qu'une référence de commande donne à une autre mission ne la retient plus ; un brouillon d'un de ses payeurs la retient toujours. Message : « N recette(s) de ce client revient/reviennent à cette mission » |
| Le facturé d'une mission, la composition d'un mois | 🟢 une source | Une seule fonction (`calculs/rattachementFactures`) ; la copie de `selecteurs.performance` a disparu |
| Projection de trésorerie | 🟢 plus juste | Au barème, l'impôt des encaissements à venir ; chez un redevable, la TVA encaissée et sortie à sa déclaration (voir `AUDIT-GRAPHES-ET-INDICATEURS.md`, lot 50) |

## 22/11 — Réglages › Compte & synchronisation, le parcours de première connexion

L'écran est refait d'après `direction/compte.html`. Contrôle ligne à ligne :
chaque geste de l'écran d'avant est ATTEINT, et ses tests passent à travers le
nouveau (`Compte.test.tsx`, adapté aux libellés de la maquette ; les quatre
tests de la saisie du projet sont repris par l'étape 3 du guide dans
`Compte.parcours.test.tsx`).

| Fonction de l'écran d'avant | Verdict | Où elle vit maintenant |
|---|---|---|
| Relier un compte : adresse et clé, « Enregistrer » | 🟢 plus sûr | Guide, étape 3 (ou « J'ai déjà un projet Supabase ») : « Vérifier » n'enregistre qu'un projet joint avec une clé acceptée ; l'adresse collée avec `/rest/v1/` est ramenée à son origine et le champ le montre ; une adresse en `http:` est refusée avant tout envoi, avec le motif |
| L'aide « Où trouver ces informations » (renvoyait au fichier `docs/supabase.sql` du dépôt) | 🟢 autrement | Les étapes 1 à 3 du guide, les aides sous les champs, et « Copier le script » qui copie le fichier lui-même |
| « Projet relié » et « Changer de projet » (déconnecté seulement) | 🟢 élargi | « Projet relié » en tête de « Ton compte » ; « Changer de projet » en pied de la santé du projet, déconnecté d'un geste, **connecté** après confirmation (déconnexion, puis l'étape 3). Absent quand le projet est fixé au build |
| Se connecter | 🟢 | Onglet « Me connecter » de « Ton compte » |
| Reprise de la session au chargement, renouvellement sous verrou | 🟢 inchangée | `Compte.tsx` ; `verifier:onglets` cherche désormais « Me déconnecter » |
| L'aide « Ce que fait la connexion au compte » | 🟢 | Au titre de la carte « Sauvegardé » |
| Connecté, serveur, « Compte enregistré le », « Cet appareil » | 🟢 | Carte « Sauvegardé » : Projet (l'hôte), Connecté, Cet appareil ; la date devient « Dernier envoi à … » (l'heure du compte distant, déjà lue) |
| État du compte illisible : envoi désactivé, avertissement | 🟢 inchangé | Même phrase, pastille « état inconnu » |
| « Enregistrer cet appareil sur le compte » — conséquence, confirmation (appareil vide, démonstration), conflit, refus d'un compte plus récent | 🟢 inchangé | « Dans un sens précis », sous « Synchroniser maintenant » |
| « Charger le compte sur cet appareil » — aperçu, refus d'un bloc plus récent, compte vide | 🟢 inchangé | Idem |
| « Reprendre les données de l'ancienne application » — aperçu, rapport, anomalies | 🟢 | Carte « Plus rarement » |
| Se déconnecter | 🟢 | « Me déconnecter » ; même message sur ce qui reste sur l'appareil |
| Se déconnecter et effacer cet appareil | 🟢 | « Plus rarement » |
| États précédents du compte (voir, revenir) | 🟢 | « États précédents » en pied de la santé : la liste se lit dès l'ouverture (le clic l'a déjà demandée) |
| Effacer la copie de cette version, effacer les données de l'ancienne application, bilan relu, identifiant à supprimer dans le tableau de bord | 🟢 | « Plus rarement » ; le message « règle absente » renvoie au script que l'étape 2 copie |
| Règles d'accès : verdict par table, « Vérifier », « vérifié le », alerte et SQL copiable | 🟢 | Santé du projet : « Un inconnu ne lit rien » (heure de la vérification), « Le détail, table par table » (ouvert d'office quand quelque chose cloche), les mêmes alertes, « Vérifier à nouveau » |

| Fonction nouvelle | Verdict | Détail |
|---|---|---|
| Rien n'est relié : deux portes | 🆕 | « Me guider pas à pas », « J'ai déjà un projet Supabase » ; « Sans compte » mène à Données & export |
| Guide en cinq étapes | 🆕 | Fait ✓, en cours vert, à venir estompé ; l'étape survit à l'aller-retour vers supabase.com (stockage de l'onglet), jamais dans les faits |
| « Copier le script » | 🆕 | `docs/supabase.sql` lu au build (`?raw`), module chargé à la demande ; presse-papiers refusé → le script s'affiche sélectionné |
| « Vérifier » : un constat par maillon | 🆕 | Projet joignable (injoignable : la forme attendue ; ne répond pas : la pause), clé acceptée (clé refusée : la clé anon ; clé service_role reconnue, jamais envoyée ni gardée), base préparée (absente : refaire l'étape 2 ; une table sur deux : réexécuter), règles d'accès, inscriptions fermées. Aucun texte du serveur affiché |
| Créer mon compte | 🆕 | Confirmation demandée (« un courriel est parti à … »), adresse déjà inscrite (y compris l'utilisateur factice sans identité), mot de passe trop faible, inscriptions fermées, adresse hors de l'équipe du projet, envoi limité |
| Mot de passe oublié | 🆕 | Lien PKCE ; retour par `?code=`, retiré de l'adresse avant le premier rendu ; nouveau mot de passe ; lien expiré, déjà servi ou ouvert dans un autre navigateur : dit, avec le geste |
| Adresse de retour à déclarer | 🆕 | Affichée et copiable sous « Créer mon compte » et « Mot de passe oublié ? » |
| Inscriptions fermées, offre gratuite en pause | 🆕 | Constatées par relecture (étape 5, santé) ; la pause dite, et comment rouvrir |
| « Sauvegardé » et sa pastille | 🆕 | À jour, à envoyer, à recevoir, diffère, rien encore — dérivée des deux côtés (`selecteurs.synchro`), rien de stocké ; la démonstration ne compte pas comme des données. **Depuis le lot 42**, c'est l'état de la première liaison seulement : synchronisé, l'appareil dit l'état du moteur (section suivante) |
| « Synchroniser maintenant » | 🆕 | Relit le compte, puis ne prend que le sens certain (compte vide : envoyer ; appareil vide : montrer avant de charger), par les mêmes confirmations ; sinon il fait choisir |

`docs/supabase.sql` : la règle de `user_data` ne se pose plus que si la table
existe. Sur un projet neuf, elle échouait et l'éditeur SQL annulait tout le
script, table des faits comprise (constaté sur un Postgres 16 local) — un
nouvel utilisateur ne pouvait pas préparer sa base.

## 22/11 — Lot 42 : la synchronisation automatique, sans temps réel

Avancé à la demande du propriétaire : relié sur téléphone et ordinateur, il
devait « Enregistrer » sur l'un puis « Charger » sur l'autre. L'ancienne
s'abonnait au temps réel (`_subscribeRealtime`) et écrasait le compte sans
contrôle de version ; la nouvelle ne garde aucun canal ouvert, et ne fusionne
jamais en silence.

| Fonction | Verdict | Détail |
|---|---|---|
| Recevoir ce qu'un autre appareil a enregistré | 🟢 autrement | À l'ouverture, au retour au premier plan (`visibilitychange`), au retour du réseau (`online`) : si cet appareil n'a rien changé, il prend le compte — par `adopterFaitsDistants` (validation du schéma, copie de côté). Pas pendant une saisie : un volet modal ouvert ou un champ au focus font attendre qu'il se ferme |
| Envoyer ce qui change ici | 🟢 | Trois secondes après la dernière modification, et au mieux en quittant (`keepalive` sous 64 Kio). Le filtre `version = base` reste : refusé, le moteur relit et repasse par la règle |
| Les deux côtés ont changé | 🟢 plus sûr | « À choisir » : les dates des deux côtés, « Garder ce que j'ai ici » (l'état écarté part dans les vingt états précédents du serveur) ou « Prendre celui du compte » (l'état d'ici mis de côté dans Données), chacun précédé de « Télécharger la version que tu écartes » |
| Un compte écrit par une version plus récente | 🟢 | Ni pris ni écrasé, même modifié ici : « Mets FREEL à jour » |
| Compte effacé ailleurs, version qui recule, bloc illisible | 🆕 | « À vérifier » : dit, rien n'est renvoyé tout seul — un effacement demandé ailleurs n'est pas défait |
| Appareil vidé (« Repartir de zéro ») | 🟢 | Ne vide pas le compte tout seul : « À choisir » |
| La démonstration | 🟢 | Ni envoyée, ni remplacée par les vrais chiffres au retour sur l'onglet |
| Deux onglets | 🟢 | Un seul travaille à la fois (verrou du lot 59), l'autre relit la base : une modification ne part qu'une fois |
| Session expirée, refusée | 🟢 | Renouvelée sans bruit ; refusée : « Reconnecte-toi », rien de perdu |
| Hors ligne, retard affiché | 🆕 | La pastille dit « Synchronisé à 9 h 41 » (l'heure de la dernière synchronisation réussie, retenue par l'appareil, jamais dans les faits), « Envoi… », « Hors ligne — changements à envoyer » ; nouvel essai espacé jusqu'à cinq minutes |
| Première liaison | 🟢 inchangée | Tant que l'appareil n'a jamais synchronisé, rien d'automatique : le parcours de l'écran Compte et ses confirmations. Un appareil déjà relié entre dans l'automatique en ouvrant Réglages › Compte une fois (les deux côtés identiques), ou par un premier envoi ou chargement |
| « Synchroniser maintenant » d'un appareil synchronisé | 🟢 une règle | Passe par le moteur : la même règle que l'automatique |
| Restaurer une sauvegarde sur un appareil synchronisé | 🟢 dit | Elle part sur le compte ; Données le dit avant la confirmation |

Ce qui n'est pas fait : le temps réel (sorti du plan, F9) — un ordinateur
resté au premier plan sans qu'on y touche ne reçoit rien avant qu'on y
revienne ou qu'on y modifie quelque chose.

## 27/11 — Le compte rendu d'activité en PDF

Demandé par le propriétaire : « télécharger le CRA en format PDF.
Actuellement c'est du HTML. » L'ancienne passait par jsPDF (`generateCRAPDF`,
419 Ko chargés d'office) ; la nouvelle écrit le format elle-même, chargée au
clic, et le PDF lit le **même modèle** que l'aperçu.

| Fonction | Verdict | Détail |
|---|---|---|
| `generateCRAPDF` — le CRA en PDF | 🟢 | Activité › Compte rendu, « Télécharger le PDF » (bouton principal) : `CRA_<aaaa-mm>_<client>.pdf` ou `…_tous-clients.pdf`, A4, Helvetica, un fichier qui se signe et s'archive. Sans bibliothèque : `infra/pdf` (écrivain pur, testé) et `documents/craPdf` (mise en page), 15,7 Ko à part, chargés au clic — l'entrée ne bouge pas d'un octet. Relu par pdfinfo, pdftotext et pypdf en mode strict |
| Le PDF dit ce que l'aperçu montre | 🆕 | `modeleDuCra` décide de chaque texte une fois ; `DocumentCra` (HTML) et `craPdf` le placent. Un test compare le texte de l'aperçu et celui du PDF, dans le même ordre, sur une et deux pages. Le PDF téléchargé depuis l'écran porte la note du client qui signe, jamais celle d'un autre |
| Un mois qui dépasse la page | 🆕 | Saut de page : les colonnes se redisent en haut de la suivante, le titre des totaux aussi ; « 1 / 2 » en pied |
| Le téléchargement HTML autonome du CRA | 🚫 retiré | Il ne s'ouvrait proprement que dans un navigateur ; le PDF le remplace. « Imprimer » reste |
| Le PDF de la facture | 🟢 inchangé | La facture garde « Imprimer → Enregistrer en PDF » et son téléchargement HTML (`downloadInvoiceAsHTML` plus haut) : hors de ce lot, la « facture en PDF » est rangée dans la liste de sortie |

## 27/11 — Les factures tenues dans un autre logiciel (demandé le 22/11)

« Avoir le choix de générer la facture ou de juste suivre les factures et
joindre la facture en pièce jointe. » L'ancienne ne connaissait que ses
propres factures ; ce choix n'existe dans aucune des deux versions avant ce
lot.

| Fonction | Verdict | Détail |
|---|---|---|
| Choisir l'outil d'émission | 🆕 | Réglages › Facturation : FREEL / un autre logiciel. Un fait (`emissionFactures`, schéma 29), FREEL par défaut ; refusé à l'import s'il n'est pas l'un des deux |
| Enregistrer une facture émise ailleurs | 🆕 | Numéro du logiciel (exigé, unique parmi les recettes, sans la casse), dates d'émission et d'envoi, échéance, mois couvert, montant du planning, PDF. Aucun numéro de FREEL n'est pris ; la facture porte `emisePar: 'externe'` et entre au suivi, au livre et aux relances comme une autre |
| Les mois travaillés sans facture | 🆕 | Liste et sujets « À faire », un par mois ; la reprise de l'ancienne version reprend désormais son `mois` de facture (`moisFacture`), qu'elle perdait — sans lui, juillet facturé le 2 août paraîtrait encore à enregistrer |
| Rattacher une facture au mois qu'elle couvre | 🆕 | Pour une facture d'avant le schéma 29, qui ne le disait pas : un geste dans la ligne du mois en attente |
| Rééditer une facture | 🟢 | « Revoir la facture » et `#/facture/<numéro>` refusés pour une facture émise ailleurs : FREEL n'en a pas le document |
| `setFactureStatus(…, 'envoyée')` — qui posait `dateEnvoi` au jour du clic | 🟢 | La date se propose (aujourd'hui) et se corrige ensuite ; un envoi à venir ou avant l'émission est refusé |
| Ouvrir la pièce d'une facture | 🆕 | N'existait nulle part : la pièce se déposait et se vérifiait, ne se lisait pas. Nouvel onglet, adresse locale révoquée à sa fermeture, type forcé à ceux du dépôt (une pièce `text/html` ne s'ouvre pas) |
| Numérotation continue au livre | 🟢 (lot 41, 5/12) | Une seule suite et un seul analyseur (`numerotation.ts`) pour le numéro suivant et pour les trous. La forme se déduit de la facture la plus récente — préfixe et largeur gardés —, **y compris celle d'un autre logiciel** (décision du propriétaire, 5/12 : « la suite de Tiime ») ; `refuse` si la **dernière** facture de la suite ne se lit pas (FREEL ne retombe pas en silence sur une suite plus ancienne). En mode « autre logiciel », « Rédiger quand même » et un brouillon rouvert annoncent le numéro pris et le risque de doublon. Compteur continu d'une année sur l'autre, sauf remise à 1 constatée dans le livre. Une facture dont FREEL garde les lignes ne se corrige plus, même dans la forme reprise. `invoiceGlobalCounter` et `repairInvoiceNumbers` non portés (le second renumérote des factures émises) |

## 28/11 — Le planning : fériés lisibles, saisie au pinceau (demandés le 22/11)

« Faire apparaître les jours fériés sur le calendrier » ; « je dois
reparamétrer chaque jour — mieux vaut un paramétrage appliqué à tous les jours
ou demi-journées que je veux, le moins de clics possible, et flexible ». La
méthode a été déléguée : on choisit une fois ce qu'on pose, puis on touche ou
glisse sur les jours.

| Fonction | Verdict | Détail |
|---|---|---|
| Jours fériés au calendrier | 🟢 | L'ancienne les comptait sans les nommer ; la nouvelle les teintait à peine (pointillé du samedi au mois, ambre du congé à la semaine). Désormais : teinte `--ferie`, nom court dans la case (« Pentecôte »), « férié » quand la case fait moins de 72 px, nom entier dans la légende, dans le nom accessible des moitiés et dans l'éditeur. Les noms (`calendrier.noms`) nomment les dates de `joursFeries` sans en redéfinir aucune |
| `fillAllDays` — remplir le mois d'un geste | 🟢 | Était 🚫 « sans objet » (le planning se remplit depuis le rythme). Le besoin réel était autre : poser **la même correction** sur beaucoup de jours. « Jours ouvrés du mois » et « Toute la semaine » le font, fériés, week-ends et congés sautés, en un geste et une écriture |
| Poser une demi-journée | 🟢 | La barre de pinceaux : une puce par mission en cours (lieu habituel déduit des journées saisies), Congé, Libre, Effacer ; portée Journée / Matin / Après-midi ; lieu. Toucher pose un jour (même férié ou week-end), glisser pose une plage (au téléphone après un appui long de 450 ms, pour laisser le défilement au doigt), Maj + clic étend depuis le dernier jour, clavier : flèches, Maj + flèches, Entrée. Sans pinceau, le clic ouvre l'éditeur comme avant ; avec, le double-clic ou l'appui long l'ouvrent, sans rien poser |
| Annuler une saisie du planning | 🆕 | N'existait dans aucune des deux versions. Chaque geste (clic, glissé, raccourci, ou enregistrement de l'éditeur) s'annule d'un seul « Annuler » ou par Ctrl+Z ; seules les journées qui portent encore ce que le geste a posé sont rétablies |
| Une seule écriture par geste | 🟢 | L'éditeur écrivait une fois par mission touchée puis une fois pour le congé ; il passe désormais par la même règle que le pinceau (`state/pinceau`), en une écriture. `poserAjustement` est retiré |
| Le lieu de la moitié rendue | 🟢 | Corrigé : attribuer le matin à un client en télétravail requalifiait l'après-midi du client qui le rendait, sur site, en télétravail |

## 28/11 — Les factures d'un autre logiciel : une ligne par mois et par mission

Constaté chez le propriétaire : les factures reprises de l'ancienne version
portaient le nom du client final, « Les mois en attente » cherchait celles du
payeur, et des mois facturés ont été enregistrés deux fois. L'ancienne
version faisait déjà « une facture par mois et par mission » (`mis.factures`,
`f.mois`, numérotée à la fin du mois) : la nouvelle retrouve ce découpage,
mais dérivé du planning et sans rien stocker pour la ligne.

| Fonction | Verdict | Détail |
|---|---|---|
| Une facture par mois et par mission (`buildMission`, `f.mois`) | 🟢 | Les lignes du mois : mois × mission × payeur, nom « Mission — mois », HT du planning. Dérivées, jamais enregistrées — l'ancienne fabriquait des brouillons d'avance, qui finissaient au livre |
| Numérotation `YYYY-MM-DD-NNNNNN` (`formatInvoiceNumber`) | 🟢 (lot 41) | Lue et **continuée** : après `…-000042`, `…-000043`, daté du dernier jour du mois facturé (à défaut, du jour d'émission — l'ancienne datait du formulaire à l'émission, du dernier jour du mois à la réparation de démarrage). Les formes `F-AAAA-NNN` et `AAAAMM-NNN` aussi. `COMPANY.invoiceFormat` n'est pas repris : il est inutile, la forme se lit sur les numéros |
| Les mois travaillés sans facture (27/11) | 🟢 | Devenus les lignes « À émettre », mêmes règles de fenêtre ; une facture couvre sa ligne sous le payeur, un client opérationnel ou le payeur d'une plage — plus seulement le payeur |
| Enregistrer une facture émise ailleurs (27/11) | 🟢 | « Émise » sur sa ligne : payeur, mois et nom de la ligne, plus de saisie libre. Une seconde facture sur une ligne couverte est **refusée par l'écriture**, sauf « facture complémentaire » dite |
| Enregistrer une facture sans ligne (27/11, « Enregistrer une facture ») | 🚫 retiré | Il créait une recette rattachée à rien. Une facture « hors planning » ne revient pas : décision 26 du 29/11, voir la section suivante |
| Corriger une facture recopiée | 🆕 | N'existait dans aucune des deux versions : numéro, date d'émission, échéance, payeur, mois. Refusé pour une facture de la suite de FREEL, un avoir, une facture annulée, ou si elle viendrait couvrir une ligne qu'une autre couvre déjà. Historique gardé depuis le lot 71 (schéma 37, `Recette.corrections`) : le volet dit « Corrigée le … — était : … » |
| Les factures qu'aucune mission ne reconnaît | 🆕 | « Sans mission », sous la liste : jamais tues. Depuis le lot 95, dans la liste comme les autres ; « Sans mission » est un choix du filtre |
| Rattacher une facture au mois qu'elle couvre (27/11) | 🟢 | Inchangé, déplacé sur la ligne « À émettre » ; n'est plus proposé pour une reprise dont le numéro dit déjà le mois |

## 29/11 — Les factures d'un autre logiciel : l'écart avec le planning

Demandé le 29/11 (décision 26) : en régie au TJM, la facture d'un mois vaut
ses journées fois le tarif ; un écart est une erreur, dans la facture ou dans
le planning. L'ancienne version ne comparait rien : elle fabriquait la facture
depuis le planning et ne la relisait plus. Le mode FREEL garde son propre
écart, au brouillon du mois (inchangé).

| Fonction | Verdict | Détail |
|---|---|---|
| Comparer une facture recopiée au planning de son mois | 🆕 | Dérivé sur chaque ligne couverte (`ecartAvecLePlanning`) : facturé − planning au centime ; factures qui couvrent seulement (ni annulée ni avoir, complémentaire comprise) ; une facture pour deux missions du même payeur comparée à leurs deux plannings ; en jours au demi-jour avec un seul tarif. Rien de stocké |
| Ouvrir le planning d'un mois depuis une facture | 🆕 | « Voir le planning de <mois> » → `#/activite/planning-AAAA-MM`, un geste : Activité sur ce mois, vue mois, puis l'adresse de l'onglet |
| Corriger le montant d'une facture recopiée | 🆕 | Dans « Corriger » : montant HT, TVA selon le régime (au taux que portait la facture ; inchangée si ni le montant ni le taux ne bougent — une reprise sans TVA dite ne s'en voit pas inventer une). **Refusé sur une facture encaissée**, par l'écriture : le livre se tient en ajout seul |
| Filtrer les lignes qui s'écartent | 🆕 | Pastille « Écarts n », seulement quand il y en a |
| Enregistrer une facture hors planning | 🚫 décidé | Décision 26 (29/11) : en régie, elle n'existe pas ; l'offrir aurait fait taire un écart sans rien corriger |

## 29/11 — Lot 50, PR 2 : l'écran Analyse, ce qui change dans les fonctions

Activité › Analyse est refaite d'après `direction/analyse.html`, version 2
(décision 27). Contrôle geste par geste de l'onglet d'avant : ce qui reste est
atteint, ce qui part l'est par la maquette validée, ce qui n'y figure pas est
gardé et signalé.

| Fonction | Verdict | Détail |
|---|---|---|
| Lire ce qu'il me reste de mon encaissé, part par part, et ouvrir une part | 🆕 | Bénéfice net après impôt de l'année (la commande d'année, en tête de sa carte), projeté au 31 décembre, répartition en € et en % ; chaque segment et chaque ligne ouvrent leur détail — volet à droite au bureau, panneau au téléphone (`Sheet`, piège de focus, Échap) |
| Lire le réalisé et l'encaissé de chaque mois | 🟢 | Graphe focusable, survol et flèches, `aria-label`, « Voir en tableau » ; prévu en pointillé |
| Savoir combien de jours je peux encore travailler sous le plafond, ou combien en poser | 🆕 | Sur l'année projetée, au tarif moyen des missions ; l'an passé contre son plafond (prorata compris) ; alerte des deux années de suite. La carte « Tes seuils » de la Trésorerie compte ses jours à la même règle |
| Ce qui reste d'une journée facturée, par mission | 🆕 | Remplace « Ce qu'une journée te rapporte » : TJM HT → ce qui reste à te verser au taux légal du mois qui vient, et dès la fin de l'ACRE ; détail au clic |
| Jours à facturer, tarif plancher, objectif en net | 🟢 plus juste | Au taux légal de chacun des douze mois à venir ; « Changer mon besoin » → Réglages › Réserve |
| Ce qu'on me doit, par retard ; l'an passé | 🆕 à l'écran | Calculés au lot 50, phase B, affichés ici ; « Voir la facture en retard » → Factures |
| Ce que chaque mission rapporte ; d'où vient ce que j'encaisse | 🟢 | Gardés, restylés d'après la maquette (table, barre de la planche) ; sur l'année en cours |
| Changer l'année de l'Analyse depuis l'en-tête de l'écran | ⚠️ déplacé | La commande d'année quitte l'en-tête (`ChoixAnnee`) pour la carte du bénéfice, qu'elle seule gouverne ; elle ne déplace plus le mois de l'application |
| CA facturé, encaissé, à encaisser en tuiles ; résultat projeté | 🚫 décidé | Maquette v2, « Ce qui part » ; le résultat projeté (sans impôt au barème) est remplacé par le projeté du bénéfice, qui le compte |
| Clic sur un mois → composition (réalisé par mission, encaissé par facture) | 🚫 décidé, **à confirmer** | Partie avec « Facturé et encaissé ». Aucun autre écran ne donne l'encaissé d'un mois facture par facture : signalé dans la liste de sortie |
| Tarif effectif, « perdu par journée » | 🚫 décidé | Décision 27 |
| Ce que le mois devrait rapporter (prévu contre retenu) | 🟢 gardé hors maquette | La maquette ne la range nulle part ; la seule carte qui lise le mois. En pied de l'Analyse, ancien habillage, à trancher |

## 29/11 — Obligations : un prélèvement déclaré est « en cours »

Demandé le 29/11 : une déclaration faite dont on attend le prélèvement ne
reste plus « à faire ». L'ancienne version ne le distinguait pas non plus : sa
carte « Échéances reçues » disait « À payer » puis « En retard » de tout appel
non payé, déclaré ou non.

| Fonction | Verdict | Détail |
|---|---|---|
| Voir qu'un prélèvement déclaré n'attend plus que le débit, et quand | 🆕 | Ligne « ◐ En cours » et « Déclarée le …, prélèvement attendu le … » ; dossier URSSAF et TVA idem. URSSAF et TVA (CA3, CA12) seulement : leur déclaration vaut ordre de paiement (`PRELEVEE_SUR_DECLARATION`) |
| Compter ce qui reste à faire (titre, rail, « À faire » du Pilote) | ⚠️ changé | Ne compte plus un prélèvement en cours, ni après sa date (« À pointer », comme l'impôt) : aucun geste ne l'attend |
| Pointer un prélèvement passé | 🟢 | « Enregistrer le paiement », inchangé, sur l'appel ; sans appel saisi (une CA3 déposée), « Saisir le paiement » |
| Ordre de « À faire et à venir » | ⚠️ changé | Par palier (geste, en cours, à venir), puis par date ; c'était la date seule |
| Le dû, la Trésorerie | 🟢 inchangé | L'appel en cours y reste jusqu'au paiement noté |
| Calendrier `.ics` | 🟢 | Le jour du prélèvement en cours y reste |
| Accord avec « Échéances reçues » (`obligations.accord.test.ts`) | ⚠️ seconde différence voulue | L'appel d'une déclaration faite : « en cours » avant sa date, « à pointer » après, là où la carte disait « À payer », « En retard » |

## 4/12 — Lot 52 : le Pilote en quatre réponses

| Fonction | État | Ce qui change |
|---|---|---|
| Actions rapides (huit gestes, personnalisables — lot 38) | ⚠️ changé | **Retirées du bureau.** « Nouvelle facture », « Pointer un encaissement », « Ajouter une dépense », « Activité & congés » vivent dans « + Nouveau » ; « Télécharger le CRA » dans Activité › compte rendu ; « Télécharger une facture » à l'écran Factures ; « Importer un relevé » à la Trésorerie ; « Mes données » en Réglages. Au téléphone, quatre gestes sous le chiffre (ma journée, achat en photo, compte rendu, facture du mois). **Plus de personnalisation** : le catalogue n'existe plus (rien n'était persisté) |
| Pointer un encaissement, pointer un paiement, depuis la pastille d'une ligne du flux | 🟢 déménagé | Du Pilote à la Trésorerie › « Le flux du mois » ; `#/pilote/encaissements` et « + Nouveau » inchangés |
| Flux d'un autre mois (navigateur de mois) | 🟢 déménagé | À la Trésorerie, dans l'en-tête de la carte du flux ; le Pilote n'a plus de commande de période |
| Carte Santé (cinq constats, phrase, autonomie) | ⚠️ changé | Les constats viennent des mêmes sujets : « À faire » les porte un par un ; l'autonomie passe dans le héros ; la phrase de synthèse en une ligne disparaît |
| Décisions du jour | 🟢 renommé | « À faire », dans la grille des quatre cases |

### Lot 54 — Graphiques (4/12)

Aucune fonction ajoutée ni retirée. Deux contrôles automatiques nouveaux (`verifier:palette`, `verifier:graphes`) ; le détail est dans `AUDIT-GRAPHES-ET-INDICATEURS.md`.

### Lot 55 (4/12)

Fonctions ajoutées : « Clôturer le mois » (constat en quatre étapes), création d'une pièce « autre » depuis Obligations › Pièces à fournir. Fonctions déplacées sans perte : tous les gestes d'une facture (revoir, corriger la date d'envoi, avoir, pièce jointe, supprimer le brouillon) passent dans le détail de la ligne ; la saisie des trois simulateurs et leur résultat changent de gabarit, pas de contenu.

### Lot 55 bis (4/12)

Fonctions ajoutées : ancrer le solde par un aperçu confirmé (Réglages › Réserve) ; saisir des mouvements du compte — frais, intérêts, versement à soi, autre (Trésorerie › Banque › « Mouvements du compte »). Le schéma passe à 30 : une liste de premier niveau, vide à la migration, solde identique avant et après. Un relevé se rapproche aussi d'une saisie du compte (plus de double compte) ; les échéances échues se pointent d'un geste, tout ou rien ; l'écart avec la banque se lit au Relevé. Aucune fonction retirée.

### Lot 52 bis (6/12)

Aucune fonction perdue. La case des échéances du Pilote lit la liste d'Obligations : une ligne par période, avec son état de déclaration (« à déclarer », « déclarable le … », « en cours », « en retard »), les retards et les montants inconnus (« — ») compris ; les pièces, formalités et lignes non suivies en sont écartées.

### Lot 54 bis (6/12)

Rien : aucune fonction ajoutée ni retirée. Les barres du dû nomment leurs segments et la liste de « Ce qui est dû » change d'ordre (impôt en tête) ; tout ce qui s'y lisait s'y lit encore.

### Lot 52 ter (6/12)

Fonction retirée sur décision du propriétaire : lire le flux d'un autre mois depuis la Trésorerie (navigateur « ‹ mois › »). Le constaté d'un mois passé reste lisible dans la vue Année ; les périodes passeront à l'Analyse (planche à venir). Note « levier → » d'« À faire » retirée ; ses trois conseils sont dans le contexte.

### Lot 52 quater (6/12)

Fonction retrouvée : le flux d'un mois passé (encaissé, échu non encaissé, sorti, versé), à l'Analyse au pas « Mois ». Fonction déplacée : la vue Année de la Trésorerie (disponible de l'année, entrées et sorties, capacité de versement) vit dans l'Analyse et suit sa période ; `#/tresorerie/annee` y mène. Fonction nouvelle : les jours de repos de l'année (Réglages › Activité), qui fixent l'objectif en jours du Pilote et le TJM plancher — l'ancienne application n'en avait pas, son plancher comptait tout jour non posé. Aucune fonction perdue.

### Lot fiscal (6/12)

Fonctions nouvelles : pensions alimentaires, réductions et crédits d'impôt, plafonnement du quotient familial, CFE provisionnée au douzième — l'ancienne application n'en avait aucune. Fonction déplacée : le foyer fiscal passe de « Paramètres fiscaux » à « Impôt ». Comportement changé, sur décision du propriétaire : au barème, un foyer incomplet fait s'abstenir le versable au lieu de compter l'impôt pour zéro. Aucune fonction perdue.

### Lot 43 (6/12) — micro-BNC ou déclaration contrôlée

Fonction nouvelle : le comparateur micro-BNC / déclaration contrôlée, en Simulateurs. L'ancienne application n'en avait pas. Il reprend les recettes encaissées, les achats payés de l'année (TVA récupérée déduite), l'avis de CFE et le foyer, et compare ce qui reste dans chaque régime ; cotisations au réel sur le barème TNS après la réforme de l'assiette (`bareme/tns.ts`). S'abstient sous l'ACRE, hors Cipav, pour une activité BIC, et quand le foyer manque (avec le chemin vers Réglages › Impôt). L'onglet « Compte pro & banque » du handoff est sorti du plan le 12/11 (la banque passe sous Trésorerie). Le poids des frais sur Achats (F8) a sa ligne, lot 43 bis. Aucune fonction perdue.

### Lot 44 (6/12) — la semaine sur le Pilote, le compte rendu par courriel

Le « brief du lundi » du handoff (un courriel à 8 h) n'existait pas dans l'ancienne application ; FREEL n'a pas de service d'envoi. Ce qu'il apportait, la semaine d'un coup d'œil, est une case du Pilote : « Cette semaine », planning du lundi au vendredi et factures attendues sur le compte. Le compte rendu d'activité part par courriel sans serveur : menu « Partager » du téléphone avec le PDF, sinon lien `mailto:` (texte vouvoyé, il part chez le client) et PDF téléchargé à côté. La comparaison N−1 était déjà à l'Analyse. L'envoi de la facture reste au lot 47, en pause. Aucune fonction perdue.

### Lot 43 bis (7/12) — le poids des frais sur Achats

Fonction nouvelle : l'ancienne application ne disait pas à un micro-BNC ce que pèsent ses frais face à l'abattement. Achats porte une bande « Poids de tes frais · exercice N » : la jauge du comparateur (composant partagé), les frais de l'exercice rapportés aux recettes encaissées, et le point d'équilibre du comparateur (même prérempli, même calcul), avec un lien vers lui. Quand le comparateur s'abstient (ACRE dans l'année, foyer incomplet), la bande garde la jauge et dit son motif. Fonction retirée **en franchise de TVA** (décision du propriétaire du 6/12, « comme l'audit », F8) : la tuile « TVA déductible », la colonne « dont TVA » du registre et le sous-titre sur la TVA ; l'autoliquidation reste en bandeau et au détail de la dépense.

## Lot 68 (11/12) — la valeur à déclarer

| Fonction | Verdict | Détail |
|---|---|---|
| Lignes de la déclaration de TVA, case par case | 🟢 nouveau | L'ancienne donnait la TVA collectée et déductible du trimestre. La nouvelle donne chaque case de la CA12 (3517-S-SD 2026) ou de la CA3 (3310-CA3-SD 2026) à l'euro, d'où vient chaque montant, pièces dépliables ; elle s'abstient au lieu d'additionner du connu |
| Ligne A3 (achats de services à un prestataire étranger) | 🟢 corrigé | Union et hors Union sur la même ligne (notice 2026 : CGI 259-1° et 283-2) ; l'application laissait les achats hors Union « à confirmer » |
| Montant de la CA12 | 🟢 corrigé | Acomptes déduits, au centime (la case 56 en est l'arrondi) ; il était annoncé avant eux |

## Lot 69 (11/12) — le passage à la TVA

| Fonction | Verdict | Détail |
|---|---|---|
| Date du passage à la TVA en cours d'année | 🟢 corrigé | Au jour du dépassement depuis 2025 (CGI 293 B, III ; rescrit BOI-RES-TVA-000198 du 28/05/2025), plus au premier du mois ; l'ancienne version ne datait rien |
| Régime d'une recette | 🟢 corrigé | Au mois de la prestation (CGI 269, 1-a bis), plus à l'encaissement : la mission d'avant le passage réglée après ne doit pas la TVA |
| TVA portée par une facture rédigée après le passage | 🟢 corrigé | Selon le mois couvert, plus le jour de rédaction : une facture d'une prestation d'avant ne porte plus 20 % (la mention rendrait la TVA due, CGI 283-3) |
| Déduction des dépenses | 🟢 corrigé | Au jour de paiement |
| Provision de TVA | 🟢 corrigé | Les prestations d'après le passage encaissées sans TVA y entrent, en dedans du reçu |
| Geste « TVA à ta charge » | ⬜ lot 69 bis | Planche au propriétaire d'abord |

## Lot 69 bis (11/12, en cours) — la TVA due non portée

| Fonction | Verdict | Détail |
|---|---|---|
| Prestation d'après le passage sans TVA | 🟢 corrigé | Une définition pour le compteur, le dossier et la provision : une TVA de 0 compte comme absente ; facture annulée ou avoir exclus |
| Rattachement d'un paiement de TVA | 🟢 corrigé | À une obligation, une seule : le lien posé depuis le dossier, sinon la limite la plus proche du mois ; validé à l'entrée d'un fichier (grammaire fermée) |
| Acomptes payés dans la provision | 🟢 vérifié | Déjà retranchés ; test nommé |
| Schéma | 🟢 36 | `Recette.tvaEnDedans`, `Echeance.obligation` ; une version antérieure refuse le dossier plutôt que de calculer sans eux |
| Geste « TVA à ta charge » | 🟢 nouveau | Planche validée le 11/12 : annotation `tvaEnDedans` (taux, jour), document inchangé, hors-taxes et TVA dérivés au mois d'encaissement d'origine ; se défait ; l'avoir la reprend. L'ancienne version n'avait aucun équivalent |

## Lot 30 (12/12) — fonctions ajoutées ou changées

| Fonction | État | Note |
|---|---|---|
| Poser une plage de congés sur des jours travaillés | 🟢 **changée** | Demande d'abord (« N jours portent du travail saisi ») ; « Retirer le travail et poser » ou « Annuler » — l'ancienne posait sans rien dire (`joursContredits`) |
| Trancher un congé posé et travaillé | 🟢 **nouvelle** | Bandeau au planning, ligne « À faire » ; « Garder le travail » / « Garder le congé » (`congesTravailles.ts`) — l'ancienne ne rapprochait pas les deux |
| Nom de famille de l'exploitant | 🟢 **une seule saisie** | Au Profil seulement ; le dossier de la CA3 y mène au lieu de le redemander |
| Contrôle clavier et arbre d'accessibilité | 🟢 **nouveau** | `verifier:accessibilite` dans `verifier` ; NVDA / VoiceOver réels restent au propriétaire |
| « Annuler » après avoir tranché un congé travaillé | 🟢 **nouveau** (lot 30 bis) | Le bandeau garde le dernier geste et le défait (`annulerAuPinceau`) |
| Simulateur d'impôt sur le revenu | 🟢 **part des faits** (lot 30 bis) | Prérempli avec l'encaissé de l'année choisie, au lieu d'un champ vide |

## 14/12 — Lot 71 : les fériés d'Alsace-Moselle

| Fonction | État | Note |
|---|---|---|
| Choisir les jours fériés (France / Alsace-Moselle) | 🆕 | L'ancienne version ne connaissait que le calendrier général. Réglages › Activité ; le planning, le CRA, la semaine du Pilote, le pinceau, les congés et le TJM plancher sautent le Vendredi saint et le 26 décembre en Alsace-Moselle (schéma 37, `entreprise.zoneFeries`) |

## 15/12 — Lot 70 : indicateurs, Synthèse, versements du mois

| Fonction | État | Note |
|---|---|---|
| Synthèse de l'entreprise, imprimable (CA HT fait et prévu, ce qui reste tout payé, prochaine déclaration, clients, carnet, solidité, deux ans mois par mois, repère HCSF) | 🆕 | `#/synthese`, lien depuis le Pilote ; impression par le navigateur. Le « Rapport PDF » de l'Analyse reste |
| Indiquer ce qu'on s'est versé, mois par mois | 🆕 | Analyse › « Rémunération : capacité et versé » : toucher un mois → ses versements, « Ajouter un versement » (si aucun relevé ne couvre le mois), débits du relevé à trancher (« versement à moi », « mis de côté pour l'impôt ») ; une saisie doublée par une ligne du relevé se remplace en une écriture |
| Créer une dépense depuis une sortie du relevé | 🆕 | Relevé : « C'est un achat : créer la dépense » sur un débit qu'aucune écriture n'explique ; le formulaire s'ouvre prérempli et rapproché |
| Les cinq chiffres de l'année au Pilote | 🆕 | Case « Ton année » : CA HT encaissé et projeté, résultat net après impôt à date et projeté, comparaison à l'an passé |
| Encours et TVA prévue dans « À faire » | 🆕 | Une ligne « à encaisser, dont en retard », une ligne « TVA due dès <mois> » si le planning se réalise |
| TJM pour l'objectif | 🆕 | Analyse, à côté du TJM plancher ; absent sans objectif |
| Émettre la facture du mois quand un brouillon existe pour ce payeur | 🔄 | T6 : l'émission en un clic se refuse (Facturier, Rédaction, Clôture) et propose « Reprendre le brouillon » ; un brouillon sans mois bloque tous les mois du payeur (décision du 18/12) |
| Filtre « À encaisser » des factures | 🔄 | Compte émises, envoyées et en retard, comme la tuile du même nom (il ne comptait que les « à envoyer ») |
| Prochaine déclaration (Synthèse) | 🔄 | Choisie parmi les étapes datées ; celles dont le jour manque sont signalées à part (« Date à préciser ») |

## 19/12 — Lot 72 : la version banque de la Synthèse

| Fonction | État | Note |
|---|---|---|
| Dossier pour une banque, imprimable en une page (identité, revenu imposable par année et revenu retenu, CA mois par mois, mission et planning, clients, comptes, capacité d'emprunt, pièces à joindre) | 🆕 | `#/synthese/banque`, bouton « Version banque » de la Synthèse ; impression par le navigateur, rien d'externe. L'ancienne version n'en avait pas |
| Estimer une capacité d'emprunt (crédits en cours, taux, durée, apport) | 🆕 | Panneau de la version banque. Les saisies ne sont pas des faits : rien n'est enregistré. Sans taux saisi, pas de montant ; la durée est bornée par le barème du HCSF (25 ans, hypothèse) |
| Ce qui reste, tout payé, de l'année (Synthèse) | 🔄 | « sur les mois entiers, … » au lieu de « dont … » |

## 19/12 — Lot 73 : l'irréversible et le faux de l'audit

| Fonction | État | Note |
|---|---|---|
| Annuler une facture par un avoir | 🔄 | L'avoir prend le numéro suivant de la suite et la date du jour, au lieu de recopier ceux de la facture. L'ancienne version ne produisait pas d'avoir numéroté |
| Rééditer un avoir | 🆕 | « Facture d'avoir » qui renvoie à la facture annulée ; refusée si la facture n'est plus au livre |
| Rappel de l'émission électronique (01/09/2027) | 🆕 | Obligations et À faire, six mois avant ; éteint par le jour noté dans Réglages › Facturation (schéma 38) |
| Objectif en jours (Pilote) | 🔄 | Renommé « Capacité » ; « à trouver » borné ; l'année suivante en décembre |
| Seuils de TVA franchis | 🔄 | Une phrase datée au lieu d'un anneau ou d'une jauge au-delà de 100 % |
| Simulateur d'impôt sur le revenu | 🔄 | Calculé dans le foyer saisi, comme le comparateur et la provision ; l'ancienne version comptait une part |

## 19/12 — Lot 74 : le Pilote par questions

| Fonction | État | Note |
|---|---|---|
| Décisions du jour (Pilote) | 🔄 | En tête, la plus urgente d'abord, trois en vue et le reste replié ; plus de seconde liste des échéances au Pilote (elles sont dans Obligations) |
| Ce qu'on peut se verser (Pilote) | 🔄 | Le tenable en chiffre héros, le plafond du mois dessous, le solde daté de son relevé ; la répartition du solde repliée, entière |
| Clôture du mois depuis le Pilote | 🆕 | Du 25 au 5, l'avancement des quatre étapes et le lien vers l'étape, sur le bon mois |

## 19/12 — Lot 75 : le texte qui oriente

| Fonction | État | Note |
|---|---|---|
| Jours du mois (plan de charge) | 🔄 | Le mois en cours sépare ce que porte le planning de ce qui est fait ; « travaillés » seulement pour un mois passé |
| Planning de la semaine au téléphone | 🔄 | Une ligne par jour, les noms entiers, au Pilote et dans Activité |
| Geste « TVA à ta charge » | 🔄 | Renommé « Payer la TVA moi-même » ; même calcul, même écriture |

## 19/12 — Lot 76 : Activité, ce qui sert

| Fonction | État | Note |
|---|---|---|
| Poser une plage de congés (formulaire du / au) | ❌ | Retirée sur décision du propriétaire (37) : le pinceau « Congé » pose une plage d'un glissé, la semaine d'un raccourci ; « + Nouveau › Congés » le met en main |

## 21/12 — Lot 77 : les mots justes (décision 38)

| Fonction | État | Note |
|---|---|---|
| Bénéfice de l'année | ✅ | Deux nombres au lieu d'un « résultat net » qui changeait de sens : avant impôt (comptable), puis après impôt sur le revenu, partout dans cet ordre |
| Vocabulaire | ✅ | Trésorerie de sécurité, carnet de commandes, TVA due, CFP ; « Tu peux te verser » gardé (« prélèvement » refusé) — `docs/GLOSSAIRE.md` |
| Rien de retiré | ✅ | Aucune fonction ne part : des mots, un ordre, un nombre de plus (l'avant-impôt) |

## 21/12 — Lot 78 : un chiffre, une règle

| Fonction | État | Note |
|---|---|---|
| Revenu par mois | ✅ | Une règle — les mois entiers — pour l'Analyse, la Synthèse et la jauge du besoin |
| TJM moyen | ✅ | Pondéré par les jours au planning, pour les jours sous les seuils comme pour le CA cible |
| Rien de retiré | ✅ | Aucune fonction ne part : des règles alignées, des libellés qui nomment leur période |
| Bénéfice en tête (décision 39) | ✅ | L'après-impôt en tête, comme la maquette `analyse.html`, l'avant-impôt dessous ; le rapport PDF garde l'ordre du calcul, le gras passe à l'après-impôt |

## 21/12 — Lot 79 : le flux du mois

| Fonction | État | Note |
|---|---|---|
| Ce qui est à payer ce mois-ci | ✅ | La tête de la colonne ne compte plus le dû entier ; le reste se lit « à payer plus tard », le geste de pointage d'une échéance est inchangé |
| Rien de retiré | ✅ | Aucune fonction ne part : un total borné au mois, une note, une légende |

## 21/12 — Lot 80 : la liste de fin d'année

| Fonction | État | Note |
|---|---|---|
| Liste de fin d'année | ✅ | Nouvelle, demandée par le propriétaire (décision 40) ; l'ancienne version n'en avait pas |
| Décisions du jour (Pilote) | ✅ | Une échéance de la semaine passe devant ce qui n'a pas de date |
| Comparateur du versement libératoire | ✅ | Ne propose plus une année déjà fermée |
| Rien de retiré | ✅ | Une carte, un ordre, des dates |

## 21/12 — Lot 81 : un mouvement du compte ne compte qu'une fois

| Fonction | État | Note |
|---|---|---|
| Rapprocher un prélèvement de son échéance | 🟢 nouveau | Un geste écrit la date et le montant payés, et le lien ; « Défaire » le reprend. L'ancienne appariait seule, sans trace |
| Repasser une échéance à payer, la supprimer | 🟢 | La ligne du relevé qui la portait revient à traiter ; elle serait restée rapprochée à rien, et l'argent hors du solde |
| Rapprocher un encaissement avec TVA | 🟢 corrigé | Le montant cherché était le hors-taxes : aucune facture avec TVA ne se retrouvait |
| Rapprocher le remboursement d'un avoir | 🟢 nouveau | Il n'avait aucun candidat |
| Rien de retiré | ✅ | Les cinq gestes du relevé restent |

## 21/12 — Lot 82 : à toi sur la facture reçue

| Fonction | État | Note |
|---|---|---|
| Ma part sur la facture reçue | 🟢 nouveau | Demandée par le propriétaire (décision 41) ; l'ancienne version ne la calculait pas |
| Option du versement libératoire (Réglages) | ✅ | Même règle du 30 septembre que le comparateur ; rien ne change à l'écran |
| Rien de retiré | ✅ | « Te verser, ce mois-ci » reste tel quel |

## 21/12 — Lot 83 : un virement perso qui comprend de l'impôt

| Fonction | État | Note |
|---|---|---|
| Dire ce qu'un versement comprend d'impôt, et de quelle année | 🟢 nouveau | L'ancienne ne connaissait que le salaire simulé |
| « Mis de côté pour l'impôt » | 🟢 remplacé | Une part égale au virement dit la même chose ; les lignes déjà classées sont converties, sans changer un total (schéma 39) |

## 21/12 — Lot 84 : le relevé classe ce qui est sûr

| Fonction | État | Note |
|---|---|---|
| Rapprochement automatique (`reconcileTransactions`) | 🟢 repris, autrement | L'ancienne appariait par ressemblance, sans trace. Ici, deux signes à la fois, une trace sur la ligne (`classement`), et « Annuler » défait tout ce qui a été écrit |
| Règles de classement | 🟢 nouveau | Nées d'une réponse, relues et effacées dans Réglages › Trésorerie & versements (schéma 40) |
| Repas, avec la photo du ticket | 🟢 nouveau | Catégorie « Repas » ; le taux se lit sur le ticket, il n'est pas supposé |
| Cotisation d'une période pas encore déclarée | 🟢 nouveau | Déclarée et payée d'une réponse, au montant débité ; la date de la déclaration reste à compléter |

## 22/12 — Lot 85 : l'Analyse en trois onglets

| Fonction | État | Note |
|---|---|---|
| Tout ce que portait l'Analyse | 🟢 gardé | Chaque carte est derrière sa ligne : parts, projeté, N−1, disponible, à encaisser, seuil, CA prévu, TJM, jours à travailler, clients et missions, détail d'un mois. Le taux de prélèvement est dans le volet du bénéfice |
| Entrées et sorties par nature, balance par mois ou cumulée | 🟢 nouveau | L'ancienne montrait un solde, sans dire de quoi le mois était fait |
| Le versable d'un mois, impôt compris | 🟢 corrigé | L'ancienne capacité s'arrêtait avant l'impôt |
| Encaissé et réalisé en cumul | 🟢 nouveau | Avec l'attendu en pointillé : remplace la courbe « prévu et encaissé » de `mouvements.html`, 5, dont la ligne est retirée (propriétaire, 22/12) |

## 22/12 — Lot 86 : le texte derrière un « i »

| Fonction | État | Note |
|---|---|---|
| Explications des écrans | 🟢 gardé | Aucune retirée : au clic, au clavier, et lues par un lecteur d'écran. À l'impression de la Synthèse, elles s'écrivent en clair |

## 22/12 — Lot 87 : le Pilote, un seul montant à te verser

| Fonction | État | Note |
|---|---|---|
| Ce qu'on peut se verser (Pilote) | 🔄 | Ta part sur la facture reçue, puis l'encore versable. Le tenable se lit dans « Ton compte » ; le plafond du mois et la courbe à douze mois, à la Trésorerie |
| Répartition du solde (Pilote) | 🟢 gardé | La barre et ses pourcentages dans « Ton compte » ; le détail à la Trésorerie, au lieu d'une redite |
| Occupation, capacité de l'année, de l'année suivante en décembre | 🟢 gardé | Derrière « Chiffre d'affaires encaissé » |
| Clôture du mois, paiements attendus | 🟢 gardé | Deux lignes de « Cette semaine », qui s'ouvrent |
| Générer un compte rendu d'activité depuis le Pilote | 🟢 nouveau | Le bon mois, déjà choisi |
| Nommer la facture à décaler pour rester sous le seuil | 🆕 | L'ancienne alertait sur le seuil, sans dire ce qui le faisait passer |

## 22/12 — Lot 88 : le relevé dans « À faire »

| Fonction | État | Note |
|---|---|---|
| Savoir, dès l'ouverture, que des lignes du relevé attendent une réponse | 🆕 | Un groupe du Pilote, qui mène aux questions seules, dans la Trésorerie ; il ne se comptait qu'à la Trésorerie |

## 22/12 — Lot 89 : Obligations, ce qu'il y a à faire et quand

| Fonction | État | Note |
|---|---|---|
| Échéancier de l'année | 🔄 | Un calendrier à un mois par case, au lieu d'une frise par organisme |
| Déclarer, payer, corriger, supprimer, repasser à payer, annuler une déclaration | 🟢 gardé | Dans le dossier, repris un à un par `Obligations.gestes.test.tsx` |
| Obligations faites | 🟢 gardé | S'ouvrent depuis le calendrier ; la liste ne garde que ce qui reste |
| Saisir une échéance, une série, le solde d'un avis | 🟢 gardé | Par « + Nouveau › Échéance » |
| Reste à payer en tête de la liste repliée | ⚠️ retiré | Le dû se lit au Pilote et à la Trésorerie : pas de redite |
| Fichier de calendrier | 🟢 gardé | « Mettre dans mon agenda » |
| Dire de quelle période est un paiement URSSAF | 🆕 | À la saisie, sur le relevé, et pour les anciens paiements |
| Livre des recettes, TVA, DES ; pièces pour les clients | 🟢 gardé | Derrière « Registres » et « Pièces pour tes clients » |

## 22/12 — Lot 90 : la Trésorerie

| Fonction | État | Note |
|---|---|---|
| Solde du compte et ce qui est à payer dessus | 🟢 gardé | L'anneau, puis la composition de chaque part au clic |
| Savoir ce qui est déjà payé, et retiré | 🆕 | Dans la composition de l'impôt et de la TVA ; rappelé pour l'URSSAF et la CFE |
| Prévision du compte | 🔄 | Par année et par mois, « à toi » et provisions séparés ; la courbe du disponible reste à l'Analyse |
| Essayer une fin de mission plus tôt, un prospect signé | 🟢 gardé | « Et si ? », rien n'est enregistré |
| Jour le plus bas, temps pour retrouver une mission | 🆕 | — |
| Pointer un paiement, payer, déclarer | 🟢 gardé | Dans le volet du mois et de la part ; mêmes formulaires qu'aux Obligations |
| Seuils de CA de l'année | 🔄 déplacé | Au Pilote et à l'Analyse, qui les portaient déjà |
| Mouvements du compte, notés à la main | 🟢 gardé | Au bas de « Tous les mouvements » |

## 22/12 — Lot 91 : impôts et cotisations de l'année

| Fonction | État | Note |
|---|---|---|
| Prévu et payé par charge, sur l'année | 🟢 nouveau | Rattaché à l'année des encaissements ; ce qui a été payé pour l'année d'avant est dit derrière le « i » |
| Contrôle des paiements | 🟢 nouveau | Retard, écart avec le calcul, débit à confirmer, avis manquant ; chacun mène à Obligations ou au relevé |

## 22/12 — Lot 97 : la page Réglages

Aucune fonction retirée. Chaque réglage des neuf anciennes sections a été pointé un par un avant de coder.

| Fonction | État | Où |
|---|---|---|
| Nom, SIRET, adresse, nom de famille, prénom | 🟢 déplacé | Profil → Identité |
| Type, début, caisse, ACRE, versement libératoire, périodicité, barème et ajout d'une période | 🟢 déplacé | Profil et Paramètres fiscaux → Régime et cotisations |
| Numéro de TVA, régime, rythme, débits, option | 🟢 déplacé | Trois sections → TVA |
| Objectif de CA, besoin, repos, jours fériés | 🟢 déplacé | Trésorerie & versements et Activité → Objectifs de l'année |
| Foyer fiscal, sept faits | 🟢 déplacé | Impôt → Foyer fiscal ; la situation s'efface toujours |
| Envoyer, charger, états précédents, reprise de l'ancienne application, effacements, changer de projet | 🟢 déplacé | Même écran, repliés sous leur nom |
| Se reconnecter, recharger la page | 🆕 | Un bouton là où une phrase le demandait |
| Compte effacé, illisible, revenu en arrière | 🆕 | Une carte « À choisir » ; rien ne part tout seul, comme avant |
| Ce qui reste à régler | 🆕 | « À régler » |

## 22/12 — Lot 92 : l'Analyse refaite

| Fonction | État | Note |
|---|---|---|
| Prévu en face de l'encaissé, et d'où vient l'écart | 🟢 nouveau | Le rythme des missions moins les congés de l'année, payé au délai de chaque client ; chaque cause mène au planning ou aux factures |
| Régler ses jours de congés par an | 🔄 | Toujours dans Réglages › Activité, et maintenant sous le graphe : un seul nombre pour les deux |
| Factures à encaisser, par ancienneté | 🟢 gardé | La planche la retirait comme redite de Factures ; vérifié avant la PR, aucun autre écran ne range ce dû par ancienneté du retard |
| Payé et points à vérifier de l'année, au trimestre et au mois | 🟢 gardé | Au pied de la liste ; le détail par part se lit sur l'année |
| Flux d'un mois passé | 🔄 | Sous le graphe des entrées et sorties, au toucher d'un mois |

## 22/12 — Lot 93 : Obligations en trois vues

Vérifié fonction par fonction avant de coder, à la demande du propriétaire.

| Fonction | État | Note |
|---|---|---|
| Déclarer, payer, corriger, supprimer, repasser à payer, annuler, dire non concerné, régler l'ancien | 🟢 gardé | Tous dans le dossier, repris un à un par `Obligations.gestes.test.tsx` |
| Calendrier d'une année | 🔄 | La roadmap ; les années restent au choix |
| Dossier d'une démarche faite, et chaque acompte d'impôt | 🟢 remis | La planche réunissait les acomptes sans les ouvrir ; chaque forme ouvre le sien, l'adresse directe marche |
| Paiement URSSAF sans période ; livre des recettes à compléter | 🟢 remis | En lignes d'« À faire » |
| Paiement attendu, à pointer | 🟢 remis | « À suivre », sous ce qui est à faire |
| « Aucune échéance saisie » et « Saisir une échéance » | 🟢 remis | — |
| Montant au centime | 🟢 remis | Liste et dossier ; la roadmap arrondit à l'euro |
| État et date de chaque pièce ; « Une autre pièce » | 🟢 remis | À jour, à renouveler, expirée, provisoire, valable jusqu'au |
| Fichier de calendrier | 🟢 gardé | « Mettre dans mon agenda », sur la roadmap |
| Livre des recettes, TVA, DES | 🟢 gardé | « Documents », mêmes adresses |

## 22/12 — Lot 94 : Simulateurs, un à la fois

Relevé fait avant de coder, à la demande du propriétaire (« pas de perte de fonction »).

| Fonction | État | Note |
|---|---|---|
| Estimer l'impôt d'une année, chiffre d'affaires rempli | 🟢 gardé | L'année en cours compte aussi le prévu |
| Changer parts, situation, autres revenus, PER, pensions, réductions, crédits | 🟢 gardé | Les quatre derniers et la situation se déplient ; « Revenir à tes données » |
| Seuils des tranches, source et date de relevé | 🟢 gardé | « Seuils et source » |
| Comparer barème et versement libératoire | 🟢 gardé | « Le calcul », sous la réponse |
| Plafond de revenu fiscal de référence | 🔄 | Comparé au revenu du foyer : l'écran répond au lieu de prévenir que l'éligibilité n'est pas vérifiée |
| Comparer micro et frais réels, seuil d'équilibre, date de l'option | 🟢 gardé | — |
| Frais réels sur une année en partie sous l'ACRE | 🆕 | Refusé jusque-là |
| Calculer sa CFE d'après la base et le taux de l'avis | 🟢 gardé | Remplis d'après la commune du siège, modifiables |
| 1447-C de l'année de création, « Saisir l'échéance », avis déjà compté | 🟢 gardé | — |
| CFE réduite de moitié la première année | ⚠️ retiré | Fausse : la base minimum est due entière |
| CFE de l'an prochain | 🆕 | — |

## 22/12 — Lot 95 : la page Factures en trois parties

Vérifié fonction par fonction avant de coder, à la demande du propriétaire : rien
ne disparaît.

| Fonction | État | Note |
|---|---|---|
| Suivre ses factures, avec FREEL ou un autre logiciel | 🟢 une seule liste | La liste des lignes du planning se réduit à « À facturer » ; une fois émise, la facture rejoint les parties |
| Filtrer par état | 🔄 | Les parties pliables remplacent les six pastilles ; « Écarts » est dans « Un souci » |
| Filtrer par client, par mission | 🆕 | Bureau et téléphone ; l'adresse `#/factures/client-<nom>` est lue |
| Encaisser, marquer envoyée, corriger la date, relancer, revoir, reprendre, supprimer un brouillon, annuler par un avoir | 🟢 gardé | Un geste visible par ligne, les autres au détail. « Enregistrer le règlement » et « Encaissée le… » s'appellent tous deux « Noter le paiement » |
| Pièce jointe, TVA à ta charge (fixer, défaire) | 🟢 gardé | Au détail ; « Payer la TVA moi-même » sur la ligne |
| Corriger une facture d'un autre logiciel, voir le planning du mois, facture complémentaire, rattacher à son mois | 🟢 gardé | Au détail, et sous la ligne à facturer |
| Facture du mois : émettre, ajuster, rédiger, reprendre le brouillon, travaillé non facturé | 🟢 gardé | Carte « À facturer », le mois à côté du titre |
| Dire les missions d'une facture | 🆕 | Écrites à l'émission (schéma 43), déduites pour les anciennes |

## 22/12 — Lot 96 : la page Clients

Comparée champ par champ à l'onglet d'avant, avant d'être codée.

| Fonction | État | Où |
|---|---|---|
| Ajouter, modifier un client | ✅ | « Ajouter un client » (« + » au téléphone), « Modifier » sur la fiche |
| Pays, numéro de TVA, délai de paiement prévu | ✅ | « Ses coordonnées », avec courriel, adresse, SIRET et lieu habituel, qu'il fallait ouvrir le formulaire pour lire |
| Délai observé, le plus long, nombre de factures mesurées | 🟢 | « Ses paiements », avec le graphe |
| En attente ; alerte au-delà du délai habituel | 🟢 | « En attente de paiement », facture par facture ; l'alerte reste, à côté du retard sur l'échéance |
| Client présent sur des factures mais sans fiche | 🟢 | Dans la liste, avec « Créer sa fiche », son nom repris |
| Relancer, créer une facture à son nom, voir ses missions | 🆕 | Sur la fiche |

## 22/12 — Lot 99 : la Synthèse et la Version banque réunies

Comparées nombre par nombre aux deux pages d'avant, avant d'être codées.

| Fonction | État | Où |
|---|---|---|
| CA et bénéfice de l'année, projeté, comparaison à l'an passé | ✅ | Le graphe de « Ton activité » |
| Années en regard, depuis la création | 🟢 | Le tableau, avec le revenu imposable et la date de début |
| Carnet, trésorerie, clients, seuils, prochaine déclaration, dates à préciser | ✅ | Cinq parties repliables |
| Imprimer la page | ✅ | « Imprimer » ; les parties repliées s'ouvrent le temps du papier |
| Dossier pour une banque | 🟢 | « Emprunter », PDF de trois pages au lieu d'une |
| Contrôles avant d'envoyer, calendrier des deux et trois ans, pièces à joindre | ✅ | Onglets Synthèse et Situation |
| Crédits en cours, taux, durée, apport | 🟢 | Onglet Projet, avec le prix, les frais, les travaux et le foyer ; enregistrés, ils ne l'étaient pas |
| Prévisionnel de l'année suivante, occupation, tarif moyen par exercice | 🆕 | Onglet Résultats |
| Repère de mensualité de la Synthèse (≈ 1 382 €) | ❌ retiré exprès | Il contredisait celui de la Version banque ; un seul reste, sur le revenu imposable |
| Phrase de résumé en tête de la feuille | ❌ retirée exprès | « trop de texte » (22/12) : les chiffres clés la remplacent |

## 23/12 — Lot 113 : le relevé se rapproche seul

| Fonction | État | Où |
|---|---|---|
| Écrire les lignes sûres | ✅ remplacé | Seul, à l'import et à l'ouverture ; « Annuler » reprend tout. « Tout rapprocher » reste quand on a repris, ou hors ligne |
| Marquer payée une facture trouvée au relevé | ✅ | Inchangé : un clic, au relevé ou au Pilote |
| Classer une dépense en repas, matériel, logiciel | ✅ rétabli | En un clic sous la question ; les autres catégories sous « Autre » |
| Changer la catégorie d'un achat rapproché | 🆕 | Sur sa ligne |
| « Annuler » d'une ligne | ✅ renommé | « Changer de rubrique » : la question revient |
| Classer d'un coup les achats d'un commerçant | 🆕 | « Achats sans catégorie » |
| Retirer des dépenses que la banque n'a jamais montrées | 🆕 | « Pas sur ton relevé », après confirmation |
| Ajouter la TVA d'une facture notée sans | 🆕 | La question, quand le virement reçu vaut 20 % de plus |

## 23/12 — Lot 112 : le relevé rangé par rubrique

Comparé fonction par fonction avec l'écran du lot 111 avant de le remplacer.

| Fonction | État | Où |
|---|---|---|
| Importer, choisir le compte, voir l'écart avec la banque, noter un mouvement à la main | ✅ | Même page, sous le mois |
| Choisir la période | ✅ remplacé | Un mois à la fois, ‹ décembre ›, au lieu de l'année |
| Répondre ligne par ligne | ✅ réduit | « À vérifier » : les seuls doutes. Tout le reste se range et s'enregistre d'un bloc |
| Payé depuis ton autre compte, une facture à encaisser, un achat, un virement pour moi, des frais de banque, rien à voir | ✅ | « Changer de rubrique », sur n'importe quelle ligne, rangée ou non |
| « Cet achat revient » | ✅ | « Elle revient », à côté de « Autre dépense » |
| Annuler, défaire, changer la part d'impôt, retirer du relevé, ajouter la facture | ✅ | Au toucher de la ligne |
| Dépenses anticipées : les voir, en ajouter, les corriger, les arrêter | ✅ | Dans la colonne « prévu » de leur rubrique ; « Pas encore passé » pour les mois à venir |
| Écrire en une fois les lignes rangées | 🆕 | « Enregistrer », au relevé, à la Trésorerie |
| Marquer payée une facture trouvée au relevé | 🆕 | Pilote, un clic |

## 23/12 — Lot 111 : le rapprochement du relevé

| Fonction | État | Où |
|---|---|---|
| Importer, choisir le compte, l'année, voir l'écart avec la banque, noter un mouvement à la main | ✅ | Inchangé |
| Confirmer une écriture proposée, marquer une échéance payée, encaisser une facture, déclarer et payer une période URSSAF | ✅ | La réponse d'un clic, sous chaque question |
| « Sans contrepartie » | ✅ renommé | « Autre chose » › « Des frais de banque, un remboursement » ; sur un crédit, « Un remboursement, un apport » |
| « Ignorer » | ✅ renommé | « Autre chose » › « Rien à voir avec mon activité » |
| « Rémunération que je me suis versée », « Versement à moi, impôt compris » | ✅ réunis | « Un virement pour moi » : tout, ou une part pour l'impôt |
| Un achat avec sa pièce, un repas et son ticket | ✅ | La réponse d'un clic, ou « Un achat » |
| « La prochaine fois, le classer seul », à la création d'un achat | ✅ remplacé | « Cet achat revient » : chaque mois, trimestre ou année. Les règles déjà posées continuent d'agir, et s'effacent dans Réglages |
| Annuler, défaire, reprendre, changer la part d'impôt, retirer du relevé, être averti d'une échéance du même montant | ✅ | Au toucher de la ligne. Une ligne réglée à plusieurs se défait d'abord, puis se retire |
| Dépenses anticipées : les voir, en ajouter, les corriger, les arrêter | 🆕 | « Pas encore passé » ; Réglages › Trésorerie & versements |
| Plusieurs lignes pour plusieurs écritures ; payer avec ce qui reste sur l'autre compte | 🆕 | « Payé depuis ton autre compte » |
| Ajouter la facture d'un achat déjà rapproché | 🆕 | Sur la ligne, « Ajouter la facture » |

## 23/12 — Lot 110 : la page Missions

| Fonction | État | Où |
|---|---|---|
| Périodes à rythmes différents, à venir comprises | ✅ rétabli | Formulaire de mission, « + Ajouter une période » ou « Un mois par ligne » ; visibles sur les douze mois et dans la fiche |
| Plusieurs clients finaux dans une mission, chacun son rythme et son tarif | ✅ | Même formulaire, « + Ajouter un client final » ; une sous-ligne chacun sur les douze mois |
| Coordonnées d'un client final | ✅ rétabli | Son bloc, « Coordonnées » |
| Rythme d'une mission sans date de fin | ✅ corrigé | La période demande sa propre fin |
| Ouvrir une mission | 🟢 | La ligne ouvre sa fiche (`#/activite/missions-<id>`), « Modifier » le formulaire ; `#/activite/mission-<id>` ouvre toujours le formulaire |
| Modifier, clore, marquer perdue, supprimer, arrêter ou retirer un client | ✅ | Formulaire ; clore une mission finie et signer un prospect se font aussi depuis la fiche |
| Filtrer Toutes / En cours / Prospects / Terminées | 🟢 | Les groupes de la liste, avec leur compte ; les closes se replient |
| Fin annoncée, reconduction, à facturer, volume dépassé, tarif absent, client partagé, clients qui se succèdent | ✅ | L'état en mots et la fiche |
| Voir les douze mois passés | 🆕 | ‹ › |

## 23/12 — Lot 109 : un état à la fois

| Fonction | État | Où |
|---|---|---|
| Lignes et gestes des cinq écrans | ✅ | inchangés, sous le bouton de leur état |
| Voir deux états à la fois | ❌ retiré exprès | un seul se lit, le total des autres reste sur leur bouton (choix du propriétaire) |
| « Tout le relevé » depuis la Trésorerie | ✅ | sous les deux états, sans déplier |
| Imprimer « Ton activité » en entier | ✅ | toutes les listes sortent, même celles qu'on ne regarde pas |
| Une saisie commencée dans « Projet » | ✅ | gardée quand on regarde un autre sujet |

## 23/12 — Lot 108 : à qui va le compte rendu

| Fonction | État | Où |
|---|---|---|
| Compte rendu par client final | ✅ | Activité › Compte rendu ; distinct pour chaque agence |
| Compte rendu réuni pour l'agence | 🆕 | « Pour », le nom de l'agence |
| Choisir qui en reçoit un chaque mois | 🆕 | « Pour », interrupteur « Chaque mois » |
| Récapitulatif tous clients | 🟢 | « Tout le mois, pour toi » : aperçu, PDF, impression ; l'envoi est retiré exprès, il montrait chaque client aux autres |
| Envoyer, aperçu, PDF, imprimer, étapes, préciser un lieu, tâches par semaine | ✅ | inchangés |

## 23/12 — Lot 106 : le client d'une nouvelle mission

| Fonction | État | Où |
|---|---|---|
| Créer un client en créant sa mission | ✅ | Formulaire de mission : la fiche naît avec elle, son pays demandé |
| Retrouver le client d'une mission sans fiche | ✅ | Page Clients, « Pas de fiche », « Créer sa fiche » |

## 23/12 — Lot 103 : le contrôle final

Les onze pages réunies, `verifier:fonctions` passe en entier : relevé, lignes
incertaines, provisions, alertes, factures, compte rendu, deux appareils.
Comparées au matin du 22/12, toutes les écritures que les écrans appelaient
le sont encore, sauf `retirerAjustements`, remplacée au planning par
« Remettre comme prévu ».

## 23/12 — Lot 105 : l'import du relevé, au téléphone

| Fonction | État | Où |
|---|---|---|
| Importer un relevé, au téléphone | ✅ | En tête de « Sur ton compte », et dans « + Nouveau » ; il était sous l'anneau, ou dans « Tout le relevé » |
| « Importer » depuis le milieu du relevé | ✅ | Le formulaire vient à l'écran ; il s'ouvrait hors de vue |
| « Mouvements du compte », sans relevé | ✅ | À sa place, inchangé |

## 22/12 — Lot 100 : les fonctions clés, éprouvées de bout en bout

| Fonction | État | Preuve (`scripts/verifier-fonctions-cles.mjs`) |
|---|---|---|
| Importer l'export du compte | ✅ | Trois lignes nouvelles entrent, celle déjà connue ne double pas |
| Donner son avis sur une ligne incertaine | ✅ | URSSAF déclarée et payée, facture encaissée, versement à soi, CFE payée, chacune à la date de la ligne |
| Le paiement quitte les provisions | ✅ | URSSAF 7 926 → 3 793 €, CFE 214 → 0 €, solde 34 695 → 31 043 € |
| Les alertes suivent | ✅ | Le retard URSSAF disparaît du Pilote et d'Obligations ; les factures sans TVA restent signalées |
| Encaisser une facture, télécharger le compte rendu | ✅ | Fait dans le navigateur |
| Synchroniser deux appareils | ✅ | Le téléphone retrouve les mêmes faits, champ par champ, sur un serveur factice |

## 22/12 — Pilote, deuxième dessin

| Fonction | État | Note |
|---|---|---|
| Se verser ce qui restait d'un mois fini | 🆕 | « Pas encore versé de novembre » ; ce reste disparaissait le 1ᵉʳ du mois suivant |
| Ne pas payer deux fois une échéance déjà prélevée | 🆕 | « Vérifier », quand son débit attend au relevé, à la place de « Payer » |
| Toutes les décisions sans les déplier | 🟢 gardé | Au bureau, cinq en vue et le reste sous un pli ; au téléphone, les retards et une ligne pour le reste |
| Jusqu'à quand tenir le versement souhaité | 🔄 | « argent jusqu'en ≈ mars 2028 », la date de la Trésorerie |
| Tout le reste du Pilote | 🟢 gardé | Volets, CRA, clôture, synthèse, alertes : comparés un à un |

## 22/12 — Lot 102 : Achats

Relevé fonction par fonction avant de coder, à la demande du propriétaire.

| Fonction | État | Note |
|---|---|---|
| Saisir, corriger, supprimer un achat ; photo ; lien ; intégrité ; détacher | 🟢 gardé | Sous la ligne, ou dans « Tout le détail » |
| Voir ce qui n'a pas de pièce, et la TVA perdue | 🟢 gardé | Un groupe, avec son montant ; joindre se fait sur la ligne |
| Créer un achat depuis une ligne du relevé ; retenir celui qui revient | 🟢 gardé | « Pas encore notés » |
| Relier un achat à sa ligne du relevé, ou le dire hors compte | 🟢 gardé | « À vérifier », ou sous la ligne |
| Lignes du relevé qui ne sont pas des achats (cotisation, impôt, virement, encaissement) | 🔄 déplacé | À la Trésorerie, qui pose déjà la question ; Achats en dit le nombre et y mène |
| Filtrer par compte, « Non précisé » compris | 🟢 gardé | — |
| Filtrer par poste | 🆕 | — |
| Achat sans date de paiement | 🟢 corrigé | N'apparaissait que sous « Tout » ; se voit dans toutes les périodes |
| TVA à autoliquider, dépenses récurrentes, franchise, archive, poids des frais | 🟢 gardé | — |

## 22/12 — Lot 101 : la Trésorerie, « Ton compte »

Comparée fonction par fonction à la page du lot 90 avant de coder.

| Fonction | État | Note |
|---|---|---|
| Importer un relevé, choisir son compte, lire le compte rendu | 🟢 gardé | Dans « Ton relevé » ; bouton à droite du titre, et « + Nouveau » |
| Répondre à une question du relevé | 🟢 gardé | Sur la page et dans la fenêtre, mêmes boutons |
| Défaire un classement, reprendre une ligne ignorée, changer la part d'impôt d'un virement, retirer une ligne | 🟢 gardé | La ligne se déplie ; « Annuler » reste visible sur une ligne classée seule |
| Filtrer par compte et par année | 🔄 | Les questions en attente restent de toutes les années : un filtre ne doit pas en cacher une |
| Renommer, retirer un compte, effacer le relevé | 🔄 déplacé | « Tes comptes », en bas de la fenêtre |
| Noter un mouvement à la main | 🟢 gardé | En bas de la fenêtre |
| Payer, déclarer, pointer depuis un mois à venir | 🟢 gardé | « Ce qui sort », ligne à ligne |
| Courbe au jour, « Et si ? », minimum souhaité, trésorerie de sécurité | 🟢 gardé | — |

## 22/12 — Lot 98 : le Planning et le Compte rendu

Vérifié fonction par fonction avant d'être codé, à la demande du propriétaire.

| Fonction | État | Où |
|---|---|---|
| Poser une journée, une demi-journée, une plage, un congé, un jour libre ; dire le lieu | ✅ | On choisit les jours (toucher, glisser, Maj + clic, clavier), puis « Où », « Quand », « Quoi » |
| « Toute la semaine », « Tous les jours ouvrés » | ✅ | « Choisir tous les jours ouvrés » |
| « Revenir au rythme » | ✅ | « Remettre comme prévu », sur les jours choisis |
| Annuler le dernier geste | ✅ | Dans le message qui le dit |
| Trancher un congé travaillé ; tarif manquant ; occupation déduite des factures | ✅ | Au-dessus du calendrier |
| Clôturer le mois, quatre étapes | ✅ | « Pour boucler le mois », à côté du calendrier ; l'adresse `cloture-AAAA-MM` y mène |
| Générer le compte rendu | ✅ | « Générer le CRA » sur le Planning et sur le Pilote ; onglet Compte rendu |
| PDF, courriel, impression, aperçu, tâches par semaine, un document par client, récapitulatif « tous clients » et son avertissement | ✅ | Compte rendu, le document |
| Suivi envoyé, validé, archivé, et « Annuler » | ✅ | Quatre étapes datées sur le document |
| Comptes rendus de l'année, rangés par ce qu'ils demandent | 🟢 | La liste, à gauche ; l'ancienne montrait les quatre derniers mois sans qu'on puisse les toucher |
| Donner un lieu à des jours de clients différents, d'un geste | 🆕 | « Où », sans toucher à qui |

## 23/12 — Lot 104, hors taxes ou TTC

| Fonction | État | Où |
|---|---|---|
| Reprendre la TVA de chaque facture de l'ancienne version | ✅ | À la reprise ; elle était perdue, la facture devenait « TTC inconnu » |
| Dire qu'une facture reprise portait sa TVA | 🆕 | Factures, « Payer la TVA moi-même », « Il a payé X TTC » |
| Relancer sur le montant dû | ✅ | Le TTC, dans la lettre et dans les pénalités |

## 23/12 — Lot 107, TVA due ou pas

| Fonction | État | Où |
|---|---|---|
| Dire qu'une facture ne doit pas la TVA, et revenir dessus | 🆕 | Factures, « Vérifier la TVA », « Non, elle n'était pas due » |
| Payer la TVA soi-même, ou noter que le client l'a payée | ✅ | Même panneau, les deux « oui » |
| Voir les encaissements qui ont fait dépasser le seuil | 🆕 | Réglages › TVA, « D'où vient cette date » |

## 23/12 — Lot 114, des montants justes

Aucune fonction ajoutée ni retirée.

| Fonction | État | Où |
|---|---|---|
| Provisionner l'impôt, acomptes compris | ✅ | Un acompte des mois à venir ne compte plus comme une dette |
| Prévoir les sorties de TVA | ✅ | Acomptes à leur montant, solde à la déclaration |

## 23/12 — Lot 119, foyer par année, PER, doublons, intérêts

| Fonction | État | Où |
|---|---|---|
| Un foyer fiscal par année | ✅ retrouvée | Réglages › Foyer fiscal, ‹ Revenus 2025 › ; l'ancienne version le permettait, la nouvelle l'avait perdu |
| Plafond d'épargne retraite et reste à verser | ✅ nouvelle | Réglages › PER ; le Pilote y mène en décembre |
| Supprimer une série de dépenses en double | ✅ nouvelle | Achats, seulement s'il y en a |
| Ranger les intérêts du compte | ✅ nouvelle | Relevé du mois |

## 23/12 — Lot 118, des termes comptables

Aucune fonction ne change. « Me verser » est sur la ligne « Reste à te verser » du Pilote, et ouvre le même geste.

## 23/12 — Lot 117, la tablette

Aucune fonction ne change. Sur tablette, Achats et Réglages prennent la forme du téléphone, où chaque geste du bureau existe déjà.

## 23/12 — Lot 116, repérer une erreur d'impôt

Fonctions nouvelles, absentes de l'ancienne version : comparer un avis d'impôt, préparer la réclamation. Rien n'est retiré du dossier « Revenus » : la case, le montant brut, la date limite, le département, « Je l'ai déclarée le… » et le livre des recettes y restent.

## 23/12 — Lot 115, CFE estimée et jours effectifs

| Fonction | État | Où |
|---|---|---|
| Estimer la CFE | ✅ | L'estimation du simulateur sert aussi aux provisions, aux Obligations, à l'Analyse et à la banque |
| Carnet de commandes | ✅ | Missions et Synthèse, congés encore à poser retirés |

## 23/12 — Lot 120, la connexion

| Fonction | État | Où |
|---|---|---|
| Se connecter par courriel et mot de passe, le projet étant dans l'application, comme dans l'ancienne version | 🟢 | Accueil, Réglages › Compte |
| Relier son propre projet, le guide en cinq étapes, la santé du projet | 🟢 conservés | Réglages › Compte, « Utiliser mon propre projet Supabase » |
| Commencer sans compte, restaurer une sauvegarde, voir la démonstration | 🟢 conservés | Accueil |

## 24/12 — Lot 122, inviter et supprimer son compte

| Fonction | État | Où |
|---|---|---|
| Choisir qui peut créer un compte | 🟢 nouveau | Réglages › Compte, « Invités », chez le propriétaire du projet |
| Supprimer son compte, identifiant compris | 🟢 nouveau | Réglages › Compte, « Supprimer mon compte » |
| Effacer du compte une seule copie (cette version, l'ancienne application) | 🟢 conservé | Réglages › Compte, « Plus rarement » |

## 23/12 — Lot 121, le démarrage guidé

| Fonction | État | Où |
|---|---|---|
| Renseigner son entreprise, son régime, sa première mission, son foyer | 🟢 élargi | Démarrage guidé ; les mêmes champs restent dans Réglages et Activité |
| Le profil minimal de l'accueil (six questions) | 🟢 remplacé | Les étapes 1 et 2 posent les mêmes, et les enregistrent aux mêmes endroits |
| Trouver son entreprise par son SIRET | 🟢 nouveau | Étape 1, avec un compte |
| Reprendre une année commencée : totaux par mois, solde, périodes déclarées | 🟢 nouveau | Étape 4 |
| Commencer sans compte, restaurer, voir la démonstration | 🟢 conservés | Accueil |

## 23/12 — Lot 123, prévu et payé

| Fonction | État | Où |
|---|---|---|
| Être prévenu d'un paiement URSSAF ou d'impôt qui ne correspond pas aux encaissements | 🟢 nouveau | Pilote, « Erreurs probables » |
| Voir mois par mois le dû, le payé et leur écart | 🟢 nouveau | Activité › Analyse › Voir les courbes |
| Demander un remboursement à l'URSSAF, message prêt | 🟢 nouveau | La même page |
| Dire qu'un écart est normal, et revenir dessus | 🟢 nouveau | La même page |
| Écart total par charge, avis d'impôt comparé | 🟢 conservés | Analyse ; Obligations › Déclaration de revenus |

## 24/12 — Lot 124, Factures à l'encaissement

| Fonction | État | Où |
|---|---|---|
| Filtres, délai de paiement, TVA à vérifier, brouillons, annulées, relance, avoir | 🟢 conservés | Factures |
| Retrouver une impayée d'une autre année | 🟢 plus direct | Toujours dans la liste, sans passer par « Tout voir » |
| Dater une facture payée qui n'a pas de date d'émission | 🟢 nouveau | Factures, « Un souci », « Ajouter la date » |
| Supprimer une facture payée rangée par erreur en brouillon | 🚫 refusé | Son argent est au livre des recettes |
| Total facturé par année d'émission | 🚫 décidé (décision 75) | Reste par client, dans Clients |

## 26/12 — Lot 126, le solde calé sur le relevé

| Fonction | État | Où |
|---|---|---|
| Comparer le solde à celui de la banque, au centime | 🟢 nouveau | Fin d'import ; Trésorerie, sous le montant ; Relevé |
| Corriger le solde de départ depuis celui de la banque | 🟢 nouveau | « Compare avec ta banque » |
| Écart entre les faits et les lignes du relevé (`ecartAvecLaBanque`) | 🟢 remplacé | Le solde compte les lignes : l'écart se mesure à la banque |
| Retirer une dépense que le relevé ne montre pas | 🟢 conservé | Relevé, « Pas sur ton relevé » |
| D'où vient le solde, ligne par ligne | 🟢 conservé | Trésorerie, volet du solde |

## 28/12 — Lot 139, l'Analyse après les retours

| Fonction | État | Où |
|---|---|---|
| Ranger ce qu'on te doit par ancienneté du retard | 🟢 conservé | Volet « À encaisser, HT », dès qu'une facture est en retard |
| Relancer depuis l'Analyse | 🟢 ajouté | Le lien ouvre la relance de la facture, pas la liste |
| Le poids du premier client | 🟢 remplacé | Tous les clients, finaux ou facturés ; le tableau reste derrière « Détail » |
| Prévoir une mission aux jours posés un par un | 🟢 corrigé | « Tes journées » |

## 28/12 — Lot 134, un seul chiffre d'affaires

| Fonction | État | Où |
|---|---|---|
| Lire le CA encaissé et le CA projeté de l'année | 🟢 conservé | Une source, `caDeLAnnee` |
| Savoir si deux années de suite dépassent le seuil micro | 🟢 corrigé | Au seuil de l'année dont le régime se joue |

## 28/12 — Lot 128 : la commune de la CFE

| Fonction | État | Note |
|---|---|---|
| Savoir de quelle commune viennent la base et le taux | 🟢 gardé | Sur sa propre ligne, avec l'adresse à un lien |

## 28/12 — Lot 129, voir le mot de passe

| Fonction | État | Où |
|---|---|---|
| Afficher ou masquer le mot de passe tapé | 🟢 nouveau | Accueil ; Réglages › Compte (connexion, création, nouveau mot de passe, suppression) |

## 28/12 — Lot 136, Achats par catégorie

| Fonction | État | Où |
|---|---|---|
| Classer un achat | 🟢 plus court | Sur la ligne, au lieu du formulaire ; posé automatiquement, avec la raison |
| Voir les dépenses qui reviennent, les ajouter, les modifier, les arrêter | 🟢 nouveau dans Achats | « Ce qui revient » ; toujours aussi dans Trésorerie › Relevé et Réglages |
| Filtrer par poste | 🟢 déplacé | Toucher une barre, au lieu d'un menu. Le montant, le nombre, la moyenne et la TVA de la catégorie se lisent au-dessus de sa liste |
| Filtrer par compte, par période | 🟢 conservé | Inchangé |
| État de la pièce sur chaque ligne | 🟢 déplacé | « À ranger » : dit par le groupe et le bouton « Joindre la pièce ». « Par catégorie » : colonne « Pièce » |
| Compte, TVA, ligne du relevé, gestes d'un achat | 🟢 conservé | « À ranger », et sous la ligne dans « Par catégorie » |

## 28/12 — Lot 135, le thème dans la barre du haut

| Fonction | État | Où |
|---|---|---|
| Changer de thème depuis toute page | 🟢 retrouvée | Barre du haut ; le choix reste aussi dans Réglages › Affichage |
| Relire et retirer une règle de classement | 🟢 gardée, renommée | Réglages › Trésorerie › « Ce que FREEL classe tout seul », « Me redemander » |

## 28/12 — Lot 130, payée en avance ou en retard

| Fonction | État | Où |
|---|---|---|
| Savoir si une facture a été payée en avance ou en retard | 🟢 nouveau | Factures, sous la date de paiement ; au téléphone, dans la ligne d'état |
| Dates d'émission, d'échéance et de paiement, montants, gestes | 🟢 conservé | Mêmes rangées, même détail |

## 28/12 — Lot 141, Clients ouvre sur l'année

| Fonction | État | Où |
|---|---|---|
| L'année, tous clients réunis : encaissé, moyenne, à encaisser, délai, mois, paiements | 🟢 nouveau | Factures, onglet Clients, à l'ouverture |
| Ce que chaque client final d'une agence a payé | 🟢 nouveau | L'année, et la fiche de l'agence |
| Liste, fiche, relance, coordonnées, missions, factures d'un client | 🟢 conservé | Un clic sur le client ; au bureau, la fiche du premier ne s'ouvre plus seule |
| Facturé d'un client par date d'émission | 🔁 remplacé | Encaissé par date de paiement : un seul chiffre d'affaires dans l'application (décision 80) |

## 28/12 — Lot 140, les missions par année

| Fonction | État | Où |
|---|---|---|
| Feuilleter les mois d'une mission, passés et à venir | 🟢 conservé | Missions, ‹ 2027 › : par année civile, plus par douze mois glissants |
| Reste à produire réparti par année, congés retirés écrits | 🟢 nouveau | Fiche d'une mission |

## 28/12 — Lot 137, le mode démo et le premier envoi

| Fonction | État | Où |
|---|---|---|
| Voir la démonstration | 🟢 gardé, plus visible | Accueil, « Entrer en mode démo » ; Réglages › Données |
| Quitter la démonstration d'un geste | 🟢 nouveau | Bandeau, sur tous les écrans |
| Commencer sans compte, restaurer une sauvegarde | 🟢 gardé | Accueil, deux liens |
| Envoyer ses données sur un compte vide | 🟢 gardé, proposé tout seul | Fenêtre à l'ouverture et sur Réglages › Compte ; « Synchroniser maintenant » reste |

## 28/12 — Lot 142, la démo en chiffres ronds

| Fonction | État | Où |
|---|---|---|
| Voir l'application remplie | 🟢 gardé | Mêmes entrées ; le dossier se construit sans rien télécharger d'autre que son module |

## 28/12 — Lot 138, le mois en cascade

| Fonction | État | Où |
|---|---|---|
| Lire ce qui est rentré, sorti et mis en provisions dans un mois | 🟢 nouveau | Trésorerie, Mois par mois |
| Ouvrir un mouvement sur ses lignes datées | 🟢 nouveau | Le même volet |
| Payer, déclarer, aller à la roadmap depuis un mois à venir | 🟢 conservés | « Impôts et cotisations » |
| Répondre à une ligne du relevé depuis le mois | 🟢 conservé | « À vérifier au relevé », « Répondre » |
| Bénéfice du mois, versé, écarts de provisions, courbe du jour le plus bas | 🟢 conservés | Détail de « Trésorerie nette » |
| Provisions part par part, en retard compris | 🟢 conservées | Sous le graphe et détail des provisions |
