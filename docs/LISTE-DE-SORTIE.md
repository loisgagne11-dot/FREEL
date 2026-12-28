# Liste de sortie — ce qui reste avant de dire « l'application est finie »

**Date : 15 novembre 2026.** Schéma des faits : v22 en ligne, v23 livré par le lot 35 (PR #338) ; v26 par le lot 34-bis (21/11) ; v27 par le lot 48 (21/11) ; v28 par le lot 49 (21/11) ; v29 par les factures émises dans un autre logiciel (27/11) ; … ; v37 par le lot 71 (14/12 : trace des corrections d'une facture, zone des jours fériés) ; v38 par le lot 73 (19/12 : jour de l'émission électronique) ; … ; v42 par le lot 102 (22/12 : billet de transport et péage distingués) ; v43 par le lot 95 (22/12 : missions d'une facture) ; v45 par le lot 107 (23/12 : TVA dite non due) ; … ; v47 par les lots 111 et 112 (23/12 : regroupements du relevé, dépenses qui reviennent, TVA supposée d'un achat sans facture) ; … ; v50 par le lot 119 (23/12 : foyer par année) ; v51 par le lot 121 (23/12 : démarrage guidé, totaux repris) ; v52 par le lot 123 (23/12 : écarts de paiement dits normaux).

Cette liste est **la seule** : elle remplace `AVANCEMENT.md` comme état
d'avancement et les quatre plans (archivés dans `docs/archives/`). Elle existe
parce qu'aucun critère unique ne disait « fini », et que chaque fusion était
suivie de nouveaux défauts trouvés à la main.

**Règle de tenue : elle se met à jour dans le même commit que ce qui la change.
Un lot n'est pas fini tant qu'elle ne le porte pas.**

Les trois inventaires (`AUDIT-REDESIGN-V1.11.md`, `AUDIT-ANCIENNE-VS-NOUVELLE.md`,
`AUDIT-GRAPHES-ET-INDICATEURS.md`) restent le détail par axe : écran, fonction,
nombre lu. Ici, on ne garde que ce qui n'est pas fait.

Légende : ✅ fait · ◐ partiel · ⬜ pas fait.

## Décisions du propriétaire

| N° | Décision | État | Recommandation de l'audit |
|---|---|---|---|
| 1 | Fusionner la PR #296 | ✅ faite, fusionnée le 6/11 | — |
| 2 | Rail : six entrées comme le handoff, ou garder « Facturer » | ✅ décidé le 6/11 : **formule A**, suivre le handoff (la liste des factures devient un onglet d'Activité, la création passe par « + Nouveau » et le Pilote) | Lot 6. |
| 3 | Impôt de l'activité : taux marginal ou prorata | ✅ décidé le 6/11 : **marginal** | Fait en L5 (lot 2). |
| 4 | Prénom du propriétaire dans les sources publiques du handoff et les captures | ✅ accepté le 6/11 — remplacé par la persona « Camille Demo » déjà présente dans le handoff, captures regénérées ; l'historique git n'est pas réécrit | — |
| 5 | Adresse du projet Supabase en dur dans l'ancienne `index.html` | ✅ accepté le 6/11 — ligne retirée, fichier conservé ; l'adresse se saisit dans l'onglet « Cloud & Vie privée » de l'ancienne application | — |
| 6 | Contrôle du taux BNC 2026 (25,6 %) sur l'avis URSSAF réel | ✅ confirmé le 6/11 par le propriétaire. Il signale aussi les 0,2 % de CFP payés avec la déclaration : voir L12 (lot 2) | — |
| 7 | Périmètre | ✅ décidé le 11/11 : **aucune coupe**. Tout ce qui était classé « après la v1 », « hors lot » ou « volontaire » fait partie du produit fini. Ordre imposé : la bascule, l'effacement du compte distant, l'accueil, l'impôt calé sur les échéances réelles et réparti par mois, « déclarée » datée et « ignorée » au rapprochement, « Enregistrer en brouillon », les derniers contrôles visuels — puis tout le reste | Lots 24 à 45 ci-dessous. La section « Abandonné » garde ce qui a été refusé avec motif, à rouvrir sur demande |
| 8 | « Reste à sortir » | ✅ tranché le 11/11 : tout ce qui est sur le compte et dû à quelqu'un d'autre — cotisations URSSAF et CFP, TVA, impôt sur le revenu, CFE —, déjà appelé ou couru sur les encaissements. **Un seul total, identique dans la vignette et dans le détail de la dette** | Lot 33 |
| 9 | Jeu de démonstration « au barème » | ✅ décidé le 11/11 : **non**. La démo reste factice (partage, captures, tests). Le comportement se vérifie sur les données réelles, hors dépôt | Lot 32 |
| 10 | Dates officielles | ✅ décidé le 11/11 : toute la frise aux dates des sources officielles, **citées dans le code** ; « à confirmer auprès du SIE » remplacé par la règle officielle quand elle existe, et dit quand elle n'existe pas | Lot 34 ; relevé ci-dessous |
| 11 | Impôt sur le revenu de première année | ✅ décidé le 11/11 : le cas réel du propriétaire (pas d'acompte la première année, puis solde de N-1 étalé ET acomptes de N à partir de septembre) se saisit et se provisionne : solde et acomptes séparés, rien de compté deux fois | Lot 27 |
| 12 | Données réelles | ✅ accordé le 11/11 : elles servent à vérifier les chiffres, **dans le dossier temporaire de la session seulement**. Rien de réel dans le dépôt (tests, démo, docs, commits) ; les identifiants Supabase ne sont jamais manipulés | Lot 32 |
| 13 | Mission à plusieurs clients | ✅ demandé le 11/11 : arrêter un client sur une mission (« arrêté le … ») et continuer avec un autre, sans clore la mission | Lot 31 |
| 14 | Une mission à plusieurs clients se facture-t-elle séparément | ✅ répondu le 12/11 : « actuellement non, mais ça doit pouvoir arriver ». Par défaut **une facture commune** (le cas actuel) ; le choix « une facture commune » / « une facture par client » se fait mission par mission | Lot 31 ; le second cas demande un client de facturation par plage (schéma 22, après le 21 du lot 28) |
| 15 | Audit du produit et de l'interface | ✅ rendu le 12/11 dans `AUDIT-PRODUIT-ET-INTERFACE.md` et **validé le 12/11** : la nouvelle navigation, le retrait des lignes de son §F9, l'ordre d'exécution. Le design du handoff n'est plus la référence. La direction visuelle a été choisie le 13/11 : décision 20 | Plan ci-dessous, « Ordre d'exécution adopté » |
| 16 | Plateforme agréée de facturation électronique | ✅ répondu le 12/11 : le propriétaire en a choisi une (son nom reste hors du dépôt). Elle s'inscrit dans l'application comme un fait ; le lot 47 vise le dépôt sur cette plateforme — à vérifier d'abord : qu'elle figure sur la liste officielle, et ce qu'elle accepte à l'import | Lots 46 et 47 |
| 17 | Où vont les provisions | ✅ répondu le 12/11 : il vire de son compte professionnel vers son compte personnel sa rémunération **et de quoi payer l'impôt sur le revenu**, qui se règle depuis le compte personnel. Un virement « pour l'impôt » n'est donc pas une rémunération, et il doit solder la provision d'impôt — sans quoi elle reste retenue sur un compte dont l'argent est déjà sorti, et le versable est sous-évalué | Lot 35, redéfini et avancé |
| 18 | Intermédiaire | ✅ répondu le 12/11 : ses missions passent par une société de services, qui est facturée ; le client final signe le compte rendu. Le modèle le porte déjà (client de la mission, client opérationnel). Il manque la référence de commande, la période du contrat et sa reconduction | Lots 46 et 48 |
| 19 | Usage sur téléphone | ✅ répondu le 12/11 : tout — consulter, tenir le planning et les congés, créer et télécharger compte rendu et facture, ajouter un achat en le photographiant (TVA comprise), voir les obligations et quoi déclarer, voir le versable et ce qu'il faut mettre de côté. Le téléphone est un usage complet : **chaque lot d'écran se livre à 390 px**, gestes compris | Tous les lots d'interface |
| 20 | Direction visuelle | ✅ choisie le 13/11 : **« Calme, graphiques retravaillés »**. Deux propositions écartées d'abord (« Registre », terne ; quatre styles nouveaux, il préférait ses couleurs). Ses quatre thèmes restent tels quels, Calme est son préféré ; ce qui change est le dessin : courbes lissées, barres fines, anneau, frise, tuiles à tendance. Les quatre couleurs de charges sont ajustées pour rester distinctes pour un daltonien. **Confirmé le 16/11** : Calme comme thème par défaut d'un nouvel utilisateur, avec les sept autres points de la navigation (`design/direction/navigation.html`) — pied du rail, barre du haut, « Plus » au téléphone, thème dans Réglages › Affichage, police du système (pas de polices embarquées : ≈ 75 Ko pour 9,7 de marge), « Nuit », « Ce qui est dû » | `design/DIRECTION-VISUELLE.md` et les maquettes de `design/direction/` ; lot 51 |
| 21 | Publication | ✅ annoncée le 13/11 : l'application sera ouverte à d'autres ; la sécurité doit être bonne avant. **Reste à trancher** : le modèle — A « chacun chez soi » (données sur l'appareil, synchronisation facultative vers son propre projet) ou B « comptes hébergés » par le propriétaire. Tant que rien n'est dit, le plan suit A | `AUDIT-SECURITE.md` ; lots 56 à 62. Recommandation : A d'abord — en B, le propriétaire détient les finances de tiers et en répond |
| 22 | Nom de domaine et hébergeur | ⏸ redit le 13/12 : « Garder comme actuellement pour le moment » ; répondu le 7/12 : « Pour le moment on reste comme ça » — hébergement et adresse actuels gardés, lot 60 reporté (motif : mentions légales et en-têtes de sécurité restent dus avant toute ouverture au public, gratuite ou non) | Un hébergeur de fichiers statiques qui pose des en-têtes, et un nom de domaine propre |
| 23 | Identité de l'éditeur pour les mentions légales | ⏸ redit le 13/12 : « Garder comme actuellement pour le moment » ; répondu le 7/12 : « Gratuite dans un premier temps et payant plus tard donc on repousse cette partie pour le moment » — lot 61 reporté (motif : mentions légales et en-têtes de sécurité restent dus avant toute ouverture au public, gratuite ou non) | `AUDIT-SECURITE.md` §8 |
| 24 | Un seul « à te verser » | ✅ tranché le 16/11 : la « part gardée à chaque versement » **se fond dans la réserve**. Deux montants portaient le nom « à te verser » — disponible − réserve (Pilote, anneau) et ce même montant moins la part gardée (carte de la Trésorerie) — et ne coïncidaient que parce que la démo garde 0 %. Il n'en reste qu'un. **Appliquée au lot 49 (21/11)** : schéma 28, la part gardée dite une fois en bandeau | Lot 49 : retrait du fait `partGardeeAuVersement`, migration, Réglages › Réserve |
| 25 | Obligations : maquettes et périmètre du lot 53 | ✅ tranché le 17/11 : maquette téléphone (`design/direction/obligations-telephone.html`) validée, avec ses écarts appliqués au bureau (« + Saisir », faites repliées, ▲ en retard, SIRENE sans validité, vigilance « obtenue le », registres en pied, dossier de la prochaine obligation ouvert, « Déclarée le … pour … € » en un geste) ; date de la TVA autoliquidée corrigée sur la maquette validée (CA3 du mois suivant, pas le 31). Les dossiers non dessinés suivent le modèle URSSAF, montrés en capture avant la fusion. Le calendrier `.ics` porte les montants estimés, sans nom de client, avec un rappel 3 jours avant. Le profil Cipav sort du lot (lot 34-bis) ; aucun seuil de TVA propre aux avocats et auteurs (hors micro-social) ; le plafond de revenu fiscal du versement libératoire va dans Simulateurs | Lots 53, 34, 34-bis |
| 26 | Avec un autre logiciel, une facture « hors planning » (acompte, prestation ponctuelle, sans journée derrière) | ✅ tranché le 29/11 : **non**. « Bouton facture hors planning, inutile. Si j'ai un écart, j'ai soit une erreur dans ma facture, soit une erreur à corriger dans le planning, donc c'est ça qu'il faut. » En régie au TJM, la facture d'un mois vaut ses journées fois le tarif : une facture sans planning derrière n'existe pas, et l'offrir n'aurait servi qu'à faire taire un écart sans rien corriger. À la place : l'écart se voit sur la ligne, et ses deux gestes — voir le planning du mois, corriger la facture — le referment | Fait le 29/11, voir « l'écart entre la facture et le planning » |
| 27 | Ce que l'Analyse fait lire (réponses à la maquette du lot 50) | ✅ répondu le 29/11, mot pour mot : « Faut juste appliquer le taux légal sur le mois concerné, donc en 2025 le taux avec l'ACRE et quand ça s'arrête revenir au taux normal et légal. » — « [Le tarif effectif] c'est inutile comme indicateur. L'info intéressante ça serait plutôt : sur mon HT de TJM, j'ai combien après toutes mes charges, que je peux me verser. Un autre indicateur utile : sur la projection de l'année, combien de jours je peux poser pour être sous mon plafond de CA. Avec une alerte si j'ai dépassé l'année N-1, et donc changement de statut. » — « Il y a deux notions : le réalisé (produit sur le mois) et l'encaissé (reçu sur le compte bancaire sur le mois). Ces infos m'intéressent. À partir de l'encaissé, on peut faire un graphe qui montre la répartition entre toutes les charges en pourcentage et valeur totale, et donc le bénéfice net après impôt. Au clic sur un composant, je vois tous les détails qui le composent. Ne pas utiliser des termes comme "net de poche", ça veut rien dire. » | Lot 50 : maquette refaite (version 2, `design/direction/analyse.html`), validée (PR #376), **codée le 29/11** (PR 2 du lot 50) |
| 28 | Les trois planches des lots 43, 44 et 45 | ✅ répondu le 6/12, mot pour mot : « OK ». Lu comme une validation des planches telles que dessinées, ce qui a été dit au propriétaire dans la même conversation : **43** la carte de `design/direction/comparateur-reel.html` ; **44** l'option A de `pilote-semaine.html` (la case « Cette semaine » en frise) et le chiffre « attendu sur le compte cette semaine » ; **45** l'aide en panneau latéral (`raccourcis.html`), « c » pour Achats, aucun raccourci de l'ancienne version repris (`s`, `e`, `g` objectif, flèches) | Lots 43, 44, 45 |
| 29 | Rapport PDF de synthèse de l'ancienne version (`exportPDFReport`) | ✅ répondu le 7/12 : « oui », à refaire dans la nouvelle version → **lot 66**. Écran sans maquette : planche soumise avant tout code | — |
| 30 | Planche du rapport de synthèse (lot 66), tour 1 | ✅ répondu le 8/12, mot pour mot : « 1. ok 2. popup qui demande la période voulue 3. Occupation, nombre de client, balance de l'exercice, nombre de factures en attentes et en retard. Chiffre d'affaire sur la période réalise en encaissé. Bénéfice net après impôt. Obligation en retard, date de fin de jours de travail. Éligibilité a la collecte de tva et avis face au plafond de CA 4. ne pas masquer ». « 1. ok » lu comme : le rapport est pour lui, au tutoiement. Tour 2 de la planche soumis le 8/12 (« balance de l'exercice » à préciser) | — |
| 31 | Planche du rapport de synthèse (lot 66), tour 2 | ✅ répondu le 8/12, mot pour mot : « 1. Oui c'est ça 2. reste à sortir c'est dans les obligations normalement. Tu peux te verser je l'ai aussi normalement. » Lu comme : « Balance » = entrées moins sorties du compte professionnel sur la période ; le bloc Obligations porte aussi « Reste à sortir » (aujourd'hui), et « Tu peux te verser » revient (aujourd'hui) ; le reste de la planche du tour 2 est validé tel que dessiné | — |
| 32 | TVA de l'année de création | ✅ tranché le 11/12, mot pour mot : « Appliqué la vision légale ». Historique : reçu le 8/12 (session parente) : « On part du principe que je ne me suis pas trompé en 2025 sur la TVA » — seuils pleins de franchise appliqués, sans prorata, TVA comptée à partir du franchissement du seuil majoré plein ; « TVA depuis » à régler par lui dans ses Réglages. **Contredit par la source primaire**, lue le 8/12 : BOFiP BOI-TVA-DECLA-40-10-10 (version du 01/07/2026) §285 et §290 (CGI 293 D, III) — l'année de création, les seuils de l'année en cours sont « ajustés à proportion de la durée de l'année restant à courir », jours d'activité sur 365, et la TVA est due « dès la date du dépassement ». FREEL applique déjà cette règle : il ne change pas de calcul ; l'écran doit dire la règle et sa source. Signalé au propriétaire | Lot 69 |
| 33 | Planche du lot 68 (`design/direction/declarer.html`) | ✅ répondu le 11/12, mot pour mot : « ok » — une ligne par case du formulaire, d'où vient chaque montant, pièces dépliables, acompte en trois lignes, CFE sans case | Lot 68 |
| 34 | Facture encaissée sans TVA (lot 69) | ✅ répondu le 11/12, mot pour mot : « j'ai collecté la TVA à partir de décembre et je crois que c'est juste par rapport au seuil max de TVA donc rien à faire de mon côté normalement ». Aucune facture rectificative envoyée. À rapprocher de la décision 32 : avec les seuils proratisés, le franchissement que FREEL calcule tombe avant décembre — signalé | Lot 69 |
| 36 | Appliquer les propositions de l'audit du 19/12 | ✅ demandé le 19/12, mot pour mot : « tu peux aller plus loin en appliquant tes propositions d'améliorations que t'as indiqué ? ». Lu comme : le plan d'action de l'audit, dans son ordre — l'irréversible et le faux d'abord —, un lot par PR, chacune à fusionner par le propriétaire (règle 6). Ce qui demande un dessin (le Pilote par questions) se code d'après la maquette de l'audit et se soumet sur captures | Lots 73 et suivants |
| 37 | Retirer « Congés » d'Activité | ✅ demandé le 19/12, mot pour mot : « dans activité tu peux retirer "congés" ça sert a rien je peux les mettre en un clic au dessus. je te laisse remanier le reste ». Lu comme : la carte « Congés » du plan de charge part — avec la pose d'une plage, que le pinceau « Congé » fait d'un glissé ; « + Nouveau › Congés » met ce pinceau en main ; ce qu'elle disait seule (la règle de l'occupation) va dans « Le mois en chiffres » ; et le reste de l'onglet est remanié d'après l'audit du 19/12. La demande du propriétaire prévaut sur D7 pour cette carte | Lot 76 |
| 38 | Les termes comptables, et le bénéfice avant ou après impôt | ✅ répondu le 21/12 au point d'étape sur l'audit, mot pour mot : « ok pour les termes sauf prelevement qui conotte de l'argent pour letat. est ce qu'on serait sur du bénéfice avant impot ? ou le benefice apres impot ? pour moi sur les graphs faut faire attention a ce qui est pris ou non en compte dans les depenses pour etre juste. je suis daccord sur le fait de ne pas avoir des onglets super long. peut etre utiliser du clic pour detailler, des graphs camembert ». Lu comme : les termes proposés le même jour sont adoptés — « trésorerie de sécurité » pour la réserve, « carnet de commandes » pour le carnet signé, « CFP » pour la formation professionnelle, « TVA due » pour la TVA à reverser —, sauf « prélèvement possible » : « Tu peux te verser » reste. À la question, la réponse donnée le 21/12 : le bénéfice se compte **avant impôt** (l'impôt sur le revenu est celui du foyer, pas une charge de l'entreprise) ; il vient en tête partout, l'après-impôt juste dessous, sur la même carte — réversible en échangeant les deux lignes si le propriétaire préfère (**inversé par la décision 39**). Chaque graphe dit ce que ses dépenses comptent (`docs/GLOSSAIRE.md`). Des onglets courts, le détail au clic, des anneaux pour les parts d'un tout : les lots suivants, après planche (l'Analyse en trois sections) | Lot 77 ; 78 et suivants |
| 39 | Le bénéfice après impôt en tête | ✅ répondu le 21/12, mot pour mot : « Après impôt en tête », à la question « le bénéfice avant impôt reste-t-il en tête, ou on inverse ? ». Lu comme : le chiffre de tête — le grand nombre, le titre, le gras du rapport — est le bénéfice après impôt, celui de la maquette `analyse.html` ; l'avant-impôt suit, juste dessous ; le « par mois » suit l'après-impôt dont il est tiré. Sans impôt calculable, l'avant-impôt est le seul chiffre, et l'intitulé le nomme. Les tableaux (années de la Synthèse, lignes du rapport) et les équations (volet du bénéfice) gardent l'ordre du calcul, l'avant-impôt d'abord. Inverse sur ce point la lecture de la décision 38 | Lot 78 (#427) |
| 40 | La liste de fin d'année | ✅ répondu le 21/12, mot pour mot : « Yes add the checklist » (transmis par la session précédente), à la proposition de l'état de reprise : une liste visible en décembre — versement PER avant le 31/12 ; une facture de décembre encaissée en janvier compte pour l'année suivante et touche la marge sous le plafond ; CFE réglée ; options de l'année suivante et leurs dates. Lu comme : chaque ligne s'appuie sur une règle sourcée et s'abstient quand un fait manque ; aucune maquette ne la dessine, donc planche au propriétaire avant le code — **acceptée par lui le 21/12, « Coder la carte »** | Lot 80 |
| 41 | Classer chaque mouvement du compte, et dire vrai sur la trésorerie | ◐ défauts corrigés au lot 81 (#430), versement et impôt aux lots 82 et 83 (#433, #434), règles et repas au lot 84 (#435) ; planche `mouvements.html` acceptée le 21/12, mot pour mot : « Construire la planche » ; demandé le 21/12, mot pour mot : « commentaire sur le graph remuneratino de l'analyse,j'ai le choix d'associer "mis de coté pour l'impot ou c'est un versement à moi (sous entendu, une forme de salaire que je me verse donc de l'argent pour moi). c'est pas bon, deja faudrait une allocation et rapprochement automatique de tout ça par rapport à mes provisions comme urssaf par exemple, identifier ou de demander de la faire une fois ce qui correspond a la RCpro, identifier ce qui ressemble a des depenses de restaurant où il faudra associer des photos, puis sur les versements que je me suis fait, je dois pouvoir dire que c'est un versement vers mon compte perso et une option qui dit que ce montant comprend le paiement d'impot (vu que je suis a l'iR je le paye via mon compte perso) et j'ai aussi des sorties à associer à des paiement de TVA. propose quelque chose d'intelligent pour gerer tout ça et afficher les bonnes valeurs sur l'etat de ma tresorerie. aussi, pour ce que je peux me verser ce mois-ci, ça doit repprésenter pour le mois en cours par rapport à une facture recue en retirant tout ce qu'il y a a mettre de coté par rapport à elle et sans prendre en compte les mois precedents. essaie de voir s'il y a d'autres coquilles ou inprecisions du genre et recolle tout ça augraph des depenses et rentrées mensuels. et je ne crois pas avoir un graph s curve qui me montre ce que j'ai prévu d'encaisser vs ce que j'ai vraiment encaissé ». Précisé dans la foulée, mot pour mot : « attention, combien je peux me verser ne correspond pas a la balance du mois mais à combien il y a d'argent à moi sur la facture que j'ai reçu ». Lu comme : **ta part sur chaque facture reçue** — le reçu, moins la TVA, les cotisations et l'impôt qu'elle ajoute au dû ; ni les dépenses du mois ni les versements déjà faits n'en sont retirés. **Passe avant l'Analyse en trois sections.** Une proposition est demandée : planche d'abord | Lots 81, 82 et suivants |
| 42 | L'Analyse en trois onglets | ✅ validée le 22/12, mot pour mot : « sinon je valide le design tu peux coder ». Réponses des 21 et 22/12 : « anneau » ; « 3 onglets » ; « moyenne versable par mois » et « moyenne versée par mois » ; valeurs en k€ sur les graphes ; balance toujours chiffrée, cumul possible ; encaissé constant, réalisé en option ; des jours entiers ; les explications derrière un « i ». La ligne « Prévu et encaissé, en cumul » est retirée (« OUI »). **L'impôt du versable** : celui de l'année projetée au simulateur, les acomptes déjà payés pour cette année venant en moins du dû | Lot 85 |
| 43 | Le Pilote, un seul montant à te verser | ✅ validée le 22/12, mot pour mot : « ok je valide en l'etat. tu peux coder et implementer ». Ses remarques, toutes dessinées : la page du téléphone tient sur un écran ; « à provisionner » ; la courbe à douze mois quitte le Pilote ; pas de redite de la Trésorerie ; un virement vers l'impôt compte comme prélevé ; la prévision dit si le seuil sera dépassé, et nomme la facture à décaler ; les pourcentages sous les barres ; « Générer le CRA » depuis la semaine. **Ferme la question du lot 82** : « Tu peux te verser jusqu'à » n'est plus au Pilote | Lot 87 |
| 44 | Les lignes du relevé à trancher, dans « À faire » | ✅ demandé le 22/12, mot pour mot : « il faudrait que dans pilote dans les trucs a faire il y ait un groupe d'activité qui s'affiche en lien avec la mise à jour des lignes pas sur sur les rapprochements avec les depenses et tout qu'il faut que je tranche » ; planche `pilote-releve-a-trancher.html` validée le même jour (« ok »). Et, pour tous les écrans : « toujours classés du plus grand au plus petit, partout a garder en logique » | Lot 88 |
| 45 | Obligations, ce qu'il y a à faire et quand | ✅ validée le 22/12, mot pour mot : « ok mais version telephone faut un toggle ca va etre trop long sinon ». Lu comme : la planche `obligations-a-faire.html` telle quelle, et au téléphone un bouton « À faire / Calendrier » qui montre une vue à la fois. Choix faits en codant, à lui signaler : la TVA 2026 s'écrit « ◇ » tant que des factures n'ont pas de TVA connue, là où la planche dessinait un montant ; un appel URSSAF payé vaut déclaration de sa période | Lot 89 |
| 46 | La Trésorerie, ton compte et la suite | ✅ validée le 22/12, mot pour mot : « je valide ». Ses remarques, toutes dessinées : le graphe part des missions renseignées ; des barres depuis zéro, « à toi » en bas et les provisions au-dessus ; « provisionné », pas « à provisionner » ; le prévu se distingue à l'œil ; un anneau pour le solde du jour, chaque part ouvrant sa composition, payé compris ; les questions du relevé se tranchent ici ; le détail au survol et au toucher ; la sécurité réglable ; le compte à l'instant, « mais tout le reste doit etre inscrit dans une periode comme l'année » ; aucune redite du Pilote, d'Obligations ni de l'Analyse | Lot 90 |
| 47 | Impôts et cotisations de l'année : prévu, payé, anomalies | ✅ demandé le 22/12, mot pour mot : « montrer la somme totale prevue à payer pour chaque provisions ou impot, tva et tout au total sur la période, et combien j'ai deja payé sur tout ça et voir si tout est normal aussi par rapport aux echeances ou si ya une anormalité ». Planche `analyse-prevu-paye.html` validée le même jour (« tres bien »). **Tout est rattaché à l'année des encaissements, pas à la date du paiement** : le T4 2025 payé en 2026 reste en 2025. Règle donnée avec elle, pour tous les écrans : « toujours classés du plus grand au plus petit » ; les périodes restent dans l'ordre du temps | Lot 91 |
| 53 | La page Réglages | ✅ validée le 22/12, mot pour mot : « ok pour tout, tu peux tout coder mais jujste avant, fais une vérification qu'il n'y ait pas de perte de fonction ». Ses remarques, toutes suivies : « tres compliqué, réorganise pour simplifier la comprehension » ; « mon appli avait deja bien affiné le sujet pour pas d'ecrasement des données et une synchronisation. regarde la regle » : la règle, les deux sections et leurs noms sont ceux du code, seul l'affichage est regroupé. |
| 48 | L'Analyse refaite : une liste par onglet, et le prévu en face de l'encaissé | ✅ validée le 22/12, mot pour mot : « il faut la capacité de mettre une somme de jours de congés theorique sur une année qui sera soustraite dans la prevision. sinon c'est ok ». Lu comme : la planche `analyse-propositions.html` telle quelle, plus un nombre de jours de congés par an, retiré du prévu. Choix faits en codant, à lui signaler : ce nombre est celui de Réglages › Activité, déjà lu par l'objectif du Pilote et le TJM plancher, et vaut pour toutes les années ; la projection reste celle du planning, qui ne retire que les congés posés | Lot 92 |
| 49 | Obligations en trois vues, une à la fois | ✅ validée le 22/12, mot pour mot : « ok pour tout, tu peux tout coder mais jujste avant, fais une vérification qu'il n'y ait pas de perte de fonction ». Ses remarques, toutes dessinées : une vue à la fois ; « trouve un autre visuel, ca fait tres IA ca » (ni cadre à liseré, ni pastille, ni ronds reliés, l'état en mots) ; « sans redondance » ; « au lieu dun agenda, essai de faire une roadmap », cinq mois au téléphone, le mois en cours au centre. Planche `obligations-trois-vues.html`, qui remplace celle de la décision 45 | Lot 93 |
| 50 | Simulateurs, un simulateur à la fois | ✅ validée le 22/12, mot pour mot : « ok pour tout, tu peux tout coder mais jujste avant, fais une vérification qu'il n'y ait pas de perte de fonction ». Ses remarques, toutes dessinées : « des toggles avec chaque simulateur » ; l'impôt « comme avant », rempli d'après la prévision, « dans les tranches et la somme finale » ; « combien de CA à générer il me reste avant d'arriver à la tranche d'impot du dessus » ; « indique le taux moyen aussi » ; le versement libératoire : « si t'es eligible tu le prends, sinon non ». Et pour la CFE : « applique juste les regles en vigueur en prenant en compte les informations de la société », siège et année de création | Lot 94 |
| 51 | La page Clients : une liste et une fiche | ✅ planche validée le 22/12, mot pour mot : « ok pour tout, tu peux tout coder mais jujste avant, fais une vérification qu'il n'y ait pas de perte de fonction ». Avec elle : l'année à côté du titre, les clients sans facture de l'année repliés, le retard jugé à l'échéance de la facture et non plus au délai habituel du client | Lot 96 |
| 52 | La page Factures en trois parties | ✅ validée le 22/12, mot pour mot : « ok pour tout, tu peux tout coder mais jujste avant, fais une vérification qu'il n'y ait pas de perte de fonction ». Ses remarques, toutes dessinées (huitième dessin de la planche) : la période et les indicateurs gardés ; « l'info de l'etat de la facture et de quel mois elles sont, si j'ai un souci, ce que j'attends, ce qui est ok » ; « les trois parties soit pliant et depliant avec indicateur du montant » ; « filtrer par mission, par client » ; les dates d'émission, d'échéance et de paiement ; la période à côté du titre, l'année à côté de « Factures émises » ; lisible au téléphone. **La vérification demandée** a remis cinq choses que la planche ne montrait pas : le mode « autre logiciel » et ses écarts, les gestes des factures annulées, les impayées d'une autre année, la ligne « déjà émise » du mois, l'avertissement d'un dossier qui traîne | Lot 95 |
| 55 | Achats, ce qui manque et ce qui est en ordre | ✅ validée le 22/12, mot pour mot : « ok pour tout, tu peux tout coder mais jujste avant, fais une vérification qu'il n'y ait pas de perte de fonction ». Lu comme : la planche `achats.html` telle quelle, avec ses choix (ouvrir sur l'année ; le détail sous la ligne ; l'impôt et la CFE du relevé à la Trésorerie), et tout ce que l'ancien écran faisait remis où la planche l'oubliait | Lot 102 |
| 56 | La Trésorerie redessinée, « Ton compte » | ✅ validée le 22/12, mot pour mot : « ok pour tout, tu peux tout coder mais jujste avant, fais une vérification qu'il n'y ait pas de perte de fonction ». Même fond que la décision 46, autre dessin : le détail du mois à droite du graphe, une vue à la fois au téléphone (« Aujourd'hui / Par mois »), le relevé dans une seule fenêtre au lieu de trois, des groupes qui se replient avec leur montant, plus de cadre gris | Lot 101 |
| 57 | La Synthèse en une page : « Ton activité » et « Emprunter » | ✅ planche `synthese-une-page.html` validée le 22/12, mot pour mot : « ok pour tout, tu peux tout coder mais jujste avant, fais une vérification qu'il n'y ait pas de perte de fonction ». Ses demandes, toutes codées : des termes de banque et de comptabilité (réalisé, prévisionnel) ; trois exercices passés au plus et l'année suivante ; la synthèse globale en premier ; la capacité de rémunération mensuelle après impôt en avant ; le chiffre d'affaires et le bénéfice net de chaque mois, avec leurs moyennes ; l'unité écrite sur le graphe ; peu de texte ; des onglets pour relire avant l'export ; « je ne comprends pas le 1518 » : c'était une erreur. Remplace la décision 35 | Lot 99 |
| 58 | Le Planning et le Compte rendu | ✅ planche `planning.html` validée le 22/12, mot pour mot : « ok pour tout, tu peux tout coder mais jujste avant, fais une vérification qu'il n'y ait pas de perte de fonction ». Ses remarques, toutes dessinées : deux missions la même semaine ou la même journée ; « remet les indicateurs utiles » ; le compte rendu généré depuis le Planning. **On choisit les jours, puis ce qu'on en fait** : remplace le pinceau de la décision 37 | Lot 98 |
| 59 | « Payée sans TVA » : due ou pas ? | ✅ planche `tva-due-ou-pas.html` validée le 23/12, mot pour mot : « rajoute jutse un "d'ou vient cette date" sur le 1. a coté de la date de passage a la tva pour acceder au .3 sinon tres bien » | Lot 107. |
| 60 | Client facturé, client final, et à qui va le compte rendu | ✅ planche `clients-et-comptes-rendus.html` validée le 23/12, mot pour mot : « ok tout me va ». Sa demande : « deja il faut qu'on definisse de bon terme » pour l'entité avec qui il signe et qu'il facture, et pour l'entreprise où il travaille ; « il se peut aussi que une de ses entreprises veuille un CRA (mais sans qu'elle n'ait à voir une autre entreprise…) ou ça peut etre l'intermediaire qui me demande un cra avec toutes les entreprises ». Puis, le même jour : « tu peux tout coder et fusionner quand cest bon » | Lot 108 |
| 65 | Le relevé se rapproche seul | ✅ demandé le 23/12, au test du lot 112 : « ya pas de rapprochement automatique qui se font, est ce que cest ce que tu avais prevu ? », puis « la selection ne me permet pas de classer un repas comme repas ni une depense pour du materiel pour cela directement. […] je pensais que je prétri serait fait automatiquement […] pense bien a l'ergonomie d'usage et le contraste visuel ». Lu comme : ce qui est sûr s'écrit à l'import et à l'ouverture, sans « Enregistrer », et se reprend d'un « Annuler » ; les catégories d'achat courantes se choisissent en un clic. **Reste confirmée d'un clic la seule facture qui devient payée**, parce qu'elle entre au livre des recettes et ne s'en efface pas. Mise en ligne accordée d'avance : « Oui, fusionne quand c'est vert » | Lot 113. |
| 66 | Un acompte programmé n'est pas une dette, et la TVA sort à ses jalons | ✅ demandé le 23/12, sur les constats de l'audit : « TVA : faut baser les jalons de versement sur les regles fiscales », puis « tout ce que je n'ai pas commenté c'est ok ». Lu comme : ne compte dans le dû que l'impôt né de l'encaissé, moins ce qui est prélevé ou appelé dans le mois ; les acomptes des mois suivants datent cet impôt sans s'y ajouter | Lot 114. |
| 67 | La CFE se provisionne d'après le simulateur, et le carnet compte les jours effectifs | ✅ demandé le 23/12 : « oui nous n'avons pas un simulateur pour rien. il faut comme pour l'impot l'exploiter pour provisionner et jalonner […] puis le valider avec un rapprochement bancaire », et « ce qui m'interesse c'est en prenant en compte la soustraction des congés et jours feriés donc les jour de travail effectif » | Lot 115. |
| 71 | Se connecter par courriel et mot de passe, sans adresse ni clé | ✅ planche `connexion.html` validée le 23/12, « oui ». Sa gêne : « a chaque fois sur mon pc je suis deconnecté et je dois retrouver les deux clés sur supabase, cest pas du tout pratique ». Un seul projet Supabase pour tous, celui d'aujourd'hui : « pourquoi yaurait besoin d'un autre supabase si on dit que l'actuel c'est celui de freel ? ». Tranche la décision 21 vers des comptes hébergés ; **les lots 63 à 65 restent à faire avant d'ouvrir à des clients** | Lot 120 |
| 72 | Un démarrage guidé pour qui ouvre son compte | ✅ demandé le 23/12 : « faut guider je pense sur les premiers éléments a renseigner genre sa missin, les informations de sa société et tout ». Planche `demarrage.html` validée le même jour, « Oui, code-le ». Pour la bêta : « on fait comme si on commercialisait mais on leur donne acces a tout » | Lot 121 |
| 73 | Inscriptions sur invitation, et suppression de son compte par soi-même | ✅ planche `invitations.html` validée le 24/12 (« oui »). Une adresse non invitée est refusée par le serveur ; l'invitation est un message que le propriétaire envoie lui-même | Lot 122 |
| 69 | Des termes comptables à la place d'« à toi » | ✅ demandé le 23/12 : « bénéfice après impôt du mois / de la facture reçue », planche `termes-comptables.html` validée le même jour, « ok ». Le bénéfice de la facture prend la tête du Pilote, « reste à te verser » passe dessous (lot 118) |
| 70 | Le foyer par année, le PER, les doublons, les intérêts | ✅ demandé le 23/12, planche `per-foyer-doublons.html` validée le même jour (« ok »). Écarts avec la planche : le PER vit dans Réglages, le Pilote y mène ; en janvier le calcul ne s'arrête pas, il reprend l'année d'avant et le dit | Lot 119 |
| 74 | Une alerte quand un paiement URSSAF ou d'impôt ne colle pas, et les deux courbes qui montrent où | ✅ demandé le 23/12 : « j'aimerais avoir l'alerte dans pilote et que ça mene sur des courbe cumulé qui me montre le prevu qui aurait du etre payé par rapport à mes factures vs la courbe de ce que j'ai vraiment payé et avec les indications de où ça ne colle pas ». Première planche commentée, « alerte pas assez speficique et explicite » ; la deuxième, `ecarts-de-paiement.html`, validée le même jour, « ok ». Lu comme : le prévu suit les **encaissements** HT, posés à la date limite, parce que l'URSSAF se paie sur l'encaissé et que le décalage normal d'un mois se lirait comme un écart | Lot 123 |
| 75 | Factures compte à l'encaissement, comme l'Analyse | ✅ le 23/12 : « dans facture, le "payé" est different du montant de analyse » ; sur le payé par année d'émission : « comptablement, cette vue n'a absoluement aucun sens ». Deux dessins refusés (« on peut ameliorer le contraste ? »), le troisième, `factures-encaisse.html`, validé le 24/12 à 0 h 11, « ok » | Lot 124 |
| 87 | Les missions par année, et des jours qui disent leur période | ✅ demandé le 28/12, mot pour mot : « c'est pas forcément clair, ça le serait plus si on jalonait par année » ; planche `missions-par-annee.html` validée le même jour (« Nickel »). Lu comme : une année civile à la fois ; un reste à produire dit ses dates, sa part par année et les congés retirés ; le nombre du carnet garde sa règle, douze mois au plus sans date de fin | Lot 140 |
| 84 | Le thème se change depuis la barre du haut, et « Règles de classement » se dit autrement | ✅ demandé le 28/12 : « "tes règles de classement" je ne comprends pas ce que c'est. Possible d'avoir un raccourci pour modifier les thèmes depuis la barre du haut tout le temps accessible ». Planche `theme-et-classement.html` validée le même jour, « OK top ». Revient sur la décision 4 pour le thème | Lot 135 |
| 85 | Trésorerie, les mouvements du mois en cascade | ✅ demandé le 28/12 : « un résumé qui me dit combien sont parti en provision sur le mois, combien sont sortie […] qui donne la balance du mois […] combien sont rentrés ». Première planche commentée le même jour : « Très bonne idée le waterfall. Il faut rajouter une ligne après la balance de la provision et encore après ça donne naturellement la trésorerie net et là on comprend tout. Et au cliqué sur une barre on voit son détail et on est bon », le montant de chaque provision « sur le graph direct », et les comparaisons au mois précédent : « surcharge visuellement la page on peut retirer ça pour le moment ». Lève, pour ce seul endroit, le refus d'une cascade (tableau « Abandonné ») : elle part de l'argent du compte, pas d'un « net » comptable | Lot 138 |
| 76 | Le solde part de toutes les lignes du relevé, et se vérifie contre la banque | ✅ planche `solde-cale-sur-le-releve.html`, montrée le 26/12 et validée le même jour (« Ok »). Ajout par rapport à la planche : une rentrée sans réponse est dans le solde, mais pas dans la trésorerie nette, parce que la TVA et les cotisations y sont peut-être dues | Lot 126 |
| 77 | Chaque facture payée dit de combien de jours elle l'a été en avance ou en retard, en couleurs | ✅ demandé le 28/12 : « pour chaque facture c'est possible de rajouter "paye x jours en avance ou en retard, un statut sur le paiement avec des couleurs ». Planche `factures-ponctualite.html` validée le même jour : « Je valide tes planches ». Le retard est en rouge | Lot 130 |
| 86 | Le mode démo se choisit sur l'écran de connexion, et le premier envoi se propose tout seul | ✅ demandé le 28/12 : « faudrait un choix au moment de la connexion à un compte de se connecter en mode demo » et « pour le premier geste faut un popup ou un truc pour informer ». Planche `premier-envoi.html` validée le même jour, « OK top » | Lot 137 |
| 89 | La démo montre 100 000 € HT par an, en dix factures égales | ✅ demandé le 28/12, choisi le 29/12 contre 80 000 €, conseillé pour rester sous le plafond | Lot 142 |
| 80 | Un seul CA, et dire s'il est encaissé ou projeté, HT ou TTC | ✅ demandé le 28/12 : « Il faut pas plusieurs calcul quand on parle du CA il faudrait n'avoir qu'une même formule et piocher l'info au même endroit », puis « Faut indiqué si c'est un CA projeté ou la valeur HT réalisé actuellement dans ce cas » et, sur le cumul de l'Analyse, « faut bien indiquer que c'est du TTC alors » | Lot 134 |
| 81 | L'Analyse après ses retours : moyennes sur le graphe, délai avant retard, d'où vient le prévu, CA de tous les clients | ✅ demandé le 28/12 : « j'aimerais la moyenne sur la période de ce que je peux me verser et la moyenne de ce que je me suis versé aussi sur le graph avec deux lignes », « combien de jours il reste avant que la prochaine facture soit en retard », « sur quoi est basé le prévu ? », « un camembert éclaté de la répartition du CA par client et pas juste le premier ». Planche `analyse-retours-28-decembre.html` validée le même jour : « Nickel » | Lot 139 |
| 82 | Achats : une catégorie posée automatiquement, et ce qui revient séparé de ce qui est ponctuel | ✅ demandé le 28/12, planche `achats-categories.html` validée le même jour (« Nickel »). Une catégorie devinée se lit avec sa raison, ne s'enregistre pas et n'ouvre aucun droit à TVA. La mutuelle compte dans les dépenses | Lot 136 |
| 88 | Clients ouvre sur l'année, tous clients réunis, et dit ce que chaque client final a payé | ✅ demandé le 28/12 : « à l'ouverture on est direct sur un client, ça serait bien […] qu'il y ait les indicateurs de l'année confondant tous les clients, des graph, les paiement », et « un camembert quelque part » pour une mission à deux clients. Planche `clients-annee.html` validée le même jour (« Ok ») | Lot 141 |
| 68 | FREEL aide à repérer une erreur d'impôt : cases à laisser vides, avis comparé, prélèvement anormal | ✅ demandé le 23/12 : « c'est aussi un atout que l'appli peut avoir, si j'ai fait l'erreur dautres peuvent aussi la faire », planche `avis-d-impot.html` validée le même jour : « je valide le model » | Lot 116. |
| 64 | Le relevé rangé par rubrique, comparé au prévu du mois | ✅ planche `releve-par-rubrique.html` validée le 23/12. Sa demande, au test du lot 111 : « ça reste compliqué à mettre a jour. c'est possible d'essayer de repartir automatiquement entre categories genre "autre dépense réccurente" […], URSSAF, Impot, TVA, CFE, Rémunération (que dans ce cas de figure, on a le "dont impot") ensuite faut voir si on peut faire un rapprochement par rapport aux previsions de sorties et de rentrée par mois. […] et répondre juste sur les trucs ou ya un doute surtout pour les impots ». Sa réponse à la planche : « beaucoup plus lisible et plus simple pour faire les rapprochement. presque ça pourrait lors d'un import indiquer qu'une facture a été payée et proposer de changer le statut en 1 clic dans le pilote. code et je teste ». Lu comme : FREEL range tout, un seul « Enregistrer » écrit, parce qu'encaisser une facture entre au livre des recettes ; le Pilote propose la facture trouvée payée, et ce clic n'écrit qu'elle | Lot 112. |
| 63 | Le rapprochement du relevé, à plusieurs, et les dépenses qui reviennent | ✅ planche `rapprochement.html` validée le 23/12. Sa demande : « t'as une liste de dépenses anticipée […] il faut que je puisse en définir. comme ma rc pro et qu'il comprenne que ces depenses sont une depenses reccurentes […] le rapprochement peut se faire partiellement si le montant colle. par exemple j'ai deux virement vers mon compte pro pour 3 prelevements ». Sa réponse, mot pour mot : « faut pouvoir ajouter la facture a posteriori comme justificatif et faut aussi pouvoir le rajouté independament du relevé et que le rapprochement se fasse lorsque j'ajouterai un relevé à jour. partons sur ta proposition et je teste et je te fais un retour ». Lu comme : la planche telle quelle ; un achat noté avant le relevé se range seul à l'import (montant et date), ce que la décision 41 laissait à confirmer ; une combinaison de lignes se propose et ne se classe jamais seule | Lot 111 |
| 62 | La page Missions, « Tes missions » | ✅ planche `missions.html` validée le 23/12, mot pour mot : « ok bien, t'as bien repris toutes les fonctions que j'avais aussi ? je pouvais mettre des sous périodesà des rythmes differents en previsions et pour une meme mission mettre plusieurs sous missions », puis, ces deux points ajoutés à la planche : « tu peux tout coder et fusionner quand cest bon ». Lu comme : la planche telle quelle, et les périodes libres et les coordonnées du client final, perdues depuis l'ancienne version, rétablies | Lot 110 |
| 61 | Les listes rangées par état : un état à la fois | ✅ planche `listes-groupees.html`, proposition 2 choisie le 23/12. Sa demande : « ya peu de contraste et tout est un peu confus. c'est pareil pour tous les endroits ou tu applique ce modele genre les factures par exemple ». Puis : « tu peux tout coder et fusionner quand cest bon » | Lot 109. |
| 35 | Version banque de la Synthèse | ✅ demandée le 19/12 dans la conversation de l'audit de la Synthèse (dossier pour une banque) : « tu peux le faire toi-même ? », « mettre à jour mon appli directement ? ». Lu comme : coder la version banque d'après la maquette de l'audit, en PR à fusionner par le propriétaire (règle 6). Il demande aussi de s'inspirer d'une autre application de budget qu'il utilise : le panneau « Avant de l'envoyer » en reprend la liste « à traiter avant d'envoyer » ; le reste des idées est rangé dans l'audit, à dessiner avant tout code | Lot 72 |

## Dates officielles relevées (11/11/2026)

Relevé fait pour la décision 10, sur les sites officiels. Chaque règle sera
citée dans le code qui l'applique (lot 34) ; une date publiée année par année
reste une `hypothese` pour les années non publiées.

| Échéance | Règle officielle | Source |
|---|---|---|
| URSSAF, micro-entrepreneur, déclaration et paiement | Mensuel : dernier jour du mois suivant. Trimestriel : 30 avril, 31 juillet, 31 octobre, 31 janvier. Reportée au jour ouvré suivant si elle tombe un samedi, un dimanche ou un jour férié — sauf annonce contraire (31/10/2026 maintenu un samedi) | autoentrepreneur.urssaf.fr, « Déclarer et payer mes cotisations » et actualité du 31/10/2026 |
| CFE | Solde au 15 décembre ; acompte de 50 % au 15 juin si la CFE de l'an passé atteint 3 000 € ; jour ouvré suivant si le 15 tombe un week-end. Prélèvement à l'échéance : adhésion jusqu'au 30 novembre. Mensualisation : jusqu'au 30 juin | impots.gouv.fr, « Comment puis-je accéder à mon avis d'acompte ou de solde de CFE » ; dépliant CFE 2026 |
| Impôt sur le revenu, solde de l'année N-1 | ≤ 300 € : une fois, fin septembre. > 300 € : quatre prélèvements égaux de septembre à décembre (2026 : 25/09, 26/10, 25/11, 28/12 ; relu le 22/12, impots.gouv.fr et service-public A16659). Avis édités en octobre : deux prélèvements (2026 : 25/11, 28/12) | impots.gouv.fr, « Le montant de mon impôt est supérieur à 300 € » ; pages « PART 25/09/2026 » ; economie.gouv.fr, « Impôt : vos échéances du mois » |
| Impôt sur le revenu, acomptes du prélèvement à la source (BNC) | Le 15 de chaque mois ; sur option, le 15 février, 15 mai, 15 août, 15 novembre ; jour ouvré suivant | impots.gouv.fr, « Les acomptes de prélèvement à la source » ; BOFiP BOI-IR-PAS-30-20-10 |
| Impôt sur le revenu, première année BNC | Aucun acompte obligatoire l'année de création ni jusqu'au 31 août N+1 ; l'acompte est calculé après la déclaration et prélevé **à compter de septembre N+1**. Acompte volontaire possible dès le début | BOFiP BOI-IR-PAS-20-20-20 (début de perception), exemple d'une activité créée le 1er avril N |
| TVA d'un redevable, régime réel normal | Déclaration 3310-CA3 mensuelle, déposée et payée le mois suivant, à la date de l'espace professionnel (fenêtre du 15 au 24, variable d'un mois à l'autre). Entreprise individuelle : selon l'initiale du nom — Paris, 92, 93, 94 : A à H le 15, I à Z le 17 ; autres départements : A à H le 16, I à Z le 19 | BOFiP BOI-TVA-DECLA-20-20-10-10 (version en vigueur depuis le 18/01/2023) ; calendrier fiscal impots.gouv.fr |
| TVA, régime simplifié | **Supprimé au 1er janvier 2027** (loi de finances 2025, art. 38) : passage automatique au réel normal (CA3) ; dernière CA12 au 4 mai 2027 pour 2026 ; aucun acompte en décembre 2027, ni en juillet 2027 pour un exercice civil | impots.gouv.fr, actualité du 22/09/2026 |
| TVA autoliquidée d'un franchisé (service acheté à un prestataire de l'Union) | Obligation confirmée : demander un numéro de TVA intracommunautaire, autoliquider, **déclarer et verser en France** (CA3, ligne A3). **Aucun texte lu ne fixe une échéance propre au franchisé** : le calendrier de la CA3 ci-dessus est le seul publié ; il s'appliquera en `hypothese`, source citée, et l'écran le dira | impots.gouv.fr, « Je suis micro-entrepreneur… Ai-je des obligations déclaratives en matière de TVA ? » (modifiée le 14/10/2026) ; notice 3310-CA3 |

## Ordre d'exécution adopté le 12/11, complété le 13/11 — 33 lots restants

Validé par le propriétaire (décision 15). **L'ordre est celui de ce tableau,
pas celui des numéros** : les lots 28 à 45 gardent leur nom, les nouveaux
prennent la suite (46 à 55), puisqu'un nom de lot ne se réutilise jamais. Le
détail des lots 28 à 34 est plus bas, celui des lots 46 à 55 juste après ce
tableau. Les motifs sont dans `AUDIT-PRODUIT-ET-INTERFACE.md`.

Une PR par lot, ouverte au premier commit, fusionnée seulement une fois finie
au sens de `CLAUDE.md`. Tout lot d'interface part d'une maquette validée et se
livre à 390 px (décision 19). Tout lot qui touche une entrée, une sortie ou le
compte relit `AUDIT-SECURITE.md` — son §7 porte les exigences des lots déjà
prévus.

Les lots 56 à 62 (sécurité avant publication, décision 21) sont placés selon la
règle du projet — l'irréversible d'abord : la chaîne qui publie et la mémoire
du compte avant tout nouveau changement de schéma, le reste avant l'ouverture.

| Ordre | Lot | Contenu | État |
|---|---|---|---|
| 1 | 28 | « Déclarée » datée, « ignorée » au rapprochement (schéma 21) | ✅ fusionné le 14/11 (PR #325) |
| 2 | 56 | **Sécurité** — la chaîne qui publie est verrouillée | ✅ fusionné le 14/11 (PR #326) ; reste les réglages du dépôt (§6), au propriétaire |
| 3 | 57 | **Sécurité** — le compte garde la mémoire : historique côté serveur, règles durcies | ✅ fusionné le 14/11 (PR #332) ; le SQL reste à exécuter par le propriétaire |
| 4 | 29 | « Enregistrer en brouillon » | ✅ fusionné le 14/11 (PR #335) |
| 5 | 32 | Vérification sur les données réelles (hors dépôt) | ⬜ attend l'export du propriétaire — annoncé le 7/12 en CSV ; la sauvegarde JSON complète de l'ancienne version (`exportJSON`) lui est demandée en plus. Les deux se lisent dans le dossier temporaire de la session, rien n'en sort vers le dépôt |
| 5 bis | 32 bis | Import de relevé CSV : la retenue à la source (`tax`, `fee`) déduite du montant | ✅ fusionné le 8/12 (PR #412) — trouvé sur le relevé réel du propriétaire : le solde reconstitué dépassait le sien de la somme des retenues ; il tombe au centime depuis (solde confirmé par le propriétaire). Test factice de même forme, deux mutations qui tombent. **Limite** : l'empreinte d'une opération contient son montant ; une ligne à retenue importée AVANT le correctif (montant brut) n'est pas reconnue à la réimport — doublon, et son « ignorée » ne suit pas. À traiter si le propriétaire a déjà importé un tel relevé (question posée le 8/12) |
| 6 | 46 | Facture conforme 2026-2027 | ✅ fusionné le 14/11 (PR #336, schéma 22) |
| 7 | 33 | « Reste à sortir » : un seul total | ✅ fusionné le 14/11 (PR #337) |
| 8 | 35 | Mis de côté pour l'impôt, sur le compte personnel (redéfini, décision 17) | ✅ fusionné le 15/11 (PR #338, schéma 23) |
| 9 | 58 | **Sécurité** — l'ancienne version est bridée, l'application refuse le cadre | ✅ fusionné le 15/11 (PR #339) |
| 10 | 59 | **Sécurité** — appareil perdu, fichier piégé | ✅ fusionné le 15/11 (PR #340) |
| — | — | Direction visuelle | ✅ retenue le 13/11 (décision 20) : `design/DIRECTION-VISUELLE.md`, maquettes dans `design/direction/` |
| 11 | 51 | Nouvelle navigation et jetons de style | ✅ fini le 16/11 : navigation validée et posée (PR #341, #345, #346, #347 à fusionner) ; composants de la planche reportés à leur premier écran (lots 49, 52) |
| 12 | 53 + 34 | Écran Obligations, frise aux dates officielles | ✅ fini le 20/11 : calcul (PR #348, #349), écran (PR #350) ; quatre restes rangés dans leur lot — champs de TVA en Réglages (41), histoire de l'option VL (34-bis), flux du Pilote vers le dossier (52), pièce « autre » à l'écran (55) |
| 12 bis | 34-bis | Profil Cipav, plafond du versement libératoire, histoire de l'option (schéma 26) | ✅ fini le 21/11 (PR #352) |
| 13 | 31 | Une mission à plusieurs clients | ✅ fini le 16/11 : calcul (PR #343, schéma 24), écrans (PR #344) |
| 14 | 48 | Mission enrichie et carnet de commandes | ✅ livré le 21/11, en commits locaux (A schéma 27 et règles, B écran, C téléphone, D « à faire ») ; deux restes rangés ci-dessous — le facturé hors fenêtre, « Devis envoyé le » |
| 15 | 49 | Trésorerie à douze mois | ✅ livré le 21/11, en commits locaux (A1 schéma 28 et décision 24, A2 calculs, B écran, C téléphone, D « et si ») ; placements sans maquette à montrer (seuils, vue Année) ; restes rangés ci-dessous |
| 16 | 50 | Ce que je gagne vraiment | ✅ fini le 29/11 (PR #373, #375, #376, #377) |
| 17 | 52 | Le Pilote en quatre réponses | ✅ fusionné le 4/12 (PR #379) ; restes clos, relus le 6/12 contre 52 bis à quater : « ≈ » et état de déclaration (52 bis, #396), ligne unique de « À faire » (#398), nom du client sur chaque ligne (déjà porté par `aTraiter.libelles` : factures en retard et fins de mission nomment le client ; les autres sujets n'en ont pas), carnet « signé ou à produire » (tranché par la case Activité de 52 quater, #399 : faits · signés · à trouver). Point 6 de l'état du 4/12 (héros local, pas de carte `e-hero` commune) : assumé, rien à faire |
| 18 | 54 | Graphiques | ✅ fini le 6/12 (PR #380, #400, #403 — clôture documentaire) : palette mesurée, texte de graphique mesuré à 390 px, impôt et TVA nommés, légende du dû dans l'ordre de la barre |
| 19 | 55 | Listes, formulaires, clôture du mois | ✅ fini le 6/12 (PR #381, #382, #383, #404) |
| 20 | 47 | Facture électronique : émission — **avant le 01/09/2027** | ⏸ reporté le 4/12 sur décision du propriétaire : il émet ses factures sur sa plateforme agréée, FREEL n'a pas à le faire « pour le moment dans cette configuration » ; d'autres utilisateurs pourraient choisir une autre plateforme. Sources consignées (`FACTURATION-ELECTRONIQUE-SOURCES.md`) pour la reprise ; **à rouvrir si un utilisateur émet depuis FREEL** (échéance 01/09/2027). Lot 73 : l'échéance figure aux obligations, rappel six mois avant, éteint par le jour noté dans Réglages › Facturation |
| 21 | 37 | Lieu par défaut du client ; état d'un compte rendu | ✅ fusionné (PR #387, schéma 31) |
| 22 | 39 | Achats : catégorie et compte d'une dépense, filtre, import OFX, achat en photo | ✅ 5/12 (PR #389) — compte (schéma 32), filtre calculé sur les faits complets et appliqué en sortie, import OFX, catégorie (neuf valeurs + « non classée »), pièce par appareil photo **au détail de la dépense** (le raccourci « Achat en photo » du Pilote ouvre l'ajout, puis la photo se prend au détail : deux temps ; la photo d'abord est à arbitrer au lot 40). Reporté au **lot 40** : renommer / retirer un compte (un retrait doit dire ce que deviennent ses opérations) |
| 23 | 40 | Justificatifs : suppression encadrée, archive d'une année ; **reportés du lot 39** : renommer / retirer un compte, achat en photo d'abord | ✅ 5/12 (PR #390) — fait : « Tes comptes » (renommer ; retirer, qui passe ses opérations et dépenses à « non précisé » en comptant par le compte effectif), suppression d'une pièce que plus rien ne désigne (refus par référence + archive complète exigée, liste id → empreinte), archive d'une année non restaurable, achat en photo d'abord. Planche des écrans : `design/direction/comptes-pieces.html`, validée par le conseiller sur délégation du propriétaire (à revoir avant la fusion). **Reste → lot 40 bis** : synchronisation des pièces |
| 23 bis | 40 bis | Pièces : lien vers la facture rangée ailleurs (OneDrive), à la place de la synchronisation | ✅ 5/12 — **réorienté par le propriétaire le 5/12** : plutôt que d'envoyer les pièces chez Supabase, un lien par facture émise et par achat (`lienPiece`, schéma 33, https seul, hôte réel affiché, ouvert en `noopener noreferrer`). Lu par aucun calcul : un lien n'est pas une pièce et ne justifie aucune TVA. Fait : domaine `lienPiece.ts`, contrôle d'entrée, écritures (le lien survit aux autres écritures, testé), composant `LienPiece` au détail d'un achat et d'une facture, `verifier` vert. Captures relues le 5/12 (fiche d'une facture, détail d'un achat ; bureau et 390 px, calme et nuit) ; écran accepté par le propriétaire et validé par le conseiller le 5/12. Le SQL de stockage (`supabase.pieces.sql`) est **gardé en réserve, inactif** ; la question clair/chiffré est **sans objet** tant qu'aucune pièce ne part. Un lien « toute personne disposant du lien » est une clé d'accès, copiée dans les faits du compte, ses 20 états précédents et l'export JSON : **le bloc le dit avant le collage** (5/12, accord du propriétaire), et se tait une fois le lien posé |
| 23 ter | 40 ter | Photo vers OneDrive par le menu « Partager » du téléphone, lien collé ensuite | ✅ 5/12 (validé par le conseiller) — choisi par le propriétaire (voie A) : au détail d'un achat, « Partager la photo… » (`navigator.share` avec fichier, `infra/partage.ts`), copie dans FREEL facultative (case cochée par défaut, dite sans empreinte ni TVA récupérable quand elle est décochée), puis le champ du lien prend le focus avec la consigne « appui long › Copier le lien ». **Le menu ne renvoie pas l'adresse** : le lien ne se remplit jamais seul. Corrigé après avis du conseiller : la photo prise à l'ajout (« photo d'abord ») se partage depuis le détail qui s'ouvre ensuite, et la case précède le champ photo. *Plus tard* : photo depuis la fiche d'une facture (pas de photo directe aujourd'hui) ; **constat sur téléphone après fusion** — le déploiement ne se fait que depuis `main`, aucun aperçu par branche ; le bouton se masque seul si le navigateur ne sait pas partager, un échec reste donc sans dommage. PR « à fusionner après #393 » |
| 23 quater | 40 quater | Relecture des lots 39 à 40 ter (demandée par le propriétaire le 6/12) | ✅ 6/12 (#397, validé par le conseiller) — **import OFX quadratique** corrigé (3,9 Mo figeaient la page 101 s ; venu du lot 39) ; **opérations identiques le même jour fusionnées à l'import** corrigé (k lignes, j connues, k − j ajoutées ; antérieur au lot 39, figé par un test du lot 39 changé délibérément ; réimporter un relevé récupère celles perdues) ; **nom de compte venu d'un fichier** borné comme à la saisie. Gardes relues et tenues par un test (mutation) : refus de supprimer une pièce non archivée ou encore jointe, lien en https seul, import par compte, comptes en double ou fantômes refusés à l'entrée. Vérifié, déjà en place : export CSV du livre neutralisé contre les formules. Ouverts, laissés par le lot 40 : capture `factures-piece` en échec ; « Retirer » offert sur chaque compte, à revoir avec le propriétaire |
| 23 quinquies | 40 quinquies | Écrans des lots 39 à 40 ter conformes à `comptes-pieces.html` (contrôle visuel du 6/12 : non conforme) | ✅ 6/12 (PR #405) — (1) nom et « Renommer » côte à côte, « Retirer » pour le seul compte choisi à l'import (décision du propriétaire, test nommé, mutation : trois tests tombent) ; (2) archive d'une année : années de la plus ancienne à la plus récente en sélecteur segmenté, trois comptes alignés, encadré ambré, bouton plein ; (3) bouton de fichier et flèche de liste du Relevé (limités au Relevé), texte du champ de fichier plus tronqué ; captures relues (Relevé au jeu d'essai, bureau et 390 px, avec « Retirer » et sa confirmation : vue `tresorerie-releve-retirer` ; Réglages › Données, bureau et 390 px). **Reste, reporté au lot 30** (contrôle visuel final) : (4) les vues que la démonstration ne peut pas montrer — pièces que plus rien ne désigne, achat avec pièce et « Partager la photo » — la démonstration n'a ni compte bancaire ni pièce. L'année 2024 de la planche était un exemple : le sélecteur suit les faits. Constat d'origine — (1) « Tes comptes » : « Retirer » offert sur chaque compte au lieu du seul compte choisi, avec confirmation sur place ; nom et « Renommer » empilés au lieu de côte à côte ; (2) « Archive d'une année » : tableau Recettes / Dépenses / Pièces aligné à droite au lieu d'une ligne de texte, « Non restaurable. » dans un encadré ambré, bouton principal plein, sélecteur d'année segmenté (et 2024 absente du sélecteur : à vérifier) ; (3) contrôles natifs (« Choisir un fichier », liste « Non précisé ») à styler ; (4) captures manquantes à ajouter au jeu de démonstration : pièces que plus rien ne désigne (carte vide aujourd'hui), détail d'un achat AVEC pièce et « Partager la photo », filtre par compte, confirmation du retrait, et les vues à 390 px. Le point (1) recoupe la question ouverte au propriétaire sur « Retirer » |
| 24 | 41 | Réglages de facturation : numérotation, mentions (le coffre est passé au lot 53) | ✅ 6/12 (PR #395) — numérotation, pénalités, TVA, exploitant ; coffre fermé (remplacé par le lien par pièce) |
| 25 | 42 | Hors ligne, retard affiché, synchronisation automatique à l'ouverture — **sans temps réel** | ✅ avancé le 22/11 à la demande du propriétaire, livré le 22/11 en commits locaux (A la règle, B le moteur, C l'écran) ; une première ouverture de Réglages › Compte sur chaque appareil déjà relié |
| 26 | 43 | Comparateur micro-BNC / déclaration contrôlée, poids des frais réels — **sans l'onglet banque** | ✅ 6/12 (PR #407) — barème TNS 2025-2026 après la réforme de l'assiette (`bareme/tns.ts`, retraite sur les circulaires de la Cnav, le reste en hypothèse sur un barème d'éditeur, recoupé sur des exemples publiés) ; comparaison de ce qui reste, frais d'équilibre ; carte en Simulateurs d'après la planche validée, préremplie des faits (recettes encaissées, achats TVA récupérée déduite, CFE, foyer) ; s'abstient sous l'ACRE, hors Cipav, en BIC, foyer incomplet. À reprendre quand l'Urssaf publiera son propre barème 2026 : les lignes hors retraite passent alors de ◇ à publiées Pour le **lot 30** : la démonstration montre la carte en abstention (ACRE en 2026, foyer vide) ; son résultat ne se voit qu'en retouchant les faits |
| 26 bis | 43 bis | Le poids des frais sur Achats (F8) : frais de l'année ÷ recettes, à côté des 34 %, avec la précaution de F8 et le lien vers le comparateur — planche validée le 6/12 (option B ; en franchise, « comme l'audit ») | ✅ 7/12 — PR #410 |
| 26 ter | 43 ter | Barème TNS 2027 (PASS, taux) dans `bareme/tns.ts` — **avant juin 2027** : passé mai, 2027 est le seul exercice ouvert à l'option, et sans ce barème le comparateur s'abstient toute l'année | ⬜ — 11/12 : PASS 2027 publié, **48 900 €** (arrêté du 18/11/2026, Urssaf « plafond annuel de la Sécurité sociale ») ; manquent le SMIC horaire au 1er janvier 2027 (assiette minimum de la retraite de base = 450 × SMIC, décret attendu fin décembre) et les taux de la LFSS 2027 : ne pas saisir avant, la table refuserait mieux qu'elle n'inventerait. **13/12 — recherche** : LFSS 2027 **non adoptée** (nouvelle lecture à l'Assemblée depuis le 8/12, censure rejetée le 11/12, adoption définitive visée au 19/12, saisine du Conseil constitutionnel probable) ; SMIC : **décret n° 2026-1082 du 25/11/2026** (JO du 26/11, Légifrance JORFTEXT000055143987) — **12,51 €/h au 1/12/2026**, revalorisation de janvier **anticipée** ; ce sera le SMIC du 1/1/2027 sauf nouveau décret d'ici là — à reconfirmer le 2/1/2027. Bloqué par la LFSS : toujours ⏸ |
| 27 | 44 | Envoi du compte rendu par courriel ; la semaine sur le Pilote ; la facture ne part plus par courriel (lot 47) | ✅ 6/12 (PR #408) — compte rendu : « Envoyer par courriel » (Outils › Compte rendu) ouvre la messagerie par un lien `mailto:` avec objet et texte vouvoyés (`courrielCra.ts`), PDF téléchargé à côté (un `mailto:` ne joint rien, RFC 6068), ou le menu « Partager » du téléphone avec le PDF joint ; aucun service d'envoi. Pilote : case « Cette semaine » sous « À déclarer, à payer » (option A de `pilote-semaine.html`, décision 28) — cinq jours lus sur le planning, échéances de paiement des factures de la semaine, samedi et dimanche compris, « Attendu sur le compte cette semaine » ; le week-end, la semaine qui vient. Comparaison N−1 : déjà à l'Analyse. La facture par courriel reste au lot 47, en pause |
| 28 | 45 | Raccourcis clavier — **sans le harnais différentiel** | ✅ 6/12 — PR #409 |
| 29 | 60 | **Sécurité** — une origine à soi, des en-têtes | ⏸ reporté le 7/12 (décision 22) — dû avant toute ouverture au public |
| 30 | 61 | **Sécurité** — ce qu'un site public doit dire | ⏸ reporté le 7/12 (décision 23) — dû avant toute ouverture au public |
| 30 bis | 66 | Rapport de synthèse en PDF (décision 29) : ce que l'ancien `exportPDFReport` disait, lu aux sources de la nouvelle version ; morceau chargé au clic, rien dans l'entrée | ✅ 8/12 — PR #411 : sélecteur `rapportDeSynthese`, balance du compte pro, modèle et PDF, fenêtre de période ; ≈, ◇, − empruntés à Symbol |
| 30 ter | 67 | **Faux** — TVA de l'année où la franchise se perd (constaté le 8/12 sur les données du propriétaire, lues dans le dossier temporaire) : CA12 estimée à « ≈ 0 € » quand des encaissements d'après le passage n'ont pas de TVA ; acomptes de l'année suivante tus ; phrase non sourcée de la 1447-C | ✅ 8/12 (PR #413) — `montantDuDossierTva` s'abstient en nommant les pièces (CA12, CA3, base des acomptes) et garde l'étape de paiement ; acomptes émis même sur base inconnue, montant ≈ 55 % / 40 % (CGI 287, 3), dus dès 1 000 € ; motif affiché au dossier ; 1447-C réécrite sur CGI 1477 et 1478 II |
| 30 ter bis | 69 | **Faux** — la suite du lot 67 : la date et le critère du passage à la TVA ; la provision de TVA du Pilote (`tvaAReverserDe`) comptait pour zéro les prestations d'après le passage encaissées sans TVA | ✅ 11/12 (PR du lot 69) — **règle** : depuis le 01/01/2025, la franchise cesse « à compter de la date de ce dépassement et non plus à compter du premier jour du mois » (rescrit BOI-RES-TVA-000198 du 28/05/2025, § 1.2 ; CGI 293 B, III au 01/01/2025 ; loi 2023-1322 du 29/12/2023, art. 82). Le BOFiP BOI-TVA-DECLA-40-10-20 en ligne jusqu'au 01/07/2026 (version du 18/01/2023, § 160) disait encore « 1er jour du mois » : il commentait le texte d'avant. `assujettissementTva` date le dépassement au jour de l'encaissement qui fait franchir (`depuisLe`) ; les **dépenses** se rangent au jour de paiement (`regimeTvaLe`, dossier et provision) ; les **recettes** au mois de **prestation** (`regimeTvaDeRecette` : CGI 269, 1-a bis, BOI-TVA-BASE-20-20 — décomptes mensuels à terme échu, fait générateur à l'expiration de la période), plus à l'encaissement : le filtre du lot 67, le compteur « factures sans TVA » et l'émetteur d'une facture (`emetteurDe(…, moisPrestation)` : une facture d'avant le passage rédigée après ne porte plus la TVA — CGI 283-3). Mois de prestation non dit : pris à l'émission, et le motif le dit. Provision : reçu × 20/120 sur les prestations d'après le passage encaissées sans TVA (client en France). Libellés au jour (« depuis le 20 septembre 2026 »), règle et source à l'écran |
| 30 ter ter | 69 bis | **Faux** — (1) le geste « TVA à ta charge » sur une facture encaissée sans TVA (décision 34 : pas de rectificative) : TVA en dedans du reçu fixée sur la facture, qui lève l'abstention du lot 67 — **écran sans maquette : planche au propriétaire d'abord** ; (2) le rattachement d'une échéance de TVA à son obligation (un solde N−1 payé en juillet se range aujourd'hui sur l'acompte de juillet) ; (3) la provision ne retranche pas encore les acomptes payés, à vérifier ; (4) **un prédicat, trois lecteurs** : le compteur « factures sans TVA » compte `tvaCollectee` nul ET 0, le refus du dossier et la provision seulement nul — une facture émise par FREEL en franchise (0 connu) pour une prestation du mois du dépassement échappe au dossier et à la provision ; les fixtures `tvaCollectee: euros(0)` de `selecteurs.test.ts` et `selecteurs.autoliquidation.test.ts` passent par ce trou | ✅ 11/12 (PR du lot 69 bis) — (4) **fait** : `tvaDueNonPortee`, un prédicat pour le compteur, le dossier et la provision (0 et nul se valent ; ni annulée ni annulante — une facture annulée restait en provision) ; fixtures corrigées, mutations. (2) **fait** : `Echeance.obligation`, posé par « Saisir le paiement », validé à l'entrée ; sans lien, la limite la plus proche du mois ; `obligationDeTva` pour les obligations et la case 30 (solde de la CA12 et CA3 d'avril partageaient mai 2027). Pas de version de schéma : précédent d'`exercice`. (3) **vérifié** : les acomptes payés sortent déjà de la provision, test nommé. (1) **fait** : planche validée le 11/12 (« Ok » du propriétaire, rattachement au mois d'encaissement d'origine compris) ; annotation `Recette.tvaEnDedans { taux, le }`, rien d'autre ne bouge ; `partsDe` (TVA arrondie, HT au reste) lue par `recettesEncaissees`, la provision, le dossier, le livre, la performance et le poids par client ; l'avoir la reprend ; état, action, panneau, « Défaire » dans Factures ; pièces du dossier vers le geste. Restent des lecteurs du FACTURÉ (à l'émission : Activité, Argent) au montant du document, volontairement. Schéma **36** (`tvaEnDedans`, `obligation`) : une version antérieure calculerait faux sans rien dire, elle refuse le dossier. Passage à la TVA lu sur le reçu (le geste sur la recette du franchissement ne le recule pas). Avoir : la conséquence dit le hors-taxes et la TVA repris. Liens du dossier vers le panneau de la facture (`#/factures/tva-<id>`) ; texte du compteur à deux chemins (réglée : le geste ; en attente : avoir et réémission). `remunerationDuMois` sorti vers `selecteurs.flux` (entrée 79,84 / 80 Ko) |
| 30 quater | 68 | **La valeur à déclarer, avec son rationnel** (demande du propriétaire, 8/12) : pour chaque déclaration de TVA (CA12, acomptes, puis CA3) et pour la CFE, le montant à reporter et d'où il vient, ligne par ligne — écran sans maquette : planche d'abord. Après le lot 67 | ✅ 11/12 (PR #414) — planche `declarer.html` validée (décision 33). `casesDeDeclaration` : CA12 (5A, AC, 16·19, 20, 22·26, 28, 30, 33·54·56, 57) et CA3 (A1, 08, A3, 16, 20, 23, TD, 28, 32), chaque case à l'euro (0,50 pour 1), totaux sur les cases arrondies ; refus propagé depuis 5A ; 28 et 56 jamais négatifs, crédit et excédent dits ; case 30 : payé s'il égale l'acompte calculé, sinon l'acompte et ◇ (lot 69). Une source : le pied d'une déclaration est le solde au centime calculé avec les filtres de ses cases, dont la case 56 / 32 est l'arrondi (le pied de la CA12 comptait deux fois les acomptes) ; les acomptes partent de la case 57 de N−1. Somme des obligations de TVA = dû de la Trésorerie au centime, testé sur une année au régime simplifié. CA3 du franchisé : A3 complet, sans déduction. Case 30 : acompte incalculable mais payé → le payé, ◇. Franchisé de toute l'année : pas de CA12 à zéros. Panneau des lignes ouvert sur la période de l'obligation, ‹ › du même pas, pièces dépliables, « Copier les montants ». A3/AC : Union et hors Union (notice 3310-CA3 2026) ; taxe de A3 en 08 : ◇ à confirmer (notice muette). Acompte en trois lignes, CFE au douzième, 1447-C sans montant. Non fait : TVA sur immobilisations distinguée (dite en réserve sur la case 20) |
| 31 | 30 | Contrôle visuel final, contre les maquettes de `design/direction/` : Calme et un thème sombre au moins, quatre largeurs, clavier, lecteur d'écran | ✅ 12/12 — PR #417 |
| 31 bis | 30 bis | Ce que le contrôle visuel final a laissé : **d'abord les faux antérieurs** (URSSAF de juillet à deux montants — invariant 4, conseiller avant ; clôture ; débordement au jeu d'essai), puis les laids | ✅ 13/12 — PR #418 (après #417) ; ce qui demande un dessin → lot 70 |
| 32 | 62 | **Sécurité** — revue avant ouverture ; le propriétaire dit « on publie » | ⏸ ne peut passer tant que les lots 60 et 61 ne sont pas faits |
| hors plan | 63 à 65 | Comptes hébergés — seulement si la décision 21 retient le modèle B | ⬜ non engagé |
| 31 ter | 71 | **Les restes** (décidé par le propriétaire le 13/12 : « Fais le lot 71 », avant le lot 70) : tri des lignes ouvertes de toute la liste — périmé / attend le propriétaire / attend un texte / actionnable — puis l'actionnable, irréversible → faux → laid ; d'abord la revérification datée de la mention de franchise (avant le 01/01/2027) | ✅ 14/12 — #419 (tri des restes ; 243, 251, 242, 237, 250, 302, 212, 240, 283 ; « laid » 225, 226, 258, 303, 1293 ; schéma 37) |
| après les lots | 70 | **Revue d'ergonomie et d'utilité** (demande du propriétaire, 12/12 ; **lancée le 13/12** : « en prenant une vision de gestion d'entreprise et des indicateurs pertinents à avoir, puis de leur ergonomie. Quelles infos j'ai besoin d'avoir, et est-ce que je les comprends facilement ») : chaque écran, chaque graphique, chaque indicateur — sert-il, se trouve-t-il ? Point de départ noté : au Pilote, le bénéfice après impôt (actuel et projeté au 31/12) et la progression du CA sur N−1, aujourd'hui seulement dans Activité › Analyse (le Pilote porte CA encaissé et CA projeté). Planche avant tout code ; budget d'entrée à ≈ 0,2 Ko près. **Faux nommé, à y traiter** : à 390, la capacité par mois de « Rémunération : capacité et versé » n'a pas ses montants (`etroit ? ''`, voulu par un lot antérieur ; le corriger redessine le graphique) | ◐ engagé le 14/12 (« passe à l'analyse des indicateurs et ergonomie et utilité et justesse des infos ») — branche `-lot70` ; la liste A, perdue, est refaite en tête de l'analyse |
| après le lot 72 | 73 | **L'irréversible et le faux de l'audit du 19/12** (décision 36) : l'avoir numéroté ; l'émission électronique de 2027 aux obligations ; « Aujourd'hui » au lieu de « Dans 0 jour » ; la capacité en jours au lieu de l'« objectif », « à trouver » borné, l'année suivante en décembre ; la TVA franchie dite par sa date au lieu d'un anneau à 193 % ; le simulateur d'impôt branché sur le foyer | ✅ 19/12 — branche `-lot73`, partie du lot 72 fusionné ; schéma 38 |
| après le lot 73 | 74 | **Le Pilote par questions** (décision 36 ; actions 7, 8 et 13 en partie de l'audit du 19/12) : « À faire » en tête, la plus urgente d'abord, trois en vue et le reste replié ; « Te verser, ce mois-ci » à côté — le tenable en héros, le plafond du mois, le solde daté, ce que contient le solde replié ; la case « À déclarer, à payer » retirée ; la clôture du mois en carte du 25 au 5 ; « Ton année » sur toute la largeur | ✅ 19/12 — #423, fusionnée par le propriétaire ; branche `-lot74`, après #422. **Soumise au propriétaire sur captures** : codé d'après la maquette de l'audit, avec deux écarts dits plus bas |
| après le lot 74 | 75 | **Le texte qui oriente** (décision 36 ; action 10 et fin de l'action 13 de l'audit du 19/12) : « au planning, dont … faits » au lieu de « travaillés » pour le mois et la semaine en cours ; la semaine en liste au téléphone, au Pilote et dans Activité ; le vocabulaire de la table de l'audit (sans date de fin, à payer plus tard, résultat net après impôt, payer la TVA moi-même, mois de ton besoin) ; un sous-titre qui oriente au plan de charge | ✅ 19/12 — #424, fusionnée par le propriétaire ; branche `-lot75`, après #423. **Soumise au propriétaire sur captures** : deux propositions de l'audit corrigées, dites plus bas |
| après le lot 75 | 76 | **Activité, ce qui sert** (décision 37) : la carte « Congés » retirée, « + Nouveau › Congés » met le pinceau « Congé » en main ; une bulle pour la grille et son pinceau ; « Le mois en chiffres » sans les jours que l'en-tête dit déjà ; le week-end sans travail resserré ; « Sans date de fin » une seule fois dans les tuiles de Missions | ✅ 19/12 — #425, fusionnée par le propriétaire le 21/12 ; branche `-lot76`, après #424. **Soumise au propriétaire sur captures** |
| après le lot 76 | 77 | **Les mots justes** (décision 38) : `docs/GLOSSAIRE.md` ; le bénéfice avant impôt en tête, l'après-impôt dessous (Pilote, Analyse, Synthèse, rapport) ; trésorerie de sécurité, carnet de commandes, CFP, TVA due ; l'impôt sur le revenu à part des charges, dans la barre et les équations ; la règle des dépenses dite ; les mots retirés gardés par le vérificateur | ✅ 21/12 — branche `-lot77`, après #425 |
| après le lot 77 | 78 | **Un chiffre, une règle** (décision 38, action 3 de l'audit du 19/12) : le revenu par mois sur les mois entiers partout ; le TJM moyen pondéré par les jours ; l'impôt du dû relié à celui de l'Analyse ; le projeté à la centaine ; la marge sous le plafond au 31/12 d'abord ; « attendu », « avant impôt », « après impôt » là où un libellé ne disait pas sa règle ; après impôt en tête (décision 39) | ✅ 21/12 — #427, après #426 |
| après le lot 70 | 72 | **Version banque de la Synthèse** (décision 35) : une page A4 qui parle comme un banquier, à côté de la Synthèse ; correction du « dont » de la carte « Il te reste » | ✅ 19/12 — #421, fusionnée le 19/12 : `selecteurs.synthese.banque` (revenu retenu en deux lectures, capacité d'emprunt, planning lu sur la rangée de l'onglet Missions), `dureeMaxHcsf` (25 ans, hypothèse), écran `#/synthese/banque` chargé à la demande (31,3 / 40 Ko). **Écran sans planche : à valider par le propriétaire sur les captures** |

**Sortis du plan le 12/11** : le lot 36 (ses lignes sont reprises par les lots
48, 50 et 52) ; le lot 38 (actions rapides personnalisables — remplacé par
« À faire » du lot 52) ; le harnais différentiel du lot 45 ; la
synchronisation en temps réel du lot 42 ; l'onglet « Compte pro & banque » du
lot 43 (la banque passe sous Trésorerie au lot 51).

### Lot 85 — Les flux par nature (décision 41, repris par #431)

#### État de reprise (22/12, minuit) — à lire en premier par la session qui reprend

**La pile, à fusionner dans l'ordre** : #428, #429 et #430 sont fusionnées
(22/12) ; #433 (lot 82), #434 (lot 83), #435 (lot 84) sont prêtes, relues par
le conseiller ; puis #431 (l'Analyse) et #436 (le Pilote), chacune dans sa
session. Plus rien ne se pousse sur `-lot79` à `-lot83`.

**Question close le 22/12** : « Tu peux te verser jusqu'à… » au-dessus de « À toi
sur la facture reçue ». Le propriétaire a validé, dans un autre fil, une planche
du Pilote à un seul montant, mot pour mot : « ok je valide en l'etat. tu peux
coder et implementer » (décision 43). #436 retire la phrase : rien à coder sur
`-lot82`.

**Reçu du propriétaire le 21/12** : « Construire la planche »
(`mouvements.html`, telle que dessinée). Les captures du lot 84 lui ont été
montrées, 390 px compris.

**Où travailler** : le prochain lot de cette pile part de la pointe de `-lot84`.
Le schéma 41 est laissé à #431.

**Reste, dans l'ordre :**

0. ✅ **Lot 85 — le graphe des flux par nature**, avec « à classer » (planche, 4).
   La courbe prévu / encaissé (planche, 5) est retirée par le propriétaire ; le
   cumul du chiffre d'affaires, attendu compris, la remplace.
1. ✅ **L'Analyse en trois onglets** (lot 85, décision 42).
   La règle du « i » (une explication par carte, au clic) sur les autres écrans
   est le lot 86 (#438).
2. ✅ **L'alerte de suite de numérotation** pour les factures émises ailleurs
   (#432, accord du propriétaire le 21/12). Le livre signalait déjà les numéros
   absents et les doublons, d'où qu'ils viennent, et la saisie refuse un numéro
   déjà pris (`numeroDejaPris`). La ligne avait été fermée sur ce constat ;
   deux manques ont été prouvés depuis : l'ordre des dates n'était pas contrôlé
   (« 2026-001 » du 1er septembre, « 2026-002 » du 1er juillet : rien ;
   BOI-TVA-DECLA-30-20-20-10, § 90), et « 0 écart » s'affichait au-dessus de
   numéros que FREEL ne sait pas lire. Le livre nomme désormais les deux
   factures inversées, un écart par série, et dit combien de numéros il n'a pas
   contrôlés. Testé ; cinq mutations tombent. Limites gardées : la dernière
   facture manquante ne se voit pas, aucun numéro ne la suit encore ; un
   compteur qui repart chaque mois met ses rangs en commun, donc un trou comblé
   par un autre mois ne se voit pas ; une inversion s'ignore quand le plus petit
   rang porte la période la plus récente (le compteur a pu repartir) ; un livre
   repris en cours d'année après une année numérotée peut annoncer des numéros
   manquants entre les deux.
3. Avant décembre 2027 : la CFE du 1ᵉʳ au 7 décembre (voir le lot 80), et la
   date de l'option pour le réel, à ajouter chaque printemps dans
   `bareme/optionReel.ts`.
4. ✅ Réglages lit l'année ouverte au versement libératoire dans
   `optionVlOuverte`, comme le comparateur et la liste de fin d'année ; sa
   propre règle du 30 septembre est partie. Une mutation tombe.

**Pièges.** `npm run verifier` tient en quatre minutes quand ses étapes
tournent par groupes (les contrôles prennent chacun leur port ; `verifier:vitesse`
se mesure seul). Relire le texte rendu sur `app/src/test/jeu-d-essai.json`, au
15 décembre : la démonstration, figée en juin, ne montre rien de la fin
d'année. Une planche se vérifie sur la page entière : la carte, juste
seule, creusait un vide au milieu du Pilote. Les captures de
`docs/design/captures-app/` ne sont pas suivies par git.
Playwright demande `executablePath: '/opt/pw-browsers/chromium'` hors du dépôt.
Vitest écrit ses `FAIL` sur stderr : un script de mutations qui ne lit que
stdout les fait toutes survivre — toujours un témoin sans mutation. Au 15
décembre, la carte de la facture reçue est vide au jeu d'essai : les scènes de
`capturer-app.mjs` (`essaiAu`) remontent au 30 novembre. Une part d'impôt sur un
virement fait passer l'année au compte perso : le solde monte des acomptes que
le relevé pro ne porte pas (`acomptesARattacher`). Deux builds en
parallèle s'écrasent (`dist` est commun) : `capturer-app.mjs` se lance un à la
fois. Une vue à `scene` se demande sans `--jeu`. Une ligne du relevé change de
composant quand on y répond : un test la reprend par son libellé.

### Lot 93 — Obligations en trois vues (décision 49, #441)

| Ligne | État |
|---|---|
| **« À faire », « Roadmap », « Documents »**, une vue à la fois, chacune à son adresse ; au bureau comme au téléphone | ✅ testé |
| **La roadmap** à la place des douze cases : un organisme par ligne, la barre est une durée vraie (période pour déclarer, retard), douze mois autour d'aujourd'hui ou une année ; au téléphone, cinq mois, le reste au doigt | ✅ testé, muté |
| **Les acomptes d'impôt prolongés jusqu'en août**, en tirets et sans dossier : ils se montrent, aucun calcul ne les lit | ✅ testé, muté |
| **Faux corrigé** : le troisième prélèvement du solde 2026 est au 25 novembre, pas au 26 | ✅ testé, muté |
| L'état en mots (« 45 jours de retard, limite le 31 octobre »), au lieu des pastilles ; les explications derrière un « i » | ✅ testé |
| Vérification des fonctions avant de coder : sept éléments que la planche oubliait sont revenus (`AUDIT-ANCIENNE-VS-NOUVELLE.md`) | ✅ |

### Lot 89 — Obligations, ce qu'il y a à faire et quand (décision 45, #439)

| Ligne | État |
|---|---|
| **« À faire » par urgence, toutes années confondues**, avec les noms et le compte du Pilote ; la prochaine échéance en dernière ligne | ✅ testé |
| **Le calendrier d'une année**, chaque démarche au mois où elle est faite ou à sa limite ; il remplace la frise à cinq lignes | ✅ testé |
| **Au téléphone, une vue à la fois** : « À faire » ou « Calendrier » | ✅ testé |
| **Le dossier URSSAF en trois pas** : recopier, vérifier, noter | ✅ testé |
| **Un paiement URSSAF rattaché à sa période sort de la provision** : elle comptait deux fois la même somme. La période se demande à la saisie et sur le relevé ; un ancien paiement sans période passe en tête d'« À faire » | ✅ testé, muté |
| **Corriger une échéance payée ne défait plus son paiement** : la correction écrivait « non payée », et le dû remontait d'une somme déjà partie | ✅ testé, muté |
| **Le débit du relevé qui ressemble au paiement attendu** est proposé dans le dossier | ✅ testé |
| **Le solde d'impôt de l'année en cours** au calendrier de l'année suivante | ✅ testé |
| Schéma 41 : la régularisation URSSAF se dit, au lieu de se confondre avec un oubli de période | ✅ testé |
| Pièces et registres derrière deux portes ; la plateforme agréée se note dans son dossier | ✅ testé |
| Partis : le pli de la liste, les faites repliées (le calendrier les ouvre), « + Saisir » (par « + Nouveau ») | décidé |

### Lot 97 — La page Réglages (décision 53, #448)

| Ligne | État |
|---|---|
| **Comparée à l'application avant d'être codée** : chaque réglage a sa ligne, un test les énumère section par section | ✅ testé |
| **Dix sections** : la TVA, éparpillée sur trois, en a une ; la cause (type, caisse, ACRE) et l'effet (les taux) sont sur le même écran | ✅ testé |
| **« À régler »** : un souci, à compléter, conseillé ; chaque ligne ouvre son champ (`#/reglages/identite/siret`) ; absent quand tout est réglé (`state/selecteurs.aRegler.ts`) | ✅ testé |
| **Au téléphone** : la liste, puis la section seule | ✅ testé, capture |
| **Synchronisation** : la règle et le moteur ne changent pas ; cinq états à l'écran au lieu de onze, les gestes rares repliés, l'alerte d'une base lisible toujours visible | ✅ testé |
| **Le compte effacé, illisible ou revenu en arrière** se tranche comme un conflit ; rien ne part sans réponse | ✅ testé |
| **Ton numéro de TVA** réclamé sur une facture française avec TVA de plus de 150 € HT (annexe II du CGI, art. 242 nonies A ; service-public F31808) | ✅ testé, muté |
| **Une ACRE terminée se dit** ; la liste des sections l'annonçait encore après sa fin | ✅ testé, muté |
| Les anciennes adresses mènent à la section qui porte le réglage aujourd'hui | ✅ testé |
| Le guide de connexion pas à pas (`compte.html`) n'est pas redessiné | décidé |
### Lot 140 — Les missions par année (décision 87)

La carte montrait douze mois glissants, décembre à novembre, et 254 jours ; la fiche disait 229 jours, sans date, sans année et sans un mot des congés. Les deux étaient justes, et rien ne menait de l'un à l'autre.

| Ligne | État |
|---|---|
| **Une année à la fois**, de janvier à décembre, avec ‹ 2027 ›. En décembre, l'année suivante s'ouvre si elle a des jours | ✅ testé, muté |
| **Le calcul sous les mois** : au planning, déjà faits, congés à poser, à produire, et le montant HT (`totalDeLAnnee`). Le dernier nombre est la somme des fiches | ✅ testé, muté |
| **La fiche dit sa période**, sa part par année et les congés retirés, posés ou non ; jours faits, facturé et encaissé sont sous « Depuis le début » | ✅ testé, muté |
| **Un volume commandé** ne parle ni de congés ni de dates : il reste dû en entier | ✅ testé, muté |
| **« Pas comptés »** : les jours posés au-delà de douze mois sans date de fin, ou après la fin d'une mission. Sans cette part, ils passaient pour faits | ✅ testé, muté |
| **Congés posés dans un mois** : la part des autres se retirait trop peu (14,4 jours au lieu de 15 pour dix jours posés en août) | ✅ corrigé, testé, muté |

### Lot 101 — La Trésorerie redessinée, « Ton compte » (décision 56)

| Ligne | État |
|---|---|
| **Comparée champ par champ à la page en ligne avant de coder** : tout ce que la planche ne montrait pas est remis — provenance du solde, foyer incomplet, payer, déclarer, pointer, en retard, courbe au jour, « Et si ? », effacer, défaire, renommer et retirer un compte, mouvements notés à la main | ✅ testé |
| **Le mois choisi s'ouvre à droite du graphe** : à toi, provisions, ce qui entre, ce qui sort ; un seul groupe ouvert | ✅ testé |
| **Ce qui sort, ligne à ligne** (`fluxDuMois`) : la somme est la balance du mois. Le premier mois à venir détaille ce qui reste du mois en cours, au lieu d'une ligne « reste de novembre » qui cachait une cotisation en retard | ✅ testé, muté |
| **Une seule fenêtre « Ton relevé »** : importer, répondre, relire et défaire, gérer ses comptes | ✅ testé |
| **L'écart avec la banque** ne s'explique par les questions que s'il en est la somme, au centime | ✅ testé, muté |
| **Au téléphone, une vue à la fois**, le choix à côté du titre | ✅ testé |

### Lot 102 — Achats, ce qui manque et ce qui est en ordre (décision 55)

| Ligne | État |
|---|---|
| **Une carte** : dépensé, TVA récupérée, sans pièce, la répartition par poste ; période, compte et poste au choix | ✅ testé |
| **Chaque achat dans un groupe, et un seul**, avec son montant : « Sans date de paiement », « Il manque la pièce », « Pas encore notés », « À vérifier », « C'est en ordre » | ✅ testé, muté |
| **Joindre la pièce depuis la ligne** ; le détail s'ouvre dessous, la fiche entière au clic | ✅ testé |
| **Remis, que la planche oubliait** : achats sans date ; achats absents du relevé (« Oui, le relier », « Hors compte ») ; TVA à autoliquider ; TVA perdue faute de pièce ; dépenses récurrentes ; « Non précisé » au filtre de compte ; franchise ; rappel d'archive | ✅ testé |
| **Corrigé : la TVA d'un billet de transport** était comptée récupérable. Elle ne l'est jamais (CGI, annexe II, art. 206, IV-2-5° ; BOI-TVA-DED-30-30-30, § 10). Deux catégories, « Billet de transport » et « Péage et parking » (schéma 42) ; un ancien « Déplacement » pose la question et ne compte pas tant qu'on n'a pas répondu | ✅ testé, muté |
| **Corrigé : l'achat hors de France d'un redevable** : 20 % du montant facturé (14,40 € pour 71,98 €), et non la part contenue (12,00 €). Due et déduite sur la même déclaration, le solde ne bouge pas | ✅ testé, muté |
| **Un restaurant se saisit avec la TVA imprimée** (demande du 22/12 : « je vais surtout lutiliser pour des resto ») : le ticket mêle 10 % et 20 %, le taux moyen s'en déduit ; une TVA impossible est refusée. Sa TVA se déduit, repas du dirigeant compris, s'il est nécessaire à l'activité (BOI 3 D-3-02, 15/07/2002) | ✅ testé, muté |
| **Corrigé : un repas à l'étranger** était autoliquidé à 20 %. Il se taxe là où il est servi (CGI, art. 259 A, 5°-b) ; rien à déclarer ni à déduire en France | ✅ testé, muté |
| **Corrigé** : une saisie fermée sans enregistrer ne se rouvrait plus depuis la même ligne du relevé | ✅ testé |
| Choix à confirmer par le propriétaire : les groupes « Sans date de paiement » et « À vérifier », absents de la planche, visibles seulement quand il y en a | ◻ |
| Vu et laissé : la TVA d'une nuit d'hôtel du dirigeant est exclue elle aussi dans certains cas ; règle pas vérifiée jusqu'au bout, donc rien d'automatique | ⬜ |

### Lot 90 — La Trésorerie, ton compte et la suite (décision 46, #437)

| Ligne | État |
|---|---|
| **Le compte à l'instant** : solde, anneau (« à toi » et provisions), questions du relevé à trancher sur place | ✅ testé, muté |
| **Composition de chaque part** au clic, payé compris ; déclarer, payer et te verser sans changer d'écran (`ui/partsDuCompte.ts`) | ✅ testé, muté |
| **« Mois par mois »** par année, réel puis prévu ; détail au survol, au toucher et au clavier (`state/selecteurs.moisParMois.ts`) | ✅ testé, muté |
| **Point le plus bas**, au jour ; **temps pour retrouver une mission**, au délai de paiement du client | ✅ testé |
| **Minimum souhaité et sécurité** réglables sur place, les mêmes que Réglages › Réserve ; « Et si ? » sans rien enregistrer | ✅ testé |
| « Répondre » du Pilote ouvre les questions seules (`#/tresorerie/questions`), au lieu du relevé entier où l'import passe avant elles | ✅ testé |
| « Redevable de la TVA depuis le… » passe dans le dossier de TVA d'Obligations (`Obligations.redevabilite.tsx`) | ✅ |
| Retirés : cascade, « Ce qui est dû », versement tenable et sa courbe, flux du mois, trois mois passés, seuils, carte Banque | ✅ validé le 22/12 |
| Le délai pour retrouver une mission compte la trésorerie de sécurité comme dépensable | ✅ tranché par le propriétaire le 23/12 : « on garde » |
| Un paiement URSSAF rattaché à sa période sort aussi de la composition de l'URSSAF, avec Obligations (#439) | ✅ testé |
| **Reste** : des fonctions de calcul que plus aucun écran ne lit (`projectionAnnuelle`, `compositionDe`, `enveloppesDeProvision`, `enKiloEuros`), encore testées ; à retirer avec leurs tests | ⬜ |
| **Reste** : la CFE de l'an prochain n'est pas dans la projection, son avis n'existe pas encore ; le « i » du graphe le dit | ⬜ |

### Lot 88 — Le relevé dans « À faire » (décision 44)

| Ligne | État |
|---|---|
| **« Ton relevé »** : les questions du relevé, citées au Pilote, tranchées au relevé | ✅ testé, muté |
| **Une seule liste** (`ui/questionsDuReleve.ts`) pour le Pilote, le relevé et la Trésorerie | ✅ testé |
| **Du plus grand au plus petit** : barres et soustractions du Pilote | ✅ testé, muté |

### Lot 87 — Le Pilote, un seul montant à te verser (décision 43, #436)

| Ligne | État |
|---|---|
| **À toi sur la facture reçue**, l'impôt au taux moyen du simulateur ; **encore versable**, plafonné par le compte | ✅ testé, muté |
| **Impôt à provisionner** : la part de l'année moins le déjà prélevé | ✅ testé, muté |
| **Le seuil de CA si la prévision se réalise** : dépassement, mois, factures et journées à décaler | ✅ testé, muté |
| **À faire** : une ligne par sujet, l'explication derrière un « i », « Avant le 31 décembre » en volet | ✅ testé |
| **Générer le CRA d'un mois** depuis « Cette semaine » | ✅ testé |
| **Au téléphone, une page d'environ un écran** (964 px pour 844, contre 2 240) ; le reste au clic | ✅ capture |
| Vu et laissé : à l'euro près, la page écrit 901 € d'avoir et 1 021 € encore versables quand la planche écrivait 900 € et 1 022 € (arrondis de la planche) | décidé |
| Le montant s'abstient quand le foyer fiscal manque : il ne compte pas l'impôt pour zéro | ✅ testé |

### Lot 86 — Le texte derrière un « i » (demande du propriétaire, 21/12)

| Ligne | État |
|---|---|
| **Les explications de plus de 70 caractères passent derrière un « i »**, sur tous les écrans sauf le Pilote et l'Analyse (faite au lot 85) | ✅ testé |
| **Une aide de champ trop longue se replie seule** (`Champ`) : la suivante n'aura pas à y penser | ✅ testé |
| Laissés visibles : alertes, consignes à suivre, phrases faites de chiffres, CA12 case par case, documents imprimés | décidé |
| Le Pilote | ✅ au lot 87, avec sa refonte (#436) |

### Lot 99 — La Synthèse en une page, et le dossier de financement (décision 57)

| Ligne | État |
|---|---|
| **Deux vues, une adresse chacune** : « Ton activité » (`#/synthese`) et « Emprunter » (`#/synthese/emprunter`, quatre onglets). L'ancienne `#/synthese/banque` y mène | ✅ testé |
| **Le revenu retenu divisait par douze une année de neuf mois** : 1 518 € par mois, que personne n'avait gagné. Il divise par les mois d'activité : 3 303 € depuis le début, ou 2 024 € sur le seul avis reçu | ✅ testé |
| **L'ancienneté comptait le mois entamé** : 21 mois au 15 décembre pour un début au 1ᵉʳ avril 2025, 20 révolus | ✅ testé |
| **Le carnet disait « 0 j · 0 € » pour une mission sans date de fin** : il lit le planning, le même nombre sur les deux vues (106 jours et 52 870 € depuis le lot 103 : les jours déjà faits n'y sont plus) | ✅ testé |
| **« Avant le 31 octobre » en décembre** : une déclaration dont la date est passée se dit en retard | ✅ testé |
| **Le prévisionnel de l'année suivante** : rythme des missions, moins les congés de Réglages, encaissé au délai du client, puis charges et impôt par les calculs de l'année en cours. Une mission s'arrête à sa date de fin | ✅ testé ; appliqué à l'année en cours, il retombe sur la projection du Pilote |
| **Le projet** : du prix au prêt, à la mensualité et au taux d'endettement, sur la règle du HCSF | ✅ testé |
| **Le PDF** : trois pages A4, à l'impersonnel, quel que soit l'onglet ouvert | ✅ testé, relu imprimé |
| **Aucune fonction perdue** : chaque nombre de l'ancienne page et de la version banque comparé avant de coder (`AUDIT-ANCIENNE-VS-NOUVELLE.md`) | ✅ |
| **Le projet et le foyer s'enregistrent** (`projetImmobilier`, schéma 44), demandé le 22/12 : « synthese : enregistrer ». Seul ce qui a été changé est écrit : un taux de départ jamais touché suit le barème | ✅ testé, rouverture et fichier fabriqué compris |

### Lot 141 — Clients ouvre sur l'année (décision 88)

La page ouvrait la fiche du premier client, et comptait par date d'émission : son total n'était celui d'aucun autre écran.

| Ligne | État |
|---|---|
| **Encaissé, et non plus facturé**, sur la liste, la fiche et le total : le chiffre d'affaires de l'Analyse, au centime | ✅ testé, muté |
| **L'année à l'ouverture** : moyenne par mois entier, à encaisser, délai, douze mois avec l'attendu, paiements attendus et reçus. Le total de la liste y ramène | ✅ testé, muté |
| **« Qui te fait travailler »**, par client final ou par client facturé ; le même anneau sur la fiche d'une agence à plusieurs clients | ✅ testé |
| **« Encaissé avant FREEL »** se lit à part : sans lui, la liste ne faisait pas son total | ✅ testé |
| Écrans relus à 360, 390, 820, 1024 et 1440 px, dans les quatre thèmes | ✅ |
| `npm run verifier` vert (5 257 tests) ; cinq mutations, toutes tuées | ✅ |

Limite : quand une agence reçoit deux factures le même mois, une par client final, chacune est partagée selon tous les jours de ce mois-là. La somme est juste, le partage entre les deux est une estimation.

### Lot 138 — Trésorerie, les mouvements du mois en cascade (décision 85)

Le volet de « Mois par mois » disait tout en trois listes de même poids : on n'y lisait ni ce qui était rentré, ni ce qui était parti en provisions, ni ce qui restait.

| Ligne | État |
|---|---|
| **Une cascade** : rentrées, sorties de la plus grosse à la plus petite, balance du mois, provisions, trésorerie nette. Chaque ligne s'ouvre sur son détail | ✅ testé |
| **La somme des lignes est la balance**, par construction : la différence des deux soldes de fin de mois, pas une addition à part. À l'euro affiché, mois connus et prévus | ✅ testé, muté |
| Une dépense notée en août et passée en banque en septembre, en une ou deux lignes, ne sort qu'une fois | ✅ testé, muté |
| Ce qui est viré pour l'impôt est un impôt payé, pas un versement | ✅ testé, muté |
| Une rentrée sans réponse est dans la balance, pas dans la trésorerie nette : « À confirmer » a sa ligne | ✅ testé, muté |
| **La barre choisie porte le montant de chaque provision**, et la ligne sous le graphe les donne à l'euro | ✅ testé |
| **Défaut corrigé** : la formation professionnelle était comptée deux fois quand deux cotisations URSSAF tombaient le même jour | ✅ testé, muté |
| Payer, Déclarer, la roadmap, les écarts de provisions et la courbe du jour le plus bas sont gardés, dans le détail de leur ligne | ✅ capture relue |

À faire à l'Analyse : sa balance laisse dehors les lignes du relevé sans réponse, celle de la Trésorerie les compte comme le solde (lot 126). Les deux sont égales dès que le relevé est à jour, et s'écartent de ces seules lignes sinon.

Reste possible : comparer le mois au précédent. Dessiné, puis retiré à sa demande.

### Lot 136 — Achats par catégorie, et ce qui revient (décision 82, schéma 54)

« Il me manque de pouvoir classer par catégorie, et que ça se fasse automatiquement […] aussi ce qui est des dépenses récurrentes et les non récurrentes » (propriétaire, 28/12).

| Ligne | État |
|---|---|
| **Chaque achat a sa catégorie, et dit pourquoi** : la dépense qui revient, le dernier achat chez le même marchand, un mot du libellé ; sinon « À classer ». Se change sur la ligne ; les achats du même marchand jamais classés suivent | ✅ testé, muté |
| **Devinée, elle n'est pas enregistrée**, et la TVA ne la lit pas. « SNCF » jamais classé demande « un billet ? » avant de promettre une TVA que la loi exclut | ✅ testé, muté |
| **« Mutuelle » et « Frais bancaires »** s'ajoutent (schéma 54). « Assurance » seule ne choisit pas entre RC Pro et mutuelle. « Repas » et « Assurance RC Pro » se lisent « Restaurant » et « RC Pro » partout ; la valeur gardée ne change pas | ✅ testé |
| **Ce qui revient** réunit les dépenses suivies et celles que deux mois voisins montrent, sauf un restaurant : le même menu le mois suivant n'est pas un abonnement. Rythme, prochaine date, coût par an, changement de prix | ✅ testé, muté |
| **Graphes** : mois par mois en deux couleurs, avec la moyenne ; une barre par catégorie, à toucher pour ses mois et ses achats | ✅ testé, captures relues à 1440, 1024 et 390 |
| **Aucune fonction perdue** : voir `AUDIT-ANCIENNE-VS-NOUVELLE.md` | ✅ |

À savoir : les frais que la banque prélève elle-même se rangent au relevé en « Frais de banque » et ne sont pas des achats (décision 64). La catégorie « Frais bancaires » sert à un abonnement qu'on note.

### Lot 139 — L'Analyse après les retours du 28/12 (décision 81)

Une mission dont les jours sont posés un par un, sans rythme, valait zéro au prévu : 3 769 € au lieu de 91 107 € au jeu d'essai, et rien ne le disait.

| Ligne | État |
|---|---|
| **Le prévu compte les jours posés**, et ne leur retire pas de congés théoriques | ✅ testé, muté |
| **« D'où vient le prévu »** : chaque mission, ses jours, son tarif, moins les congés ; un client payé sans planning est nommé, avec un lien vers ses jours, même quand le prévu est nul | ✅ testé |
| **Deux moyennes en travers du graphe** du versable, et l'excès d'un mois trop versé (« +0,5 ») à la place du versable | ✅ testé, muté |
| **Trois cartes à toucher** sous les graphes : la valeur sous son nom, et « échéance dans 16 jours » quand rien n'est en retard | ✅ testé, muté |
| **« À encaisser, HT » facture par facture** : HT, TTC, délai écoulé, échéance, habitude du client, « Relancer » (`#/factures/relance-<id>`). Le rangement par ancienneté reste dès qu'une facture est en retard | ✅ testé, muté |
| **Le CA de chaque client**, final ou facturé, en anneau éclaté (`AnneauEclate`, `encaisseParClientFinal`) ; une facture d'agence se partage à la valeur des jours, au centime | ✅ testé, muté |
| **La colonne de droite** garde sa hauteur | ✅ captures relues à 390 et 1440 |

Limite : une facture d'agence sans jour au planning reste « Non réparti ».

### Lot 135 — Le thème dans la barre du haut, et ce que FREEL classe tout seul (décision 84, #483)

| Ligne | État |
|---|---|
| **Un bouton de thème dans la barre du haut**, sur toutes les pages, au bureau et au téléphone. Le menu reste ouvert pour comparer ; il s'accorde avec Réglages › Affichage | ✅ testé, captures 1440, 390 et 360 ; `verifier:responsive` ouvre le menu à chaque taille |
| **« Règles de classement » devient « Ce que FREEL classe tout seul »** : la ligne du relevé, ce que FREEL en fait, « Me redemander » au lieu d'« Effacer », du plus gros montant au plus petit | ✅ testé |
| **Les dépenses qui reviennent ont leur propre ligne** dans Réglages › Trésorerie : elles étaient cachées sous les règles | ✅ testé |
### Lot 134 — Un seul chiffre d'affaires, encaissé ou projeté, HT ou TTC (décision 80)

L'Analyse écrivait en cumul le total entré sur le compte, TVA comprise, et le simulateur d'impôt un chiffre d'affaires hors taxes qui comptait une facture pas encore payée. Aucun des deux ne le disait : les deux montants passaient pour le même CA.

| Ligne | État |
|---|---|
| **Une seule addition** : `caEncaisseEntre` pour l'encaissé HT, `caDeLAnnee` pour l'encaissé, l'attendu et le projeté. Pilote, Analyse, Synthèse, simulateurs et seuils les lisent | ✅ testé à sept dates, muté |
| **Encaissé ou projeté** s'écrit à côté du CA : les simulateurs, le Pilote, la Synthèse, le volet du projeté | ✅ testé |
| **« Ce qui entre et ce qui sort » se dit TTC**, et l'entrée nomme le CA HT et la TVA qu'elle contient | ✅ testé, muté |
| **L'an passé se juge au seuil de l'année dont le régime se joue** (BOI-BNC-DECLA-20-10, § 110) : 80 000 € en 2025 ne sont pas un dépassement pour 2027 | ✅ testé, muté sur quatre calculs |

Limite : le seuil de 2029 n'est pas connu. D'ici là, 2027 et 2028 se jugent à 83 600 €. L'onglet Clients, qui comptait par date d'émission, suit au lot 141.

### Lot 130 — Payée en avance ou en retard (décision 77)

La page donnait la date de paiement et la date attendue, dans deux colonnes : l'écart restait à calculer de tête, facture par facture.

| Ligne | État |
|---|---|
| **« 4 jours en avance », « le jour prévu », « 12 jours en retard »** sous la date de paiement, avec un point vert ou rouge ; au téléphone, dans la ligne d'état. L'échéance est celle que la page affiche | ✅ testé, muté |
| **Le compte en tête de « C'est réglé »** : « 7 en avance, 2 en retard, 1 le jour prévu », du plus fréquent au plus rare ; rien pour une facture seule | ✅ testé, muté |
| **Rien n'est dit** d'une facture impayée, sans échéance, sans date d'émission ou annulée : le jour d'un remboursement n'est pas un paiement du client | ✅ testé, muté |
| **Une facture payée rangée en « Un souci »** (TVA à vérifier) garde son avance ou son retard | ✅ testé |
| **« dans 17 jours »**, sous la date attendue, prend l'ambre de « Tu attends le paiement » | ✅ captures relues |
| **La colonne du geste, vide dans « C'est réglé »**, est rendue aux dates | ✅ captures relues à 390, 820, 1024 et 1440, en calme et en nuit |
| `npm run verifier` vert (327 fichiers, 5 163 tests) ; six mutations, toutes tuées ; écran différé le plus lourd 38,52 / 40 Ko | ✅ |

### Lot 142 — Une démo qui se comprend de tête (décision 89)

| Ligne | État |
|---|---|
| **100 000 € HT par an, dix factures de 10 000 €**, seize jours par mois à 625 €. Demande du 28/12 : « un CA de 100000 genre simple à comprendre » ; confirmée le 29/12, 80 000 € lui ayant été conseillé parce que le plafond micro BNC est de 83 600 €. La démo montre donc ce dépassement d'octobre à décembre ; l'an passé reste à 54 000 €, sous le plafond | ✅ |
| **Construite pour le jour où on l'ouvre** (`state/demonstration.ts`) : le fichier daté du 10 juin, avancé par semaines, accueillait le 28 décembre par « sept choses à faire », dont une erreur d'URSSAF qui n'en était pas une | ✅ testé sur 29 dates, aucune alerte que celle du plafond |
| Déclarations et paiements repris de ce que FREEL calcule, jamais écrits à la main | ✅ testé |
| Le jeu daté reste pour les captures et les tests (`src/test/jeu-de-captures.json`), hors du site publié | ✅ |

### Lot 137 — Le mode démo à la connexion, et le premier envoi (décision 86, #488)

| Ligne | État |
|---|---|
| **« Entrer en mode démo »** a sa carte à côté de la connexion : en lien sous « Restaurer une sauvegarde », on croyait devoir créer un compte pour voir | ✅ testé |
| **« Quitter la démo »** sur le bandeau, partout : retour à la connexion ; connecté, le compte se recharge ; si un vrai dossier était mis de côté, on arrive dans Données, où il se reprend | ✅ testé |
| **La démonstration ne chasse plus un vrai dossier** de « Revenir à l'état d'avant » : l'essayer par-dessus ses données puis la quitter effaçait leur seule copie | ✅ testé |
| **« Sauvegarder tes données sur ton compte ? »** s'ouvre quand le compte est vide et l'appareil non, à l'inscription puis à chaque ouverture. Jamais avec la démonstration. « C'est sauvegardé » ne s'affiche qu'après la réponse du serveur ; si un autre appareil a écrit entre-temps, rien n'est remplacé | ✅ testé, vu avec un serveur simulé ; pas joué contre le vrai Supabase |

### Lot 129 — Voir le mot de passe qu'on tape

Demandé par le propriétaire le 28/12 : « le petit bouton pour voir le mot de passe qu'on a écrit ».

| Ligne | État |
|---|---|
| **Un œil dans chaque champ de mot de passe** : connexion, création du compte, nouveau mot de passe et sa confirmation, suppression du compte. Il se re-masque dès qu'on valide | ✅ testé, muté, captures 1440 et 390 |

### Lot 128 — La commune de la CFE, en toutes lettres

| Ligne | État |
|---|---|
| **La commune du siège a sa ligne**, en tête de « Ce qui fait ta CFE », avec un lien vers l'adresse. Demande du 28/12 : « je ne vois pas l'info de la commune retenue pour moi donc la valeur est-elle fiable ? ». Elle n'était écrite qu'en gris, sous la base et sous le taux | ✅ testé |
| Le taux dit son année et pourquoi : « total de 2025, le dernier publié » | ✅ testé |
| Au bureau, les quatre boutons retrouvent leur marge, trop serrée depuis le lot 94 | ✅ vu |

### Lot 126 — Le solde calé sur le relevé (décision 76, schéma 53)

Le solde additionnait ce qui était noté et les seules lignes classées : il bougeait à chaque réponse, alors que l'argent, lui, était déjà parti ou arrivé. Une dépense notée payée et jamais passée en banque le baissait pour toujours.

| Ligne | État |
|---|---|
| **Toutes les lignes du relevé comptent**, répondues ou non ; seules « rien à voir avec ton activité » et les virements vers l'autre compte pro en sortent. Un fait relié, ou du même montant à moins de 45 jours, compte par sa ligne, une fois | ✅ testé, muté |
| **Ce que le relevé ne peut pas montrer compte encore** : après sa dernière ligne, à moins de 7 jours de sa fin, dans un trou de plus de 31 jours, sur un compte sans relevé | ✅ testé, muté |
| **Une dépense notée et absente du relevé ne baisse plus le solde.** Elle se nomme et se retire d'un geste | ✅ testé |
| **Une rentrée sans réponse** est dans le solde, pas dans la trésorerie nette : « Reçu, à confirmer » | ✅ testé, muté |
| **« Compare avec ta banque »** : le solde lu dans le fichier (CSV dont les soldes se suivent, OFX arrêté dans sa période), sinon une question en fin d'import. Trois états : égal, écart au centime, pas encore vérifié | ✅ testé, muté |
| **Un écart** : la plus longue période sans ligne et le mois à importer, ou « Partir du solde de ma banque », qui corrige le seul solde de départ | ✅ testé |
| **Écarts de provisions détaillés** par charge ; un virement vers l'impôt n'y est ni un écart, ni un frais | ✅ testé, muté |
| **Un mois passé, relu, garde les absents du relevé entier**, et ne compte plus un mouvement noté après lui (défaut ancien de `faitsAu`) | ✅ testé, muté |
| **Pilote** : la carte la plus courte s'étire de 56 px au plus (Chrome ; ailleurs, comme avant), « URSSAF » ne passe plus sur la part voisine | ✅ capture relue |
| **Obligations** : « à faire d'ici le 5 novembre » ne s'écrit plus le 12 | ✅ testé, muté |
| Contrôle complet vert (327 fichiers, 5 153 tests) ; douze règles inversées, toutes attrapées par un test | ✅ |

Limites : la vérification s'abstient sans date de solde de départ, et quand le relevé mêle plusieurs comptes. Une ligne sans réponse du même montant qu'un fait est supposée être la sienne.

### Lot 125 — Vite 8, et React qui reste en 19.2

Outillage seul : aucun écran, aucune fonction, aucun nombre ne change, les trois inventaires n'ont rien à porter.

| Ligne | État |
|---|---|
| **Vite 8.4 et son greffon React 6**, montés ensemble (#479 et #477 étaient rouges chacune seule). React et Zustand restent dans leur paquet, désigné par `codeSplitting` | ✅ build, budgets |
| **Le budget du premier rendu lit `index.html`** au lieu de deviner au nom : Vite 8 précharge deux petits fichiers qui y échappaient. Aucun plafond ne bouge : 270,51 / 300 Ko | ✅ |
| **React reste en 19.2** (19.2.9, dernier correctif). La 19.3 porte les bibliothèques à 213,77 Ko pour 200, tout le surplus dans React DOM, rien à extraire de notre côté | ✅ Dependabot ne la propose plus (#367) |
| **Trois alertes de `npm audit`** sur des outils de développement, jamais servis à l'utilisateur | ✅ corrigées, 0 restante |

À revoir : la 19.2 tant qu'elle reçoit des correctifs ; ensuite, il faudra trancher entre le plafond et React.

### Lot 124 — Factures à l'encaissement (décision 75)

« Payé » comptait les factures émises dans l'année ; l'Analyse, l'argent reçu dans l'année. Une facture de décembre payée en janvier était dans l'un et pas dans l'autre.

| Ligne | État |
|---|---|
| **« Encaissé en 2026 »** remplace « Facturé » et « Payé » : le même montant que l'Analyse, au centime, à sept dates du jeu d'essai | ✅ testé (`accord-des-ecrans`), muté |
| **Mois, Trimestre et Année choisissent la date de paiement** ; ce qui n'est pas payé se voit toujours. La ligne « impayées des autres années » et son « Tout voir » n'ont plus d'objet | ✅ testé, muté |
| **« À encaisser »** : tout ce qui n'est pas payé aujourd'hui, dont le retard | ✅ testé |
| **Une facture payée puis annulée l'année suivante** compte dans les deux années, une fois en plus, une fois en moins, comme dans l'Analyse | ✅ testé, muté |
| **Une facture payée sans date d'émission** passait pour un brouillon, et son geste offrait de la supprimer. Elle est en souci, « Ajouter la date » la répare, et la supprimer est refusé. « À facturer » et les encaissements ne la proposent plus à reprendre | ✅ testé, muté |
| **Contraste** : noms, montants, dates et colonnes à l'encre ; la couleur reste au signe d'état | ✅ captures relues à 1440 et 390 |
| **L'alerte d'écarts (lot 123)** compare les prélèvements au même encaissé, trimestre par trimestre | ✅ testé, muté |
| `npm run verifier` vert (327 fichiers, 5 139 tests) ; huit mutations, toutes tuées ; écran différé le plus lourd 39,37 / 40 Ko | ✅ |

Limites : le total facturé par année d'émission ne se lit plus ici ; il reste par client dans Clients. Une facture payée en deux fois n'a toujours qu'une date de paiement.

### Lot 122 — Inviter, et supprimer son compte (décision 73)

Pour la bêta : les inscriptions s'ouvraient à tous ou à personne, et partir demandait l'administrateur du projet.

| Ligne | État |
|---|---|
| **« Invités »** dans Réglages › Compte, chez le propriétaire du projet seulement : ajouter une adresse, la retirer tant qu'aucun compte n'existe, voir qui s'est inscrit, copier le message d'invitation. Le serveur dit qui est propriétaire (`docs/supabase.invitations.sql`) | ✅ testé, SQL joué sur un Postgres 16 local |
| **Une adresse non invitée est refusée par le serveur** (« Before User Created »), et l'écran dit quoi faire | ✅ testé, muté ; ⬜ jamais joué contre le vrai service d'authentification |
| **« Supprimer mon compte »** : archive proposée d'abord, mot de passe redemandé et VÉRIFIÉ PAR LE SERVEUR (moins de cinq minutes), puis dossier, états précédents, données de l'ancienne application, invitation et identifiant effacés | ✅ testé, muté, SQL joué en local |
| **L'écran d'après ne coche que ce qu'il a relu** : le mot de passe n'ouvre plus rien, les tables sont vides. L'appareil s'efface dans le même geste, ou garde ses données | ✅ testé, muté |
| **Installer sur le projet de FREEL** : les deux scripts, déclarer le propriétaire, brancher la règle, puis ouvrir les inscriptions, dans cet ordre | ⬜ avec l'accord du propriétaire |

Limites : FREEL n'envoie pas l'invitation (il faut un service d'envoi). Qui supprime son compte perd son invitation. Un compte qui aurait des fichiers dans le stockage n'est pas supprimé : le stockage des pièces, quand il sera actif, devra les effacer d'abord.

### Lot 121 — Le démarrage guidé (décision 72, schéma 51)

Un compte tout neuf ouvrait un Pilote vide : rien ne disait par où commencer, et les zéros se lisaient comme des réponses.

| Ligne | État |
|---|---|
| **Cinq étapes** : entreprise, régime, mission, année déjà commencée, foyer. Chacune s'enregistre seule ; on s'arrête et on reprend. Le foyer se saute quand l'impôt part avec l'URSSAF | ✅ testé, joué en entier à 1440 et 390 |
| **Le SIRET remplit l'entreprise** depuis l'annuaire public, par une fonction du projet Supabase (`supabase/functions/entreprise`) : la politique de contenu ne s'assouplit pas. Sans elle, ou sans compte, la saisie à la main | ✅ testé ; ✅ déployée le 23/12, avec l'accord du propriétaire (refuse sans session) ; ⬜ recherche avec un vrai compte à essayer |
| **Une société ou le régime réel sont refusés dès le début**, au lieu d'afficher des montants faux | ✅ testé |
| **L'année déjà commencée** : relevé importé, ou un total par mois ; solde ; dernière période déclarée. Un total compte au chiffre d'affaires, sans prendre de numéro ni entrer au registre. Il se relie aux lignes du relevé qui font la même somme | ✅ testé, muté |
| **Un total repris ne se prend pas pour une facture** : ni client de plus, ni « payé en 0 jour », ni mode de règlement réclamé. Une période déclarée avant FREEL est payée dans l'Analyse, plus « en retard » | ✅ testé, muté |
| **« Il reste 2 choses à renseigner »** en tête du Pilote, une ligne par question. Tant que l'année manque, le compte et l'année disent ce qu'ils attendent, et aucune période vide ne se dit en retard | ✅ testé |
| **Un compte neuf reçoit un premier enregistrement** avant les étapes : sans lui, rien ne partait tout seul vers le compte | ✅ testé, muté |
| Un dossier déjà tenu ne voit rien de tout cela (`aRenseigner` absent) | ✅ testé, muté |

Limites : l'annuaire ne dit pas le régime, il se demande. Les retraites hors Sécurité sociale des indépendants (Cipav) ne sont pas demandées. Les totaux par mois n'ont ni client ni facture : le registre d'avant reste là où il est.

### Lot 123 — Prévu et payé, où ça ne colle pas (décision 74, schéma 52)

L'écart entre le dû et le payé se lisait déjà dans l'Analyse, en un total par charge : il ne disait ni quel mois, ni quoi faire, et le Pilote n'en disait rien.

| Ligne | État |
|---|---|
| **« Erreurs probables » en tête d'« À faire »** : l'organisme, le mois, le montant, ce qui était dû et ce qui est parti. « Voir » ouvre les courbes | ✅ testé, captures 1440 et 390 |
| **`#/activite/ecarts`, un onglet par charge et par année** : le prévu et le payé cumulés, en escalier, et les endroits numérotés où ils se séparent. Le même numéro au tableau, mois par mois. On y vient aussi de l'Analyse | ✅ testé, relu dans deux thèmes |
| **Un prélèvement URSSAF présent au seul relevé compte** : un double débit n'est jamais une échéance notée, il passait inaperçu. Un même paiement noté et vu au relevé ne compte qu'une fois | ✅ testé, muté |
| **Ce qui n'alerte pas** : un retard déjà payé (il se lit sur la courbe), un mois pas payé (« En retard » le dit déjà), un écart égal à la CFP ou à une majoration | ✅ testé, muté |
| **Le geste** : le message de remboursement prêt à copier, la réclamation d'impôt, la déclaration à corriger | ✅ testé |
| **« C'est normal »** éteint l'alerte à ce montant (`ecartsNormaux`) ; si l'écart change, elle revient | ✅ testé, muté |

Limites : sans avis d'impôt recopié, FREEL ne voit qu'un prélèvement très au-dessus de son calcul, pas laquelle des lignes est fausse. Un paiement URSSAF au seul relevé est attribué à un mois par son montant, puis par sa date ; faute de mieux, il se dit « sans mois ».

### Lot 120 — Se connecter sans adresse ni clé (décision 71)

| Ligne | État |
|---|---|
| **Le projet de FREEL s'intègre à la publication**, par deux variables du dépôt (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`). Un projet déjà choisi sur un poste passe devant : la session qui y est ouverte tient | ✅ testé, muté |
| **L'accueil propose d'abord de se connecter**, ou de créer son compte ; sans compte, sauvegarde et démonstration à côté | ✅ testé, captures 1440 et 390 |
| **La pastille « Non synchronisé » mène au formulaire de connexion**, et non plus à l'étape 3 du guide que l'onglet avait retenue | ✅ testé, muté |
| **Un appareil vide charge le dossier du compte dès la connexion**, sans question. Un seul prénom déjà saisi, et rien n'est remplacé | ✅ testé, muté |
| **La publication refuse une clé secrète** (`verifier-projet-integre.mjs`) : elle partirait dans une page que tout le monde lit | ✅ testé |
| Renseigner les deux variables dans GitHub, puis relancer la publication. Tant que c'est vide, FREEL demande son projet comme avant | ⬜ propriétaire |
| Fermer les inscriptions Supabase tant que FREEL n'est pas ouvert à des clients (elles sont ouvertes depuis le 14/12) ; vérifier que l'adresse du site figure dans *Redirect URLs*, sinon le lien « Mot de passe oublié » n'y ramène pas | ⬜ propriétaire |
| Refaire la sonde des règles d'accès avec deux comptes de test, le dernier contrôle date du 14/12 | ⬜ avec son accord |

### Lot 119 — Foyer par année, PER, doublons, intérêts (décision 70, schéma 50)

| Ligne | État |
|---|---|
| **Un foyer par année.** Un seul servait à toutes : effacer le salaire quitté en 2026 changeait l'impôt de 2025. Une année sans réponse reprend parts, situation et revenus de la plus proche, jamais ce qui baisse l'impôt | ✅ testé, mutation |
| **Migration** : les réponses d'avant deviennent celles de 2026 ; les années que l'ancienne application gardait à part reviennent | ✅ testé |
| **Impôt retenu à la source** : seul ce qui dépasse l'impôt des autres revenus baisse la provision. Le même montant à la provision, au détail par mois et à l'Analyse | ✅ testé, mutation |
| **PER** : plafond recopié de l'avis, encore déductible, reste qui se perd au 31 décembre, effet d'un versement sur l'impôt et la trésorerie nette. En janvier, le plafond avance d'un an en attendant l'avis | ✅ testé, mutation |
| **Dépenses en double** : garder une ou supprimer la série, avec « Annuler ». Reliée au relevé ou avec sa facture, une dépense n'est jamais supprimée | ✅ testé, mutation |
| **Intérêts du compte** : reconnus à l'import, dans le solde, hors chiffre d'affaires et hors bénéfice | ✅ testé, mutation |

À relire : le PASS 2027 (`domain/bareme/pass.ts`) dès sa parution. Sans lui, le plafond né des revenus de 2027 ne s'estime pas.

### Lot 118 — Des termes comptables (décision 69)

« À toi » disait trois choses : la part d'une facture, le bénéfice d'une année, ce qui reste au compte.

| Ligne | État |
|---|---|
| **Bénéfice après impôt**, pour une facture, un mois ou une année. En tête du Pilote, celui de la facture reçue | ✅ testé |
| **Reste à te verser**, sous ce bénéfice, avec ce qui en est déjà parti : versé, avoir, dépenses | ✅ testé |
| **Trésorerie nette** : solde moins provisions, le même nom au Pilote, à la Trésorerie, à l'Analyse et à la Synthèse | ✅ testé, accord entre pages |
| **Versé sur ton compte perso**, au relevé, à la Trésorerie et à l'Analyse | ✅ testé |

La barre de la facture perd son détail en morceaux (versé, avoir, dépenses) : la ligne « Reste à te verser » l'écrit en toutes lettres.

### Lot 117 — La tablette, de 761 à 1 149 px

Trouvé à l'audit du 23/12. Aucun contrôle ne mesurait ces largeurs, où le rail de 212 px prend la place des colonnes.

| Ligne | État |
|---|---|
| **Achats** : la page débordait à 768 px, et la colonne « Achat » écrivait une lettre par ligne. En dessous de 1 150 px, la liste du téléphone remplace le tableau | ✅ testé, muté |
| **Factures** : le nom tenait sur 26 px à 768. En dessous de 961 px, les trois dates passent sous la facture, avec leur libellé | ✅ mesuré, muté |
| **Réglages** : neuf sections débordaient à 768 px, le panneau n'avait que 190 px. En dessous de 961 px, la liste puis la section, comme au téléphone | ✅ testé, muté |
| **Analyse**, « Ce que tu te verses » et « Tes journées » : les deux graphes passent l'un sous l'autre jusqu'à 1 100 px, leurs mois se chevauchaient | ✅ mesuré, muté |
| `verifier:responsive` mesure 768 et 1 024 px, et refuse un texte écrasé dans une colonne trop étroite, qui ne déborde de rien et passait au vert | ✅ |

### Lot 116 — Repérer une erreur d'impôt (décision 68)

Une case de trop dans la déclaration, et l'avis réclame une seconde fois des contributions déjà payées à l'URSSAF. Rien ne le disait. Cas repris en tests avec des valeurs factices.

| Ligne | État |
|---|---|
| **Quand on déclare** : les cases à remplir, et celles à laisser vides. 5HY porte ce que l'erreur coûterait (18,6 % du bénéfice pour les revenus de 2025). Une fois la déclaration faite, les cases se replient | ✅ testé, muté |
| **Quand l'avis arrive** : deux montants recopiés, comparés à l'impôt du foyer et à zéro prélèvement social. L'erreur reconnue donne trois étapes et la réclamation à copier. Des loyers ou des placements ne sont pas accusés | ✅ testé, muté |
| **Le rappel** : « Ton avis d'impôt, à comparer » dans Obligations, d'août à décembre, tant qu'il n'est pas recopié | ✅ testé, muté |
| **À l'import du relevé** : un prélèvement d'impôt de plus d'une fois et demie le montant prévu propose de comparer l'avis avant de le marquer payé | ✅ testé, muté |
| L'avis se retient par année (`avisImpot`, schéma 49) | ✅ testé |

Limites : l'impôt calculé suit le foyer de Réglages, qui ne se règle pas encore par année ; un prélèvement dont le libellé ne nomme pas l'impôt garde sa question « TVA, impôt ou CFE ? ». Le taux des revenus de 2026 est une hypothèse, à relire dans la brochure de 2027.

### Lot 115 — La CFE estimée se met de côté, le carnet compte les jours effectifs (décision 67)

| Ligne | État |
|---|---|
| **La CFE estimée d'après la commune du siège entre dans les provisions**, un douzième par mois, dès la première année due. Elle restait à zéro jusqu'à l'avis de novembre, quand le simulateur en donnait déjà le montant | ✅ testé, muté |
| La même estimation dans Obligations, la prévision du compte, l'Analyse (prévu, payé) et le prévisionnel de la banque. L'avis saisi, ou celui de l'an passé, passe devant | ✅ testé |
| Le taux et les bases de la commune se retiennent avec l'adresse (`communeCfe`, schéma 48), lus dans un fichier servi avec l'application ; une adresse qui change les annule | ✅ testé |
| **Le carnet compte les jours de travail effectif** : 229 jours pour une année pleine, plus 254. Les congés de Réglages encore à poser se retirent des mois à venir ; un volume commandé reste dû en entier | ✅ testé, muté |

Limite : 13 199 communes ne publient pas leur base minimum. Là, FREEL attend toujours l'avis, et le dit.

### Lot 114 — Des montants justes : acomptes d'impôt, TVA, plafond micro (décision 66)

Trouvé à l'audit du 23/12, sur un compte réel, hors dépôt. Les cas sont repris en tests, avec des valeurs factices.

| Ligne | État |
|---|---|
| **Les acomptes d'impôt des mois à venir ne baissent plus « à toi »** : ceux de l'année suivante, saisis d'avance, comptaient comme une dette dès décembre. Le 1ᵉʳ janvier, seul celui de janvier entre au dû | ✅ testé, muté |
| **L'impôt prévu sort aux acomptes programmés, puis à l'automne** pour ce qui reste, sans compter deux fois | ✅ testé, muté |
| **L'acompte de TVA de décembre ne prend que son montant** : toute la TVA de l'année y sortait, et le solde prévu restait trop bas jusqu'à la CA12 de mai. Chaque CA3 prend aussi la sienne | ✅ testé, muté |
| **« Dépassement du plafond micro prévu »** tant que l'encaissé ne l'a pas franchi : le dossier de la banque disait « dépassé » | ✅ testé |
| **Le carnet dit son vrai dernier mois** : il s'arrêtait aux douze mois du graphe | ✅ testé, muté |

Suite, dans l'ordre : le plafond du PER et ses reports ; le foyer fiscal par année ; la suppression en un geste d'une série de dépenses en double.

### Lot 113 — Le relevé se rapproche seul, et une dépense se classe en un clic (décision 65)

Trouvé en refaisant le parcours sur un an de relevé réel, hors dépôt. Les cas sont repris en tests, avec des valeurs factices.

| Ligne | État |
|---|---|
| **Ce qui est sûr s'écrit à l'import, à l'ouverture et après chaque réponse**, avec « Annuler » pour tout reprendre, même le relevé rouvert. Une facture encore due ne s'encaisse jamais seule | ✅ testé, muté |
| **Relié à un compte, rien ne s'écrit seul avant de l'avoir relu** : le téléphone rapprochait ses lignes d'hier pendant que l'ordinateur avait les siennes, et FREEL demandait lequel garder | ✅ testé, muté, `verifier:fonctions` |
| **« Repas », « Matériel », « Logiciels » en un clic** sous une dépense inconnue ; « Autre » ouvre toutes les catégories, puis les prélèvements et les virements. La catégorie se change sur la ligne | ✅ testé, muté |
| « Achats sans catégorie » : les achats déjà rapprochés, réunis par commerçant, se classent d'un clic | ✅ testé, muté |
| « Pas sur ton relevé » : les dépenses notées payées que la banque n'a jamais montrées, à retirer d'un geste | ✅ testé, muté |
| **Ce qui est déjà noté passe devant ce qui reste dû** : un virement payait la facture suivante du même montant | ✅ testé, muté |
| Une cotisation prélevée à l'euro retrouve son paiement noté au centime, et prend le montant de la banque | ✅ testé, muté |
| Un acompte d'impôt payé depuis le compte personnel se déduit du virement qui le précède : il sortait deux fois du solde | ✅ testé, muté |
| Une facture notée sans TVA et payée avec se reconnaît à ses 20 % : FREEL propose d'ajouter sa TVA | ✅ testé, muté |
| L'écart avec la banque se lit même si le relevé remonte avant le solde de départ, et ces lignes ne se comptent plus deux fois | ✅ testé, muté |
| Les libellés de la banque se lisent en français, sans identifiant ni nom répété ; la règle d'un payeur reconnaît ses deux écritures | ✅ testé, muté |
| Contraste : contours des boutons renforcés, réponse principale pleine | ✅ relu en image, bureau et 390 px |

À décider : une dépense notée « hors du compte » (payée autrement) baisse encore le solde. La changer déplace des chiffres de planches validées.

### Lot 112 — Le relevé se range par rubrique, et n'interroge que sur les doutes (décision 64)

| Ligne | État |
|---|---|
| **Chaque ligne trouve sa rubrique** : factures clients, rémunération, URSSAF, impôt, TVA, CFE, dépenses qui reviennent (chacune à son nom), autres dépenses. Les factures et les échéances se prennent dans l'ordre, la plus ancienne d'abord | ✅ testé, muté |
| **Le prévu en face du passé**, mois par mois : ce qui est arrivé, ce qui manque encore, l'écart quand il y en a un | ✅ testé |
| **« Enregistrer »** écrit en une fois les lignes rangées. Rien n'entre au livre des recettes avant ce clic ; une ligne s'annule ensuite seule | ✅ testé |
| **Seuls les doutes se demandent** : deux clients au même montant, un virement qui peut porter une part d'impôt, un impôt sans échéance, un bénéficiaire inconnu | ✅ testé, muté |
| **La part d'impôt d'un virement** se reconnaît dès le premier import, d'après les virements habituels du même bénéficiaire, même encore en attente | ✅ testé, muté |
| **Facture payée, au Pilote** : « Payée d'après ton relevé », et « Marquer payée » en un clic. L'import le dit aussi. Cette facture ne se relance plus, l'échéance déjà débitée ne se « paie » plus | ✅ testé, muté |
| La TVA d'un achat sans facture reste supposée, et n'est pas récupérée tant que la facture n'est pas ajoutée dans Achats | ✅ testé, muté |
| Une ligne dont le classement a été annulé ne se range plus seule | ✅ testé, muté |
| Une facture annulée se lit « remboursée », avec son montant : dite « reçue », elle laissait un écart inexpliqué entre prévu et passé | ✅ testé, trouvé à la relecture des captures |
| Le parcours complet (import, facture payée au Pilote, « Enregistrer », montants accordés entre quatre pages) dans un vrai navigateur | ✅ `verifier:fonctions` |
| « Ignorer » disparaît du magasin : plus aucun écran ne l'appelait. « Rien à voir avec mon activité » écrit la même chose et se reprend | ✅ testé |

Hors de ce lot : une facture que le client paie en deux fois.

### Lot 111 — Le relevé se rapproche à plusieurs, et connaît ce qui revient (décision 63)

| Ligne | État |
|---|---|
| **Plusieurs lignes, plusieurs échéances** : deux virements vers l'autre compte pro paient trois prélèvements d'une seule réponse. « À toi » ne bouge pas, le solde et les provisions baissent d'autant ; ce qui reste là-bas se lit sous le solde et paie le prochain | ✅ testé, muté |
| **Corrigé : ces virements classés « sans contrepartie » et leurs échéances marquées payées** retiraient deux fois la même somme | ✅ testé |
| Un virement client pour deux factures, un achat payé en deux fois : proposés quand le total tombe au centime | ✅ testé |
| Une échéance que FREEL **estimait** se reconnaît au relevé ; le montant prélevé fait foi | ✅ testé |
| **Dépense qui revient** (RC Pro, abonnement) : créée depuis une ligne, depuis « Pas encore passé » ou dans Réglages ; reconnue à l'import, arrêtée, corrigée. La prévision de solde la compte à sa date et plus dans la moyenne | ✅ testé, muté |
| **Achat noté avant le relevé** : rangé seul à l'import, sa pièce gardée | ✅ testé, muté |
| **Facture ajoutée après coup** : « Ajouter la facture » sur la ligne rapprochée d'un achat sans pièce | ✅ testé |
| Trois états : « À toi de dire », « Pas encore passé », « C'est rapproché », au relevé et sur la carte de la Trésorerie | ✅ testé |
| « Sans contrepartie » et « Ignorer » deviennent « Des frais de banque, un remboursement » et « Rien à voir avec mon activité » ; aucune réponse n'est retirée | ✅ testé |
| **Corrigé : un trimestre URSSAF payé en décembre entrait au dû de janvier** dans la courbe mois par mois, où « à toi » tombait sous zéro : une déclaration sans date était réputée faite avant même la fin de sa période | ✅ testé, muté |
| Échap fermait deux fenêtres d'un coup quand l'une en ouvrait une autre | ✅ |
| Trois ans de relevé : la Trésorerie s'ouvre en 0,4 s au lieu de 1,1, les Achats en 0,2 au lieu de 0,5 (la clé d'un libellé se retient, un format de date ne se construit qu'une fois) | ✅ `verifier:vitesse` |

Hors de ce lot : une facture que le client paie en deux fois (le livre des recettes ne porte qu'une date d'encaissement par facture).

### Lot 110 — La page Missions refaite (décision 62)

| Ligne | État |
|---|---|
| **Corrigé : « Couvert, sans date de fin » et une barre pleine sur douze mois**, alors que le planning s'arrêtait au 30 juin. Le bandeau dit « Planifié jusqu'au » ; la barre est pleine où des jours sont posés, hachurée où la mission est ouverte et vide | ✅ testé, muté |
| Une mission, une ligne : sa barre dessus, sa fiche à côté (état en mots, geste utile, reste à produire HT, tarif et tarif à venir, rythme, dates, commande, jours faits, facturé, encaissé) | ✅ testé |
| **Plusieurs clients finaux** : chacun ses périodes, ses jours par semaine, son tarif, et ce qu'il reste chez lui ; les parts font le reste de la mission | ✅ testé |
| **Rétabli : la période libre** (« + Ajouter une période »), à côté d'« Un mois par ligne », et sans que la mission ait une date de fin | ✅ testé |
| **Corrigé : sans date de fin, un rythme ne posait aucun jour**, sans un mot. Le formulaire demande jusqu'à quand il court | ✅ testé, muté |
| **Corrigé : prolonger une mission ne prolongeait pas son rythme** | ✅ testé, muté |
| **Rétabli : les coordonnées du client final** (adresse, contact, courriel, téléphone), gardées dans les faits mais plus modifiables | ✅ testé |
| « Tu travailles : Chez lui / Chez un autre client » ; « Client facturé » dès qu'il y a un client final | ✅ testé |
| Téléphone : la liste, la fiche au toucher, « 12 mois » près du titre | ✅ testé |

### Lot 109 — Un état à la fois, sur les cinq écrans (demande du propriétaire, 23/12, décision 61)

| Ligne | État |
|---|---|
| **Un seul composant**, `UnEtatALaFois` : un bouton par état avec son total, une seule liste dessous ; clavier, lecteurs d'écran, impression | ✅ testé, muté |
| Factures, Comptes rendus, Achats, Trésorerie (page et fenêtre du relevé), Synthèse (« Ton activité » et « Emprunter ») | ✅ testé |
| **Aucune information ni aucun geste perdu** : comparé écran par écran (`AUDIT-ANCIENNE-VS-NOUVELLE.md`) | ✅ |
| Un état qui se vide (dernière question répondue) rend la main au premier | ✅ testé, muté |
| Le compte rendu marqué envoyé : la liste le suit dans « Tu attends la validation » | ✅ testé, muté |

### Lot 108 — Un compte rendu pour l'agence, ou pour un seul client final (décision 60)

| Ligne | État |
|---|---|
| **« Client facturé »** (contrat et facture) et **« client final »** (chez qui il travaille) remplacent « payeur », « client opérationnel » et « donneur d'ordre » à l'écran ; « client » suffit en direct | ✅ |
| **Le compte rendu réuni** d'un client facturé : ses clients finaux du mois, du plus grand au plus petit, chacun avec son total ; aucun client d'une autre agence | ✅ testé |
| **Le compte rendu d'un seul client final** : ni l'agence, ni ses autres clients, ni dans le PDF ni dans son nom. Chaque semaine est datée de ses seuls jours : « 02 → 06, 1 j » disait que le reste était pris ailleurs | ✅ testé, muté |
| **Corrigé : le même client final par deux agences** recevait un seul document, jours additionnés. Deux documents, deux suivis (schéma 46 : notes et dates d'envoi reprises, sous chaque agence concernée) | ✅ testé, muté |
| **« Chaque mois »**, par destinataire : ce qui entre dans « À envoyer » et dans « Pour boucler le mois ». Sans réglage : un par client final, comme avant | ✅ testé |
| Les tâches s'écrivent une fois par client final ; les deux documents les relisent | ✅ testé |
| « Tous clients » devient « Tout le mois, pour toi » : aperçu et PDF, plus d'envoi. Les phrases écrites pour tout le mois y restent | ✅ testé |
| Facture : la ligne nomme le client final même quand la mission n'en a qu'un ; lignes du plus grand au plus petit ; mêmes jours que le compte rendu réuni | ✅ testé |
| Renommer un client ou un client final emporte ses comptes rendus | ✅ testé |
| **Corrigé : un espace en fin de frappe s'effaçait** dans les tâches (« Cadrageetrecette ») | ✅ testé, muté |
| Le choix « Chez lui / Chez un autre client » du formulaire de mission (planche `1-termes`) | ✅ au lot 110 |

### Lot 107 — « Payée sans TVA » : due ou pas ? (demande du propriétaire, 23/12, décision 59)

L'alerte affirmait une dette sans montrer sur quoi elle se fondait, ni permettre de dire qu'elle ne valait pas.

| Constat | État |
|---|---|
| **Le panneau pose la question** : date du passage, CA encaissé HT ce jour-là, seuil dépassé, mois du travail et s'il est deviné. À côté de la date, « D'où vient cette date » | ✅ testé |
| **« TVA non due »**, avec sa raison : travail d'avant le passage (au mois, ou au jour pour un travail ponctuel), client hors de France, activité exonérée. Le fait est noté (`Recette.tvaNonDue`, schéma 45), jamais « alerte levée » : si le passage avance, elle revient. Se reprend depuis la facture, payée ou non | ✅ testé, mutation |
| **Un travail terminé dans le mois du passage, avant son jour**, était réclamé à tort : il se dit au jour | ✅ testé, mutation |
| **Les clients hors de France comptaient dans les seuils de TVA** et avançaient le passage (BOI-TVA-DECLA-40-10-10, § 180). Ils en sortent, encaissé et attendu ; le plafond micro les garde | ✅ testé, mutation |
| **Réglages › TVA, « D'où vient cette date »** : les encaissements un par un, leur cumul HT, les deux seuils, ce qui n'est pas compté, le début d'activité | ✅ testé |
| L'alerte du Pilote et d'Obligations dit le jour du passage, et que le mois du travail n'est pas noté | ✅ testé |
| Un client particulier établi hors de France : FREEL ne sait pas le distinguer d'un professionnel, et ne lui demande pas la TVA, que la France taxe pourtant en général. L'écran dit « client professionnel » | ◻ |

### Lot 106 — Le client d'une nouvelle mission entre au carnet (signalé par le propriétaire, 23/12)

| Ligne | État |
|---|---|
| **Corrigé : une mission pour un nouveau client ne créait pas sa fiche.** Le nom restait sur la mission, et la page Clients n'en disait rien avant la première facture. La fiche se crée dans la même écriture, à l'ajout comme au changement de client | ✅ testé, muté |
| **Les missions déjà saisies** : leur client paraît dans la page Clients, « Pas de fiche », avec « Créer sa fiche ». Aucune donnée réécrite. Une mission perdue ne fait pas un client | ✅ testé, muté |
| **Le pays se demande** quand le client est nouveau : une fiche au pays vide vaut « français », et ferait taire la déclaration européenne de services | ✅ testé |
| « dupont » saisi pour « Dupont » : la mission prend le nom du carnet, au lieu d'un second client sans délai ni pays | ✅ testé, muté |

### Lot 104 — Hors taxes ou TTC, partout (demande du propriétaire, 23/12)

Règles relues le 23/12 : le plafond micro « doit s'apprécier hors TVA » (BOI-BNC-DECLA-20-10, § 40),
l'URSSAF se déclare sur le chiffre d'affaires hors taxes, la franchise de TVA aussi se juge hors TVA
(BOI-TVA-DECLA-40-10-10).

| Constat | État |
|---|---|
| **Le plafond micro comptait la TVA à ta charge** : 79 680 € projetés au Pilote, à l'Analyse et à la Synthèse, 77 680 € au Simulateur. Un seul calcul, hors taxes ; les seuils de TVA gardent le montant reçu qui les a fait franchir (lot 69 bis) | ✅ testé, mutation |
| **Facturé d'un client et d'une mission, livre des recettes à l'écran, recouvrement** : 2 000 € de TVA à ta charge de plus que la page Factures et que l'export | ✅ testé, mutation |
| **Relance et mise en demeure** : elles réclamaient le hors-taxes, et les pénalités portaient dessus. Le TTC, dit « TTC » | ✅ testé, mutation |
| **TVA perdue à la reprise de l'ancienne version** : lue sur la facture, ou déduite de son TTC | ✅ testé, mutation |
| Facture déjà reprise, TVA inconnue : le panneau « Payer la TVA moi-même » demande ce que le client a payé ; « Il a payé X TTC » ajoute la TVA sans toucher au chiffre d'affaires. Ajout sans planche, à soumettre | ✅ testé |
| TVA due sur une facture payée sans elle : l'Analyse la disait « en plus de ton chiffre d'affaires » alors qu'elle est dedans. L'Analyse et le dossier URSSAF le disent, avec le montant et le geste | ✅ testé |
| HT ou TTC écrit à côté du montant, plus seulement derrière un « i » : seuil de CA micro (Pilote, Analyse, Synthèse, Réglages, Simulateurs, PDF), chiffre d'affaires, facturé et encaissé des missions, à encaisser, paiements attendus | ✅ |

### Lot 103 — Le contrôle final, les onze pages réunies (23/12)

| Constat | État |
|---|---|
| **« Carnet de commandes » disait deux choses** : « ses jours ne se comptent pas » à Activité › Missions, 115 jours et 57 190 € à la Synthèse, dont neuf jours déjà faits. Un seul calcul : 106 jours, 52 870 €, ce qui reste à produire | ✅ testé |
| **« Bénéfice net depuis janvier, le même que dans l'Analyse »** en différait de la CFE (214 € au jeu d'essai), de l'avis à son paiement | ✅ testé, à sept dates |
| Synthèse › Ton activité : « Trésorerie disponible » et « Charges dues » deviennent « À toi sur ton compte » et « Provisionné », « Plafond micro » devient « Seuil de CA », comme au Pilote, à la Trésorerie et à l'Analyse | ✅ |
| Fonctions clés rejouées dans un navigateur, les onze pages réunies ; aucune écriture du magasin perdue depuis le matin du 22/12 | ✅ |
| Sauvegarde du schéma 41 ouverte au 44 : aucun fait changé. Un appareil resté au 41 devant un compte au 44 n'envoie rien, garde sa saisie et demande de recharger | ✅ constaté en navigateur |
| « Pas encore versé de novembre » : 421 € au Pilote, 422 € à soustraire à l'Analyse. Arrondi voulu (lot 82) : chaque part du Pilote est à l'euro pour que la soustraction tombe juste | gardé |

### Lot 105 — L'import du relevé, au téléphone (demande du propriétaire, 23/12)

Mot pour mot : « trop compliqué pour le trouvé le bouton importé », puis « il ne marche pas sur telephone, au clic il ne se passe rien ».

| Constat | État |
|---|---|
| **Le toucher sans effet** : au milieu de « Tout le relevé », « Importer » ouvrait le formulaire en tête de la liste, hors de l'écran. On y remonte ; un formulaire déjà ouvert plus haut revient à l'écran au lieu de se fermer | ✅ reproduit à 390 px, testé, tenu par `verifier:fonctions` |
| **Le bouton introuvable** : « Importer un relevé » en tête de « Sur ton compte », relevé déjà importé ou non, sans défiler ; et « Relevé bancaire » dans « + Nouveau », depuis toutes les pages | ✅ testé |
| Reprendre le même fichier après un refus ne faisait rien | ✅ testé |
| Un export que le téléphone range en « tableur » ou « fichier quelconque » pouvait être grisé dans le choix du fichier : ces types sont acceptés, la lecture refuse toujours ce qui n'est pas un relevé | ◐ à constater sur un vrai téléphone |

### Lot 100 — Les fonctions clés et l'accord des montants (demande du propriétaire, 22/12)

Mot pour mot : « je tiens a ce que les fonctions les plus important [...] n'aies pas été perdues », puis « qu'il n'y ait pas deux calculs differents qui font la meme chose avec le meme phrasé ».

| Ligne | État |
|---|---|
| **`verifier:fonctions`** : dans un vrai navigateur, importer l'export du compte, répondre aux lignes incertaines, voir les provisions baisser, encaisser une facture, télécharger le compte rendu, retrouver les mêmes faits sur un téléphone. Une page redessinée qui perd un de ces gestes fait échouer la vérification | ✅ |
| **Cinq montants lus sur chaque écran qui les montre** : à toi, provisionné, bénéfice après impôt, chiffre d'affaires encaissé, à encaisser. Un écran qui ne le dit plus échoue aussi | ✅ |
| **L'Analyse disait « reste 21 028 € », la Trésorerie 20 945 €** : l'écart de deux trimestres soldés (83 €) était compté comme restant à payer. Il se dit à part | ✅ testé |
| À 360 px, « Tes journées » débordait de 4 px avec une police de secours plus large (CI de la #445) : l'en-tête passe à la ligne | ✅ |
| Le rejouer quand les onze pages sont dans `main` ; les contradictions restantes (Synthèse, Achats) partent avec leur page | ◻ |

### Lot 92 — L'Analyse refaite, et le prévu moins tes congés (décision 48)

| Ligne | État |
|---|---|
| **« Ce qu'il te reste »** : l'anneau et la carte du lot 91 ne font plus qu'une liste, « Où vont tes X € encaissés », de la plus grande part à la plus petite ; la TVA à part, elle n'est pas dans le chiffre d'affaires | ✅ testé |
| **« Ce que tu te verses »** : versable, versé, laissé par mois ; les entrées et sorties, et le mois touché ligne par ligne sous le graphe | ✅ testé |
| **« Tes journées »** : le prévu, l'encaissé et la projection en cumul, et les causes de l'écart, dont la somme est l'écart | ✅ testé, chaque règle par mutation |
| **Le nombre de congés par an**, réglable sous le graphe : un douzième par mois, en part des jours ouvrés. Un congé posé consomme ce nombre ; le reste couvre d'abord les jours non travaillés. Au jeu d'essai, prévu 101 160 € sans congés, 91 107 € avec 25 | ✅ testé |
| **Aucune fonction perdue** (demande du propriétaire, 22/12) : comparé ligne à ligne avec l'Analyse d'avant ; « À encaisser » par ancienneté, et le payé de l'année au trimestre et au mois, remis | ✅ testé |
| La pastille de l'onglet ne compte plus que les lignes à classer ; le retard d'une facture se dit sur sa ligne | ✅ |
| Choix à confirmer par le propriétaire : un seul nombre de congés pour toutes les années ; la projection reste celle du planning | ◻ |

### Lot 95 — La page Factures en trois parties (décision 52)

| Ligne | État |
|---|---|
| **Une seule liste, avec FREEL comme avec un autre logiciel**, en parties pliables qui se réadditionnent : « Un souci », « Tu attends le paiement », « C'est réglé » font le facturé ; « Brouillon » et « Annulées » sont hors du total | ✅ testé, par mutation |
| **L'état en mots**, plus de pastille : « 15 jours de retard », « 1 200 € de TVA à ta charge », « attendue le 31 déc., dans 16 jours » | ✅ testé |
| **Facturé, payé, payé en N jours**, sur la période et sur le filtre | ✅ testé |
| **Le filtre par client et par mission** : deux listes au bureau, un panneau avec les montants au téléphone ; `#/factures/client-<nom>` ouvre les factures d'un client | ✅ testé |
| **Schéma 43** : une facture dit ses missions (`missionIds`), écrites à l'émission ; une facture d'avant les laisse déduire de son client et de son mois. Facultatif, donc sans migration | ✅ testé |
| **L'écran s'ouvre sur l'année** ; une ligne dit les factures impayées des autres périodes, et mène à elles | ✅ testé |
| Écarts avec la planche, à dire au propriétaire : « Annulées » est une partie pliable et non une ligne de texte ; l'écart avec le planning est un souci avec un autre logiciel seulement | décidé |

### Lot 98 — Le Planning et le Compte rendu (décision 58, #449)

| Ligne | État |
|---|---|
| **L'occupation** retire une demi-journée pour une demi-journée de congé, et non la journée entière | ✅ par mutation |
| **Le compte rendu est « fait » quand il est envoyé**, plus quand les lieux sont remplis ; le Pilote lit la même clôture | ✅ testé |
| **Un seul calcul** du télétravail, des clients du mois et des jours en trop : les doublons de `moisEnChiffres` sont supprimés | ✅ |
| **Les jours d'abord, le geste ensuite**, à la souris, au doigt et au clavier ; « Annuler » défait le tout | ✅ testé |
| **Pour boucler le mois**, à côté du calendrier, remplace la page « Clôturer » | ✅ testé |
| **Les comptes rendus de l'année**, rangés par ce qu'ils demandent ; un mois à venir n'est jamais réclamé | ✅ testé |
| Le compte rendu d'un mois qui commence un week-end s'ouvre sur « Semaine 1 », plus « Semaine 2 » (novembre 2026) | ✅ testé |
| Aucune fonction perdue : relevé dans `AUDIT-ANCIENNE-VS-NOUVELLE.md` | ✅ |

### Lot 96 — La page Clients, une liste et une fiche (décision 51)

| Ligne | État |
|---|---|
| **Un avoir n'est plus un paiement** : `delaisParClient` donnait « 31 j, 99 j au pire » à un client du jeu d'essai qui paie en 27 jours, 31 au pire. Une facture annulée ou un brouillon n'est plus « en attente » | ✅ par mutation |
| **La liste** : le facturé de l'année, la part de chacun, son état en mots, du plus grand au plus petit | ✅ testé |
| **La fiche** : facturé, dû (HT et TTC, date attendue, date probable), délai habituel et graphe des douze dernières factures réglées (dix au téléphone), missions, coordonnées ; « Relancer », « Nouvelle facture » au nom du client | ✅ testé |
| **Aucune fonction perdue** : client sans fiche, factures sans nom de client, attente plus longue que d'habitude, délai non mesurable, pays non renseigné, les deux explications, l'écran vide | ✅ testé |
| **Le numéro de TVA n'est réclamé qu'à un client de l'Union** : l'ancienne liste le demandait aussi hors d'Europe | ✅ testé |
| La recherche mène à la fiche du client, plus à la liste | ✅ testé |

### Lot 94 — Simulateurs, un à la fois (décision 50, #442)

| Ligne | État |
|---|---|
| **Quatre boutons, une réponse à la fois**, chacun à son adresse ; un seul jeu de saisies pour les quatre, par année : corriger ses parts dans l'un ne laissait pas l'autre répondre pour l'ancien foyer | ✅ testé |
| **L'impôt part de l'encaissé et du prévu**, puis s'écrit dans ses tranches ; taux moyen, chiffre d'affaires restant avant la tranche du dessus, abattement compris, et le plafond du micro s'il arrive avant | ✅ testé, muté |
| **Faux, corrigé : le versement libératoire laissait les autres revenus au barème seuls.** Ils restent imposés au taux effectif, calculé avec l'activité (CGI 197 C ; BOI-BIC-DECLA-10-40-20, § 330 à 340) : le gain affiché était surestimé | ✅ testé |
| **Faux, corrigé : la base minimum de CFE était divisée par deux la première année imposée.** Elle est due entière (BOI-IF-CFE-20-20-40-10, § 180, 16/12/2026) ; la moitié ne joue que sur la valeur d'un local | ✅ testé, muté |
| **Faux, corrigé : le chiffre d'affaires de référence de la CFE n'était pas ramené à douze mois**, et une création de l'année d'avant n'en avait pas. Simulateurs, Obligations, Analyse et provision lisent `caDeReferenceCfe` | ✅ testé, muté |
| **La CFE d'après le siège** : taux de toutes les communes (2025, « Fiscalité locale des professionnels »), base votée là où elle est publiée (2026, « Délibérations de fiscalité directe locale »), 21 675 communes sur 34 874. Ailleurs, l'écran donne la fourchette nationale et demande la base de l'avis. Fichiers servis avec l'application : aucune adresse ne sort | ✅ testé |
| **Frais réels** : répond même quand un mois de l'année est sous l'ACRE, comparée sans elle des deux côtés, et le dit ; avant, un seul mois faisait taire l'année | ✅ testé |
| À refaire chaque année : `node scripts/generer-cfe.mjs <dossier>`, à la parution des taux et des délibérations | ◻ |
| Reste : le barème des revenus de 2026, à entrer dans `bareme/impot.ts` quand la loi de finances pour 2027 sera au Journal officiel. D'ici là l'écran dit « barème 2025, le dernier publié » | ⬜ |
| Vu et laissé : la bascule « ‹ 2026 › » existe deux fois, ici (`PasAnnee`) et à la Trésorerie (`Tresorerie.pieces`), que son fil reprend en ce moment : à réunir après lui | ◻ |

### Pilote, deuxième dessin (validé le 22/12, « ok pour tout, tu peux tout coder »)

| Ligne | État |
|---|---|
| **Ce qui reste à te verser en tête**, la part entière en morceaux sur la barre | ✅ testé |
| **Rien reçu dans le mois** : ta part du prochain paiement, et le reste du mois d'avant avec son bouton | ✅ testé |
| **« À faire » en trois groupes comptés**, sans cadre gris | ✅ testé |
| **Une échéance dont le débit attend au relevé** se vérifie, elle ne se paie pas | ✅ testé |
| **Le même verdict du seuil** au bureau et au téléphone | ✅ testé |
| **Rien de perdu** : page précédente et dessin comparés fonction par fonction avant de coder | ✅ |
| Le conseiller du projet n'est pas accessible depuis ce fil : relecture faite par l'auteur, captures et mutations à l'appui | ◻ |


### Lot 91 — Analyse : impôts et cotisations, prévu, payé, anomalies (décision 47)

| Ligne | État |
|---|---|
| **La carte, dans « Ce qu'il te reste »** : le total, puis une ligne par charge, de la plus grande à la plus petite ; un volet par charge, paiement par paiement | ✅ testé |
| **Ce qui cloche** : paiement URSSAF rattaché à aucune période ; limite dépassée sans paiement noté ; payé différent du calcul, au-delà de l'arrondi à l'euro ; débit du relevé qui ressemble à une échéance ; avis de CFE absent à partir de novembre | ✅ testé, chaque règle par mutation |
| **Les parts de l'anneau triées** du plus grand au plus petit, après le bénéfice | ✅ testé |
| **Une charge qui ne se calcule pas est dite**, jamais comptée pour zéro ; une TVA supposée aussi | ✅ testé |
| Choix à confirmer par le propriétaire : au trimestre et au mois, la carte reste sur l'année, car l'impôt et la CFE sont annuels ; « Depuis la création », elle disparaît | ◻ |
| « Prévu et encaissé, avec les causes de l'écart », sur le graphe du CA | ✅ au lot 92 |

### Lot 85 — L'Analyse en trois onglets (décision 42, #431)

| Ligne | État |
|---|---|
| **Trois onglets, le détail au clic** : aucune carte perdue, chacune derrière sa ligne | ✅ testé |
| **Le versable après impôt** : sa moyenne est le bénéfice après impôt par mois ; retirer l'impôt fait tomber le test | ✅ testé |
| **Entrées et sorties par nature, et la balance**, par mois ou cumulée | ✅ testé |
| **Le CA** : encaissé constant, réalisé en option, cumul, k€ sur les barres | ✅ testé |
| **Les jours à travailler, entiers** | ✅ testé |
| **Relu par le contrôleur du projet le 22/12**, corrigé : le versement libératoire nommé à part dans le détail d'un mois ; « dont versé » dit sur combien de mois il le sait ; le repère d'un mois sans entrée ; les dépenses des mois à venir au coût réel ; le taux de prélèvement remis dans le volet du bénéfice ; l'anneau muet en mode discret | ✅ testé |
| Vu et laissé : « X € à classer » compte toute la période et ouvre le dernier mois concerné ; classer ce mois fait passer au précédent | ◻ |
| Vu et laissé : « À toi sur la facture reçue » (lot 82) compte l'impôt que la facture AJOUTE, le versable l'impôt moyen de l'année. Deux questions, deux nombres : rapprochés au lot 87, les deux au taux moyen | ✅ |
| Vu et laissé : un mois à venir sans facture attendue s'abstient ; il ne se projette pas | ◻ |

### Lot 84, ce qui est fait (#435)

| Ligne | État |
|---|---|
| **À l'import, une ligne sûre se classe seule** : montant au centime, et date de l'échéance à sept jours ou règle posée ; une seule écriture possible, une seule ligne qui y prétend. Les nouvelles lignes seulement. « Annuler » reprend le paiement que FREEL a écrit, jamais celui saisi à la main | ✅ testé |
| **Le reste se demande** : compte perso, repas, assurance, cotisation. Achats pose la même question que le Relevé (`selecteurs.classement`) | ✅ testé |
| **Une réponse devient une règle** (schéma 40), relue et effacée dans Réglages. Les achats la posent par une case, décochée ; un repas et un virement perso, jamais | ✅ testé |
| **Le prélèvement URSSAF d'une période pas encore déclarée** : reconnu à sa date limite, déclaré et payé d'une réponse ; l'argent compte une fois | ✅ testé |
| **« Repas » et la photo du ticket**. L'identification à écrire sur le ticket : BOI-TVA-DECLA-30-20-20-20, § 130 à 150 (19/01/2022). Aucun texte officiel trouvé sur le repas pris seul : rien ne s'affiche | ✅ testé |
| Vingt et une mutations, toutes tuées ; captures relues, bureau et 390 px ; budgets : entrée 75,3 / 80 Ko, écran différé le plus lourd 39,3 / 40 Ko | ✅ |
| `npm run verifier` vert, étape par étape (298 fichiers, 4 597 tests) | ✅ |
| Vu et laissé : une facture pas encore encaissée se demande, elle ne s'encaisse pas seule (la planche ne tranchait pas) ; une dépense déjà saisie se propose aussi | ◻ |
| Vu et laissé : une ligne déjà en attente avant ce lot ne se classe pas d'elle-même ; elle garde sa réponse d'un clic | ◻ |

### Lot 83 — Un virement perso qui comprend de l'impôt (21/12)

| Ligne | État |
|---|---|
| **Un virement perso dit sa part d'impôt et l'année qu'elle règle** (schéma 39) ; le motif « impôt » se convertit sans changer un total | ✅ testé |
| « Ton dû baisse de » : calculé. La planche disait « d'autant », faux quand les acomptes de l'année sont payés | ✅ testé |
| Un acompte prélevé sur le compte pro garde son candidat au relevé, même l'année où un virement comprend de l'impôt (limite laissée au lot 81, levée) | ✅ testé |
| La saisie nomme le prélèvement d'impôt qui attend au relevé (150 € au jeu d'essai le 15/12), au lieu d'accuser les acomptes déjà payés | ✅ testé |
| Quatorze mutations, toutes tuées | ✅ |
| Vue `tresorerie-releve-impot` relue au bureau et à 390 px (30/11 : 600 € de baisse, aucune note) ; `npm run verifier` vert (295 fichiers, 4 560 tests) | ✅ |
| Vu et laissé : un versement **saisi à la main**, sans relevé, ne porte pas de part d'impôt | ◻ |

### Lot 82 — À toi sur la facture reçue (21/12)

| Ligne | État |
|---|---|
| **« À toi sur la facture reçue »** au Pilote : le reçu TTC, moins le dû avec la facture, plus le dû sans elle. Le mois en cours seulement ; ni les dépenses ni les versements n'y entrent. Deux factures se comptent dans l'ordre de réception. Foyer incomplet : elle s'abstient | ✅ testé ; les nombres de la planche au centime |
| Le compte ne suit pas : dit à côté, sans changer le chiffre, dès que le disponible est sous la part (et pas seulement sous zéro : un disponible de 1 000 € ne couvre pas 3 957 €) | ✅ testé |
| **Question au propriétaire** : le héros écrit « Tu peux te verser jusqu'à 5 750 € ce mois-ci » juste au-dessus. Deux montants pour « ce mois-ci » : garder cette phrase, ou la reformuler ? | ✅ close le 22/12 : la planche validée (décision 43, #436) ne garde qu'un montant |

### Lot 81 — Un mouvement du compte ne compte qu'une fois (21/12)

Les défauts prouvés pour la décision 41, sans attendre la planche (#430).

| Ligne | État |
|---|---|
| **Un débit URSSAF, TVA, CFE ou impôt retrouve son échéance**, payée ou non. Impayée, le même geste écrit `payeeLe` et `montantPaye` ; « Défaire » les reprend s'ils sont à la date et au montant de la ligne. Repasser l'échéance à payer ou la supprimer délie la ligne. Impayée, elle se cherche sans limite après sa date, un mois avant ; payée, à sept jours | ✅ testé |
| **Avertir avant de classer autrement** : Relevé et Analyse demandent si le débit est l'échéance de même montant ; Achats la propose au lieu de créer une dépense ; une ligne classée avant ce lot se signale. **Le propriétaire a peut-être de telles lignes : elles s'affichent d'elles-mêmes dans son relevé** | ✅ testé |
| **Un encaissement TTC retrouve sa facture**, encaissée ou non, TVA prise en dedans comprise ; un avoir remboursé retrouve son débit | ✅ testé |
| **Le flux du mois dit les débits à classer**, nombre et montant, hors des totaux ; le solde ne change pas | ✅ testé |
| **Un acompte d'impôt que le relevé pro porte** reste compté quand un virement « pour l'impôt » existe la même année : lié, il serait sinon sorti du solde des deux côtés | ✅ testé |
| **Le jeu d'essai porte un vrai relevé** : 42 lignes, solde inchangé ; cinq débits à trancher. Deux tests changent, expliqués dans le commit | ✅ |
| Captures relues (jeu d'essai et démonstration, bureau et 390 px) : Relevé, Achats, Trésorerie, Pilote au 15 décembre — la CFE y reste troisième. Corrigés à la vue : un lien qui creusait sa phrase, un bouton coupé au téléphone, un titre faux. `npm run verifier` vert (291 fichiers, 4 527 tests) ; dix-sept mutations, toutes tuées ; entrée 74,3 / 80 Ko, écran différé le plus lourd 39,3 / 40 Ko | ✅ |

**Vu et laissé** :

- un prélèvement URSSAF dont la période n'a **pas encore été déclarée** dans
  FREEL n'a aucune échéance en face : classé « sans contrepartie », il compte
  en plus de l'estimation. Le montant estimé n'est pas celui du site : rien ne
  permet de le reconnaître au centime. À traiter avec les règles (lot 84) ;
- un débit d'un autre montant que l'appel se pointe d'abord sur l'échéance
  (« Enregistrer le paiement »), puis se rapproche ;
- « Défaire » efface aussi un paiement saisi au formulaire à la date et au
  montant exacts de la ligne ; elle est aussitôt reproposée, un clic le remet ;
- une vieille échéance impayée avertit sur tout débit de même montant : elle
  avertit, elle n'interdit pas ;
- l'année où un virement « pour l'impôt » existe, un acompte prélevé sur le
  compte pro n'avait pas de candidat : levé au lot 83 ;
- au téléphone, le détail d'un mois du flux cache la colonne des montants
  derrière un défilement (d'avant ce lot).

### Lot 80 — La liste de fin d'année (21/12)

| Ligne | État |
|---|---|
| **La planche de la liste de fin d'année** : `docs/design/direction/fin-d-annee.html`, chaque règle lue dans un texte officiel. Écarté : la périodicité URSSAF, l'Urssaf et service-public donnent deux dates | ✅ soumise et acceptée par le propriétaire le 21/12 (« Coder la carte ») |
| **La carte « Avant le 31 décembre »** au Pilote, du 1ᵉʳ au 31 décembre : l'état de la CFE (son paiement reste dans « À faire »), les factures en attente (2026 ou 2027, avec la marge sous le plafond dans les deux cas), le PER, les options et leurs dates. Aucun calcul à elle : `selecteurs.finDAnnee.ts` lit Obligations, la Trésorerie, le comparateur et Simulateurs. Une option de création qui se ferme le 31 décembre passe la pastille en alerte ; une date pas encore publiée se dit telle. Chargée en décembre seulement (9 Ko à part) | ✅ testé ; huit mutations tombent. Écarts avec la planche, vus aux captures : au bureau, toute la largeur en deux colonnes (dans la colonne d'« À faire », elle creusait 550 px de vide sous « Te verser ») ; les mots du glossaire — « à encaisser », « marge prévue », « HT » ; « jusqu'à tes 70 ans » pour le PER (service-public, F36526) |
| **Faux corrigé en passant : l'option pour le versement libératoire après le 30 septembre**. Le comparateur annonçait encore 2027 en décembre 2026, « avant le 30 septembre de cette année », quand Réglages la savait fermée. `optionVlOuverte` rend l'année et son dernier jour : « Pour 2027, c'est fermé depuis le 30 septembre. Tu peux demander l'option pour 2028, au plus tard le 30 septembre 2027 » ; le plafond de revenu suit la bonne année | ✅ testé ; deux mutations tombent |
| **La date de l'option pour le réel** : `bareme/optionReel.ts`, le 20 mai 2027 pour 2026 (dépliant 2026 d'impots.gouv.fr), lue par la carte, par le comparateur du réel (« de mai 2027 » auparavant) et par `anneesOuvertesAuReel`, qui comptait mai entier. Non publiée pour les années suivantes : elle s'abstient. **À ajouter chaque printemps** | ✅ testé ; une mutation tombe |
| **Trois vérificateurs au 15 décembre** (confidentialité, accessibilité, responsive) : lancés en mars, ils n'auraient jamais vu la carte ; l'horloge est figée et la carte exigée | ✅ |
| À reprendre avant décembre 2027 : du 1ᵉʳ au 7, la CFE est à plus de sept jours, donc encore dans « N autres décisions », quand la carte renvoie à « À faire, plus haut » | ◻ sans effet cette année |
| **« À faire », la plus urgente d'abord, pour de vrai** : le 15 décembre, « CFE 2026 · Aujourd'hui · Payer » était cinquième et repliée au Pilote, derrière « Plafond du régime micro proche », qui n'a pas de date — à gravité égale, le tri gardait l'ordre du code. Une échéance de la semaine (sept jours, aujourd'hui compris) passe après les retards et devant le reste, la plus proche d'abord. Une seule règle, `aTraiter.urgence.ts`, pour la liste et pour la carte du Pilote, qui en avait chacune une | ✅ testé ; cinq mutations tombent |
| Captures relues (`capturer-app --jeu=essai`, bureau et 390 px) : le Pilote au 15 décembre, Simulateurs — où « La décision porte sur l'année prochaine » contredisait encore le bandeau. `npm run verifier` vert (290 fichiers, 4 488 tests) ; seize mutations, toutes tuées ; entrée 74,2 / 80 Ko, écran différé le plus lourd 39,3 / 40 Ko | ✅ |

### Lot 79 — Le flux du mois (21/12)

| Ligne | État |
|---|---|
| **La tête du flux du mois** : la colonne de droite de la Trésorerie titrait « Dû · 20 945 € » en décembre, dont 20 731 € qui ne tombent qu'en 2027. Elle dit « À payer ce mois-ci · 214 € » — les lignes qu'elle montre, retards compris —, puis « déjà payé » et « 20 731 € à payer plus tard » : le reste du dû reste à l'écran (le garde-fou du « 0 € de sorties » sans échéance saisie tient). Le mois se lit sur les lignes, pas sur « dû − à provisionner » : le constaté n'a pas de borne, une échéance de janvier saisie serait restée dans décembre. « À payer plus tard » est **la somme de ses lignes** : une ligne « Échéances des mois suivants » (vers l'échéancier) rejoint « À payer plus tard, sur tes encaissements » — sans elle, une échéance de janvier saisie aurait gonflé la note sans ligne pour l'expliquer, et deux montants auraient porté le même nom. `docs/GLOSSAIRE.md` : « À payer ce mois-ci », « À payer plus tard » | ✅ testé (sélecteur, carte, jeu d'essai) ; quatre mutations tombent (le dû entier remis en tête ; « dû − à provisionner » ; la ligne des mois suivants retirée ; le « plus tard » sans elle) |
| **La légende TTC** : le flux mois par mois et la courbe du solde de la Trésorerie (et le flux de l'année d'Analyse › rémunération, même composant) disent « montants TTC, TVA comprise » — la règle des graphes du glossaire | ✅ testé |
| **Le jeu de `verifier-confidentialite` a un planning** (trou du lot 77) : sans lui, la carte du CA cible s'abstenait et sa jauge échappait au lexique. Un témoin par écran (`TEMOINS`) exige qu'elle se rende : « Pour te verser » sur `#/activite/analyse` | ✅ la mutation (planning hors de l'année) fait tomber le témoin |
| Vu aux captures (jeu d'essai, bureau et 390 px) : la carte du flux, « 214 € », « 150 € déjà payé · 20 731 € à payer plus tard » ; à 390 px, « MOIS- / CI » se coupait au trait d'union — insécable désormais ; la légende TTC sous le flux mois par mois | ✅ |
| `npm run verifier` vert (288 fichiers, 4 460 tests) ; cinq mutations, toutes tuées ; budgets inchangés (entrée 73,5 / 80 Ko, écran différé le plus lourd 39,3 / 40 Ko) | ✅ |
| Passe au lot 80 : l'Analyse en trois sections (planche au propriétaire d'abord) ; l'alerte de suite de numérotation pour les factures émises ailleurs (à préciser : le livre signale déjà trous et doublons) | → 80 |

### Lot 78 — Un chiffre, une règle (21/12)

Décision 38 et action 3 de l'audit du 19/12 : aligner les chiffres qui
divergent. Relevé d'abord sur le **texte des écrans rendus** (jeu d'essai au
15/12), pas sur le code : une divergence est soit une notion calculée deux
fois (on garde un calcul), soit deux notions sous un nom (on renomme, période
et HT/TTC écrits). `docs/GLOSSAIRE.md` porte les nouvelles notions.

| Ligne | État |
|---|---|
| **Par mois, sur les mois entiers** : l'Analyse divisait l'année par douze, décembre entamé compté entier (3 694 €), la Synthèse par onze mois entiers (4 049 €). `resultatParMoisEntier` passe dans `selecteurs.analyse` ; le héros et la jauge du CA cible le lisent : « soit 4 049 € par mois sur les 11 mois entiers (de janvier à novembre) ». Démonstration au 10/06 : 3 013 → 3 025 € (celui de la Synthèse) | ✅ testé ; la mutation (÷ mois de la période) tombe |
| **TJM moyen pondéré** : 540 € (moyenne simple des tarifs signés : jours sous les seuils, Trésorerie et Analyse) contre 484 € (pondéré par les jours au planning : CA cible). `tarifDuCompte` prend le pondéré (`tarifDesContrats`), la moyenne simple seulement sans planning, et la source le dit. Jeu d'essai : 7 → 8 jours ; démonstration : 83 → 82 jours | ✅ testé ; la mutation (pondéré ignoré) fait tomber trois tests |
| **L'impôt relié** : 9 665 € au dû, 10 265 € dans l'Analyse. Le détail du dû fait la soustraction : « 10 265 € sur ce qui est déjà entré […], moins 600 € d'acomptes déjà appelés » | ✅ testé sur le jeu d'essai |
| **Le projeté à la centaine** dans le tableau de la Synthèse (≈ 59 800 €, ≈ 48 500 €), comme au Pilote et dans l'Analyse | ✅ testé ; une mutation tombe |
| **La marge au 31/12 d'abord** à la Trésorerie : « Marge prévue au 31 décembre : 3 920 €, avec ce qui est émis et signé ; 11 120 € sur l'encaissé à ce jour » — le chiffre de l'Analyse | ✅ testé |
| **Les libellés qui disent leur règle** : « Attendu d'ici le 31 décembre » (7 200 €) à côté de « À encaisser » (9 000 € HT) ; « Capacité moyenne avant impôt » ; « Ton objectif, après impôt », « par mois après impôt » au lieu de « en net » | ✅ testé |
| **Après impôt en tête** (décision 39, réponse du propriétaire le 21/12) : le grand chiffre, le titre et le gras du rapport sont l'après-impôt (Pilote, Analyse — héros, encadré, duo —, Synthèse) ; le « par mois » le suit ; l'avant-impôt dessous, sans le vert ; la définition du héros nomme l'impôt. Tableaux et équations gardent l'ordre du calcul | ✅ testé ; la mutation (avant-impôt en tête) tombe |
| **Le volet du bénéfice sur les mois entiers** : il disait « 3 013 € par mois après impôt, sur 6 mois » (juin entamé compté) à côté des 3 025 € du héros ; il lit `resultatParMoisEntier` comme lui. Les autres divisions par mois de `src/ui` relues : des projetés (÷ 12, permis par le glossaire) ou des périodes closes | ✅ testé ; la mutation tombe |
| Reste : **le flux du mois** de la Trésorerie range sous « Dû · 20 945 € » de décembre les 20 731 € « à payer plus tard » (URSSAF, TVA, impôt jusqu'en septembre 2027) — le mot est juste depuis le lot 75, la somme de tête non ; la légende TTC des graphes de trésorerie ; l'Analyse en trois sections (planche d'abord) ; l'alerte de suite de numérotation ; le jeu de `verifier-confidentialite` sans planning (lot 77) | ◻ |

### Lot 77 — Les mots justes (21/12)

Décision 38. Des termes justes et comptables, un nom par notion, et pour
chaque chiffre ce qu'il compte : `docs/GLOSSAIRE.md` les tient, et
`verifier-confidentialite` refuse les mots retirés.

| Ligne | État |
|---|---|
| **Le bénéfice avant impôt, puis après** : `composition.beneficeAvantImpot` (encaissé − cotisations − CFP − CFE − dépenses) calculé une fois ; l'après-impôt en retire l'impôt affiché, au centime. « Ton année » au Pilote, le héros de l'Analyse et son projeté, la carte et le tableau des années de la Synthèse, le rapport PDF : l'avant-impôt d'abord, l'après-impôt dessous, en vert. L'intitulé ne bascule plus entre « avant » et « après » selon que l'impôt se calcule. Le repère HCSF de la Synthèse lit le même champ au lieu de refaire `benefice + impot` | ✅ testé ; huit mutations tombent (la CFE hors de l'avant-impôt, l'impôt oublié dans l'après-impôt, l'après-impôt en tête au héros, au Pilote, à la carte et au tableau de la Synthèse, au PDF ; le repère HCSF sur l'après-impôt) |
| **L'impôt sur le revenu à part des charges** : dans la barre de l'encaissé, juste après ce qui reste (les deux premiers segments font le bénéfice avant impôt) ; dans l'équation du bénéfice et la décomposition d'une journée (`DecompositionDeJournee.avantImpot`), après le sous-total « = Bénéfice avant impôt » | ✅ testé ; trois mutations tombent (l'impôt rangé parmi les charges dans la barre, dans une journée ; « Formation professionnelle » dans l'équation) |
| **Les mots** : « Trésorerie de sécurité » (réserve ; « sécurité » sur la ligne des courbes ; Réglages › « Trésorerie & versements », adresse inchangée), « Carnet de commandes », « CFP » (« URSSAF et CFP » au dû), « TVA due », « Impôt sur le revenu », « Pas ton revenu imposable » ; « Tu peux te verser » gardé. La règle des cinq mots (§ 8.7 de `AUDIT-PRODUIT-ET-INTERFACE`) dit « trésorerie de sécurité » | ✅ testé ; cinq mutations tombent (Réserve, TVA à reverser, Carnet signé, la ligne « réserve » des courbes, « 15 125 € » sans « après impôt ») |
| **La règle des dépenses dite** : le volet des dépenses de l'Analyse « À leur coût réel : le TTC payé, moins la TVA que tu récupères » ; le héros « tes dépenses à leur coût réel » ; Achats disait déjà « TTC » | ✅ testé |
| **Faux corrigé en passant** : « ◇ Estimé : un taux de 2026 n'est pas encore publié » s'écrivait sous un bénéfice sans parts fiscales, où aucun taux ne manque (le statut « hypothèse » couvre aussi l'impôt non calculé) : `BeneficeNet.tauxEstime` le distingue | ✅ testé ; deux mutations tombent (le statut relu à la place du drapeau, le drapeau confondu avec l'impôt non calculé) |
| **Les mots retirés gardés** : réserve, carnet signé, TVA à reverser, résultat net ajoutés à `MOTS_RETIRES` (« réservé », « préserve », « sous réserve » ne comptent pas) | ✅ vérificateur vert |
| **Une fuite, trouvée en relisant le texte des écrans sur le jeu d'essai** : la jauge du besoin (Analyse › CA cible et TJM plancher) écrivait encore « ton résultat net par mois », et le volet d'une journée « Le résultat net ne compte pas… ». Le vérificateur ne la voyait pas : son jeu n'a pas de planning, la carte s'y abstient. La jauge nomme le bénéfice, après ou avant impôt selon que l'impôt se calcule ; un test nommé le garde. **Trou du garde-fou à combler** : `verifier-confidentialite` ne balaie que ce que son jeu monte — lui donner un planning | ✅ testé ; une mutation tombe (« résultat net » remis) ; ◻ le jeu du vérificateur |
| Reste des décisions 38 et de l'audit : **aligner les chiffres qui divergent** (lot 78 — revenu mensuel 3 694 / 4 045 / 4 049 €, TJM 540 / 484 / 480 €, impôt 9 665 / 10 265 €, marge sous le plafond 11 120 / 3 920 €, « à encaisser » 9 000 / 7 200 €) ; la légende de chaque graphe de trésorerie dit TTC (lot 79) ; **l'Analyse en trois sections**, détail au clic, et le passage des parts d'un tout en anneau (règle E12 à revoir) — planche au propriétaire d'abord ; l'alerte de suite de numérotation pour les factures émises ailleurs | ◻ |
| `npm run verifier` vert (288 fichiers, 4 447 tests) ; dix-huit mutations, toutes tuées ; entrée 73,5 / 80 Ko, écran différé le plus lourd 39,3 / 40 Ko. Captures relues : héros, barre, volets du bénéfice et d'une journée de l'Analyse (bureau, 390 px), « Ton année » sur le jeu d'essai, Synthèse (bureau, 390 px — la table des années à quatre nombres par rangée), Réglages › Trésorerie & versements, la ligne « sécurité » des courbes. `capturer-app` : vues `activite-analyse-benefice` et `activite-analyse-journee` | ✅ |

### Lot 76 — Activité, ce qui sert (19/12)

Décision 37 : « dans activité tu peux retirer "congés" ça sert a rien je
peux les mettre en un clic au dessus. je te laisse remanier le reste ». Le
reste, d'après ce que l'audit du 19/12 relevait sur l'écran.

| Ligne | État |
|---|---|
| **La carte « Congés » est retirée**, avec la pose d'une plage (`Activite.conges.tsx`, `poserPlageDeConges`, `joursCongeables`, `joursContredits` et leurs tests : plus personne ne les appelait). Le pinceau « Congé » pose un jour d'un clic, une plage d'un glissé — week-ends, fériés et congés déjà posés sautés —, la semaine d'un raccourci ; le conflit d'un congé et d'une journée travaillée se tranche toujours sur la grille (décision 35). « + Nouveau › Congés » (`#/activite/conges`) met ce pinceau en main et descend au plan de charge | ✅ testé ; une mutation tombe (l'adresse sans le pinceau) |
| **La règle de l'occupation**, que la carte disait seule (« Un jour posé en congé sort du dénominateur… »), passe dans la bulle du « Mois en chiffres » | ✅ testé ; une mutation tombe |
| **Une bulle pour la grille et son pinceau** (« six i sur la seule vue semaine ») : « Comment lire et remplir la grille » contient, mot pour mot, le mode d'emploi du pinceau, dont la bulle est retirée. Le plan de charge passe de cinq bulles à trois | ✅ testé ; une mutation tombe (le mode d'emploi amputé) |
| **« Le mois en chiffres » ne redit plus les jours** (« 15,5 j · 86 % s'affiche deux fois ») : le repère de l'en-tête les porte, faits compris ; le panneau garde le CA du mois, l'occupation et son dénominateur, les fériés, les congés de l'année, les clients, le lieu | ✅ testé ; une mutation tombe |
| **Le week-end sans travail se resserre** au bureau, à une demi-colonne (« deux colonnes sur sept pour afficher libre ») ; une astreinte lui rend sa largeur ; au téléphone, la liste garde une ligne par jour | ✅ testé ; deux mutations tombent |
| **Missions : « Sans date de fin » une seule fois** (« en grand chiffre sur deux tuiles sur trois ») : quand aucune mission signée n'a de fin, le carnet compte ses missions (« 2 missions ») et la fin de visibilité dit « Sans date de fin » ; « Une mission signée n'a pas de date de fin » au lieu de « pas de fin fixée » | ✅ testé ; une mutation tombe |
| Reste de l'audit sur Activité : la frise des douze mois qui tire une barre jusqu'à la fin du contrat quand les jours signés tombent à zéro avant (deux lectures vraies — la durée signée, le planning — à distinguer dans le dessin) ; « Mois à documenter » qui ne dit pas les comptes rendus envoyés ou signés (un fait à enregistrer, donc un cran de schéma) | ⬜ à trancher |
| `npm run verifier` vert (288 fichiers, 4 439 tests : ceux de la plage retirée en moins) ; sept mutations, toutes tuées ; entrée 73,5 / 80 Ko, Activité 39,22 / 40 Ko — le mode d'emploi du pinceau, entré dans le morceau de l'écran, a pris la place libérée ; captures relues : plan de charge au bureau et à 390 px, Missions | ✅ |

### Lot 75 — Le texte qui oriente (19/12)

Décision 36. L'action 10 du plan de l'audit (micro-texte : vocabulaire de la
table, sous-titres qui orientent) et la fin de l'action 13 (la semaine en
liste au téléphone). D'abord le faux : un nombre de jours « travaillés » qui
comptait des journées à venir.

| Ligne | État |
|---|---|
| **« Au planning, dont … faits »** : le repère du plan de charge disait « 19,5 j travaillés » le 10 juin, journées à venir comprises (l'audit l'a vu le 15 décembre : « 15,5 j travaillés », dont 9 faits). Le mois en cours dit « 19,5 j au planning, dont 6,5 faits » — la règle des « faits » de « Ton année », jusqu'à aujourd'hui compris (`joursDuMoisJusquA`) ; un mois passé « travaillés », un mois à venir « au planning ». Le mois en chiffres dit « Jours au planning », ou « Équivalent-jours » quand le nombre vient des factures ; les totaux de la grille « Au planning cette semaine » et « Au planning ce mois » | ✅ testé ; cinq mutations tombent (faits comptés sur tout le mois ; mois passé « au planning » ; panneau « travaillés » ; totaux de la semaine et du mois) |
| **La semaine en liste, au téléphone** (⑧) : dans Activité, sept colonnes de 42 px coupaient chaque nom (« Stu… Lu… ») ; une ligne par jour — la date, puis le matin et l'après-midi côte à côte, le nom entier ; même ordre, même clavier, la grille seule tourne. Au Pilote, « Cette semaine » : une ligne par jour avec sa date — que le téléphone taisait — et le lieu, comme au bureau ; aujourd'hui marqué d'un trait | ✅ 390 px relu ; une mutation tombe (le Pilote sans liste) ; la grille d'Activité, de la feuille de style seule, se vérifie aux captures |
| **« Sans date de fin »** au lieu de « sans fin fixée » partout (carnet, Missions, « Ton année », Synthèse, rapport) ; « Couvert, sans date de fin. » | ✅ testé ; une mutation tombe. **Écart à l'audit** : « Mission en cours, sans date de fin » était faux pour une mission signée qui n'a pas commencé |
| **« À payer plus tard, sur tes encaissements · pas encore appelé »** au lieu de « Charges sur encaissements · non appelé » (le flux du mois, Trésorerie) | ✅ testé ; une mutation tombe. **Écart à l'audit** : « URSSAF, TVA, impôt » en dur mentait selon le cas — pas de TVA en franchise, la CFE au douzième y entre |
| **« Résultat net après impôt »** au lieu de « Il te reste, tout payé » (carte et tableau sur deux ans de la Synthèse) : le nom de « Ton année » pour les mêmes 18 077 € (lot 70, P2) | ✅ testé ; une mutation tombe |
| **« Tu peux te verser · 3,3 mois de ton besoin »** au lieu de « De quoi tenir, à ton besoin » (Synthèse, « Ta solidité ») | ✅ testé ; une mutation tombe. **Écart à l'audit** : « Réserve : 1,9 mois de besoin » nommait faux la base — la réserve est un autre montant ; le compte part de ce que tu peux te verser |
| **« Payer la TVA moi-même »** : le geste (bouton de la ligne, panneau, lien des pièces du dossier de TVA, phrase d'« À faire ») au lieu de « TVA à ta charge », qui nommait un montant. Le montant garde son nom : « dont TVA à ta charge », « Défaire la TVA à ta charge » | ✅ testé ; une mutation tombe |
| **Sous-titre du plan de charge** : « Où tu travailles, jour par jour : tes comptes rendus et tes factures en partent. » au lieu de la règle de l'occupation, qui reste dans la bulle des Congés et sous la jauge (D7) | ✅ testé ; une mutation tombe |
| Reste de l'action 10 : le sous-titre d'Achats (« Une dépense sans pièce ne récupère pas sa TVA… » : sa règle n'est écrite nulle part ailleurs sur l'écran — la déplacer demande une place) ; les lignes d'« À faire » en une ligne avec « Pourquoi ? » ; la forme (chasse fixe, capitales espacées, aide en orange, cinq formes d'état) | ⬜ lots suivants ; la forme est à trancher par le propriétaire |
| `capturer-app` : la vue `factures-tva-a-charge` ouvre « Payer la TVA moi-même » | ✅ |
| `npm run verifier` vert (288 fichiers, 4 456 tests) ; douze mutations, toutes tuées ; entrée 73,5 / 80 Ko ; Activité, l'écran différé le plus lourd, 38,6 → 39,22 / 40 Ko — **à 0,8 Ko de son budget** : le prochain lot qui l'alourdit devra d'abord y faire de la place ; captures relues : plan de charge au bureau et à 390 px, Pilote à 390 px, Synthèse, Trésorerie, « Payer la TVA moi-même » | ✅ |

### Lot 74 — Le Pilote par questions (19/12)

Décision 36. Les actions 7 et 8 du plan de l'audit, et la part « Pilote » de
l'action 13 : une page qui répond, dans l'ordre, à que dois-je faire,
combien puis-je me verser, vais-je tenir, où en est le mois. Codé d'après la
« Maquette du Pilote » de l'audit ; à soumettre sur captures.

| Ligne | État |
|---|---|
| **« À faire » en tête**, à gauche au bureau, d'abord au téléphone (⑧ : le titre était à 1 253 px du haut, au troisième écran du téléphone). La plus urgente d'abord — retards, puis ce qui est à faire, puis l'information ; l'encours en retard va avec les retards, le passage à la TVA prévu avec ce qui est à faire ; à gravité égale, l'ordre des sujets est gardé. Trois lignes en vue, les autres repliées sous « N autres décisions » et comptées par le compteur et la salutation : rien n'est coupé (D7). Le lien « Échéances » mène aux Obligations | ✅ testé ; trois mutations tombent (ordre inversé ; tri instable ; repli retiré) |
| **La case « À déclarer, à payer » retirée** (⑨) : elle redisait l'URSSAF et la CFE d'« À faire ». Ce qui vient sans rien demander encore est dans Obligations, à un lien | ✅ testé |
| **« Te verser, ce mois-ci »**, à droite d'« À faire » : le tenable en chiffre héros, lien vers la Trésorerie (①②③ : trois chiffres pour une décision, le héros était un montant qu'on ne peut pas prendre) ; « tenable chaque mois, jusqu'en … — c'est ce mois-là qui limite » ; « Tu peux te verser jusqu'à … ce mois-ci, en gardant ta réserve de … » ; le solde daté, « d'après ton relevé du … et ce que tu as noté depuis » — il n'est pas le solde du relevé, `soldeDerive` y ajoute les faits notés depuis —, « à mettre à jour » au-delà de sept jours (⑥) ; « Verser sur mon compte » cerné, au second rang (④) | ✅ testé ; six mutations tombent (nom du tenable retiré ; plafond sans son nom ; solde sans sa date ; borne des sept jours portée à 30, à 8, à 6) |
| **« Ce que contient ton solde », replié** : la barre, puis la descente du solde une ligne par montant, chaque teinte nommée (⑤ : la légende redisait tout en grille), et « Le détail, ligne à ligne ». Replié, pas retiré (D7) : le titre dit ce que montre le repli, et non « d'où vient ce chiffre », qui sous le tenable se lisait 1 927 € quand le repli explique les 7 527 € du plafond | ✅ testé |
| **Clôture du mois, du 25 au 5** (action 8) : « Clôturer <mois> » sous la courbe à douze mois — le mois en cours du 25 à la fin du mois, le mois précédent du 1ᵉʳ au 5, rien le reste du temps ; « N étapes sur 4 », quatre segments, Journées, Comptes rendus, Factures, Déclaration avec leurs signes et leurs mots pour le lecteur d'écran. « Ouvrir » mène à `#/activite/cloture-AAAA-MM` : le mois se pose, puis l'adresse redevient celle de l'onglet, comme pour le planning | ✅ testé ; trois mutations tombent (le 1ᵉʳ au 5 sur le mois en cours ; l'adresse qui ne pose plus le mois ; l'adresse qui n'ouvre plus l'étape) |
| **« Ton année » sur toute la largeur**, en deux moitiés : les quatre montants et l'an passé à gauche, l'occupation et la capacité à droite | ✅ bureau, 390 px, Nuit, jeu d'essai relus |
| **Écart 1 à la maquette de l'audit — les noms du lot 70 tenus.** La maquette écrivait « Ce mois-ci, tu peux te verser 3 667 € (jusqu'à 5 750 €) » : le même verbe pour le flux et pour le versable, ce que le lot 70 (P2) avait retiré. Le titre de la carte est « Te verser, ce mois-ci » ; le tenable s'appelle « tenable chaque mois », « Tu peux te verser » reste le nom du versable, comme à la Trésorerie (« Du solde à ce que tu peux te verser ») | ✅ testé (le verbe ne s'attache qu'au plafond, hors du repli) |
| **Écart 2 — « Ton année » gardée entière.** L'audit la réduisait à une ligne (⑪). Le propriétaire a demandé le 13/12 le résultat net après impôt et la progression sur N−1 au Pilote, et la planche `indicateurs.html`, validée le 14/12, les dessine : sa demande prévaut sur la proposition de l'audit | à confirmer par le propriétaire |
| Téléphone (action 13) : « À faire » en tête, les gestes juste dessous, puis « Te verser, ce mois-ci » | ✅ 390 px relu |
| Reste de l'action 13 : la semaine en liste au téléphone (ses cinq colonnes y coupent les noms : « Studi… ») | ⬜ lot suivant |
| Paquet d'entrée : le tenable et le bouton « Verser » arrivent à la demande avec la projection ; `ChiffreTenable` passe dans le morceau différé des cases | ✅ entrée 72,59 → 75,33 kB (73,57 / 80 Ko), écran différé le plus lourd 38,6 / 40 Ko, premier rendu 285,3 / 300 Ko |
| `npm run verifier` vert (288 fichiers, 4 451 tests) ; douze mutations, toutes tuées ; captures relues : bureau et 390 px en Calme, Nuit, jeu d'essai au 15 décembre, clôture mise en scène au 26 juin | ✅ |
| Contrôles : `verifier-migration-bout-en-bout` ouvre les replis avant de lire la page ; `capturer-app` : option `deplier`, vues `pilote-detail`, `pilote-composition` (depuis le repli), `pilote-cloture` (mise en scène au 26 juin). `pilote-encaissements` se prend sans rechargement : à 390 px elle n'était jamais prise, déjà au lot 73 — le panneau ouvert, l'adresse redevient `#/pilote`, et recharger celle-là le refermait. Sondé dans Chromium : le panneau s'ouvre bien au téléphone, le défaut était celui du script | ✅ |

### Lot 73 — L'irréversible et le faux de l'audit (19/12)

Décision 36. Les actions 1, 2, 4, 9, 10 (en partie) et 11 (en partie) du
plan de l'audit : ce qui produit un document faux ou un chiffre faux.

| Ligne | État |
|---|---|
| **L'avoir a son numéro** : celui que FREEL émet prend le numéro suivant de la suite et la date du jour ; il occupe ce numéro (la facture suivante ne le reprend pas, un doublon avec lui se signale) ; « Revoir l'avoir » au facturier, le message d'annulation dit son numéro ; il se réédite en « Facture d'avoir » qui renvoie à la facture annulée — lignes au signe opposé, ni échéance, ni IBAN, ni pénalités, régime de TVA de la facture annulée ; le dossier de TVA le nomme « Avoir X sur Y ». Une facture d'un autre logiciel s'annule là-bas : FREEL n'y inscrit qu'un renvoi. Les avoirs d'avant, qui recopiaient le numéro, restent tels quels : renuméroter une pièce partie serait pire | ✅ testé ; cinq mutations tombent (numéro recopié ; suite qui écarte les avoirs ; pénalités sur l'avoir ; régime de TVA du mois de l'avoir ; « revoir » sous un numéro recopié) |
| **Émission électronique au 01/09/2027** aux obligations (service-public.gouv.fr, A18953, relu le 19/12), annoncée six mois avant, éteinte par un fait : le jour où les factures partent par la plateforme (Réglages › Facturation, schéma 38, `plateformeAgreee.emetDepuis`). Retoucher le nom de la plateforme perdait ce jour : corrigé avant d'exister | ✅ testé ; deux mutations tombent |
| « Aujourd'hui » et « Demain » au lieu de « Dans 0 jour » et « Dans 1 jour » | ✅ testé |
| **Capacité en jours** : « Capacité 2026 · 227 jours » au lieu d'« Objectif » (ouvrés moins repos : un plafond, pas un but). « À trouver » ne dépasse plus les jours ouvrés libres qui restent ; la part passée sans être travaillée, au-delà du repos du réglage, sort en « Hors d'atteinte ». En décembre, la capacité regarde l'année suivante et son signé | ✅ testé ; deux mutations tombent (plus de borne ; repos compté deux fois). **Mot à valider par le propriétaire** : la planche `indicateurs.html` (validée le 14/12) disait « Objectif » |
| **TVA franchie** : la Trésorerie retire l'anneau d'un seuil de TVA dépassé (la phrase « Redevable de la TVA depuis le … » le remplace) ; la Synthèse écrit « TVA · due depuis le 26 juin 2026 » au lieu d'une jauge à 193 %. Un anneau franchi reste si aucune phrase ne le remplace | ✅ testé |
| **Simulateur d'impôt** : il lit le foyer de Réglages › Impôt par la règle du comparateur (`impotDeLActiviteAuBareme`, extraite). Au jeu d'essai, elle disait 7 455 € sous les 9 859 € du comparateur, pour le même chiffre d'affaires ; elle dit 9 859 €, avec « Ton foyer : 2 parts · 31 000 € d'autres revenus ». Sans parts : une personne seule, dit et relié aux Réglages ; le détail par tranche ne s'offre que dans ce cas | ✅ testé ; une mutation tombe |
| Reste de l'action 11 (un seul graphe à la Trésorerie) et de l'action 10 (sous-titres, vocabulaire) | ⬜ lots suivants |
| À rouvrir avec le lot 47 : après le 01/09/2027, l'écran Facture dit qu'un PDF ne vaut plus facture envers une entreprise française | ⬜ |
| Vu aux captures, d'avant le lot : la démonstration numérote son brouillon (2026-009, `renumeroter` de `demonstration.recalage.ts`, contre la règle du lot 29) ; Réglages › Facturation y lit « Ta prochaine facture portera 2026-010, après 2026-008 » | ⬜ faux, à trancher : retirer le numéro du brouillon touche sept fichiers de tests |

### Lot 72 — La version banque de la Synthèse (19/12)

Demande du propriétaire (décision 35), d'après l'audit du 19/12 : imprimée,
la Synthèse était anonyme, montrait « 1 en retard » et un carnet signé à 0 €,
et son repère de mensualité (≈ 1 382 € au jeu d'essai) dépassait d'un tiers ce
qu'une banque calcule sur les revenus imposables (≈ 1 033 €).

| Ligne | État |
|---|---|
| Sélecteur `selecteurs.synthese.banque` : identité (SIREN tiré d'un SIRET complet, rien d'autre), années (CA HT, revenu imposable au barème, projection), revenu retenu (moyenne des revenus imposables annuels — « années closes » publié, « avec l'année en cours » hypothèse), capacité d'emprunt (annuité constante, sans taux : pas de montant), missions au tarif du jour, planning des douze mois, clients, comptes, jalons | ✅ testé ; trois mutations tombent (moyenne par mois au lieu de par année ; planning lu sur le carnet signé ; « dont » rétabli) |
| `dureeMaxHcsf` : la durée de 25 ans, même décision, même statut (hypothèse) | ✅ testé |
| Écran `#/synthese/banque` : feuille impersonnelle (aucun tutoiement, aucun mot de l'outil, aucune déclaration montrée, aucun losange sur un chiffre réel), panneau « Avant de l'envoyer » jamais imprimé, impression sur une page A4 nommée | ✅ bureau, 390 px, Nuit, PDF d'une page relus |
| Synthèse : bouton « Version banque » ; « sur les mois entiers, … » au lieu de « dont … » | ✅ testé |
| Contrôles : version banque ajoutée à `verifier-responsive`, `verifier-graphes`, `verifier-accessibilite`, `verifier-confidentialite`, `verifier-vitesse` et `capturer-app` | ✅ |
| **À soumettre au propriétaire** : l'écran, sans planche dans `design/direction/` | ⬜ |
| Plus tard, si le propriétaire le veut : noter la banque destinataire et la date d'édition (un fait, donc un cran de schéma) ; cocher les pièces jointes réunies | ⬜ |

### Lot 71 — Les restes (tri du 13/12)

#### Lot 70 — plan d'implémentation (14/12, « OK implémente tout ce qu'on s'est dit »)

Le propriétaire a validé le 14/12 les deux planches (`indicateurs.html`, `synthese.html`) et les corrections des graphiques : « OK implémente tout ce qu'on s'est dit ». Cela vaut **oui à toutes les questions** des deux planches et de la carte « Rémunération », telles que dessinées. Ne pas les reposer.

**Suite immédiate** : avis critique de l'expert métier sur T1 à T4, demandé par le propriétaire ; puis **T0**, qui libère de la place dans le paquet d'entrée (79,84 / 80 Ko) en rendant un module chargé à la demande, sans jamais relever le budget. Quatre tranches, dans l'ordre ; une tranche est commitée et poussée avant la suivante :

**Avis critique de l'expert métier (14/12) : GO avec réserves.** À intégrer, dans cet ordre de valeur :

1. **Faux d'avant le lot, à prouver par un test puis à corriger AVANT T1 (conseiller d'abord).** Le planning du mois compte deux fois une facture déjà émise ce mois-là. `encaissementsAttendusDetailles` (`selecteurs.pipeline.ts:146-172`) additionne la facture et le `montantRetenu` du même mois. Cela gonfle la projection, la provision d'impôt et le tenable.
2. **T1 : ne pas modifier `sorties` en place.** Le rapport (`selecteurs.rapport.ts:53-61`), le tableau et « Net du mois » en ont besoin. Ajouter un champ « charges de l'activité », que `GrapheFlux` lit seul.
   - Les mois PASSÉS sortent aussi le versé des barres (`moisConstate`, `selecteurs.tresorerie.ts:226`).
   - Les sorties `autre` restent des charges ; les sorties `impot` vont dans « impôt ».
   - Une phrase et le détail montrent « versé à toi », pour que la courbe du disponible se réconcilie avec les barres.
   - La légende est à réécrire.
3. **Dépenses du mois en cours : double compte.** La moyenne entière s'ajoute à ce qui est déjà payé ce mois-ci. Dans le graphe, l'attendu vaut max(0, moyenne − déjà payé). Corriger aussi `projeterDisponible` change le tenable : conseiller d'abord.
   - **T1 ✅ FAIT (b1e4b61).** `chargesActivite` (sans `pourToi`), `arrive` et `attendu` sur `MoisDeTresorerie` ; plein / hachuré ; détail Arrivé / Attendu, « Versé à toi », « en retard ». `sorties`, disponible et tenable inchangés, figés par `selecteurs.tresorerie.flux.test.ts`.
   - **T1 bis ✅.** Le conseiller a validé la correction : une source unique pour le reste attendu des dépenses du mois courant, lue par `projeterDisponible` ET `moisPrevus` ; `sorties` du mois courant = arrivé + reste attendu. **Le tenable de la démonstration baisse moins** (l'écart vaut le déjà payé du mois, plafonné à la moyenne) : les gels se réécrivent délibérément. Démonstration au 10/06 : tenable 1 921 → **1 927 €**, point bas 2 471 → 2 474 €, disponible sans versement +75 € chaque mois ; au 14/12, rien ne bouge (décembre n'a rien payé). Analyse au 14/12 : dépenses à venir 0 → 99 €. Une seule règle, `depensesRestantesDuMois` (`projectionSolde.ts`). `entrees` et `sorties` du mois courant = arrivé + attendu.
   - ~~Reste, même famille : « pour toi » compté deux fois au mois 0~~ → corrigé par T5 (option B).
   - Non bloquant, « laid », d'avant le lot : `--c-impot` et `--c-cfe` se confondent dans le thème calme (ΔE 14,8 < 15). À voir au contrôle visuel : la pastille hachurée de 4 px des mois futurs (75 € de dépenses moyennes) et la vue Année de l'Analyse.
4. **T2 : ne rien deviner du libellé** (règle de sécurité 2).
   - **T2 ✅ (code ; dessin à soumettre au propriétaire, pas de maquette pour le détail).** Toucher un mois vécu ouvre « Versements de <mois> » (module à la demande) : versements comptés avec leur origine, « Ajouter un versement » si aucun relevé ne couvre le mois, débits non tranchés avec deux gestes jamais précochés, garde de doublon ±5 jours (`remplacerSaisieParLeReleve`, une écriture). Moyennes sous le graphe (démonstration au 10/06 : capacité 3 028 € sur 5 mois terminés, versé 2 300 € sur 3 mois connus). Neuf mutations. Restent : « pour toi » compté deux fois au mois 0 ; ◇ sur la moyenne quand un taux est `hypothese` ; « 0 € versés » au lieu d'« inconnu » pour un mois sans relevé ni saisie (d'avant le lot).
   - Lister tous les débits non rapprochés du mois, un geste par ligne, jamais précoché. Ceux qui ont le montant d'une échéance ou d'une dépense ouverte passent en dernier.
   - Proposer aussi « Mis de côté pour l'impôt ».
   - **Garde contre le double comptage** d'une saisie manuelle et d'une ligne du relevé (`remunerationDuMois` et `soldeDerive` additionnent les deux) : « Ajouter un versement » ne s'offre que si aucun relevé ne couvre le mois. Un débit marqué alors qu'une saisie de même montant existe à ±5 jours propose de la remplacer.
   - Les moyennes excluent les mois refusés, projetés et le mois en cours. Le versé moyen se divise par les seuls mois connus.
   - **T3 ✅ (code).** Page `#/synthese`, chargée à la demande, imprimable (`window.print()`), lien « Synthèse de l'année » au Pilote. Sélecteur `selecteurs.synthese.ts`, qui n'assemble que des sélecteurs existants, plus six règles testées : mois entiers, ◇, N−1, HCSF avant impôt, déclarations, prochaine déclaration. Barème `hcsf.ts` en `hypothese` (`verifieLe: null`, décision D-HCSF-2021-7 non relue : page anti-robot). Démonstration au 10/06 : 22 720 € HT faits, ≈ 42 090 € prévus, 18 077 € restants (3 025 €/mois sur 5 mois entiers), repère HCSF ≈ 899 € (la planche disait 950 €, calculés après impôt). Sept mutations. Facturier à 39,02 / 40 Ko : plus de marge.
   - **Écarts à la planche** : pas d'entrée au menu (le rail garde ses huit entrées, décision 1) ; pas de barres pour les mois à venir (aucun sélecteur de bénéfice mensuel projeté) ; un seul bouton d'impression ; « De quoi tenir » au lieu de « Réserve » ; « Déclarations à jour » se tait aussi pour des étapes futures sans date — à restreindre aux étapes échues (T4) ; captures nuit, clair et sombre du Pilote à refaire.
5. **T3 : il n'y a pas d'entrée « Rapport » dans le menu.** Le rapport est un bouton « Rapport PDF » de l'Analyse, qui choisit n'importe quelle période passée.
   - **Le garder.** La Synthèse est une page de plus, à date.
   - Les sélecteurs existent pour chaque ligne : `rapportDeSynthese`, `poidsParClientEntre`, `delaiMedian`, `etatDuCarnet`, `comparaisonAnPasse`, `beneficeNetEntre` et `beneficeNetProjete`, `seuilsDeLAnnee`, `obligationsEntre`, `encoursParAnciennete`, `etatPilote` et `etatProjection`.
   - Le CA HT ne se lit pas aux flux, qui sont TTC.
   - Diviser par des mois entiers.
   - Le résultat d'un mois au barème porte ◇.
   - Retirer « tes attestations les confirment ».
   - « Déclarations à jour » se tait si un dossier s'abstient.
6. **HCSF 35 %.** La règle vise le crédit **immobilier des ménages**, sur les revenus AVANT impôt du foyer, toutes mensualités comprises. Elle ne vaut pas pour un prêt professionnel, et l'appliquer à un résultat après impôt est faux.
   - Formulation : « Repère pour un crédit immobilier personnel : 35 % des revenus nets avant impôt du foyer, toutes mensualités et assurance comprises (HCSF). La banque retient tes avis d'imposition. »
   - Le taux vit dans un barème daté et sourcé, sinon `hypothese`. Sinon, ne rien afficher.
7. **T4 : renommer au cas par cas, jamais au `sed`.**
   - **T4 ✅ (en partie).** Case « Ton année » au Pilote, chargée à la demande. « À faire » porte l'encours HT et la TVA prévue. L'occupation dit sa période. Jargon expliqué : CA3, DES, autoliquidée. Dix renommages, chacun décidé au cas par cas. « Déclarations à jour » ne se tait plus que pour une étape échue. Restent :
     - ~~le point 8~~ → T5 ✅ ;
     - P6, le TJM de l'objectif, qui n'a pas de sélecteur ;
     - « Disponible aujourd'hui », écarté parce qu'il collerait le même nom au héros du Pilote ;
     - ~~le retard compté deux fois dans « À faire »~~ → T5 ✅ ;
     - un vide d'environ 250 px sous la case douze mois à 1440 ;
     - ~~« TVA autoliquidée » sans explication dans `DetailDette.tsx`~~ → T5 ✅. « Bénéfice » reste là où il désigne l'imposable, et « en attente » est aussi un statut de facture.
   - La planche se contredit : « héros inchangé » d'un côté, « Disponible aujourd'hui » de l'autre. Garder le héros tel quel et renommer ailleurs.
   - Pour la progression N−1 : pas de pourcentage si `anPasse.debutActivite` n'est pas nul, et un refus sous douze mois d'activité.
   - Retirer l'exemple « + 12 % » des captures.

**Point 1 — ✅ FAIT le 14/12 (soir).**
- **T0.** La provision d'impôt et `etatPilote` sont chargés à la demande. Ils vivent dans `selecteurs.pilote.ts`, lu par `useEtatPilote`, et ne sont jamais réexportés depuis `selecteurs.ts`. Entrée 79,84 → **66,68 Ko**. Pendant le calcul, le héros dit « Calcul en cours… », sans montant (test et mutation).
- **Cycle cassé.** `facturesSuivies` et `suivreAu` vivent dans `selecteurs.suivi.ts`.
- **Double compte corrigé.** Par `couvertParLesFactures`, qui suit la même règle de couverture que le brouillon. Test `selecteurs.pipeline.couverture.test.ts`, 4 cas, 3 mutations tuées.
- **Démonstration.** 2026-008 est rattachée à mai, et aucun chiffre figé ne bouge.
- **À surveiller.**
  - L'écran différé le plus lourd est à 38,98 / 40 Ko.
  - La capture du Pilote doit attendre la fin du calcul.

Historique de ce point, avant la correction : Le double compte est **prouvé** : une facture de 9 500 € qui couvre un mois planifié à 11 000 € donnait 20 500 € attendus. Le test (3 cas) et le correctif sont mis de côté, **hors dépôt**, dans le dossier temporaire de la session. Ils sont perdus si la session s'arrête : les refaire d'après cette description.
- **Pourquoi rien n'est livré.** `selecteurs.pipeline` est dans le paquet d'entrée (provision d'impôt de `etatPilote`), et la règle de couverture (`brouillonsDeFacture`) pèse environ 8 Ko. L'entrée passerait à 87,86 Ko. **T0 doit donc libérer environ 8 Ko d'abord**, sans relever le budget : rendre la provision d'impôt du Pilote chargée à la demande, ou une autre extraction.
- **La dépendance circulaire.** `brouillon` importe `facturesSuivies` du pipeline. Sortir `facturesSuivies` et `suivreAu` dans un petit module partagé.
- **Le correctif.** Par mois, retirer du `montantRetenu` du planning ce que couvrent les brouillons déjà émis, par mission et client opérationnel, jamais sous zéro. La TVA du planning suit le même reste.
- **Effets sur la démonstration** : tenable 1 921 → 1 535 €/mois ; juillet 11 650 → 6 190 € ; jours sous le plafond 83 → 94 ; la franchise de TVA n'est plus atteinte en août. Cela tient à un seul fait : la facture 2026-008 (Studio Lumen, émise le 4/6, sans `moisFacture`) couvre juin. *(Périmé : la facture a été rattachée à mai par 4c0ec95 ; le tenable est resté 1 921, puis 1 927 avec T1 bis.)*
- **Tranché par le propriétaire (14/12) :**
  - (a) **La facture remplace le planning du mois, en entier.** Mot pour mot : « Elle remplace car on avait une prévision initiale sur le mois et la facture ancre la facturation qui sera effective quelques mois plus tard, donc devient la réalité attendue. » La règle actuelle de couverture reste telle quelle.
  - (b) **Rattacher à mai la facture 2026-008 de la démonstration** (« si c'est la facture qui est encaissée en mai, oui, faut la rattacher à mai »). Précision : elle n'est pas encaissée, elle est émise le 4 juin. Mais elle porte le travail de mai, dont le brouillon (5 720 €) n'est couvert par rien. Poser `moisFacture: '2026-05'` dans `public/jeu-de-demonstration.json`, puis recalculer à la main et commenter chaque chiffre figé qui bouge.
- **Ordre de reprise :**
  1. T0 : libérer environ 8 Ko d'entrée (provision d'impôt du Pilote chargée à la demande, ou autre extraction mesurée) ;
  2. sortir `facturesSuivies` et `suivreAu` du pipeline ;
  3. refaire le test (3 cas) et le correctif décrits ci-dessus ;
  4. corriger la démonstration (b) ;
  5. ensuite T1 à T4.

- **T1, graphiques des flux.** `moisPrevus` et `GrapheFlux`, communs à l'Analyse et à la Trésorerie :
  - les sorties sans « pour toi » ;
  - le réel en plein, le prévu en hachuré, le mois en cours en deux parts ;
  - le détail du mois sépare « arrivé » et « attendu ».
- **T2, carte « Rémunération ».**
  - Toucher un mois ouvre son détail : les versements comptés, « Ajouter un versement » (mouvement du compte `versementASoi`), et les débits non rapprochés du relevé de ce mois, chacun avec « C'est un versement à moi » (`sansContrepartie = remuneration`).
  - Une ligne de moyenne de la capacité des mois réels, et le versé moyen.
- **T3, page Synthèse.**
  - Route `#/synthese`, une page imprimable.
  - Elle remplace le rapport dans le menu, et un lien en tête du Pilote y mène.
  - Ses chiffres viennent des sélecteurs existants, sans aucun second calcul. Les nouveaux sont la part des clients, les périodes sur deux ans, la moyenne, le mois le plus bas et le repère des 35 % (HCSF, cité).
- **T4, Pilote et noms.**
  - Case « Ton année » au Pilote (P1), chargée à la demande.
  - « À faire » : l'encours et le seuil de TVA prévu (P4, P5).
  - L'occupation dit sa période (P7) ; un nom par notion et « HT » (P2, P3) ; le TJM pour l'objectif (P6) ; les sigles expliqués (P8).

#### Lot 70 — demandes et décisions du propriétaire, 14/12 après-midi

- **« Ce qui est entré et sorti » (Analyse) et « Ce qui entre et ce qui sort » (Trésorerie)** passent par le même calcul (`tresorerieDeLAnnee` / `moisPrevus`, `GrapheFlux`). Constat du propriétaire, mot pour mot : « décembre aucun sens », « il ne note pas ce qui est attendu et ce qui est réellement arrivé », « le "pour toi" n'a aucun sens comme valeur à soustraire », « des énormes dépenses tous les mois ». Correction proposée, **validée par son « OK go »** :
  - les sorties ne portent que les charges de l'activité (URSSAF, impôt, TVA, CFE, dépenses), jamais « pour toi » ni le versement tenable ;
  - le réel en plein, le prévu en hachuré ; le mois en cours porte les deux ;
  - le détail du mois sépare « arrivé » et « attendu ».
- **« Rémunération : capacité et versé »**, demandé : toucher un mois ouvre son détail, avec les versements comptés, « Ajouter un versement », et les virements du relevé de ce mois qui ressemblent à un versement, chacun avec « C'est un versement à moi ». Ajouter aussi une ligne de **moyenne** de la capacité, et le versé moyen. Aujourd'hui, un versement se dit par le relevé (« Rémunération que je me suis versée ») ou par Trésorerie › « Mouvements du compte » (« Versement à moi »).
- **Page « Synthèse »**, validée (« OK go, il faut réorganiser un peu tout et rendre l'info facilement accessible et compréhensible »). C'est la page qu'on montre à un banquier, et celle des questions de tous les jours : CA HT fait à ce jour, CA HT prévu sur l'année, ce qui reste tout payé, quelle déclaration et de quel montant. Elle tient en une page imprimable et exportable, à un clic du Pilote, et remplace le rapport de synthèse en gardant sa partie déclaration. Ses lignes :
  - CA HT des années complètes N−1 et N−2 ;
  - CA HT cumulé à date et projeté au 31/12, avec les cumuls N et N−1 superposés ;
  - CA mensuel sur 12 à 24 mois ;
  - part du premier client et des trois premiers ;
  - carnet signé et mois de visibilité ;
  - résultat net après impôt, à date, projeté et par mois ;
  - revenu net mensuel et trésorerie en mois de charges ;
  - encours, retards et délai de paiement ;
  - seuils et déclarations à jour, dont la prochaine déclaration et son montant.
  **Planche d'abord**, avant tout code.

**Décisions du propriétaire (18/12, « Ok » à toutes les recommandations)** :
- le détail du mois de la carte Rémunération et la ligne des moyennes sont validés tels que dessinés ;
- la Synthèse n'a pas d'entrée au menu, le lien du Pilote suffit ;
- pas de « Disponible aujourd'hui » : « Disponible » (avant réserve) et « Tu peux te verser » (versable) gardent leur nom ;
- le repère HCSF reste `hypothese` tant que le texte n'est pas relu ;
- le séparateur des milliers devient l'espace insécable U+00A0, visible en gras ; ✅ fait, avec une source unique, `domain/nombres.ts` (`nombreFr`). Ils produisent encore U+202F, sans gravité : les lettres de `relance.ts`, les graduations des axes, `enMilliers`, `DocumentFacture` et `formaterJours`. À aligner au prochain passage « laid » ;
- « Au planning » remplace « Réalisé » dans la rentabilité par mission ;
- un brouillon sans mois bloque l'émission en un clic pour son payeur.

#### État de reprise du lot 70 (15/12)

PR #420, en brouillon, branche `-lot70`. La session est la dernière de la lignée (8/8). Si elle s'arrête, le propriétaire relance à la main avec `docs/PROMPT-REPRISE.md`.

- **Poussé, CI vert** :
  - T0 : `selecteurs.pilote` extrait, et le planning ne compte plus deux fois une facture du mois ;
  - T1 : graphes de flux ;
  - T1 bis : dépenses du mois courant ;
  - T2 : détail du mois de la carte Rémunération ;
  - T3 : Synthèse ;
  - T4 : « Ton année », noms.
- **T5 ✅** :
  - le tenable tient compte du versement déjà fait dans le mois (option B), sans effet sur la démonstration ;
  - P6 : le TJM de l'objectif (314 € sur la démonstration) ;
  - « À faire » ne dit le retard qu'une fois, et son compteur égale les lignes affichées ;
  - la grille du Pilote est en trois rangées au-dessus de 900 px ;
  - `DetailDette` explique l'autoliquidation, par un libellé unique ;
  - le fond du champ d'impôt.
- **Salutation du Pilote ✅ (af0a038)** : « Bonjour Camille — N choses à faire », N = les lignes de « À faire » (`lignesDuAFaire`, une source), comme la planche `indicateurs`.
- **T6 ✅ (écarts du contrôle visuel)** : sept faux traités (F1 à F7 ; F4 n'était pas un double compte, mais un jour inventé). Côté laid : hachures lisibles dans les quatre thèmes, Synthèse à 390 et à l'impression, noms coupés, Obligations plus court, dépassement du versé marqué, détail du mois. Le Facturier tombe à 35,75 Ko grâce à l'extraction de `Facturier.relance`.
  - **À arbitrer** :
    - l'espace fine des milliers, peu visible en gras ;
    - « Au planning » au lieu de « Réalisé » ;
    - un brouillon sans mois qui bloque l'émission en un clic pour ce payeur.
  - **Reste** : la ligne du dû date toute la provision de TVA à la limite la plus proche ; 2026-005 et 2026-006 sont émises avant le début de leur mission.
- **T7 ✅ (contre-visite)** :
  - plus aucun saut au chargement : le Pilote, la Synthèse, la Trésorerie et les Factures mesurent tous 0,000 ;
  - la cause venait d'avant le lot : le bandeau « Démonstration » s'affichait après le premier rendu, et la barre du haut n'avait pas de hauteur réservée ;
  - à 390, le tableau « Sur deux ans » de la Synthèse est empilé ;
  - plus de césure dans « Cette semaine » ;
  - « Date à préciser » se borne à l'année affichée ;
  - à la Trésorerie au téléphone, la réserve garde son montant, comme sur la maquette.
  - **Reste** :
    - à 950–1 100 px et au téléphone, les noms de « Cette semaine » se tronquent par le début (« Stud… »), question P11 ouverte ;
    - le titre de salutation passe sur deux lignes pour les formules longues à 390, comme avant le lot ;
    - le montant du brouillon 2026-009 de la démonstration (2 880 €) dépasse sa mission (1 380 €).
- **Restes de T2, non bloquants** : ◇ sur la capacité moyenne quand un taux est `hypothese` ; « 0 € versés » au lieu d'« inconnu » pour un mois sans relevé ni saisie (d'avant le lot).
- **P11, à soumettre au propriétaire** :
  - les noms de la vue semaine à 390 ;
  - les séparateurs de milliers dans les champs ;
  - ce que compte le titre d'Obligations ;
  - l'en-tête de « Le flux du mois » ;
  - les cartes de l'Analyse hors maquette.
- **Était en cours, T5** :
  - le tenable au mois 0, option B : V×(i+1) − min(V, d) ≤ D_i − R ;
  - P6, le TJM de l'objectif ;
  - le retard compté deux fois dans « À faire » ;
  - le vide de la grille du Pilote à 1440 ;
  - `DetailDette` ;
  - P11.
- ~~Reste pour livrer~~ (fait au 18/12 : inventaires, verifier, contrôles d'adhérence et visuel, T6) :
  - le volet « lot 70 » de `AUDIT-ANCIENNE-VS-NOUVELLE` et de `AUDIT-REDESIGN-V1.11` (Synthèse, détail du mois, lien Relevé → achat, case « Ton année ») ;
  - `verifier` complet ;
  - les captures des écrans touchés, dans les quatre thèmes, relues ;
  - le contrôleur d'adhérence, puis le contrôleur visuel ;
  - le conseiller.
- ~~Questions au propriétaire~~ (tranchées le 18/12, voir les décisions ci-dessus) :
  - le dessin du détail du mois et de la ligne des moyennes (sans maquette) ;
  - une entrée de menu pour la Synthèse ?
  - un nom pour « Disponible aujourd'hui » : il heurterait le « Disponible » du héros ;
  - le HCSF reste `hypothese` si la décision D-HCSF-2021-7 ne peut pas être relue.
- **Pièges** :
  - le Facturier est à 39,03 / 40 Ko ;
  - P9 (retraite) attend le tableau URSSAF ;
  - les chiffres d'illustration des planches ne se corrigent pas.

#### État de reprise du lot 70 (14/12, midi)

Le lot 71 est fusionné (#419). Le lot 70 est en cours : PR #420, en brouillon, branche `-lot70`. Le bloc suivant (lot 71) reste valable pour le reste.

- **Fait** :
  - l'analyse, dans `AUDIT-GRAPHES-ET-INDICATEURS.md`, section « Lot 70 » : liste A refaite (décisions D1 à D9), inventaire, justesse J1 à J6 (J2 à J6 corrigés avec test et mutation, J1 tranché par le propriétaire), propositions P1 à P11 ;
  - un lien « C'est un achat : créer la dépense » sur une sortie du relevé qu'aucune écriture n'explique (demande du propriétaire, 14/12).
- **Décisions du propriétaire (14/12)** :
  - « Jours fériés » et « Corrigée le … » : validés ;
  - inscriptions Supabase : restent ouvertes, voulu (« ça permet à d'autres personnes d'utiliser l'appli ») ;
  - dépense depuis le compte perso : ne baisse pas le solde pro, et n'arrivera pas chez lui.
- **Ensuite** :
  - P10 en code, sans planche (les montants de « Rémunération » à 390 px) ;
  - puis une seule planche dans `docs/design/direction/`, dans l'ordre de l'avis de l'expert métier : Pilote (P1 en tuiles sous le héros, P5 et P4 dans « À faire », P7), puis le bandeau lexique (P2, P3), l'Analyse (P6) et les Obligations (P8) ;
  - P9 (retraite) attend le tableau URSSAF du CA minimal par trimestre en micro, par activité et par caisse : rien ne s'invente ;
  - P11 se traite en retouches.
- **Règles de l'expert pour la planche** :
  - écrire « Résultat net après impôt », jamais « bénéfice » (qui désigne le bénéfice imposable) ;
  - les seuils se jugent sur l'encaissé HT ;
  - la progression sur N−1 se refuse si l'an passé manque, et reste en deux montants sans pourcentage pour une année de création ;
  - le résultat net projeté porte « ◇ Estimé » ;
  - au Pilote, en tuiles, chargées à la demande (budget d'entrée à 79,84 Ko).

#### État de reprise (14/12) — lot 71

La lignée de sessions est à sa limite (8/8) : le propriétaire relance à la main avec `docs/PROMPT-REPRISE.md`. Le bloc « 13/12, matin », plus bas, reste valable pour tout ce qu'il dit.

- **Fusionnées le 13/12** : #417 (lot 30), #418 (lot 30 bis).
- **Lot 71 fini** : PR #419, sortie du brouillon, en attente de fusion. Ce qui a été fait :
  - la mention de franchise reste « 293 B » tout 2027 ;
  - le tri des restes, ci-dessous ;
  - les lignes 243, 251, 242, 237, 250, 302, 212, 240 et 283, puis les lignes « laid » ;
  - le schéma 37.
  - Le lot a été livré au sens de « Livrer » : `npm run verifier` vert, captures 1440 et 390 relues, contrôleur visuel, conseiller.
- **Ensuite** :
  - **lot 70**, qui attend les corrections du propriétaire sur la liste A ;
  - **43 ter**, qui attend la LFSS 2027 (adoption visée le 19/12) et la reconfirmation du SMIC le 2/1/2027 ;
  - la mention CIBS, à revérifier avant le 31/12/2027.
  - 60, 61, 62 et 47 restent en attente (⏸, décisions 22 et 23).
- **La question posée au propriétaire en fin de lot** (14/12) :
  - ses actions 210, 223, 517 et 529 ;
  - le choix Alsace-Moselle dans Réglages et la ligne « Corrigée le … — était : … », tous deux sans maquette ;
  - l'écart de la clôture, qui s'affiche maintenant signé (« −3 050 € » sur la démonstration pour du travail non facturé) ;
  - les chiffres qui ont bougé avec 302 (« Tu peux te verser 1 921 € », projeté ≈ 34 000 €) ;
  - le passage à la TVA prévu par la projection ;
  - les lignes 1293 et 362, laissées telles quelles.
- **Piège** : le contrôle automatique bloque un script qui modifie la doc **puis** committe **puis** pousse dans une seule commande. Faire l'édition avec Edit, puis `git commit` seul, puis `git push` seul.
- **Attendu du propriétaire** (ne pas redemander à chaque message) : ses corrections de la liste A du lot 70 ; la sauvegarde JSON de l'ancienne version, ou la clôture du lot 32.

Chaque ligne ouverte de la liste est classée ici. Les numéros renvoient au fichier au commit `01156b5`. Une ligne **périmée** est close par ce tri, avec sa preuve. Elle n'est pas réécrite là où elle se trouve, pour ne pas toucher à l'historique d'un lot livré. L'actionnable se traite dans l'ordre du tableau.

| Ligne | Reste | Classement | Preuve, ou ce qu'il faut |
|---|---|---|---|
| 243 | Mode FREEL : le brouillon ne reconnaît que le payeur, « Émettre » reste ouvert | ✅ 13/12 | Le brouillon lit sa couverture dans `repartirLesFactures` (payeur, alias, client opérationnel) : une seule règle de « ce mois est facturé ». « Émettre » relit le magasin avant d'écrire (double clic). Test « une facture reprise au nom du client final couvre le brouillon du payeur » ; mutation (nom exact) le fait tomber. Entrée inchangée (79,74 Ko) |
| 242 | « Corriger » une facture écrase l'ancienne valeur, sans trace | ✅ 14/12 | **Schéma 37** : `Recette.corrections` (la date, et les seules valeurs remplacées), écrit par `corrigerFacture` seul ; rien si la correction ne change rien. Contrôle à l'import (`motifRefusCorrections`). Le volet dit la dernière correction : « Corrigée le … — était : … ». Une version 36 refuse le dossier. Tests nommés ; deux mutations (trace retirée, contrôle retiré) tombent. Entrée inchangée (79,74 Ko) |
| 237 | Lieu du pinceau déduit, alors que `Client.lieuParDefaut` existe | ✅ 14/12 | La puce propose le lieu que le client déclare (celui du client qui facture, comme `selecteurs.cra`), puis à défaut le dernier saisi (`lieuPropose`). Test « reprend le lieu par défaut du client, avant la dernière journée saisie » ; mutation tuée. La ligne 294 (« à trancher ») est close par le schéma 31 |
| 250 | Règle « tarif de la plage à sa date » écrite trois fois | ✅ 14/12 | `tarifALaDate` (`planification.ts`), seule écriture de la règle : la prévision, le CRA et les tarifs du brouillon l'appellent. Mutation (toujours le tarif de la mission) : deux tests tombent. Entrée 79,76 Ko |
| 251 | Deux « écarts facture / planning », de signes opposés | ✅ 13/12 | Avec 243 : le brouillon porte l'écart des lignes (`ecartAvecLePlanning`, facturé − planning) ; la carte de la facture et la clôture le lisent dans ce sens. Les tests de sens de `Facturier.test` tombent si on l'inverse |
| 302 | Deux moyennes de dépenses (6 mois TTC, 12 mois coût réel) | ✅ 14/12 | Une seule fenêtre : `moisDUnMoisOrdinaire` (douze derniers mois entiers, bornés au début de l'activité), lue par la Trésorerie et par le mois lissé. Deux bases gardées : le TTC pour la Trésorerie (ce qui sort du compte), le coût réel pour le bénéfice projeté au 31/12, qui prenait la moyenne TTC. Démonstration : « Tu peux te verser » 1 896 → **1 921 €**, projeté ≈ 33 900 → **≈ 34 000 €**, dépenses à venir 600 → 462 € (77 € par mois, comme « ce qu'il te faut »). Tests : charge annuelle, écart TTC − coût réel ; la mutation de la fenêtre fait tomber cinq tests. Ligne 359 close par celle-ci. Rien n'est compté deux fois : aucune catégorie de dépense n'est un impôt ou une cotisation, la CFE et l'URSSAF passent par les échéances. **Captures Trésorerie et Analyse à relire en fin de lot** |
| 212 | Un 401 sur les données donne « Reconnecte-toi » sans tenter le renouvellement | ✅ 14/12 | Le cycle renouvelle une fois une session que le serveur refuse avant son échéance (`reprendreSession(…, refusee)`, sous le verrou des onglets ; la session d'un autre onglet est reprise si elle a déjà remplacé celle-ci), puis relit. « Reconnecte-toi » seulement si le renouvellement est refusé. Toutes les requêtes du cycle passent par `renouveler` (lecture, envoi, relecture après refus, « trancher »). Si le renouvellement reste sans réponse alors que la session est encore là, c'est « hors ligne » avec un nouvel essai, pas « Reconnecte-toi ». Quatre tests sur le serveur simulé (jeton révoqué, refusé à l'écriture seulement, renouvellement coupé) ; mutations tuées |
| 240 | Fériés d'Alsace-Moselle : aucun réglage ne les choisit | ✅ 14/12 | `entreprise.zoneFeries` (schéma 37, absent = général), lu par `zoneFeriesDe` seul. Les sélecteurs prennent la zone du réglage par défaut. Elle est passée à chaque appel du domaine : planning, CRA, semaine du Pilote, pinceau, congés, jours visés, besoin, arrêt d'un client. Deux exceptions, écrites dans le code : la reprise de l'ancienne version reste en calendrier général (elle ne connaissait pas l'Alsace-Moselle) ; les reports d'échéances administratives aussi (calendrier national). Contrôle à l'import. Réglages › Activité : « Jours fériés : France / Alsace-Moselle ». Test de cohérence planning, CRA et jours ouvrés ; deux mutations tuées ; aucun chiffre de la démonstration ne bouge |
| 283 (reste) | TVA d'un franchissement seulement prévu, absente du projeté | ✅ 14/12 | `passageATvaPrevu` applique la règle des seuils réels (`tvaDueDepuis`) aux encaissements reçus plus les attendus du 15 de chaque mois. La projection prend alors des faits hypothétiques, avec ce mois comme option de TVA. Le taux du planning et le calendrier des déclarations (`obligationsDeTva`) en découlent par leurs propres règles : aucune date de CA3 n'est inventée. La TVA entre au solde et en repart dans la fenêtre. Elle reste neutre sur le disponible : « Tu peux te verser » ne bouge pas. « Voir en tableau » le dit comme une hypothèse. Tests : seuil majoré, seuil de base au 1er janvier, option déjà prise, de bout en bout ; deux mutations tuées. La démonstration ne franchit pas : rien n'y bouge |
| 225 | La connexion affiche le texte brut du serveur en dernier recours | ✅ 14/12 | Une phrase en français d'abord (« Le serveur ne répond pas correctement (erreur 502)… », « La demande a été refusée… »). Le texte du serveur ne vient qu'ensuite, borné à 120 caractères, en « Détail du serveur ». Test nommé |
| 226 | `<summary>` sans chevron | ✅ 14/12 | Un seul chevron, posé par `styles/base.css` sur tout `<summary>` (› qui tourne à l'ouverture, sans animation si l'utilisateur la refuse). Compte perd sa copie locale (`.chevron`). Relevé, TVA, mois par mois, comparateurs, filet d'erreur. **Captures à relire en fin de lot** |
| 258 | ◌ « non suivi » rendu trop petit | ✅ 14/12 | `SigneNonSuivi`, dessiné comme `SigneEnCours` : un rond en pointillé à la couleur du texte. Test de la légende mis à jour |
| 303 | Règle « téléphone » copiée dans Obligations | ✅ 14/12 | Obligations lit `ui/useTelephone.ts` ; sa copie est retirée |
| 1293 | Anti-rebond de `persister`, modules de plus de 800 lignes, CSS morte | ✅ 14/12, en partie | La CSS morte `.jauges` est retirée. **Pas d'anti-rebond, décidé** : l'écriture immédiate est la garde entre onglets (`persister` relit le disque avant d'écrire). Retarder l'écriture rouvrirait la fenêtre où un autre onglet écrase la saisie. Les modules longs restent : les couper sans changer ce qu'ils font ne corrige rien de visible |
| 362 | Héros local au Pilote, tuile non reprise | Lot 70 (14/12) | Le héros n'a qu'un lecteur, le Pilote : en faire un composant commun avant un second lecteur créerait une abstraction pour un seul usage. La tuile à tendance existe (lots 48-49) mais le Pilote ne la reprend pas. Quels indicateurs le Pilote porte, et sous quelle forme, c'est la question du lot 70 : la tuile s'y décide |
| 257 | « Déposée le » et « Déclarée le » pour un même état de la TVA | Périmé (14/12) | Le dossier de TVA ne dit plus « Déposée le » : seule la DES le dit, et c'est son mot (une DES se dépose) |
| 210, 223, 517, 529 | Synchronisation de chaque appareil ; Redirect URLs et inscriptions Supabase ; réglages du dépôt ; `docs/supabase.sql` | Propriétaire | Point fait le 14/12, sonde en lecture seule avec l'accord du propriétaire :<br>— **529 ✅** : `docs/supabase.sql` déjà exécuté en entier (règles d'accès des trois tables, effacement de l'historique du lot 25, borne de taille, deux déclencheurs).<br>— **223, inscriptions : laissées ouvertes, décision du propriétaire** (14/12), mot pour mot : « ça permet à d'autres personnes d'utiliser l'appli en se créant un compte ». Conséquence, sans débat : des tiers rangent leurs données sur son projet, ce qui est le modèle hébergé (décision 21, lots 63 à 65). « Santé du projet » continuera de signaler les inscriptions ouvertes ; c'est une question de fin de lot 70.<br>— **223, Redirect URLs** : au propriétaire, illisibles d'ici.<br>— **517** : au propriétaire, l'intégration n'a pas le droit d'administration (GitHub répond 403).<br>— **210** : sur chacun de ses appareils |
| 211 | Synchronisation arrêtée en « sans persistance » | Propriétaire | À trancher |
| 231, 245, 248 | Avoir émis ailleurs, retrait du miroir, facture encaissée au mauvais montant | Propriétaire | Une seule décision (248) |
| 233 | Visionneuse PDF en `blob:` sous `object-src 'none'` | Propriétaire | À essayer dans de vrais navigateurs |
| 238, 252, 254, 255, 284, 300 | Barre du pinceau au téléphone ; deux boutons, un volet ; « En cours » ; « À pointer » ; seuils et vue Année ; composition d'un mois | Propriétaire | À valider sur capture |
| 249, 270 | Rappel d'un écart sur le Pilote ; date de devis | Propriétaire | Choix de conception |
| 1133 | Facture par courriel | Propriétaire | Lot 47, ⏸ (décisions 22 et 23) |
| 734, 1295 (seuils), 256, 733, 1296, 1409 | Seuils de TVA spécifiques, acompte de CFE, prélèvement par la déclaration, CA3, TVA autoliquidée | Texte officiel | Rien ne s'invente : source datée à trouver |
| 220, 301, 360, 1121, 1190, 363, 200 (reste) | Trimestres de retraite ; « ce que le mois devrait rapporter » ; conseils automatiques ; flux → dossier ; histoire de l'option VL | Lot 70 | Revue de gestion |
| 734, 1295 (Cipav, plafond RFR) | Profil Cipav, plafond du versement libératoire | Périmé | #352 (`bareme/tns.ts`, `bareme/plafondVl.ts`) |
| 230 | La facture émise depuis le brouillon ne dit pas son mois | Périmé | `moisFacture` posé (`Facturier.tsx`, `Facture.redaction.tsx`) |
| 1075-1085 | Tableau des lots 35 à 45, lot 41 ◐ | Périmé | #338, #387, #389, #390, #395, #407, #408, #409 ; 36 et 38 sortis le 12/11 |
| 1107, 1142, 1132 | Échéance déclarée datée ; « ignorée » ; « Enregistrer brouillon » | Périmé | Lot 28 (#325), lot 29 (#335) |
| 1109, 1114, 1298, 1122, 1125, 1322 | Autonomie, provisions, avancement des missions, TJM effectif, effacer le compte distant | Périmé | `Tresorerie.douze.tsx` ; décisions 17 et 27 ; `Activite.missions.tsx` ; #321 |
| 1143, 1155, 1342 | Dépenses récurrentes, CFE par commune, pièces synchronisées | Périmé | Écartés par décision écrite |
| 469 | Captures du bloc de reprise du 4/12 | Périmé | Lot 30, #417 |
| 213, 232, 234, 239, 244, 259 | « Connu, accepté » | Périmé | Accepté par écrit : rien à faire, sauf veiller au budget |

### Lot 46 — Facture conforme 2026-2027 (schéma suivant)

| Ligne | État |
|---|---|
| Mention de franchise : « TVA non applicable, art. L. 223 et s. du code des impositions sur les biens et services (CIBS) », applicable depuis le 01/09/2026 ; l'ancienne (293 B du CGI) tolérée jusqu'au 31/12/2027. Datée et sourcée dans le barème (Service public, F23208) | ✅ 14/11 — **les sources officielles divergent** (impots.gouv.fr du 14/10/2026 : « L. 223-3 », au 01/01/2027) : 293 B jusqu'au 31/12/2026, juste dans les deux lectures, puis la formule DGFiP en `hypothese` |
| Revérifier la formule CIBS sur Légifrance ou le BOFiP **avant le 01/01/2027**, et passer `MENTIONS_FRANCHISE` en `publie` | ◐ 13/12 (lot 71) — revérifié : les sources **divergent sur l'article** (service-public « L. 223 et s. » au 01/09/2026 ; LégiFiscal, ordonnance n° 2026-671, « L. 233-3 » au 01/01/2027 ; impots.gouv.fr « L. 223-3 ») ; Légifrance (403), impots.gouv.fr (404) et le BOFiP BOI-RES-TVA-000253 (404) illisibles d'ici. Toutes tolèrent « 293 B » **jusqu'au 31/12/2027 au moins** : la mention reste « 293 B » tout 2027 (bascule CIBS repoussée au 01/01/2028, toujours `hypothese`, test et mutation). **Reste : revérifier avant le 31/12/2027**, sur Légifrance, à la main si besoin |
| « Entrepreneur individuel » ou « EI » accolé au nom ; « Escompte pour paiement anticipé : néant » ; référence de commande portée par la mission et reprise sur chaque facture | ✅ 14/11 — « EI » dérivé, sans doublon ; référence figée sur la recette à l'émission |
| Fait « ma plateforme agréée » (nom, depuis le) en Réglages ; le rappel « réception obligatoire » devient un état, plus un compte à rebours | ✅ 14/11 — Réglages › Facturation ; le rappel reste tant qu'elle manque |
| Champs des quatre mentions du 01/09/2027, saisis dès maintenant et imprimés à la date : SIREN du client (dérivé du SIRET, contrôlé), adresse de livraison si différente, nature de l'opération, option pour la TVA sur les débits | ✅ 14/11 — imprimées **dès maintenant** (les sources ne s'accordent pas sur la date ; les porter plus tôt ne coûte rien) ; l'adresse de livraison ne vise que les biens : sans objet pour un BNC ; un SIRET client illisible bloque l'émission |

### Lot 35 — Mis de côté pour l'impôt (redéfini, décision 17)

| Ligne | État |
|---|---|
| Un virement vers le compte personnel se nomme : rémunération, **mise de côté pour l'impôt**, ou autre. Seule la rémunération compte dans « ce que je me suis versé » | ✅ 15/11 — motif `impot` (schéma 23), débits seulement |
| La provision d'impôt se réduit de ce qui a été viré pour lui, par exercice ; rien n'est compté deux fois avec un acompte ou un solde saisi en échéance (test d'intégration) | ✅ 15/11 — un exercice qui porte un virement « impôt » est réglé depuis le compte personnel : ses échéances d'impôt ne sortent plus du compte pro (`echeancesDuComptePro`, seule porte), la provision se réduit du seul virement. Rattachement par la date du virement (limite dite) |
| « À mettre de côté » se lit à côté du versable : ce qui reste à virer pour l'impôt, après chaque encaissement | ✅ 15/11 — Pilote, colonne Rémunération |

### Lot 51 — Nouvelle navigation et jetons de style

| Ligne | État |
|---|---|
| Rail : Pilote, Activité, Factures, Trésorerie, Obligations, Achats ; Simulateurs et Réglages en pied. Les anciennes adresses redirigent | ✅ 16/11 — Factures et Obligations sont des écrans ; au téléphone, cinq entrées nommées et le volet « Plus » ; chaque ancienne adresse tenue par une ligne de test ; « à traiter » mène à l'écran qui règle l'alerte |
| Le compte rendu d'activité passe sous Activité ; l'import du relevé et le rapprochement sous Trésorerie ; l'analyse du chiffre d'affaires sous Activité › Analyse | ✅ 16/11 — et « Tu peux te verser » avec la capacité de versement sous Trésorerie ; l'échéancier sous Obligations ; Achats garde les dépenses, Simulateurs l'impôt et la CFE. Contenus déplacés, pas encore recomposés selon les maquettes (lots 48, 49, 50, 53) |
| Une seule commande de période par écran, dans son en-tête ; le thème en Réglages ; barre du haut : recherche, « Nouveau », synchronisation libellée | ✅ 16/11 — barre : recherche, synchronisation écrite (icône nommée au téléphone), masquer les montants, « + Nouveau » ; « Exporter » et « à traiter » en sont partis ; période dans l'en-tête de chaque écran, mois partagé ; Réglages › Affichage (thème, masquer) |
| Cinq mots pour l'argent, partout : solde, dû, disponible, réserve, à te verser — passe relue à l'œil | ✅ 16/11 — « sorties » et « dus » deviennent « dû » là où c'est le dû ; la capacité mensuelle devient « versement tenable » ; un contrôle de lexique lit le texte rendu de chaque écran et de ses onglets et refuse « versable », « provisions », « matelas », « reste à sortir », « hors provisions ». Le second « à te verser » (moins la part gardée) a disparu au lot 49 (21/11), décision 24 |
| Jetons ajoutés par `design/DIRECTION-VISUELLE.md` (couleurs de charges validées, série en retrait, pastilles, clients du planning), dans les quatre thèmes à la fois ; composants communs de la planche : carte, tuile à tendance, pastille signe + mot, barre de répartition | ✅ jetons 15/11 (contraste contrôlé : aplats 3:1, textes 4,5:1) ; pastille signe + mot 16/11 (`Statut`). **La carte héros, la tuile à tendance et la barre de répartition passent au premier lot qui les affiche** (49 : « Ce qui est dû » ; 52 : le héros et les tuiles du Pilote) : un composant sans écran qui l'importe est refusé par `verifier-code-mort`, et le dessiner sans son premier usage, c'est le dessiner à l'aveugle |
| Polices embarquées (`woff2`, sous-ensemble latin, licence vérifiée), jamais par un CDN : aujourd'hui aucune n'est chargée et l'écran s'affiche en police système. Si le poids ne tient pas dans les budgets, la pile système reste || ✅ 16/11 — tranché : la pile système reste (≈ 75 Ko de polices pour 9,7 Ko de marge), consigné dans `DIRECTION-VISUELLE.md` |
| Thème par défaut selon la décision 20 | ✅ 16/11 — Calme pour un nouvel utilisateur (theme.ts, script en ligne et son empreinte, repli des jetons) ; le thème mémorisé reste ; « Nuit » remplace « Calme sombre » |

### Lot 53 — Obligations (avec le lot 34)

| Ligne | État |
|---|---|
| Une frise de l'année, une ligne par nature (URSSAF, TVA, impôt, CFE, formalités), obligations saisies ET prévues, aux dates officielles | ✅ 20/11 — la source (`obligationsEntre`, phase 2) et l'écran : une ligne par nature présente (la DES sur la ligne TVA, la CFP sur l'URSSAF, la 1447-C sur la CFE, pièces et facturation électronique sur Formalités), ● fait ◇ à faire ○ à venir ▲ en retard (◐ en cours depuis le 29/11, voir « Hors lot »), un signe par mois (le plus pressant), bande du mois courant, trait tenu, mois en une lettre au téléphone, une phrase pour qui ne la voit pas |
| Une seule liste à cycle daté — à déclarer, déclarée le, payée le — à la place de « Échéances reçues » et « Périodes URSSAF » | ✅ 20/11 — « À faire et à venir » : une ligne par obligation, prévue et saisie réunies, pastille de l'étape en cours, faites repliées ; les deux cartes sont retirées après que chacun de leurs gestes a été repris, test compris (`AUDIT-ANCIENNE-VS-NOUVELLE.md`, lot 53 phase 3). Le titre de l'écran lit `nombreAFaire`, la fonction de la pastille du rail — test d'accord rendu côte à côte, mutation |
| L'avance ou le retard d'une déclaration, comme la maquette (« deux jours avant la limite ») : la date existe depuis le lot 28, rien ne la compare encore à la limite | ✅ 20/11 — sur les faites dépliées et dans le dossier ; rien quand la date manque (mutation : signe inversé, deux tests tombent) |
| Chaque ligne ouvre son dossier : URSSAF, TVA, déclaration européenne, CFE, impôt, et la déclaration de revenus (cases relevées sur le formulaire de l'année, en `hypothese` sinon) | ✅ 20/11 — à droite au bureau, en volet au téléphone, celui de la prochaine chose à faire par défaut ; adresse `#/obligations/<id>` (ou `saisie-<échéance>`) suivie par le Pilote, le détail du flux, le flux d'un autre mois et la carte CFE. Tous sur le modèle URSSAF, capturés avant la fusion (décision 25). URSSAF ligne par ligne (cotisations, VL, CFP) ; TVA (collectée, déductible, autoliquidée ; le nom qui date la CA3 demandé là où il manque) ; DES ; CFE (« Saisir l'avis ») ; impôt (« à pointer ») ; revenus (5TE / 5HQ, brut) ; formalité ; pièce. *Reste* : ~~le partage 5TE / 5HQ en cours d'année attend l'histoire de l'option au schéma~~ (fait au lot 34-bis, 21/11) ; les trois lignes du flux du mois sur le Pilote (paquet d'entrée, budget plein) mènent encore au haut de l'écran — son détail et le flux d'un autre mois mènent au dossier — ainsi que « N autres plus tard » de la Trésorerie, qui en désigne plusieurs |
| Pièces à fournir, chacune avec sa date de validité et son rappel : attestation de vigilance, responsabilité civile, avis de situation (seuils et périodicité à relever sur source officielle) | ✅ 20/11 — grille de quatre au bureau, liste au téléphone (vigilance « obtenue le », RC pro « valable jusqu'au », SIRENE « Pas de validité », plateforme lue sur l'entreprise) ; chacune modifiée sur place ; les pièces qui expirent sont dans la liste et sur la frise. *Reste* : une pièce « autre » (demande d'un client) ne se crée pas encore à l'écran — elle n'arrive que par import |
| Relu avant fusion : « non suivie » seulement pour une limite **passée** avant le 17/11 (la démonstration figée au 10 juin montrait grises une TVA de juin et de juillet) ; le rond gris prend une forme à lui, en pointillé, nommée par la légende quand la frise en porte un ; le titre « Rien à faire avant le … » se date au jour où quelque chose **s'ouvre**, pas à sa limite (il se contredisait d'un jour à l'autre) ; la démonstration déclare ses revenus (et son recalage aussi : ouverte en juillet 2027, elle annonçait la déclaration des revenus 2026 à faire, limite passée) ; « date calculée » ne se dit plus d'une CA3 sans date (nom manquant) ; au téléphone, l'action d'une décision du Pilote passe sous son texte (« Renseigner ma plateforme » le réduisait à un mot par ligne) | ✅ 20/11 — chacune tenue par un test nommé, éprouvé par mutation (la mise en page du Pilote, par capture) |
| Calendrier à importer (`.ics`) : échéances, fins de mission, pièces qui expirent. **Pas d'abonnement** : sans serveur, l'agenda importe le fichier du jour et ne le relit pas — l'écran le dira, et un second import remplace les événements (identifiants stables) | ✅ 20/11 — « Ajouter au calendrier » télécharge le fichier, son générateur chargé au clic ; « un fichier à importer dans ton agenda ; sans serveur, il ne se met pas à jour seul » dit avant le clic (description du bouton) et après (message) |

### Lot 34-bis — Profil de cotisations Cipav (après le lot 53)

| Ligne | État |
|---|---|
| « Ta caisse de retraite : Sécurité sociale des indépendants / Cipav » en Réglages, SSI par défaut, aide « indiquée sur ton attestation d'affiliation » ; barème Cipav en périodes datées et sourcées (23,2 % depuis le 01/07/2024, décret 2025-943) ; migration ; tests sur les deux profils et inventaire des indicateurs — sans liste de professions codée | ✅ 21/11 — schéma 26, `ssi` par défaut et à la migration (l'ancienne version n'en portait pas) ; Réglages › Profil, en BNC seulement, sous le type d'activité ; barème Cipav au décret n° **2024-484** (21,2 % puis 23,2 % au 01/07/2024 ; la ligne citait le 2025-943, qui est celui de la SSI), vérifié le 20/11 ; `periodesUrssafEffectives` lit `baremeDeLaCaisse`, plus aucune lecture directe de `PERIODES_URSSAF` hors du barème ; mutation : caisse inversée, huit tests tombent |
| Plafond de revenu fiscal de référence du versement libératoire (2026 : 29 315 € par part, RFR 2024 ; majorations), en aide dans le comparateur des Simulateurs, publié année par année | ✅ 21/11 — lu sur `PERIODES_IR` (limite haute de la deuxième tranche du barème des revenus Y−2, fois les parts), jamais recopié : 29 315 € pour 2026, 29 579 € pour 2027, refus motivé pour 2028 tant que le barème des revenus 2026 manque ; l'année de création dans les trois mois qui suivent ; mutation : barème d'un an trop tard, dix tests tombent |
| **Venu du lot 53** : l'histoire de l'option pour le versement libératoire au schéma (prise ou quittée en cours d'année), pour partager les cases 5TE / 5HQ de la déclaration de revenus — elles suivent aujourd'hui l'option du jour | ✅ 21/11 — `historiqueVl` (schéma 26, vide à la migration) et une seule lecture par mois, `vlAu` : cases 5TE / 5HQ, provision et solde d'impôt par année, versement libératoire au dû et à la déclaration URSSAF au mois d'encaissement, rail, Activité, Réglages ; Réglages demande « Depuis quand ? » à la bascule ; mutation : `vlAu` sans histoire, cinq tests tombent. *Reste* : l'histoire ne se lit ni ne se corrige ailleurs qu'en rebasculant (pas d'écran qui liste les années) |
| Relu avant fusion : passé le 30 septembre, « Depuis quand ? » propose le 1ᵉʳ janvier de l'année d'**après** (un changement demandé en novembre ne vaut pas au 1ᵉʳ janvier suivant), et garde en ligne « Demandé avant le 30 septembre » pour qui note une option demandée à temps ; « Cipav » se lit au pied du rail et au sous-titre de Profil (la caisse change le taux) ; la bulle du barème n'annonce plus une hausse au 1ᵉʳ juillet 2026 que le décret 2025-943 a annulée ; la note du plafond renvoie à la première page de l'avis d'impôt, et non à une « ligne 25 » non vérifiée | ✅ 21/11 — tests nommés, éprouvés par mutation (l'option tardive, « Cipav » au rail) |

### Lot 42 — Synchronisation automatique, sans temps réel (avancé le 22/11 à la demande du propriétaire)

| Ligne | État |
|---|---|
| La règle, pure : base (version vue, heure, empreinte), compte lu, modifié ici, schéma → rien, aligner, prendre, envoyer, à choisir, refuser (schéma postérieur), anomalie (compte effacé ailleurs, version qui recule, bloc illisible) ; sans base, rien d'automatique | ✅ 22/11 — `state/synchro.regle` ; « modifié » se DÉDUIT de l'empreinte (un drapeau posé à l'écriture perdait la saisie d'un second onglet) ; la démonstration ni envoyée ni remplacée ; un appareil vidé demande avant de vider le compte. 14 mutations, toutes tuées |
| Le moteur, chargé à la demande : ouverture, retour au premier plan, retour du réseau, trois secondes après la dernière modification, envoi au mieux en quittant ; un seul onglet à la fois ; filtre `version = base` ; validation du schéma avant adoption ; session renouvelée, refus : « Reconnecte-toi » | ✅ 22/11 — `infra/synchro.moteur`, démarré par la barre du haut (déjà différée) et seulement si une session existe ; entrée 81 584 → 81 621 octets (79,67 → 79,71 Ko, +37 : la carte de préchargement nomme le morceau partagé), budget 80 tenu, moteur 8,2 Ko à part. Tests à deux appareils sur un compte simulé et sur le vrai magasin. 14 mutations, toutes tuées |
| Ce que l'utilisateur voit : la pastille du haut (« Synchronisé à 9 h 41 », « Envoi… », « Hors ligne — changements à envoyer », « À choisir », « Reconnecte-toi »), Réglages › Compte (« Dernière synchronisation à … »), la carte « À choisir » avec les dates et « Télécharger la version que tu écartes » ; pas d'adoption sous les doigts | ✅ 22/11 — captures `synchro-*` et `reglages-compte-a-choisir*`, relues à 1 440, 1 024, 800 et 390 px ; un volet modal ouvert ou un champ au focus font attendre l'adoption. 14 mutations, toutes tuées |
| **Venu du lot 42** — un appareil déjà relié avant ce lot n'entre dans l'automatique qu'après une synchronisation constatée : ouvrir Réglages › Compte une fois (les deux côtés identiques), ou un premier envoi ou chargement « dans un sens précis » | ⬜ propriétaire, sur chacun de ses appareils |
| **Venu du lot 42** — en « sans persistance » (stockage plein, ou un onglet d'une version plus récente a écrit le disque), la synchronisation automatique s'arrête : envoyer d'ici pourrait raboter ce qu'une version plus récente a écrit. Le prix : un stockage plein ne met plus la saisie à l'abri sur le compte ; les gestes « dans un sens précis » restent | ⬜ à trancher |
| **Venu du lot 42** — un 401 sur une requête de données avec un jeton que l'horloge de l'appareil croit encore valable (horloge en retard de plus d'une minute) fait dire « Reconnecte-toi » au lieu de renouveler | ⬜ à placer |
| **Venu du lot 42** — l'envoi en quittant passe par `keepalive`, plafonné à 64 Kio : un dossier plus lourd part par un envoi ordinaire, qui n'aboutit que si la page vit le temps du trajet ; sinon à la prochaine ouverture (la modification reste sur le disque, « à envoyer ») | ⬜ connu, accepté |

### Hors lot, à ne pas perdre

| Ligne | État |
|---|---|
| **Logo et icônes — demandé le 22/11, piste 1 validée.** Onglet (`favicon.svg`), écran d'accueil iOS (180, tuile pleine), manifeste « Freel » (192, 512, masquable), tuile du f devant le mot en tête du rail | ✅ 22/11 — `icones.test.ts` ; PNG regénérables par `scripts/generer-icones.mjs` |
| Trimestres de retraite validés par le chiffre d'affaires de l'année (`AUDIT-PRODUIT-ET-INTERFACE.md` §5, §F6) : aucun lot ne les porte | ⬜ à placer |
| **Correctif du 22/11 — la connexion au compte.** L'adresse de l'API REST (`…supabase.co/rest/v1/`), collée depuis le tableau de bord, était enregistrée telle quelle : chaque appel doublait le chemin (`/rest/v1/rest/v1/freel_faits`, `/rest/v1/auth/v1/token`, relevés dans les journaux du projet), 404 partout, « table absente » sur un projet préparé, et l'écran n'offrait plus aucun champ pour corriger. L'adresse est ramenée à son origine à la saisie, au build et à la lecture (une configuration déjà enregistrée se répare sans rien ressaisir) ; l'écran dit le projet relié et offre « Changer de projet » | ✅ 22/11 — `adresseDuProjet` ; tests nommés, deux mutations tombent |
| Réglages › Compte, parcours de première connexion : un assistant pas à pas (créer le projet Supabase, préparer la base, coller adresse et clé, créer son compte, fermer les inscriptions), vérifié à chaque étape par relecture ; « mot de passe oublié » ; avertir de la mise en pause d'un projet gratuit inactif une semaine. Demandé par le propriétaire le 22/11 (« la procédure n'est pas claire ») | ✅ 22/11 (PR #360, #362) — d'après `direction/compte.html`, fusionnée le 22/11 : deux portes, guide en cinq étapes (l'étape vit dans le stockage de l'onglet, jamais dans les faits), « Copier le script » depuis `docs/supabase.sql` lu au build (une seule source) ; « Vérifier » rend un constat par maillon — projet joignable, clé acceptée (la clé service_role reconnue et jamais enregistrée), base préparée, règles d'accès, inscriptions fermées —, le corps des réponses n'est jamais affiché ; « Créer mon compte » et « Mot de passe oublié ? » par le flux PKCE (`?code=` retiré de l'adresse avant le premier rendu, jamais de jeton dans le fragment) ; écran relié : « Sauvegardé » et sa pastille dérivée, santé du projet avec l'offre gratuite en pause, gestes rares en pied. Aucun geste de l'ancien écran perdu (`AUDIT-ANCIENNE-VS-NOUVELLE.md`, 22/11). `docs/supabase.sql` passe désormais sur un projet neuf (la règle de `user_data` annulait tout le script). Mutations : 34, toutes tuées |
| **Venu du parcours de première connexion** — réglages du projet Supabase, **par le propriétaire** : (1) *Authentication › URL Configuration* : ajouter aux **Redirect URLs** l'adresse où FREEL est ouvert, telle que l'écran l'affiche sous « Mot de passe oublié ? » et « Créer mon compte » (sans elle, le lien du courriel ramène à `localhost:3000`) ; (2) fermer les inscriptions une fois son compte créé (l'étape 5 et la santé du projet le constatent) ; (3) réexécuter `docs/supabase.sql` n'est utile que sur un projet qui n'a pas encore l'historique — la santé le dit | ⬜ propriétaire |
| **Venu du parcours de première connexion** — « à envoyer » et « à recevoir » ne se disent que quand l'un des deux côtés est vide : quand l'appareil et le compte ont chacun des données différentes, la pastille dit « diffère » et « Synchroniser maintenant » fait choisir le sens. Distinguer les deux demanderait de conserver, par appareil, la version et l'empreinte du dernier échange — un fait nouveau | ✅ 22/11 (lot 42) — tranché par le besoin du propriétaire : l'appareil retient la version et l'empreinte de sa dernière synchronisation, **pas un fait** — une clé locale (`freel.synchro.appareil.v1`), jamais dans le dossier ni sur le serveur. « Diffère » ne reste que pour la première liaison |
| **Venu du parcours de première connexion** — la connexion par mot de passe (`messageDErreur`, antérieure au lot) laisse encore passer le texte du serveur quand elle ne reconnaît pas l'erreur ; la vérification, l'inscription et le lien n'en affichent jamais | ⬜ à placer (lots 56 à 62) |
| **Venu du parcours de première connexion** — un `<summary>` en `display: flex` perd le triangle du navigateur dans toute l’application (Relevé, Argent, Simulateurs) : rien ne dit qu'il s'ouvre. Corrigé dans Compte seulement (chevron) | ⬜ à placer (lot 55)
| **CRA en PDF — demandé le 27/11.** « Télécharger le PDF » dans Activité › Compte rendu : `CRA_<aaaa-mm>_<client>.pdf` (ou `…_tous-clients.pdf`), A4, sans bibliothèque ni rien d'externe — un écrivain PDF pur (`infra/pdf` : Helvetica et Symbol sans embarquement, WinAnsi, chasses AFM, renvois aux octets près, ni JavaScript ni action) et la mise en page (`documents/craPdf`), chargés au clic. Une seule source : `modeleDuCra`, que l'aperçu HTML et le PDF lisent tous deux. « Imprimer » reste ; le téléchargement HTML du CRA disparaît | ✅ 27/11 — le PDF porte le texte de l'aperçu dans le même ordre (test, une et deux pages) ; saut de page avec les colonnes et le titre des totaux redits, « 1 / 2 » en pied ; relu par pdfinfo, pdftotext et pypdf strict sur la démonstration et le jeu d'essai ; module absent au clic : l'écran le dit et renvoie à « Imprimer ». noms, adresse et tâches hostiles joués au corpus `fichiers-hostiles`. Entrée inchangée à l'octet (81 621), `craPdf` 15,7 Ko à part. 28 mutations, toutes tuées. Écarts assumés avec l'aperçu : police Helvetica, colonnes de lieu sur une grille fixe, flèche de Symbol, chiffres des totaux par client sur la grille des semaines (l'aperçu les serre) |
| **Venu du CRA en PDF** — la facture en PDF : elle garde « Imprimer → Enregistrer en PDF » et son téléchargement HTML. L'écrivain du CRA suffirait pour le texte ; le lot 47 (Factur-X, qui est un PDF/A-3 portant le XML) dira s'il faut aller plus loin — polices embarquées, profil PDF/A | ⬜ à placer — candidat : lot 47 |
| **Factures tenues dans un autre logiciel — demandé le 22/11.** « Avoir le choix de générer la facture ou de juste suivre les factures et joindre la facture en pièce jointe. » Réglages › Facturation : « Tu émets tes factures avec : FREEL / un autre logiciel » (`emissionFactures`, schéma 29, FREEL par défaut). Avec un autre logiciel : « Les mois en attente » et « À enregistrer : <mois> » (client, jours, montant HT du planning, sans écart), un sujet « À faire » par mois ; le volet d'enregistrement (numéro du logiciel, unique ; dates d'émission et d'envoi ; échéance du délai client ; TVA selon le régime ; PDF par le dépôt des justificatifs) ; « Revoir » réservé aux factures de FREEL. Pour les deux modes : la date d'envoi proposée et corrigeable, « Ouvrir la pièce », la phrase « sur cet appareil » | ✅ 27/11 (commits locaux, branche `factures`) — phases A (le choix, la migration 28 → 29 qui descend dans les recettes, le contrôle à l'import), B (mois en attente, formulaire, liste), C (envoi, pièce, mode de règlement manquant : la facture reste encaissée, le manque est « à compléter »). Une facture d'avant sans mois dit se rattache au sien d'un geste. Aucun numéro de FREEL consommé (test). Ouverture de la pièce sondée dans Chromium sous la politique de contenu : onglet `blob:` en `application/pdf`, `opener` nul, aucun refus ; une pièce `text/html` ne s'ouvre pas. Entrée 81 621 → 81 786 octets (79,71 → 79,87 Ko, budget 80 tenu, non relevé : une vingtaine d'octets pour le défaut du profil, le reste dans la carte de préchargement, qui nomme les deux morceaux nouveaux partagés par « À faire » et le facturier) ; formulaire 8 Ko et haut du facturier 5 Ko à part, chargés au besoin. 32 mutations, toutes tuées. Captures `factures-externe*`, `reglages-facturation-externe`, Calme et Nuit, 1 440 et 390 px, relues — **à soumettre au propriétaire** : aucune maquette ne dessine ces blocs. *28/11 : « Les mois en attente », « À enregistrer » et le bouton « Enregistrer une facture » sont remplacés par les lignes du mois — voir « une ligne par mois et par mission », plus bas* |
| **Venu des factures émises ailleurs** — la facture que FREEL émet depuis le brouillon du mois (« Émettre », ou la rédaction préremplie) ne dit pas le mois qu'elle couvre : émise le 2 septembre pour août, elle compte pour septembre — le brouillon d'août reste « à émettre », celui de septembre affiche un écart faux. Le fait existe désormais (`moisFacture`) : il reste à le poser à l'émission | ⬜ à placer |
| **Venu des factures émises ailleurs** — « Annuler par un avoir » sur une facture de Tiime inscrit l'écriture inverse au livre, sous le numéro de la facture, et dit que l'avoir lui-même s'émet dans le logiciel ; enregistrer l'avoir émis, avec **son** numéro, n'existe pas | ⬜ à placer |
| **Venu des factures émises ailleurs** — un numéro de Tiime à la forme de FREEL (« 2026-012 ») fait avancer la suite de FREEL le jour où l'on y revient : l'unicité l'emporte sur la continuité (deux factures au même numéro seraient pires qu'un saut), et la suite du livre ne compte plus ces numéros | ⬜ connu, accepté |
| **Venu des factures émises ailleurs** — la visionneuse PDF de l'onglet ouvert par « Ouvrir la pièce » n'a pas pu être vue (Chromium sans tête n'en a pas) : à vérifier dans Chrome, Firefox et Safari réels, la politique (`object-src 'none'`) étant héritée par l'adresse `blob:`. Repli possible : télécharger la pièce | ⬜ propriétaire |
| **Venu des factures émises ailleurs** — marge de l'entrée : 0,13 Ko (79,87 / 80). Le prochain lot qui partage un nouveau morceau entre le Pilote et un écran différé la franchira : extraire, ne pas relever | ⬜ à surveiller — **0,12 Ko** depuis le planning (28/11, +9 octets : `paques` exporté de l'entrée pour les noms des fériés) |
| **Jours fériés lisibles au calendrier — demandé le 22/11.** « Faire apparaître les jours fériés sur le calendrier. » Teinte à eux (`--ferie`, `--ferie-t`, quatre thèmes, contraste vérifié), nom court dans la case du mois et sous la date de la semaine, « férié » quand la case est trop étroite (requête de conteneur : 72 px au mois, 64 à la semaine), nom entier dans la légende, le nom accessible des moitiés et l'éditeur. Un férié n'est jamais planifié par un rythme (vérifié, test au sélecteur) et reste posable à la main | ✅ 28/11 (commits locaux, branche `planning`) — `calendrier.noms` nomme les dates de `joursFeries` en reconnaissant leur règle (date fixe ou écart à Pâques) : **`joursFeries` ne rend pas lui-même le nom**, l'entrée n'ayant pas la place de onze noms ; une seule source des dates, un siècle parcouru dans les deux zones exige un nom par date. 7 mutations, toutes tuées. Captures `activite-*-ferie`, Calme et Nuit, 1 440 et 390 px, relues — **à soumettre au propriétaire** : aucune maquette ne dessine la teinte |
| **Saisie du planning au pinceau — demandée le 22/11.** « Un paramétrage appliqué à tous les jours ou demi-journées que je veux — le moins de clics possible, et flexible. » Barre de pinceaux (une puce par mission en cours, Congé, Libre, Effacer ; portée ; lieu), toucher pour un jour, glisser pour une plage (appui long au téléphone), Maj + clic, clavier (flèches, Maj + flèches, Entrée) ; « Toute la semaine », « Jours ouvrés du mois » ; une plage saute week-ends, fériés et congés et le dit, un clic isolé pose quand même ; « N demi-journées posées · Annuler » et Ctrl+Z ; l'éditeur au double-clic ou à l'appui long | ✅ 28/11 (commits locaux, branche `planning`) — `state/pinceau` pur, une écriture par geste (`poserAuPinceau`), l'éditeur y passe aussi (`poserAjustement` retiré ; le lieu de la saisie n'est plus imposé au client qui rend la moitié). Au téléphone, sondé dans Chromium (toucher émulé) : le balayage défile sans poser, l'appui long puis le glissé pose sans défiler, l'appui immobile ouvre l'éditeur, le toucher bref pose. Budget : le fragment d'Activité passait à 41,1 / 40 Ko — **la vue mois en est extraite** (chargée au repos) : 36,1 Ko ; barre 6,5 Ko à part ; entrée inchangée par cette phase. 13 mutations, toutes tuées. Captures `activite-planning*`, `activite-mois*`, Calme et Nuit, 1 440 et 390 px, relues — **à soumettre au propriétaire** : aucune maquette ne dessine la barre |
| **Venu du pinceau** — le lieu « par défaut » d'une puce est le **dernier lieu saisi** pour ce client, déduit des journées : ni la mission ni le client ne portent de lieu au schéma. Un lieu par défaut déclaré serait un fait nouveau (schéma) | ⬜ à trancher par le propriétaire |
| **Venu du pinceau** — au téléphone, la barre en main tient trois lignes de puces avec trois missions, plus portée, lieu et raccourci : la grille descend d'environ 350 px. Une rangée défilante serait plus courte, mais cacherait des puces hors du cadre | ⬜ à soumettre au propriétaire |
| **Venu du pinceau** — « Effacer » agit sur la journée entière (la portée se masque) : rendre au rythme le seul matin d'une journée corrigée demanderait de dire quel lieu garde l'après-midi. Les annulations vivent en mémoire, vingt au plus, et se perdent en quittant l'écran | ⬜ connu, accepté |
| **Venu du planning** — la zone des fériés (`alsace_moselle` : Vendredi saint, Saint-Étienne) existe au domaine et est nommée, mais aucun réglage ne la choisit : tout le planning calcule en régime général | ⬜ à placer |
| **Factures avec un autre logiciel : une ligne par mois et par mission — correctif et refonte, 28/11.** Constaté chez le propriétaire : les factures reprises de l'ancienne version portaient le nom du **client final** d'une mission facturée à un **intermédiaire** ; « Les mois en attente » cherchait celles du **payeur**, a annoncé des mois déjà facturés, et ils ont été enregistrés une seconde fois depuis l'autre logiciel — un chiffre d'affaires compté deux fois (doublons retirés à la main de son compte). Demandé : « les lignes sont générées par FREEL et attendent mes statuts et le PDF ; le nom affiché, c'est FREEL qui le gère ». Désormais la liste de Factures **est** la liste des lignes (mois × mission × payeur, nom « Mission — mois », HT du planning), « À émettre » en tête ; « Émise » (payeur et mois de la ligne, numéro unique, dates, échéance, PDF), puis « Envoyée le… », « Encaissée le… », « Ouvrir la pièce », « Joindre / Remplacer le PDF », « Corriger » (numéro, dates, payeur, mois) ; « Ajouter une facture complémentaire pour ce mois », en retrait ; « Sans mission » pour ce qu'aucune ligne ne reconnaît. Plus de « Les mois en attente » ni de bouton « Enregistrer une facture » libre | ✅ 28/11 (commits locaux, branche `lignes-factures`) — phase A : `repartirLesFactures` (pur) — une facture couvre la ligne de son mois sous le payeur, sinon un alias (payeur de la mission, payeur d'une plage, client opérationnel de la ligne), sinon un client opérationnel de la mission ; le mois lit aussi le numéro de reprise `AAAA-MM-JJ-NNNNNN` (`moisFactureDe`, seul lecteur) ; la ligne est dérivée, son statut lu sur la facture. Le garde-fou du doublon est **dans l'écriture** (`emettreSurLaLigne`) : une seconde facture sur une ligne couverte est refusée sans « complémentaire » dit ; `corrigerFacture` refuse la suite de FREEL, un avoir, une facture annulée et une ligne déjà couverte par une autre, et écrit le mois en clair. Test d'intégration du cas, en noms de démonstration (intermédiaire + client final, portage à deux entités, reprises numérotées) : aucune ligne à émettre pour un mois facturé, aucune seconde facture possible. Phase B : l'écran. **Schéma inchangé (29).** Entrée 81 790 octets (79,88 / 80, rien de nouveau), écran différé le plus lourd inchangé (36,11 / 40), facturier 31,6 Ko. 19 mutations, toutes tuées (une survivante au premier passage — la fenêtre des mois anciens —, test renforcé). Captures `factures-externe`, `-enregistrer`, `-corriger`, Calme et Nuit, 1 440 et 390 px, relues — **à soumettre au propriétaire** : aucune maquette ne dessine ces lignes |
| **Venu des lignes de factures** — « Corriger » ne garde **aucune trace** de la correction (ni date, ni ancienne valeur) : la garder demande un fait nouveau sur la recette, donc un schéma 30 et sa migration — qui vivent dans l'entrée, à 0,12 Ko de son plafond. Le volet le dit (« FREEL n'en garde pas l'historique ») | ⬜ à placer — avec une extraction de l'entrée |
| **Venu des lignes de factures** — en mode FREEL, le brouillon du mois ne reconnaît toujours que le **payeur** : une reprise au nom du client final laisse « Émettre » ouvert sur un mois facturé (le mode FREEL ne devait pas changer dans ce lot). Seul changement en mode FREEL : une reprise numérotée `AAAA-MM-JJ-NNNNNN` couvre le mois de son numéro, plus celui de son envoi | ⬜ à placer |
| **Venu des lignes de factures** — deux missions au même payeur le même mois : une facture à ce payeur couvre leurs **deux** lignes (on les facture d'ordinaire ensemble, et l'inverse rouvrait le doublon). Deux factures séparées passent par « complémentaire » et se lisent alors sous les deux lignes | ⬜ connu, accepté |
| **Venu des lignes de factures** — une facture recopiée **par erreur** (le doublon déjà au livre) ne se retire pas : « Annuler par un avoir » la neutralise au chiffre d'affaires, mais inscrit un avoir que l'autre logiciel n'a jamais émis. Un retrait du miroir, distinct de l'avoir, serait un geste nouveau sur un livre tenu en ajout seul | ⬜ à trancher |
| ~~**Venu des lignes de factures** — « Corriger » ne touche pas au montant (il engage le chiffre d'affaires déclaré, et ce n'est pas ce qu'une reprise a de faux)~~ | ✅ 29/11 — il le touche désormais, tant que la facture n'est pas encaissée : voir la ligne suivante |
| **Factures avec un autre logiciel : l'écart entre la facture et le planning se voit et se corrige — demandé le 29/11** (décision 26). Constaté chez le propriétaire, ici en chiffres de démonstration : un mois à 21 jours au planning, une facture qui en comptait 22 ; l'écart d'une journée ne se voyait qu'en comparant deux nombres à l'œil. Une ligne couverte qui s'écarte porte « ▲ Écart avec le planning — facture 2 640 € · planning 2 160 € — +480 €, soit 1 j » (ambre, signe et mot, trait à gauche), et deux gestes : « Voir le planning de <mois> » (Activité, ce mois, vue mois) et « Corriger la facture » (le volet existant, qui corrige maintenant le montant HT, TVA selon le régime). Pastille « Écarts n » quand il y en a. Le bouton « facture hors planning » n'est pas fait | ✅ 29/11 (commits locaux, branche `ecart-facture`) — `ecartAvecLePlanning` (pur, dérivé, rien de stocké) : facturé − planning au centime par `euros`, sous le demi-centime rien ; seules les factures qui couvrent (ni annulée ni avoir ; complémentaire comprise) ; une facture qui couvre deux missions du même payeur se compare à la somme de leurs plannings ; en jours au demi-jour quand la ligne n'a qu'un tarif (« environ » quand la division ne tombe pas juste), rien sinon ; une ligne à émettre n'a pas d'écart. Tarifs lus sur les journées retenues, au tarif de la plage à sa date, dans le passage de `lignesDuPlanning`. Adresse `#/activite/planning-AAAA-MM`, un geste qui s'efface, la page remise en haut (sondé dans Chromium : arrivée sur mai 2026, vue mois, sans erreur). `corrigerFacture` corrige le montant et la TVA, **pas sur une facture encaissée** (livre en ajout seul, peut-être déclaré) : refus de l'écriture, et le volet ne propose pas le champ. **Schéma inchangé (29).** Entrée inchangée à l'octet (81 792, 79,88 / 80) ; écran différé le plus lourd 36,11 → 36,45 / 40 (Activité, le geste) ; lignes 4,3 → 5,3 Ko, facturier externe 6,2 → 8,0 Ko, volets 14,5 → 17,2 Ko, tous chargés à la demande. 19 mutations, toutes tuées ; une vingtième a survécu — un seuil du demi-centime qui doublait l'arrondi d'`euros` —, retiré. Démonstration du mode externe (script de captures seulement) : ses factures valent leur planning, sauf une recopiée avec une journée de trop. Captures `factures-externe`, `-corriger` (ouvert depuis l'écart), `-enregistrer`, Calme et Nuit, 1 440 et 390 px, relues — **à soumettre au propriétaire** : aucune maquette ne dessine ce signal |
| **Venu de l'écart** — le montant d'une facture **encaissée** ne se corrige pas (livre des recettes en ajout seul, période peut-être déclarée). Une facture recopiée avec un mauvais montant puis encaissée n'a donc pas de chemin propre : « Annuler par un avoir » la neutralise, mais la bonne ne peut pas reprendre son numéro (`numeroDejaPris` compte la facture annulée), et l'avoir n'existe pas dans l'autre logiciel. Les reprises historiques sont toutes dans ce cas | ⬜ à trancher par le propriétaire — avec « enregistrer l'avoir émis » et « retrait du miroir », plus haut |
| **Venu de l'écart** — pas de rappel « À faire » d'un écart sur le Pilote. Faisable **sans toucher l'entrée** : le calcul vit dans `selecteurs.lignes`, que « À faire » charge déjà à la demande, et le sujet irait dans `selecteurs.aTraiter` et ses libellés, tous différés. Non fait : un historique repris dont les factures ne collaient pas au planning ferait un rappel permanent, que rien ne referme quand la facture est encaissée (ligne précédente) | ⬜ à trancher par le propriétaire |
| **Venu de l'écart** — la règle « tarif de la plage à sa date, celui de la mission à défaut » est écrite trois fois : `valoriser` (prévision), `craDuMois`, et `tarifsDesJoursRetenus`. Les deux premières vivent dans l'entrée, à 0,12 Ko de son plafond : extraire `tarifDuJour` y ajouterait un export. Un test tient les deux dernières d'accord (le tarif unique d'une ligne retombe sur son montant) | ⬜ à placer — avec une extraction de l'entrée |
| **Venu de l'écart** — deux « écarts facture / planning » : celui du brouillon de FREEL (planning − facturé, par payeur, positif quand on a facturé moins) et celui des lignes d'un autre logiciel (facturé − planning, par groupe de lignes, positif quand on a facturé plus). Le mode FREEL ne devait pas changer dans ce lot ; le jour où il passe aux lignes, une seule notion | ⬜ à placer |
| **Venu de l'écart** — sur une ligne en écart à une seule facture, « Corriger la facture » (sur la ligne) et « Corriger » (sur la facture) ouvrent le même volet | ⬜ à soumettre au propriétaire |
| **Obligations : un prélèvement déclaré et pas encore passé est « En cours » — demandé le 29/11.** « Quand j'ai un prélèvement que j'ai déclaré et qui n'est pas encore payé, j'aimerais qu'il bascule dans une catégorie "en cours" et pas qu'il reste dans "à faire", parce que je n'attends plus que le paiement mais j'ai déjà fait toutes les démarches de mon côté. » | ✅ 29/11 (commits locaux, branche `obligations-en-cours`) — état `en_cours` au domaine : URSSAF déclarée, CA3 ou CA12 déposée (`PRELEVEE_SUR_DECLARATION`) → en cours jusqu'au jour du prélèvement compris, « à pointer » le lendemain, jamais en retard ; l'impôt garde sa règle, une saisie sans déclaration la sienne. Hors du titre, du rail et de « À faire » du Pilote ; **dans le dû** jusqu'au paiement noté. Écran : « ◐ En cours » neutre (signe dessiné), « Prélèvement attendu le … · déclarée le … », liste par palier (geste, en cours, à venir), ◐ sur la frise et dans sa légende, dossier « …, prélèvement attendu le … » avec « Enregistrer le paiement », `.ics` inchangé. Les `switch` sur l'état et le signe ne compilent plus sans le nouvel état (vérifié). 21 tests ajoutés, 21 mutations toutes tuées, exhaustivité éprouvée au compilateur ; entrée inchangée (79,88 Ko) ; captures Calme et Nuit, 1 440 et 390 px, relues (`obligations-en-cours*`, démonstration mise en scène au 20 juillet par le script) |
| **Venu de « en cours »** — à valider sur capture : ◐ plutôt que « → » (l'exemple de la demande) ; « en cours » nommé par la légende seulement quand la frise en porte un ; la liste rangée par palier et non plus par date seule (écart à la maquette) | ⬜ propriétaire |
| **Venu de « en cours »** — une période déclarée **après** sa limite passe « À pointer » le jour même de la déclaration (la date de l'appel est celle de la limite) : le retard se lit sur la déclaration (« 13 jours après la limite »), plus sur le paiement. Sous « À pointer », le bouton reste « Enregistrer le paiement » (l'impôt dit « Pointer le prélèvement ») | ⬜ à soumettre au propriétaire |
| **Venu de « en cours »** — que la déclaration URSSAF et la CA3 / CA12 valent ordre de prélèvement, débité à l'échéance, est pris de la demande du 29/11 : **non relu** sur une source officielle. Rien n'engage un montant (le dû reste celui des appels) ; si le débit passe plus tôt, la ligne reste « en cours » jusqu'à ce qu'on la pointe | ⬜ à relire — avec une source officielle datée |
| **Venu de « en cours »** — le dossier TVA dit « Déposée le » dans son geste et « Déclarée le … » dans sa phrase, comme la liste dit « Déclarée le » d'une CA3 faite : laissé tel quel, un mot à trancher pour toute la TVA | ⬜ connu, accepté |
| **Venu de « en cours »** — le caractère ◌ de « non suivi » souffre du même défaut que ◐ dans la légende (rendu minuscule par la pile de polices système, capture du 29/11) ; non touché dans ce lot | ⬜ à placer |
| **Venu de l'écart** — la démonstration n'est pas « au planning » : ses factures viennent du handoff, et passée en mode « autre logiciel » dans l'application, huit lignes sur neuf y signalent un écart. Le script de captures les aligne pour ses vues (`MONTANTS_DU_PLANNING`, relus sur capture : ils ne suivront pas un changement du planning de la démonstration) | ⬜ connu, accepté |

### Lot 48 — Mission enrichie et carnet de commandes

| Ligne | État |
|---|---|
| Champs de la mission : volume commandé (jours), préavis d'alerte de fin, période du contrat et reconduction, probabilité facultative d'un prospect ; migration qui descend dans la liste | ✅ 21/11 — schéma 27 : `joursCommandes` (demi-journées), `preavisFinJours` (`null` = 60 jours, `PREAVIS_FIN_PAR_DEFAUT_JOURS`), `reconduction.dureeMois` (`fin` = échéance de la période en cours, les suivantes dérivées), `probabilite` ; migration 26 → 27 dans chaque mission (`carnetDuSchema26`), reprise de l'ancienne version à `null`, bloc venu d'ailleurs refusé hors bornes ; formulaire : quatre champs, la probabilité au seul prospect ; démonstration et jeu d'essai au 27. *La « période du contrat » est `debut` → `fin`, sans champ de plus* |
| Carnet de commandes (jours, euros), fin de visibilité, couverture des mois à venir ; une mission sans fin se dit « sans fin fixée » | ✅ 21/11 — `calculs/carnetDeCommandes` (règles) et `selecteurs.carnet` (jours lus sur `planningsDuMois`, la source du CRA) : reste à produire (volume − jours faits, ou planning jusqu'à l'échéance, `refuse` « sans fin fixée »), carnet signé (prospect jamais compté), fin de visibilité, jours signés par mois (« 0 » tant qu'un contrat court, « — » au-delà) ; mutations : quatorze règles inversées, chacune fait tomber un test nommé |
| Écran Missions : frise sur douze mois, table (jours faits / commandés, facturé, encaissé, fin, état), filtres par statut | ✅ 21/11 — d'après `direction/activite.html` : titre « Couvert jusqu'au … », trois tuiles (tuile à tendance de la planche construite commune, `components/Tuile`), frise, bandeaux de fin et de reconduction, tableau filtré ; au téléphone, tuiles qui défilent, frise serrée, cartes ; le tableau bascule en cartes sur la largeur de SA carte (il débordait la page à 1 150 px). Aucun geste de l'ancienne liste perdu (`AUDIT-ANCIENNE-VS-NOUVELLE.md`, lot 48) |
| Fin de mission annoncée dans « À faire », au préavis choisi | ✅ 21/11 — sujet « à faire » sous Activité, « Préparer la suite » → `#/activite/mission-<id>` ; sort quand la fin est prolongée, la mission arrêtée ou la reconduction dite ; pastille du rail par la règle des compteurs |
| **Venu du lot 48** : le facturé d'une mission ne compte que les factures émises dans sa fenêtre de dates (`lignesDeMission`, et sa copie `dansLaFenetre` de `selecteurs.performance`) : une facture émise quelques jours après la fin n'est rattachée à rien — l'audit ponctuel du jeu d'essai, fini le 8 mai, facturé le 12, se lit « Terminée » sans facturé. Antérieur au lot, non corrigé ici | ✅ 21/11 (lot 50, phase A) — une seule fonction, `calculs/rattachementFactures` : la référence de commande quand la facture en porte une qu'une mission porte, l'avoir qui suit sa facture, sinon la période facturée (de la facture précédente au même client jusqu'à l'émission), aux seules missions signées. La copie de `selecteurs.performance` a disparu ; la suppression d'une mission lit la même règle. L'audit : 2 400 € facturés, « Terminée, soldée ». Mutations : six règles inversées, chacune fait tomber un test nommé. *Les lignes de la facture ne sont pas lues : leur désignation est du texte libre* |
| **Venu du lot 48** : « Devis envoyé le … » de la maquette, sous un prospect, demande un fait que le schéma n'a pas (la date du devis) ; l'écran dit « À partir de <mois> » à la place | ⬜ à trancher par le propriétaire : un cinquième champ, ou rien |

### Lot 49 — Trésorerie à douze mois

| Ligne | État |
|---|---|
| Douze mois glissants par défaut, bascule « année » pour relire le passé ; deux graphes alignés — le disponible, puis entrées et sorties — au lieu d'un | ✅ 21/11 — d'après `direction/tresorerie.html` : bascule « 12 mois à venir \| Année N » dans l'adresse (`#/tresorerie/annee`), elle remplace le sélecteur d'année ; mois courant + 11, trois mois constatés (le disponible de leur fin de mois recalculé depuis les faits de ce soir-là, `faitsAu`, jamais stocké) ; une seule projection (`etatProjection` étendu), lue par les deux vues ; la vue Année relit l'année civile, avec la capacité de versement (versé dans la barre). Cascade du solde et « Ce qui est dû » en tête, le détail des enveloppes à un clic, banque en pied |
| Le point bas annoté ; le versement tenable en titre | ✅ 21/11 — « Tu peux te verser 1 896 € par mois jusqu'en mai 2027 » ; point bas = le mois le plus bas, versement déduit (`pointBas`), « point bas · 2 471 € en mai » ; pic annoté ; infobulle au survol, au doigt et au clavier ; « Voir en tableau » avec « Dans un an » et les hypothèses |
| Les charges posées à leur date d'échéance dans le solde prévu | ✅ 21/11 — le dû naît à l'encaissement (inchangé) et quitte le compte à sa date : URSSAF, formation et versement libératoire à la limite de la déclaration de leur période, impôt au barème à ses prélèvements, TVA à sa déclaration (lue sur les obligations), CFE avec son avis ; solde − dû = disponible chaque mois ; le dû d'aujourd'hui se retrouve en entier dans ce calendrier (test sur la démonstration et le jeu d'essai). La phrase « Charges retenues sur chaque encaissement : 15 % » devient « le dû grandit de 15 % de chaque encaissement … et quitte le compte à l'échéance de sa déclaration » |
| Deux « et si », sur des faits : compter les prospects ; arrêter une mission à une date | ✅ 21/11 — des faits changés en mémoire (`faitsDuScenario`), le même calcul ; prospect compté en entier, jamais pondéré ; l'arrêt coupe le planning après la date ; seconde courbe en tirets, titre au conditionnel, « Sans « et si » : … » ; état d'écran, remis à zéro en quittant l'écran. La démonstration donne un rythme au prospect « Catalogue produits » (il n'en avait pas) |
| Franchissement des seuils par le pipeline (factures émises, planning au délai de paiement) ; jours facturables avant le seuil | ✅ 21/11 — « Tes seuils de l'année », trois anneaux de la planche : « par ce qui est émis et signé : franchi en août 2026 », le rythme de l'encaissé à côté (inchangé), « ◇ encore 29 jours facturables » au tarif moyen des missions signées de l'année, refusé avec motif sans tarif. Placement sans maquette, à montrer |
| Décision 24 : la part gardée se fond dans la réserve. Retirer le fait `partGardeeAuVersement` et son réglage ; la migration ne convertit pas un pourcentage en montant (il n'y a pas d'équivalent exact) : elle le retire et l'écran le dit une fois, avec la réserve à relever si l'utilisateur gardait plus ; la carte « Tu peux te verser » montre alors le seul « à te verser » | ✅ 21/11 — schéma 28 : la migration retire le champ et pose `entreprise.partGardeeRetiree` (le pourcentage) quand il valait plus que 0 ; bandeau « Tu gardais 10 % de chaque versement… », « Relever ma réserve », « Compris » ; curseurs retirés (Trésorerie, Réglages › Réserve) ; reprise de l'ancienne version : rien à dire ; démonstration au 28, jeu d'essai au 28 (10 %) |
| Composant commun « barre de répartition » de la planche (`e-split`), venu du lot 51, construit ici avec son premier usage : « Ce qui est dû », une barre par charge | ✅ 21/11 — `components/BarreRepartition`, et la jauge de seuil de la planche, `components/AnneauSeuil` |
| **Venu du lot 49** : au barème, l'impôt sur les encaissements à venir n'entre pas dans la projection (le taux de charges ne porte que la formation) ; les entrées prévues sont hors taxes, comme le pipeline l'a toujours été — pour un redevable de la TVA, le solde prévu est bas entre l'encaissement et la CA3 | ✅ 21/11 (lot 50, phase A) — l'impôt : lu sur la provision de l'année (`resteSurEncaissementsAVenir`, au prorata des mois ; l'année suivante au taux moyen de l'année), retiré du disponible à l'encaissement, sorti avec le solde de son année à l'automne suivant, sur le même calendrier que la part déjà due. La TVA : celle des factures émises, le taux normal du barème pour le planning (rien pour un client hors de France), entrée avec l'encaissement, sortie à la CA3 ou à la CA12 qui couvre son mois (lue sur les obligations) ; entrées de la Trésorerie TVA comprise, mois constatés aussi. Franchise et versement libératoire : inchangés (la démonstration garde 1 896 €). Jeu d'essai au 15/12 : 4 551 → 3 770 € par mois. Mutations : neuf corrections inversées, chacune fait tomber un test nommé. *Reste* : un franchissement de TVA seulement prévu par le pipeline ne fait pas porter de TVA aux encaissements qui le suivent |
| **Venu du lot 49** : « Tes seuils de l'année » et la vue Année n'ont pas de maquette — faites dans le style de la planche, à montrer au propriétaire sur capture | ⬜ à valider |

### Lot 50 — Ce que je gagne vraiment

| Ligne | État |
|---|---|
| Bénéfice net après impôt de l'année (ex-« net de poche »), composition au clic ; « avant impôt » quand l'impôt n'est pas calculable | ✅ 29/11 — à l'écran : `beneficeNetDeLAnnee` (identifiants `netDePoche*` → `beneficeNet*`, même calcul que le 21/11 : encaissé HT − cotisations et formation (la règle du dû) − impôt (versement libératoire, ou provision de l'année au taux de l'année) − CFE (avis saisis) − dépenses (coût réel)) ; démonstration 18 077 €, « soit 3 013 € par mois, de janvier à juin » ; l'année se choisit en tête de la carte (2025 : 5 720 € encaissés). « Avant impôt » en `hypothese`, l'impôt à `null`, jamais à zéro. Le mois lissé et le taux en tuile ne s'affichent pas : la répartition dit chaque part en % et en € (« 15,2 % prélevés ») ; le mois lissé reste la mesure des charges fixes d'un mois ordinaire |
| Bénéfice net projeté au 31 décembre, par la même règle | ✅ 29/11 — `beneficeNetProjete` : l'encaissé plus l'attendu de l'année (`encaissementsAttendusDetailles` : factures envoyées à leur échéance, planning signé au délai du client), chaque euro au taux légal de SON mois, l'impôt au taux de l'année, les dépenses payées plus celles des mois entiers restants à la moyenne de la Trésorerie (`depensesMoyennesRecentes`, 100 €), la CFE seulement avec un avis (sinon « ◇ Sans la CFE 2026 : son avis arrive en novembre ») ; démonstration ≈ 33 900 €, 2 825 € par mois, sur 42 090 € |
| Chaque part de la répartition ouvre ce qui la compose | ✅ 29/11 — volet au bureau, panneau au téléphone ; segments de la barre (`BarreRepartition` avec `onOuvrir`) et lignes de légende de 44 px. Cotisations au taux légal de chaque mois, constatés puis à venir, fin de l'ACRE marquée (`cotisationsMoisParMois`) ; dépenses **par poste** (même libellé, même fournisseur ; « chaque mois depuis » par `depensesRecurrentes`) (la catégorie du lot 39 ne sert pas de clé : `depensesParPoste`) ; impôt et sa méthode (`detailImpot`, la `Resolution` du barème) ; CFE : l'avis, « exonérée » l'année de création ou « pas encore d'avis » (`cfeDeLAnnee`, régime du barème) ; formation ; l'équation du bénéfice. Chaque détail retombe sur sa part (tests) |
| Réalisé et encaissé, mois par mois, sur l'année en cours | ✅ 29/11 — `realiseEtEncaisse` ; le réalisé d'un mois sans planning reprend son facturé (`moisEnChiffres.realise` ; février de la démonstration : 2 080 €) ; l'attendu en pointillé ; graphe focusable, « Voir en tableau » |
| Plafond de la micro-entreprise : l'année projetée contre le plafond, jours à travailler ou à poser, alerte des deux années | ✅ 29/11 — `plafondDeLAnnee` lit `seuilsDeLAnnee` : **la carte « Tes seuils » de la Trésorerie compte ses jours à la même règle** (83 jours, et non plus 122 ; test d'accord) ; `joursAPoserSousLeSeuil` (arrondi au-dessus) ; l'an passé contre son plafond proratisé (2025 : 5 720 € sous 19 585 €) ; « ◇ 2025 au-dessus », « ▲ Deux années au-dessus : sortie le 1ᵉʳ janvier N+1 » ; 29/11, vérifié sur les données réelles (hors dépôt) : quand le dépassement vient de factures déjà envoyées, les « jours à poser » sont refusés — l'écran dit le dépassement en euros et que poser des jours n'y change rien (`HORS_DE_PORTEE`, test nommé, mutation tuée) |
| Sur une journée facturée, par mission active (trois au plus), et dès la fin de l'ACRE | ✅ 29/11 — `journeeFacturee` : 520 € → 430 € (364 € dès octobre), 480 → 396 / 335, 460 → 379 / 320 ; dépenses d'un mois ordinaire à la journée facturée (614 € sur 56,5 journées) ; détail euro par euro au clic |
| Jours nécessaires par mois, tarif plancher, objectif exprimé en net — au taux légal de chaque mois à venir | ✅ 29/11 — douze mois glissants à partir du mois qui vient (`tauxLegalDuMois`) : 5,6 jours jusqu'en septembre, 6,6 dès octobre (2 803 € / 3 301 € de CA par mois) ; plancher 149 € sur 254 jours ; 72 000 € → ≈ 4 435 € par mois. Les dépenses et la CFE d'un mois ordinaire y sont |
| Encours par ancienneté ; comparaison avec l'an passé | ✅ 29/11 — à l'écran (« Ce qu'on te doit », « Par rapport à l'an passé ») |
| L'écran Activité › Analyse, d'après la maquette `direction/analyse.html` | ✅ 29/11 — maquette v2 validée (PR #376), codée ; l'onglet arrive dans son propre morceau (Activité : 36,45 → 33,81 Ko ; Analyse 25,3 / 24,7 / 13,5 / 8,1 Ko, l'entrée inchangée à 79,88 Ko) ; le vide sous le chiffre héros, relevé sur la maquette, est corrigé ; écarts dans `AUDIT-REDESIGN-V1.11.md` (29/11) |
| **Venu du lot 50** : le « tarif effectif » de « Ce qu'une journée te rapporte » (`tarifDeLaJournee`) se lisait trop bas tant que l'année n'était pas finie | ✅ 29/11 — retiré avec sa carte (décision 27) : `tarifDeLaJournee` et `calculs/tjm` supprimés ; le tarif des contrats reste, seul (`tarifDesContrats`) |
| **Venu du lot 50 (PR 2)** : la composition d'un mois (réalisé par mission, encaissé facture par facture, au clic sur un mois) est partie avec « Facturé et encaissé », comme la maquette v2 le dit. Aucun autre écran ne donne l'encaissé d'un mois facture par facture, ni le total facturé de l'année | ⬜ à confirmer par le propriétaire : retrait voulu, ou un détail du mois au clic sur le graphe |
| **Venu du lot 50 (PR 2)** : « Ce que le mois devrait rapporter » (prévu au rythme contre retenu, par mission) n'est pas dans la maquette, ni dans ce qui part, ni dans ce qui reste | ⬜ à trancher : gardé en pied de l'Analyse, dans son ancien habillage ; sa place naturelle serait le Planning (« Le mois en chiffres ») |
| **Venu du lot 50 (PR 2)** : deux moyennes de dépenses — celle de la Trésorerie (six derniers mois, TTC, 100 €) pour les dépenses à venir du projeté, celle d'un mois ordinaire (douze derniers mois entiers, coût réel, 77 €) pour ce qu'il te faut et la journée facturée — comme la maquette les compose | ⬜ à unifier : une notion, deux nombres |
| **Venu du lot 50 (PR 2)** : la règle « téléphone » (`max-width: 760px`) vit en double — `ui/useTelephone` (Analyse) et la copie privée d'Obligations | ⬜ à réunir quand Obligations sera touché |

### État de reprise (29/11) — à lire en premier par la session qui reprend

**Fait et poussé.** Lot 50 entier : maquette v2 validée (PR #376), écran codé et fusionné (PR #377), avec le correctif
« pose N jours » refusé quand le dépassement du plafond vient de factures déjà envoyées (vu sur les données réelles,
hors dépôt). Factures en mode « autre logiciel » : lignes par mois et par mission (PR #373), écart facture / planning
(PR #375, décision 26). **Sur la PR #378, encore ouverte** : le réglage du conseiller (`.claude/settings.json`) et
« Obligations : un prélèvement déclaré et pas encore passé est « En cours » » (ligne du 29/11 plus haut), cinq
commits, `npm run verifier` vert en local (3 782 tests), captures relues (`obligations-en-cours`, `-dossier`).

**Reste, dans l'ordre.**
1. PR #378 : attendre la CI ; montrer au propriétaire la capture « En cours » et ses six points à valider (écrits dans
   la ligne du 29/11 : signe ◐ plutôt que →, légende, ordre par palier, prélèvement en tête de ligne, libellé
   « Enregistrer le paiement », période déclarée après sa limite « à pointer » dès le dépôt) ; retirer « [EN COURS] »
   et lui dire de fusionner. Source officielle à relire : que la déclaration URSSAF du micro-entrepreneur et la CA3
   valent ordre de prélèvement débité à l'échéance (repris de sa demande, pas encore sourcé).
2. Lot 52 (le Pilote), puis la suite du tableau d'ordre. **Budget d'entrée : 79,88 / 80 Ko, 124 octets de marge** —
   le Pilote est dans l'entrée : extraire avant d'ajouter, ne jamais relever.

**Questions posées au propriétaire, sans réponse au 29/11.**
- Analyse : remettre ou non l'encaissé d'un mois facture par facture et le total facturé de l'année (partis avec
  « Facturé et encaissé ») ; garder ou retirer « Ce que le mois devrait rapporter » (pied de l'Analyse, ancien
  habillage).

**Gestes laissés au propriétaire sur ses propres données (rien à coder).** Vider « Option pour la TVA depuis »
(Réglages › Fiscal) : il n'a pas opté, il a franchi le seuil majoré, et l'application calcule seule le bon mois ;
le champ saisi un mois trop tôt l'emportait. Corriger ses factures reprises (vrai numéro, vraie date) et joindre
leurs PDF ; regarder l'écart d'un mois de 2025 entre planning et facture. Côté Supabase : fermer les inscriptions,
ajouter l'adresse de l'application aux « Redirect URLs » (mot de passe oublié).

**Pièges et sondes.**
- Vérifier sur les données réelles : seulement avec son accord dans la conversation, copie dans le dossier temporaire
  de la session, jamais dans le dépôt ; une sonde = un test temporaire `src/zz-*.test.ts` qui écrit son résultat hors
  dépôt, supprimé aussitôt. C'est ainsi qu'ont été trouvés les doublons de factures et le faux « pose N jours ».
- Les sous-agents en worktree touchent la limite d'utilisation : leur faire commiter ce qui est vert au fil de l'eau,
  les reprendre par message après la levée ; intégrer leurs commits par cherry-pick sur la branche.
- `captures-app/` n'est pas suivi par git : les captures de l'application se relisent, elles ne se versionnent pas.
- Une seule branche de travail : une PR à la fois ; ne pas empiler un lot sur une PR ouverte sans rebase après fusion.
- **Règle 6 à signaler au propriétaire** : le commit a76c17a porte une ligne `Co-Authored-By` avec un nom de modèle,
  et `.claude/settings.json` un identifiant de modèle ; la règle 6 exclut l'un et l'autre du dépôt. Rien n'a été
  réécrit (historique partagé) : c'est à lui de trancher.

### Lot 52 — Le Pilote en quatre réponses

**Plan arrêté le 4/12 (composition : `AUDIT-PRODUIT-ET-INTERFACE.md` §8.2 pour le bureau, `pilote-telephone.html` pour le téléphone ; `planche.html` n'est qu'un échantillon de composants, pas la mise en page).** Ordre des tranches, un commit chacune, entrée mesurée à chaque tranche :
1. Inventaire de ce que le Pilote montre et permet aujourd'hui, avec la place de chaque élément dans le nouveau Pilote (ou l'écran qui le porte déjà) — écrit dans `AUDIT-GRAPHES-ET-INDICATEURS` avant de supprimer quoi que ce soit.
2. Héros seul dans l'entrée : chiffre, `BarreRepartition`, versement tenable, « Verser ».
3. Quatre cases différées, hauteur réservée : douze mois, activité, échéances, à faire.
4. Gestes du téléphone ; retrait des actions rapides (à écrire dans `AUDIT-ANCIENNE-VS-NOUVELLE`).
5. Liens du flux vers `#/obligations/<id>`.
**À vérifier en parallèle (n'empêche pas le lot)** : la source officielle disant que la déclaration URSSAF et la CA3 valent ordre de prélèvement à l'échéance — si le débit peut tomber après, « à pointer le lendemain » (lot « En cours », fusionné) est faux et passe avant le design.

| Ligne | État |
|---|---|
| En tête, seul : ce que tu peux te verser, avec l'équation du solde en une barre et le versement tenable | ✅ 4/12 — `Pilote.heros`, `Pilote.cases` (`DroiteDuHeros`) ; un dû qui dépasse le solde se dit, sans barre |
| Quatre cases : douze mois, activité (carnet, couverture), prochaines échéances, à faire | ✅ 4/12 — différées, grille 2 × 2 |
| « À faire » porte le client et le montant sur chaque ligne ; il remplace les actions rapides ; les remarques automatiques y entrent par des règles écrites | ◐ montant et client (quand il est seul en retard) y sont ; les remarques automatiques (lot 36) restent à écrire ; la ligne est compacte comme la maquette depuis le 6/12 (tuile et « levier → » retirés, propriétaire) |
| Sur téléphone : les gestes fréquents (ma journée, achat en photo, compte rendu, facture du mois) sous le chiffre | ✅ 4/12 |
| Composants communs de la planche : carte héros (`e-hero`), tuile à tendance (`e-tile`) | ◐ barre de répartition et tuile à tendance existent (lots 48-49) ; le héros reste local au Pilote, la tuile n'y est pas reprise |
| **Venu du lot 53** : les trois lignes du flux mènent au dossier de leur obligation | ◐ le flux est à la Trésorerie ; la case « échéances » mène à Obligations (pas d'identifiant de dossier sur les lignes du dû) |
| **Écarts à faire valider par le propriétaire** | ✅ 6/12 — tranchés : (1) plus de commande de mois à la Trésorerie, fait (#398), les périodes iront à l'Analyse (lot 52 quater, planche) ; (2) doublon retiré, fait (#398) ; (3) acté. Énoncé d'origine : (1) le navigateur de mois vit à la carte du flux de la Trésorerie, qui porte donc deux commandes (bascule de vue, mois du flux) ; (2) la Trésorerie répète « À te verser » et un second « Verser » dans la carte du flux — à retirer de `FluxCard` ; (3) actions rapides retirées, plus de personnalisation |
| Entrée mesurée | ✅ 79,88 → 69,84 Ko ; `npm run verifier` vert |

### État de reprise (4/12) — à lire en premier par la session qui reprend

**Fait et fusionné.** PR #378 (« En cours » des Obligations, réglage du conseiller) et PR #379 (lot 52, le Pilote : héros seul, quatre cases différées, gestes du téléphone, flux du mois déménagé à la Trésorerie avec ses gestes, actions rapides et carte Santé retirées ; entrée 79,88 → 69,84 Ko). La branche est alignée sur `main`, aucune PR ouverte.

**Reste du lot 52 (le propriétaire a fusionné sans répondre aux trois questions ; les traiter comme ouvertes).**
1. ✅ 6/12 (lot 52 bis, #396) — Échéances : « ≈ » et état de déclaration. Fait autrement que prévu : la case lit les obligations (`aDeclarerAPayer`), pas un drapeau ajouté à `LigneDuDu`, qui n'a pas d'état de déclaration.
2. ✅ 6/12 (#398) — « À faire » en ligne compacte, tuile et « levier → » retirés (propriétaire).
3. Carnet : la case Activité dit « 23,5 jours à produire », la maquette « 46 jours signés » — deux notions, à arbitrer avec le propriétaire.
4. ✅ 6/12 (#398) — doublon retiré de `FluxCard` ; l'impôt à mettre de côté sous « Ce qui est dû ».
5. ✅ 6/12 — le Pilote et la Trésorerie disent l'instant t (2a fait, #398) ; les périodes de l'Analyse et la vue Année : **faits au lot 52 quater (#399)** — Exercice · Trimestre · Mois · Depuis la création, la vue Année dans l'Analyse, la Trésorerie sans commande de période.
6. Tuile à tendance et carte héros communes (`e-hero`) non reprises : le héros est local à `Pilote.heros`.

**Questions posées au propriétaire le 6/12, en une fois (sans réponse à ce jour)** : (a) point 3, « jours à produire » ou « jours signés » ; (b) point 5 et écart (1), une commande de période au Pilote, deux à la Trésorerie ; (c) point 4, loger « à mettre de côté pour l'impôt » dans « Ce qui est dû » avant de retirer le doublon de `FluxCard` ; (d) écart (3), actions rapides et leur personnalisation retirées ; (e) point 2, retirer la puce et la note « levier → » d'« À faire » pour rejoindre la ligne compacte de la maquette (état en tête de la sous-ligne, contexte jamais tronqué).

**Réponses du propriétaire (6/12, verbatim)** et ce qu'elles impliquent :
- (a) ✅ #399 — « Je préférerai voir mon pourcentage global d'occupation sur la période (l'année) couplé à mon ÇA collecté +projection » → la case Activité du Pilote change : occupation de l'année, CA encaissé, projection. **Planche à soumettre avant le code** (lot 52 quater) : définitions et sources écrites (occupation = le calcul d'« Occupation du mois » étendu à l'année — jusqu'à aujourd'hui ou année entière, à faire trancher ; encaissé BNC ; projection = la source déjà lue par le Pilote et l'Analyse).
- (b) ✅ #399 (2b) — « ok le pilote me donne une image à l'instant t. La trésorerie aussi normalement mais dans l'analyse je dois pouvoir gérer les périodes » → **2a fait** (#398) : plus de commande de mois sur la carte du flux. **2b à dessiner** (lot 52 quater) : la vue Année de la Trésorerie et la période de toute l'Analyse — « gérer les périodes » à préciser sur la planche (année seule ? mois, trimestre ? toutes les cartes ?). La vue Année reste en place jusque-là (elle porte la capacité de versement).
- (c) « ok » → fait (#398) : « À te verser » et « Verser » retirés du flux ; l'impôt à mettre de côté sous « Ce qui est dû » ; « il manque … pour ton besoin » dans la carte du solde.
- (d) « ok » → acté : les actions rapides et leur personnalisation restent retirées.
- (e) « ok » → fait (#398) : « À faire » en ligne compacte, sans tuile ni « levier → » ; trois conseils entrés dans le contexte.
Tout est consigné dans les trois inventaires (`AUDIT-GRAPHES-ET-INDICATEURS` 4/12, `AUDIT-ANCIENNE-VS-NOUVELLE` 4/12, `AUDIT-REDESIGN-V1.11` 4/12).

**Ensuite, dans l'ordre :** lot 54 (Graphiques), lot 55, lot 47 (facture électronique, **avant le 01/09/2027**), etc. — voir le tableau d'ordre. Budget d'entrée libre : environ 10 Ko.

**À vérifier, non bloquant.** La source officielle disant que la déclaration URSSAF du micro-entrepreneur et la CA3 valent ordre de prélèvement débité à l'échéance (le code « En cours » fusionné en dépend : si le débit peut tomber après l'échéance, « à pointer le lendemain » est faux). Non sourcée à ce jour.

**Pièges.**
- L'horloge du poste est en décembre 2026 : un test qui lit `new Date()` sans figer l'horloge casse (vu sur `Outils.cra.test.tsx`, corrigé). Toujours figer l'horloge dans un test.
- Une capture pleine page cache les gestes du téléphone derrière la barre d'onglets fixe ; ils sont dans le DOM (test nommé).
- `BarreRepartition` rend `role="img"` hors mode ouvrable, pas `group` : un test qui cherche `group` ne tient rien (une mutation l'a montré).
- `captures-app/` n'est pas suivi par git ; le contrôleur visuel (`.claude/agents/`) relit ces captures, trois passages ont été nécessaires sur le Pilote.
- Règle 6 à signaler (inchangé) : le commit a76c17a porte un `Co-Authored-By` avec un nom de modèle et `.claude/settings.json` un identifiant de modèle ; rien n'a été réécrit.

### Lot 54 — Graphiques

| Ligne | État |
|---|---|
| Palette des charges validée au script dans les deux thèmes ; un état se dit en un signe et un mot ; les couleurs d'état ne servent jamais de série | ✅ 6/12 (#403) — la liste de « Ce qui est dû » suit l'ordre de la barre (impôt, URSSAF, TVA, CFE : `enOrdreDuDu`, commit 2c19bfa) ; test « nomme l'impôt et l'URSSAF sous la barre du dû, et la liste suit l'ordre de la barre », qui tombe quand le tri est retiré (mutation rejouée le 6/12). 6/12 (#400) — impôt et TVA **nommés** sous les barres du dû (décision du propriétaire). 4/12 — `verifier:palette` (daltonisme, quatre thèmes) : voisines de l'empilement au-dessus de la cible ; **impôt/TVA se confondent en protanopie** (ΔE 1,9 en sombre) : le script ne garde que les voisines de l'empilement, or l'écran pose parfois impôt contre TVA (URSSAF à zéro) et la barre du héros du Pilote ne nomme pas ses segments violet et bleu — **écart ouvert, à trancher avec le propriétaire** (nommer ou re-nuancer) ; mutation : TVA posée sur l'ambre → échec nommé. Vert = « à toi », ambre = seuil, comme la maquette ; aucun état n'est une série |
| Enveloppes en liste (repliée quand tout est couvert) ; plus de donut | ✅ 6/12 (#403) — **la maquette validée tranche, pas l'audit §8.4** : `design/direction/tresorerie.html` montre « Ce qui est dû » en quatre lignes sans barre de couverture, pastille « ● Tout est couvert » en tête, sans repli — le défaut E13 (cinq barres pleines sur 380 px) disparaît avec les barres ; le détail par nature est à un clic (`Tresorerie.du.detail.tsx`), et les quatre lignes restent même à zéro (une ligne qui disparaît fait croire que la dette n'existe pas). Historique : 4/12 — aucun donut dans le code (`AnneauSeuil` jauge un seuil) ; liste faite au lot 49 ; **le repli « quand tout est couvert » n'a pas été constaté** |
| Chaque graphique lisible à 390 px ; aucun texte sous 12 px hors étiquettes d'axe | ✅ 4/12 — **vu en relisant la capture : la Trésorerie débordait de 32 px à 390 px sur la démonstration** (pastille « encore 83 jours facturables… » en `nowrap`) — corrigé ; le responsive du dépôt, à compte vide, ne pouvait pas le voir. À 12 px, « À te verser » passe sur deux lignes dans la troisième colonne de la carte du flux (se règle avec le point 4 du lot 52) — `verifier:graphes` mesure le rendu (corps × échelle du SVG) sur sept écrans et deux thèmes ; l'axe se déclare par `data-axe`. Le calendrier du planning (cases de 8 à 11 px), les listes et pastilles ne sont pas des graphiques : **reportés au lot 30** |

### Lot 55 — Listes, formulaires, clôture du mois

#### État de reprise (4/12, fin d'après-midi) — à lire en premier par la session qui reprend

**DEMANDE REÇUE PAR RAPPEL PROGRAMMÉ (4/12, 17 h 46 UTC), transmise par la session précédente — NON CONFIRMÉE en conversation, à confirmer auprès du propriétaire AVANT tout code irréversible.** Elle passe avant le reste du lot 55 (le faux avant le laid), dans un lot à part avec sa propre PR « [EN COURS] ». Mots du propriétaire, tels quels : (1) « Dans l'onglet pilote, il y a juste besoin de l'info principale qui est de savoir combien j'ai d'argent à moi sur le compte. Et après au pire, au clic dessus, ça m'amène sur trésorerie, et dans trésorerie j'ai le découpage de la somme totale de mon compte et de la répartition où je retrouve la valeur de ce qui est à moi et de toutes les provisions […] » (2) « Tu as le suivi de mes dépenses, je les renseigne toutes dans obligations. » (3) « C'est quoi ce truc "ce solde était vrai le" ? […] Il te faut juste le montant de mes factures et le moment où je les reçois, le montant de toutes mes provisions et quand ça sort du compte, le montant de mes versements doivent être stockés aussi quelque part et doivent être comptabilisés. » Constat : son solde affiche 92 160 € (faux). Diagnostic (`domain/calculs/solde.ts` l. 296-325) : avec `soldeInitialAu === null`, recettes, dépenses et échéances retenues = [] ; le solde vaut le solde saisi tel quel — rien de ce qu'il enregistre dans Obligations ne le fait bouger.
Cahier des charges transmis : **A** Pilote : ne garder que « Tu peux te verser », au clic vers `#/tresorerie` (plus de fenêtre de composition), retirer barre d'équation, légende de quatre montants et ligne du besoin mensuel ; garder tenable, « Verser sur mon compte » et la phrase du disponible négatif. **B** Trésorerie : découpage complet (solde, ce qui est à lui, une ligne par provision par nature, même à zéro). **C** Solde dérivé des faits seuls, ancre = `entreprise.debutActivite` (veille du premier jour : la comparaison est « strictement après ») ; **irréversible** — ne pas réinterpréter en silence un `soldeInitial` existant : un choix affiché UNE fois et confirmé, avec ce qu'il implique. **D** Versement = un fait (revirement : l'audit du 13/08 l'avait refusé pour le double comptage avec le relevé ; sans relevé, aucun moyen d'en saisir un) : saisie date + montant, schéma +1 et migration (`sansContrepartie: 'remuneration'` → versement rapproché), test nommé « solde identique avant et après migration » éprouvé par mutation, source unique pour `remunerationDuMois` et « Déjà versé ». **E** Saisie rapide en série de paiements passés d'échéances. **F** Dire à l'écran la limite (frais bancaire ou paiement non saisi = dérive ; avec un relevé importé, afficher l'écart avec la banque). **G** Questions à poser au propriétaire : combien y avait-il sur le compte le jour du début d'activité ? « L'argent à moi » = le disponible (solde − dû) ou le versable (moins la réserve) ? Consigne annexe reçue de la même façon : consulter le conseiller Opus pour toute réflexion et lui faire valider tout ce qui engage (cahier des charges, schéma, calcul, avant de déclarer fini) — à faire figurer parmi les règles si le propriétaire la confirme.

**Fait et fusionné.** Lot 54 (PR #380 : `verifier:palette`, `verifier:graphes`, texte de graphique ≥ 12 px mesuré au rendu, débordement de la Trésorerie à 390 px corrigé). Lot 55, deux PR fusionnées (#381, #382) : les opérations du relevé dans l'ordre des dates (test nommé) et **trois maquettes** dans `docs/design/direction/` : `cloture-du-mois.html`, `factures-liste.html`, `simulateurs-colonnes.html`. La branche est alignée sur `main`, **aucune PR ouverte**.

**Décision du propriétaire reçue en conversation (4/12) : « OK pour tout »** — les trois maquettes sont validées, avec mes réponses à ses trois questions : (1) clôture : l'ordre des quatre étapes tient (journées, comptes rendus, factures, déclaration), l'envoi du compte rendu par courriel **reste au lot 44** (PDF seulement ici) ; (2) factures : **une action visible par ligne selon l'état** (brouillon → reprendre ; envoyée → enregistrer le règlement ; en retard → relancer ; encaissée → aucune), le reste dans le détail au clic, cibles de 44 px au téléphone ; (3) simulateurs : saisie à gauche / résultat collant à droite au bureau, **bandeau de résultat collant au-dessus de la saisie au téléphone**, même gabarit pour les trois simulateurs (versement libératoire, CFE, impôt).

**Reste : CODER les trois écrans, d'après les maquettes** (une PR, « [EN COURS] » au premier commit, ouverte dès le premier commit ; ou une PR par écran si le budget d'entrée l'exige). Chaque état de la clôture se **dérive** (invariant 2 : rien de stocké) à partir des journées, des comptes rendus, des factures et des déclarations existants ; ne rien inventer de nouveau dans `faits`. Reste aussi la ligne « pièce autre » (Pièces à fournir) du même lot. Puis mettre à jour les trois inventaires, regénérer et relire les captures (390 px et bureau, calme et nuit), contrôle visuel, `npm run verifier` complet sur la tête finale, CI verte, retirer « [EN COURS] » et DIRE au propriétaire de fusionner.

**Ensuite, dans l'ordre :** lot 47 (facture électronique, **avant le 01/09/2027** : commencer par relever sur une source officielle ce que la plateforme accepte), puis 37, 39, 40… voir le tableau d'ordre. Budget d'entrée libre : environ 10 Ko (les écrans arrivent à la demande : une nouvelle page = son propre morceau).

**Écarts ouverts à ne pas oublier (au propriétaire).**
- Palette : impôt/TVA se confondent en protanopie (ΔE 1,9 en sombre) ; l'écran les pose parfois côte à côte (URSSAF à zéro dans une barre empilée) et la barre du héros du Pilote ne nomme pas ses segments violet et bleu — **tranché le 6/12 : nommer** — fait au lot 54 bis (#400), noms sous les segments de 15 % et plus ; reste : la légende de « Ce qui est dû » ne suit pas l'ordre de la barre.
- Lot 52 (sans réponse) : « 23,5 jours à produire » contre « 46 jours signés » (Carnet) ; carte du flux qui répète « À te verser » ; Pilote sans commande de période. Lot 50 : l'encaissé d'un mois facture par facture dans l'Analyse, et « Ce que le mois devrait rapporter ».
- « Enveloppes en liste, repliée quand tout est couvert » : le repli n'a pas été constaté (◐ au lot 54). — Clos le 6/12 (#403) : la maquette validée n'a pas de repli.
- Règle 6 : le commit a76c17a porte un `Co-Authored-By` avec un nom de modèle, et `.claude/settings.json` un identifiant de modèle ; rien n'a été réécrit.

**Pièges.**
- `cd app && npm ci` d'abord (rien n'est installé dans un conteneur neuf) ; `npm run build` avant `verifier:graphes` / `verifier:responsive`. `verifier` complet : plus de 120 s — le lancer en arrière-plan.
- Fige l'horloge dans tout test et toute sonde : le poste est en décembre 2026, la démonstration au 10 juin 2026.
- La responsive du dépôt tourne à **compte vide** : elle ne voit pas un débordement qui n'apparaît que sur la démonstration (la Trésorerie débordait de 32 px). `verifier:graphes` mesure la largeur sur la démonstration pour sept écrans ; y ajouter les écrans touchés.
- Un `capturer-app.mjs` lancé en arrière-plan garde le port 4174 : passer `--port=<libre>`, ou tuer `vite preview`.
- Une capture pleine page cache le milieu derrière la barre d'onglets fixe : relire la carte seule (`locator(...).screenshot()` avec la barre masquée).
- `captures-app/` n'est pas suivi par git ; les maquettes se rendent avec Playwright (`file://…`).
- Après une fusion de PR, tout commit poussé ensuite n'est pas dans cette PR : rebaser sur `origin/main` (force-with-lease permis) et ouvrir une nouvelle PR.


| Ligne | État |
|---|---|
| Factures en table dense, une action visible par ligne, le reste dans le détail | ✅ 6/12 (PR #404) — **vraie table à en-têtes** au bureau, et pour « Sans mission » avec un autre logiciel ; en retard, la rangée dit toujours si la facture est partie (« jamais marquée envoyée », test nommé, mutation) (`role` posés à la main : au téléphone la rangée redevient une carte, et une table sans affichage de table perd ses rôles), cartes à 390 px, captures relues ; tests de pagination recomptés sur les rangées de facture seules (mutation de la page : trois tests tombent). Voir `AUDIT-REDESIGN-V1.11.md` pour les écarts assumés. 4/12 — **codé** (PR #383) : `design/direction/factures-liste.html`. (Maquette : table au bureau, cartes au téléphone.) L'action visible suit l'état (brouillon → reprendre, envoyée → enregistrer le règlement, en retard → relancer, encaissée → aucune) ; revoir, corriger la date, avoir et pièce jointe passent dans le détail au clic. À valider : cette correspondance état → action |
| Simulateurs en deux colonnes : saisie à gauche, résultat à droite | ✅ 4/12 — **codé** (PR #383) : `design/direction/simulateurs-colonnes.html` (bureau : saisie à gauche, résultat collant à droite ; téléphone : le résultat en bandeau collant au-dessus de la saisie). À valider : le bandeau au téléphone, et que les trois simulateurs (versement libératoire, CFE, impôt) suivent le même gabarit |
| « Clôturer le mois » : vérifier les journées, compte rendu par client, factures du mois, dépôt et envoi — depuis un seul endroit | ✅ 4/12 — **codé** (PR #383, onglet-geste d'Activité, `#/activite/cloture`) : `design/direction/cloture-du-mois.html` (téléphone et bureau) ; quatre étapes dérivées (journées, comptes rendus, factures, déclaration), un état = un signe et un mot, rien de stocké. À valider : l'ordre des étapes, et que « envoi » du compte rendu par courriel reste au lot 44 (ici : PDF seulement) |
| Les opérations du relevé dans l'ordre des dates : elles suivent l'ordre d'import (vu au contrôle du lot 28) | ✅ 4/12 — `etatAchats` les range de la plus récente à la plus ancienne (tri stable : à date égale, l'ordre du relevé) ; test `ordre des opérations du relevé`, qui tombe quand le tri est retiré |
| **Venu du lot 53** : créer une pièce « autre » (celle qu'un client demande) depuis Pièces à fournir — elle n'arrive aujourd'hui que par import | ✅ 4/12 — « Ajouter une pièce » (nom obligatoire), test nommé |

### Lot 55 bis — Le solde juste : « Disponible », mouvements du compte

#### État de reprise (4/12, nuit, mis à jour) — à lire en premier par la session qui reprend

**Fait** : PR #384 fusionnée. **PR #385 ouverte, EN BROUILLON, « [EN COURS] »** — vocabulaire (« Disponible » / « Revenu net »), `versementsConnus`, rapprochement d'une ligne de relevé avec une saisie du compte (plus de double compte ; lecteurs de `nature` vérifiés, aller-retour du schéma testé, « déjà versé » une fois), pointage d'un geste des échéances échues (`enregistrerPaiementsPasses`, tout ou rien ; règles extraites dans `validerPaiement`), écart avec la banque au Relevé (`ecartAvecLaBanque`, variations sur la période du relevé). Mutations prouvées : rapprochement signé, tout-ou-rien, fenêtre de l'écart, filtre `compte` du suivi.

**Contrôles faits** : captures regénérées (100) et relues à l'œil — Pilote calme et nuit, Achats, Relevé, Analyse nuit ; `verifier:graphes` couvrait déjà Pilote et Trésorerie (le volet est un panneau, pas un graphe). `controleur-visuel` non lancé : relecture faite à la main. Non capturé : l'aperçu de Réglages › Réserve avec son bouton (il n'apparaît qu'après une saisie).

**Reste avant de sortir du brouillon** : relancer `npm run verifier` (dernier lancement en cours à la rédaction de ce bloc) ; si vert → `ready_for_review`, retirer « [EN COURS] », dire au propriétaire « tu peux fusionner ».

**À soumettre au propriétaire (aucune maquette)** : volet « Mouvements du compte » ; phrase d'écart au Relevé (en démonstration elle annonce −8 387 € : le relevé factice ne contient que 4 lignes alors que les faits comptent d'autres encaissements — c'est le jeu, pas un bug) ; ligne « Disponible, à toi » seule dans la légende du Pilote ; pointage en série sans date ni montant modifiables par ligne (un bouton « à leur date d'échéance »).

**Pièges.** `npm ci` d'abord ; `npm run verifier` > 120 s (arrière-plan) ; un test de synchronisation (`Compte.synchro`) a échoué une fois en CI faute d'attendre le premier passage du moteur (corrigé par `waitFor`) ; un `git checkout` sur un fichier modifié efface le travail non commité ; la lignée de sessions est à la profondeur 7 sur 8 : ne pas créer de relève sans nécessité.

| Ligne | État |
|---|---|
| (C) Date du solde posée par un aperçu confirmé, une seule écriture (`ancrerSolde`) ; aperçu = `soldeDerive` (source unique) avec dépenses sans date de paiement et échéances échues non payées | ✅ 4/12 — PR #384 |
| (A/B) Pilote : « Disponible » = solde − provisions, au clic vers la Trésorerie ; découpage complet, une ligne par provision même à zéro | ✅ 4/12 — **vocabulaire tranché** : « Disponible » (trésorerie) au Pilote, « Revenu net » (ce qui reste pour vivre) dans l'Analyse ; « bénéfice » réservé à la déclaration |
| Schéma 30 : `mouvementsDuCompte` (frais, intérêts, versement à soi, autre), liste à part ; solde identique à la migration ; solde, provenance, composition, mois clos, « déjà versé » (une fonction, deux sources) ; contrôle d'entrée hostile | ✅ 4/12 — quatre mutations, quatre tests tombés |
| Volet « Mouvements du compte » (Trésorerie › Banque) | ✅ 4/12 — **sans maquette : à soumettre au propriétaire** |
| (E) Saisie en série de paiements passés d'échéances (un bouton « Les marquer payées à leur date d'échéance », tout ou rien — date/montant par ligne à soumettre au propriétaire) ; écart avec la banque au Relevé | ✅ 4/12 — PR #385 |
| Double compte relevé / saisie à la main : par RAPPROCHEMENT (la ligne du relevé propose la saisie de même montant signé ; supprimer la saisie libère la ligne) — et non par écartement | ✅ 4/12 — PR #385 ; la saisie rapprochée compte une fois au solde et à « déjà versé » |
| Captures regénérées et relues (dont nuit) ; contrôle visuel ; `verifier:graphes` étendu | ⬜ |

#### État de reprise (4/12, soir) — à lire en premier par la session qui reprend

**Fait et fusionné.** Lot 55 (PR #383) : simulateurs en deux colonnes, factures à une action par ligne, clôture du mois (`#/activite/cloture`, dérivée), pièce « autre ». `main` et la branche sont alignées, **aucune PR ouverte**. Trous du lot 55 à combler : captures en thème nuit non regénérées ; `controleur-visuel` non lancé ; `verifier:graphes` non étendu aux trois écrans touchés ; la liste des factures est une grille, pas une `<table>` à en-têtes (maquette) — à trancher.

**Mis à jour le 4/12 (nuit) :** captures nuit regénérées (100, calme et nuit) et relues ; `verifier:graphes` couvre déjà Pilote, Trésorerie et Analyse (le volet « Mouvements du compte » est un panneau, pas un graphe) ; relecture visuelle faite à la main. **Reste ouvert, volontairement** : la liste des factures est une `<ul>` à lignes en flex, pas une `<table>` à en-têtes — l'accessibilité d'une liste suffit, la réécrire (1 500 lignes de `Facturier.tsx`) passe après le faux et l'irréversible ; à trancher par le propriétaire.

**Demande du propriétaire, CONFIRMÉE en conversation (4/12).** Son solde affiché est faux (rien de ce qu'il enregistre dans Obligations ne le fait bouger). Décisions reçues : (1) le chiffre du Pilote s'appelle « **Bénéfice net** », au clic vers la Trésorerie ; (2) « l'argent à moi » = ce qui reste une fois mises de côté les provisions (cotisations, impôt, TVA, CFE) = solde − provisions ; (3) il veut un **volet pour ajouter des mouvements du compte** : frais bancaires, intérêts gagnés, versements à soi, autre — chacun un fait (date, montant signé, nature, libellé) ; (4) le solde d'ouverture et sa date sont **saisis par lui à l'exécution** — aucun montant ni date réels dans le dépôt (règle 1) ; valeurs factices partout dans tests, démo et commits.

**Diagnostic (à reconfirmer en lisant `domain/calculs/solde.ts` l. 270-325).** Le solde se dérive DÉJÀ des faits quand `soldeInitialAu` est renseigné (recettes, dépenses, échéances payées STRICTEMENT après cette date) ; le chiffre faux vient de `soldeInitialAu === null` (solde saisi pris tel quel). Donc la tranche C se fait **sans schéma** : un choix montré UNE fois et confirmé, qui pose `soldeInitial` et `soldeInitialAu` depuis la valeur et la date que le propriétaire saisit lui-même (l'ancre n'est pas forcément `debutActivite`). Avant confirmation : montrer solde actuel et solde dérivé côte à côte, et le nombre d'échéances/dépenses sans date de paiement (cause de l'écart). Ne jamais réinterpréter en silence un `soldeInitial` existant. Pas de second calcul du solde (invariant 4).

**Ordre des tranches, le conseiller consulté AVANT le schéma :** (C) choix d'ancrage ; (A/B) Pilote = « Bénéfice net » seul, au clic Trésorerie, avec découpage complet (solde, part à lui, une ligne par provision même à zéro) ; liste UNIQUE de mouvements du compte sous UN cran de schéma, migration « solde identique avant et après » éprouvée par mutation — les mouvements de relevé `sansContrepartie: 'remuneration'` comptent déjà via le solde ancré : ne pas les migrer en faits sans rapprochement (double compte) ; variante sûre : une seule fonction lit les deux sources (`remunerationDuMois`, « Déjà versé » ; source unique) ; (E) saisie en série de paiements passés d'échéances ; limite dite à l'écran (frais ou paiement non saisi = dérive ; avec un relevé importé, afficher l'écart avec la banque).

**Contrôle fiscal à tenir par test nommé.** Les intérêts créditeurs ne sont ni une recette BNC ni une assiette URSSAF ; en micro, les frais bancaires ne changent pas la base. Les mouvements du compte ne touchent QUE le solde : un intérêt saisi fait bouger le solde, pas l'encaissé, le CA déclarable ni les cotisations.

**À vérifier.** « Bénéfice net » existe peut-être déjà dans l'Analyse (« Ce que tu gagnes vraiment », annuel) : deux nombres de même nom et de valeurs différentes ; proposer au propriétaire « Bénéfice net sur le compte » en une ligne, sans bloquer la tranche C.

**Pièges.** `npm ci` d'abord ; `npm run verifier` complet plus de 120 s (arrière-plan) ; figer l'horloge dans tout test (poste en décembre 2026, démonstration au 10 juin 2026) ; `captures-app/` hors git ; un `capturer-app.mjs` garde son port : `--port=<libre>` ; une PR « [EN COURS] » ouverte au premier commit ; règle 6 inchangée (commit a76c17a, `.claude/settings.json`).

### Lot 47 — Facture électronique : émission (avant le 01/09/2027)

**⏸ Reporté le 4/12 (décision du propriétaire, en conversation)** : « Je fais mes factures sur ma plateforme, FREEL n'a pas à le gérer pour le moment dans cette configuration ; d'autres peuvent en prendre d'autres. » La réception d'une facture déjà émise ailleurs est couverte par les factures « émises ailleurs » (lot précédent). Rouvrir si un utilisateur émet depuis FREEL.

| Ligne | État |
|---|---|
| Relever ce que la plateforme du propriétaire accepte à l'import et ce que les spécifications officielles exigent (format, états obligatoires) ; consigner les sources | ◐ 4/12 — `docs/FACTURATION-ELECTRONIQUE-SOURCES.md` : calendrier, formats et version des spécifications établis ; la plateforme du propriétaire annonce les trois formats (pages publiques) ; **statuts, profil, validateur et le mode d'import par un tiers : à lire dans la source primaire / à vérifier dans son compte** |
| Export de la facture au format structuré, contrôlé par un validateur | ⬜ |
| Cycle de vie à côté de « envoyée » : déposée le, rejetée (motif), encaissée | ⬜ |
| Import d'une facture reçue structurée vers Achats, sans ressaisie | ⬜ |

### Lots 56 à 62 — Sécurité avant publication (décision 21)

Les constats, leurs preuves et les sources sont dans `AUDIT-SECURITE.md` ; les
renvois S1 à S12 y mènent. **Le SQL est exécuté par le propriétaire lui-même** :
l'application constate par relecture, elle ne suppose jamais. Chaque correction
porte son test nommé, et l'inverser le fait tomber.

#### Lot 56 — La chaîne qui publie est verrouillée (S2, S3, S12)

| Ligne | État |
|---|---|
| Chaque action des deux flux est épinglée par son empreinte complète, la version en commentaire ; `validate.yml` reçoit `permissions: contents: read` | ✅ 14/11 — et `persist-credentials: false` aux deux extractions |
| `.github/dependabot.yml` : veille hebdomadaire de `app/` et des actions | ✅ 14/11 — l'outillage groupé en une PR, les dépendances servies à part |
| Outillage monté jusqu'à `npm audit` = 0 (16 alertes le 13/11, dont 2 critiques) ; `verifier` vert après la montée | ✅ 14/11 — vitest 4 ; minimatch 11 forcé sous `typescript-estree` (son correctif n'existe pas encore en amont) |
| La validation échoue dès que `npm audit --omit=dev` signale quoi que ce soit ; l'audit complet s'affiche sans bloquer | ✅ 14/11 — le déploiement aussi |
| Le déploiement lance le `verifier` complet, navigateur installé dans la chaîne : aujourd'hui seuls le typage et les tests y passent | ✅ 14/11 — la validation des PR aussi |
| `SECURITY.md` : signaler une faille par le signalement privé de GitHub, sans adresse de courriel | ✅ 14/11 |
| Réglages du dépôt (`AUDIT-SECURITE.md` §6) faits par le propriétaire, et **constatés** : une poussée directe sur `main` est refusée | ⬜ propriétaire |

#### Lot 57 — Le compte garde la mémoire (S5, S6)

| Ligne | État |
|---|---|
| `docs/supabase.sql` : règles limitées au rôle connecté (`to authenticated`), `auth.uid()` enveloppé ; taille de `faits` bornée (dix fois le jeu d'essai le plus lourd, valeur citée dans le SQL) ; une écriture qui ne fait pas passer `version` de n à n + 1 est refusée par le serveur | ✅ 14/11 — **borne à 4 Mo, pas 185 Ko** : un compte chargé pèse ≈ 150 Ko par an (mesuré sur le jeu), la borne du plan l'aurait bloqué au bout d'un an ; un test tient dix ans × 2 |
| Table d'historique alimentée par déclencheur à chaque remplacement : l'état d'avant, sa version, son schéma, l'heure du serveur ; vingt états par compte ; lisible et effaçable par son seul propriétaire, jamais modifiable | ✅ 14/11 |
| Écran Compte, « États précédents du compte » : liste datée, « Revenir à cet état » confirmé sur place, copie locale d'abord (lot 1), refus si le schéma est postérieur | ✅ 14/11 — le compte d'abord, à la version lue, puis l'appareil : un compte qui a bougé refuse, rien ne change nulle part |
| SQL non exécuté : l'application le constate et le dit, SQL copiable — comme au lot 25 ; la sonde anonyme couvre la nouvelle table | ✅ 14/11 |
| « Effacer mes données du compte » efface aussi l'historique, et le prouve par relecture : un effacement qui laisserait vingt copies n'en serait pas un | ✅ 14/11 |
| Limite dite à l'écran : l'historique protège d'un écrasement par erreur, pas d'un voleur de session qui efface tout — les appareils gardent alors leur copie | ✅ 14/11 |
| `docs/supabase.sql` exécuté par le propriétaire (il porte aussi la règle d'effacement du lot 25) ; l'écran Compte constate s'il manque | ⬜ propriétaire |

#### Lot 58 — L'ancienne version est bridée, l'application refuse le cadre (S1, S4)

Sur l'hébergement actuel, sans attendre la décision 22. **L'original
`index.html` n'est jamais touché** : tout se pose sur la copie publiée, dans
`assembler-site.mjs`, comme la lecture seule du lot 24.

| Ligne | État |
|---|---|
| Les en-têtes servis par le site en ligne sont mesurés et consignés dans `AUDIT-SECURITE.md` : on sait d'où l'on part | ✅ 15/11 — §4 bis : HSTS et cache seulement ; ni politique, ni refus du cadre, ni référent |
| Copie publiée de l'ancienne version : politique de contenu en `<meta>` — scripts de l'origine et des hôtes exacts qu'elle charge, connexions vers le seul projet du compte, `object-src`, `base-uri` et `form-action` fermés. `verifier:bascule` prouve qu'elle s'affiche encore, et qu'un script d'un autre hôte est refusé | ✅ 15/11 |
| Un script tiers modifié ne s'exécute pas : empreinte d'intégrité posée sur la copie, ou bibliothèques servies depuis l'origine ; prouvé par un essai | ✅ 15/11 — Supabase d'une seule source épinglée (2.47.12) avec empreinte ; l'essai sert une copie modifiée, elle ne s'exécute pas |
| La nouvelle application refuse de s'afficher dans un cadre : contrôle dans le premier script de la page, empreinte de la politique mise à jour, `csp.test.ts` vert ; essai dans un navigateur — cadrée par une autre origine, elle reste vide | ✅ 15/11 — et l'ancienne version aussi, sur sa copie |
| `<meta name="referrer" content="no-referrer">` : l'adresse de la page ne part plus chez les tiers | ✅ 15/11, sur les deux versions |

#### Lot 59 — Appareil perdu, fichier piégé (S7, S8, S9)

| Ligne | État |
|---|---|
| « Se déconnecter et effacer cet appareil » : propose d'abord l'archive complète, efface faits, pièces, session et réglages, prouve par relecture ; la déconnexion simple dit ce qui reste sur l'appareil | ✅ 15/11 — dans Compte et dans Données ; l'ancienne version comprise, les autres sites de l'origine épargnés ; un onglet resté ouvert se recharge au lieu de réécrire |
| Réglages : une phrase vraie sur ce qui protège (le verrouillage de l'appareil), ce qui est où (appareil, compte) et ce qui n'est pas chiffré | ✅ 15/11 — Données › « Ce qui protège tes données » ; la note qui disait l'ancienne version « jamais effacée » est corrigée |
| Imports bornés : taille maximale par type de fichier, et taille **décompressée** pour une archive ; le refus est dit avant lecture | ✅ 15/11 — `infra/bornes.ts` ; l'archive ne se décompresse pas (entrées stockées) : c'est la somme annoncée qui est bornée par le fichier |
| Corpus d'essais hostiles joué sur chaque import : clés `__proto__` et `constructor`, nombres extrêmes et non finis, 100 000 lignes, balises et formules dans chaque champ texte, archive aux chemins piégés ou qui gonfle à l'ouverture | ✅ 15/11 — 23 essais ; dix mutations, dix essais tombés. Le contrôle des valeurs ne s'applique qu'à ce qui vient d'ailleurs : au chargement local, un montant démesuré saisi par erreur aurait fait refuser tout le dossier |
| Session : un seul onglet renouvelle à la fois (verrou entre onglets) ; une session sans échéance valide est refusée à la lecture ; essai à deux onglets | ✅ 15/11 — `verifier:onglets`, dans un vrai navigateur, avec et sans l'API de verrous |
| **Correctif après fusion** (constaté le 15/11, porté par la PR #341) : sur un appareil neuf, la garde « dossier effacé » prenait « jamais écrit » pour « effacé » — la première saisie rechargeait la page au lieu de s'écrire. Et l'essai à deux onglets échouait 3 fois sur 10 : Chromium rend le verrou avant que la session écrite par l'autre onglet soit lisible ; le second onglet, refusé, l'adopte désormais au lieu de l'effacer | ✅ 15/11 — un essai nommé pour chacun ; 10 passages sur 10 |

#### Lot 60 — Une origine à soi, des en-têtes (S1, S4) — attend la décision 22

| Ligne | État |
|---|---|
| Nom de domaine et hébergeur choisis par le propriétaire ; l'ancienne version sur son propre sous-domaine : une faille chez elle ne lit plus rien de la nouvelle | ⬜ |
| En-têtes servis, et vérifiés par un script sur l'adresse publiée : politique de contenu en en-tête avec `frame-ancestors 'none'`, HSTS, `nosniff`, référent coupé, permissions fermées, isolation de l'ouverture ; `index.html` jamais gardé en cache, fichiers à empreinte gardés indéfiniment | ⬜ |
| Déménagement sans perte : l'ancienne adresse affiche « l'application a déménagé », propose l'archive complète, mène à la nouvelle qui la restaure ; essai de bout en bout dans un navigateur ; l'ancienne adresse reste tant que le propriétaire n'a pas confirmé son propre déménagement | ⬜ |
| `connect-src` réduit au seul projet quand son adresse est fournie à la construction ; les secrets de déploiement vivent dans l'environnement de la chaîne, jamais dans le dépôt | ⬜ |

#### Lot 61 — Ce qu'un site public doit dire (S11) — attend la décision 23

| Ligne | État |
|---|---|
| Trois pages, ouvertes depuis l'accueil et les Réglages : mentions légales ; confidentialité (ce qui est conservé, où, combien de temps ; aucun traceur ; l'hébergeur) ; limites de l'outil (des estimations, pas un conseil ; pas une plateforme agréée de facturation électronique) | ⬜ |
| L'identité de l'éditeur vient de variables de construction, jamais du dépôt ; sans elles, la construction « publication » échoue et la construction ordinaire affiche « non renseigné » | ⬜ |
| `verifier:confidentialite` prouve que ni le dépôt ni le paquet ordinaire ne portent d'identité | ⬜ |
| Le texte de la loi du 21 juin 2004 est lu (l'anonymat d'un éditeur non professionnel n'est pas confirmé par la fiche officielle) ; textes relus par le propriétaire — ce ne sont pas des conseils juridiques | ⬜ propriétaire |

#### Lot 62 — Revue de sécurité avant ouverture

| Ligne | État |
|---|---|
| Chaque constat S1 à S12 est relu contre le code : corrigé avec son test, ou accepté par écrit avec son motif, dans `AUDIT-SECURITE.md` | ⬜ |
| Revue de tout le code changé depuis le 13/11 qui touche une entrée, une sortie ou le compte | ⬜ |
| Sur le site publié : en-têtes mesurés, application non cadrable, ancienne version sur son origine, `npm audit` à zéro | ⬜ |
| Essai de restauration complet : exporter, effacer l'appareil, restaurer, retrouver les mêmes chiffres | ⬜ |
| Sur son projet, par le propriétaire : sonde anonyme « protégée » sur chaque table ; inscriptions fermées (modèle A) | ⬜ propriétaire |
| Le propriétaire dit « on publie » | ⬜ propriétaire |

#### Lots 63 à 65 — Comptes hébergés (hors plan tant que la décision 21 ne retient pas le modèle B)

| Lot | Contenu |
|---|---|
| 63 — S'inscrire, se retrouver | Inscription avec confirmation du courriel ; mot de passe oublié (les jetons de l'adresse sont effacés de la barre) ; second facteur par code temporaire ; CAPTCHA ; adresse du projet fixée à la construction, saisie libre retirée |
| 64 — Partir pour de bon | Suppression de l'identifiant par une fonction côté serveur, jamais par une clé de service dans la page ; quotas par compte ; journal des accès |
| 65 — Tenir les données d'autrui | Registre des traitements ; contrat de sous-traitance et région européenne ; information des personnes ; procédure de violation sous 72 h ; sauvegardes restaurables (offre payante) ; supervision et coût |

## Lots livrés ou détaillés avant le 12/11 (24 à 45)

Le détail d'origine. L'ordre et le périmètre sont ceux du tableau ci-dessus.

### Lot 23 — Plan de sortie final, et « Détacher » confirmé (PR #319, fusionnée)

Ce document, réécrit selon les décisions du 11/11 ; et la confirmation de
« Détacher » une pièce, arrivée juste après la fusion de la PR #318.

### Lot 24 — La bascule (PR #320, fusionnée, en ligne le 11/11)

| Ligne | État |
|---|---|
| Déploiement : la nouvelle version à la racine, l'ancienne sous `/legacy/` ; `/v2/` redirige vers la racine en gardant l'adresse de l'écran. `index.html` reste à la racine du dépôt (règle du projet) : seul l'assemblage du site change | ✅ `scripts/assembler-site.mjs`, appelé par le déploiement |
| L'ancienne version en lecture seule : aucune écriture dans le stockage du navigateur ni vers le compte ; bandeau qui renvoie à la nouvelle | ✅ garde posé avant tout script de la copie publiée : stockage remplacé par un mandataire sans écriture (affectation directe comprise), seules les lectures partent sur le réseau ; bandeau collé sous l'en-tête fixe de l'ancienne application (collé en haut, il couvrait sa navigation au défilement) |
| Test Playwright « zéro écriture depuis `/legacy/` » : stockage et réseau instrumentés, gestes courants joués, aucune écriture constatée | ✅ `verifier:bascule`, dans `verifier` : tout ce qui se clique, confirmations acceptées, plus des écritures directes (stockage, `fetch`, `XMLHttpRequest`, `sendBeacon`). Sans le garde : quatre contrôles échouent |
| Méta anti-cache de l'ancienne version retirées | ✅ sur la copie publiée ; `index.html` du dépôt inchangé |
| La reprise depuis l'ancienne version continue de fonctionner (même origine, même stockage) — testé | ✅ dans `verifier:bascule`, sur le site assemblé |
| Contrôle visuel de la copie publiée (1440 et 390, au repos et en défilement) | ✅ |

### Lot 25 — Effacer le compte distant (RGPD) — PR #321, fusionnée

| Ligne | État |
|---|---|
| « Effacer mes données du compte » : supprime la ligne de `freel_faits` (et, sur demande, celle de `user_data`), après une sauvegarde proposée et une confirmation qui dit ce qui part ; relecture qui prouve l'effacement | ✅ deux gestes, un par copie (celle de l'ancienne application sert encore à la reprise) ; `effacerFaitsDuCompte` / `effacerDonneesLegacy` relisent après la suppression : une ligne encore là se dit « la règle de suppression manque », jamais « effacé » ; bilan affiché sous les boutons (en bas de la carte, il sortait de l'écran sur téléphone) |
| `docs/supabase.sql` : règle « supprimer les siens » sur `freel_faits` — elle n'existe pas (lire, créer, modifier seulement) ; à exécuter par le propriétaire | ✅ écrite ; **à exécuter par le propriétaire** dans l'éditeur SQL du projet. `user_data` l'avait déjà (« for all ») |
| Ce qui reste dit : l'identifiant de connexion ne se supprime qu'avec la clé de service, qui ne doit jamais être dans le client ; la marche à suivre est écrite | ✅ à l'écran : tableau de bord Supabase (Authentication, puis Users) ; données de cet appareil : Données, « Repartir de zéro » |
| Contrôle visuel : Compte connecté (serveur simulé), confirmation et bilan, sombre 1440 et clair 390 | ✅ focus sur « Garder », aucune erreur JS |

### Lot 26 — L'accueil à la première ouverture — PR #322, fusionnée

| Ligne | État |
|---|---|
| Trois chemins : reprendre l'ancienne application (si ses données sont là ou sur le compte), restaurer une sauvegarde, commencer — profil minimal (prénom, activité, début d'activité, ACRE, versement libératoire, TVA) | ✅ `Accueil`, différé : s'ouvre sur un dossier vide une fois le chargement fini — constaté, jamais stocké ; la reprise depuis ce navigateur étant automatique, elle n'y passe pas ; écarté, il revient seulement si le dossier se remplit puis se vide |
| Le jeu de démonstration se charge depuis l'accueil, marqué « démonstration » tant qu'il est là | ✅ recalé sur la date du jour ; bandeau sur tous les écrans, même reconnaissance que le garde-fou de l'envoi |
| Contrôle visuel : accueil, profil, démonstration, sombre 1440 et clair 390 | ✅ aucun débordement, aucune erreur JS |

### Lot 27 — L'impôt sur le revenu suit ses échéances réelles, mois par mois — PR #323, fusionnée le 13/11

| Ligne | État |
|---|---|
| Provision d'impôt calée sur les échéances réelles : acomptes du 15 et solde de N-1 lus dans l'échéancier, prévus à leurs dates officielles quand ils ne sont pas encore saisis | ✅ — les acomptes saisis se retranchent par exercice ; le solde estimé de N-1 est posé dans la frise à ses dates officielles (« estimé », pointillé) tant que l'avis manque. Un acompte NON saisi n'est pas prévu : son montant est notifié par la DGFiP et ne se reconstitue pas (décision D2) |
| Répartition mois par mois (l'ancien `addIRMonthlyProvisions`) : ce qu'il faut avoir mis de côté à chaque fin de mois | ✅ — pli « L'impôt AAAA, mois par mois » sous la note d'impôt d'Argent ; même règle que le total, le dernier mois retombe sur la provision du jour |
| Solde de N-1 : une fois fin septembre sous 300 €, en quatre de septembre à décembre au-dessus, deux pour un avis d'octobre | ✅ — `bareme/soldeImpot.ts`, source citée ; le formulaire prend le reste à payer de l'avis, montre les prélèvements, les enregistre sur l'exercice qu'ils règlent |
| Première année BNC : aucun acompte jusqu'au 31 août N+1, acomptes de N+1 dès septembre ; le cas du propriétaire — solde de N étalé ET acomptes de N+1 chaque mois à partir de septembre — se saisit en deux séries distinctes (l'échéance porte l'exercice qu'elle règle, déjà au schéma) ; test d'intégration qui traverse septembre-décembre et prouve que rien n'est compté deux fois | ✅ — `selecteurs.impot.test.ts`, « première année d'activité, puis l'automne suivant » |
| Hors plan, trouvé au contrôle visuel : sur téléphone, des jalons mensuels de la frise s'empilaient ; un jalon du second rang emportait son point loin de l'axe | ✅ — écart mesuré en pixels, étiquette qui ne tient pas se tait à l'écran (lue par les lecteurs d'écran) ; le point reste sur l'axe |

### Lot 28 — « Déclarée » datée, et « ignorée » au rapprochement (schéma 21)

| Ligne | État |
|---|---|
| Une période se déclare À UNE DATE (`declareeLe`) ; le cycle à déclarer → déclarée le … → payée le … se lit dans l'échéancier ; migration 20 → 21 qui descend dans la liste | ✅ 13/11 — date inconnue laissée vide, jamais inventée ; « Annuler la déclaration » |
| Une opération du relevé peut être « ignorée » (frais bancaires, virement interne), distincte de « sans contrepartie » ; elle sort de la file à traiter et se reprend | ✅ 13/11 — hors de tout total, solde daté ou non |
| Budget d'entrée tenu sans le relever : `estATraiter` et `moisDeclares` isolés (`banque.etat.ts`, `declarations.declarees.ts`), 81,42 → 78,55 Ko | ✅ 13/11 |

### Lot 29 — « Enregistrer en brouillon »

| Ligne | État |
|---|---|
| L'éditeur de facture enregistre un brouillon avec ses lignes (schéma 20), sans réserver de numéro ; il se rouvre, s'émet ou se supprime (confirmé, lot 22) | ✅ 14/11 — « Reprendre le brouillon » au facturier ; émis sous son identifiant (pièce jointe gardée) ; un brouillon numéroté avant le lot garde son numéro |

### Lot 30 — Derniers contrôles visuels

| Ligne | État |
|---|---|
| (1) Chaque écran à maquette contre **sa maquette de `docs/design/direction/`** (référence depuis le 13/11 — plus le handoff), en Calme et en Nuit, à 390, 760, 1 150 et 1 440 px (360 reste tenu par `verifier:responsive`), par `controleur-visuel` ; écarts triés irréversible → faux → laid, un chiffre tronqué ou masqué compte pour faux ; corrigés dans le lot | ✅ 12/12 — deux passes de `controleur-visuel` (paquets A, B, C puis seconde passe limitée) ; corrections confirmées ; laids et faux antérieurs → lot 30 bis |
| (2) Les écrans sans maquette contre la planche et `DIRECTION-VISUELLE.md` : mise aux règles (taille, jeton, débordement) dans le lot ; tout ce qui redessinerait un écran part en question au propriétaire, pas en code | ✅ 12/12 — mis aux règles (10 px, pilules, pluriels, centimes) ; ce qui redessinerait part au lot 30 bis ou au lot 70 |
| (3) « Évolution du compte » relue dans les deux thèmes ; sélecteur d'année sur un jeu à deux années (`jeu-d-essai.json` porte 2025 et 2026) | ✅ 12/12 — relue en calme et nuit sur `essai/` : la carte s'appelle « Ton disponible en <année> » (Analyse), l'année se choisit au navigateur d'en-tête ; **la preuve qu'on peut choisir 2025** (capture après « ‹ ») et le débordement « 3 920 € de marge » → lot 30 bis |
| (4) Rapatrié de 40 quinquies (4) : les vues que la démonstration ne montre pas — pièces que plus rien ne désigne, achat avec pièce et « Partager la photo » — par une scène de capture, pas dans le jeu de démonstration (ses chiffres font référence) | ✅ 12/12 — scène `pieces` de `capturer-app` (trois pièces factices : jointe, remplacée, d'une dépense effacée) et `photo` (« Partager la photo » présent) ; vues `achats-detail-avec-piece`, `reglages-donnees-pieces-sans-fait` |
| (5) Rapatrié du lot 43 : le résultat chiffré du comparateur (la démonstration ne montre que l'abstention), par une scène | → **lot 30 bis** |
| (6) Rapatrié du lot 29 (ligne des graphiques à 390 px) et de `AUDIT-GRAPHES-ET-INDICATEURS.md` : calendrier du planning (cases de 8 à 11 px), listes et pastilles sous 12 px | ✅ 12/12 — plancher 10 px mesuré (`verifier:accessibilite`) ; la coupe des noms de la vue semaine à 390 (« Stu… ») est **antérieure** (vérifié : identique avec les anciennes tailles) → lot 30 bis |
| (7) Clavier et lecteur d'écran : parcours au Tab (ordre, focus visible, aucun piège) et arbre d'accessibilité (nom des boutons-icônes, alternative des graphes, repères) mesurés par un `verifier:*` ; **non vérifiable ici** : NVDA et VoiceOver réels, à faire par le propriétaire | ✅ 12/12 — `verifier:accessibilite` (14 écrans, 1 440 et 390, démonstration) dans `verifier` ; mutation faite. Reste au propriétaire : NVDA / VoiceOver réels ; l'ordre de lecture ressenti |
| (8) **Premier passage du 12/12 — corrigé** : congé posé puis travaillé compté deux fois (`congesPris`, faux, tests nommés, mutation) ; « € » du héros du Pilote à 76 px au lieu de 36 (`Chiffre`, faux, test, mutation) ; textes du planning à 8–9 px relevés à 10 px, mesurés ; « Choisir un fichier » stylé partout (`base.css`) ; scènes de capture : pièces déposées, « Partager la photo », clôture et encaissements rechargés (une fenêtre de la vue précédente restait ouverte), bande « Poids de tes frais » attendue, faux projet robuste à une navigation | ✅ 12/12 |
| (9) **Faux restants relevés le 12/12, à corriger** : planning à 390 — vue mois, numéro du jour sur « AN/BV » et pictogramme de lieu sur le « V » dans les cases à deux clients ; vue semaine, noms coupés à 3 lettres (« Stu… ») — **vérifier si le plancher de 10 px en est la cause** ; si la case ne tient pas 10 px, arbitrage densité / lisibilité **au propriétaire** · Analyse en vue Mois : ~~résultat sans pastille de méthode~~ **fait le 12/12** — « ● Calcul exact au versement libératoire » sur un mois ou un trimestre publié, « ◇ Réparti » au barème (déjà là) · Déclarer CA12 : ~~date de dépôt absente~~ **faite le 12/12** (« à déposer avant le … », date publiée seulement) ; « Marquer déposée » vit sur le dossier de l'obligation (`Obligations.dossier`), pas dans ce volet — à relire contre la maquette · Obligations : ~~volet TVA redemande le nom de famille~~ **fait le 12/12** — le dossier dit pourquoi il manque et mène au Profil, un seul champ ; « À faire et à venir » : ~~sans compteur~~ **compteur fait le 12/12** (« N échéances d’ici <mois> ») ; la borne du titre (« d’ici fin juillet ») reste ; ~~sous-titres tronqués à 390~~ **fait le 12/12** (plus de coupe à deux lignes) · Pilote : ~~graphe douze mois sans axe vertical~~ **fait le 12/12** — graduations rondes (`ui/graduations.ts`, au plus trois, pointillées, Mono 12 px), capture relue ; ~~à 390/760, « À faire » en dernier~~ **fait le 12/12** — sous 900 px, « À faire » suit « À déclarer, à payer », « Cette semaine » après (capture relue) | ✅ 12/12 — tous faits (voir chaque point barré) ; « AN/BV » au téléphone : option B, aucune initiale ne disparaît plus |
| (10) Laids relevés le 12/12 | → **lot 30 bis** (sauf ce qui est fait : pluriels, centimes, « Brasseri / e ») |
| (12) **Décision 35 (12/12)** — un jour posé en congé et travaillé : alerte (case du planning, « À faire »), et l'utilisateur tranche « Garder le congé » / « Garder le travail » ; le geste qui crée le conflit le signale. Planche d'abord | ◐ 12/12 — planche `direction/conge-travaille.html` **validée par le propriétaire le 12/12** (« Oui je valide ») : case cerclée d'ambre, ligne « À faire », choix à deux boutons avec leurs conséquences, question au moment du geste ; **fait** : détection (`congeEnConflit`, `congesTravailles` — lit le congé POSÉ), gestes `garderLeTravail` / `garderLeConge` au format du pinceau (« Annuler » les défait), `trancherCongeTravaille`, ligne « À faire » (sujet `conge-travaille`, gravité `a_faire` — la planche écrit « ▲ à trancher », le vocabulaire des gravités dit « ◇ à faire » : écart assumé, pas de gravité inventée), case cerclée d'ambre (semaine et mois), « · N à trancher » à l'en-tête, bandeau « Trancher » au planning avec le choix à deux boutons et leurs conséquences (`Activite.aTrancher`, testé sur la démonstration) ; panneau 4 pour la **plage de congés** (« N jours portent du travail saisi » → « Retirer le travail et poser » / « Annuler », `joursContredits`, testé) ; pinceau et éditeur du jour : **gardés tels quels, décision du propriétaire du 12/12** (« C'est bon comme ça ») — le dernier geste l'emporte, le congé de la même moitié est retiré, aucun conflit ne reste |
| (11) **Captures** : pleines pages prises après défilement — barres fixes incrustées, chiffres masqués (factures-detail, tva-fixee, tresorerie, toutes les -390) ; à reprendre en `cadre`/`hauteurAuTelephone` avant de relire ces paires. `essai/*-activite-analyse` ajoutées pour « Évolution du compte » (passée de la Trésorerie à l'Analyse) : à relire, ligne (3) | ✅ 12/12 — fenêtre à la hauteur du contenu au lieu de `fullPage` (barres fixes à leur place) ; `essai/*-activite-analyse` ajoutées ; scénarios clôture / encaissements / achats corrigés |

### Lot 30 bis — Ce que le contrôle visuel final a laissé (laids et vues manquantes)

Reportés explicitement du lot 30 (avis du conseiller, 12/12) : rien de faux, rien d'irréversible.

| Ligne | État |
|---|---|
| **Faux, antérieurs au lot 30, relevés par le second contrôle (12/12), à traiter en premier** : (a) ~~Trésorerie, « 2 152 € d'URSSAF le 31 » contre « ≈ 1 970 € »~~ **expliqué et dit le 12/12** : pas deux calculs — 1 969,92 € dus (le même `ventilationDeclaration`) + 182,40 € « à venir » sur la facture en retard que la projection compte encaissée en juin (vérifié par sonde) ; la phrase dit désormais « (dont 182 € sur ce qui reste à encaisser) », test nommé ; (b) ~~Clôture, étape 3~~ **fait le 12/12** : la facture émise en écart se lit « émise X €, le planning dit Y € » avec l'écart signé, à part des factures à préparer — le bouton « Préparer les 2 factures » était juste, la ligne trompait ; **et** un brouillon déjà enregistré pour un client à facturer est signalé (« reprends-le dans Factures plutôt que d’en préparer un second » — le brouillon ne dit pas son mois, on ne le rattache pas) ; tests nommés ; (c) ~~« 3 920 € de marge » sort de la carte~~ **fait le 12/12** (calé à droite, au-dessus de la marge) ; (d) « Évolution du compte » n'existe plus sous ce nom (« Ton disponible en <année> ») — **constaté par test le 12/12** : sur le jeu d'essai, « Période précédente » passe de 2026 à 2025 (`Activite.analyse.annees.test.tsx`) | ✅ 13/12 — (a) à (d) faits |
| Vue mois à 390 : « AN/BV » touche encore le numéro du jour et se coupe en « AN/B » le 26 — **conséquence acceptée de l'option B** du propriétaire ; à revoir au lot 70 | → **lot 70** (option B acceptée ; « AN/B » corrigé au lot 30, « AN/BV » entier) |
| Pastille « ! » de la planche `conge-travaille` absente de la case (contour seul) | ✅ 12/12 — à partir de 761 px ; au téléphone le contour seul (elle couvrirait le numéro) |
| Résultat chiffré du comparateur micro-BNC / déclaration contrôlée : une scène sans ACRE, foyer rempli (la démonstration ne montre que l'abstention) | ✅ 13/12 — scène `comparateurChiffre` (vue `simulateurs-comparateur-chiffre`) : micro-BNC 15 197 €, réel 15 287 €, capture relue |
| Libellé « réalisé et encaissé » contre « facturé et encaissé » (`lot52quater-tour2`) — chercher d'abord une décision postérieure | ✅ 12/12 — rien à changer : **tranché par le propriétaire le 6/12** (« réalisé et encaissé », PR #401), postérieur à la planche |
| Rapport PDF : « Exercice » et « 2026 » en deux listes, la maquette n'en a qu'une | ✅ 13/12 — une seule liste, « Exercice 2026 » ; le libellé reste pour le lecteur d'écran |
| Nuit : sous-libellé de mission peu lisible sur l'aplat vert du planning | ✅ 12/12 — `--muted` au lieu de `--muted-2` |
| Pilote 1 150 : carte « Tenable » étirée, trou sous « douze mois », légende du héros désalignée quand l'impôt passe sur deux lignes | ✅ 13/12 — légende alignée (montant au pied de chaque case, capture relue) ; la carte « Tenable » étirée est **conforme** à `.e-aside` de la planche (`justify-content: space-between`, étirée à la hauteur du héros : le vide vient du héros, plus haut à 1 150) ; le « trou » sous « douze mois » est la rangée de la grille, alignée sur la case Activité voisine, plus haute |
| Compte : boutons pleine largeur, onglets soulignés au lieu d'un segmenté, rectangles au lieu de pilules | ✅ 13/12 — pilules de 46 px, côte à côte sur bureau, pleine largeur au téléphone ; « Me connecter / Créer mon compte » en sélecteur segmenté (`Onglets segmente`) ; captures relues |
| Factures, TVA fixée : « Défaire la TVA à ta charge » au dernier rang au lieu du deuxième | ✅ 12/12 |
| CFE 2027 : carte étirée (≈ 900 px de vide) | ✅ 12/12 — le pied suit le contenu (plus de `margin-top: auto`) ; la carte garde la hauteur de la liste voisine, le vide est sous le bouton |
| **Relevés par le contrôle du 30 bis (13/12)** : Simulateurs, carte « Impôt sur le revenu » — CA à 0 grisé ; trait vert en Nuit à 390 ; URSSAF T3 et T4 2026 « En retard » pour 0 € | ✅ 13/12 — la carte de l'impôt était un champ **vide** au « 0 » indicatif : préremplie avec `caEncaisseAnnee`, la source du comparateur (test) ; le trait vert est l'**indicateur de focus de la poignée** du volet, premier élément focalisable à l'ouverture — voulu ; « en retard pour 0 € » est **juste** : la déclaration URSSAF est due même à chiffre d'affaires nul, et la scène du 31/03/2027 ne marque pas T3 et T4 déclarés |
| Simulateurs : capitales dans deux cartes, milliers sans espace dans les champs, adresses brutes, champ d'impôt qui paraît désactivé | ✅ 13/12 — libellés du comparateur VL en casse normale ; sources dites par le nom du site, plus d'URL brute ; l'autre texte en capitales est l'en-tête de tableau, conforme à `.e-lab` ; carte de l'impôt préremplie ; **milliers dans les champs → lot 70** (changer le type de saisie, à soumettre) ; le fond du champ d'impôt, plus sombre que les autres → lot 70 |
| Trésorerie : « Le flux du mois » à l'ancien style, lignes Entrées sans montant | ✅ 13/12 — **montant de chaque ligne ajouté**, en dernier et aligné en colonne (capture relue) ; « clique un statut » tu au téléphone ; l'en-tête à l'ancien style → **lot 70** (carte sans maquette) |
| Vue semaine à 390 : noms de client coupés à trois lettres (« Stu… ») — antérieur au lot 30 | → **lot 70** : à 390, une colonne fait ≈ 42 px ; coupé en syllabes, « Studio Lumen » prend quatre lignes par demi-journée. La réponse est de dessin (initiales au téléphone, comme la vue mois, ou une semaine sur deux écrans) : au propriétaire. Même colonne : « APRÈS » rogné |
| Obligations : borne du titre (« … d'ici fin juillet ») ; « d'ici janvier » sans l'année quand la dernière limite tombe l'an suivant | ✅ 13/12 — l'année est dite quand la limite tombe une autre année ; **la borne du titre → lot 70** : la maquette compte les choses à faire *d'ici une date*, l'application toutes celles en attente — changer ce que le titre compte se décide avec le propriétaire |
| Trancher un congé : aucun toast « Annuler » (les `Changements` le permettraient) ; la confirmation d'une plage écrit deux fois (`retirerAjustements` puis `poserPlage`) | ✅ 12/12 — « Annuler » offert dans le bandeau après un choix (testé) ; la plage retire le travail et pose le congé en **une** écriture |
| « Ce que le mois devrait rapporter » au pied de l'Analyse, au style d'une autre carte ; « Ton disponible » et « Entré et sorti » dans l'Analyse sans place dans `analyse-periodes` | → **lot 70** : « cette carte sert-elle ? » est l'objet même de la revue |

### Lot 31 — Une mission à plusieurs clients

Le schéma le permet déjà : depuis le schéma 4, une mission porte plusieurs
clients opérationnels, chacun avec SES plages de rythme datées (`du`, `au`)
et ses journées corrigées. **Pas de migration** : arrêter un client, c'est
borner ses plages et ses corrections à une date. Ce qui manque est le geste,
l'affichage et la reprise.

| Ligne | État |
|---|---|
| « Arrêter ce client le … » : borne ses plages à la date, retire ses corrections postérieures (confirmé, en les comptant) ; la mission continue avec les autres | ✅ 16/11 — maquette validée ; confirmation chiffrée (corrections retirées, jours prévus perdus, facture déjà émise nommée avec l'avoir) ; le geste ne s'écrit qu'à « Enregistrer » |
| Le client arrêté se lit « arrêté le … » dans la mission ; le planning, le CRA et le brouillon du mois ne lui comptent plus de jours après cette date | ✅ 16/11 — « arrêté le … » et pastille « ○ Arrêté » dans la mission ; « Pour X jusqu'au …, puis Y » dans la liste ; rien de stocké |
| « Retirer » un client opérationnel du formulaire emporte ses plages et ses corrections : confirmé, et « Arrêter le … » proposé à la place | ✅ 16/11 — confirmation chiffrée quand le client a un passé, avec « L'arrêter le … à la place » ; un client ajouté pendant la saisie se retire sans question |
| Reprise : l'ancienne application disait QUEL client travaillait QUEL jour (`lignes[].entiteByDay`) ; la reprise l'ignore aujourd'hui, en silence — chaque client garde sa semaine type sur toute la mission (un client arrêté continue donc au planning) et toutes les corrections vont au premier. À reprendre jour par jour, ou à lister dans le rapport | ✅ 16/11 — reconstruit jour par jour, sans plage par jour : plages partagées sans recouvrement, journées en corrections, rapport ; la vérification d'absence de perte compare les journées mois par mois |
| Facturation d'une mission à plusieurs clients — tranché le 12/11 (décision 14) : par défaut une facture commune ; le choix « une facture commune » / « une facture par client » se fait mission par mission ; dans le second cas le brouillon du mois découpe les jours selon les plages de chaque client, ce qui demande un client de facturation par plage (schéma 24) | ✅ 16/11 — schéma 24, brouillon par payeur (somme = brouillon commun, tenue par un essai) ; choix « Une facture commune / Une par client » et payeur de chaque client pris dans le carnet |

### Lot 32 — Vérification sur les données réelles (hors dépôt)

| Ligne | État |
|---|---|
| Les données du propriétaire, transmises selon la procédure convenue, lues dans le dossier temporaire de la session seulement ; rien n'en sort vers le dépôt | ⬜ |
| Relevé bancaire CSV du propriétaire (8/12) : lu par l'import, 117 opérations sur 117 depuis le lot 32 bis ; solde reconstitué = solde de la banque | ✅ 8/12 |
| Écart du CA encaissé de l'année : quelle ligne l'explique ; reprise vérifiée mission par mission | ⬜ | — attend la sauvegarde JSON (le relevé dit l'encaissé, pas ce que l'application affiche) |
| Chaque défaut trouvé se corrige avec un test sur des données FACTICES de même forme | ⬜ |

### Lot 33 — « Reste à sortir » : un seul total

| Ligne | État |
|---|---|
| Une seule source (`resteASortir`) : URSSAF et CFP, TVA, impôt sur le revenu, CFE, appelés ou courus ; ventilée par nature | ✅ 14/11 — le total de provisions du Pilote et sa ventilation ; le détail le lit, ses lignes l'expliquent (IR et TVA courue « dont », compris) |
| La vignette et le détail de la dette lisent ce même total ; test d'accord | ✅ 14/11 — nature par nature, sur les deux jeux complets ; un écart restant s'affiche |

### Lot 34 — La frise aux dates officielles

| Ligne | État |
|---|---|
| Jalons réglementaires dans la frise (et plus seulement les échéances saisies), aux dates du relevé ci-dessus, source citée dans le code, report au jour ouvré | ✅ 20/11 — dans `obligationsEntre`, sources citées, report au jour ouvré ; sur la frise d'Obligations (lot 53, phase 3) |
| TVA : calendrier de la CA3 (entreprise individuelle par initiale), fin du régime simplifié au 01/01/2027 ; TVA autoliquidée d'un franchisé à la date de la CA3, en hypothèse dite | ◐ 20/11 — calculé (CIBS A161-29, CA12 au 04/05/2027 puis CA3 trimestrielle, mensuelle sur option ; acomptes au-delà de 1 000 €, sans jour inventé) et à l'écran (lot 53, phase 3 : ligne, frise, dossier, « date calculée »). Le régime de 2026 (`regimeTva`) et l'option mensuelle (`ca3Mensuelle`) se règlent dans Réglages › Fiscal, le nom de l'exploitant au Profil (lot 41). CGI 269 et les articles 66 et 196 de la directive cités sans avoir été ouverts : Légifrance et EUR-Lex refusent la lecture automatisée |
| Barèmes restants de L10 : profil CIPAV (demande un type d'activité au schéma), plafond de revenu fiscal de référence du versement libératoire, seuils de TVA spécifiques ; mention de franchise : **faite au lot 46** (datée, sources divergentes, revérification avant le 01/01/2027) | ⬜ |

### État de reprise (13/12, matin) — à lire en premier par la session qui reprend

**PR** : #417 (lot 30) et #418 (lot 30 bis) **prêtes, CI vert, « tu peux fusionner » dit** — à fusionner dans cet ordre. Lignée épuisée : relance à la main avec `docs/PROMPT-REPRISE.md`.

**Réponses du propriétaire du 13/12** : (1) 43 ter « cherche » → fait : SMIC 12,51 €/h au 1/12/2026 (décret n° 2026-1082), LFSS 2027 non adoptée (visée au 19/12) — ⏸ ; (2) lot 32 « pourquoi ? » → réponse donnée : le relevé a prouvé l'encaissé (117/117, solde exact), mais l'écart du CA de l'année et la reprise mission par mission ne se vérifient qu'avec la sauvegarde JSON de l'ancienne version (ce que l'ancienne affichait) ; lue dans le dossier temporaire seulement ; il peut refuser, la ligne se ferme alors ; (3) décisions 22 **et 23** : « Garder comme actuellement pour le moment » → 60, 61, 62, 47 ⏸ ; (4) lot 70 : « si tout est fini dans le dev alors oui, en prenant une vision de gestion d'entreprise et des indicateurs pertinents à avoir, puis de leur ergonomie. Quelles infos j'ai besoin d'avoir et est-ce que je la comprends facilement ».

**« Fini dans le dev » n'est pas vrai** (tri du 13/12) : en plus des lots bloqués, la liste porte des **restes ouverts** — une revérification datée (formule CIBS de la mention de franchise, **avant le 01/01/2027**), une trentaine de lignes « Venu de … » (pinceau, lignes de factures, écart, en cours, synchronisation, parcours de connexion), les trimestres de retraite « à placer », les doublons signalés (deux moyennes de dépenses, règle « téléphone » en double, règle de tarif écrite trois fois). **Proposé au propriétaire** : un lot 71 « les restes » d'abord (tri : périmé / propriétaire / texte officiel / actionnable, puis irréversible → faux → laid), le lot 70 ensuite. La **liste A** du lot 70 (décisions → indicateurs → fréquence) lui est soumise en même temps, à corriger.

**Méthode du lot 70 (conseiller, 13/12)** : A. ses besoins, liste courte validée par lui ; B. confrontée à `AUDIT-GRAPHES-ET-INDICATEURS.md` (manquants, doublons, sans question, mal placés) ; C. grille de compréhension (ses mots, période dite, estimation marquée, repère de comparaison, action à côté) ; D. planches seulement pour ce qui change, validées avant code ; `expert-plan` après A et B ; branche `-lot70` « après #418 » ; tout ajout au Pilote à la demande (≈ 0,2 Ko d'entrée).

### État de reprise (12/12, fin de matinée) — à lire en premier par la session qui reprend

**Lignée** : la session du 12/12 était au niveau 8 sur 8 ; le propriétaire l'a relancée deux fois par « Reprend ». À sa relève, il relance à la main avec `docs/PROMPT-REPRISE.md`.

**PR** : #416 fusionnée. **#417 (lot 30) en brouillon**, vise `main`, branche `claude/orchestration-redesign-screens-0ee3sz-lot30`.

**Fait** (lot 30) : tableau redéfini contre `direction/` ; `verifier:accessibilite` ; trois contrôleurs visuels ; congés pris (`congesPris`) ; **décision 35 livrée** (détection, « À faire », cases cerclées, bandeau « Trancher », question à la pose d'une plage ; pinceau gardé tel quel sur décision du propriétaire) ; « € » du héros ; plancher 10 px ; option B au planning téléphone ; CA12 « à déposer avant le … » ; nom de famille au Profil seul ; détail des Obligations non tronqué et compteur d'échéances ; « ● Calcul exact » à l'Analyse ; ordre du Pilote au téléphone (dans le DOM) ; axe vertical du « douze mois » ; pluriels ; centimes ; « Choisir un fichier » partout ; captures à la hauteur de la page ; inventaires à jour.

**Reste, dans l'ordre** : (a) #417 sortie du brouillon le 12/12 (« tu peux fusionner ») ; (b) **lot 30 bis fini le 13/12** — PR #418, « après #417 » ; ce qui demande un dessin est au lot 70, ligne par ligne avec la raison ; (c) 43 ter quand le SMIC au 1/1/2027 et la LFSS 2027 seront publiés ; 60/61/62/47 attendent les décisions 22 et 23 ; (d) lot 70 après les lots.

**Pièges** : les captures ne passent pas deux à la fois (chaque run construit `dist/`) — `pkill -f "vite preview"` avant ; `captures-app/` ne se committe pas ; entrée à **79,78 / 80 Ko**, rien de plus dans le paquet d'entrée (`Pilote.tsx`, `Pilote.heros`, `selecteurs.ts`, `store`, `schema`, `navigation`, `format.ts`) ; `Activite.conges.tsx` est la plage de congés, le bandeau des conflits est `Activite.aTrancher.tsx`.

**Décisions du propriétaire reçues en conversation (12/12)** : décision 35 — un congé posé et travaillé s'alerte et se tranche ; planche `conge-travaille` validée ; option B au planning téléphone ; le pinceau garde sa règle (« C'est bon comme ça ») ; revue d'ergonomie et d'utilité après les lots (lot 70), avec au Pilote le bénéfice après impôt et la progression N−1 comme point de départ.

### État de reprise (12/12, nuit) — à lire en premier par la session qui reprend

**Ce bloc vit sur la branche `claude/orchestration-redesign-screens-0ee3sz-lot69bis`** (PR **#416**). #411, #413, #414 et #415 sont **fusionnées** (11/12) : #416 ne porte plus que ses propres commits et vise `main`.

**Fait** : lot 69 bis livré sur #416 (ligne 30 ter ter, ✅). Planche `tva-a-ta-charge.html` **validée par le propriétaire le 11/12** (« Ok » à la question : emplacement, libellé, correction au mois d'encaissement d'origine). Annotation `Recette.tvaEnDedans`, dérivation `partsDe`, prédicat commun `tvaDueNonPortee`, lien `Echeance.obligation` et règle `obligationDeTva`, **schéma 36**. Passage à la TVA lu sur le **reçu**. Liens du dossier `#/factures/tva-<id>`.

**Reste, dans l'ordre** :
1. Surveiller #416 jusqu'à la fusion (CI, revues). Après fusion : `git fetch origin main`, nouvelle branche `-lot70` depuis `main` pour la suite.
2. **43 ter** (ligne 26 ter) : PASS 2027 = 48 900 € (arrêté du 18/11/2026) ; attendre le **SMIC horaire au 1er janvier 2027** (décret de fin décembre) et les taux de la **LFSS 2027** avant de saisir `bareme(2027, …)` dans `bareme/tns.ts` — avant juin 2027.
3. 60, 61, 62 ⏸ (décisions 22, 23) ; 47 ⏸ : rien d'actionnable sans le propriétaire.

**Pièges** : entrée à **79,86 / 80 Ko** — extraits ce lot : `remunerationDuMois` → `selecteurs.flux`, `facturesAEncaisser` → `selecteurs.aEncaisser`. Les lecteurs du FACTURÉ à l'émission (Activité « réalisé », Argent « chiffre par mois ») restent au montant du document, volontairement. Captures : scènes `factures-tva-due`, `factures-tva-fixee`, `factures-tva-a-charge` (scènes `declarerRefus`, `tvaFixee`), à 1 440 et 390 ; `captures-app/` ne se committe pas. Aucun `Co-Authored-By` nommant un modèle. Aucune donnée réelle dans le dépôt.

**Décisions du propriétaire reçues en conversation** : 11/12, « Ok » — planche du geste validée telle quelle, correction rattachée au mois d'encaissement d'origine.

**Lignée** : session du 11/12 (nuit) au niveau 7 sur 8 ; relève faite à ≈ 320 000 jetons ; la suivante est au niveau 8, **la dernière** : à sa relève, prévenir le propriétaire (relance à la main avec `docs/PROMPT-REPRISE.md`).

### État de reprise (11/12, nuit) — à lire en premier par la session qui reprend

**Ce bloc vit sur la branche `claude/orchestration-redesign-screens-0ee3sz-lot69bis`** (PR du lot 69 bis, brouillon, « à fusionner après #415 »), créée depuis la pointe du lot 69. #411, #413, #414 et #415 sont prêtes (« tu peux fusionner » dit), non fusionnées ; le propriétaire fusionne dans l'ordre.

**Fait** : lot 69 livré sur #415 (ligne 30 ter bis). Règle lue avant le code : depuis le 01/01/2025, la franchise cesse **au jour** du dépassement (rescrit BOI-RES-TVA-000198 du 28/05/2025, § 1.2 ; CGI 293 B, III ; loi 2023-1322 du 29/12/2023, art. 82) ; le BOFiP BOI-TVA-DECLA-40-10-20 du 18/01/2023 (« 1er jour du mois ») commentait le texte d'avant. Dépenses au jour de paiement (`regimeTvaLe`) ; recettes au mois de prestation (`regimeTvaDeRecette`, CGI 269, 1-a bis, BOI-TVA-BASE-20-20) ; émetteur d'une facture au mois couvert (`emetteurDe(…, moisPrestation)`, CGI 283-3) ; provision : reçu × 20/120 sur les prestations d'après le passage encaissées sans TVA.

**Reste, dans l'ordre** :
1. ~~**Lot 69 bis**~~ ✅ livré le 11/12 sur la PR #416 (planche validée, « Ok » du propriétaire ; voir la ligne 30 ter ter). Pour mémoire : (1) planche du geste « TVA à ta charge » d'après `docs/design/direction/` et ses règles, **soumise au propriétaire avant tout code** (écran sans maquette) — la facture encaissée est verrouillée (`FormulaireCorrection`) : le geste fixe la TVA en dedans du reçu (montant × 20/120) sans réécrire le document envoyé, et lève l'abstention du lot 67 ; (2) prédicat commun « prestation d'après le passage sans TVA » (le compteur « à traiter » compte 0 connu, le dossier et la provision seulement nul) — trancher avec le conseiller ; (3) rattachement d'une échéance de TVA à son obligation ; (4) acomptes payés dans la provision, à vérifier.
2. 43 ter avant juin 2027 ; 60, 61, 62 ⏸ (décisions 22, 23) ; 47 ⏸.

**Pièges** : **entrée à 79,99 / 80 Ko** — tout ajout à `selecteurs.ts` ou `bareme/tva.ts` demande d'extraire encore (analyse : construire avec `vite build` en `write:false` et trier `entry.modules` par `renderedLength` ; ce qui n'est lu que par des écrans différés part dans un module à part, comme `selecteurs.flux`). Les pieds d'obligation de TVA lisent `aPayerExact`. `docs/design/captures-app/` est ignoré par git : regénérer et relire (`--jeu=essai`, `--largeur=390`, scènes `declarer*`), ne pas committer. Légifrance refuse la lecture automatisée (403, et le classifieur refuse curl) : passer par le BOFiP, Service-Public, ou une recherche web restreinte à `bofip.impots.gouv.fr`. Aucun `Co-Authored-By` nommant un modèle. Aucune donnée réelle dans le dépôt.

**Décisions du propriétaire reçues en conversation** : aucune nouvelle depuis la décision 34.

**Lignée** : session du 11/12 (soir) au niveau 6 sur 8 ; la suivante sera au niveau 7 ; relève à ≈ 250 000 jetons.

### État de reprise (11/12, soir) — à lire en premier par la session qui reprend

**Ce bloc vit sur la branche `claude/orchestration-redesign-screens-0ee3sz-lot69`** (PR du lot 69, brouillon, « à fusionner après #414 »), créée depuis la pointe du lot 68. #411, #413 et #414 sont prêtes (« tu peux fusionner » dit), non fusionnées au 11/12 au soir ; le propriétaire fusionne dans l'ordre.

**Fait** : lot 68 livré sur #414 (ligne 30 quater) — cases de la CA12 et de la CA3 à l'euro, pied au centime sur les mêmes filtres (`aPayerExact`), acomptes sur la case 57 de N−1, panneau des lignes sur la période de l'obligation, A3 Union et hors Union, acompte et CFE en trois lignes. BOFiP lu pour le 69 (voir le bloc suivant, point 2) : version du 01/07/2026, « à compter de la date dudit dépassement » ; **réserve** : version en vigueur à fin 2025 non relue.

**Reste, dans l'ordre** (mis à jour le 11/12 au soir, session suivante) :
0. ~~Lot 69~~ ✅ code livré sur la PR du lot 69 (ligne 30 ter bis) : la version en vigueur au dépassement est le rescrit BOI-RES-TVA-000198 du 28/05/2025 — **au jour du dépassement depuis le 01/01/2025** ; le BOFiP du 18/01/2023 commentait le texte d'avant. Suite : **lot 69 bis** (ligne 30 ter ter), planche du geste « TVA à ta charge » au propriétaire d'abord. **Piège** : l'entrée est à 79,99 / 80 Ko après le lot 69 (`fluxDuMois`, `echeancesAPayer`, `impotAMettreDeCote`, `versementsConnus` sortis vers `selecteurs.flux`) : tout ajout à `selecteurs.ts` ou `bareme/tva.ts` demandera d'extraire encore.
1. (historique) **Lot 69** : d'abord lire, dans l'historique de `https://bofip.impots.gouv.fr/bofip/1079-PGP.html/identifiant%3DBOI-TVA-DECLA-40-10-20-20260701`, la version en vigueur au dépassement du propriétaire (fin 2025 ; l'agent web a indiqué une version du 18/01/2023, `…identifiant%3DBOI-TVA-DECLA-40-10-20-20230118`, et la loi de finances 2025 a pu changer la règle entre les deux). Elle décide : bascule au mois ou à la date, et critère prestation (fait générateur) ou encaissement — ce qui touche aussi le filtre de `montantDuDossierTva` (lot 67). Puis le plan du bloc suivant (point 2). Conseiller avant de coder.
2. 43 ter avant juin 2027 ; 60, 61, 62 ⏸ (décisions 22, 23) ; 47 ⏸.

**Pièges** : les pieds d'obligation de TVA lisent `aPayerExact` (au centime), jamais la case arrondie — le test « obligations contre Trésorerie » (`Pilote.echeances.test.ts`) tombe sinon. `docs/design/captures-app/` est ignoré par git : les captures de l'application se regénèrent (`node scripts/capturer-app.mjs --ecran=declarer`, scènes `declarer*` sur des données fictives) et se relisent, elles ne se committent pas. Aucun `Co-Authored-By` nommant un modèle. Aucune donnée réelle dans le dépôt.

**Lignée** : session du 11/12 au niveau 5 sur 8 ; relève à ≈ 250 000 jetons.

### État de reprise (11/12) — à lire en premier par la session qui reprend

**Ce bloc vit sur la branche `claude/orchestration-redesign-screens-0ee3sz-lot68`** (PR **#414**, brouillon, « à fusionner après #413 ») : `git fetch origin` puis `git checkout` de cette branche. #411 et #413 sont prêtes (« tu peux fusionner » dit), non fusionnées au 11/12.

**Fait** : planche du lot 68 (`design/direction/declarer.html`, capture `declarer-calme.png`) **validée le 11/12 (décision 33)**. Numéros de case sourcés : formulaire 3517-S-SD 2026 (impots.gouv `formulaires/3517-s-sd/2026/3517-s-sd_5291.pdf`), notice 3517-S-NOT-SD 2025 (`…/2025/3517-s-sd_4980.pdf`), notice 3310-CA3-SD 2026 (`formulaires/3310-ca3-sd/2026/3310-ca3-sd_5426.pdf`). Le PDF se lit par `pdftotext -layout` après WebFetch (le sous-agent seul rend des octets). Décisions 32 (vision légale : seuils proratisés l'année de création, BOFiP BOI-TVA-DECLA-40-10-10 §285, §290, §295), 33, 34 consignées. Test `Compte.synchro` stabilisé (même course que son voisin).

**Pourquoi le lot 68 passe avant le 69** : le 69 attendait une réponse (reçue le 11/12, décision 34) et la planche du 68 était validée la première ; le 68 ne touche pas la provision.

**Reste, dans l'ordre** :
1. ~~**Lot 68, le code**~~ ✅ livré le 11/12 sur #414 (voir la ligne 30 quater). Le plan qui suit est gardé pour mémoire :
   - fonction pure dans `domain/calculs/` (ex. `casesDeDeclaration.ts`) : CA12 (5A base/taxe, AC base/taxe, 16·19, 20, 22·26, 28, 30, 33·54·56, 57) et CA3 (A1, 08, A3, 20, 16/23, TD, 28, 32) ; valeur `Resolution` en euros entiers ; **chaque case arrondie à l'euro, totaux = somme des cases arrondies** (notice 3517 : « ne portez pas de centimes ») ; un rationnel par case ;
   - **refus propagé** : 5A ◇ ⇒ 16 à 56 et 57 ◇ ; test nommé ;
   - case 30 : saisies rattachées à `tva-acompte-AAAA-07` / `-12` ; col. 1 payé (`montantPaye ?? montant`), col. 2 attendu non payé ; sous 550 € / 400 € attendus, seul le payé (notice 3517, ligne 30) ; payé ≠ attendu ⇒ ◇ « peut mêler le solde N-1 (lot 69) », sans ventiler ;
   - **une source** : le pied du dossier CA12 lit la case 56 (aujourd'hui `montantDuDossierTva`, avant acomptes) ; l'acompte = case 57 de N-1 × 55 % / 40 %, dispense comparée à la case 57 (`selecteurs.obligations.ts`, `tva()`, utilise encore `precedente.valeur`) ; FREEL ne distingue pas la TVA sur immobilisations (ligne 23) : le dire en hypothèse ; si la provision ne retranche pas les acomptes payés, le noter au lot 69, ne pas élargir ;
   - `DossierTvaPanneau` (`Argent.tva.tsx`) ouvert sur la période de l'obligation (année CA12, mois/trimestre CA3), ‹ › du même pas ; depuis les registres, `declarationTvaDe` de l'année en cours ; `onRegistre('tva')` doit passer la période ;
   - **libellés A3 / AC** : tout prestataire non établi en France, Union ou non (notice CA3 2026 : « articles 259-1° et 283-2 ») ; retirer « à confirmer » ; mutation sur le libellé et sur le filtre de provenance ;
   - **taxe de A3 en 08** : non dite par la notice ; lire le formulaire 3310-CA3-SD 2026 lui-même, sinon « case à confirmer » (première CA3 au printemps 2027) ;
   - acompte (`DossierTva`, id `tva-acompte-*`) : calcul en trois lignes ; CFE (`DossierCfe`) : `cfeAuDouzieme` (avis N-1 × m/12) et `cfeDueSansReference` tels quels ; 1447-C sans montant ;
   - seuls des modules différés importent la fonction ; entrée 79,7 / 80 Ko : mesurer après build ;
   - captures de l'application (CA12 estimée et refusée, acompte, CFE ; Calme et Nuit ; 1 440 et 390) après `npm run build` ; trois inventaires (`AUDIT-GRAPHES-ET-INDICATEURS.md` : une ligne par case ou groupe) ; mutations : arrondi, signe de la case 30, période du panneau, libellé A3.
2. **Lot 69** (faux), décision 34 reçue : **aucune facture rectificative envoyée** ; le propriétaire a collecté la TVA à partir de décembre 2025. **BOFiP lu le 11/12** (versions du 01/07/2026) : BOI-TVA-DECLA-40-10-20 §160 « redevable de la taxe pour les prestations […] dont le fait générateur intervient à compter de la date dudit dépassement » ; « les encaissements relatifs à des prestations de services réalisées avant la date du dépassement […] ne sont pas grevés de la taxe » ; BOI-TVA-DECLA-40-10-10 §130 « à compter de la date à laquelle intervient ce dépassement », §290 « dès la date du dépassement ». Le « 1er jour du mois » n'apparaît qu'au §180 (crédit de départ). Sur cette version, la date fait foi et FREEL, qui bascule au mois, serait faux — et le critère serait la date de la PRESTATION (fait générateur), pas celle de l'encaissement, ce qui touche aussi le filtre du lot 67. **À confirmer sur la version en vigueur à la date du dépassement** (fin 2025) : celle du 01/07/2026 est rattachée à un « aménagement » de la franchise ; lire l'historique de 1079-PGP avant de coder le 69. Ancien libellé de la tâche : `assujettissementTva` compare bien au seuil majoré proratisé (§290, juste) mais bascule **au mois** du dépassement (`depuis = moisDepassement`), alors que le BOFiP dit « dès la date du dépassement » — règle d'avant 2025 (premier jour du mois) ? Lire BOI-TVA-DECLA-40-10-10 §130 et BOI-TVA-DECLA-40-10-20 §160 à 180 : si la date fait foi, des encaissements du mois antérieurs à l'opération qui franchit sont rangés à tort « assujetti » — faux chez nous, test nommé et mutation. Puis le geste « TVA à ta charge » (TVA extraite du montant reçu : reçu × 20/120) pour l'encaissement resté sans TVA, la provision de TVA du Pilote (`tvaAReverserDe`) et le rattachement d'une échéance de TVA (un solde N-1 payé en juillet se range sur l'acompte). Dire la règle appliquée et sa source à l'écran.
3. 43 ter avant juin 2027 ; 60, 61, 62 ⏸ (décisions 22, 23) ; 47 ⏸.

**Pièges** : aucun `Co-Authored-By` nommant un modèle (le dépôt le refuse) ; `capturer-direction.mjs` regénère aussi `analyse`, `compte`, `planche-nuit` avec des écarts de rendu : ne committer que la capture du lot ; `npm ci` avant tout script dans un conteneur neuf ; captures de l'application via Playwright (`executablePath: '/opt/pw-browsers/chromium'`) après `npm run build`. Aucun montant réel ni nom de client dans le dépôt.

**Lignée** : session du 8/12 au niveau 4 sur 8 ; relève à ≈ 210 000 jetons.

### État de reprise (8/12, soir) — à lire en premier par la session qui reprend

**Ce bloc vit sur la branche `claude/orchestration-redesign-screens-0ee3sz-lot67`** (PR **#413**, à fusionner après #411) tant qu'elle n'est pas fusionnée : `git fetch origin` puis `git checkout` de cette branche avant de lire.

**Fait** : lot 66 prêt (#411, « tu peux fusionner » dit au propriétaire). Lot 67 prêt (#413) : `montantDuDossierTva` (abstention nommant les pièces, trois au plus), acomptes de TVA émis dès 1 000 € (CGI 287, 3) avec montant ≈ 55 % / 40 %, ◇ quand la base ne se calcule pas ; `montantLisible` rend « ◇ » pour un montant refusé ; 1447-C sourcée.

**Lot 32 — l'écart du CA encaissé est expliqué** (données lues le 8/12 sur le « oui » direct du propriétaire, lecture seule, copies dans le dossier temporaire seulement, aucun montant ici) : une facture de 2026 payée mais non marquée encaissée ; la TVA d'une facture de 2025 non enregistrée (le client a payé TTC). Le relevé n'avait **pas** été importé. Un paiement de TVA de juillet 2026 mêlait le solde de 2025 et l'acompte de juillet. Corrections de données laissées au propriétaire (l'application tient sa copie locale ; la règle de sécurité 4 veut que l'écriture vienne de lui). Ses Réglages portent un début de TVA (`tvaDepuis`) antérieur au franchissement que FREEL calcule : question posée.

**Décision 32 (8/12)** : le propriétaire part du principe que sa TVA 2025 est juste (seuils pleins) ; le BOFiP dit l'inverse (seuils proratisés l'année de création) — signalé, réponse attendue. Question en attente aussi : a-t-il envoyé à son client une facture rectificative portant la TVA ? Elle décide du geste du lot 69. Lot 68 : planche soumise (PR #414, `design/direction/declarer.html`), réponse attendue.

**Reste, dans l'ordre** :
1. **Lot 69** (faux) : **question au propriétaire** — comment dire la TVA d'une facture encaissée sans TVA saisie : facture rectificative, ou TVA à sa charge ? Une facture encaissée est verrouillée (`FormulaireCorrection`) : sans ce geste, l'abstention du lot 67 n'a pas d'issue. Puis la provision de TVA du Pilote (`tvaAReverserDe`, compte ces encaissements pour zéro : disponible surévalué) et le rattachement d'une échéance de TVA (au mois : un solde de l'an passé payé en juillet se range sur l'acompte de juillet).
2. **Lot 68** : la valeur à déclarer avec son rationnel (TVA, CFE) — planche d'abord.
3. 43 ter avant juin 2027 ; 60, 61, 62 ⏸ (décisions 22, 23) ; 47 ⏸.

**Pièges** : entrée 79,7 Ko pour 80. Aucun `Co-Authored-By` nommant un modèle (refusé). `docs/design/captures-app/` est ignoré par git. Un contrôle visuel sur données factices se fait par un script Playwright gardé dans le dossier temporaire (`executablePath: '/opt/pw-browsers/chromium'`), après `npm run build` — un `dist` d'avant la correction photographie l'ancien code. Aucun montant réel, aucun nom de client ou de banque dans le dépôt.

**Lignée** : session du 8/12 au niveau 3 sur 8 ; relève à 423 000 jetons.

### État de reprise (7/12, midi) — à lire en premier par la session qui reprend

**Fait** : #410 (lot 43 bis) et #412 (lot 32 bis, retenue à la source dans l'import CSV) fusionnées. **Lot 66** (rapport de synthèse en PDF, décision 29) ouvert sur `-lot66`, empilé sur `-lot43bis` : planche `docs/design/direction/rapport-synthese.html` soumise au propriétaire, **aucun code avant sa réponse**.

**Décisions du propriétaire (7/12)** : rapport PDF de l'ancienne version — « oui » (décision 29, lot 66). Lot 32 : un export CSV annoncé ; la sauvegarde JSON complète lui est demandée en plus — dossier temporaire de la session seulement. Décisions 22 et 23 : reportées (« on reste comme ça » ; « gratuite dans un premier temps ») — lots 60, 61 et 62 en ⏸, dus avant toute ouverture au public.

**Reste** : lot 66 après la planche ; 43 ter avant juin 2027 ; lot 32 à l'arrivée des fichiers ; 60, 61 et 62 ⏸ (décisions 22 et 23) ; lot 47 ⏸.

**Pièges** : le morceau différé le plus lourd (Outils) est à 35,6 Ko pour 40 depuis le lot 43 bis (calcul du comparateur partagé), l'entrée à 79,6 Ko pour 80 — le rapport sera un morceau à part, chargé au clic, jamais dans l'un ni dans l'autre.

### État de reprise (7/12) — à lire en premier par la session qui reprend

**Fait** : #407 (lot 43), #408 (lot 44), #409 (lot 45) **fusionnées**. **#410** (lot 43 bis : poids des frais sur Achats ; en franchise, ni tuile ni colonne ni sous-titre de TVA) — branche `-lot43bis`.

**Décisions du propriétaire (6/12, tard)** : planche 43 bis — option B « Oui » ; en franchise, « Comme l'audit » (tuile, colonne et sous-titre de TVA adaptés).

**Reste** : 43 ter (barème TNS 2027) attend la publication des taux 2027, avant juin 2027 ; le lot 32 attend l'export du propriétaire ; sécurités 60 et 61 attendent les décisions 22 et 23 ; le rapport PDF de synthèse de l'ancienne version (`exportPDFReport`) est **à arbitrer** (relevé au lot 45). Le lot 47 reste ⏸. Rien d'autre n'est faisable sans le propriétaire.

**Lignée** : la session du 7/12 est au niveau 1 sur 8 (relance manuelle du propriétaire) ; sa relève a été créée après #410, contexte dépassant 250 000 jetons.

**Pièges** : entrée 79,6 Ko pour 80 — au prochain ajout dans l'entrée, extraire. La démonstration et le jeu d'essai sont sous ACRE en 2026 : le comparateur et la bande d'Achats s'y abstiennent ; pour voir l'équilibre à l'écran, retoucher les faits dans `localStorage` (script jetable, hors dépôt). Aucun `Co-Authored-By` nommant un modèle (refusé).

### État de reprise (6/12, nuit tard) — à lire en premier par la session qui reprend

**Ce bloc vit sur la branche `claude/orchestration-redesign-screens-0ee3sz-lot45`** tant que #409 n'est pas fusionnée : la session qui reprend la récupère (`git fetch origin` puis `git checkout` de cette branche) avant de lire.

**Fait** : lot 43 (comparateur micro-BNC / déclaration contrôlée) — **#407**, prête, à fusionner. Lot 44 (compte rendu par courriel ; case « Cette semaine » du Pilote) — **#408**, à fusionner après #407 (sortie du brouillon une fois CI verte et conseiller d'accord). Décision 28 : les trois planches 43, 44, 45 validées par le propriétaire (« OK »).

**Lot 45** (raccourcis clavier, PR **#409**, à fusionner après #408) : **fait le 6/12** — aide par « ? » (panneau latéral, chargé au premier « ? » par l'écouteur déjà posé), interrupteur de Réglages › Affichage, aucun raccourci au téléphone (sans interrupteur, des raccourcis d'une lettre resteraient incoupables), cinq mutations qui tombent, captures `raccourcis-aide` et `reglages-affichage` relues, inventaires portés. **Reste, dans l'ordre** : lots 43 bis (poids des frais sur Achats, **planche à soumettre**) et 43 ter (barème TNS 2027, avant juin 2027) ; le lot 32 attend l'export du propriétaire ; sécurités 60 et 61 attendent les décisions 22 et 23. Le lot 47 reste ⏸.

**Pièges** : le morceau différé d'Outils pèse 39,3 Ko pour 40 — au prochain ajout, **extraire** (charger le comparateur à la demande), jamais relever ; l'entrée **79,6 Ko pour 80** après le lot 45 : au prochain ajout dans l'entrée, extraire. Tout « € » affiché passe par `<Montant>` (contrôle de confidentialité). Un refus de calcul est un état (`role="status"`), pas une alerte : le jeu d'essai refuse tout `role="alert"`. La démonstration est datée du jour : pour capturer une semaine pleine ou le comparateur sans abstention, horloge fixée et faits retouchés dans `localStorage` (script de capture jetable, hors dépôt). Aucun `Co-Authored-By` nommant un modèle.

### État de reprise (6/12, soir) — à lire en premier par la session qui reprend

**Fait** : #403 (lot 54 clos), #404 (lot 55 : table des factures) et #405 (lot 40 quinquies) **fusionnées** ; **#406** (foyer incomplet : le disponible en alerte, décision du propriétaire) — vérification et CI verts, validée par le conseiller, **à fusionner**. Le lot 47 reste ⏸ (décision du propriétaire du 4/12).

**Reste, dans l'ordre du tableau** : lot 43 (comparateur micro-BNC / déclaration contrôlée — calcul fiscal : **conseiller AVANT**), puis 44, 45 ; le lot 32 attend l'export du propriétaire ; la ligne du lot 52 (◐, restes du 4/12) est à relire contre les lots 52 bis à quater ; les sécurités 60 et 61 attendent les décisions 22 et 23. Reporté au lot 30 : les vues que la démonstration ne peut pas montrer (pièces que plus rien ne désigne, achat avec pièce et « Partager la photo »).

**Décisions du propriétaire (6/12, soir)** : « Retirer » un compte seulement pour le compte choisi à l'import — **oui** ; le chevron reste sur chaque rangée de la table des factures — « non, faut garder l'accès » (écart à la maquette assumé). **Tranchée le 6/12, soir** : le Disponible quand le foyer fiscal est incomplet — « autant mettre l'info en alerte pour amener à compléter l'info manquante » : fait (PR #406), alerte ambrée « ▲ Ton disponible est surévalué » avec ce qui manque et le lien « Compléter ton foyer fiscal », au Pilote et à la Trésorerie ; le bandeau « Montants sous-évalués » du Pilote ne redit plus ce motif.

**Pièges** : aucun `Co-Authored-By` nommant un modèle ; `docs/design/captures-app/` est ignoré par git ; lancer les captures avec `--port=<libre>` ; une vue de capture peut régler une liste avant d'ouvrir (`choisir: [libellé, option]`, `capturer-app.mjs`) — « Tes comptes » n'existe qu'au jeu d'essai. **Lignée 8/8 : aucune session de relève ne se crée** — le propriétaire relance à la main avec `docs/PROMPT-REPRISE.md`.

### État de reprise (6/12, nuit) — à lire en premier par la session qui reprend

**Fait** : #399 (lot 52 quater : case Activité, périodes de l'Analyse, vocabulaire) et #401 (« Chiffre d'affaires réalisé et encaissé », tranché par le propriétaire) **fusionnées**. **#402** (lot fiscal, tableau ci-dessous) : vérification et CI verts, validée par le conseiller, **à fusionner**.

**Reste** : le tableau d'ordre — lot 54 (Graphiques), lot 55, lot 47 (facture électronique, avant le 01/09/2027). Écrans codés sans maquette, à faire valider à l'œil : la carte « Flux de trésorerie, <mois> » (Analyse, pas Mois), Réglages › Activité, Réglages › Impôt (d'après la planche (c)).

**Décisions du propriétaire (6/12)** : le titre « réalisé et encaissé » (« Facture sera vraiment le montant à partir du moment où j'envoie une facture ») ; au barème, foyer incomplet → « Tu peux te verser » **s'abstient**. **Question ouverte** : dans ce cas, le Disponible reste affiché, marqué « ◇ sans ton impôt sur le revenu » (jeu d'essai : surévalué d'environ 9 665 €) — le garder, ou le masquer aussi ?

**Décisions prises sans le propriétaire** : première année d'activité, objectif sur ses mois et repos au prorata ; « sans objet » depuis la création pour le seuil et N−1 ; plafond GÉNÉRAL du quotient familial pour toute demi-part (surestime l'impôt d'un parent isolé — sens prudent) ; un dossier sans rien d'imposable au barème n'est pas bloqué ; les crédits d'impôt ne changent pas le coût de l'activité.

**Pièges** : les tests au barème posent un foyer complet avec `FOYER_SANS_ALLEGEMENT` (`src/test/foyer.ts`), sinon la provision refuse ; « À compléter : » porte une espace insécable (regex `/À compléter.: /`) ; un `Co-Authored-By` nommant un modèle est refusé. **Lignée 7/8 : aucune session de relève ne se crée** — relance à la main avec `docs/PROMPT-REPRISE.md`.

### Lot fiscal — l'impôt au barème au plus juste, la CFE au douzième — PR #402

Planche `lot52quater-tour2.html`, (c), validée (« OK pou tout »). **Décision du propriétaire (6/12)** : tant que le foyer fiscal est incomplet au barème, « Tu peux te verser » **s'abstient** (montant non affiché, « Verser » désactivé, « À faire » mène au formulaire) — aujourd'hui il compte l'impôt pour zéro (jeu d'essai : 7 750 € → 17 415 € sans les parts).

| Ligne | État |
|---|---|
| Calcul : plafonnement du quotient familial (CGI 197 I-2), pensions alimentaires déduites avec le PER (CGI 156 II), réductions puis crédits d'impôt après la décote ; une seule source (`impotDuFoyer`), des deux côtés du surcroît, comparateur compris | ✅ 6/12 — plafond 1 791 € (2024) et 1 807 € (2025) par demi-part, lus au BOFiP (BOI-IR-LIQ-20-20-20, versions 2025 et 2026) ; plafond général pour toute demi-part (parent isolé, personne seule : sens prudent, dit en commentaire) ; crédits neutres pour le surcroît de l'activité (test) ; trois mutations tombent |
| Schéma 35 : pensions, réductions et crédits d'impôt (montants annuels, `null` = non renseigné) ; Réglages › Impôt en trois groupes, « ◇ N à compléter » | ✅ 6/12 — le foyer quitte « Paramètres fiscaux » pour sa section |
| Au barème, foyer incomplet : provision `refuse`, ligne « À faire », versable qui s'abstient | ✅ 6/12 — Pilote, cascade et titre du versement tenable disent « ◇ À compléter : ton foyer fiscal », « Verser » se retire ; un dossier sans rien d'imposable au barème n'est pas bloqué. Le versement tenable est nul à la source (`projeterDisponible`, `sansVersementTenable`) : titre, case du Pilote, flux, « dans un an » suivent. L'impôt inconnu se dit « ◇ à compléter » (héros, « Ce qui est dû »), le disponible « ◇ sans ton impôt sur le revenu » — remplacé le 6/12, soir, sur décision du propriétaire, par une alerte « ◇ Ton disponible est surévalué » avec le lien qui le corrige (PR #406) |
| CFE provisionnée au douzième du dernier avis (◇), à 0 une fois l'avis de l'année saisi, rien l'année de création | ✅ 6/12 — `selecteurs.cfe.ts`, datée au 15 décembre dans le dû ; deux mutations tombent. Due sans avis de l'an passé (deuxième année) : « ◇ Due cette année · rien de côté avant l'avis de novembre ». Limite : un acompte de juin (CFE ≥ 3 000 €) saisi annule le douzième jusqu'à l'avis |
| TJM net lissé au taux effectif de l'exercice | ✅ déjà en place : impôt au taux effectif de l'exercice (`tauxImpotBareme`), dépenses et CFE réparties sur les journées de `moisLisse` ; il suit le nouveau calcul de l'impôt sans changement |

### Lot 52 quater — case Activité, périodes de l'Analyse, vocabulaire — PR #399

| Ligne | État |
|---|---|
| Case Activité du Pilote : taux d'occupation à ce jour (mois courant coupé au jour, `joursDuMoisJusquA`), objectif en jours (faits · signés · à trouver), « couvert jusqu'au … », CA encaissé et projeté, lien vers l'Analyse | ✅ 6/12 — `selecteurs.activite.annee.ts` ; faits = numérateur du taux (test) ; mutation de la coupure : deux tests tombent. Démonstration au 10 juin : 42 % (45/108), objectif 227 j (2026 compte 252 ouvrés, la planche en supposait 250) |
| Jours de repos de l'année (schéma 34, migration 33 → 34 qui comble 25), Réglages › Activité ; une source pour l'objectif et le TJM plancher (`joursVises` : ouvrés − max(repos, congés posés)) | ✅ 6/12 — TJM plancher de la démonstration 149 → 165 € (229 j) ; mutation max → somme : deux tests tombent |
| Périodes de l'Analyse : Exercice · Trimestre · Mois · Depuis la création, une commande pour tout l'écran ; portée par carte et ses étiquettes ; CFE répartie au prorata de l'encaissé sur un trimestre ou un mois (◇) ; volet de la même période que le héros | ✅ 6/12 — `selecteurs.periode.ts` (une règle de bornes, que l'année de l'Analyse et la case Activité lisent) |
| La vue Année de la Trésorerie déménage dans l'Analyse (« Rémunération : capacité et versé », versé dans la barre) ; la Trésorerie perd sa commande ; `fluxDUnAutreMois` retrouve un écran au pas « mois » | ✅ 6/12 — `Activite.analyse.remuneration.tsx` ; `#/tresorerie/annee` mène à l'Analyse |
| Vocabulaire du tour 2 (titres et étiquettes de portée) | ✅ 6/12 |

### État de reprise (6/12, après-midi) — à lire en premier par la session qui reprend

**Fait** : #398 **fusionnée**. **#399** (lot 52 quater, brouillon) : deux tours de planches, **tous deux validés** — `docs/design/direction/pilote-activite.html`, `analyse-periodes.html`, `lot52quater-tour2.html` (+ captures) ; réponses verbatim plus haut dans ce bloc du lot 52 (« Réponses du propriétaire aux planches » puis « OK pou tout »). **#400** (lot 54 bis, `-lot54bis`, empilée sur #399) : impôt et TVA nommés sous les barres du dû (`BarreRepartition nommee`, seuil selon la longueur du nom), liste de « Ce qui est dû » dans l'ordre de la barre ; verifier et CI verts, inventaires à jour, **sortie du brouillon, à fusionner après #399**.

**Reste — à coder sur `-lot52quater` (#399), dans cet ordre** :
1. **Case Activité du Pilote** (planche tour 2, (a)) : taux d'occupation à ce jour (Σ jours travaillés ÷ Σ ouvrables, bornes `bornesDeLAnnee`, mois courant **coupé à aujourd'hui** — `moisEnChiffres` rend le mois entier : la coupure est le seul calcul nouveau, test nommé + mutation) ; objectif en jours (faits · signés · à trouver ; objectif = ouvrés − repos, congés posés décomptés des 5 semaines, jamais retirés deux fois) ; « couvert jusqu'au … » seul ; CA encaissé et projeté = `plafondDeLAnnee()` (`encaisse`, `projete`) ; lien vers l'Analyse. Démonstration : 43 % (46,5/109), 65 j faits+signés sur 225.
2. **Réglage « repos par an »** (Réglages › Activité, 5 semaines par défaut) : un fait stocké → **schéma +1 et migration**, une seule source qui nourrit aussi `tarifPlancher` (`selecteurs.analyse.besoin.ts` : il compte aujourd'hui tous les jours non posés comme facturables).
3. **Périodes de l'Analyse** : commande Exercice · Trimestre · Mois · Depuis la création pour tout l'écran ; portée par carte (tableau de `analyse-periodes.html`, vocabulaire de `lot52quater-tour2.html`) ; la vue Année de la Trésorerie déménage (« Rémunération : capacité et versé », versé dans la barre de capacité) et la Trésorerie perd sa commande Mois/Année ; `fluxDUnAutreMois` trouve son écran au pas « mois ». Au barème, un net mensuel = CA de la période × taux effectif de l'exercice, marqué ◇.
4. **Vocabulaire** (tableaux de la planche tour 2) : renommer titres et étiquettes — des tests sur les titres tomberont, les trois inventaires bougent.
Lot à part, **après** : **lot fiscal** (planche tour 2, (c)) — infos fiscales obligatoires au barème (`refuse` + « À faire » + Réglages › Impôt), pensions alimentaires, réductions et crédits d'impôt en montant annuel (schéma + migration), plafonnement du quotient familial (aujourd'hui dans `ignore` de `provisionImpotRevenu`), CFE provisionnée au douzième du dernier avis (aujourd'hui elle entre d'un bloc à la saisie de l'avis), TJM net lissé au taux effectif. Conseiller et sources officielles (CGI 197, 156 II, 163 quatervicies, 1478) avant le code.

**Pièges** : un commit dont le `Co-Authored-By` porte un nom de modèle est **refusé** par le contrôle de la session (règle 11) — n'en mettre aucun. `ready_for_review` a été refusé une fois par ce même contrôle, puis accepté après l'accord du propriétaire en conversation. Un `npm run verifier` lancé avec `&` dans une commande au premier plan continue de tourner : n'en lancer qu'un, en arrière-plan. La légende de « Ce qui est dû » est désormais impôt d'abord (écart assumé à `planche.html`). Lignée : **7/8** à la création de la session suivante — la suivante devra prévenir le propriétaire au lieu de se relayer.

### État de reprise (6/12) — à lire en premier par la session qui reprend

**Fait** : **#396** (lot 52 bis : « À déclarer, à payer » du Pilote lit les obligations, « ≈ » et état de déclaration) fusionnée. **#397** (lot 40 quater, session parente) reprise, conflit d'inventaire résolu, fusionnée. **#398** (lot 52 ter : « À faire » compact ; flux de la Trésorerie en deux colonnes, sans commande de mois ; impôt à mettre de côté sous « Ce qui est dû » ; « il manque … pour ton besoin » dans la carte du solde) **sortie du brouillon, validée par le conseiller, à fusionner par le propriétaire**.

**Décisions du propriétaire (6/12)** : verbatim dans « Reste du lot 52 » (bloc « Réponses du propriétaire »).

**Reste — lot 52 quater** (branche `-lot52quater`, depuis la pointe de `-lot52ter`, PR « à fusionner après #398 ») : deux **planches à soumettre avant le code**, en un seul envoi. **Soumises le 6/12** : `docs/design/direction/pilote-activite.html` et `analyse-periodes.html` (captures dans `captures/`), sept questions numérotées avec une réponse recommandée, plus la palette impôt/TVA du lot 54 ; **en attente de réponse, aucun code avant**.

**Réponses du propriétaire aux planches (6/12, verbatim)** et ce qu'elles impliquent :
- (1) « 1a. Les 2. Sachant que mon objectif est à définir mais ça peut être de prendre le 100% de jours ouvrés 5 semaines de jours de repos que je prends sur l'année. » → les deux taux : occupation à ce jour (A) et, pour l'année entière, une **progression vers un objectif en jours** (jours faits + signés ÷ jours visés), pas un second « taux d'occupation ». Objectif = jours ouvrés − jours de repos de l'année ; repos réglable, **5 semaines (25 jours ouvrés) par défaut**. Un seul paramètre, qui doit aussi nourrir le tarif plancher (invariant 4), et sans retirer deux fois un congé déjà posé. **Re-planche** (a).
- (2) « Juste indiquer la date de fin d'activité » → la case ne garde que « couvert jusqu'au 28 août », sans les jours.
- (3) « ok » → la case mène à l'Analyse.
- (4) « OK + toute la période depuis le début » → pas Année / Trimestre / Mois **+ « Depuis le début »** (graphe en barres par année ; plafond et « an passé » sans objet sur cette période, dit sur la carte ; une année au barème sans infos fiscales rend `refuse`, jamais zéro).
- (5) « Ces phrases ne sont pas clair en fait je trouve je préférerais des termes comptable ou financier » → titres de cartes et étiquettes de portée de l'Analyse en termes comptables ou financiers (tableau actuel → proposé), le tutoiement reste. **Re-planche** (b).
- (6) « ok » → la vue Année de la Trésorerie déménage dans l'Analyse (« Ce que tu t'es versé », versé dans la barre de capacité).
- (7) « Oui pour le calcul des tjm net faut tout prendre en compte et lisser. Pour les provisions faut provisionner tous les mois pour en arriver au mois du paiement où y'aura 100% provisionné. Ça veut dire qu'il faut renseigner toutes les infos pour le calcul de l'impôt au plus juste de manière obligatoire. Donc prendre automatiquement le ÇA sur l'année concernée (sur l'année veut dire qu'elle prend en compte la projection si l'année est en cours) puis les autres revenus, les montant sur per et tout autres truc qui retire de l'impôt » → **lot fiscal à part** (calcul, schéma, migration ; conseiller et sources officielles avant le code) : net d'une période = CA de la période × taux effectif de l'année (lissé, une source) ; provisions accumulées chaque mois jusqu'à 100 % à l'échéance (vérifier `repartitionMensuelleImpot`, et la CFE avant avis) ; informations fiscales obligatoires au barème = provision `refuse` + ligne « À faire » + formulaire dans Réglages (pas de fenêtre bloquante) ; « tout ce qui retire de l'impôt » = charges déductibles (avant barème) ET réductions / crédits (après). **Re-planche** (c).
- (8) « ok sinon on fait des bonne couleur pour des yeux normaux et on fait cocher une option daltonien qui adapté les trucs pour lui dans ce cas seulement » → les segments impôt / TVA sont **nommés** ; l'option daltonien reste un repli, non construit.

**Second tour soumis le 6/12** : `docs/design/direction/lot52quater-tour2.html` (objectif en jours, vocabulaire comptable, Réglages › Impôt et provision au mois) — cinq questions ; **aucun code sur (a), (b), (c) avant réponse**. **Réponse du propriétaire (6/12, verbatim) : « OK pou tout »** → les cinq recommandations du second tour sont validées : case Activité telle que dessinée ; objectif = ouvrés − 5 semaines de repos, réglable, congés posés décomptés des 5 semaines, même réglage pour le TJM plancher ; vocabulaire des deux tableaux ; réductions et crédits d'impôt en montant annuel ; CFE provisionnée au douzième du dernier avis. Actés et codables : (2), (3), (6), (8), et la mécanique des périodes (sélecteurs, tests) sans ses libellés.

1. **Case Activité du Pilote** : « pourcentage global d'occupation sur la période (l'année) couplé à mon CA collecté + projection ». Définitions sur la planche, sans nouveau calcul : occupation = le calcul d'« Occupation du mois » étendu à l'année (à trancher : jusqu'à aujourd'hui, ou l'année entière planning compris) ; CA collecté = encaissé (BNC) ; projection = la source déjà lue par le Pilote et l'Analyse (`encaissementsAttendusParMois`, `beneficeNetProjete`).
2. **Périodes dans l'Analyse (2b)** : « dans l'analyse je dois pouvoir gérer les périodes ». À préciser sur la planche : année seule ou aussi mois / trimestre ; toutes les cartes suivent-elles ; la vue Année de la Trésorerie (capacité de versement, versé à l'intérieur de la barre) y déménage-t-elle. Elle reste en place jusque-là. `fluxDUnAutreMois` attend au domaine, sans écran.
Ensuite, le tableau d'ordre : lot 54 (Graphiques), lot 55, lot 47 (facture électronique, avant le 01/09/2027).

**Pièges** : les tests ciblés `src/ui src/state` ne couvrent pas `src/App.test.tsx` — le CI l'a montré deux fois ; lancer aussi `src/App.test.tsx` quand une commande ou une navigation change. Un `verifier` interrompu par `pkill` écrit quand même `EXIT=0` dans le journal : lire la ligne « Résultats ». La phrase d'impôt sous « Ce qui est dû » ne se voit pas sur la démonstration (versement libératoire) : capturer avec `--jeu=essai --ecran=tresorerie`. Lignée : 6/8 à la création de la session suivante.

### État de reprise (5/12, nuit tard) — à lire en premier par la session qui reprend

**Fait** : #393 et #394 **fusionnées**. **#395** (lot 41, `-lot41`) : code livré — numérotation (`app/src/domain/calculs/numerotation.ts`, un seul analyseur pour le suivant et les trous), mention des pénalités datée (`TAUX_DES_PENALITES_ECRIT_LE`), Réglages › Facturation « Ta prochaine facture portera … », Fiscal (régime de TVA, option CA3 mensuelle), Profil (« Ton nom de famille »). Inventaires à jour.

**Décision du propriétaire (5/12, en conversation)** : le jour où FREEL produit une facture, il continue **la suite de Tiime** (« La suite de Tiime ») — les factures d'un autre logiciel entrent dans la suite et dans le contrôle des trous. Les tests de l'émission externe ont été changés délibérément.

**Choix faits sans le propriétaire, à connaître** : la remise à 1 au 1er janvier n'est pratiquée que si le livre la montre déjà (FREEL repartait à `AAAA-001` jusqu'ici) ; une facture dont FREEL garde les lignes ne se corrige plus, même dans la forme reprise ; la date d'un numéro `AAAA-MM-JJ` est le dernier jour du mois facturé, à défaut le jour d'émission (la rédaction ne connaît le mois que lorsqu'elle part d'un brouillon du planning).

**Reste** : #395 sortie du brouillon, validée par le conseiller, à fusionner par le propriétaire. Le coffre des documents est fermé (propriétaire, 6/12 : remplacé par le lien par pièce). Ensuite, le premier lot inachevé du tableau d'ordre : **les restes du lot 52** (voir « Reste du lot 52 » dans l'état de reprise du 4/12). Commencer par le point 1, le « ≈ » d'un dû estimé et l'état de déclaration (faux) ; les points 3 et 5 et les trois écarts sont des questions au propriétaire, à poser en une fois. Branche `-lot52bis` depuis la pointe de `-lot41` (ou depuis `main` si #395 est fusionnée), PR vers `main`, « à fusionner après #395 » tant qu'elle ne l'est pas. Lignée : 5/8 à la création de la session suivante.

**Pièges** : un `vite preview` resté ouvert fait échouer `capturer-app.mjs` en silence (« Le port 4174 répond déjà ») : `pkill -f "vite preview"` avant. À 390 px, la barre du bas est figée au milieu des captures pleine page et masque un bloc (Fiscal, Profil, rédaction) : défaut du script de capture, pas des écrans. Avec `--jeu=essai`, `factures-externe-corriger` et `achats-detail` échouent (jeu sans ces éléments) ; le jeu de démonstration passe en entier.

### État de reprise (5/12, soir tard) — à lire en premier par la session qui reprend

**Fait** : **#393** (lot 40 bis) et **#394** (lot 40 ter) **sortis du brouillon**, verifier vert, CI vert, validés par le conseiller ; le propriétaire fusionne **#393 puis #394**. Avertissement ajouté au bloc « Lien vers la facture » avant le collage (« Ce lien ouvre le fichier à qui le détient… »), accepté par le propriétaire (« avance »). **#395** (lot 41, `-lot41`, « à fusionner après #394 ») : **brouillon, planche seule** (`docs/design/direction/reglages-facturation.html`), aucun code.

**Réponses du propriétaire (5/12, verbatim)** aux trois questions de la planche :
1. Continuer la suite de numéros de l'ancienne version plutôt qu'en ouvrir une seconde : « oui ».
2. Changer de forme en cours d'année : « Je veux garder la même suite que sur mes factures » → **aucun choix de forme ni de compteur** ; FREEL continue la suite que porte le livre.
3. Taux des pénalités par défaut : « mes factures faites via tiime l'indique » → **aucun réglage** ; la mention des factures produites par FREEL doit tout de même écrire un taux.
La planche est mise à jour en conséquence (retraits dictés : pas de resoumission). Écartés : délai par défaut d'un nouveau client, mention libre en pied de facture, logo — à reprendre seulement si le propriétaire le demande.

**Reste, dans l'ordre (lot 41)**
1. **Numérotation** (irréversible). Un seul analyseur pour `prochainNumero` et `ecartsDeNumerotation` (invariant 4). La forme se DÉDUIT des numéros du livre, en `Resolution` : `publie` si au moins deux numéros s'accordent sur une forme, `hypothese` sur un seul, `refuse` si aucune n'est reconnue (FREEL ne numérote pas et l'écran le dit). Compteur continu d'une année sur l'autre par défaut ; une remise à 1 seulement si l'année est dans le numéro ET qu'une source (BOFiP, numérotation des factures) est citée. Forme `AAAA-MM-JJ-NNNNNN` : vérifier, dans `index.html`, quelle date passaient les appelants de `getNextInvoiceNumber` (l'audit dit : dernier jour du mois facturé). **Conflit à trancher explicitement** : aujourd'hui les numéros d'un autre logiciel ne nourrissent pas la suite (`Facturier.externe.test.tsx`, audit ancienne/nouvelle) ; piste : ils l'amorcent seulement s'il n'existe encore aucun numéro de FREEL ni de reprise. Mutation : après une reprise à `…-000042`, le suivant est `…-000043` avec la bonne date. Ne porter ni `invoiceGlobalCounter` ni `repairInvoiceNumbers` (il renumérote des factures émises).
2. **Mention des pénalités** (faux) : écrire le taux — celui de refinancement de la BCE majoré de 10 points (code de commerce L441-10 II ; la facture doit porter le taux, L441-9 I). Dater le changement dans `mentionsDuRegime` : une facture émise avant doit se rééditer avec son ancien libellé.
3. **TVA** (faux) : exposer `regimeTva` et `ca3Mensuelle` dans Réglages › Fiscal (masqués en franchise) ; éditeur de `nomExploitant` au Profil (un seul fait, déjà dans `entreprise` ; le dossier TVA le lit au même endroit).
4. Réglages › Facturation : « Ta prochaine facture portera … », lecture seule ; décider s'il entre à `AUDIT-GRAPHES-ET-INDICATEURS` (c'est un nombre lu à l'écran).
5. Inventaires, captures, verifier, conseiller ; sortie du brouillon de #395 seulement après.

**Pièges** : `npm run verifier` dure plusieurs minutes, le lancer en arrière-plan et attendre « EXIT= » dans son journal ; `validate` (CI) ne lance PAS le verifier. `capturer-direction.mjs` regénère toutes les maquettes : ne garder que la nouvelle. Une vue de capture derrière « Voir les autres gestes » demande deux clics (`ouvrir: [...]`). `captures-app/` est ignoré par git. Lignée : 3/8 à la création de la session suivante.

### État de reprise (5/12, soir) — à lire en premier par la session qui reprend

**Décisions du propriétaire reçues en conversation (écrites nulle part ailleurs)**
- Les pièces **ne partent pas chez Supabase** : un **lien par pièce** (OneDrive), `lienPiece`, schéma 33. `docs/supabase.pieces.sql` est gardé en réserve, inactif. La question clair/chiffré est sans objet.
- Photo vers OneDrive : **voie A** (menu « Partager » du téléphone), **lien collé à la main** — le menu ne renvoie pas l'adresse ; **pas d'API Microsoft Graph** (elle ouvrirait la politique de contenu). La copie dans FREEL est facultative, cochée par défaut.
- Lien « toute personne disposant du lien » : l'avertissement est ajouté au bloc, avant le collage (5/12, le propriétaire a dit « avance » sur la question posée).

**Fait** : **PR #393** (lot 40 bis, lien, schéma 33) et **PR #394** (lot 40 ter, photo vers OneDrive, « à fusionner après #393 »), toutes deux en **brouillon**, `verifier` vert, mutation faite, CI vert sur leurs têtes ; les corrections du conseiller sur #394 sont poussées (case avant la photo, partage aussi après « photo d'abord », inventaires).

**Reste, dans l'ordre**
1. **Soumettre l'écran au propriétaire** (captures `calme-achats-detail(.png|-390.png)` déjà envoyées) et obtenir son accord ; **fiche d'une facture non capturée** : la vue `factures-piece` a échoué (le bouton « Joindre le PDF / Pièce jointe » est introuvable dans `capturer-app.mjs` pour le jeu de démonstration, même avec `externe: true`) — à reprendre avec un jeu où une facture hors FREEL existe, ou à faire à la main.
2. Faire valider #393 puis #394 par le conseiller sur leurs têtes finales, **puis seulement** les sortir du brouillon (`gh api -X POST repos/loisgagne11-dot/freel/pulls/<n>/ccr/ready_for_review`) et dire « tu peux fusionner : #393 d'abord, puis #394 ». Ne jamais fusionner soi-même.
3. **Constat sur téléphone après fusion** : le déploiement ne vient que de `main`, il n'y a pas d'aperçu par branche ; le bouton se masque seul si le navigateur ne sait pas partager.
4. Ensuite le tableau d'ordre : **lot 41** (réglages de facturation, numérotation, mentions ; régime de TVA, option CA3 mensuelle, nom de l'exploitant) — écran sans maquette : **dessiner une planche et la soumettre avant de coder**.

**Pièges** : `git commit` et `git push` sont parfois refusés par le classificateur — réessayer sans contourner. Un `verifier` lancé en arrière-plan peut s'arrêter sans erreur : relancer les étapes restantes. Le moniteur qui guette « FIN » peut se déclencher sur le test de fumée de l'ancienne version (même motif de sortie). `captures-app/` est ignoré par git. Le lien n'est lu par aucun calcul : ne jamais le faire compter comme une pièce conservée.

### État de reprise (5/12, nuit) — à lire en premier par la session qui reprend

**Fait et fusionné** : lots 39 (#389) et 40 (#390) — comptes bancaires, import OFX, « Tes comptes » (renommer, retirer), suppression encadrée d'une pièce (refus par référence + archive complète exigée), archive d'une année non restaurable, achat en photo d'abord. Planche `docs/design/direction/comptes-pieces.html` validée par le conseiller sur délégation du propriétaire (à revoir par lui : écart connu, « Retirer » offert sur chaque compte).

**Reste, dans l'ordre**
1. **Lot 40 bis — lien vers la facture rangée ailleurs** (remplace la synchronisation des pièces, décision du propriétaire le 5/12) : fait, voir la ligne 23 bis ; reste les captures, l'écran à soumettre, le conseiller. Le stockage Supabase n'est plus à faire : son SQL est gardé en réserve.
2. Ensuite le tableau d'ordre (lot 41 : réglages de facturation, etc.).

**Pièges** : `git push` est parfois refusé par le classificateur — réessayer sans contourner. `git checkout` d'un fichier modifié est refusé : sauvegarder avec `cp` avant une mutation. Régénérer les captures de direction modifie les captures voisines (bruit de rendu) : ne garder que la nouvelle ; `docs/design/captures-app/` est ignoré par git. La vérification de câblage refuse une action sans écran. `schema.ts` est dans le bundle d'entrée (budget 80 Ko, à 72,8). Le contexte de la session précédente a dépassé 250 000 jetons : relève faite (lignée 2/8).

**Questions du propriétaire encore ouvertes (ne rien faire sans réponse)** : remplacer le nom de la plateforme de facturation dans le dépôt . À soumettre : volet « Mouvements du compte », phrase d'écart avec la banque au Relevé, ligne « Disponible, à toi » du Pilote, pointage en série (la liste des factures en `<ul>` est devenue une table le 6/12, #404).

### État de reprise (5/12) — à lire en premier par la session qui reprend

**Fait** : lot 39 livré, **PR #389 sortie du brouillon** (verifier vert, CI vert sur la tête finale, captures relues en calme et nuit, bureau et 390 px, conseiller d'accord) — schéma 32 : comptes, `compteId` sur l'opération et la dépense, `Depense.categorie` ; filtre par compte appliqué **en sortie** (rapprochement et candidats sur tous les faits) ; import OFX ; « Photographier la pièce » au détail. **À fusionner par le propriétaire** ; la branche `-lot40` part de sa pointe, donc la PR du lot 40 dit « à fusionner après #389 ».

**Reste, dans l'ordre**
1. **Lot 40** (rang 23) : synchronisation des justificatifs, suppression encadrée d'une pièce orpheline, archive annuelle. Y ajouter ce qui est **reporté du lot 39** : renommer / retirer un compte (un retrait dit ce que deviennent ses opérations), et l'achat en photo dès l'ajout (à arbitrer avec le propriétaire : le raccourci du Pilote ouvre l'ajout, la photo n'arrive qu'au détail).
2. Ensuite le tableau d'ordre, dans l'ordre. Les captures s'ajoutent avec `capturer-app.mjs` ; un geste avant la photo se déclare par `clic` (+ `apres`) dans la liste des vues.

**Pièges**
- Le classificateur d'actions refuse parfois `git commit` : ne pas le contourner, continuer le travail, réessayer ; le propriétaire a dit qu'il ajouterait la règle Bash.
- `docs/design/captures-app/` est ignoré par git : les captures se relisent, elles ne se commitent pas.
- `schema.ts` est dans le bundle d'entrée (budget) : y mettre le minimum ; les listes de valeurs vivent dans `domain/calculs/`, les refus d'entrée dans `schema.exterieur.ts` (chargé à la demande).
- Un filtre se calcule sur les faits complets et s'applique à la sortie : `selecteurs.achats.compte.ts` donne le contre-exemple.
- Les ID de notification d'une PR portent un `head_sha` : ignorer ceux des têtes antérieures.
- La lignée de sessions est limitée à 8 niveaux : si la création d'une session échoue, le propriétaire relance à la main avec `docs/PROMPT-REPRISE.md`.

**Questions du propriétaire encore ouvertes (ne rien faire sans réponse)** : remplacer le nom de la plateforme de facturation dans le dépôt (trentaine d'occurrences). À soumettre : volet « Mouvements du compte », phrase d'écart avec la banque au Relevé, ligne « Disponible, à toi » du Pilote, pointage en série (la liste des factures en `<ul>` est devenue une table le 6/12, #404).

### État de reprise (4/12, minuit) — à lire en premier par la session qui reprend

**Fait et fusionné** : lot 37 (PR #387) — schéma 31, lieu par défaut du client, suivi des CRA par dates, ligne « Suivi » du générateur. #386 fusionnée aussi. **PR ouverte : #388** (docs seuls : les règles du propriétaire vivent désormais dans `CLAUDE.md`, section « Règles du propriétaire », et `docs/PROMPT-REPRISE.md`). La branche est alignée sur `main` hors #388. Lot 38 : sorti du plan le 12/11, marqué ainsi dans le tableau.

**Prochain : lot 39** (rang 22 du tableau d'ordre : catégorie et compte d'une dépense, filtre par compte, import OFX, achat en photo — lire F8 dans `AUDIT-PRODUIT-ET-INTERFACE.md` ; vérifier que l'achat en photo n'est pas déjà dans le lot 40). **Conseiller appelé, avis à suivre** :
1. **Schéma 32** : `Faits.comptes: {id, libelle}[]` (données d'exécution, démo manifestement factice : « Compte pro démo »), référencés par identifiant, jamais par nom. `compteId` posé sur le mouvement, choisi une fois par fichier importé ; une dépense rapprochée lit son compte via le mouvement (un seul sélecteur, le mouvement l'emporte, test nommé) ; une dépense non rapprochée porte le sien. Décider pour `mouvementsDuCompte` (schéma 30). **Empreinte** : lire comment `MouvementBancaire.id` est calculé ; l'y mêler ou non, avec le contre-exemple en commentaire, et un test « réimporter un relevé déjà importé, après migration, ne crée aucun doublon ». Migration v31→v32 qui descend dans `mouvementsBancaires[]`, `depenses[]`, `mouvementsDuCompte[]` ; validation dans `schema.exterieur` ; les deux JSON de démonstration (`public/jeu-de-demonstration.json`, `src/test/jeu-d-essai.json`) passent en 32 ; mettre à jour les `toBe(31)` de `schema.test.ts`.
2. **OFX** : module séparé chargé au choix du fichier (comme `craPdf`), sans bibliothèque ; OFX 1.x est du SGML (balises feuilles non fermées, en-tête avant `<OFX>`) : un découpage sur `<STMTTRN>…</STMTTRN>`, pas de `DOMParser` ; encodage (`CHARSET:1252`) comme le CSV ; `DTPOSTED` = 8 premiers caractères, jamais un `Date` ; `TRNAMT` en `-12.50` et `-12,50` ; **même empreinte que le CSV** (pas `FITID` seul, sinon un doublon entre formats) ; même écriture d'import que le CSV (câblage vert), même plafond de taille, libellés échappés ; fixtures aux `ACCTID`/`BANKID` factices.
3. **Écran** : chercher une maquette du filtre par compte et du choix du compte à l'import (`docs/design/direction/`, `captures/INDEX.md`, handoff `outils-app.jsx`) ; sans maquette, la dessiner et la **soumettre au propriétaire avant de coder** (il répond vite) ; schéma, analyseur et tests peuvent avancer entre-temps.
4. Ouvrir la PR du lot en brouillon au premier commit ; chaque correction avec une mutation qui fait tomber un test nommé ; **rappeler le conseiller avant de déclarer le lot fini** ; `npm ci` d'abord ; `npm run verifier` > 120 s (arrière-plan) ; `capturer-app.mjs --port=<libre>` (une course de navigation fait parfois échouer le premier essai : relancer).

**Pièges.** Lignée à 8/8 : aucune relève ni rappel possibles ; le propriétaire doit **lancer une session à la main** (prompt : « Lis CLAUDE.md, le bloc État de reprise (4/12, minuit) de docs/LISTE-DE-SORTIE.md, puis docs/VISION-PRODUIT.md ; reprends par le lot 39 »). La vérification de câblage refuse une écriture sans écran : ne l'ajouter qu'avec l'écran. Question toujours sans réponse du propriétaire : remplacer le nom de la plateforme de facturation dans le dépôt (trentaine d'occurrences) ; ne rien faire sans sa réponse. À soumettre (sans réponse) : volet « Mouvements du compte », phrase d'écart avec la banque au Relevé, ligne « Disponible, à toi » du Pilote, pointage en série (la liste des factures en `<ul>` est devenue une table le 6/12, #404).

### État de reprise (4/12, nuit) — à lire en premier par la session qui reprend

**Fait et fusionné** : lot 55 bis (PR #384, #385). **PR ouverte : #386** (lot 47, docs seuls : sources de la facturation électronique + report). **Décision du propriétaire reçue en conversation (4/12)** : il émet ses factures sur sa plateforme agréée (Tiime, nom à garder hors du dépôt) ; FREEL n'a pas à émettre de facture électronique « pour le moment dans cette configuration » ; d'autres utilisateurs peuvent choisir d'autres plateformes. **Lot 47 reporté** (⏸). La PR #386 ne contient que de la documentation : quand son CI est vert, `ready_for_review` (`gh api -X POST repos/loisgagne11-dot/freel/pulls/386/ccr/ready_for_review`) et dire au propriétaire « tu peux fusionner » ; avant, « ne fusionne pas ».

**Question posée au propriétaire, SANS RÉPONSE** : le nom de la plateforme figure dans une trentaine de commentaires, textes affichés (`Config.facturation.tsx`), tests (`'tiime'`, `TIIME-`) et deux inventaires, contre la décision 16. Le remplacer par « un autre logiciel de facturation » dans un lot à part, en relisant chaque phrase à l'œil (accords) ? **Ne pas le faire sans sa réponse.**

**Reste, dans l'ordre** : lot 37 (lieu par défaut du client — les journées reprises « sans lieu » s'en complètent ; statut d'un compte rendu : envoyé, validé, archivé — **schéma : migration qui descend jusqu'où les champs ont bougé**, invariant 5 ; conseiller AVANT), puis 38, 39, 40… voir le tableau d'ordre. Ouvrir la PR du lot en brouillon au premier commit.

**À soumettre au propriétaire (sans réponse)** : volet « Mouvements du compte » (aucune maquette) ; phrase d'écart avec la banque au Relevé (−8 387 € en démonstration : jeu factice, relevé partiel) ; ligne « Disponible, à toi » seule dans la légende du Pilote ; pointage en série sans date ni montant modifiables par ligne ; liste des factures en `<ul>` et non `<table>`.

**Pièges.** `npm ci` d'abord ; `npm run verifier` > 120 s (arrière-plan) ; `capturer-app.mjs --port=<libre>` ; un `git checkout <fichier>` efface le travail non commité ; figer l'horloge dans les tests (poste en décembre 2026, démonstration au 10 juin 2026) ; la lignée de sessions est à la profondeur 8 sur 8 après cette relève : **ne plus créer de relève, prévenir le propriétaire** avant d'atteindre le seuil.

### Lots 35 à 45 — Le reste, sans coupe

| Lot | Contenu |
|---|---|
| 35 | Provisions automatiques : enveloppes remplies à chaque encaissement, ordre de virement préparé ; détail de la projection d'autonomie |
| 36 | Activité : « Ce que Freel remarque » et conseils automatiques ; avancement `j / j` et filtres des missions ; composition au clic du TJM effectif et de la marge nette |
| 37 | Lieu par défaut sur le client (les journées reprises « sans lieu » s'en complètent) ; statut d'un CRA (envoyé, validé, archivé) — schéma |
| 38 | ~~Pilote : actions rapides personnalisables~~ — sorti du plan le 12/11 (remplacé par « À faire », lot 52) |
| 39 | Achats : filtre par compte (le compte porté par l'opération et la dépense — schéma) ; import OFX — **fait le 5/12** ; *reste* : renommer / retirer un compte, catégorie d'une dépense (F8), achat en photo |
| 40 | Justificatifs : synchronisation avec le compte (stockage de fichiers) ; suppression d'une pièce orpheline, refusée pendant la durée de conservation ; archive annuelle « pour le comptable » |
| 41 | ◐ 5/12 (#395) — **fait** : numérotation (une seule suite, déduite du livre, celle de Tiime comprise, décision du 5/12), taux des pénalités écrit et daté, « Ta prochaine facture portera … » lu dans Réglages › Facturation, régime de TVA et option CA3 mensuelle dans Fiscal, nom de famille au Profil (planche `reglages-facturation.html`). coffre des documents **fermé le 6/12 par le propriétaire** (« Fermer, c'est remplacé ») : le lien par pièce (lots 40 bis et 40 ter) en tient lieu |
| 42 | Synchronisation : mode hors ligne et retard affiché ; synchronisation automatique entre appareils, sans temps réel — **fait le 22/11** |
| 43 | Outils : ~~onglet « Compte pro & banque »~~ (sorti du plan le 12/11) ; comparateur micro-BNC / déclaration contrôlée |
| 44 | Envoi par courriel du CRA ✅ (la facture : lot 47) ; comparaison N−1 et tendance ✅ (Analyse) ; brief du lundi ✅ — case « Cette semaine » du Pilote, sans courriel |
| 45 | Raccourcis clavier ; harnais différentiel contre l'ancienne application |

## Reste fonctionnel par écran

Vérifié dans le code le 6 novembre 2026, colonne « Lot » mise à jour le 11 :
« fait » veut dire que le code existe et est appelé depuis un écran, pas que
le test mord.

### Pilote

| Élément | État | Ce qui manque | Lot |
|---|---|---|---|
| Statuts cliquables dans « Le flux du mois » | ✅ | Entrées et échéances se pointent depuis l'écran ; seule l'estimation « Charges sur encaissements » mène à l'écran qui l'explique | 16, 17 |
| Actions rapides personnalisables | ⏸ retirées | Sorties du plan le 12/11 : remplacées par « À faire » (lot 52). Le lot 38 n'existe plus | 38 |
| Panneau « Pointer un encaissement » | ✅ | Pastilles des entrées, action rapide, « + Nouveau » | 16 |
| Provision d'IR sur les encaissements attendus | ✅ | Taux moyen de l'année projetée (encaissé + factures émises + planning) appliqué à l'encaissé | 12 |

### Argent

| Élément | État | Ce qui manque | Lot |
|---|---|---|---|
| Provision d'impôt alignée sur les échéances réelles | ✅ | Acomptes et solde lus par exercice ; solde de N-1 découpé selon la règle officielle, et posé dans la frise tant que l'avis manque | 27 |
| Cycle d'échéance enrichi (à déclarer, déclarée, payée, daté) | ◐ | `Echeance` ne porte que `payeeLe` et `montantPaye` ; « déclarée » est un fait distinct, sans date | 28 |
| Frise des jalons réglementaires | ✅ | Lot 53, phase 3 : la frise d'Obligations place prévues et saisies, jalons compris, aux dates officielles | 34 |
| Détail de la projection d'autonomie | ◐ | Seul `autonomieMois` est affiché | 35 |
| Mention de la durée de conservation | ✅ | Lue en Données (ligne de l'archive) et dans le LISEZMOI de l'archive : 6 ans (LPF L102 B), 10 pour une activité commerciale | 10 |
| Grille ACRE par période | ✅ | `PERIODES_ABATTEMENT_ACRE`, par date de création | 7 (L10) |
| Abattement ACRE à 25 % au 01/07/2026 | ✅ | Confirmé par le décret 2026-69 ; appliqué aux créations à partir de cette date, lu sous l'interrupteur (lot 9) | 7 (L10) |
| Provision mensuelle de l'IR (`addIRMonthlyProvisions`) | ✅ | Répartie mois par mois sous la note d'impôt d'Argent | 27 |
| Provisions automatiques : enveloppes remplies à chaque encaissement, ordre de virement préparé | ⬜ | Aucun code | 35 |
| Comparaison N−1 / tendance | ✅ | Carte « Comparaison N−1 » de l'Analyse | 44 |

### Activité

| Élément | État | Ce qui manque | Lot |
|---|---|---|---|
| « Ce que Freel remarque » | ⬜ | Seul « Le mois en chiffres » est livré | 36 |
| Onglet Missions : avancement `j / j` et filtres par statut | ◐ | CA, encaissé, reste, TJM et statut affichés ; ni avancement en jours ni filtre | 36 |
| Lieu par défaut sur le client | ✅ | `Client.lieuParDefaut` (schéma 31), champ de la fiche client ; complète les journées sans lieu à la lecture, CRA et clôture par le même chemin | 37 |
| Statut d'un CRA (envoyé, validé, archivé) | ✅ | `suiviCra` : trois dates par mois et destinataire, statut dérivé (`statutCra`) ; ligne « Suivi » du générateur (À envoyer → Envoyé → Validé → Archivé, « Annuler l’envoi/la validation… » défait la dernière étape) ; absent du récapitulatif tous clients | 37 |
| Composition au clic du TJM effectif et de la marge nette | ⬜ | `Composition` n'est pas importé par Activité | 36 |

### Facturer / Facture

| Élément | État | Ce qui manque | Lot |
|---|---|---|---|
| Conservation des lignes d'une facture | ✅ | Schéma 20 ; les factures émises avant restent rééditées en une désignation | 18 |
| « Enregistrer brouillon » | ⬜ | Les lignes se conservent depuis le lot 18 | 29 |
| Envoi par courriel | ◐ | Le CRA part par la messagerie ou le menu « Partager » (lot 44) ; la facture attend le lot 47, en pause | 44, 47 |
| Place de « Facturer » dans le rail | ✅ | Formule A : onglet « Factures » d'Activité, création par « + Nouveau » et le Pilote | 6 |

### Achats

| Élément | État | Ce qui manque | Lot |
|---|---|---|---|
| Tuiles « à rapprocher » et « justificatifs manquants » | ✅ | Lot 8 | 8 |
| Rapprochement : créer une dépense depuis une opération orpheline | ✅ | Lot 8 : formulaire pré-rempli, dépense reliée à l'opération | 8 |
| État « ignorée » au rapprochement | ◐ | Le motif `autre` s'en approche | 28 |
| Dépenses récurrentes signalées, totalisées, générées | ◐ | Lot 8 : signalées et totalisées, DÉRIVÉES (même fournisseur, même montant, mois voisins) ; pas générées — une dépense créée d'avance serait un fait inventé | 8 |
| Filtre par compte | ✅ 5/12 | Segment à droite de la barre de période, colonne et liste « Compte » ; schéma 32 | 39 |
| Import OFX | ✅ 5/12 | `infra/releveOfx` : SGML et XML, `DTPOSTED` jamais passé par un `Date`, sens contradictoire écarté, plusieurs comptes refusés | 39 |
| Correction ou suppression à la main d'un mouvement importé | ✅ | Retrait d'une ligne, confirmé ; la correction d'un relevé n'a pas de sens : on retire et on réimporte | 21 |
| Justificatifs sauvegardés et protégés de l'éviction | ✅ | Protégés de l'éviction (S5) ; archive complète et rappel « pas encore archivés » sur Achats (lot 10) | 10 |
| Poids des frais réels (F8) | ✅ | Bande d'Achats sur l'exercice, jauge et équilibre du comparateur ; en franchise, l'écran ne parle plus de TVA | 43 bis |

### Outils

| Élément | État | Ce qui manque | Lot |
|---|---|---|---|
| Troisième onglet « Compte pro & banque » | 🚫 | Sorti du plan le 12/11 (audit F9) : la banque passe sous Trésorerie (lot 51), l'import de relevé reste dans Achats | — |
| Simulateur CFE avec base minimum par commune | ◐ | Lecture de l'avis × taux seulement, par décision (voir « Abandonné ») | — |
| Comparateur micro-BNC vs déclaration contrôlée | ✅ | `calculs/comparateurReel`, carte en Simulateurs | 43 |
| Décote dans le comparateur d'impôt | ✅ | Appliquée, avec la situation du foyer (L8) | 3 |

### Réglages / Compte

| Élément | État | Ce qui manque | Lot |
|---|---|---|---|
| Navigation en sept sections | ✅ | Lot 9 | 9 |
| Facturation : numérotation et mentions | ✅ | Lot 41 : le prochain numéro se lit, la mention des pénalités écrit le taux | 41 |
| Coffre des documents | — sans objet (6/12) | Fermé par le propriétaire : un lien OneDrive par pièce (lots 40 bis et 40 ter), sans stockage serveur ni API Microsoft | 41 |
| Mode hors ligne, retard de synchronisation affiché | ✅ | Lot 42 (22/11) : la pastille dit « Synchronisé à 9 h 41 » (heure de la dernière synchronisation réussie, retenue par l'appareil), « Envoi… », « Hors ligne — changements à envoyer », « À choisir », « Reconnecte-toi » ; retour du réseau (`online`) et nouvel essai espacé jusqu'à cinq minutes ; Réglages › Compte : « Dernière synchronisation à … » | 42 |
| Synchronisation multi-appareils | ✅ sans temps réel (F9) | Lot 42 (22/11) : à l'ouverture, au retour au premier plan, au retour du réseau, et trois secondes après chaque modification ; les deux côtés modifiés : « À choisir », avec les dates, après « Télécharger la version que tu écartes » — aucune fusion silencieuse. Un appareil resté au premier plan sans qu'on y touche ne reçoit rien avant qu'on y revienne | 42 |
| Règles d'accès de `user_data` vérifiées et documentées | ✅ | Sonde anonyme dans Compte, règle « chacun les siens » dans `supabase.sql` | 11 |
| Restauration et récupération sans copie de secours | ✅ | Copie de l'état d'avant (S6), « Revenir à l'état d'avant » dans Données | 1 |

### Documents

| Élément | État | Ce qui manque | Lot |
|---|---|---|---|
| Livre des recettes en CSV | ✅ | Menu « Exporter » : `;`, BOM, virgule décimale, filtre sur l'année d'encaissement, champs texte protégés contre les formules, TVA inconnue laissée vide | 6 |

### Transverse

| Élément | État | Ce qui manque | Lot |
|---|---|---|---|
| Brief du lundi | ✅ | Sans courriel (aucun service d'envoi) : la case « Cette semaine » du Pilote | 44 |
| Bascule : nouvelle version à la racine, ancienne sous `/legacy/` neutralisée en écriture | ✅ | — | 24 |
| Test Playwright « zéro écriture depuis `/legacy/` » | ✅ | `verifier:bascule` | 24 |
| Harnais différentiel contre l'application actuelle | — sorti du plan le 12/11 | Aucun script | 45 |
| Retirer les méta anti-cache de l'ancienne version | ✅ | Sur la copie publiée | 24 |
| Onboarding de première ouverture | ✅ | Accueil et bandeau de démonstration | 26 |
| Recherche globale | ✅ | ⌘K / Ctrl K : factures (brouillons compris), clients, missions, dépenses ; montant par valeur | 6 |
| Raccourcis clavier | ✅ | `?` aide, `/` et Ctrl K recherche, `n` Nouveau, `g` + lettre pour chaque écran ; interrupteur dans Réglages › Affichage ; aucun au téléphone | 45 |
| Rapport PDF de synthèse (`exportPDFReport` de l'ancienne version) | ✅ lot 66 | « Rapport PDF » en tête de l'Analyse, fenêtre de période, PDF chargé au clic (décisions 29 à 31) | 66 |
| Conseils automatiques (`getInsights`) | ⬜ | Aucun | 36 |
| Écart du CA encaissé de l'année : quelle ligne l'explique | ⬜ à vérifier | Données réelles du propriétaire, hors dépôt (décision 12) | 32 |
| Reprise de l'ancienne application à refaire | ⬜ à vérifier | Action du propriétaire ; la répartition jour par jour entre clients d'une mission n'est pas reprise (lot 31) | 31, 32 |
| Contrôle visuel de « Évolution du compte » dans les deux thèmes | ⬜ à vérifier | Captures non relues | 30 |
| Captures : sélecteur d'année absent (le jeu ne porte qu'une année) | ⬜ à vérifier | Non inspecté | 30 |

## Lots livrés (0 à 22)

L'historique, tel qu'il a été tenu lot par lot. Les mentions « hors lot » ou
« à décider » qu'il contient renvoient désormais au plan ci-dessus. Les
identifiants L, S, Q sont ceux de l'audit du 6 novembre 2026. Les noms de lots
ne se réutilisent jamais.

### Lot 0 — Poser la liste de sortie (PR #297, en cours)

| Ligne | État |
|---|---|
| Cette liste ; archivage des quatre plans ; `AVANCEMENT.md` en historique | ✅ fait |
| Q1 — deux fichiers contenant un octet nul (`Outils.cra.tsx`, `selecteurs.performance.ts`) : git les traite en binaire, les diffs sont illisibles | ✅ fait — échappés, et `tests/smoke-test.js` refuse désormais tout octet nul |

### Lot 1 — Rien ne se perd (PR #297, en cours, priorité 1)

| Ligne | État |
|---|---|
| S1 — validation de chaque élément de liste (dont `echeances` et `missions[].entites`) ; filet d'erreur par écran et pour l'application, avec téléchargement des données brutes | ✅ fait |
| S2 — garde de schéma à l'envoi vers le compte : envoi et « écraser » désactivés si le schéma distant est postérieur (un compte seulement abîmé reste remplaçable, sinon irréparable) | ✅ fait |
| S3 — deux onglets : écoute de `storage`, contrôle de révision avant écriture ; l'autre onglet l'emporte et la saisie écartée est signalée ; une version plus récente ouverte à côté arrête l'écriture | ✅ fait |
| S4 — quota plein : « sans persistance » au premier échec, levé quand l'espace revient ; au démarrage, un stockage plein se lit au lieu de passer pour une navigation privée ; l'alerte est visible sur tous les écrans | ✅ fait |
| S5 — justificatifs : stockage persistant demandé au premier dépôt ; « pièce conservée » seulement à la validation de la transaction | ✅ fait |
| S5 (suite) — export des pièces (archive téléchargeable) : elles ne sont ni dans l'export JSON ni dans la synchronisation, et sont à conservation légale | ✅ fait au lot 10 : archive complète et sa restauration ; la synchronisation des pièces reste hors lot |
| S6 — copie de l'état local avant toute restauration, récupération de compte ou reprise de l'ancienne application ; « Revenir à l'état d'avant » dans Réglages → Données ; remplacement refusé si la copie ne peut pas s'écrire | ✅ fait |
| Q3 — `verifierAbsenceDePerte` à l'import : réévalué. La conversion passe ce contrôle sur tous les cas atypiques sondés (doublons, montants en texte, factures nulles), et il compare des nombres et des totaux — il n'aurait pas vu les écarts réellement rencontrés (journées sans lieu, missions via agence). Non câblé : aucun test ne pourrait prouver qu'il sert | ✅ clos sans changement |

Chaque correctif porte son test de mutation.

### Lot 2 — Un chiffre, une source (PR #298)

| Ligne | État |
|---|---|
| L1 — une seule `periodesADeclarer`, avec les déclarations à zéro ; l'échéancier dit « à déclarer à zéro » ; test d'accord Pilote ↔ échéancier | ✅ fait |
| L2 — la pastille « à traiter » compte des sujets, comme la salutation et les badges du rail | ✅ fait |
| L4 — provision du solde de l'impôt N-1 jusqu'à la saisie de l'avis ; une échéance d'impôt peut porter l'exercice qu'elle règle ; test qui traverse le 31 décembre | ✅ fait |
| L5 — impôt de l'activité au taux marginal (décision 3), une seule fonction partagée avec le comparateur | ✅ fait |
| L9 — « avant impôt » écrit au barème sur le net d'une journée et la capacité de versement | ✅ fait |
| L12 — CFP rangée dans sa nature `cfp` (enveloppe à part), plus en « impôt » | ✅ fait. *Le montant à payer par déclaration (cotisations + CFP) s'affiche depuis le lot 5, sur le Pilote et dans l'échéancier.* |
| L11 — date du jour locale partout (elle était en UTC quand le mois courant est local) ; `ajouterJours` juste au changement d'heure ; tests à l'heure de Paris | ✅ fait. *Arrondi des parts : reporté au lot 7.* |
| Q2 — plus aucun test qui sort avant sa première assertion (`test/resolution.ts`) ; un test vide depuis le lot R vérifie de nouveau | ✅ fait |
| Q4 — `domain/dates.ts` et `ui/format.ts` comme seules sources | ↪ reporté au lot 7 : unifier `enKiloEuros` change les étiquettes des graphes (« 10,2 k€ » ↔ « 10 k€ ») et demande son contrôle visuel |

Touche le Pilote et l'Argent : captures à regénérer.

### Lot 3 — TVA franchie en cours d'année (PR #299)

| Ligne | État |
|---|---|
| L3 — une seule source du mois de TVA (`debutTvaEffectif`) : dérivé des encaissements, l'option saisie seulement si elle est antérieure ; factures et dépenses la lisent ; sujet « factures à régulariser » qui compte les factures émises sans TVA depuis le franchissement | ✅ fait. *Correction de l'audit : la date était déjà calculée et affichée ; le défaut réel était deux sources — les factures lisaient la saisie, qui restait vide.* |
| L7 — solde en TTC (le client verse la TVA) et provision de la TVA collectée non reversée ; encaisser puis reverser ne fait plus varier le versable | ✅ fait |
| L6 — l'avoir reprend la TVA au signe opposé ; le dossier de TVA compte les avoirs au trimestre de l'avoir et les marque « Avoir sur … » | ✅ fait |
| L8 — décote appliquée (barème 2024 : 889 € / 1 470 €, 45,25 %, BOFiP du 14/04/2025) dans la seule fonction partagée par la provision et le comparateur ; nouveau fait « situation du foyer » (schéma 18) — inconnue, la décote la moins favorable est retenue et l'écran le dit quand elle change le montant ; le comparateur reprend les parts et revenus saisis | ✅ fait |

### Lot 4 — Jeu d'essai à forme réelle et démo en bonne santé (PR #300)

| Ligne | État |
|---|---|
| Jeu d'essai de structure réelle, valeurs factices : mission via agence, import ancien sans lieu, TVA franchie en juin, avoir, foyer à deux parts avec salaire, ACRE qui s'éteint, passage du 31 décembre ; il entre dans les captures et les tests d'intégration | ✅ fait : `app/src/test/jeu-d-essai*.json`, 83 tests dans `src/integration/` (dont `<App />` rendu sur les sept écrans), `capturer-app.mjs --jeu=essai`. *Il a trouvé deux défauts, corrigés : provision de TVA qui gardait la TVA déductible ; import ancien qui laissait des champs de recette absents.* |
| Démo réécrite pour montrer un indépendant serein avec un ou deux sujets (aujourd'hui : quatre périodes en retard, 0,1 mois d'autonomie) | ✅ fait : au 10 juin, une facture à relancer, 3,3 mois d'autonomie. Recalée sur la date du jour quand on la charge (balayée sur deux ans). *Trouvé au passage : le rappel de facturation électronique restait « en retard » pour toujours après le 1er septembre 2026 — corrigé.* |
| Contrôle de confidentialité relu à l'œil | ✅ fait : un nom de client réel retiré d'un exemple de saisie de l'ancienne version ; démo et jeu d'essai relus nom par nom. *Il reste dans l'historique git, que ce dépôt public ne réécrit pas.* |

Sert de filet aux lots 5 et 6.

### Lot 5 — Pilote aligné sur le handoff (PR #301)

| Ligne | État |
|---|---|
| « Décisions du jour » en bloc principal ; une ligne par élément avec pastille de statut cliquable et « levier → » | ✅ fait : pleine largeur, « N à traiter ». *Le « levier → » est retiré le 6/12 (propriétaire) : la ligne suit la maquette ; les trois leviers qui étaient des conseils sont entrés dans le contexte.* Les pastilles cliquables sont celles du flux (encaissé, en attente, en retard ; payé, à venir), qui mènent au facturier ou à l'échéancier. *Renoncé, et écrit : les feuilles de détail du handoff (`tpl-*`) — les décisions mènent à l'écran qui règle ; la feuille « Seuil de TVA — deux leviers chiffrés » ; l'estimation « bascule en septembre » sur le Pilote (Argent la donne, au rythme de l'encaissé) ; la décision positive (« CRA prêt ») et « Dépendance client », hors de ce lot.* |
| Phrase de synthèse de santé à règle de priorité écrite (le score /100 du handoff reste refusé : pondérations arbitraires, `AUDIT-GRAPHES-ET-INDICATEURS.md` §5.1) | ✅ fait : provisions à découvert, déclaration en retard, régime (TVA due, plafond dépassé), facture en retard, déclaration à faire ; « Tout est en ordre » sinon. Le constat « Factures » compte les factures en retard, plus celles en attente |
| Salutation « Bonjour {prénom} — n sujets ce matin », prénom saisi dans Réglages, jamais en dur | ✅ fait : « Bonjour Camille — deux décisions t'attendent. » ; `entreprise.prenom`, schéma 19 |
| Plus aucun doublon (versable, tuiles d'Argent, « Ce que je dois ») ; demi-largeur vide à côté de la carte versable | ✅ fait : le versable vit dans la colonne Rémunération du flux |
| Une période close mais encore dans sa fenêtre de déclaration est annoncée « en retard » dès le lendemain de sa clôture (trouvé au lot 4) : « à déclarer avant le … », à faire, et « en retard » seulement passé la date limite — comme le « Déclarer l'URSSAF T2 — guichet ouvert » du handoff | ✅ fait, avec la base encaissée et le montant à payer (cotisations + VL + CFP) sur le Pilote et dans l'échéancier — le reste du L12 |
| Le code d'entrée est à 78,6 / 80 Ko : extraire avant d'ajouter | ✅ tenu : 78,8 Ko après le lot, les doublons retirés payant les ajouts |
| Contrôle visuel image contre image avec le handoff | ✅ fait (agent contrôleur, deux thèmes) : « conforme avec réserves ». Corrigés : autonomie en chiffre clé, décisions en rangées bordées (retard souligné, étiquette de gravité lisible), raccourcis qui passent à la ligne au lieu d'être coupés à 1 440 px, étiquettes de colonnes colorées, titres en surtitre. *Restent mineurs, assumés : boutons d'action à 44 px (cible tactile, contrôlée par `verifier`) quand le handoff les fait à 30 ; pas de repli du bloc des décisions ; pas d'icône portefeuille ; en thème clair, cartes posées sur un fond blanc (lot 7, contraste).* |

### Lot 6 — Barre du haut et rail (PR #302)

| Ligne | État |
|---|---|
| Navigateur de mois qui pilote tous les écrans ; recherche (client, numéro, montant) ; « + Nouveau » (facture, dépense, mission, congé) ; « Exporter » | ✅ fait : « ‹ juin 2026 › » en tête de barre, un seul mois pour l'application (`App`). Activité le suit et ses flèches le déplacent ; Argent, Achats et Outils en tirent l'année ; le Pilote en tire son flux — un mois passé se lit en constat (encaissé, payé, versé), un mois à venir en échéances (attendu, dû), sans versable dans les deux cas —, la santé et les décisions restent celles du jour. L'année reste à côté et ne change que le millésime du mois. Recherche ⌘K (factures, clients, missions, dépenses ; accents, casse et montants tolérés). « + Nouveau » ouvre la saisie, pas l'écran. « Exporter » : livre des recettes en CSV et sauvegarde JSON. *Renoncé, et écrit : l'export FEC du handoff — le micro-BNC tient un livre des recettes, pas une comptabilité en partie double.* Sur téléphone, la barre passe sur deux rangées et cesse d'être collante |
| Livre des recettes en accès direct dans le rail ; carte utilisateur | ✅ fait : pied du rail en grand écran, `#/argent/livre` ouvre le registre ; carte « prénom — Micro-BNC · ACRE · VL » vers Réglages |
| Rail tranché (décision n° 2) | ✅ fait, formule A : six entrées ; la liste des factures est l'onglet « Factures » d'Activité (Plan de charge · Missions · Factures · Clients), une facture ouverte allume « Activité ». Les onglets d'Activité suivent l'adresse (`#/activite/factures`…) ; `#/facture` seul y renvoie ; tous les liens « facturier » y mènent directement |
| Contrôle visuel image contre image avec le handoff | ✅ fait (agent contrôleur, deux thèmes) : premier passage non conforme sur la barre du haut (mois et palette qui se chevauchaient à 1 440 px), corrigé ; logo du rail posé, avatar en disque. *Restent mineurs, assumés : icônes du rail et des onglets, onglet actif souligné plutôt que vert, pas de compte sur l'onglet Factures, pastilles Cloud / Drive / Qonto refusées.* |
| Budgets : l'entrée (83,4) et Activité (40,15) les franchissaient en cours de lot | ✅ tenus en extrayant, plafonds intacts : boutons de la barre, pied du rail, détail du flux, éditeur de demi-journée, alerte de conservation, deux sélecteurs de Config et d'Argent. Entrée 79,9 / 80 Ko — **la marge est quasi nulle : le prochain ajout à l'entrée devra extraire d'abord** |
| Q5 — budget de Réglages : l'écran Compte est désormais chargé à la demande (Réglages 39,92 → sous 38 Ko ; le plus lourd est Activité, 38,34 / 40) | ✅ fait (lot 1) |

### Lot 7 — Finitions (priorité 3, parallélisable)

| Ligne | État |
|---|---|
| Q4 — `joursEntre` en six copies à sémantique divergente, `enKiloEuros` en deux arrondis : une source chacun (reporté du lot 2) | ✅ fait au lot 7 : `domain/dates.ts`, signé, en UTC pur ; la borne (retard) ou la valeur absolue (rapprochement) reste à l'appelant. Divergence trouvée : le facturier rendait 0 sur une date illisible — une échéance illisible passait pour « pas de retard ». `enKiloEuros` : une décimale au-delà de 1 000 €, symétrique pour les négatifs, dans `ui/format.kilo.ts` (hors de l'entrée). `decalerMois` aussi (lot 6) |
| Le brouillon « La facture de juin » du facturier garde ses propres flèches de mois, à côté du mois de la barre : le brancher dessus, ou dire pourquoi c'est un autre mois (le mois facturé) | ✅ fait au lot 7 : il suit le mois de la barre, ses flèches le déplacent |
| L11 (suite) — arrondi des parts de la ventilation (1 à 2 centimes d'écart avec le total) | ✅ fait au lot 7 : plus fort reste, les parts retombent exactement sur le total ; au-delà d'un centime par part l'écart n'est pas un arrondi et n'est pas réparti en silence |
| Q8 — tutoiement : une douzaine de phrases vouvoient encore (relire à l'œil, `relance.ts` excepté) | ✅ fait au lot 3 : treize impératifs repris (Réglages, Activité, Facture, Échéances, CFE, Compte, messages Supabase) ; restent au vouvoiement les seules lettres au client et les citations dans les commentaires |
| Q7 — contraste de `--muted-2` et de `--green` en thème calme (calculé, pas encore vu sur capture) | ✅ fait au lot 7 : seuil 4,5:1 (WCAG 1.4.3 — ces jetons écrivent du texte de 11 à 13 px), six jetons corrigés à teinte constante dans les quatre palettes ; fond de page clair teinté pour que les cartes blanches se détachent (relevé au lot 5) |
| Q6 — lint des hooks React dans `verifier` | ✅ fait au lot 7 : `verifier:hooks` (eslint, deux règles seulement). Une violation réelle corrigée : `FactureEmise` appelait un hook après un `return` anticipé ; deux directives `eslint-disable` mal placées, qui ne désactivaient rien |
| Q9 — code mort (`GrapheBarres`, classes CSS de l'ancien calendrier) ; iframe d'impression retirée sur `afterprint` ; anti-rebond dans `persister` ; `as never` de `Facturier.tsx` ; modules de plus de 800 lignes | ◐ lot 7 : `GrapheBarres` et quinze classes de l'ancien calendrier retirés ; cadre d'impression retiré sur `afterprint` ; `as never` retiré. *Restent : l'anti-rebond de `persister`, le découpage des modules de plus de 800 lignes (Activité, Facturier, Config — sans défaut constaté, à faire quand on les touche), quatre classes CSS peut-être mortes (`.case`, `.colonneSimple`, `.jauges`, `.invisible`) à vérifier contre les accès dynamiques* |
| S7 — robustesse réseau (n'effacer la session que sur 400/401, délai maximal, `https:` exigé), relevé CSV (`1e5`, `12abc`, libellé multi-ligne), CSP, sandbox de l'iframe d'impression, URL d'export révoquée trop tôt | ✅ fait au lot 7 : une coupure réseau ne déconnecte plus ; 15 s au plus par requête ; une adresse en http est refusée à la saisie, avec le motif ; `1e5` et `12abc` écartés et nommés au compte rendu d'import ; libellé cité sur plusieurs lignes gardé entier (RFC 4180) ; cadre d'impression `sandbox`, retiré après impression ; URL d'export révoquée après 30 s ; CSP sans `unsafe-inline` pour les scripts (empreintes tenues par un test). *Reste : l'impression réelle sous Firefox et Safari, à vérifier à la main* |
| L10 — barèmes à recouper : taux BNC, ACRE, tranches 2025-2026, profil CIPAV, plafond du versement libératoire, seuils de TVA spécifiques, plafond micro proratisé | ◐ lot 7 : recoupés le 07/11/2026 contre Légifrance, BOFiP, impots.gouv et service-public (urssaf.fr était inaccessible). Corrigés : ACRE à 25 % d'exonération pour un début d'activité à partir du 01/07/2026 (décret 2026-69) ; barème de l'IR et décote des revenus 2025 (loi 2026-103) ; plafond du micro proratisé l'année de création ; sources officielles à la place de « ancienne application » ; commentaires périmés (« hausse au 1er juillet 2026 » en BNC : il n'y en a pas). *Restent, → lot 34 : profil CIPAV (23,2 %, demande un type d'activité au schéma) ; plafond de revenu fiscal de référence du versement libératoire ; seuils de TVA spécifiques (avocats, auteurs) ; acompte de CFE non recoupé ; **mention « article 293 B du CGI » à remplacer au 01/01/2027 par l'article du CIBS** — les sources divergent sur le numéro (L. 223-3 ou L. 233-3), à vérifier au Journal officiel avant décembre* |
| L13 (provision : ✅ lot 13) — autoliquidation en franchise : la TVA due sur un achat de service à un fournisseur de l'UE (`aAutoliquider`, ex. un abonnement logiciel) n'entre dans aucune provision ni aucun dossier — à confirmer côté fiscal avant de coder (vu au lot 4) | ◐ lot 7 : **confirmé** (art. 283-2 et 259 du CGI ; BOFiP BOI-TVA-DECLA-10-10-20 §140 : la franchise est sans incidence ; FAQ impots.gouv) — due, déclarée sur une CA3 (ligne A3), non déductible, numéro de TVA intracommunautaire requis. **Erreur de calcul corrigée** : le montant était tiré d'un TTC (16,67 € pour 100 €) au lieu de base × 20 % (20 €). *Restent : l'entrée de cette TVA dans les provisions et un rappel de déclaration — la date d'exigibilité et l'échéance de dépôt d'un franchisé ne sont écrites dans aucun texte trouvé, à confirmer auprès du SIE avant de coder une date* |
| Contrôles à ajouter à `verifier` : octets nuls, lint des hooks, contraste, impératifs en -ez, code mort | ✅ fait au lot 7 : cinq contrôles, chacun prouvé en introduisant le défaut. Le contrôle du tutoiement lit l'arbre syntaxique (chaînes et texte JSX seulement) ; il a trouvé trois vouvoiements restants (Compte, formulaires d'Activité), corrigés |
| Modules retenus du handoff encore absents : provisions en pilote automatique, brief du lundi | ◐ brief du lundi ✅ lot 44 (case « Cette semaine ») ; provisions → lot 35 |
| Contrôle visuel du lot 7 | ✅ fait (agent contrôleur, deux thèmes) : aucune régression. Relevé au passage, antérieur au lot : trois libellés du handoff remplacés — « Réserve matelas » (chez nous « Seuil de sécurité »), « CA réalisé » (« CA facturé »), « Réserve auto gardée » (« Part gardée ») ; à trancher avant la fin, chacun avait une raison au lot qui l'a posé |

### Lot 8 — Achats du handoff (priorité 2 : l'écran le plus éloigné de la maquette au contrôle visuel du lot 7)

| Ligne | État |
|---|---|
| La période d'Achats suit le mois de la barre du haut, « Mois » par défaut comme le handoff (elle ouvrait sur « Tout ») | ✅ fait : `ancreDuMois` ; une dépense sans date ne se voit plus qu'en « Tout ». *Facturier et Outils s'ancrent encore sur l'année : à aligner* |
| Titre « Achats & justificatifs », repère « N justificatif(s) manquant(s) » | ✅ fait |
| Quatre tuiles du handoff : Dépenses de la période (TTC, nombre d'achats), TVA déductible (dont non récupérable faute de pièce), À rapprocher (opérations · dépenses), Justificatifs manquants ; l'autoliquidation reste en bandeau | ✅ fait : les « justificatifs manquants » comptent les PIÈCES absentes, pas la TVA perdue (nulle en franchise, alors que la pièce manque) |
| Bloc « Rapprochement bancaire » sur l'onglet Dépenses : opérations du compte sans dépense, avec l'action proposée (associer à une facture, relier à une dépense, **créer la dépense depuis l'opération**), et dépenses en attente de leur opération | ✅ fait : associer (encaisse la facture à la date de l'opération), relier, créer la dépense pré-remplie et reliée, hors compte. Un crédit sans facture propose « sans contrepartie », jamais une dépense |
| Registre des achats en tableau : date, fournisseur, TTC, dont TVA, justificatif, rapprochement ; ligne de total ; dépenses récurrentes DÉRIVÉES (même fournisseur, même montant, mois consécutifs), jamais saisies ; lien « Suivi & déclaration TVA » (`#/argent/tva`) | ✅ fait ; défile dans sa carte sur téléphone |
| Filtre par compte (Tous / Qonto / BNP / Perso) | ✅ 5/12 (lot 39) : schéma 32, `Faits.comptes`, `compteId` sur l'opération et la dépense |
| Contrôle visuel du lot 8 | ✅ fait (agent contrôleur, deux thèmes et téléphone 390 px) : conforme avec réserves. Corrigé dans le lot : une seule navigation de mois (la barre de période gardait ses flèches), en-têtes chiffrés alignés, « clic = détail & pièce », icônes des justificatifs et du rapprochement, sous-ligne de franchise sous la TVA déductible. *Restent mineurs : rien n'indique sur téléphone que le registre défile ; les actions « associer / relier / créer » ne se voient sur aucune capture (la démonstration n'a pas d'opération orpheline) — elles sont tenues par des tests. Écran Achats à 39,1 / 40 Ko : extraire avant tout ajout* |

### Lot 9 — Réglages du handoff (priorité 2 : quatre onglets contre sept sections dans la maquette)

| Ligne | État |
|---|---|
| « Configuration » en deux colonnes : à gauche les sept sections (icône, titre, sous-titre, chevron), à droite le panneau de la section ouverte ; sur téléphone, la liste puis le panneau. La section vit dans l'adresse (`#/config/profil`…) | ✅ fait ; `#/config` seul et toute adresse inconnue ouvrent Profil ; chaque section arrive à la demande |
| Profil & statut (identité, adresse, début d'activité, type, TVA intracommunautaire, ACRE et versement libératoire en interrupteurs) · Paramètres fiscaux (barème, périodicité URSSAF, option TVA, foyer fiscal) · Réserve & versements (solde de départ, besoin mensuel, seuil, part gardée, objectif) · Facturation (IBAN, BIC) · Livre des recettes (conformité, accès au registre) · Compte & synchronisation · Données & export | ✅ fait ; chaque champ garde son comportement. Les messages qui renvoyaient aux anciens onglets (« Config › Solde du compte », « Réglages → Données », « Réglages › Barème ») nomment les nouvelles sections |
| Numérotation des factures et mentions personnalisées | ✅ 5/12 (lot 41) — le numéro se lit et continue la suite du livre ; les mentions ne se personnalisent pas (taux des pénalités écrit, décision du propriétaire) |
| Contrôle visuel du lot 9 (agent contrôleur, six sections, deux thèmes, deux passages) | ✅ fait. Corrigé dans le lot : fin d'ACRE « 31/09/2026 » (date inexistante, le jour était écrit en dur — défaut antérieur au lot, aussi dans la fenêtre d'ACRE) ; source de la table des cotisations qui passait sur « vérifié le » ; carte « Barèmes en vigueur » (six valeurs) et périodicité en deux positions ; Données en lignes avec le livre des recettes CSV, un vrai bouton de restauration et « Repartir de zéro » ; mentions de facture lisibles. *Restent assumés : interrupteurs du handoff sans fonction derrière (mise à jour des barèmes, provisionner, rappel, synchronisation bancaire), export FEC, vocabulaire « matelas » (à arbitrer avec les deux autres libellés), montants des champs sans espace des milliers, état « compte relié » non capturé* |
| Troisième contrôle visuel du lot 9 | ✅ fait : les quatre corrections confirmées dans les deux thèmes. Il a trouvé un débordement à 390 px sur Paramètres fiscaux (page de 609 px) : l'en-tête « Actions » réservé aux lecteurs d'écran, en position absolue, échappait au conteneur défilant de la table — défaut antérieur au lot, invisible parce que le contrôle responsive ne visitait que `#/config`. Corrigé, et le contrôle visite désormais les sept sections (280 combinaisons) ; sans le correctif, il échoue sur les quatre palettes. Le foyer fiscal a reçu son titre |
| Effacer le compte distant (RGPD) | ⬜ → lot 25 : « Repartir de zéro » ne vide que ce navigateur |

### Lot 10 — Les justificatifs se sauvegardent (priorité 1 : S5 suite, l'irréversible)

Les pièces vivent dans IndexedDB, dans un seul navigateur. Ni l'export JSON ni
la synchronisation ne les emportent, alors qu'elles sont à conservation légale :
un navigateur réinitialisé, un ordinateur changé, et six ans de justificatifs
disparaissent sans qu'aucune sauvegarde les ait jamais contenus.

| Ligne | État |
|---|---|
| Archive ZIP complète depuis Données & export : les faits (le même JSON que la sauvegarde), chaque pièce sous un nom lisible SANS l'application, rangée par année DU FAIT puis par nature (`justificatifs/2026/depenses/2026-03-14 Fournisseur 89,00 €.pdf`, suffixe en cas de collision), un manifeste versionné (nom d'origine, empreinte, date de dépôt, fait rattaché et sa date, statut intacte / altérée / illisible / orpheline), un `LISEZMOI.txt`. Écrite sans dépendance (ZIP « stocké », noms UTF-8, sans ZIP64 : 4 Go et 65 535 entrées au plus, refus explicite au-delà), construite en morceaux : une pièce lue à la fois | ✅ fait |
| Chaque pièce est revérifiée (SHA-256) avant d'entrer dans l'archive ; une pièce altérée ou illisible est signalée à l'écran et dans le manifeste, jamais tue | ✅ fait |
| Restauration par le même bouton que la sauvegarde JSON. La confirmation dit la date de l'archive, ce qu'elle contient, et combien de pièces d'ici se retrouveraient sans fait. Deux gestes : « Tout remplacer » (pièces D'ABORD, faits ensuite) et « Ajouter seulement les pièces manquantes » (faits intacts — le cas de qui change de navigateur). Chaque pièce est recontrôlée contre le manifeste avant d'être redéposée avec son identifiant, son empreinte et sa date de dépôt d'origine ; une pièce déjà présente n'est pas dupliquée ; aucune pièce n'est jamais supprimée par une restauration | ✅ fait |
| Rappel : « Dernière archive le … » et « N pièces déposées depuis » en Données, et sur Achats tant qu'il en reste. La date de la dernière archive est un fait de CET environnement, pas un fait métier : rangée à part, hors des faits, de l'export et de la synchronisation — une archive faite ailleurs ne protège pas les pièces d'ici | ✅ fait |
| Durée de conservation lue à l'écran et dans le LISEZMOI : 6 ans au moins (LPF art. L102 B), 10 ans pour les documents comptables d'une activité commerciale (C. com. art. L123-22) — sans date butoir tirée du dépôt : le délai court depuis le document ou la dernière opération. Aucune promesse de valeur probante : l'empreinte montre que le fichier n'a pas changé depuis son dépôt, elle ne remplace ni l'original ni un archivage à valeur probante (le commentaire de `justificatifs.ts` est adouci dans le même sens) | ✅ fait |
| Les textes de Données qui disaient « les justificatifs n'y sont pas » distinguent la sauvegarde JSON (sans pièces) de l'archive (avec) | ✅ fait |
| Contrôle visuel du lot 10 (agent contrôleur, deux thèmes et téléphone, avec de vraies pièces dans IndexedDB : jamais archivées, archivées, restauration, rappel sur Achats) | ✅ fait : conforme, sans défaut bloquant. Corrigé dans le lot : la confirmation de restauration tombait hors de la vue sur téléphone (elle y défile désormais et prend le focus), ses boutons secondaires passaient pour désactivés. Archive réelle relue par `unzip -t` : sans erreur, noms lisibles. *Restent mineurs : boutons des lignes sans icône (la maquette en porte), « Tout remplacer » sans couleur d'alerte* |
| Pièces devenues orphelines après une restauration ou « Repartir de zéro » : `motifRefusSuppression` les déclare supprimables. Aucun écran ne supprime de pièce aujourd'hui | ✅ 5/12 (lot 40) — écran « Pièces que plus rien ne désigne » dans Données. Refus par RÉFÉRENCE (un fait qui désigne encore la pièce ; « Détacher » la libère), puis pièce supprimable seulement si une archive complète faite ici la contient, intacte, avec la même empreinte (liste id → empreinte, jamais une date : une pièce restaurée garde sa date d'origine). Aucun délai inventé ; confirmation qui cite les 6 ans |
| Archive d'une année « pour le comptable », non restaurable | ✅ 5/12 (lot 40) — « Archive d'une année » dans Données : faits et pièces de l'année du fait, manifeste `restaurable: false`, LISEZMOI « NON RESTAURABLE », refusée par la restauration avec une phrase claire ; elle ne note ni date ni pièces archivées |
| Synchronisation des pièces avec le compte | ◐ remplacée par un lien vers la facture rangée ailleurs (lot 40 bis, schéma 33) ; le stockage Supabase reste en réserve, inactif |
| Nettoyage de cette liste : lignes faites restées ouvertes (grille ACRE, ACRE à 25 %, restauration sans copie de secours) ; la durée de conservation est de 6 ans (LPF L102 B), pas 10 | ✅ fait |

### Lot 11 — Le compte ne fuit pas (priorité 1 : une fuite ne se rattrape pas)

La clé « anon » du projet Supabase est publique par conception : seules les
règles d'accès (RLS) protègent les données. `docs/supabase.sql` les pose sur
`freel_faits`, mais rien ne dit qu'elles existent sur `user_data`, la table de
l'ancienne application que la nouvelle relit. L'ancienne en documentait une ;
personne ne peut dire si elle a été appliquée. Sans elle, la clé publique — qui
figure dans le code de toute page servie — donne à lire les finances de chaque
compte.

| Ligne | État |
|---|---|
| Sonde anonyme : avec la seule clé publique, sans session, l'application demande à Supabase COMBIEN de lignes de `freel_faits` et de `user_data` se lisent (`HEAD` + `Prefer: count=exact`) — sans jamais en lire le contenu. Plus de zéro : les données sont exposées | ✅ fait |
| Compte & synchronisation : verdict lisible (« ne se lisent pas sans connexion », « exposées : N ligne(s) », « table absente », « vérification impossible » avec la raison), relancé à la demande et à l'ouverture quand un projet est configuré ; en cas d'exposition, alerte rouge et le SQL à appliquer, copiable | ✅ fait |
| `docs/supabase.sql` : section `user_data` — activer RLS et la règle « chacun les siens », identique à celle que documentait l'ancienne application (elle continue donc de fonctionner) ; idempotente | ✅ fait |
| Une sonde qui échoue (réseau, CSP, projet mal saisi) ne passe JAMAIS pour « protégé » | ✅ fait |
| Contrôle visuel (deux thèmes, téléphone, projet fictif aux réponses simulées : faits protégés, ancienne table exposée) | ✅ fait : verdicts lisibles, alerte et SQL dans la largeur du téléphone. *Le comportement réel de PostgREST (total `*/0` d'une table vide, 404 d'une table absente) est tenu par les tests, pas encore par un vrai projet : à confirmer à la première vérification sur ton compte* |

### Lot 12 — L'impôt se provisionne au taux de l'année (priorité 2 : un chiffre faux fait verser trop)

La provision d'impôt sur le revenu se calcule sur le seul encaissé : un
« plancher ». Il est faux dès que l'activité franchit une tranche en cours
d'année — le cas courant d'un micro-entrepreneur seul. Exemple FICTIF : 30 000 €
encaissés au 30 juin, rythme constant, une part, aucun autre revenu : la
provision affichée est de 413 € ; l'année coûtera environ 5 080 €, dont environ
2 520 € correspondent à ce qui est déjà entré. Le versable est surévalué
d'environ 2 100 €, puis s'effondre au second semestre.

**Règle retenue** : mettre de côté, sur ce qui est entré, le TAUX MOYEN DE
L'ANNÉE PROJETÉE — impôt de l'année (encaissé + attendu : factures émises non
réglées et revenu du planning, le pipeline d'`etatProjection`) × part déjà
encaissée, moins les acomptes de prélèvement à la source. À rythme constant,
c'est le prorata du temps ; quand les encaissements sont irréguliers, il suit
l'argent réellement reçu (on ne provisionne pas, sur le solde du jour, l'impôt
d'un argent pas encore arrivé) ; au 31 décembre, c'est l'impôt entier.

| Ligne | État |
|---|---|
| Le pipeline (factures émises non réglées, revenu du planning, sur l'année en cours) sort d'`etatProjection` dans une fonction à lui, que lisent la projection ET la provision — un seul calcul, pas de cycle | ✅ fait |
| `provisionImpotRevenu` : impôt de l'année projetée, taux moyen, part encaissée ; à mettre de côté = impôt projeté × part encaissée − acomptes. Sans pipeline (rien d'attendu), l'impôt projeté est celui de l'encaissé : l'actuel, et il le dit | ✅ fait |
| Résolution : la part constatée reste `publie` ; dès que le pipeline contribue, l'ensemble est une `hypothese` avec sa source (« factures émises et planning ») | ✅ fait |
| Pilote, composition et dette lisent le même chiffre (`impotRevenuAProvisionner`) ; test d'accord des trois et test chiffré du cas fictif ci-dessus | ✅ fait pour Pilote et composition (test d'accord) ; *le détail de la dette « impôt » ne montre pas la provision d'IR — il ne lit que le taux sur les encaissements : à reprendre* |
| L'écran dit, là où l'impôt se lit (composition du versable, Argent), qu'il est calculé au taux de l'année projetée, et sur quelle projection | ✅ fait |
| Répartition mois par mois de l'ancienne application (`addIRMonthlyProvisions`) | ✅ lot 27 |
| Budget d'entrée : lire le planning dans le premier rendu le portait à 84,7 / 80 Ko. Rien n'est relevé : les sujets « à traiter » (pastilles du rail, indicateur de la barre, décisions du Pilote — aucun ne porte le versable) se calculent dans un module chargé à la demande ; prévision, planification et calendrier sortent dans des modules à eux. Entrée à 73,8 Ko | ✅ fait. Pendant le chargement, aucun « 0 » ni « rien ne réclame ton attention » : la salutation reste neutre, la phrase de santé vide (`aria-busy`), la carte en place |
| Le solde de l'année précédente disait « l'impôt montera si d'autres recettes arrivent » d'une année close | ✅ corrigé (`anneeClose`) |
| Contrôle visuel du lot 12 (Pilote sur la démonstration, Argent sur le jeu d'essai au barème) | ✅ fait : le Pilote, une fois le calcul « à traiter » arrivé, est identique (pastilles, décisions, santé). Argent dit « 9 665 € à mettre de côté aujourd'hui… taux moyen de l'année projetée… 11 285 € d'impôt sur 79 680 € de chiffre d'affaires projeté… moins 600 € d'acomptes ; il restera 1 020 € » — recalculé hors écran : 11 284,62 × 0,9096 − 600 = 9 664,93 € |
| Le jeu de démonstration est en versement libératoire, sans parts fiscales : la ligne d'impôt sur le revenu n'y paraît pas, avant comme après | ✅ décidé le 11/11 (décision 9) : pas de jeu « au barème » ; vérifié sur les données réelles au lot 32 : la capture ne montre donc pas ce lot ; un jeu « au barème » le montrerait |

### Lot 13 — Ce qui est dû se voit en entier (priorité 2 : le faux)

Deux sommes dues échappent encore au versable ou à son détail. La TVA
autoliquidée d'un achat de service à un fournisseur de l'Union est due
(confirmé au lot 7 : art. 283-2 du CGI, la franchise est sans incidence) et
n'entre dans aucune provision : le versable est trop haut d'autant. Et le
détail de la dette « impôt » ne montre pas la provision d'impôt sur le revenu
que le versable retient pourtant.

| Ligne | État |
|---|---|
| TVA autoliquidée dans les provisions : la somme des `aAutoliquider` des dépenses payées et non encore réglée à l'administration entre dans l'enveloppe TVA, en `hypothese` (« échéance de dépôt à confirmer auprès de ton service des impôts ») — le montant est sûr, seule la date ne l'est pas ; AUCUNE date d'échéance n'est inventée | ✅ fait, **en franchise seulement** : chez un redevable, la TVA autoliquidée est due et déductible sur la même déclaration, elle s'annule — la compter due sans la compter déductible provisionnait en trop (12 € sur le jeu d'essai). Une ligne « dont TVA autoliquidée » dans le détail de l'enveloppe |
| La TVA autoliquidée réglée (échéance TVA saisie comme payée) cesse d'être provisionnée — sans double compte avec la TVA collectée d'un assujetti | ✅ fait : additionnée AVANT le retranchement des échéances TVA payées — une seule règle de « réglé », celle de la TVA collectée |
| Détail de la dette « impôt » : la provision d'impôt sur le revenu de l'année (et le solde de l'année précédente tant que l'avis manque), au même chiffre que le versable | ✅ fait (`impotRevenuAProvisionner`, lu, jamais recalculé) |
| Pilote, composition, enveloppes et dette tombent d'accord (test d'accord) | ✅ fait, TVA et impôt |
| Rappel de déclaration de la TVA autoliquidée à une date précise | ⬜ → lot 34 : aucune échéance propre au franchisé n'est publiée ; calendrier de la CA3 en hypothèse (relevé du 11/11) |
| Le dossier de déclaration de TVA du trimestre (`dossierTvaDuTrimestre`) ignore la TVA autoliquidée d'un franchisé devenu redevable en cours d'année | ✅ lot 15 |
| « Reste à sortir » du détail de la dette ne compte que l'appelé : l'impôt sur le revenu et la TVA s'affichent à côté, en blocs | ✅ lot 33 (14/11) |

### Lot 14 — Les écrans s'ouvrent d'un coup (priorité 3 : le contrôle de vitesse échouait une fois sur deux)

**Diagnostic corrigé en cours de lot.** Le premier relevé (810 ms) mêlait deux
choses. (1) Un ARTEFACT DE MESURE : `waitForSelector` espace ses essais jusqu'à
500 ms ; un écran affiché à 320 ms se mesurait à 810 dès qu'il manquait l'essai
de 300 ms — d'où le contrôle tantôt vert, tantôt rouge, sur un délai que
l'utilisateur ne voyait pas. (2) Un vrai délai, plus petit : à chaque ouverture
d'écran, `lazy` suspend toujours une fois, même code déjà arrivé, et React
retient la révélation 300 ms après avoir montré « Chargement… ». Pas de
cascade de morceaux imbriqués sur Config, Outils ni Facture ; de vraies
cascades sur Argent et Activité.

| Ligne | État |
|---|---|
| Mesuré avant d'écrire : requêtes datées, apparition et disparition du repli, sondage à chaque image contre `waitForSelector` | ✅ fait |
| `composantALaDemande` : une seule promesse pour le préchargement et `lazy` ; une fois le code arrivé, l'écran est rendu directement, sans repli ; tant qu'il n'est pas là (lien direct, réseau lent), `lazy` et son repli comme avant ; le choix est fait au montage — basculer en cours de vie démonterait l'écran et la saisie en cours | ✅ fait |
| Préchargés au repos, APRÈS le premier rendu : les six écrans et les morceaux qu'ils affichent toujours (trésorerie et performance d'Argent, projection, échéancier, onglets d'Activité, rédaction de facture). Par l'adresse seulement : la section de Config et le CRA d'Outils — jamais les sept sections. Restent à la demande : formulaires, éditeurs, registres, composition, document de facture | ✅ fait |
| Le contrôle de vitesse sonde à chaque image (`waitForFunction`, `polling: 'raf'`), même critère — un titre de niveau 1 visible —, même plafond de 600 ms | ✅ fait |
| Le contrôle de vitesse passe dix fois de suite | ✅ fait : médianes de 25 à 171 ms (Argent, le plus lourd), contre ~320 ms avant |
| Aucun budget relevé | ✅ entrée 75,0 / 80 Ko (+0,5 Ko pour le préchargement), premier rendu 285 / 300 |
| Mode discret : le graphe de capacité d'Argent écrivait ses montants en clair dans le texte réservé aux lecteurs d'écran (« 0 € de capacité, 0 € versés »). Défaut antérieur, révélé quand le graphe s'est mis à paraître d'emblée : le contrôle de confidentialité le voit désormais | ✅ corrigé : les montants passent par `<Montant>`, masqués comme le reste |
| `startTransition` sur le changement de route | ⬜ écarté : il supprime le repli mais garde l'ancien écran affiché pendant le chargement — un clic sur un écran lent paraît sans effet, et le contrôle ne mesurerait plus rien |

### Lot 15 — Le dossier de TVA dit tout ce qui se déclare (priorité 2 : le faux)

« Préparer ma déclaration de TVA » donne les chiffres à reporter sur la
déclaration du trimestre. Il ignore la TVA autoliquidée des achats de services
dans l'Union. Chez un redevable, elle se déclare pourtant — due ET déductible
sur la même déclaration, nette nulle : l'omettre rend la déclaration fausse,
même si le solde à payer ne change pas. Chez un franchisé, elle est due et non
déductible : un vrai paiement, que la provision retient depuis le lot 13 et que
le dossier taisait — les deux chiffres ne tombaient plus d'accord.

| Ligne | État |
|---|---|
| Le dossier liste les achats autoliquidés payés dans le trimestre : base hors taxe et TVA due, à la ligne de la déclaration qui les reçoit (ligne A3 — achats de prestations de services intracommunautaires) | ✅ fait (`autoliquidations` du dossier ; base HT par `baseHtAutoliquidee`, à côté de `tvaDeDepense`). Aucune autre ligne du formulaire n'est numérotée dans l'application : « ligne 20 » non sourcée, non écrite. Les achats hors Union y figurent aussi (la provision les compte) avec la mention « ligne à confirmer » |
| Redevable : la même TVA figure aussi en TVA déductible — le solde à payer ne bouge pas, la déclaration est juste. Franchisé : due, non déductible, ajoutée au solde à payer | ✅ fait |
| Le dossier et la provision retombent d'accord (le test d'intégration redevient une égalité stricte : provision TVA = à payer du dossier) | ✅ fait (tests d'accord franchisé et redevable) |
| Pour un franchisé, le dossier dit qu'une déclaration est à déposer pour ces achats, SANS date d'échéance (à confirmer auprès du SIE) | ✅ fait |
| Achats de services HORS de l'Union (un abonnement d'un fournisseur américain) : autoliquidés eux aussi, mais pas à la ligne A3, réservée aux prestations intracommunautaires | ✅ le bloc s'intitule « Achats de services à l'étranger » ; la ligne A3 ne porte que les achats de l'Union ; les autres ont leurs propres totaux, « ligne à confirmer » — aucun numéro de ligne inventé |

### Lot 16 — Pointer un encaissement depuis le Pilote (priorité 3 : le geste quotidien) — PR #312

La carte « Le flux du mois » écrit « clique un statut pour le mettre à jour »,
mais un clic emmène au facturier : rien ne se met à jour d'ici. Or c'est LE
geste du quotidien — un virement arrive, on le pointe. Le handoff a un panneau
« Encaissements — pointe une facture comme payée » (capture
`pilote-encaissements`).

| Ligne | État |
|---|---|
| Panneau « Encaissements » ouvert depuis le Pilote : à gauche « Reste à encaisser — N factures en attente · X € » ; à droite les factures émises non réglées, en retard d'abord (client, numéro, émise le, échéance, montant, pastille « en retard ») ; au pied « Encaissé ≠ facturé — seul l'encaissé compte pour l'URSSAF » et « Terminé » | ✅ `Encaissements.tsx` ; brouillons grisés « à émettre » (lien vers le facturier), comme la maquette ; TTC sur la ligne quand la facture porte une TVA |
| « Marquer payé » ouvre sur la ligne la date (aujourd'hui par défaut) et le mode de règlement — deux mentions obligatoires du livre des recettes, la même règle que le facturier (`encaisserRecette`) ; confirmer pointe la facture, la ligne quitte la liste, le flux et le versable se mettent à jour | ✅ un seul formulaire pour les deux écrans (`FormulaireEncaissement`) ; mode proposé = dernier mode du client ; date future refusée ; focus relayé à la ligne suivante |
| Les pastilles « en attente » et « en retard » de la colonne Entrées ouvrent ce panneau ; celles des sorties gardent leur lien vers l'échéancier | ✅ saisie déjà ouverte sur la facture cliquée ; aussi dans le détail déplié (téléphone) ; + action rapide « Pointer un encaissement » et « + Nouveau › Encaissement » (`#/pilote/encaissements`), comme le catalogue du handoff |
| Chargé à la demande : le Pilote est dans le paquet d'entrée (75 / 80 Ko) | ✅ voir budgets ci-dessous |
| Marquer une ÉCHÉANCE payée depuis le Pilote | ✅ lot 17 |
| Une facture annulée par un avoir et son écriture d'annulation figuraient « en attente » dans le flux (total juste, client affiché deux fois dont une en négatif), dans les factures en attente du livre des recettes, et le rapprochement bancaire proposait d'encaisser la facture annulée | ✅ trouvé en cours de lot : une seule liste `facturesAEncaisser` pour le flux du mois, le flux d'un autre mois, le panneau, le livre des recettes et le rapprochement |
| `encaisserRecette` acceptait une facture annulée (le rapprochement bancaire pouvait la proposer) | ✅ refusé, comme l'écriture d'annulation |

### Lot 17 — Pointer une échéance payée depuis le Pilote (priorité 3 : le geste quotidien) — PR #313

Le pendant du lot 16 pour la colonne Sorties : un prélèvement URSSAF part, on
le pointe d'ici. Le handoff n'a pas d'écran pour ce geste : le panneau reprend
celui des encaissements, et la règle de l'échéancier.

| Ligne | État |
|---|---|
| Panneau « Sorties — pointe une échéance comme payée » ouvert depuis le Pilote : à gauche « Reste à payer — N échéances · total » ; à droite les échéances non payées jusqu'à la fin du mois, en retard d'abord (nature, appel du …, montant, pastille « en retard ») ; sous la liste, « N autres échéances à venir » mène à l'échéancier ; au pied « Payée, l'échéance sort des provisions » et « Terminé » | ✅ `Sorties.tsx`, même feuille de style que le panneau d'encaissement (`Pointage.module.css`) ; « N autres plus tard (montant) — voir l'échéancier » dans la colonne de gauche |
| « Marquer payée » ouvre sur la ligne la date du débit (aujourd'hui, jamais future) et le montant réellement débité (prérempli à l'appel ; l'écart se garde) — la règle de l'échéancier (`enregistrerPaiement`) ; un seul formulaire pour l'échéancier, le détail de la dette et le panneau | ✅ `FormulairePaiement` ; la date future est désormais refusée aussi à l'échéancier (ses tests payaient un 8 septembre sous une horloge au 13 août) |
| Détail de la dette : « Payé aujourd'hui » devient le même formulaire — un prélèvement d'hier ne pouvait pas y recevoir sa date | ✅ « Enregistrer le paiement » ouvre la date et le montant, « Confirmer le paiement » écrit |
| Les pastilles « à venir » et « en retard » des échéances du flux ouvrent ce panneau sur l'échéance cliquée ; « payé » et « Charges sur encaissements » (rien à payer : une estimation) gardent leur lien | ✅ aussi dans le détail déplié (téléphone) |
| Le flux ne montrait que les échéances DU MOIS : un appel du mois dernier resté impayé disparaissait de la colonne Sorties (le total, tiré des provisions, le comptait). Une échéance en retard y reste, comme une facture impayée côté Entrées | ✅ |
| Une seule liste `echeancesAPayer` pour le flux et le panneau ; chargé à la demande | ✅ |

### Lot 18 — Conserver les lignes d'une facture (priorité 1 : l'irréversible) — PR #314

Une facture émise ne garde au livre que son total HT, sa TVA et ses
désignations mises bout à bout. Le document envoyé au client, lui, portait
des lignes : « 18 j × 430 € », deux taux de TVA. « Revoir la facture » la
rétablit donc en une seule ligne — un document qui porte le même numéro que
l'original sans lui ressembler — ou la refuse quand elle mêlait deux taux.
Chaque facture émise aujourd'hui perd ce détail pour toujours : c'est le
premier critère d'ordre, l'irréversible.

| Ligne | État |
|---|---|
| Schéma 20 : `Recette.lignes` (désignation, quantité, prix unitaire HT, taux de TVA), `null` quand le détail n'est pas conservé ; une version antérieure de l'application REFUSE ce bloc au lieu de le réécrire sans les lignes | ✅ |
| Migration 19 → 20 qui descend dans la liste des recettes (`lignes: null`), validation au schéma courant (une ligne illisible refuse le bloc), test de chaque version | ✅ `recettesDuSchema19`, `lignesLisibles` ; jeu de démonstration et jeu d'essai passés au schéma 20 |
| L'éditeur de facture conserve les lignes du document à l'émission | ✅ `lignesAConserver` : les lignes imprimées et celles qui pèsent dans le total, au taux APPLIQUÉ (zéro en franchise ou en autoliquidation) |
| « Émettre » depuis le brouillon du mois (facturier) conserve ses lignes (jours × TJM) — et sa TVA en franchise (zéro, connue), qu'il ne portait pas : la facture ne pouvait pas être revue et le dossier de TVA la signalait « inconnue » | ✅ en franchise ; montant entier en une quantité quand la division ne tombe pas juste |
| « Revoir la facture » rétablit les lignes conservées, plusieurs taux compris ; refuse si elles ne retombent pas sur le montant et la TVA du livre ; une facture d'avant le schéma 20 garde le comportement actuel | ✅ |
| Ventiler la TVA d'une facture à plusieurs taux dans le dossier de déclaration | ✅ lot 20 |
| « Émettre » depuis le brouillon du mois HORS franchise : ni TVA ni lignes conservées (le taux n'est pas choisi), donc pas de réédition possible | ✅ lot 19 : le brouillon ouvre l'éditeur prérempli |
| Le jeu de démonstration portait une TVA « inconnue » sur toutes ses factures alors qu'il est en franchise : aucune ne pouvait être revue | ✅ trouvé en cours de lot : TVA nulle et lignes fictives (deux factures à deux lignes) |

### Lot 19 — Le brouillon du mois s'émet par l'éditeur hors franchise (priorité 2 : le faux) — PR #315

Hors franchise, « Émettre cette facture » depuis le brouillon du mois porte au
livre une facture sans TVA ni lignes : le taux n'est pas choisi à cet endroit.
Elle ne peut ensuite ni être revue ni être téléchargée — le client a reçu un
document que l'application ne sait plus produire —, et le dossier de TVA la
compte « inconnue ».

| Ligne | État |
|---|---|
| `#/facture/brouillon:<mois>:<client>` ouvre l'éditeur prérempli depuis le brouillon : client, une ligne par mission en jours × prix journalier ; recalculé depuis les faits (rien de stocké, un rechargement le retrouve) ; un brouillon disparu ouvre l'éditeur vide et le dit | ✅ `adresseBrouillon.ts` ; un nom de client portant « / » survit au routeur ; bandeau « Reprise du brouillon de … », et hors franchise « Vérifie le taux de TVA de chaque ligne » |
| Hors franchise, le brouillon propose « Rédiger cette facture » (l'éditeur prérempli, où le taux se choisit) à la place de « Émettre » | ✅ |
| En franchise, « Émettre cette facture » reste en un clic (lot 18), et « Ajuster avant d'émettre » ouvre l'éditeur prérempli | ✅ |

### Lot 20 — Le dossier de TVA ventile par taux (priorité 2 : le faux) — PR #316

« Au clic, j'ai toutes les informations pour remplir ma déclaration » : le
formulaire demande la base et la TVA PAR TAUX (20 %, 10 %, 5,5 %…), et le
dossier ne donnait qu'un total. Il fallait rouvrir chaque facture pour
répartir. Depuis le lot 18 les lignes sont conservées : la ventilation se lit.
Et l'aide du dossier affirmait encore que « les lignes ne sont pas
conservées ».

| Ligne | État |
|---|---|
| Chaque encaissement porte sa ventilation par taux : depuis ses lignes conservées ; à défaut, depuis le taux unique que trahit le rapport TVA / HT ; sinon « à ventiler » — jamais une répartition supposée | ✅ `ventilationParTaux` ; une seule liste des taux légaux et une seule règle de reconnaissance (`bareme/tva`), lues par la réédition et par le dossier |
| Le dossier totalise base et TVA par taux, avoirs compris (au signe opposé), et compte à part les encaissements à ventiler à la main | ✅ |
| L'écran affiche le tableau par taux, et dit combien de pièces restent à répartir et pourquoi ; l'aide ne dit plus que les lignes ne sont pas conservées | ✅ « Collectée, par taux » ; les pièces à répartir sont nommées par leur numéro |
| « Revoir la facture » d'une écriture d'annulation : refusée sous le motif « plusieurs taux », qui ne la concernait pas | ✅ trouvé en cours de lot : refus avec son vrai motif — une annulation ne se réédite pas en « FACTURE » sous le numéro de l'original |

### Lot 21 — Le relevé ne s'efface plus d'un clic, et une ligne se retire seule (priorité 1 : l'irréversible) — PR #317

« Effacer les opérations importées » vidait TOUT le relevé d'un seul clic,
sans confirmation — et avec lui chaque rapprochement fait à la main, et
chaque rémunération pointée. Rien ne le défaisait. À l'inverse, une seule
ligne venue d'un autre compte ou en double ne se retirait qu'en effaçant
tout.

| Ligne | État |
|---|---|
| « Effacer les opérations importées » demande une confirmation sur place, qui dit ce qui sera perdu (N opérations, dont R rapprochées et P pointées) et que les dépenses et recettes restent | ✅ « Tout effacer » / « Garder le relevé » |
| « Retirer » sur une ligne, avec confirmation : la ligne quitte le relevé (et son rapprochement avec elle) ; la dépense ou la recette rapprochée reste au registre ; un nouvel import du même relevé la ramènerait — on le dit | ✅ `retirerMouvement` ; « Retirer du relevé » sous chaque ligne, cible de 44 px |
| Les noms accessibles des boutons à précision masquée (« Marquer payé », « Retirer du relevé », pastilles du flux, « d'où vient ce chiffre ») collaient le mot au tiret — « payé— 2026-024 » | ✅ trouvé en cours de lot : l'espace sort de la portée masquée, que le calcul du nom rognait |

### Lot 22 — Rien ne s'annule ni ne s'efface d'un clic (priorité 1 : l'irréversible) — PR #318, fusionnée ; « Détacher » dans la PR #319

Le lot 21 a trouvé un geste destructeur sans confirmation ; la revue de tous
les autres en trouve neuf. Le plus lourd : « Annuler par un avoir », à côté de
« Relancer » sur la même ligne, émet d'un clic une écriture qui ne se défait
pas — et, sur une facture déjà encaissée, inscrit au livre un remboursement
à la date du jour, qui fait baisser le chiffre d'affaires du trimestre
déclaré à l'URSSAF.

| Ligne | État |
|---|---|
| « Annuler par un avoir » (facturier) et « Annuler par écriture inverse » (livre des recettes) se confirment sur place et disent ce qui s'écrit : facture encaissée → −X € au livre à la date du jour, en déduction du chiffre d'affaires du trimestre, à ne faire que si le client est remboursé ; facture non encaissée → les X € attendus du client sont neutralisés. Un avoir ne se défait pas | ✅ `ConsequenceAvoir`, une phrase pour les deux écrans ; au livre, une écriture déjà annulée n'offre plus le bouton (trouvé en cours de lot : le second clic était refusé en silence) |
| Une facture **envoyée** n'offrait pas « Annuler par un avoir » : le statut manquait à la condition | ✅ |
| « Supprimer le brouillon » : confirmé, dit ce qui part et que le numéro redevient libre | ✅ |
| « Supprimer cette dépense » : confirmée ; le mouvement du relevé rapproché à elle revient « à traiter » — il restait « Rapprochée » à une dépense disparue, et la tuile « à rapprocher » le taisait ; la pièce jointe reste conservée | ✅ `supprimerDepense` défait le rapprochement ; la TVA déductible n'est nommée que s'il y en a, le montant est au centime |
| « Supprimer cette échéance » : confirmée ; une échéance payée emporte son paiement, et la dette revient dans les provisions | ✅ corrigé en cours de lot : non payée, elle QUITTE les provisions (le versable monte) ; payée, elle emporte son paiement, et pour la TVA et l'impôt ce qui était réglé ne l'est plus |
| « Repasser à payer » : confirmé, la date et le montant du débit se perdent | ✅ |
| « Supprimer ce client », « Supprimer cette mission » : confirmés ; la mission emporte son rythme et son TJM | ✅ et les journées corrigées au planning ; un refus (factures rattachées) s'affiche avant la confirmation, pas après |
| « Retirer » une période URSSAF saisie : confirmé, la période reprend le taux connu de l'application | ✅ confirmation SOUS le tableau (`BlocConfirmation`) : dans la cellule, elle poussait les premières colonnes hors de la carte |
| « Revenir au rythme sur cette semaine » : confirmé, en comptant les corrections qui partent | ✅ compte les journées corrigées |
| Une seule confirmation (`ConfirmationSurPlace`), que le relevé du lot 21 reprend : le focus va sur « Garder », et revient au bouton quand on garde — au lot 21, le bouton disparaissait sous le focus, qui retombait au début de la page | ✅ Échap renonce sans fermer le panneau qui la contient ; le groupe est nommé par la conséquence |
| « Détacher » une pièce (dépense, facture) : un clic, et le fichier ne se rattache qu'en le redéposant ; sur une dépense, la TVA récupérable part avec | ✅ trouvé à la relecture du lot : confirmé, la TVA perdue chiffrée |
| Contrôle visuel : facturier, livre, détail d'une dépense (suppression, détachement), échéancier, barème, relevé, carnet (mission), semaine (revenir au rythme) — sombre 1440 et clair 390, jeu de démonstration | ✅ aucun débordement, focus sur « Garder » partout, aucune erreur JS |

## Abandonné, avec la décision

| Élément | Décision |
|---|---|
| Facture « en PDF » | Remplacée par « Imprimer → Enregistrer en PDF » et un téléchargement HTML autonome ; pas de bibliothèque PDF, jamais de fichier `.pdf` factice (`infra/telechargement.ts`). **Le CRA est sorti de cette ligne le 27/11**, à la demande du propriétaire : il se télécharge en vrai PDF, écrit sans bibliothèque (« Hors lot, à ne pas perdre »). La facture en PDF y est rangée, à placer |
| jsPDF différé | Même décision ; jsPDF et Chart.js sont absents de `package.json` |
| Export FEC | Retiré par la décision D6 : le FEC ne concerne pas la micro |
| Rendement du compte pro et `calculerRendementMensuel` | Hors du métier micro-BNC |
| Pastilles Qonto et Documents | Retirées, décision écrite dans `PastillesSysteme.tsx` |
| Réparer ou permuter la numérotation des factures | Refusé : les trous sont signalés, pas réparés |
| Forfait et Par lots | Écartés au périmètre du 16/08 |
| Quatre modules d'intelligence (relances automatiques, score de risque client, copilote fiscal, prévision probabiliste) | Hors périmètre |
| Centre de notifications | Hors périmètre cible |
| Score de santé sur 100, cascade du CA au net (celle du compte, mois par mois, a été demandée : décision 85), donut de destination, scénarios, sparklines | Refusés avec motif (`AUDIT-GRAPHES-ET-INDICATEURS.md` §5.5) ; le Pilote reçoit une phrase de synthèse (lot 5) |
| Type « Indispo » du créneau | Non repris : le schéma ne connaît que le congé |
| Simulateur CFE à grille de bases minimales | Refusé au profit de la lecture de l'avis |

## Ce qui est fait

Tout le reste est livré : voir l'historique git et les trois inventaires.
