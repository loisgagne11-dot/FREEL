# Audit des graphes, visualisations et indicateurs

**Date :** 14/08/2026
**Périmètre :** ancienne application (`index.html`), maquette
(`docs/design/handoff-v1.11/` et `docs/design/05-spec-ecrans.md`), version
actuelle (`app/src/`).

**Critère de jugement :** *le meilleur des deux*, et non la conformité. La
question posée n'est pas « ce graphe existait-il ? » mais « quel est le bon
graphe, le bon indicateur, pour cette activité ? ». L'audit est donc autorisé
à proposer ce qui n'existe nulle part, à recommander l'abandon de ce qui
n'apprend rien, et à critiquer la maquette.

---

## Pourquoi ce document existe

Les deux inventaires précédents avaient pour unité **la fonction** : un écran,
une action de magasin, un module de calcul. Un indicateur n'est aucun des
trois — c'est une ligne dans un écran, et un graphe aussi. Un indicateur perdu
ne fait donc échouer aucun contrôle : l'écran existe, le magasin est câblé, les
tests sont verts.

Ce document tient l'inventaire dont l'unité est **un nombre que l'utilisateur
lit à l'écran**. C'est le troisième axe de contrôle, à côté du design et des
fonctions.

> **Il a passé deux lots sans être tenu.** Le lot B et le lot C ont été livrés,
> relus et fusionnés pendant que ce document restait daté du lot A. Sept
> visualisations et six indicateurs y manquaient, et une ligne se contredisait
> avec le §6 depuis autant de temps.
>
> Un inventaire qui n'est pas mis à jour au moment de la livraison ne signale
> plus rien : il devient une photographie d'un état passé, et la seule chose
> qu'il garantit est qu'on ne le consultera plus. C'est le même mécanisme que
> le V9 déclaré présent alors que rien ne s'affichait — sauf qu'ici c'est
> l'inventaire entier qui décroche, pas une ligne.
>
> **La mise à jour des trois inventaires fait partie du lot, pas de l'après.**

---

## Verdict d'ensemble

Les neuf `new Chart()` de l'ancienne application et les huit visualisations de
la maquette se sont ramassés en **un graphe, trois jauges et deux barres
segmentées**.

Une partie de cette réduction est un **progrès** : plusieurs graphes de
l'ancienne ne disaient rien (§5.5). Une autre est une **perte nette sur
exactement les questions que la vision produit met en tête** — où j'en suis à
date, quelle mission me rapporte quoi pour combien de temps, sur quelle
catégorie porte ma provision.

Et trois indicateurs étaient **faux**, dont deux affichaient des euros.

---

## 1. Les trois indicateurs faux — corrigés

Un chiffre faux coûte plus cher qu'un chiffre absent : il ferme la question.

### 1.1 « Reste à rentrer » de l'écran Argent

`selecteurs.ts` calculait `max(0, caRealise − caEncaisse)` sur l'année. Deux
agrégats annuels ne se soustraient pas : une facture émise en décembre et
encaissée en janvier gonfle l'encaissé d'une année sans contrepartie dans le
réalisé de la même. Sur 40 000 € réalisés, 44 000 € encaissés dont 12 000 €
venus de l'an dernier et 8 000 € qui ne sont pas rentrés, l'écran affichait
**0 €**. La borne à zéro n'était pas une protection : elle effaçait le signal.

Pire, le **même libellé** existait ailleurs, correctement calculé
(`selecteurs.facture.ts`). Deux sources pour la même notion, dont une fausse.

**Corrigé** — `encoursDe()` dans `domain/calculs/facturier.ts`, partagé par les
deux écrans. L'assiette de l'écran Argent est toutes les années : une facture
de l'an dernier reste due au 1er janvier.

### 1.2 « CA par mission »

Le rattachement donnait l'intégralité du chiffre d'affaires d'un client à la
**première** de ses missions et **zéro** aux suivantes. On lisait « 0 € » en
face d'une mission qui facturait. Les brouillons étaient comptés dans le CA.

**Corrigé** — rattachement par client **et fenêtre de dates**, ce qui sépare
correctement deux missions successives. Les missions simultanées d'un même
client, qu'aucune date ne peut départager, affichent le chiffre du client
**en le disant**.

### 1.3 « Occupation »

Le dénominateur était excellent — jours ouvrés réels, fériés calculés par le
comput grégorien, congés déduits. Le numérateur déduisait les jours travaillés
du **montant facturé ÷ TJM**, alors que le planning donne ces journées
directement. Un mois facturé au trimestre affichait **0 % d'occupation sur un
mois plein**.

**Corrigé** — jours pris du planning, ajustements compris. La division ne sert
plus que de repli, et l'écran annonce qu'il estime au lieu de mesurer.

**Suite, lot C4 : il y en avait DEUX sur le même écran.** Une tuile « Occupation »
en haut, et une autre ligne « Occupation » dans le panneau latéral — deux fois le
même mot pour deux calculs qui n'étaient pas les mêmes. La tuile est retirée. Le
panneau la garde parce qu'il a la place d'écrire son **dénominateur**
(« 18,5 / 22 j ouvrés · 2 j congé »), sans lequel « 84 % » ne se compare pas d'un
mois à l'autre, et de dire si le chiffre est une mesure lue sur le planning ou une
estimation déduite d'un montant divisé par un tarif.

Le doublon n'apparaît dans aucun des deux autres inventaires : l'écran existe,
l'action est câblée, les tests sont verts. C'est exactement la classe de défaut
pour laquelle ce document a été ouvert.

---

## 2. Inventaire des visualisations

✅ présente · ⚠️ remplacée · ❌ absente · 🚫 refusée avec motif écrit

| # | La question à laquelle elle répond | Ancienne | Maquette | Actuelle |
|---|---|---|---|---|
| V1 | CA réalisé vs encaissé, mois par mois | ✅ | ✅ | ✅ **Lot 50 (29/11), refait d'après `direction/analyse.html` v2** : « Réalisé et encaissé, mois par mois » — douze paires de barres de l'année en cours, le RÉALISÉ (planning, ou facturé quand le mois n'a pas de planning : février de la démonstration, 2 080 €) en retrait, l'encaissé en vert, le mois courant sur fond teinté, l'attendu (factures envoyées, planning signé, à leur échéance) et le réalisé prévu en pointillé ; le mois le plus attendu annoté (« juillet, à encaisser · 11 650 € »), « rien de signé après juillet » ; survol et flèches, `aria-label` des nombres, trois totaux dessous, « Voir en tableau ». *Avant :* facturé et encaissé, mois écoulés seulement, sous Analyse depuis le lot 51 |
| V2 | Composition d'un mois de CA, au clic | ✅ | ✅ | 🚫 **retirée au lot 50 (29/11)** avec « CA facturé vs encaissé » : la maquette v2 validée ne la dessine pas (le facturé laisse sa place au réalisé). Ce qu'elle disait — le réalisé par mission (`j × TJM`) et l'encaissé par facture d'un mois — n'a plus d'écran : signalé dans la liste de sortie. Le réalisé par mission de l'ANNÉE reste (« Ce que chaque mission rapporte ») |
| V3 | Répartition du solde | ✅ donut | ✅ donut | ✅ **donut livré** (lot B) — la barre segmentée disait le partage, pas la part&nbsp;; le donut porte le disponible en son centre, la phrase explicative à côté, et chaque part son montant en clair. **Lot 49 : remplacé par la cascade** de `direction/tresorerie.html` — solde, − dû, = disponible, − réserve, = à te verser, une barre par ligne posée sur le solde — et, pour le dû, la barre de répartition de la planche (`BarreRepartition`) |
| V4 | Provisions **par catégorie** | ✅ | ✅ | ✅ **ajouté depuis** |
| V5 | Jauges de seuils | ✅ | ✅ | ✅ mieux nommées, + **repère de date ajouté depuis**. **Lot 49 : trois anneaux de la planche** (`AnneauSeuil`), avec la date de franchissement par le pipeline et les jours facturables |
| V6 | Frise de l'échéancier | ✅ | ✅ | ✅ **frise livrée** (lot B), **refaite au lot 53** d'après la maquette Obligations — une ligne par nature présente (URSSAF, TVA avec la DES, Impôt, CFE, Formalités), un signe par mois (● fait, ◇ à faire, ◐ en cours — depuis le 29/11, une déclaration faite dont le prélèvement est attendu —, ○ à venir, ▲ en retard ; le plus pressant quand plusieurs tombent le même mois, tous nommés dans l'infobulle), bande du mois courant, trait plein jusqu'au dernier fait, une phrase pour qui ne la voit pas. Elle précède la liste, qui porte les montants et les dates en clair |
| V7 | Courbe de solde / trésorerie | ✅ | ✅ | ✅ **Lot 49 : deux graphes alignés sur douze mois glissants** — le disponible (trois mois constatés, prévu versement tenable déduit, réserve, point bas) puis ce qui entre et ce qui sort, le dû à sa date ; la vue Année relit l'année civile. *Avant :* **graphe combiné, sur le SOLDE réel** (lot B, refait lot L1) — entrées, sorties et niveau sur un même repère, net écrit sous chaque mois. Couvre janvier à décembre de l'année CHOISIE (plus de « douze mois glissants »)&nbsp;: les mois clos tracent le solde réel en trait plein (un fait, dérivé des faits jusqu'à leur fin de mois), les mois à venir le disponible projeté en pointillés, annoncés « prévu » — jamais un solde deviné, pour la raison que l'infobulle détaille |
| V8 | Jours par mission, mois par mois | ✅ | ⚠️ | ✅ **tableau rapport / charge ajouté depuis**, trié par euro-jour |
| V9 | Capacité de versement par mois | ✅ | ✅ | ✅ **affichée** (lot 49 : dans la vue Année de la Trésorerie, restylée planche) — versé à l'intérieur de la barre de capacité, futur hachuré sans plein. Était ✅ à tort&nbsp;: voir la note sous le tableau. **Lot R** : un mois à venir où rien n'est attendu s'ABSTIENT désormais au lieu d'afficher un négatif — voir §8 |
| V10 | Cascade CA → charges → net | ✅ (deux fois) | ❌ | 🚫 §5.5. Celle du compte, mois par mois, est une autre lecture, demandée le 28/12 (lot 138) |
| V11 | Donut de destination du CA | ✅ | ❌ | 🚫 §5.5 |
| V12 | Sparklines dans les tuiles | ✅ | ❌ | 🚫 §5.5 |
| V13 | Dépendance client | ✅ | ✅ | ⚠️ barre segmentée + légende chiffrée. **Lot 50** : « D'où vient ce que tu encaisses », barre de la planche (`BarreRepartition`) en trois teintes de vert, une ligne par client avec sa part ; sur l'année EN COURS (la commande d'année ne gouverne que le bénéfice). « Encaissé ce mois », qui l'accompagnait, part : le graphe V1 dit l'encaissé de chaque mois |
| V26 | **De quoi se compose ce que j'ai encaissé** | ❌ | ✅ (v2) | ✅ **lot 50 (29/11)** — la répartition de l'encaissé de l'année : barre de la planche, six parts (bénéfice, cotisations, formation, impôt, CFE, dépenses) en € et en %, « 15,2 % prélevés, 5,2 % dépensés, 79,6 % à toi » ; chaque segment et chaque ligne ouvrent leur détail (volet au bureau, panneau au téléphone). La CFE sans avis dit « pas d'avis » ou « exonérée », l'impôt incalculable « avant impôt » — jamais un 0 € muet |
| V27 | **Les cotisations, au taux légal de chaque mois** | ❌ | ✅ (v2) | ✅ **lot 50** — volet des cotisations : un mois par ligne (encaissé, taux, cotisations), puis les mois à venir au leur, la fin de l'ACRE marquée (« ◇ 30 septembre : fin de l'ACRE ») ; le total des mois constatés retombe sur la part (test) |
| V28 | **Le plafond de la micro sur l'année projetée** | ❌ | ✅ (v2) | ✅ **lot 50** — jauge de la planche : l'encaissé plein, l'attendu en pointillé, la marge libellée sur le trait ; « Tu peux encore travailler 83 jours » ou « Pour rester sous le plafond, pose N jours » |
| V29 | **Le bénéfice du mois face au besoin et à l'objectif** | ❌ | ✅ (v2) | ✅ **lot 50** — « Ce qu'il te faut » : une piste, le bénéfice moyen du mois de l'année, deux repères libellés (besoin, objectif en net) |
| V14 | Occupation avec repère 100 % | ⚠️ | ✅ | ✅ **jauge livrée** (lot C4) dans « Le mois en chiffres », avec son dénominateur écrit dessous. La tuile qui donnait un SECOND chiffre d'occupation sur le même écran est retirée&nbsp;: §1.3 |
| V24 | **Le compte rendu d'activité, semaine par semaine** | ⚠️ liste de numéros de jours | ✅ | ✅ **livré au lot P** — Outils › CRA, atelier deux colonnes avec aperçu vivant. Par semaine&nbsp;: le rang dans le mois, la plage réellement travaillée, une ligne par client ventilée télétravail / sur site, la phrase de tâches. Puis les totaux par client et le grand total. L'ancienne rendait « 1 2 3 4 7 8 9½ 10 »&nbsp;: exact et illisible — un client qui signe veut le volume, pas un calendrier à recopier. **27/11** : ces nombres partent aussi en PDF, lus sur le même modèle que l'aperçu |
| V25 | **La facture, pendant qu'on l'écrit** | ⚠️ après émission | ✅ | ✅ **livrée au lot Q** — atelier deux colonnes, aperçu qui suit la frappe, bandeau « brouillon » tant que le numéro n'est pas attribué. Elle porte le HT, la TVA et le net à payer |
| V15 | Impôt par tranche | ✅ barres | ✅ barres | ⚠️ **tableau exact** — progrès, la barre était décorative |
| V16 | Projection par scénarios | ✅ | ❌ | 🚫 §5.5 |
| V17 | Objectif de CA avec allure attendue | ✅ | ❌ | ✅ **livrée**, absente du handoff&nbsp;: repère mensuel sur le graphe et écart en JOURS en pied |
| V18 | Autonomie à zones 3/6/12 mois | ✅ | ⚠️ | 🚫 §5.5 |
| V19 | Score de santé /100 | ✅ | ✅ (en dur) | 🚫 §5.1 |
| V20 | Calendrier / plan de charge | ✅ | ✅ | ✅ **refait** (lot C) — deux créneaux par jour au lieu d'une case, client et lieu dans chacun |
| V21 | Vue semaine par créneau | ❌ | ✅ | ✅ **livrée** (lot C2) — MATIN / APRÈS-M. nommés, client dans sa teinte, description de mission, lieu, congés hachurés |
| V22 | Vue mois par créneau | ❌ | ✅ | ✅ **livrée** (lot C3) — initiales du client, légende qui en donne la clé, lieu en coin de case |
| V23 | Répartition du TEMPS par client | ❌ | ✅ | ✅ **livrée** (lot C4) — en jours et sur le mois. Distincte de V13, qui est en euros et sur l'année&nbsp;: voir la note sous le tableau |

> **V13 et V23 mesurent deux choses, et c'est ce qui les rend utiles ensemble.**
> V23 est en JOURS et sur le MOIS — où passe le temps, maintenant. V13 est en
> EUROS et sur l'ANNÉE — le risque de perdre le client qui pèse 60 % du chiffre
> d'affaires. Elles ne coïncident pas : un client qui prend 40 % des journées
> pour 15 % du chiffre est mal tarifé, et aucune des deux ne le dit seule.
>
> Elles ont pourtant porté le MÊME TITRE pendant un temps — la carte de
> dépendance client s'appelait « Le mois en chiffres » tout en mesurant l'année.
> Deux mesures sous un titre qui n'en décrit qu'une se lisent comme une seule,
> et la contradiction apparente fait douter des deux.

> **V9 disait « ✅ » alors que rien ne s'affichait.** Le calcul existait —
> `capaciteVersement.ts` et son sélecteur, testés, verts — et aucun écran ne
> l'appelait. L'inventaire lisait le code du domaine et concluait « présent ».
>
> C'est l'erreur la plus coûteuse que puisse commettre un inventaire, parce
> qu'elle est la seule qui ferme le sujet : un manque signalé finit par être
> comblé, un manque déclaré présent ne l'est jamais. La colonne « Actuelle » ne
> se lit donc plus dans `domain/` ni dans `state/` — **elle se lit dans un
> écran**, et le contrôle qui la vérifie est la capture, pas la lecture.

---

## 3. Inventaire des indicateurs

Ne sont listés que les verdicts qui appellent une décision.

| Indicateur | Verdict |
|---|---|
| **Solde du compte** | 🟢 avec la précision « saisi, aucun relevé importé » — ni l'ancienne ni la maquette ne la donnaient |
| **Provisions** | 🟢 deux volets, plus juste que les quatre enveloppes en dur de la maquette · ventilation par catégorie **ajoutée depuis** |
| **Versable** | 🟢 une seule source, là où l'ancienne en avait trois concurrentes |
| **Déjà versé ce mois** | 🟢 **n'existe nulle part ailleurs** |
| **Autonomie (mois)** | 🟢 `null` si non renseigné, là où l'ancienne codait `2200 \|\| 500` en dur — mais elle divise le **versable**, donc exclut la réserve, et l'écran ne dit pas ce qu'il compte |
| **Reste à rentrer** | ✅ corrigé, §1.1 |
| **TJM effectif** et **TJM net** | 🚫 **retirés au lot 50 (29/11, décision 27 : « inutile comme indicateur »)** — le tarif effectif divisait le facturé par les journées de toute l'année, à venir comprises (la démonstration lisait « 102 € perdus par journée » au 10 juin). **Remplacés** par « Sur une journée facturée » : le TJM HT de chaque mission en cours et ce qu'il en reste à te verser, toutes charges payées, au taux légal du mois qui vient — et dès la fin de l'ACRE (430 € puis 364 € sur 520 €). *Avant :* ajoutés au lot J, avec l'écart entre le tarif des contrats et le facturé |
| **Bénéfice net / marge %** | 🟢 **livré au lot 50 (29/11)** sous le nom de **bénéfice net après impôt** — de l'argent compté en trésorerie, défini une fois pour toutes : l'encaissé hors taxes moins cotisations, formation, impôt, CFE et dépenses ; distingué à l'écran du bénéfice de la déclaration (abattement de 34 %, lu au barème). Ex-« net de poche » (décision 27). *Avant :* 🚫, le « bénéfice » de l'ancienne n'avait pas de définition stable |
| **DSO / délai de paiement** | 🟢 **médiane** et non moyenne |
| **Jours travaillés du mois, par client qui signe** | 🟢 **lot P.** Sur le document ET sur l'écran Activité. La maille est le client OPÉRATIONNEL et non la mission&nbsp;: deux donneurs d'ordre derrière une même agence signent chacun le sien |
| **Ventilation télétravail / sur site du mois** | 🟢 **lot P.** Lue sur le `lieu` des journées. Une journée sans lieu compte au total et va dans une colonne `sans lieu` — jamais rangée au hasard. Quand le mois n'en connaît aucun, les deux colonnes disparaissent au lieu d'afficher deux zéros trompeurs |
| **Valorisation du mois au TJM** | 🟢 **déplacée au lot P**, pas perdue. Elle était sur le document remis au client&nbsp;; elle est maintenant sur l'écran Activité, où elle s'adresse à l'utilisateur. Un CRA qui porte un prix se renégocie au lieu de se signer |
| **Total HT, TVA, net à payer d'une facture** | 🟢 **lot Q**, sur le document ET pendant la saisie. Les deux montants réclamés — « pour les factures j'ai besoin de voir les deux montants » |
| **Statut d'un CRA — « envoyé le », « validé », « archivé »** | 🟢 **livré au lot 37.** Trois dates enregistrées par mois et destinataire (`suiviCra`) ; le libellé se lit des dates (`statutCra`) et s'affiche en ligne « Suivi » du générateur, avec « Annuler » pour défaire la dernière étape. Pas de statut stocké : corriger une date redescend le libellé tout seul |
| **Dépendance client** | 🟢 sur le CA encaissé de l'année, bien motivé |
| **Seuils en %** | 🟢 avec le reste en euros, ce que le % seul ne dit pas |
| **Date probable de franchissement TVA** | ✅ **ajoutée depuis** |
| **Objectif de CA + allure** | ✅ **livré** (V17) — la ligne disait ❌ alors que §6 le comptait parmi les livrés&nbsp;: deux verdicts opposés dans le même document, corrigé ici |
| **Comparaison N−1 / tendance** | 🟢 **à l'écran au lot 50** (« Par rapport à l'an passé ») — même période, encaissé et jours ; « ○ À venir » et la date où elle parlera sous douze mois d'activité (démonstration : octobre 2026). *Avant :* ❌, utile la troisième année |
| **TVA perdue faute de pièce** | 🟢 **n'existe nulle part ailleurs** — chiffre le coût de la négligence |
| **Écarts de conformité du livre** | 🟢 **n'existe nulle part ailleurs** — depuis le 21/12, compte aussi une suite dont les dates reculent, et dit sous les tuiles combien de numéros il n'a pas su contrôler (« 2 numéros non contrôlés : forme non reconnue ») |
| **Prévision de revenu du mois** | 🟢 **n'existe nulle part ailleurs** — le maillon que la vision nomme « le plus important » |
| **Jours travaillés du mois** | 🟢 **ajouté** (lot C4) — le libellé suit la SOURCE&nbsp;: « jours travaillés » quand ils sont lus sur le planning, « équivalent-jours facturés » quand ils sont déduits d'un montant. Le même titre pour les deux ferait passer une estimation pour un fait |
| **CA généré par le mois** | 🟢 **ajouté** (lot C4) — ce que le TRAVAIL du mois produit, et non ce qui est rentré sur le compte. Les deux diffèrent de tout le délai de paiement, et l'infobulle le dit |
| **Occupation du mois** | ✅ corrigé deux fois, §1.3 — désormais en jauge, avec son dénominateur écrit, et une seule fois par écran |
| **Répartition du temps par client** | 🟢 **ajouté** (lot C4) — en jours et sur le mois, distinct de la dépendance client. Voir la note du §2 |
| **CA facturé de l'année** | 🚫 **retiré de l'Analyse au lot 50 (29/11)** avec « CA facturé vs encaissé » et sa tuile : le facturé laisse sa place au réalisé (décision 27). Plus aucun écran n'en donne le total de l'année ; le facturé de chaque mission reste dans Activité › Missions, chaque facture aux Factures. *Avant :* 🟢 **renommé** (lot J4) — le titre annonçait «&nbsp;CA réalisé&nbsp;» et la note «&nbsp;facturé, cumulé&nbsp;»&nbsp;: la note disait juste, le titre non. Or «&nbsp;réalisé&nbsp;» désigne ailleurs une TOUTE AUTRE mesure — ce que le travail du planning produit, jours retenus × tarif, que l'écran Activité nomme «&nbsp;CA généré&nbsp;». Les deux sont légitimes et ne coïncident jamais, puisqu'on facture après coup. Un utilisateur venu de l'ancienne application, qui appelait «&nbsp;CA réalisé&nbsp;» la seconde, lisait deux nombres très différents sous le même nom — et concluait à raison qu'il ne comprenait pas les données. **Une source unique par notion suppose d'abord un nom par notion**. **Revenu aux Factures au lot 95 (22/12)** : « Facturé », sur la période et le filtre |
| **Détail d'une dette, mois par mois** | 🟢 **ajouté** (lot L) — la vignette de provision disait trois nombres&nbsp;: couvert, dû, échéance. Elle répondait à «&nbsp;est-ce que le 5 juillet va passer&nbsp;», pas à «&nbsp;d'où sort ce montant&nbsp;» ni à «&nbsp;qu'est-ce que j'ai à faire&nbsp;». Sur un dossier réel, une provision d'URSSAF est la somme de huit mois d'encaissements à des taux qui ont pu changer, plus deux appels dont un est payé — un total ne se vérifie ni ne s'agit. L'enveloppe s'ouvre désormais sur l'année, le mois, la ligne, avec son statut et le geste qui la fait avancer. **Le geste suit l'ORIGINE** : une dette estimée se déclare, une dette appelée se paie ; les confondre ferait inscrire un règlement sans appel en face. Le total du détail retombe sur celui des provisions, tenu par un test — une seconde définition de la même dette finirait par ne pas tomber d'accord avec la première |
| **Tous les chiffres du jeu de démonstration** | 🟢 **corrigés** (lot M1) — le jeu se déclarait schéma 13 et n'avait donc pas de `soldeInitialAu`, champ que la migration ne comble JAMAIS avec une date devinée. `soldeDerive` s'abstenait, et la démonstration ignorait en silence sept recettes et neuf dépenses&nbsp;: toutes les captures montraient un compte en détresse que ses propres faits contredisaient. Aucun test ne pouvait l'attraper — le calcul était juste, c'est la donnée qui mentait, et il a fallu le panneau de composition (J3) pour l'écrire en toutes lettres. Le jeu est désormais un document complet du schéma courant, daté la veille de son premier fait, et trois tests tiennent la propriété |
| **L'année lue, sur tous les écrans** | 🟢 **corrigé** (lot O1) — remonté par l'utilisateur&nbsp;: « faut que le filtre d'année soit actif sur tous les onglets, pas sur un seul ». Le sélecteur ne s'affichait que sur Argent et n'était passé qu'à lui. Il ANCRE désormais la période d'Activité, Argent, Facturer, Achats et Outils — il ne s'y ajoute pas&nbsp;: deux filtres successifs donneraient « le mois d'août, dans l'année 2025 » alors que la barre pointe sur août 2026, un ensemble vide présenté comme un résultat. Il disparaît de Pilote (poste de pilotage d'AUJOURD'HUI&nbsp;: « combien je peux me verser » n'a pas d'année) et de Config (des réglages). **Lot 6 :** il est remplacé par le navigateur de mois, présent sur le Pilote aussi — seul le flux y suit le mois. **Aucune capture ne le montre**&nbsp;: il se masque quand il n'a qu'une année à proposer, et le jeu de démonstration ne porte que 2026 — manque à porter au bilan |
| **Taux de recouvrement** | 🟢 **livré** (lot N1) — l'ancienne le montrait ; il manquait. Le facturier disait « reste à rentrer », « dont en retard », « encaissé sur la période » — trois montants dont aucun ne répond à la question qu'on se pose en les lisant&nbsp;: est-ce que c'est BEAUCOUP&nbsp;? 6 010 € en attente sur un trimestre à 8 000 € facturés est une alerte, les mêmes 6 010 € sur un trimestre à 60 000 € sont la respiration normale d'un délai de paiement. **Deux écarts assumés avec l'ancienne, et ce sont deux corrections.** (1) Le taux porte sur les MONTANTS, pas sur le nombre de factures&nbsp;: `nb payées / nb émises` donnait 50 % pour une facture de 300 € réglée et une de 12 000 € impayée, ce qui décrit une situation confortable là où 97,6 % du chiffre d'affaires manque. (2) L'assiette exclut brouillons et avoirs&nbsp;: les compter ferait baisser le taux à chaque correction d'erreur, ce qui punirait exactement le bon geste |
| **Délai d'encaissement global** | 🟢 **livré** (lot N1) — le délai par client existait depuis le lot Q, rien ne l'agrégeait. La MÉDIANE, pas la moyenne&nbsp;: trois règlements à 30 jours et un à 151 donnent une moyenne de 60, un délai auquel rien n'est jamais arrivé. La moyenne n'apparaît que lorsqu'elle s'écarte franchement de la médiane — et ce qu'elle apprend alors n'est pas un délai, c'est qu'UN dossier traîne. Le délai court depuis l'ENVOI et non depuis l'émission&nbsp;: un client ne peut pas régler une facture qu'il n'a pas reçue, et compter depuis l'émission lui imputerait les jours pendant lesquels le document a dormi dans un dossier |
| **Composition d'un chiffre de trésorerie** | 🟢 **ajouté** (lot J3) — quatre chiffres commandent toutes les décisions&nbsp;: le solde, ce qu'il faut garder de côté, le disponible, le versable. Ils s'ENCHAÎNENT — le total de l'un est un terme du suivant — et l'écran n'en montrait que les résultats. Après un import, l'utilisateur trouvait quatre nombres qu'il ne pouvait recouper ni entre eux ni contre sa banque, et disait qu'il ne comprenait pas les données&nbsp;: rien ne les expliquait. Chaque tuile s'ouvre désormais sur sa formule en toutes lettres, ses termes, ce que le chiffre veut dire, et ce qu'il tait. On remonte la chaîne jusqu'aux faits sans jamais rencontrer un nombre venu de nulle part. **L'écart entre la colonne et le total est MESURÉ, pas supposé**&nbsp;: il vaut zéro sur tous les chemins, des tests le tiennent, et s'il cessait un jour de valoir zéro l'écran le dirait avant qu'un test ne le rattrape — un total recalculé depuis les termes aurait caché la divergence en affichant un nombre qui n'est plus celui de la tuile |
| **Parts du solde du compte** | 🟢 **ajouté** (lot J3) — solde de départ, encaissements, dépenses payées, échéances réglées, net du relevé, avec le nombre de faits que chaque part recouvre. Les parts sortent de `soldeDerive` en même temps que le montant, jamais d'une copie&nbsp;: les trois règles de tri du solde — la borne de date, le sort des mouvements rapprochés, l'abstention totale sans date — sont subtiles et ont déjà produit deux bugs à elles seules. Une colonne qui en oublierait une afficherait un détail ne retombant pas sur son propre total. **La réserve du solde non daté est la première chose à lire**&nbsp;: c'est l'état de tout compte repris de l'ancienne application, et c'est ce qui produisait le solde figé pendant qu'un an d'encaissements défilait à côté |
| **Ventilation des provisions par interlocuteur** | 🟢 **ajouté** (lot J3) — le Pilote montrait déjà le découpage par VOLET (appelé / estimé). Ce que rien ne disait, c'est à QUI l'argent est dû, qui est la question qu'on se pose devant un total. Le panneau ventile par nature et renvoie à l'enveloppe pour le détail mois par mois (lot L2) |
| **Montant d'une facture : HT, TVA, TTC** | 🟢 **corrigé** (lot K) — la liste n'affichait qu'un chiffre, sans dire lequel. C'était le HT, l'assiette du chiffre d'affaires que l'URSSAF réclame&nbsp;: le bon chiffre pour déclarer, pas celui que le client vire ni celui qu'on retrouve sur le relevé. Rapprocher un virement demandait de refaire le calcul de tête, à un taux qu'aucun écran ne rappelait. Le TTC prend la tête sur la liste de suivi des règlements, le HT reste nommé juste dessous. **Zéro et inconnu ne se confondent pas**&nbsp;: une facture en franchise porte «&nbsp;sans TVA&nbsp;» et un seul montant, une facture d'avant le schéma 9 dit «&nbsp;TTC inconnu&nbsp;» plutôt que d'afficher un total inventé |
| **Écart facturé / planning** | 🟢 **ajouté** (lot I) — le brouillon du mois restait affiché à côté de la facture émise «&nbsp;pour que l'écart se voie&nbsp;». Il se voyait au sens où les deux montants étaient à l'écran, mais il fallait les soustraire de tête&nbsp;: un écart qu'on doit calculer soi-même est un écart qu'on ne remarque pas — et celui-ci se remarque d'ordinaire quand le CLIENT le remarque. Il est désormais chiffré, et son SIGNE porte le conseil, parce que les deux sens n'appellent pas le même geste&nbsp;: facturé en moins, c'est du travail qui se perd à la clôture et il reste une facture complémentaire à émettre ; facturé en plus, c'est un avoir. L'égalité se dit aussi, plutôt que de laisser un blanc que rien ne distingue d'un calcul qui n'a pas tourné |
| **Journées surengagées** | 🟢 **ajouté** (lot G) — la CAUSE d'une occupation au-dessus de 100 %, dite plutôt que devinée. Le numérateur additionne les journées par CLIENT, le dénominateur compte les jours du CALENDRIER&nbsp;: deux rythmes qui prévoient tous deux le vendredi donnent une journée et demie sur un seul vendredi. Le taux n'est pas faux — il rapporte fidèlement une donnée impossible. On ne le borne donc pas, on nomme la cause et on renvoie au geste qui la corrige |
| **Jours fériés du mois** | 🟢 **déplacé** (lot G) — il vivait dans la carte « Congés du mois », retirée avec sa seconde grille. Il explique le dénominateur&nbsp;: un férié ne se compte pas à l'œil sur une trame de trente cases |
| **Congés posés dans l'année** | 🟢 **déplacé** (lot G) — même origine. C'est le SEUL endroit où les congés se lisent sur l'année, et le mois affiché n'y répond pas. Le laisser partir avec la carte aurait été exactement le défaut que ce document existe pour attraper |
| **Part de télétravail** | 🟢 **n'existe nulle part ailleurs** (lot C4) — et **son dénominateur est l'information**. Deux demi-journées à domicile sur un mois de vingt jours donneraient « 100 % », faux et d'autant plus crédible que le chiffre est rond. La part ne porte que sur les demi-journées dont le lieu est renseigné, et la ligne écrit combien elles sont sur combien. Aucune : on s'abstient et on dit pourquoi |

---

## 4. Ce que la vision réclame et que personne n'a jamais dessiné

Ces manques ne sont ni dans l'ancienne, ni dans la maquette. **Aucun inventaire
de conformité ne les verra jamais.**

### 4.1 Ventilation des provisions par catégorie — ✅ livré

« Sur cette somme totale, combien j'ai de provision et sur quelle catégorie ».
`NatureDette` existait, chaque échéance la portait, rien ne la remontait.

Le point délicat, tenu : le volet 2 n'a **aucune échéance à qui demander sa
nature**. Il se ventile par règle de calcul — cotisations d'un côté, impôt et
contributions de l'autre — et la TVA n'y figure pas, parce qu'elle se relève
sur les factures et ne se déduit d'aucun taux.

### 4.2 « À la date d'aujourd'hui, où j'en suis » — ✅ livré

La jauge disait « 69 % du plafond ». **Excellent au 15 mars, problème au 15
novembre** : le même chiffre veut dire deux choses opposées et rien ne les
distinguait.

Deux ajouts de nature différente, non mêlés : un **repère de date** (fait de
calendrier, aucune extrapolation) et une **date probable de franchissement**
(extrapolation, hypothèse écrite, abstention sous un trimestre d'activité).

Le seuil majoré de TVA est le cas où cela compte le plus : le franchir rend la
TVA exigible **rétroactivement au 1er du mois**, sur des factures déjà émises
sans TVA.

### 4.3 « Quelle mission me rapporte quoi et me prend combien de temps » — ✅ livré

Personne n'a jamais mis les deux face à face. L'ancienne avait le rapport et la
charge dans **deux écrans différents, jamais croisés**. La maquette a les jours
par client sans le CA en face. La version actuelle a le CA sans les jours.

La matière existe désormais et n'existait pas avant : `prevision.ts` produit,
par mission, `joursRetenus` et `montantRetenu` valorisés au tarif de chaque
date.

**La bonne visualisation n'est ni un donut ni des barres empilées, c'est un
tableau trié par € par jour effectif** — on compare des ratios, pas des
proportions.

### 4.4 TJM effectif et TJM net — ✅ livré

Disparus sans motif écrit. Le TJM effectif dit si les jours non facturés, les
remises et les forfaits rognent le tarif affiché. Le TJM **net** — après
cotisations et impôt — est ce que tout indépendant sous-estime. Le noyau fiscal
sait le calculer, et la seconde tuile doit s'abstenir quand le barème ne couvre
pas la période.

### 4.5 Courbe de solde — ✅ livrée, autrement

Absente, sans motif écrit, alors que la spécification la place en tête de
l'onglet Trésorerie. Mais **la recopier serait une erreur** : projeter le solde
futur honnêtement demanderait les encaissements attendus (existe), les sorties
futures (existe) *et* le versement qu'on se fera (n'existe pas).

**Proposition mesurée** : un graphe de solde **constaté** sur 12 mois, tiré du
relevé — donc entièrement factuel — avec les échéances datées portées en aval
comme repères, **sans courbe extrapolée**.

### 4.6 Composition d'un mois au clic — ✅ livrée

Le titre de la carte de la maquette dit littéralement « clic sur un mois =
composition ». Le libellé est réfléchi, il est perdu. Faible coût, forte
valeur — avec une précaution : le `<svg>` est `aria-hidden`, donc les cibles
doivent être des `<button>` HTML au-dessus, ou les lignes du tableau.

**Livrée, et la précaution a été suivie plus loin que prévu** : il n'y a plus
de `<svg>` du tout sur ce graphe. Chaque mois est un `<button>` contenant ses
deux valeurs en TEXTE, avec un `aria-label` qui les donne en euros — sans lui,
le bouton s'annonçait « 9,4 k€ 8,0 », deux nombres abrégés sans unité ni mois.
Le tableau de rechange devient alors inutile : la donnée n'a jamais été des
pixels.

Le reste à encaisser du panneau se compte **facture par facture**. Le prototype
faisait « réalisé du mois − encaissé du mois » : sur un juin qui émet 8 000 € et
encaisse 12 000 € venus d'avril, cette soustraction rend zéro, et les 8 000 €
dus disparaissent de l'écran.

---

## 5. Jugement sur les renoncements

### 5.1 Le score /100 — le renoncement est juste, et le besoin est couvert autrement

Le motif écrit est **vérifiable** : dans la maquette, le « 78/100 » et ses
sous-scores sont littéralement écrits dans le HTML, aucune fonction ne les
produit. L'ancienne le calculait, mais avec des pondérations arbitraires — un
chiffre d'apparence officielle que personne n'a validé. **Refuser était juste.**

Mais « est-ce que ça va ? » en un coup d'œil reste sans réponse. La `SanteCard`
rend trois pastilles : c'est vrai, c'est démontrable, et c'est **trois
informations, pas une**.

**Proposition** : pas de note, une **phrase de synthèse** dérivée sans
arbitrage, avec une règle de priorité stricte et écrite — provisions non
couvertes > période déclarable en retard > impayé — la pire des trois
gouvernant le ton. C'est le coup d'œil sans inventer de pondération, et c'est
plus honnête qu'un score : ça dit *quoi*, pas *combien sur cent*.

### 5.2 `GrapheBarres` — le meilleur composant du lot

**Juste** : la donnée doublée en tableau accessible (seule version consultable
au lecteur d'écran — ni le canvas Chart.js ni la maquette ne l'avaient) ; la
dégradation des étiquettes quand elles ne tiennent pas ; `Math.max(1, …)` sur
le maximum, un graphe plat plutôt qu'un graphe faux.

**À corriger** : `preserveAspectRatio="none"` déforme les barres selon le
conteneur ; pas de cliquabilité (§4.6) ; il ne sert **qu'une fois** dans toute
l'application.

### 5.3 `Jauge` — juste sur le fond

« La barre n'est pas l'information » est le bon principe, et « il reste X € »
est ce que ni l'ancienne ni la maquette n'écrivaient. Le respect de
`Resolution<T>` est exemplaire : l'écran affiche le **motif** du refus plutôt
qu'une jauge sur un seuil inventé.

Le manque — répondre à « vais-je dépasser » et pas seulement « combien
ai-je consommé » — est **comblé** depuis (§4.2).

### 5.4 `Repartition` — la bonne réponse

Remplacer le donut par une barre segmentée est un progrès : montants en clair,
et le cas « les provisions dépassent le solde » est **dit**, alors qu'un donut
ne peut pas le représenter. Le niveau de détail manquant (§4.1) est comblé.

### 5.5 Renoncements validés sans réserve

| Renoncement | Motif |
|---|---|
| **Chart.js** (627 Ko bloquants) → SVG | Budget tenu par extraction, pas par relèvement de plafond |
| **Cascade CA → net** | En micro-BNC, « bénéfice net » n'a pas de définition comptable stable : l'abattement forfaitaire n'est pas une charge réelle. Illusion de comptabilité analytique sur un régime qui n'en a pas |
| **Donut de destination du CA** | Redisait, en moins précis, ce que `Repartition` dit du solde |
| **Projection par scénarios** | Paramétrée par « 4 / 5 / 7 semaines de congés » et un TJM de repli en dur : trois fictions habillées en analyse |
| **Barres d'impôt par tranche** → tableau | La barre était décorative, le tableau engage |
| **Barre d'autonomie à zones** | Zones arbitraires, calcul reposant sur des constantes en dur |
| **Sparklines** | Tracé de 80 px sans axe ni échelle, illisible et non accessible |

---

## 6. Reste à faire, par valeur

1. **Comparaison N−1** en filigrane du graphe existant — utile la troisième
   année, pas la première

Livrés : la composition d'un mois au clic (§4.6, V2), l'objectif de CA et son
écart en jours (V17), la capacité de versement enfin affichée (V9), la
ventilation des provisions (§4.1), le repère de date et la
projection de franchissement (§4.2), le tableau « rapport vs charge » par
mission (§4.3), le TJM effectif et le TJM net (§4.4), la phrase de synthèse
de santé (§5.1), l'assiette nommée de l'autonomie.

**Livrés au lot B** : le donut de répartition du solde (V3), la frise de
l'échéancier (V6), le graphe combiné entrées / sorties / disponible (V7).

**Refait au lot L1** : le graphe combiné (V7) montrait un défaut à trois
faces, remonté directement par l'utilisateur — peu lisible, indifférent à la
bascule d'année (toujours douze mois glissants depuis aujourd'hui, même après
le lot J2), et une courbe de DISPONIBLE assortie d'une phrase « sans rien te
verser » jugée sans intérêt. Le solde PASSÉ se dérivant désormais des faits
exactement (`domain/calculs/solde.ts`, `soldeAuDernierJourDe`), l'argument qui
interdisait de tracer un solde — deviner quand chaque dette sort du compte —
ne vaut plus que pour l'AVENIR : les mois clos tracent donc le solde réel, les
mois à venir restent une hypothèse de disponible, visuellement distincte
(pointillés, mot « prévu ») et non plus muette sur ce qu'elle suppose. Le
graphe suit `etat.annee`, de janvier à décembre ; sur une année passée, tous
les mois sont des faits. La tuile « Solde du compte », état instantané, n'en
dépend toujours pas — voir le test « ne change pas le solde du compte quand on
change l'année regardée ».

**Livré au lot J2** : le **sélecteur de période** — l'année n'est plus
verrouillée sur l'horloge. `etatArgent` reçoit désormais l'année comme un
paramètre distinct de `maintenant` (`app/src/state/selecteurs.argent.ts`),
choisie par une bascule dans la barre du haut (`SelecteurAnnee`,
`SelecteurPeriodeArgent`), bornée aux années où le dossier a un fait
(`anneesDisponibles`) — jamais à un intervalle inventé. Le 1ᵉʳ janvier ne vide
plus le pilier Performance : l'année précédente reste à un clic. Le solde du
compte, lui, n'en dépend PAS — c'est un état instantané, pas une période — et
un test nommé (`selecteurs.test.ts`, « ne change pas le solde du compte quand
on change l'année regardée ») tient explicitement cette frontière.

**Livrés au lot C** : le plan de charge à deux créneaux par jour (V20), la vue
semaine (V21), la vue mois (V22), la répartition du temps par client (V23),
l'occupation en jauge avec son dénominateur (V14), les jours travaillés et le CA
généré du mois, la part de télétravail.

**Livré au lot I** : l'écart chiffré entre ce qui a été facturé et ce que le
planning compte maintenant. Le mécanisme existait — le brouillon dérivé du même
planning que le compte rendu, laissé visible à côté de la facture émise — mais
il s'arrêtait à mettre les deux nombres côte à côte.

**Livrés au lot G** : les journées surengagées — la cause d'une occupation
au-dessus de 100 %, que rien ne disait — et le rapatriement des deux comptes
que la carte « Congés du mois » emportait avec elle en disparaissant (fériés du
mois, congés cumulés de l'année). Ce second point est précisément ce que ce
document existe pour attraper&nbsp;: l'écran est là, le magasin est câblé, les
tests sont verts, et le chiffre a disparu.

**Tranché contre la recommandation** : `preserveAspectRatio="none"` reste
(§5.2). L'attribut est délibéré — il tient la hauteur fixe qui empêche le
graphe de pousser la page en portrait, et retrouver la proportion demanderait
de mesurer le conteneur en JavaScript, ce que cet écran s'interdit. Seul
l'artefact visible est corrigé : l'arrondi des barres, qui devenait un ovale
différent d'une largeur d'écran à l'autre, est supprimé.

**À ne pas faire** : réintroduire la cascade, le donut de destination, les
scénarios, les sparklines ou le score /100 (§5.5, §5.1). Ne pas retransformer
`Repartition` en donut au motif que la maquette en montrait un : c'est le
*niveau de détail* qui manquait, pas la forme.

---

## 7. Ce que le lot P (29/08) laisse ouvert

**Livré** : V24, le générateur de compte rendu d'activité — aperçu vivant,
impression et téléchargement d'un fichier autonome, une ventilation par lieu
qui s'abstient plutôt que de deviner, et la phrase de tâches enregistrée
(schéma 17). Le montant a quitté le document client.

**Reste ouvert, et nommé plutôt que tu.**

1. **Un lieu par défaut sur le client opérationnel.** Aujourd'hui, le lieu se
   pose journée par journée. Un compte importé de l'ancienne application n'en
   a aucun, et son CRA rend donc une colonne `sans lieu` pour tout le mois —
   honnête, mais peu utile. Une mission passée par une agence a pourtant une
   convention stable, « chez ce client je suis à distance sauf mention
   contraire ». Ce serait le même motif de priorité qu'ajustement contre
   rythme&nbsp;: la journée l'emporte sur la convention. À faire avec
   `partTeletravail` du plan de charge, qui lit la même notion et doit rester
   d'accord (invariant n°4).

2. **L'envoi du CRA, enregistré comme un fait.** Il débloquerait les statuts
   du handoff, qui sont aujourd'hui hors de portée faute de donnée.

3. ~~**Le paquet d'entrée est à 79,94 Ko pour un plafond de 80.**~~ ✅ **Traité
   au lot Q**, et pas volontairement&nbsp;: le budget a DÉPASSÉ (80,12 Ko) sur
   l'ajout d'une seule action rapide, ce qui a rendu l'extraction obligatoire.
   Cinq écritures ont quitté le magasin pour `state/ecritures.carnet` — celles
   du carnet et du relevé, dont les gardes emportaient `calculs/carnet` et
   `calculs/banque` dans le premier rendu pour des écrans chargés à la demande.
   **77,09 Ko**, soit près de 3 Ko de marge retrouvés.

   Deux choses ont été refusées au passage. Déplacer les GARDES dans les
   écrans aurait rapporté les mêmes octets&nbsp;: c'eût été échanger un
   invariant contre un budget — un second point d'entrée aurait accepté deux
   clients homonymes, dont le nom sert justement de clé de rattachement. Et
   ouvrir un second magasin aurait donné deux copies des faits, qui divergent
   à la première écriture. Les écritures déplacées lisent donc le même état et
   passent par `ecrireFaits`, seule porte vers le disque.

   `verifier-cablage` a été étendu aux modules d'écriture : sans cela, un
   simple déplacement de fichier aurait fait sortir cinq écritures du contrôle
   — exactement le mécanisme que ce script existe pour empêcher.

---

## 8. Lot R — les graphes de l'écran Argent

### 8.1 Six mois à « −0,1 k€ » n'étaient pas un diagnostic

Le contrôle visuel montrait la fin d'année entière en négatif sur le plan de
capacité : SEP, OCT, NOV, DÉC, tous à `−0,1 k€`. Aucun de ces mois n'attendait
quoi que ce soit ; le nombre ne venait que de dépenses projetées. Quatre
colonnes rouges d'affilée se lisent **« le reste de mon année est dans le
rouge »** — une conclusion que rien ne soutient.

`capaciteDuMois` s'abstient maintenant sur un mois **à venir** dont l'encaissé
attendu est nul, et sa colonne porte un tiret avec son motif. Trois
distinctions ont été tenues, et chacune compte :

* sur un mois **vécu**, la même valeur négative reste juste — le mois n'a rien
  encaissé et un abonnement est parti, c'est son seul signal utile ;
* un mois **à venir qui attend un encaissement** garde sa capacité, négative
  comprise : elle repose alors sur quelque chose ;
* le **mois courant** est constaté, pas projeté : il ne s'abstient jamais.

La colonne reste **en place** : la retirer décalerait les onze autres et
personne ne verrait le trou.

### 8.2 Le motif ne se lisait qu'à la souris

La colonne refusée portait son motif dans un `title` — une infobulle de survol,
que rien n'annonce à qui écoute la page et que personne n'atteint au doigt. Le
tiret disait « — » et rien d'autre. Le motif est désormais du texte.

### 8.3 Les barres, mesurées sur le handoff plutôt qu'estimées

Les valeurs ont été **relevées dans la feuille du handoff**, pas approchées à
l'œil :

| | avant | handoff, donc maintenant |
|---|---|---|
| barre de série | 11 px, rayon 2 px | **14 px, rayon 4 px** (`.cabars .grp i`) |
| barre de capacité | 22 px, rayon 2 px | **30 px max, rayon 6 px** (`.capbars .track`) |
| écart entre deux séries | 3 px | **4 px** |
| écart entre deux mois | 2 px | **12 px** |
| hauteur de la bande | 175 px | **200 px** (`.cabars`) |

Un écart au handoff est assumé : son `min-height: 4px` donne un moignon même à
zéro. Un mois sans chiffre d'affaires afficherait une barre minuscule, qui se
lit « un petit peu » plutôt que « rien ». L'étiquette dit déjà « 0 » ; le tracé
se tait.

### 8.4 Ce qui n'a PAS été touché, et pourquoi

**Le graphe de trésorerie garde ses mois projetés à `−100 €`.** Le défaut a
l'air identique à celui du §8.1 — quatre mois d'affilée en petit négatif — et
il ne l'est pas. Ici le nombre est une **projection déclarée** : la carte « Où
va ton disponible » écrit la règle en toutes lettres, « dépenses courantes :
100 € par mois, moyenne des six derniers mois », et chaque colonne porte le
mot « prévu ». Une hypothèse annoncée et sourcée n'est pas un artefact de
formule. La corriger reviendrait à masquer une prévision juste.

**Le vide sous le graphe de CA reste.** La carte de composition est plus haute
que celle du graphe, et le rang laisse donc du fond de page en dessous.
`align-items: stretch` a été essayé, mesuré et repoussé — le vide passe alors
*à l'intérieur* de la carte, au-dessus des barres, et se lit comme un graphe
qui n'a pas fini de charger. L'étirer vraiment demanderait que la bande cesse
d'avoir une hauteur fixe, donc que la ligne d'objectif ne puisse plus se poser
sur la même échelle sans mesurer le conteneur en JavaScript. Un repère faux
coûte plus cher qu'un vide.

## Lot 2 (07/11) — un chiffre, une source

Six nombres lus à l'écran changent de valeur ou de sens. Chacun est tenu par
un test nommé, prouvé par mutation.

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Provision d'impôt sur le revenu | Argent → enveloppes, versable | Repartait de zéro le 1er janvier | Garde le solde estimé de l'année écoulée jusqu'à la saisie de l'avis (« Solde de l'impôt N ») |
| Impôt de l'activité | Provision et comparateur VL | Prorata au taux moyen dans la provision, surcroît dans le comparateur | Surcroît (taux marginal) partout, une seule fonction — décision du propriétaire |
| Enveloppe URSSAF / impôt | Argent → enveloppes, donut | CFP (0,2 %) rangée en impôt | CFP dans sa propre enveloppe ; URSSAF + CFP = ce que demande la déclaration |
| « N périodes à déclarer » | Pilote, Santé, échéancier | Pilote : périodes à zéro comprises ; échéancier : seulement avec encaissement | Une seule règle ; l'échéancier dit « à déclarer à zéro » |
| « N à traiter » | Barre du haut | Somme des quantités (« 5 ») | Nombre de sujets (« 2 »), comme les badges. *Lot 70 : la carte « À faire » du Pilote et la salutation comptent désormais les lignes affichées (`lignesDuAFaire`)* |
| TJM net, capacité de versement | Activité, Argent → performance | « net de cotisations et impôt » | « avant impôt sur le revenu » au barème |

**Non fait, reporté au lot 7** : le même montant s'affiche encore en k€ avec
deux arrondis différents entre Trésorerie et Performance (`enKiloEuros`).

## Lot 3 (07/11) — TVA franchie en cours d'année, décote

Six nombres lus à l'écran changent de valeur ou de sens. Chacun est tenu par
un test nommé, prouvé par mutation.

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Solde du compte | Pilote, Argent | Hors taxe : sur une facture de 1 000 € HT payée 1 200 €, il manquait 200 € | Ce que le client a versé, TVA comprise |
| Provision de TVA | Argent → enveloppes, versable | Rien entre l'encaissement et la saisie de l'appel ; le reversement retranchait une seconde fois | La TVA collectée non encore appelée est gardée de côté ; encaisser puis reverser ne fait plus varier le versable |
| Mois de passage à la TVA | Réglages → Profil, factures, dépenses | Deux sources : la date calculée s'affichait, les factures lisaient la saisie restée vide | Une seule (`debutTvaEffectif`) |
| « Factures à régulariser » | Barre du haut, Pilote | — | Nombre de factures émises sans TVA depuis le franchissement |
| TVA collectée du trimestre | Argent → dossier de TVA | Avoirs écartés : la TVA d'une facture annulée ne revenait jamais | L'avoir compte au trimestre de l'avoir, au signe opposé |
| Impôt de l'activité | Provision d'impôt, comparateur VL | Sans décote | Décote du barème 2024 (889 € / 1 470 €, 45,25 %) ; situation inconnue → la moins favorable, dite à l'écran quand elle change le montant |

**À savoir** : la décote ne fait pas toujours baisser l'impôt de l'activité.
Pour un foyer déjà dans la zone où elle s'éteint, chaque euro d'impôt brut en
retire 45,25 centimes : une part, 20 000 € d'autres revenus, 6 000 €
imposables — 660 € au barème seul, 958,65 € avec la décote.

## Lot 4 (07/11) — jeu d'essai, démonstration

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Provision de TVA | Argent → enveloppes, versable | Gardait la TVA déductible déjà nettée par l'échéance de TVA (1 300 € au lieu de 1 140 sur le jeu d'essai) | Collectée − déductible − échéances : égale au dossier du trimestre (test nommé) |
| « N à traiter » | Barre du haut, Pilote | +1 « en retard » permanent depuis le 1er septembre 2026 (facturation électronique) | « en vigueur depuis N jours », à faire, pendant un mois |
| Tous les nombres du jeu de démonstration | Captures, démo chargée | 4 périodes en retard, versable 140 €, 0,1 mois d'autonomie au 10 juin | Aucune période en retard, versable 7 556 €, 3,3 mois ; provisions 1 970 € (l'URSSAF T2 du handoff : 1 980 €) |

**Filet** : `src/integration/` parcourt toutes les sorties d'écran du jeu
d'essai à sept dates et refuse tout NaN ou Infinity ; il vérifie aussi que le
Pilote et l'échéancier comptent les mêmes périodes, et que le versable vaut
solde − provisions − réserve.

## Lot 5 (07/11) — le Pilote du handoff

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Versable | Pilote | Deux fois : carte « Je peux me verser » et colonne Rémunération | Une fois, colonne Rémunération, cliquable vers sa composition |
| Solde, À garder, Disponible, Seuil | Pilote | Quatre tuiles, doublons de l'en-tête d'Argent | Retirées du Pilote (Argent, à un clic) ; le solde reste dans la pastille de l'en-tête |
| « Ce que je dois » | Pilote | Carte à part | La colonne Sorties : payé · à venir, une ligne par échéance et une pour les charges à provisionner |
| Constat « Factures » | Pilote → Santé | Factures EN ATTENTE (une facture à trente jours y passait pour un problème) | Factures EN RETARD |
| « N périodes à déclarer » | Pilote, échéancier | « En retard » dès la clôture | « À faire » jusqu'à la date limite, avec base et montant à payer |
| Phrase de santé | Pilote | Trois rangs (provisions, déclarations, factures) | Cinq rangs écrits, régime et déclaration à faire compris |

## Lot 6 (07/11) — barre du haut et rail

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Le mois lu | Barre du haut, tous les écrans | Une année au sélecteur (absent du Pilote), un mois propre à Activité | « ‹ juin 2026 › » en tête de barre, un seul mois ; l'année à côté n'en change que le millésime |
| Le flux du mois | Pilote | Toujours le mois courant | Suit le mois de la barre. Mois courant : inchangé. Mois passé : encaissé, attendu et toujours impayé, échéances payées / impayées, **versé au relevé** (« — » sans relevé, jamais 0 €). Mois à venir : factures attendues à leur échéance, échéances dues, **aucun versable** — le versable du jour sous « mai 2026 » serait un montant qu'on ne pouvait pas se verser |
| Santé, décisions du jour | Pilote | Aujourd'hui | Toujours aujourd'hui, quel que soit le mois de la barre — tenu par un test |
| Compteur « à traiter » de « Facturer » | Rail | Sur l'entrée « Facturer » | Additionné sur « Activité », où vit la liste des factures |
| Montant d'une facture, d'une dépense | Recherche ⌘K | — | Au centime ; « 1200 » retrouve 1 200,50 € |
| Livre des recettes | Export CSV | — | Montants à virgule décimale, annulations en nombres négatifs, TVA inconnue laissée VIDE (pas « 0,00 ») |

## Lot 7 (07/11) — finitions

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| TVA à autoliquider | Achats | Tirée d'un TTC : 16,67 € pour 100 € facturés par un prestataire de l'UE | Base × 20 % : 20 € (art. 283-2 du CGI) |
| Cotisations sous ACRE | Provisions, versable, Argent | 50 % du taux, quelle que soit la date de création | 50 % pour un début avant le 01/07/2026, 75 % à partir de cette date (décret 2026-69) |
| Impôt de l'activité 2026 | Provisions, comparateur | Hypothèse sur le barème des revenus 2024 | Hypothèse sur le barème des revenus 2025, publié (tranches et décote) |
| Plafond du micro | Argent, « à traiter » | Plafond plein l'année de création | Proratisé aux jours d'activité (203 100 × 335 / 365 = 186 407 €) |
| Parts des provisions | Argent → enveloppes, composition | Arrondies une à une : 1 à 2 centimes d'écart avec le total | Retombent exactement sur le total |
| Montants en k€ | Graphes d'Argent | Deux arrondis (« 11 k€ » pour douze mois entre 10 500 et 11 400 €) | Une décimale partout au-delà de 1 000 € |
| Jours de retard | Facturier, relances, DES, rapprochement, « à traiter » | Six calculs ; une date illisible donnait « 0 jour » de retard au facturier | Un seul, en UTC ; une date illisible ne passe plus pour « pas de retard » |

## Lot 8 (07/11) — Achats

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Dépenses de la période | Achats | Total TTC de toute la période « Tout » | Total TTC du mois de la barre, et le nombre d'achats |
| TVA déductible | Achats | « TVA récupérable » | Même nombre, avec la part perdue faute de pièce en sous-ligne |
| À rapprocher | Achats | Seulement dans l'onglet Relevé | Opérations sans dépense + dépenses en attente de leur opération |
| Justificatifs manquants | Achats | Dans le sous-titre | Tuile ; compte les pièces absentes, même sans TVA en jeu (franchise) |
| Dépenses récurrentes | Achats → registre | — | Total des dépenses récurrentes de la période (dérivé) |

## Lot 9 (08/11) — Réglages

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Fin de l'exonération ACRE | Réglages → Profil (sous l'interrupteur, et la fenêtre d'ACRE) | « 31/{mois} » écrit en dur : « 31/09/2026 », « 31/06/2027 » — des dates qui n'existent pas | Le vrai dernier jour du trimestre (`finDuMois`) : 30/09, 30/06 |
| Taux d'exonération ACRE | Réglages → Profil | Dans une bulle | Sous l'interrupteur : 50 % ou 25 % selon la date de création |
| Taux du versement libératoire | Réglages → Profil | Dans une bulle | Sous l'interrupteur, lu dans le barème du mois |
| Abattement, taux de cotisations (plein → avec ACRE), versement libératoire, CFP, plafond du micro (proratisé l'année de création), seuil de franchise de TVA | Réglages → Paramètres fiscaux, « Barèmes {année} en vigueur » | Absents : seule la table des cotisations par période se lisait | Six valeurs en lecture seule, relues dans les fonctions mêmes des calculs ; un refus s'écrit « — » avec son motif, jamais 0 % ; « vérifiés le » tiré du barème |
| Contenu d'une sauvegarde | Réglages → Données | Tableau de comptes (recettes, dépenses, missions, clients, périodes) | Les mêmes comptes, dans la ligne « Sauvegarde complète (JSON) » |
| Livre des recettes | Réglages → Données | Seulement dans le menu « Exporter » | Ligne « Livre des recettes (CSV) », année au choix dès qu'il y en a deux |

## Lot 10 (08/11) — justificatifs

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Justificatifs conservés, et leur poids | Réglages → Données, ligne de l'archive | — | « tes 12 justificatifs (3,4 Mo) » ; se tait si IndexedDB ne se lit pas, plutôt que d'annoncer zéro |
| Justificatifs pas encore archivés | Données, Achats | — | Pièces déposées après la dernière archive faite DANS CE NAVIGATEUR (toutes s'il n'y en a jamais eu) |
| Date de la dernière archive | Données | — | Date courte ; fait d'environnement, hors des faits |
| Pièces altérées, illisibles, sans fait | Données, après l'archive ; manifeste | — | Comptées et nommées ; jamais retirées en silence |
| Contenu d'une archive à restaurer | Confirmation | Recettes, dépenses, missions, clients | + justificatifs, date de l'archive, pièces d'ici qui seraient détachées |
| Pièces restaurées | Message après restauration | — | « N pièce(s) ajoutée(s), M déjà présente(s) », et la liste des refus avec leur motif |

## Lot 11 (08/11) — règles d'accès

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Lignes lisibles sans connexion, par table | Compte & synchronisation | — | Compté par le serveur (`Content-Range`), jamais lu ; un total absent ou une requête refusée s'affiche « vérification impossible », jamais 0 |

## Lot 12 (09/11) — l'impôt au taux de l'année

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Impôt sur le revenu à mettre de côté | Versable du Pilote, composition, Argent | Impôt calculé sur l'encaissé seul — un plancher, faux dès qu'une tranche est franchie (cas fictif : 413 € au 30 juin pour 30 000 € encaissés) | Impôt de l'année projetée × part encaissée − acomptes (≈ 2 520 € sur le même cas) ; `hypothese` dès que le pipeline contribue |
| Impôt estimé de l'année, chiffre d'affaires projeté, taux moyen | Argent → hypothèses | « X € estimés sur la part micro », « soit Y € par mois » | Les trois nommés, et ce qui restera à mettre de côté sur les encaissements à venir |
| Pastilles du rail, indicateur « à traiter », décisions du Pilote | Partout | Calculés au premier rendu | Calculés à la demande : absents un instant, jamais « 0 » |

## Lot 13 (09/11) — ce qui est dû

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| TVA à reverser (provision) | Versable, enveloppes, composition, dette | Collectée − déductible − réglée | + TVA autoliquidée des achats de services dans l'Union payés EN FRANCHISE (hypothèse, sans date de dépôt) ; chez un redevable elle s'annule et n'ajoute rien |
| « dont TVA autoliquidée » | Détail de l'enveloppe TVA | — | Plafonnée à ce qui reste provisionné |
| Impôt sur le revenu à mettre de côté | Détail de la dette « impôt » | Absent : seul le taux sur les encaissements y figurait | Au même chiffre que le versable |

## Lot 15 (11/11) — dossier de TVA

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| TVA autoliquidée à déclarer (base, TVA due) | Argent → Préparer ma déclaration de TVA | Absente | Ligne A3 pour les achats de l'Union ; totaux à part pour les achats hors Union (ligne à confirmer) |
| Solde à payer du dossier | Même panneau | Collectée − déductible | + autoliquidée due − autoliquidée déductible : inchangé chez un redevable, + la TVA due en franchise ; égal à la provision TVA, sauf l'année du passage quand une prestation d'après le passage est encaissée sans TVA : le dossier s'abstient, la provision suppose reçu × 20/120 (lot 69) |

## Lot 16 (11/11) — pointer un encaissement

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Reste à encaisser (nombre de factures, total) | Pilote → panneau Encaissements | — | Factures émises, non réglées, non annulées ; le même total que « en attente » du flux (source unique `facturesAEncaisser`) ; TTC attendu sur le compte précisé quand les factures portent une TVA connue |
| « en attente » et lignes d'entrées du flux | Pilote, flux d'un autre mois | Une facture annulée par un avoir et son écriture d'annulation y figuraient toutes deux (le total retombait juste, les lignes montraient le client deux fois, dont une en négatif) | Ni l'une ni l'autre ; total inchangé |
| Factures en attente du livre des recettes | Argent → Livre des recettes | La facture annulée et son avoir négatif y figuraient | Même liste que le flux et le panneau |
| Montant d'une ligne du panneau | Panneau Encaissements | — | TTC quand la facture porte une TVA (ce qu'on lit sur le relevé), HT en dessous ; HT seul sinon |

## Lot 17 (11/11) — pointer une échéance payée

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Lignes de la colonne Sorties | Pilote › Le flux du mois | Les échéances du mois seulement : un appel du mois dernier impayé disparaissait de la liste (le total des provisions le comptait toujours) | Payées du mois, puis tout ce qui reste à payer jusqu'à la fin du mois, retards compris, « en retard » |
| Reste à payer ce mois-ci (nombre, total), autres plus tard | Pilote → panneau Sorties | — | Échéances non payées jusqu'à la fin du mois ; le reste compté à part (source unique `echeancesAPayer`) |

## Lot 18 (11/11) — lignes d'une facture

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Quantités, prix unitaires, totaux par taux d'une facture rééditée | Facturier › Revoir la facture | Une ligne « 1 × total » ; refus à deux taux | Les lignes émises ; refus si elles ne retombent pas sur le montant et la TVA du livre |
| TVA des factures émises depuis le brouillon du mois en franchise | Dossier de TVA, facturier | « inconnue » (non portée) | Zéro, connue |

## Lot 19 (11/11) — brouillon du mois

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Jours et prix journalier préremplis | Nouvelle facture, depuis le brouillon | — | Une ligne par mission, recalculée depuis le planning (jours fériés exclus) |

## Lot 20 (11/11) — TVA par taux

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Base et TVA collectée, par taux | Argent → Préparer ma déclaration de TVA | — (total seulement) | Par taux, avoirs déduits au signe opposé ; les pièces sans ventilation lisible comptent au total de TVA, pas au tableau |

## Lot 21 (11/11) — relevé

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Opérations qui partiraient, dont rapprochées ou pointées | Achats › Relevé, confirmation d'effacement | — | Compté sur le relevé au moment de confirmer |

## Lot 22 (11/11) — confirmations

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Montant de l'avoir (TTC et HT quand il y a une TVA) et date du remboursement | Activité › Factures, Argent › Livre, confirmation | — | Lu sur la facture, au jour de la confirmation |
| Montant de la dépense supprimée | Achats › détail, confirmation | — | Au centime, comme la fiche (l'arrondi à l'euro disait 36 € pour 35,98 €) |
| Paiement oublié (date, montant réellement débité) | Argent › Échéances, « Repasser à payer » | — | Lu sur l'échéance |
| Journées dont les corrections partent | Activité › Semaine, « Revenir au rythme » | — | Comptées sur la semaine affichée |
| TVA qui cesse d'être récupérable | Achats › détail, « Détacher » | — | Lue sur la dépense (au centime) |
| « À rapprocher » (tuile et file du relevé) | Achats | Sous-comptait le mouvement d'une dépense supprimée, resté « Rapprochée » | Le mouvement y revient |

## Lot 24 (11/11) — bascule

Aucun nombre lu ne change : le lot déplace les deux versions sans toucher à
leurs calculs.

## Lot 25 (11/11) — compte

Aucun nombre lu ne change.

## Lot 26 (12/11) — accueil

Aucun nombre lu ne change.

## Lot 27 (12/11) — impôt sur le revenu

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Encaissé, impôt du mois, acomptes prélevés, à garder fin de mois — de janvier au mois courant | Argent › Provisions, pli « L'impôt AAAA, mois par mois » | — (le total seul) | `repartitionMensuelleImpot` : la règle du total (impôt de l'année projetée × part encaissée), cumul arrondi une fois ; le dernier mois = provision du jour + acomptes appelés non prélevés, tenu par un test |
| Montant et date de chaque prélèvement du solde estimé de l'an passé | Argent › Échéancier, frise — depuis le lot 53, Obligations : une ligne « ≈ » par prélèvement, et la ligne Impôt de la frise | — | Le solde estimé (`soldeImpotPrecedentDe`) découpé par `prelevementsDuSolde` ; la somme retombe au centime sur l'estimation, tenu par un test. Affichage seul : la provision le compte déjà, une fois |
| Nombre, dates et montants des prélèvements d'un avis | Saisir une échéance › Impôt › solde, aperçu | — | `prelevementsDuSolde` : 1 (≤ 300 €), 4 ou 2 (avis tardif) ; parts égales au centime, le reste au dernier. Dates 2026 relevées (`publie`) ; autre année : le 25 ou le jour ouvré suivant (`hypothese`, dit à l'écran) |
| Acomptes retranchés de la provision de l'année | Argent › note d'impôt | Inchangé (par exercice depuis le lot L4) | Inchangé — désormais traversé par le test du cas « première année puis automne suivant » |

## Lot 28 (13/11) — déclaration datée, opération ignorée

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Solde du compte (et tout ce qui en descend : versable, autonomie, composition) | Pilote, Argent | Une opération écartée ne pouvait être que « sans contrepartie » (motif `autre`) et **comptait** : 5 000 € virés sur un livret baissaient le solde de 5 000 € | Une opération **ignorée** ne compte dans aucun total, que le solde de départ soit daté ou non (le relevé seul la reprenait aussi : corrigé avant livraison). Tenu par trois tests nommés et deux mutations |
| Provenance du solde (« rapproché » / « dérivé ») | Pilote, Argent | Une ligne écartée restait « à traiter » ou faussement pointée | Ignorée, elle est classée : elle ne retient plus le solde dans l'état « dérivé » |
| Opérations, rapprochées, à trancher, sans candidat | Achats › Relevé, tuiles | — | Inchangées dans leur forme ; une ignorée sort de « à trancher » et de « sans candidat ». Le résumé du relevé ajoute « N ignorée(s) » |
| « À rapprocher » | Achats, compteur | Comptait une ligne qu'on voulait seulement écarter | Ne la compte plus (`estATraiter`, source unique) |
| Date de déclaration d'une période | Argent › Échéancier, Périodes URSSAF — depuis le lot 53, le dossier URSSAF d'Obligations, avec l'avance sur la limite | « Déclarée », sans date : une déclaration en retard se lisait comme une à l'heure | « Déclarée le … » (champ de date, vide si inconnue — toute période cochée avant le schéma 21) puis « payée le … » / « à payer avant le … » / « à payer depuis le … » lus sur l'appel de la période. La date ne s'invente jamais |

Le retard lui-même (« deux jours après la limite ») n'est pas encore dit : la
maquette Obligations le montre, il revient au lot 53.

## Lot 56 (14/11) — la chaîne qui publie

Aucun nombre lu ne change : le lot touche la chaîne de construction et
l'outillage de test (vitest 3 → 4), pas le code servi. Les 2 627 tests passent
à l'identique.

## Lot 57 (14/11) — le compte garde la mémoire

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Date et numéro d'enregistrement d'un état précédent | Config › Compte, « États précédents du compte » | — | Heure du **serveur** au remplacement (jamais l'horloge d'un appareil) ; numéro = compteur d'écritures que portait l'état. 20 au plus |

Aucun chiffre du dossier ne change.

## Lot 29 (14/11) — « Enregistrer en brouillon »

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Numéro d'un brouillon | Factures, filtre « Brouillons » ; rédaction | Le numéro suivant, réservé dès la création | « Sans numéro » : il naît à l'émission. Un brouillon numéroté avant le lot garde le sien |
| Numéro de la facture suivante | Rédaction, en-tête et document | Comptait les brouillons numérotés | Lot 41 : la suite du livre, dans sa forme (`prochainNumero`, `numerotation.ts`) ; « Sans numéro » et émission bloquée quand la suite est refusée |

## Lot 46 (14/11) — facture conforme 2026-2027

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| SIREN du client | Document de facture | — (SIRET seul) | Dérivé du SIRET, contrôlé par la clé de Luhn ; absent s'il ne se contrôle pas — et l'émission est alors bloquée |
| Référence de commande | Document de facture, rédaction | — | Celle de la mission (plusieurs missions : toutes), figée sur la recette |

Aucun montant ne change.

## Lot 33 (14/11) — « Reste à sortir » : un seul total

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Reste à sortir, impôt | Argent › enveloppe « Impôt », détail | Lignes × taux complet (CFP comprise), impôt sur le revenu « en plus des lignes » : un autre chiffre que la vignette | Le total de la vignette ; lignes au taux hors CFP ; l'impôt sur le revenu de l'année « dont », compris |
| Reste à sortir, TVA | Détail « TVA » | Appels seuls | + « dont TVA collectée, pas encore déclarée » |
| Reste à sortir, CFP | Détail « CFP » | 0 € (appels seuls) | Estimée mois par mois, comme la vignette |
| Reste à sortir, URSSAF et CFE | Détails | Déjà d'accord | Inchangé, désormais lu de la source |
| Écart entre le total et les lignes | Détail | — | Affiché s'il dépasse un centime (faute de calcul, jamais absorbée) |

## Lot 35 (15/11) — mis de côté pour l'impôt (décision 17)

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Solde du compte (et versable, autonomie, composition, évolution) | Pilote, Argent | Un acompte d'impôt saisi payé était retranché, même prélevé sur le compte personnel avec l'argent d'un virement déjà retranché : deux fois la même somme | Un exercice qui porte un virement « mis de côté pour l'impôt » est réglé depuis le compte personnel : ses échéances d'impôt ne sortent plus du compte pro |
| Provision d'impôt sur le revenu | Pilote, Argent, détail « Impôt » | Réduite des acomptes saisis | Réduite de ce qui a été viré pour l'exercice, quand il y en a ; des acomptes sinon. Jamais des deux |
| « Déjà versé » | Pilote, Rémunération | Rémunérations seules | Inchangé : un virement « impôt » n'en est pas une |
| À mettre de côté pour l'impôt | Pilote, Rémunération | — | La provision d'impôt restante (barème ; rien sous versement libératoire) |

## Lot 58 (15/11) — aucun nombre touché

Lot de sécurité sur la page et la copie publiée de l'ancienne version : aucun
sélecteur, aucun calcul, aucun nombre lu à l'écran ne change.

## Lot 59 (15/11) — aucun nombre touché

Lot de sécurité : aucun sélecteur ni aucun nombre lu à l'écran ne change. Un
relevé dont une ligne porte un montant démesuré écarte cette ligne, et le
compte rendu d'import le dit.

## Lot 51 (en cours, 15/11) — les couleurs des charges

Aucun nombre ne change. Les teintes qui les distinguent, si : impôt, URSSAF,
TVA et CFE prennent celles de la direction visuelle, distinctes pour un
lecteur daltonien (l'URSSAF n'emprunte plus l'ambre « à surveiller », ni la
TVA le bleu générique). Partout où une charge a sa couleur — enveloppes de
Trésorerie, frise et liste de l'échéancier, anneau de composition — et dans
les quatre thèmes. Relu sur capture à 390 px, clair et sombre.

## Lot 31 (16/11) — les brouillons de facture du mois

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Montant du brouillon du mois | Factures, Pilote | Un brouillon par payeur de mission, tous clients confondus | Inchangé en « facture commune » (par défaut) ; en « une par client », un brouillon par client et par payeur, dont la somme égale le brouillon commun (tenu par un essai) |
| Jours d'un client arrêté | Planning, CRA, brouillon | Comptés jusqu'à la fin de la mission | Plus aucun après la date d'arrêt |
| Jours repris de l'ancienne version | Planning, CRA | Tous au premier client, double comptage possible | Jour par jour, à chaque client ; la vérification d'absence de perte compare mois par mois |

## Lot 51, phase 2 (16/11) — des nombres qui changent d'écran

Aucun calcul ne change ; des nombres déménagent, et un s'ajoute.

| Nombre lu | Avant | Après |
|---|---|---|
| CA facturé, encaissé, à encaisser, résultat projeté ; graphe facturé / encaissé ; composition du mois ; dépendance client | Argent › Performance | Activité › Analyse, pour l'année choisie dans l'en-tête de l'onglet (tenu par un essai : l'année choisie, pas celle de l'horloge) |
| « Tu peux te verser », part gardée, capacité de versement par mois | Argent › Performance | Trésorerie |
| Frise de l'échéancier, reste à payer, périodes URSSAF | Argent › Échéancier | Obligations (refaite au lot 53 : frise, liste unique, dossiers) |
| Opérations du relevé, opérations à rapprocher | Achats › Relevé | Trésorerie › Banque : « N opérations au relevé, toutes traitées » ou « · N lignes t’attendent » (« à rapprocher » avant le lot 84), compté à l'affichage |
| Compteurs du rail | Argent, Activité | Factures (factures en retard, TVA à régulariser), Obligations (échéances, périodes à déclarer, livre incomplet), Trésorerie (seuils), Réglages (barème à vérifier) |

## Lot 51, les cinq mots (16/11) — des nombres renommés

Aucun calcul ne change ; un nombre ne porte plus qu'un nom, et un nom ne
désigne plus qu'un nombre.

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Le dû du jour (charges des échéances et des encaissements non déclarés) | Flux du Pilote, mois passés, détail | « Sorties » — ce ne sont pas des sorties, rien n'est encore sorti | « Dû » ; le détail s'intitule « Ce qui est dû » |
| Le dû | Santé, anneau et enveloppes de la Trésorerie | « 2 350 € dus » | « dû 2 350 € » |
| La capacité de versement mensuelle sur un an | Trésorerie, projection | « Tu peux te verser 1 643 € par mois » — un second « tu peux te verser », pour un autre montant | « Versement tenable : 1 643 € par mois » |
| À te verser moins la part gardée | Trésorerie, carte « Tu peux te verser » | Même nom que disponible − réserve ; égal à lui seulement si la part gardée vaut 0 % (cas de la démo) | Inchangé ici ; la part gardée se fond dans la réserve au lot 49 (décision 24), et ce second montant disparaît |

## Lot 53, phase 2 (17/11) — une source pour ce qui est à faire

Les obligations deviennent une source (`obligationsEntre`), et « à traiter »
la lit. Aucun écran n'est redessiné ; des nombres lus changent de sens ou
s'ajoutent. Chacun est tenu par un test nommé, prouvé par mutation.

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Pastille d'Obligations | Rail | Un par sujet, information comprise : quatre périodes à déclarer pesaient 1, une CFE à soixante jours aussi | Une par **obligation à traiter** (étape à faire ou en retard) plus les autres sujets de l'écran (livre incomplet, aucune échéance) ; l'information ne compte plus. Le titre d'Obligations lira la même fonction (`nombreAFaire`) — test d'accord sur la démonstration et le jeu d'essai |
| Sujets « à traiter » | Pilote, rail | Périodes URSSAF, DES en retard, CFE sans avis, 1447-C, facturation électronique | S'ajoutent, quand ils sont à faire : la DES du mois écoulé avant sa limite, la CA3 ou la CA12 d'un redevable, la TVA autoliquidée d'un franchisé (CA3 du mois suivant), la déclaration de revenus (à partir de 2027), l'appel URSSAF ou l'avis de CFE à payer, la pièce à renouveler. Ce que l'application ne savait pas noter avant le 17/11 n'est pas « en retard » |
| Contexte d'une échéance réglementaire | Pilote | « Dans N jours » toujours | Rien quand le jour n'est pas connu (CA3 sans nom : « Indique ton nom… ») |
| Limite d'une déclaration | Pilote | « avant le 1 juin » | « avant le 1ᵉʳ juin » |
| Nombre de déclarations conservées | Réglages › Données | « N périodes déclarées », DES déposées comprises | « N déclarations » |
| DES en retard | Pilote, panneau DES | Pilote : fenêtre en jours depuis la limite | Les vingt-quatre mois qui précèdent le mois courant, comme le panneau : la même amende des deux côtés |

**Pas encore à l'écran** (phase 3) : l'avance sur la limite, les cases 5TE /
5HQ, les états des pièces, le calendrier `.ics` — calculés et testés, sans
lecteur visible. *Tous à l'écran depuis la phase 3, ci-dessous.*

## Lot 53, phase 3 (20/11) — l'écran Obligations

L'écran est refait d'après les deux maquettes validées. « Échéances reçues »
et « Périodes URSSAF » partent ; chacun de leurs nombres se lit ailleurs, et
le dit ci-dessous. Chaque ligne est tenue par un test nommé ; celles marquées
† ont été éprouvées par mutation.

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Titre « N choses à faire d'ici … » † | Obligations, en-tête | « Tes obligations », sans nombre | `nombreAFaire` — la fonction de la pastille du rail, test d'accord rendu côte à côte ; daté par la limite la plus lointaine de ce qui est à faire (« fin juillet » au dernier jour du mois), un retard à la place de la date, « Rien à faire avant le … » au jour où la prochaine chose **s'ouvre** (son ouverture ; la limite d'un prélèvement, qui se pointe le lendemain) — daté par la limite, il disait « avant le 31 juillet » la veille du jour où il comptait une chose à faire |
| Années du segment | Obligations, en-tête | Années des faits (`anneesDisponibles`, celles d'Argent) | Années qui portent une obligation jusqu'à l'année courante, l'année courante, l'année de la prochaine obligation à venir, l'année affichée |
| Signe d'un mois sur la frise † | Obligations › L'année | Un jalon par échéance saisie, nom, date et montant écrits dessous | Un signe par nature et par mois ; « déclarée, à payer » était ◇ — elle est ◐ « en cours » depuis le 29/11 (voir plus bas) ; un prélèvement non pointé ◇ (à pointer), jamais ▲ ; ◌ non suivi (pointillé gris) pour une limite passée avant le 17/11 seulement, nommé par la légende quand il y est |
| Montant d'une ligne † (fusion) | Obligations › À faire et à venir | Deux cartes : l'appel saisi d'un côté, la période de l'autre | Une ligne par obligation, prévue et saisie réunies (une CFE et son avis : une ligne) ; « ≈ » quand estimé, « — » quand rien n'est dit ou qu'un taux manque |
| « Déclarable le 1ᵉʳ juillet » | Obligations, pastille | « Période en cours, pas encore déclarable » | L'ouverture de l'étape, dans le mois qui vient ; « À venir » au-delà |
| Avance d'une déclaration † | Obligations, faites dépliées et dossier | Absente | « déclarée le 28 avril, deux jours avant la limite », contre la limite reportée ; rien quand la date manque |
| Reste à payer, prochaine limite | Obligations, liste repliée | « Échéances reçues » repliée : appels non payés, prochaine date | `duSaisi` (au centime le volet des appels) et la prochaine limite de la liste — depuis le 29/11, la plus proche de ce qui attend, un prélèvement en cours excepté (voir plus bas) |
| Recettes à déclarer, cotisations, VL, CFP | Dossier URSSAF | Montant total seul (« À payer … ») | Ligne par ligne, taux effectif, « avec l'ACRE » ; `ventilationDeclaration`, dont `montantDeclaration` est le total ; « taux manquant » plutôt qu'un montant |
| TVA collectée, déductible, autoliquidée, à payer | Dossier TVA (CA3, CA12) | Registre de TVA seulement, par trimestre | Sur la période de la déclaration ; « date calculée » et sa règle sur une CA3 |
| Cases 5TE / 5HQ et leur montant | Dossier déclaration de revenus | Absentes | Montant brut (hors taxes pour un redevable), rien de déduit |
| État d'une pièce † | Obligations › Pièces à fournir | Absent | Vigilance « obtenue le … » et à jour six mois (provisoire dite), RC pro « valable jusqu'au … », SIRENE « téléchargé le … » et « Pas de validité » — jamais « à jour » ; une pièce absente est « à obtenir », pas en retard |
| Calendrier `.ics` | Obligations, « Ajouter au calendrier » | Absent | Téléchargé au clic ; « un fichier à importer dans ton agenda ; sans serveur, il ne se met pas à jour seul » dit avant et après |

**Retiré, avec sa raison** : le repère « auj. » en pastille de l'ancienne
frise — la maquette met le mois courant en bande ; le nom, la date et le
montant écrits sous chaque jalon — la liste juste en dessous les porte, et
la frise ne pose plus qu'un signe par mois.

## Lot 34-bis (21/11) — la caisse de retraite, le plafond du versement libératoire, l'histoire de l'option

Aucun écran n'est redessiné. Des nombres changent de source, un s'ajoute.
Chaque ligne est tenue par un test nommé ; celles marquées † ont été
éprouvées par mutation.

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Taux de cotisations † | Réglages › Paramètres fiscaux (« Barèmes en vigueur », taux plein et avec l'ACRE) ; derrière lui le dû du Pilote et de la Trésorerie, les charges d'Activité, le dossier URSSAF | Celui de la SSI pour tous : 25,6 % en 2026 | Celui de la caisse (`periodesUrssafEffectives` ← `baremeDeLaCaisse`) : Cipav 23,2 % en BNC (21,2 % jusqu'au 30/06/2024 ; 11,6 % sous ACRE à 50 %), SSI sinon — et toujours en BIC |
| Table des cotisations par période | Réglages › Paramètres fiscaux | Celle de la SSI | Celle de la caisse ; « Ta caisse de retraite est la Cipav : la colonne BNC porte son barème » pour un affilié Cipav |
| Plafond de revenu fiscal de référence du versement libératoire † | Simulateurs, sous le comparatif | Absent : « un nombre officiel que l'application ne porte pas » | Limite haute de la deuxième tranche du barème des revenus Y−2, fois les parts du comparatif, arrondie à l'euro inférieur : 29 315 € pour 2026, 29 579 € pour 2027 ; Y l'année suivante, ou celle du début dans les trois mois qui suivent la création ; refus motivé, sans montant, quand le barème manque |
| Cases 5TE / 5HQ † | Dossier de la déclaration de revenus | L'option du jour pour toutes les années : quittée en 2026, elle faisait déclarer 2025 en 5HQ | L'option du mois d'encaissement (`vlAu`) |
| Solde estimé de l'impôt de l'année précédente † ; provision d'impôt de l'année † | Pilote, Trésorerie, composition, détail de la dette, Obligations | Nuls ou au barème selon l'option du jour : quittée en janvier, elle inventait un solde 2025 que le versement libératoire avait payé | Par année : sous l'option toute l'année, rien ; année partagée, l'assiette hors option (la case 5HQ) |
| Versement libératoire au dû † | Pilote, Trésorerie, détail de la dette | Au taux du mois courant pour tout l'encaissé non déclaré : un décembre encore à déclarer perdait ses 2,2 % au 1er janvier | Au taux du mois d'encaissement (`tauxImpotAu`) |
| Versement libératoire d'une déclaration URSSAF † | Dossier URSSAF | Option du jour | Option du dernier mois de la période : le quatrième trimestre 2025, déclaré en janvier 2026 après avoir quitté l'option, garde ses 2,2 % |
| « VL » au pied du rail † ; « avant impôt » du tarif journalier ; aide « Tu as opté » | Rail, Activité › Analyse, Réglages › Paramètres fiscaux | Le booléen : une option prise en novembre pour janvier s'affichait en novembre | L'option du mois ; Réglages › Profil dit « À partir du 1ᵉʳ janvier … » tant qu'un changement n'a pas pris effet |

## Lot 48 (21/11) — le carnet de commandes, Activité › Missions

L'onglet Missions est refait d'après la maquette `direction/activite.html`.
L'ancienne liste portait, par mission, le facturé, l'encaissé et le reste ; ils
y sont encore, et sept nombres s'y ajoutent. Les jours viennent tous du
planning (`planningsDuMois`, la source du CRA et de la facture du mois) ; les
règles, de `calculs/carnetDeCommandes`. Chaque ligne est tenue par un test
nommé ; celles marquées † ont été éprouvées par mutation.

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Titre « Couvert jusqu'au … » † | Activité › Missions, en-tête | « Ton plan de charge » (le titre du planning) | La plus tardive des échéances des missions signées (`finDeVisibilite`) ; « Couvert, sans fin fixée. » dès qu'une signée n'a pas de fin ; « Rien de signé. » sans signée à venir — un prospect n'y entre jamais |
| Carnet signé, en jours et en euros † | Tuile « Carnet signé » | Absent | Σ reste à produire des missions signées : volume commandé − jours faits, ou jours planifiés jusqu'à l'échéance ; euros = jours × TJM de la mission. Une signée sans fin ni volume est NOMMÉE (« hors …, sans fin fixée »), jamais comptée pour zéro ; tout sans fin : « Sans fin ». Prospect jamais compté |
| Tendance du carnet | Tuile « Carnet signé », courbe | Absente | Les jours signés des douze mois à venir (la rangée de la frise), courbe monotone qui ne dépasse jamais ses points |
| Fin de visibilité, « Dans N jours, plus rien n'est signé », « ◇ À préparer » † | Tuile « Fin de visibilité » | Absente | La même échéance que le titre ; « sauf reconduction » quand la mission qui la porte se reconduit ; la pastille quand elle est dans son préavis sans reconduction |
| Occupation du mois, « x jours sur y ouvrés, z jours de congé retirés » † | Tuile « Occupation de <mois> » | Planning › en-tête (« % occupé ») et « Le mois en chiffres » | Même source (`moisEnChiffres`) : le même nombre aux trois endroits ; « équivalent-jours » quand il est déduit des factures ; la rangée des jours signés du mois courant dit le même nombre de jours (test d'accord) |
| Tendance de l'occupation | Tuile « Occupation », courbe | Absente | L'occupation des douze derniers mois ; un mois sans jour ouvrable n'a pas de point |
| Barres des missions sur douze mois | « Les douze mois à venir » | Absentes | Une ligne par signée ou prospect, de son début (ou du mois courant) à son échéance, rond au bout ; pas de rond sans fin ; prospect en pointillé « non compté » ; bande du mois courant, trait « aujourd'hui » |
| Jours signés par mois † | « Les douze mois à venir », rangée du bas | Absents | Jours du planning des missions au planning (signées, et terminées dans le mois : ceux de l'occupation), mois courant entier ; « 0 » tant qu'une signée ou un prospect court, « — » au-delà. Dits en texte dans la phrase de la frise (`aria-label`) |
| Fin annoncée, reconduction † | Bandeau sous la frise | Absente | « ◇ X se termine dans N jours », au préavis (60 jours par défaut, ou celui de la mission) ; « ◇ X se reconduit le … sauf dénonciation » |
| Jours faits / commandés et barre † | Toutes les missions, « Jours faits » | Absents | Jours retenus au planning jusqu'à aujourd'hui inclus (les mêmes que le CRA d'un mois clos, test d'accord) ; « / commandés » et la barre quand un volume est dit, ambre au-delà ; « — / 25 » pour un prospect |
| Facturé, encaissé, reste | Toutes les missions | Ligne de la liste : facturé, « Encaissé … · Reste … », « Chiffre du client, partagé avec N autre(s) » | Inchangés (`lignesDeMission`) : colonnes Facturé et Encaissé, « reste … » sous l'encaissé d'une mission non terminée, « partagé avec N autre(s) » sous le facturé |
| Tarif | Toutes les missions | « 520 € / jour », « TJM non renseigné » | Colonne Tarif ; « TJM non renseigné » quand il manque |
| État d'une mission † | Toutes les missions, « État » | Le statut seul (« En cours ») | Dérivé (`etatDeLaMission`) : ● En cours ; ◇ Fin dans N jours ; ◇ Reconduite le … ; ◇ Finie le …, à clore ; ◇ … € à facturer (travail achevé — volume atteint ou échéance passée — moins le facturé) ; ○ Prospect, N % ; ● Terminée, soldée / … € à encaisser / Terminée ; × Perdue |
| Nombres des filtres | Toutes les missions | Absents (le compte de l'onglet seul) | Toutes / En cours / Prospects / Terminées (perdues comprises) |
| Fin d'une mission annoncée † | « À faire » (Pilote), pastille du rail sous Activité | Absente | Un sujet « à faire » par mission signée dans son préavis, sans reconduction : « X se termine dans N jours », « Préparer la suite » → la mission |

**Retiré, avec sa raison** : le titre « Ton plan de charge » sur l'onglet
Missions — il décrivait le planning ; le montant de chaque ligne aligné à
droite du nom — devenu la colonne Facturé.

**Reste** : le facturé d'une mission ne compte que les factures émises dans
sa fenêtre de dates. Une facture émise après la fin (l'audit ponctuel du jeu
d'essai, fini le 8 mai, facturé le 12) n'est rattachée à aucune mission —
défaut antérieur au lot, signalé, non corrigé ici (`lignesDeMission`).
**→ Corrigé au lot 50, phase A** (voir plus bas) : la période facturée
rattache la facture du 12 mai à l'audit.

## Lot 49 (21/11) — la Trésorerie à douze mois

L'écran est refait d'après `direction/tresorerie.html`. Il portait quatre
tuiles, un anneau, des enveloppes, trois jauges en barre, un graphe combiné sur
l'année et une carte de projection ; chacun de leurs nombres est ci-dessous —
dans la maquette, placé sans maquette (†† : à montrer au propriétaire), ou lu
ailleurs. Chaque ligne est tenue par un test nommé ; celles marquées † ont été
éprouvées par mutation. Les calculs : `selecteurs.tresorerie`, `selecteurs.sorties`,
`etatProjection` étendu, `calculs/seuilsPipeline`, `calculs/sortiesDeCharges`.

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Solde du compte, sa provenance | Cascade, ligne 1 ; indication en tête (« relevé du 4 juin », « solde saisi le … », « date-le dans Réglages ») | Tuile « Solde du compte », note dessous | Même nombre (`etatPilote`), même provenance ; la formule s'ouvre au clic sur le libellé |
| Dû | Cascade, ligne 2 ; total de « Ce qui est dû » | Anneau, total des enveloppes, résumé replié | Même nombre, deux fois sur l'écran comme dans la maquette |
| Disponible | Cascade, ligne 3 | Tuile, centre de l'anneau | Même nombre ; négatif en rouge, jamais borné, et la phrase « ton disponible est négatif : le dû dépasse le solde de … » |
| Réserve | Cascade, ligne 4 | Part de l'anneau, vignette « Réserve » (constituée / réglée) | Constituée seulement (« constituée sur 2 470 € » quand le disponible ne la couvre pas) |
| À te verser † | Cascade, ligne 5 | Part de l'anneau ; carte « Tu peux te verser » = à te verser × (1 − part gardée) | **Un seul « à te verser »** (décision 24) : disponible − réserve. La part gardée est retirée du schéma (28) ; le bandeau la dit une fois |
| Déjà versé ce mois | Pied de la cascade | Absent de la Trésorerie (versé dans la capacité seulement) | « Déjà versé en juin : 0 € », lu au relevé ; « à lire sur ton relevé » sans relevé — inconnu, pas nul |
| Autonomie | Pied de la cascade | Tuile « Autonomie 3,3 mois » | « Ton besoin est de 2 300 € par mois — de quoi tenir 3,3 mois. » ; besoin à zéro : ni besoin ni autonomie |
| À encaisser (6 010 €, 3 factures) | **Quitte la Trésorerie** | Tuile | Lu sur Factures (« Reste à rentrer », même `encoursDe`), au Pilote (flux du mois, « en attente ») et dans Activité › Analyse ; ici, les factures attendues sont dans les entrées de chaque mois (« 4 810 € de factures à échéance ») |
| Couverture du dû | Pastille de « Ce qui est dû » | Étiquette d'en-tête « Dû · 100 % couvert » | « ● Tout est couvert », ou « ▲ N € non couverts » (le montant, plus un pourcentage) |
| Dû par charge, sa base et sa date † | « Ce qui est dû », quatre lignes | Vignettes par nature (couvert / dû, « éch. … ») ; la CFP à part | URSSAF et formation (URSSAF + CFP, qui partent ensemble), impôt, TVA, CFE — même à zéro ; « Sur tes encaissements depuis avril · à payer le 31 juillet », « Versement libératoire, payé avec l'URSSAF », « Sur un achat hors de France · 30 juin » (la CA3 du mois suivant, décision 25), « Avis en novembre · rien à garder avant » ; dates lues sur le dû posé à ses échéances |
| Volets du dû, couvert par enveloppe, détail mois par mois, note d'impôt, impôt mois par mois | Détail d'une ligne (au clic) | Carte « Enveloppes du dû » dépliée | Le même contenu, dans le volet de la ligne : les deux volets, « Couvert par le solde : … sur … » et la règle « la plus proche servie d'abord », la note d'impôt et ses réserves, le détail (`PanneauDetailDette`) |
| Versement tenable, mois qui limite | Titre de la carte de la courbe | Phrase de la carte de projection, repliée | « Tu peux te verser 1 896 € par mois jusqu'en mai 2027 » ; « Rien à te verser chaque mois pour l'instant » à zéro |
| Disponible, trois mois constatés † | Courbe, trait plein | Graphe combiné : le SOLDE réel des mois clos de l'année | Le disponible de chaque fin de mois, recalculé depuis les faits de ce soir-là (`faitsAu`) — jamais stocké ; rien avant le solde de départ |
| Disponible prévu, versement déduit † | Courbe, pointillé | Disponible « hypothèse » sans versement, jusqu'en décembre | Douze mois glissants (mois courant + 11), versement tenable pris chaque mois ; « aujourd'hui » à son jour |
| Point bas † | Annotation de la courbe | Absent | « point bas · 2 471 € en mai » : le mois le plus bas, versement déduit (`pointBas`) |
| Pic | Annotation de la courbe | Absent (valeurs écrites au-dessus de chaque mois) | « fin août, prévu · 20 435 € » ; le reste à l'infobulle (survol, doigt, clavier) |
| Solde prévu, dû prévu par mois † | Infobulle ; « Voir en tableau » | Absents | Le dû quitte le compte à sa date (URSSAF à la limite de sa déclaration, TVA à sa CA3, impôt à ses prélèvements, CFE avec son avis) ; solde − dû = disponible chaque mois (test) |
| Dans un an : sans rien te verser / en t'étant versé / versé cumulé | « Voir en tableau » | Carte de projection | Inchangé (même dernier mois) |
| Taux de charges, dépenses courantes moyennes, sources du prévu | « Voir en tableau », légende | Trois hypothèses de la projection | « Charges retenues sur chaque encaissement : 15 % » devient « Le dû grandit de 15 % de chaque encaissement — le disponible le retire ce jour-là — et quitte le compte à l'échéance de sa déclaration » : l'ancienne phrase ne disait plus quand il sort ; dépenses : inchangé |
| Entrées et sorties d'un mois † | « Ce qui entre et ce qui sort » (douze mois prévus) ; vue Année (constatés et prévus) | Barres du graphe combiné, net sous chaque mois | Entrées attendues (factures émises, planning signé) vers le haut ; sorties le jour où elles quittent le compte vers le bas ; le mois choisi en relief avec ses deux valeurs ; sa phrase (« Juillet — 4 810 € de factures à échéance et 6 840 € du planning signé. Il sort 1 896 € pour toi, 2 152 € d'URSSAF le 31 et 100 € de dépenses ») ; « Le détail de juillet » en tableau, net du mois compris |
| Solde de fin de mois d'un mois clos | Vue Année, infobulle et tableau | Courbe du graphe combiné | Inchangé (`soldeAuDernierJourDe`) — relu au mois constaté |
| Capacité de versement par mois, versé dans la barre | Vue Année †† | Carte sous la Trésorerie | Même calcul (`capaciteParMois`, année relue en paramètre) ; le versé à l'intérieur de la barre, futur hachuré, abstention dite |
| Plafond, franchise, seuil majoré : réalisé / seuil, reste | « Tes seuils de l'année » †† | Trois jauges en barre, repliées | Trois anneaux de la planche, « 22 720 € sur 37 500 € », « Il reste 14 780 € avant le seuil » |
| Franchissement par le pipeline † | « Tes seuils de l'année » †† | Absent | « Par ce qui est émis et signé : franchi en août 2026 » — factures à leur échéance, planning au délai du client, aucun prospect (`franchissementParLePipeline`) |
| Franchissement au rythme, projection annuelle, abstention | « Tes seuils de l'année » | Sous chaque jauge | Inchangés (`franchissementPrevu`, `projectionAnnuelle`) |
| Jours facturables avant le seuil † | « Tes seuils de l'année », pastille †† | Absent | « ◇ encore 29 jours facturables » : (seuil − encaissé) / tarif moyen des missions signées de l'année, à l'inférieur ; refusé avec motif sans tarif |
| Repère « N % de l'année écoulée » | En-tête de « Tes seuils de l'année » | Sur chaque jauge | Une fois, en tête |
| Redevabilité de TVA (année précédente, perte de franchise) | Sous les anneaux | Sous les jauges | Inchangée |

**Retiré, avec sa raison** : l'anneau du solde et sa phrase (la cascade dit la
même chose, enchaînée) ; les quatre tuiles (leurs nombres sont dans la cascade,
sauf « À encaisser », lu sur Factures et au Pilote) ; le graphe combiné de
l'année (ses deux graphes le remplacent, alignés, et la vue Année relit le
passé) ; le résumé replié de chaque carte (les cartes ne se replient plus) ; la
part gardée (décision 24).

**Reste** : sous le versement libératoire, l'impôt des encaissements à venir
part avec l'URSSAF ; au barème, l'impôt de l'année prochaine sur ces
encaissements n'entre pas dans la projection (le taux ne porte que la
formation) — antérieur au lot, inchangé. Les entrées prévues sont hors taxes,
comme le pipeline l'a toujours été : pour un redevable de la TVA, l'entrée réelle
est plus haute d'autant — antérieur, signalé.
**→ Corrigés tous deux au lot 50, phase A** (ci-dessous).

## Lot 50, phase A (21/11) — trois justesses, avant l'écran Analyse

Trois nombres faux avant d'être laids, venus des lots 48 et 49. Aucun écran
redessiné. La démonstration (versement libératoire, franchise, factures émises
pendant leurs missions) garde tous ses nombres — les tests qui les tiennent
sont inchangés ; c'est le jeu d'essai (au barème, redevable depuis juin, un
audit facturé après sa fin) qui bouge. Chaque ligne est tenue par un test
nommé, toutes éprouvées par mutation (code inversé, test qui tombe : compte
rendu du lot).

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Facturé, encaissé, reste, état d'une mission † | Activité › Missions (tableau), carnet de commandes | Factures émises entre le début et la fin de la mission : l'audit du jeu d'essai (fini le 8 mai, facturé le 12) — 0 €, « Terminée » | Une seule règle, `rattacherFactures` : la référence de commande de la facture quand une mission la porte ; un avoir suit la facture qu'il annule ; sinon la **période facturée** — depuis la facture précédente au même client jusqu'à l'émission —, aux missions signées qui la touchent. L'audit : **2 400 € facturés, 2 400 € encaissés, « Terminée, soldée »** ; l'atelier de formation, son avoir et l'atelier de suivi, hors mission, ne lui reviennent pas |
| « partagé avec N autre(s) » † | Activité › Missions, sous le facturé | Deux missions actives en même temps | Deux missions dans la même période facturée : simultanées, ou la dernière facture de l'une partie après le début de l'autre (la fenêtre la donnait à la seconde seule, sans le dire) |
| Réalisé d'un mois, par mission † | Activité › Analyse, composition d'un mois | Copie de la fenêtre de dates (`dansLaFenetre`), qui ne voyait ni la facture d'après la fin, ni les payeurs des plages | La même règle que le facturé de la mission — la copie a disparu |
| Disponible prévu, versement tenable, point bas † | Trésorerie, courbe et titre | Au barème, le taux de charges ne portait que la formation : l'impôt des encaissements à venir n'entrait nulle part | Le disponible retire, mois par mois, l'impôt que la provision chiffre déjà pour l'année (`resteSurEncaissementsAVenir`, réparti au prorata) ; l'année suivante, au taux moyen de l'impôt de l'année. Jeu d'essai au 15 décembre : **4 551 → 3 770 € par mois**, toujours jusqu'en novembre 2027 (point bas 8 007 → 8 005 €) |
| Impôt sorti du solde prévu † | Trésorerie, sorties d'un mois | Le reste de l'impôt de l'année seul, daté sur son propre calendrier | Le solde de l'année entier (reste + à venir) posé à ses prélèvements de l'automne suivant ; la part due aujourd'hui et la part à venir suivent un calendrier (au-delà de 300 €, quatre prélèvements) |
| Solde prévu d'un redevable † | Trésorerie, courbe (infobulle), tableau | Entrées hors taxes : la TVA sortait à sa déclaration sans être entrée | La TVA entre avec l'encaissement (celle de la facture émise ; le taux normal du barème pour le planning, rien pour un client établi hors de France) et sort à la déclaration qui couvre son mois — CA3 du mois ou du trimestre, CA12 de l'année (régime simplifié : acomptes sans montant, toute la TVA posée à la CA12). Le disponible ne la voit jamais. Jeu d'essai, fin décembre : **32 345 → 34 566 €** |
| Entrées d'un mois † | Trésorerie, « Ce qui entre et ce qui sort », phrase et tableau | Hors taxes, prévues comme constatées | TVA comprise — ce qui entre sur le compte, comme le solde dérivé la compte : jeu d'essai, janvier « 2 160 € de factures à échéance et 8 928 € du planning signé » (1 800 et 7 440 hors taxes) ; « Net du mois » juste chez un redevable |
| Hypothèses de la projection † | Trésorerie, « Voir en tableau » | « Le dû grandit de N % de chaque encaissement » seulement | La même phrase, plus — quand ils existent — l'impôt sur le revenu des douze mois (« lu sur ta provision d'impôt : il part avec le solde de son année, à l'automne suivant ») et la TVA encaissée (« quitte le compte à la déclaration qui la reverse ») ; rien de plus sur la démonstration |

**Reste** : le franchissement du seuil de TVA *prévu* par le pipeline
(« franchi en août 2026 » sur la démonstration) ne fait pas encore porter de
TVA aux encaissements qui le suivent — la projection ne lit la redevabilité que
sur les faits (`regimeTvaAu`). Les acomptes de prélèvement à la source de
l'année suivante, s'ils sont saisis d'avance, s'ajoutent à l'impôt né des
encaissements de cette année-là (erreur dans le sens prudent).

## Lot 50, phase B (21/11) — sept indicateurs calculés, pas encore affichés

Calculés et testés (`selecteurs.analyse`), sur la démonstration et le jeu
d'essai ; **aucun n'est encore à l'écran** — l'écran Analyse attend la
validation de sa maquette (`direction/analyse.html`). La colonne « Actuelle »
du §3 ne les compte donc pas : un calcul sans écran n'est pas un indicateur
livré (la leçon de V9). **29/11 : à l'écran, et refaits au taux légal de
chaque mois — voir la section « Lot 50, PR 2 » ci-dessous ; les nombres de ce
tableau-ci (5 018 €, 134 €, 250 jours) sont ceux du taux lissé, remplacés.**

| Indicateur | Formule retenue | Démonstration, 10/06/2026 | Jeu d'essai, 15/12/2026 |
|---|---|---|---|
| Net de poche de l'année | Encaissé HT − cotisations − formation − impôt − CFE − dépenses ; impôt `null` (« avant impôt ») quand il ne se calcule pas | 18 077 € (22 720 − 2 908 − 45 − 500 − 0 − 1 190) | 44 324 € |
| Mois lissé, et sa tendance | Net des douze derniers mois entiers ÷ mois d'activité comptés ; net de chacun | 2 500 € par mois, sur huit mois | 3 961 € par mois, sur douze |
| Taux de prélèvement | (Cotisations + formation + impôt + CFE) ÷ encaissé | 15 % | 37 % (au barème, foyer à deux parts) |
| Jours nécessaires par mois | (Besoin + dépenses du mois) ÷ (tarif des contrats × (1 − taux)) | 5,6 jours (2 300 € à 502 €) | 10 jours |
| Tarif plancher | (Besoin + dépenses) annuels ÷ (jours de l'occupation × (1 − taux)) ; refusé sous trois mois | 134 € (250 jours) | 238 € |
| Objectif en net | (Objectif × (1 − taux) − dépenses annuelles) ÷ 12 | 72 000 € → 5 018 € par mois | 80 000 € → 4 157 € |
| Encours par ancienneté | Non échues, 1–30, 31–60, au-delà ; somme = reste à encaisser | 4 810 € (2) · 1 200 € (1) · 0 · 0 | 9 000 € non échus |
| Comparaison avec l'an passé | Même période, encaissé et jours au planning ; refusée sous douze mois | Refusée : « viendra en octobre 2026 » | 72 480 € et 197 jours, contre 23 760 € et 134 |

Deux écarts à la formule de `AUDIT-PRODUIT-ET-INTERFACE.md` §5, dits ici :
les **dépenses** entrent dans les jours nécessaires (sans elles, le net du
mois tombait sous le besoin de leur montant) et l'objectif inverse se calcule
`(net + dépenses) ÷ (1 − taux)` et non `net ÷ (1 − taux) + dépenses` (les
dépenses se paient sur un chiffre d'affaires déjà prélevé). Le **tarif** est
celui des contrats sur les journées du planning, pas le « tarif effectif » :
voir la note qui suit.

**Rencontré, non corrigé (hors lot)** : le « tarif effectif » de « Ce qu'une
journée te rapporte » divise ce qui est déjà facturé par les journées du
planning de **toute** l'année, à venir comprises — la démonstration lit
400 € « effectifs » et « 102 € perdus par journée » au 10 juin, quand rien
n'est perdu : juin et juillet ne sont simplement pas encore facturés.

## 22/11 — Réglages › Compte & synchronisation, le parcours de première connexion

Aucun graphe. Ce que l'écran donne à lire, et d'où il le tient : rien n'est
stocké, tout se relit ou se dérive à l'ouverture.

| Nombre ou état lu | Où | Avant | Après |
|---|---|---|---|
| Heure du dernier envoi | Carte « Sauvegardé » | « Compte enregistré le » + date courte | « Dernier envoi à **9 h 41** » (le jour même) ou « le 21/11 à 18 h 05 » : l'horloge de l'appareil qui a écrit (`maj_le`), indicative — elle n'arbitre jamais rien. **Lot 42** : sur un appareil synchronisé, remplacée par l'heure de la dernière synchronisation (section suivante) |
| État de la synchronisation | Pastille de la carte | — | « à jour », « à envoyer », « à recevoir », « diffère », « vide », « état inconnu », « illisible ici » — dérivé des faits des deux côtés (`selecteurs.synchro`, comparaison canonique : `jsonb` range les clés autrement). « À envoyer » et « à recevoir » seulement quand un côté est vide ; la démonstration ne compte pas comme des données |
| Ce que contient l'appareil | Carte « Sauvegardé » | « Cet appareil : N recette(s), M dépense(s) » | Inchangé |
| Lignes lisibles sans connexion | Santé du projet | Par table, dans le bloc « Règles d'accès » | Le total des tables exposées dans le constat (« 3 ligne(s) se lisent sans connexion »), et par table sous « Le détail, table par table » — compté par le serveur (`Content-Range`), jamais lu ; un total absent reste « non vérifié », jamais 0 |
| Heure de la vérification | Santé ; étape 5 | « vérifié le 22/11/2026 10:00 » | « règles d'accès vérifiées à 9 h 40 » ; « vérifié à … — FREEL relit ce réglage » |
| Projet joignable, clé acceptée, base, règles, inscriptions | Étape 3 ; santé | — | Un constat par maillon (✓, ✗ avec le geste, ? non vérifié, · en attente) ; lus sur des codes HTTP et des booléens (`disable_signup`), jamais sur un texte du serveur |

## 22/11 — Lot 42 : la synchronisation automatique

Avancé à la demande du propriétaire. Aucun graphe ; une heure, et des états,
que la barre du haut montre sur tous les écrans.

| Nombre ou état lu | Où | Avant | Après |
|---|---|---|---|
| Heure de la dernière synchronisation | Pastille de la barre du haut (bureau ; nom accessible au téléphone) ; carte « Sauvegardé » | Aucune : la pastille disait « Compte relié », faute d'heure conservée | « Synchronisé à 9 h 41 », « Synchronisé hier », « Synchronisé le 20/11 » ; « Dernière synchronisation à **9 h 41** ». L'horloge de CET appareil au moment où il s'est mis d'accord avec le compte (envoi accepté, compte adopté, égalité constatée) — retenue par l'appareil (`freel.synchro.appareil.v1`), jamais dans les faits ni sur le serveur ; affichée, elle n'arbitre rien (c'est le compteur de version qui tranche). La veille se dit « hier » : une heure seule se lirait « ce matin » |
| Heure du dernier envoi | Carte « Sauvegardé » | « Dernier envoi à … » (`maj_le` du compte) | Remplacée, sur un appareil synchronisé, par l'heure ci-dessus : l'heure d'un autre appareil dit quand LUI a envoyé, pas quand celui-ci s'est mis d'accord. Un appareil jamais synchronisé la garde |
| État de la synchronisation automatique | Pastille du haut ; pastille de la carte | « à jour / à envoyer / à recevoir / diffère » de la seule première liaison | Publié par le moteur (une source, `infra/synchro.etat`) : à jour, envoi…, hors ligne (avec ou sans changements à envoyer), à choisir, mise à jour en attente (formulaire ouvert), reconnecte-toi, mets FREEL à jour, à vérifier, démonstration, en échec. Ne s'invente pas : tant que le moteur n'a rien dit, la pastille donne l'heure de la dernière synchronisation, qui reste vraie |
| Dates de « À choisir » | Carte « À choisir » | — | « Cet appareil a été modifié à … » : la dernière modification vue ici depuis la synchronisation (horloge de l'appareil) — ou « depuis la dernière synchronisation » si elle n'a pas été vue ; « le compte à … » : `maj_le` de l'état distant. Elles disent QUAND, pas qui a raison |
| Contenu des deux côtés | Carte « À choisir » | — | « N recette(s), M dépense(s), K client(s) » ici et sur le compte, comptés sur les faits — ceux du compte après la validation du schéma |

## 27/11 — Le compte rendu d'activité en PDF

Aucun nombre ajouté ni retiré : le PDF porte ceux de V24 — jours par semaine,
par client, ventilés télétravail / sur site, « dont … sans lieu », totaux par
client, grand total —, déjà formatés par `modeleDuCra`, le module que
l'aperçu lit aussi. Un second formatage (« 4.5 j » d'un côté, « 4,5 j » de
l'autre) n'est plus possible : un test compare le texte de l'aperçu et celui
du PDF, dans le même ordre.

| Nombre | Où il se lit | Avant | Maintenant |
|---|---|---|---|
| Jours de la semaine, du client, du mois (V24) | Aperçu du CRA, fichier téléchargé | Aperçu et fichier HTML (le même nœud sérialisé) | Aperçu et PDF, depuis le même modèle ; « 1 / 2 » en pied du PDF, qui n'est pas un nombre de l'activité |

## 27/11 — Les factures émises dans un autre logiciel (demandé le 22/11)

Le propriétaire émet dans Tiime ; FREEL suit. Quatre nombres naissent, un
change de source, aucun n'est retiré. En mode FREEL, l'écran est celui
d'avant, à une exception : une facture annulée par un avoir ne couvre plus son
mois (voir le brouillon du mois ci-dessous).

| Nombre | Où il se lit | Avant | Maintenant |
|---|---|---|---|
| Montant HT et jours d'un mois à enregistrer † | Factures, « À enregistrer : juin 2026 » (mode externe) | Absent : le brouillon du mois proposait « Émettre » ou « Rédiger », et chiffrait un écart facture / planning | Le brouillon du mois, tel quel (`brouillonsDeFacture`, la source du CRA) : « 10,5 j au planning », « 5 460 € HT ». **Aucun écart** : la facture reprend le planning (22/11) |
| Mois en attente, un par payeur † | Factures, « Les mois en attente » ; « Mars et mai 2026 : travaillés, et aucune facture enregistrée » | Absent | `moisAEnregistrer` : les douze derniers mois, et le mois en cours quand le payeur n'y a plus de journée à venir. Un mois sort dès qu'une facture le **couvre** (`moisFactureDe` : le mois dit, sinon celui d'émission). Une facture d'avant sans mois dit se rattache d'un geste |
| Sujets « Enregistrer la facture de mars 2026 » † | « À faire » (Pilote), pastille de Factures | Absent | Un sujet par mois, à faire (jamais en retard : la facture est peut-être émise, c'est FREEL qui ne la connaît pas) ; « Atelier Novak · 2 880 € HT d'après le planning ». La même fonction que l'écran (`moisAEnregistrer`), regroupée par mois. Muet en mode FREEL |
| TVA et TTC d'une facture à enregistrer † | Volet « Enregistrer une facture émise » | Absent | Selon le régime : rien en franchise ni en autoliquidation (dit en une phrase), sinon le taux choisi et « 576 € de TVA, 3 456 € TTC » |
| Échéance proposée † | Même volet | Absent | `echeanceDe` sur le délai du client (« Calculée : 45 jours fin de mois »), corrigeable — la facture de Tiime fait foi |
| Mois couvert par une facture (« déjà émise ») | Brouillon du mois (mode FREEL) | Le mois d'émission ; une facture annulée par un avoir comptait encore | Le mois dit s'il y en a un, sinon celui d'émission — la même règle que les mois en attente ; une facture annulée ne couvre plus rien, le mois redevient à facturer |
| Date d'envoi | Ligne d'une facture, « envoyée le … » | Toujours le jour du clic | La date choisie (aujourd'hui proposé), corrigeable tant que la facture attend son règlement |

**Non-régression vérifiée** : « Reste à rentrer », « Dont en retard »,
« Encaissé sur la période » et « Recouvrement » lisent les recettes, d'où
qu'elles viennent — une facture de Tiime y entre comme une de FREEL (test).
Une facture encaissée sans mode de règlement reste **encaissée** — le statut
se lit sur la date seule — et son manque reste un sujet « à compléter » du
livre, jamais un retard (tests nommés). La suite de numérotation du livre
n'additionne plus les numéros d'un autre logiciel ; les doublons, si.

## 28/11 — Le planning : fériés lisibles, saisie au pinceau (demandés le 22/11)

Deux nombres naissent, dans le message du pinceau ; aucun n'est retiré. Les
vues semaine (V21) et mois (V22) gagnent le nom des fériés, qui n'est pas un
nombre mais explique ceux qu'elles affichent : « 4 j ouvrés » sur une semaine
de cinq se lit enfin, l'Ascension est écrite dans la colonne.

| Nombre | Où il se lit | Avant | Maintenant |
|---|---|---|---|
| Demi-journées posées par un geste † | Barre de pinceaux, « 10 demi-journées posées pour Studio Lumen » | Absent : l'éditeur ne posait qu'une portée d'un jour, et le disait par un toast sans compte | Jours posés × créneaux de la portée (`Application.demiJournees`), sauts déduits. « Rien à changer » quand les jours portaient déjà le pinceau ; « N journées rendues au rythme » pour Effacer |
| Jours sautés par une plage † | Même message, « sautés : 2 jours de week-end, Ascension, 1 jour de congé » | Absent | Comptés par motif (`sautSurUnePlage`, la règle même de l'aperçu) ; les fériés **nommés** ; « jours après l'arrêt du client » pour un client opérationnel arrêté |
| Jours fériés du mois | Le mois en chiffres | Un compte, sans dire lesquels | Inchangé ; leurs noms se lisent dans la légende de la vue mois (« 14 Ascension ») et de la semaine (« 14 : Ascension ») |
| Part de télétravail | Le mois en chiffres | Sur les demi-journées dont le lieu est renseigné | Inchangée. Le pinceau d'un client porte son **dernier lieu saisi** : peindre une semaine documente son lieu, et la part le compte. Sans lieu saisi, la puce n'en porte pas, et rien n'est inventé |

**Non-régression vérifiée** : le décompte des jours ouvrés, l'occupation et
le CRA lisent `ferie` comme avant ; le nom sort du même appel au calendrier
que le booléen (test : le rythme ne remplit pas l'Ascension, et la nomme).

## 28/11 — Les factures d'un autre logiciel : les lignes du mois

Le chiffre qui a été faux : « mois à enregistrer » annonçait des mois déjà
facturés — leurs factures, reprises au nom du client final, n'étaient pas
vues — et ils ont été enregistrés deux fois, comptés deux fois au reste à
rentrer, aux encaissements et à l'assiette des cotisations. Quatre nombres
naissent, deux changent de source, trois disparaissent avec leur bloc. En mode
FREEL, aucun nombre ne change, sauf le mois couvert d'une reprise numérotée.

| Nombre | Où il se lit | Avant (27/11) | Maintenant |
|---|---|---|---|
| Montant HT d'une ligne † | Factures, chaque ligne, « 5 720 € HT au planning » (mode externe) | Le montant « À enregistrer » du mois, par payeur | `lignesDeFacturation` : la valorisation du brouillon (`lignesDuPlanning`), par mission et payeur — au centime le brouillon du même mois (test) |
| Jours d'une ligne † | Même ligne, « 11 j » | « 10,5 j au planning » du mois | La même source |
| Statut d'une ligne † | Même ligne, pastille | Absent | Lu sur la facture qui la couvre — À émettre, À envoyer, Envoyée, En retard, Encaissée ; le plus pressant quand une facture complémentaire s'ajoute. Rien de stocké |
| Compteurs des filtres † | Tout / À émettre / En retard / À encaisser / Encaissées | Ceux des factures | Ceux des lignes de la période (rangées par leur mois) |
| Lignes à émettre — « Mois en attente » et sujets « À faire » | Factures ; « À faire » (Pilote), pastille de Factures | `moisAEnregistrer` : un mois sortait si une facture **au nom du payeur** le couvrait | `lignesDeFacturation(…).aEmettre` — une seule liste pour l'écran et « À faire » ; une facture couvre sa ligne au nom du payeur, d'un client opérationnel ou du payeur d'une plage (test d'intégration : aucune ligne à émettre pour un mois facturé) |
| Mois couvert par une facture | Lignes ; brouillon du mois (mode FREEL) | Le mois dit, sinon celui d'émission | Le mois dit, sinon **celui du numéro de reprise** `AAAA-MM-JJ-NNNNNN`, sinon celui d'émission (`moisFactureDe`) — la reprise de novembre envoyée le 2 décembre couvre novembre |
| « Mars et mai 2026 : travaillés, et aucune facture enregistrée » ; « À enregistrer : juin 2026 » ; « Facture … enregistrée pour juin 2026 » | Factures (mode externe) | Affichés | 🚫 retirés avec leurs blocs : les lignes les disent, une par une |

**Non-régression vérifiée** : « Reste à rentrer », « Dont en retard »,
« Encaissé sur la période » et « Recouvrement » lisent toujours toutes les
recettes de la période, au-dessus des lignes ; une facture émise sur sa ligne
y entre (test). « Sans mission » ne retire rien de ces totaux : il ne fait
que montrer ce qu'aucune ligne ne reconnaît.

## 29/11 — Les factures d'un autre logiciel : l'écart avec le planning

Le nombre qui manquait : la différence entre ce qu'une facture porte et ce que
le planning de son mois compte. Les deux montants étaient à l'écran — sur la
ligne et sur sa facture —, et la soustraction se faisait de tête ; un mois à
21 jours facturé 22 est passé ainsi. Cinq nombres naissent, tous dérivés ;
aucun ne change ailleurs. Le mode FREEL garde le sien (« X € de travail au
planning n'ont pas été facturés », brouillon du mois), de signe contraire :
voir la liste de sortie.

| Nombre | Où il se lit | Avant (28/11) | Maintenant |
|---|---|---|---|
| Écart d'une ligne † | Factures, sous la ligne couverte, « +480 € » (mode externe) | Absent | `ecartAvecLePlanning` : Σ HT des factures qui couvrent − HT du planning, au centime par `euros` (sous le demi-centime : rien) ; annulée et avoir exclus, complémentaire comprise ; une facture qui couvre deux missions comparée à la somme de leurs plannings. Une ligne à émettre n'en a pas |
| « facture … · planning … » † | Même phrase | Les deux montants, à deux endroits de la ligne | Les deux sommes comparées, côte à côte ; « pour 2 lignes » quand la comparaison en réunit plusieurs |
| Écart en jours † | Même phrase, « soit 1 j » | Absent | Écart ÷ tarif, au demi-jour, **seulement avec un tarif unique** dans le mois (tarifs lus sur les journées retenues, au tarif de leur plage) ; « environ » quand la division ne tombe pas juste ; rien sous le demi-jour |
| Compteur « Écarts » † | Filtres des lignes | Absent | Les lignes de la période qui portent un écart ; la pastille n'existe que s'il y en a |
| TVA et TTC d'une correction † | Volet « Corriger la facture » | Absents (le montant ne s'y corrigeait pas) | Montant corrigé × taux du régime — au taux que portait la facture ; la TVA d'avant tant que ni montant ni taux ne changent |

**Non-régression vérifiée** : les quatre tuiles du facturier et le montant HT
d'une ligne ne changent pas de source ; une facture corrigée y entre à son
nouveau montant (test : l'écart se referme). L'entrée est inchangée à l'octet.

## 29/11 — Lot 50, PR 2 : l'écran Analyse, d'après la maquette v2

« Ce que tu gagnes vraiment » (`direction/analyse.html`, version 2, validée le
29/11). Tous les nombres ci-dessous sont **à l'écran** (captures relues, Calme
et Nuit, 1 440 et 390 px) et tenus par un test nommé, chaque règle nouvelle
éprouvée par mutation (compte rendu du lot). Démonstration au 10 juin 2026.

| Nombre | Où il se lit | Avant | Maintenant |
|---|---|---|---|
| Bénéfice net après impôt † (renommé) | Analyse, chiffre héros | « Net de poche », calculé, pas affiché | **18 077 €**, « soit 3 013 € par mois, de janvier à juin » ; l'année se choisit en tête de la carte (2025 : 5 720 € encaissés, d'octobre à décembre). Identifiants `netDePoche*` → `beneficeNet*`, même calcul |
| Projeté au 31 décembre † | Analyse, encadré du bénéfice (bureau) ; deux valeurs sous la répartition (téléphone) | « Résultat projeté ~33 900 € après cotisations », sans impôt au barème | **≈ 33 900 €, 2 825 € par mois** : la même règle sur l'encaissé (22 720 €) plus l'attendu de l'année (6 010 € de factures, 13 360 € de planning), chaque euro au taux légal de son mois, les dépenses des mois entiers qui restent à la moyenne de la Trésorerie (100 €), la CFE seulement avec un avis — « ◇ Sans la CFE 2026 : son avis arrive en novembre » |
| Parts de l'encaissé, en € et en % † | Analyse, répartition | Absentes (un taux de prélèvement en tuile était prévu) | Bénéfice 18 077 € (79,6 %), cotisations 2 908 € (12,8 %), formation 45 € (0,2 %), impôt 500 € (2,2 %), CFE 0 € « pas d'avis », dépenses 1 190 € (5,2 %) ; « 15,2 % prélevés » |
| Détail d'une part † | Volet (bureau) / panneau (téléphone) | Absent | Cotisations : un mois par ligne au taux de son mois, puis les mois à venir (≈ 1 491 € en juillet), « 30 septembre : fin de l'ACRE », 25,6 % ensuite. Dépenses : par poste (libellé + fournisseur, la catégorie (lot 39) ne sert pas de clé) — Coworking 792 € « chaque mois depuis avril, 3 × 264 € », Adobe 173 € TVA due comprise. Impôt : versement libératoire 500 € sur 22 720 €, ou barème au taux moyen de l'année (`Resolution` : « avant impôt » au refus). CFE : l'avis, « exonérée » l'année de création, ou « pas encore d'avis, payable au 15 décembre ». Chaque détail retombe sur sa part (tests) |
| Réalisé d'un mois sans planning † | Analyse, graphe | 0 € (le CA généré du planning) | Le facturé du mois : février **2 080 €** (`moisEnChiffres.realise`) ; « Réalisé, janvier à juin : 29 040 € » |
| Encaissé attendu par mois † | Analyse, graphe (pointillé) | Absent | Juin 1 200 € (la facture en retard), juillet 11 650 €, août 6 520 € ; « À encaisser d'ici décembre : 19 370 € » — le même nombre que le plafond et le projeté (test) |
| Jours encore facturables sous le plafond † | Analyse, plafond ; **Trésorerie, « Tes seuils »** | Trésorerie : 122 jours, sur l'encaissé seul | **83 jours**, sur l'année projetée (42 090 €), au tarif moyen des missions (495 €) — une seule fonction pour les deux écrans (`plafondDeLAnnee` lit `seuilsDeLAnnee`, test d'accord). La franchise de TVA, déjà franchie par le signé, dit désormais « ▲ le signé le franchit de 10 jours » (Trésorerie) |
| Jours à poser pour rester sous le plafond † | Analyse, plafond | Absent | `joursAPoserSousLeSeuil`, arrondi au-dessus (3 300 € de trop à 495 € : 7 jours) ; « Ou laisse 3 300 € s'encaisser en janvier ». **Refusé** quand le dépassement excède le planning à venir payé dans l'année (`amovible`) : l'écran dit alors « Au-dessus du plafond de X € », la part venue de factures déjà envoyées, et que poser des jours n'y change rien (constaté le 29/11 sur les données réelles, hors dépôt : « pose 9 jours » pour un dépassement fait de deux factures envoyées) |
| L'an passé et son plafond † ; alerte des deux années † | Analyse, plafond | Absents | « 2025 : 5 720 €, sous son plafond réduit de 19 585 € » (prorata de la création) ; « ◇ 2025 au-dessus », « ▲ Deux années au-dessus : tu sortiras de la micro-entreprise le 1ᵉʳ janvier 2027 » (la démonstration n'en produit pas : tests sur des faits composés) |
| Ce qui reste d'une journée facturée † | Analyse, « Sur une journée facturée » | « Ce qu'il te reste, charges déduites : 288 € » au tarif effectif | Par mission en cours (trois au plus) : 520 € HT → **430 €**, dès octobre **364 €** ; 480 → 396 / 335 ; 460 → 379 / 320. Cotisations et formation au taux légal du mois qui vient, impôt au même mois, dépenses d'un mois ordinaire à la journée facturée (614 € sur 56,5 journées : 11 €). Détail euro par euro au clic |
| Jours à facturer par mois † | Analyse, « Ce qu'il te faut » | 5,6 jours au taux lissé, toute l'année | **5,6 jours jusqu'en septembre, 6,6 dès octobre** (2 803 € puis 3 301 € de CA par mois) — au taux légal de chacun des douze mois qui viennent (horizon glissant, juillet 2026 → juin 2027) |
| Tarif plancher † | Même carte | 134 € sur 250 jours de l'année civile | **149 €** sur les 254 jours facturables des douze mois à venir, chaque jour au taux de son mois |
| Objectif en net † | Même carte | 5 018 € par mois | **≈ 4 435 €** par mois : 72 000 € en douze parts, chacune au taux de son mois |
| Encours par ancienneté † | Analyse, « Ce qu'on te doit » | Calculé, pas affiché | 6 010 € : 4 810 € pas encore dus (2), 1 200 € de 1 à 30 jours (1) ; « ▲ Une relance à faire » |
| Comparaison avec l'an passé † | Analyse | Calculée, pas affichée | « ○ À venir — la comparaison viendra en octobre 2026 » |
| Ce que chaque mission rapporte | Analyse, section clients | Carte repliable | Table de la maquette : jours, réalisé, par jour, part du temps (barre) |
| CA facturé de l'année, CA encaissé, à encaisser (tuiles), résultat projeté, composition d'un mois, tarif effectif, perdu par journée, encaissé du mois | Analyse | Affichés | 🚫 **retirés** (décision 27 ; maquette v2, « Ce qui part ») — le réalisé et l'encaissé du graphe, le projeté du bénéfice et la journée facturée les remplacent |

**Non-régression vérifiée** : le bénéfice de l'année et ses parts gardent les
nombres de la phase A (18 077 €, 2 908 €, 45 €, 500 €, 1 190 €) ; le jeu
d'essai garde 44 324 €. La Trésorerie ne change que ses jours facturables
(et la pastille d'un seuil que le signé franchit) ; ses anneaux lisent
toujours l'encaissé. « Ce que le mois devrait rapporter » (prévu contre
retenu du mois) reste, hors maquette, en pied de l'Analyse — à trancher.

## 29/11 — Obligations : un prélèvement déclaré, pas encore passé, est « en cours »

Demandé par le propriétaire le 29/11 : « quand j'ai un prélèvement que j'ai
déclaré et qui n'est pas encore payé, j'aimerais qu'il bascule dans une
catégorie "en cours" et pas qu'il reste dans "à faire" ». Une période URSSAF
déclarée, une CA3 ou une CA12 déposée ont donné l'ordre de prélèvement : leur
paiement est `en_cours` jusqu'à sa date comprise, `a_pointer` le lendemain,
jamais « en retard ». L'impôt garde sa règle (à venir, puis à pointer) ; une
échéance saisie sans déclaration (régularisation, CFE, appel saisi avant le
geste) garde la sienne. Aucun nombre ne change de valeur ; quatre changent de
ce qu'ils comptent ou de la façon dont ils se lisent. Chaque ligne est tenue
par un test nommé, éprouvée par mutation (compte rendu du lot).

| Nombre ou signe | Où il se lit | Avant (28/11) | Maintenant |
|---|---|---|---|
| Titre « N choses à faire … » † | Obligations, en-tête | Comptait la période déclarée jusqu'au débit : le 20 juillet, son T2 seul déclaré le jour même, le compte du test d'écran restait à « une chose à faire » (le paiement) | Ne la compte plus : « Rien à faire avant le … » — `obligationsATraiter` ne retient pas `en_cours` |
| Pastille du rail † | Rail, Obligations | La comptait | Ne la compte plus (même fonction, `nombreAFaire`) |
| « À faire » du Pilote † | Pilote, décisions | Un sujet « Payer » pour l'appel déclaré | Aucun : le sujet n'existe plus tant que le prélèvement est attendu, ni après (à pointer) |
| Pastille d'une ligne † | Obligations › À faire et à venir, dossier | « ◇ À payer » (ambre), puis « ▲ Paiement en retard » | « ◐ En cours » (neutre, le signe dessiné), puis « ◇ À pointer » ; « Prélèvement attendu le 31 juillet · déclarée le 15 juillet » sous l'intitulé — le prélèvement d'abord : au téléphone, la troncature coupait sa date |
| Signe d'un mois sur la frise † | Obligations › L'année | ◇ | ◐ (rond creux à moitié plein, de la couleur de la ligne) ; « ◐ en cours » dans la légende quand la frise en porte un ; « en cours en juillet » dans la phrase de la frise |
| Ordre de la liste † | Obligations › À faire et à venir | Par date | Par palier — ce qui demande un geste, puis ce qui est en cours, puis ce qui vient —, par date dans chaque palier |
| Prochaine limite, liste repliée † | Obligations, liste repliée | La date de la première ligne | La plus proche limite de ce qui attend, hors prélèvement en cours : sa date n'est pas une limite |
| Dossier URSSAF et TVA † | Dossier | « Déclarée le 15 juillet, 16 jours avant la limite. » ; pied « À payer le 31 juillet » ; TVA « Limite le … », « À payer » | « Déclarée le 15 juillet, 16 jours avant la limite ; prélèvement attendu le 31 juillet. » ; pied « Prélèvement attendu le 31 juillet » (« Prévu le …, à pointer » ensuite) ; TVA « Déclarée le …, prélèvement attendu le … » à la place de la limite, pied « Prélèvement attendu » |
| Événement du calendrier `.ics` † | « Ajouter au calendrier » | Présent (à payer) | Présent : le jour où l'argent part |

**Non-régression vérifiée** : le dû (`duSaisi`) garde l'appel en cours tant
que son paiement n'est pas noté — au centime le volet 1 des provisions (test,
mutation) ; la Trésorerie dit toujours « Appel reçu » sur la ligne URSSAF.
Le test d'accord avec « Échéances reçues » porte désormais deux différences
voulues, nommées : l'impôt à pointer, et l'appel d'une déclaration faite en
cours puis à pointer.

Captures relues (Calme et Nuit, 1 440 et 390 px) : `obligations-en-cours` et
`obligations-en-cours-dossier`, la démonstration mise en scène au 20 juillet
par le script (T2 déclaré le 15, appel de 1 970 € non payé) — le titre dit
« Une chose à faire » (la TVA autoliquidée de juin), le rail 1, la ligne
URSSAF « ◐ En cours » sans bloc date ambré, ◐ sur la frise en juillet et dans
la légende. La capture de référence au 10 juin ne change pas ; celle du jeu
d'essai au 15 décembre non plus (trois lignes, toutes du premier palier).

## 4/12 — Lot 52 : le Pilote en quatre réponses — inventaire avant retrait

Écrit **avant** de supprimer quoi que ce soit : refaire le Pilote retire
`FluxCard`, `SanteCard` et `ActionsRapides` de l'écran, et c'est exactement le
cas où un chiffre disparaît sans qu'un test tombe. Chaque ligne dit où
l'élément va. Une ligne « ⬜ » n'est pas rangée : le lot n'est pas fini.

| Ce que le Pilote montre ou permet aujourd'hui | Nouvelle place | État |
|---|---|---|
| Versable (colonne « À te verser »), cliquable vers sa composition | Héros : le chiffre, ouvert sur `Composition` | ✅ |
| Équation du solde : à te verser, réserve, dû, solde | Héros : `BarreRepartition` et ses quatre montants ; un dû qui dépasse le solde se dit en phrase, sans barre (test éprouvé par mutation) | ✅ |
| Versement tenable et mois qui limite | Héros : « Tenable : X € par mois jusqu'en … » (même sélecteur que la Trésorerie, un seul calcul pour le héros et la case) | ✅ |
| Solde du compte (repère de l'en-tête) | Héros, dans l'équation et en repère d'en-tête | ✅ |
| Entrées du mois : encaissé, en attente, une ligne par facture avec sa pastille | **Trésorerie** › « Le flux du mois » (`Tresorerie.fluxDuMois`), mêmes lignes et mêmes pastilles ; « À faire » porte les relances | ✅ tests déménagés, verts |
| Dû du mois : total, une ligne par échéance, charges à provisionner | Trésorerie (même carte) ; échéances à venir dans la case « prochaines échéances » | ✅ |
| Pointer un encaissement depuis la pastille | Trésorerie (carte du flux) ; `#/pilote/encaissements` et « + Nouveau » inchangés | ✅ |
| Pointer le paiement d'une échéance depuis la pastille | Trésorerie ; dossier d'obligation (« Enregistrer le paiement ») | ✅ |
| Déjà versé ce mois (relevé suivi), besoin mensuel | Trésorerie (carte du flux) | ✅ |
| Flux d'un autre mois (versé au relevé, aucun versable à venir) et son navigateur de mois | Trésorerie, dans l'en-tête de la carte du flux — **écart assumé** : le Pilote n'a plus aucune commande de période (« combien je peux me verser » n'a pas de mois passé), et la Trésorerie en porte deux, la bascule de la vue et le mois du seul flux ; à confirmer par le propriétaire | ✅ à confirmer |
| Santé : provisions couvertes, factures en retard, déclarations, régime ; phrase de santé ; autonomie ; réserve | Case « À faire » (mêmes sujets : factures en retard, déclarations, régime) et héros (dû non couvert = disponible négatif, phrase) ; **l'autonomie** (« de quoi tenir N mois ») dans le héros | ✅ la phrase de santé et ses cinq rangs ne se lisent plus en une ligne : les sujets la remplacent |
| Actions rapides (8 gestes, lot 38) | « À faire » au bureau ; gestes fréquents sous le chiffre au téléphone ; le reste par « + Nouveau » (Facture, Encaissement, Dépense, Mission, Congés) ; **ne reviennent nulle part** : « Télécharger le CRA », « Télécharger une facture », « Importer un relevé », « Mes données » — atteints par leur écran | ◐ voir l'inventaire des fonctions |
| Décisions du jour (`ATraiter`) | Case « À faire », avec le montant dans la phrase de chaque ligne et le client dans l'intitulé d'une facture en retard (un seul client ; plusieurs : aucun nom, test éprouvé par mutation) | ✅ |
| Bandeaux d'exception (reprise, montants sous-évalués, barème manquant) | Inchangés, en tête | ✅ |
| Les trois lignes du flux mènent à `#/obligations/<id>` | Sous-titre : la date du jour et le constat (« Rien d'urgent » / « N retards à traiter ») ; le repère « Solde compte » de l'en-tête est retiré (le solde est dans l'équation) | ✅ |
| Activité : jours signés des quatre prochains mois (la barre dit l'échelle, « — » au-delà d'un contrat) | ✅ |
| Case « prochaines échéances » : mène à Obligations (le dû par charge ne porte pas l'identifiant d'un dossier) ; « À faire » mène déjà au dossier | ◐ |

## Lot 54 — Graphiques (4/12)

| Ce qui se lit | Constat | État |
|---|---|---|
| Couleurs des quatre charges (frise, barres) | **Mesurées** par `verifier:palette` (OKLab ×100, protanopie et déutéranopie de Machado 2009) sur les quatre thèmes : les voisines de l'empilement (impôt, URSSAF, TVA, CFE) passent la cible ; **impôt/TVA se confondent** en protanopie (ΔE 1,9 en sombre et nuit, 3,8 en calme et clair). La promesse de `DIRECTION-VISUELLE` ne portait que sur l'ordre d'empilement, ce que le script garde — **mais l'écran ne le respecte pas** : une barre empilée dont l'URSSAF est à zéro pose impôt contre TVA, et la barre du héros du Pilote dessine des segments violet et bleu que sa légende (un seul point ambre, « Dû à l'URSSAF et au fisc ») ne nomme pas | ✅ 6/12 (lot 54 bis, #400) — **tranché par le propriétaire : nommer.** Les barres du dû (héros du Pilote, « Ce qui est dû » de la Trésorerie) écrivent le nom court de chaque part sous son segment dès qu'elle fait 15 % du total (`BarreRepartition nommee`, test nommé, mutation : seuil à zéro → deux échecs). Une part plus étroite reste nommée par la légende — celle du Pilote suit l'ordre de la barre ; **celle de « Ce qui est dû » ne le suit pas** (URSSAF en tête, la barre commence par l'impôt) : écart restant. L'option daltonien est un repli, non construit |
| Vert / ambre dans les graphes | Vert = « à toi » (courbe du solde, entrées), ambre = seuil (réserve, point bas) : la maquette `tresorerie.html` fait de même ; aucun état n'est une série | ✅ |
| Texte de graphique à 390 px | `verifier:graphes` mesure le rendu (corps × échelle du SVG) sur sept écrans, deux thèmes : plus rien sous 12 px hors `data-axe` (étiquettes d'axe). Remontés à 12 : repères du Pilote, valeurs de la frise des missions, carte du flux, « mois en chiffres », capacités de la vue Année | ✅ |
| Enveloppes en liste, pas de donut | Aucun donut dans le code (l'anneau de `AnneauSeuil` jauge un seuil, pas une répartition) ; la Trésorerie est en liste depuis le lot 49 | ✅ |
| Calendrier du planning (cases de 8 à 11 px), listes, pastilles d'état | **Hors graphique** : plancher de 10 px (la plus petite taille des maquettes), mesuré sur tout texte HTML par `verifier:accessibilite` | ✅ lot 30 (12/12) — à 390 px, chevauchements à relire en vue mois (voir la liste de sortie) |
| « · N à trancher » à l'en-tête du planning (semaine et mois) — jours posés en congé ET travaillés | Décision 35 : `congesTravailles` (lit le congé POSÉ), une source pour l'en-tête, les cases cerclées, le bandeau et « À faire » | ✅ lot 30 (12/12) |
| Jours de congé du mois (plan de charge, en-tête du planning, clôture, missions) et congés de l'année ; dénominateur de l'occupation | **Faux, corrigé au lot 30** : un jour posé en congé PUIS travaillé (correction saisie) comptait comme congé et sortait du dénominateur — « dont 2 de congé » pour un seul dessiné. Une source : `congesPris` (`congePris(posé, travail) = min(posé, 1 − travail)`), le posé n'arrête plus que le rythme | ✅ lot 30 (12/12) — tests nommés, mutation faite |

### Lot 55 — nombres ajoutés ou déplacés (4/12)

| Nombre | État |
|---|---|
| Impôt estimé / cotisation CFE / écart versement libératoire–barème, en bandeau collant (téléphone) | ✅ même valeur que le résultat (jamais un second calcul) ; posé par CSS, flouté par `data-montant` |
| Clôture : jours vérifiés sur ouvrés, jours sans lieu, jours par client, montant à émettre, factures émises en écart, encaissé de la période, étapes faites / 4 | ✅ dérivés (`selecteurs.cloture`), rien de stocké ; chacun repris de son sélecteur d'origine (`moisEnChiffres`, `syntheseHebdomadaire`, `brouillonsDeFacture`, `periodesADeclarer`) |
| Factures : les gestes (revoir, avoir, pièce, corriger la date) | ✅ conservés, dans le détail de chaque ligne |

### Lot 55 bis — le solde juste (4/12)

| Nombre | État |
|---|---|
| Pilote : « Disponible » = solde − provisions (`dispo`), au clic vers la Trésorerie | ✅ remplace « Tu peux te verser » en tête ; « Tu peux te verser » (versable) et la réserve gardée restent lisibles sous le découpage. **Vocabulaire tranché le 4/12** : c'est une trésorerie, pas un bénéfice — même nom qu'à la Trésorerie (« = Disponible »). Le « bénéfice » est réservé à celui de la déclaration (recettes − abattement) ; le chiffre de l'Analyse devient « Revenu net après / avant impôt » |
| Pilote : découpage — solde, une ligne par provision (impôt, URSSAF, TVA, CFE) même à zéro, bénéfice net, réserve, versable | ✅ `etat.provisionsParNature`, rien de recalculé |
| Aperçu d'ancrage du solde : solde actuel, solde dérivé, dépenses sans date de paiement, échéances échues non payées | ✅ `apercuAncrage` appelle `soldeDerive` (source unique) |
| Composition du solde : ligne « Mouvements du compte saisis » | ✅ part signée, comptée, `parts.compte` |
| « Déjà versé » (`remunerationDuMois`) | ✅ une seule fonction lit le relevé nommé « rémunération » ET les versements à soi saisis |
| Relevé : « écart avec la banque » sur la période couverte par le relevé (`ecartAvecLaBanque`) | ✅ variation des lignes contre variation des faits (`soldeAuDernierJourDe` aux deux bornes), aucune formule nouvelle ; un comparatif de soldes affichait −8 387 € sur la démonstration ; s'abstient sans relevé, sans date de solde, ou avec une ligne datée d'avant le solde |
| Réglages › Réserve : « Les marquer payées à leur date d'échéance » (échéances échues non payées) | ✅ `enregistrerPaiementsPasses`, tout ou rien, règles de `validerPaiement` |
| Relevé : une ligne se rapproche d'une saisie du compte (montant signé) | ✅ `ecrituresRapprochables` ; la saisie rapprochée compte une fois au solde et à « déjà versé » |

## Lot 39 — Les comptes bancaires (5/12)

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| Tuiles « Dépenses », « TVA déductible », « À rapprocher », « Justificatifs manquants » et registre | Achats, filtre « Compte » | Toujours sur toutes les dépenses | Registre et tuiles retiennent les lignes du compte choisi (`retientCompte`), mais le **rapprochement et les candidats se calculent sur tous les faits** : filtrer les faits d'abord ferait passer « en attente » une dépense reliée à une opération sans compte (test nommé, mutation vérifiée) |
| Opérations ajoutées / déjà présentes / **rattachées** au compte | Trésorerie › Relevé, après import | Ajoutées et déjà présentes | Une troisième part : les opérations d'avant les comptes qui reçoivent celui de l'import (réimport sans doublon) |
| Compte d'une dépense | Achats › registre (colonne), détail | — | Le compte de l'opération qui la porte, sinon le sien (`compteDeDepense`) ; « — » quand non précisé |
| Catégorie d'une dépense | Achats › registre (ligne grise sous le fournisseur), détail, formulaire | — | Une des neuf catégories du handoff, ou « non classée » (`null`) — **jamais « Autre »**, qui dirait qu'on a regardé. Aucun total n'en dépend ; `depensesParPoste` reste groupé par libellé et fournisseur |
| Pièce par appareil photo | Achats › détail d'une dépense | « Déposer une pièce » seul | « Photographier la pièce » (`capture`) en plus ; le dépôt de fichier reste pour la galerie et les PDF |
| Opérations du relevé par compte | Trésorerie › Relevé, filtre | — | Les tuiles « Opérations / Rapprochées / Classées seules / À toi de dire » suivent le filtre (les deux dernières depuis le lot 84) |

## Lot 40 — Pièces, comptes et archive d'une année (5/12)

| Nombre lu | Où | Avant | Après |
|---|---|---|---|
| « N opérations · N dépenses » par compte | Trésorerie › Relevé, « Tes comptes » | — | `usageDuCompte` : les opérations qui portent le compte, et les dépenses par leur compte **effectif** (le rapprochement l'emporte). Même nombre à la confirmation de retrait |
| « N opérations et N dépenses passent à « Non précisé » » | Confirmation de retrait d'un compte | — | Calculé à l'ouverture, jamais gardé |
| « Archivée / pas encore archivée » par pièce | Données › « Pièces que plus rien ne désigne » | — | Vrai seulement si la dernière archive **complète** faite ici contient la pièce, intacte, avec la même empreinte |
| « N recettes · N dépenses · N pièces » de l'année | Données › « Archive d'une année » | — | `compteDeLAnnee` — même définition de l'année du fait que l'archive (`justificatifs.annee.ts`) |

## Lot 41 — La numérotation et les réglages de facturation (5/12)

| Nombre | Où | Avant | Maintenant |
|---|---|---|---|
| « Ta prochaine facture portera … » | Réglages › Facturation | — (le texte disait « année-numéro ») | `numeroSuivant` au jour, la même fonction que la rédaction ; nomme la dernière facture de la suite et sa date (`derniereDeLaSuite`). Forme lue sur un seul numéro : « vérifie-la ». Refusée : le motif, sans numéro |
| Numéro de la facture suivante | Rédaction, Facturier (émission en franchise) | `AAAA-NNN`, remis à 1 chaque année, numéros d'un autre logiciel comptés sans être contrôlés | La suite du livre, factures d'un autre logiciel comprises (décision du 5/12) ; daté du mois facturé quand la rédaction part d'un brouillon du planning |
| « N numéro(s) manquant(s) » | Contrôle du livre des recettes | Par année, factures de FREEL seules | Par série de la suite (une, ou une par année quand le livre repart à 1), mêmes numéros que le suivant |
| Taux des pénalités de retard (mention) | Facture, Réglages › Facturation | « taux d'intérêt légal majoré » | Taux de refinancement de la BCE majoré de 10 points (L441-10 II), à partir du 06/12/2026 ; avant, l'ancien libellé (réédition fidèle) |

## Lot 40 quater — Relecture des lots 39 à 40 ter (6/12)

| Nombre | Où | Avant | Maintenant |
|---|---|---|---|
| « N opérations ajoutées, N déjà connues » | Trésorerie › Relevé, compte rendu d'import | Une opération identique à une autre le même jour (même montant, même libellé) comptait « déjà connue » et n'entrait pas | k lignes identiques dans le fichier, j connues : k − j ajoutées, j « déjà connues » |
| Solde bancaire, et tout ce qui le lit | Trésorerie, Pilote | Manquait le montant de chaque opération identique écartée | Juste après réimport du relevé |

## Lot 52 bis — Les restes du Pilote (6/12)

| Nombre | Où | Avant | Maintenant |
|---|---|---|---|
| Montant de chaque échéance, « ≈ » s'il est estimé | Pilote › « À déclarer, à payer » (ex-« Prochaines échéances ») | Le dû par nature (`LigneDuDu`) : « URSSAF et formation 1 684,80 € » le 10 juin, sans « ≈ » ni impôt prélevé avec | L'obligation de la période (`obligationsEntre` → `aDeclarerAPayer`), la même ligne qu'à Obligations : « URSSAF, T2 2026 ≈ 1 970 € », « déclarable le 1ᵉʳ juillet ». Un test tient l'accord avec le dû de la Trésorerie (1 684,80 + 285,12 = 1 969,92) ; le « ≈ » tombe quand le trimestre est clos |

## Lot 52 ter — Réponses du propriétaire (6/12)

| Nombre | Où | Avant | Maintenant |
|---|---|---|---|
| « À te verser » | Trésorerie › flux du mois | Troisième colonne, en double de la carte du solde | **Retiré du flux** ; reste dans la carte du solde (cascade) et au Pilote |
| Impôt à mettre de côté | Trésorerie | Colonne « À te verser » du flux | Sous « Ce qui est dû » ; `impotAMettreDeCote`, une fonction lue par le flux et la Trésorerie (test : même valeur, rendu dans la bonne carte) |
| « Il manque … pour ton besoin » | Trésorerie | Colonne « À te verser » du flux | Carte du solde, après « Déjà versé » ; seulement quand le versé est connu (relevé) |
| Flux d'un autre mois (encaissé, attendu, échéances, versé au relevé) | Trésorerie › flux du mois | Navigateur de mois sur la carte | **Retiré** (instant t). Où chacun se relit : encaissé du mois → vue Année de la Trésorerie (entrées constatées, en total) ; factures attendues et toujours impayées → Factures (en attente, en retard), plus par mois ; échéances payées / impayées d'un mois → Obligations (une ligne par période) ; versé au relevé → vue Année (« pour toi » constaté, en total). **Perdu** : la vue de ces quatre listes ensemble pour un mois passé, jusqu'aux périodes de l'Analyse (2b). `fluxDUnAutreMois` reste au domaine, sans écran, en attendant les périodes de l'Analyse (2b) |

## Lot 52 quater — Case Activité du Pilote, périodes de l'Analyse (6/12)

Planches validées : `direction/pilote-activite.html`, `analyse-periodes.html`,
`lot52quater-tour2.html` (« OK pou tout »). Chaque ligne est tenue par un test
nommé ; † : éprouvée par mutation.

| Nombre | Où | Avant | Maintenant |
|---|---|---|---|
| Taux d'occupation à ce jour † | Pilote › Activité | Occupation du mois (`moisEnChiffres`, mois entier) | Σ jours travaillés ÷ Σ ouvrables du 1ᵉʳ janvier (ou du début d'activité) à aujourd'hui, **mois courant coupé au jour** au numérateur et au dénominateur (`joursDuMoisJusquA`) ; démonstration au 10 juin : 42 %, 45 j sur 108 |
| Objectif de l'année en jours † | Pilote › Activité | Absent | Ouvrés bruts − max(repos, congés posés) (`joursVises`) ; 2026 : 252 − 25 = **227 j** (la planche disait 225 sur 250 ouvrés : 2026 en compte 252). Première année : ses mois seuls, repos au prorata, dit sur la case |
| Faits · signés · à trouver † | Pilote › Activité, barre | Absents | Faits = **le numérateur du taux** (test d'accord) ; signés = jours planifiés après aujourd'hui jusqu'au 31/12, missions signées, échéance comprise ; à trouver = le reste. La barre déborde au-delà de 100 % |
| « x % de l'objectif atteint ou signé », « Couvert jusqu'au … » | Pilote › Activité | « Couvert jusqu'au … » seul | (faits + signés) ÷ visés ; la couverture lit `finDeVisibilite`, sans les jours |
| CA encaissé, CA projeté au 31/12 | Pilote › Activité | Absents de la case | `seuilsDeLAnnee` : `seuils.caEncaisse`, `projete` — la source du seuil de l'Analyse, lue à la source pour ne pas sauter quand le plafond est inconnu |
| Sortis de la case Activité | Pilote | Jours du carnet signé, « € à produire », barres des quatre prochains mois, occupation du mois, « ◇ À préparer » | Se relisent : carnet et « à produire » → Activité › Missions (tuile « Carnet signé ») ; jours signés par mois → « Les douze mois à venir » ; occupation du mois → Planning et « Le mois en chiffres » ; « ◇ À préparer » → tuile « Fin de visibilité » |
| TJM plancher † | Analyse › CA cible et TJM plancher | 149 € sur 254 jours (tout jour non posé comptait) | **165 € sur 229 jours** : les jours visés des douze mois à venir, `joursVises` — la règle de l'objectif. Mutation « somme au lieu du maximum » : deux tests tombent |
| Jours de repos de l'année | Réglages › Activité | Absent | Fait du schéma 34, 25 par défaut ; nourrit l'objectif et le TJM plancher (une source) |
| Résultat net de la période † | Analyse, héros | L'année seule, commande dans la carte | Exercice · Trimestre · Mois · Depuis la création, en tête de l'écran (`beneficeNetDeLaPeriode`). Trimestre et mois : **CFE répartie au prorata de l'encaissé**, ◇ (test : 225 + 75 = 300) ; au barème, un mois est toujours une hypothèse, même sans CFE (mutation : le test tombe) ; l'impôt au barème était déjà au taux de chaque exercice |
| Parts du résultat, dans le volet | Analyse › volet | L'année, quelle que soit la période | La même période que le héros (test d'accord sur juin) ; cotisations des seuls mois de la période ; impôt au barème pondéré par exercice depuis la création (`detailImpotEntre`) |
| CA réalisé et encaissé | Analyse | Douze mois de l'année en cours | Les mois de la période, mois à venir compris (`moisDessines`) ; depuis la création, une barre par exercice |
| Comparaison N−1 † | Analyse | Du 1ᵉʳ janvier à aujourd'hui | La période face à la même un an plus tôt, coupée au même jour si elle est en cours ; « sans objet » depuis la création |
| Rentabilité par mission, CA encaissé par client | Analyse | L'année | La période (`rapportParMissionEntre`, `poidsParClientEntre`) |
| Seuil de CA du régime micro | Analyse | L'année en cours seule | L'exercice de la période, étiqueté « Exercice N » ; un exercice clos se lit sans attendu (`plafondDUnExerciceClos`, jamais de `maintenant` contrefait) ; sans objet depuis la création |
| Rémunération : capacité et versé ; disponible de l'année ; entrées et sorties de l'année | Analyse (ex-vue Année de la Trésorerie) | Trésorerie › « Année N » | Suivent la période : l'exercice garde les trois cartes ; trimestre et mois, la capacité de leurs mois. La Trésorerie n'a plus de commande de période |
| Flux d'un autre mois | Analyse, pas « Mois » | **Perdu** au lot 52 ter | Retrouvé : encaissé, échu non encaissé, sorti, versé (`fluxDUnAutreMois`) ; « inconnu » sans relevé, jamais zéro |

## Lot fiscal — l'impôt au barème au plus juste, la CFE au douzième (6/12)

| Nombre | Où | Avant | Maintenant |
|---|---|---|---|
| Impôt de l'activité au barème † | Dû (Pilote, Trésorerie), Analyse, comparateur VL | Sans plafonnement du quotient familial, ni pensions, ni réductions, ni crédits (`ignore`) ; champs vides supposés nuls | `impotDuFoyer` : barème par part, plafonnement (1 807 € / demi-part en 2025), décote, réductions, crédits ; pensions déduites avec le PER. Les crédits ne changent pas l'impôt de l'activité (s'annulent dans le surcroît) |
| Provision d'impôt au barème | Dû | Calculée avec des champs vides à zéro | **Refusée** tant qu'un des sept faits du foyer manque, avec ce qui manque |
| « Tu peux te verser », versement tenable † | Pilote, Trésorerie | Comptait l'impôt pour zéro quand la provision refusait (jeu d'essai : 17 415 € au lieu de 7 750 €) | **S'abstient** (« ◇ À compléter : ton foyer fiscal ») ; « Verser » se retire. Décision du propriétaire, 6/12 |
| CFE dans le dû † | Pilote, Trésorerie › « Ce qui est dû » | D'un bloc à la saisie de l'avis | m/12 de l'avis de l'an passé, ◇, au 15 décembre ; l'avis de l'année le remplace. L'Analyse garde sa règle : la CFE d'un trimestre ou d'un mois y est répartie au prorata de l'encaissé (la charge d'une période, pas la provision du jour) |

## Lot 55 — La table des factures (6/12)

| Nombre | Où | Avant | Maintenant |
|---|---|---|---|
| Dates d'émission et d'échéance | Factures, liste principale et « Sans mission » (autre logiciel) | Dans la phrase de la ligne (« émise le … · échéance … »), l'échéance seulement tant que la facture attendait son règlement | Deux colonnes « Émise » et « Échéance » au bureau, alignées ; l'échéance dite pour tout état sauf brouillon ; au téléphone, « émise le … · échéance … » sur la carte |
| Date d'envoi | Même liste, sous l'état | Toujours dite | En retard : toujours dite — « envoyée le … », ou « jamais marquée envoyée » (test nommé, mutation : il tombe). Autres états en attente : dite quand elle diffère de l'émission (c'est cet écart qui explique un client qui n'a rien reçu). Encaissée : plus dite dans la rangée. Le détail ne la montre pas, il offre « Corriger la date d'envoi » |
| Date de règlement, jours de retard | Même liste, sous l'état | Dans la phrase | Sous la pastille d'état |
| Montant | Colonne « Montant » | En tête de ligne | Inchangé (`MontantsDeLigne` : TTC et HT, « sans TVA », « TTC inconnu ») ; sous une ligne de mission, la facture reste un élément de liste |

## Lot 40 quinquies — Comptes et archive d'une année selon la planche (6/12)

| Nombre | Où | Avant | Maintenant |
|---|---|---|---|
| Recettes, dépenses, pièces de l'année archivée | Réglages › Données, « Archive d'une année » | Une phrase d'aide (« 8 recettes · 9 dépenses · 0 pièce ») | Trois lignes alignées à droite (`compteDeLAnnee`, inchangé) ; années de la plus ancienne à la plus récente |
| Opérations et dépenses d'un compte retiré | Relevé, confirmation du retrait | Offerte sous chaque compte | Offerte pour le seul compte choisi à l'import (`usageDuCompte`, inchangé) |

## Foyer incomplet : le disponible en alerte (6/12, décision du propriétaire)

| Nombre | Où | Avant | Maintenant |
|---|---|---|---|
| Disponible, foyer fiscal incomplet au barème | Pilote (héros), Trésorerie (« Du solde à ce que tu peux te verser ») | Affiché, marqué « ◇ sans ton impôt sur le revenu » | Affiché, sous une alerte « ◇ Ton disponible est surévalué » (l'impôt qui reste à mettre de côté n'y est pas retranché ; les échéances d'impôt déjà émises restent dans le dû) qui dit ce qui manque et mène à Réglages › Impôt (`AlerteFoyerIncomplet`) ; au Pilote, le bandeau « Montants sous-évalués » ne redit plus ce motif (test, mutation : il tombe) |

## Lot 43 — Micro-BNC ou déclaration contrôlée (6/12)

| Nombre | Où | Avant | Maintenant |
|---|---|---|---|
| Ce qui reste sur l'année, micro et réel | Simulateurs, carte « Micro-BNC ou déclaration contrôlée ? » | Absent | Recettes − frais − prélèvements de chaque régime (`comparerMicroEtReel`) ; le régime qui laisse le plus bordé de vert ; réel marqué ◇ (cotisations en hypothèse : retraite lue sur les circulaires de la Cnav, le reste sur un barème d'éditeur) |
| Écart entre les deux | Même carte, phrase et bandeau du téléphone | Absent | « Le micro (ou le réel) te laisse N € de plus en AAAA », arrondi à l'euro (test nommé, mutation : il tombe) |
| Poids des frais, frais d'équilibre | Même carte, jauge (avant la saisie au téléphone, dans le résultat au bureau) | Absent | Frais en plein sur une échelle de 0 à 34 % des recettes (prolongée si l'équilibre ou les frais la dépassent) ; repère aux frais à partir desquels le réel laisse au moins autant (dichotomie, à l'euro) ; pourcentages entiers |
| Cotisations, impôt de l'activité, CFE, prélevé | Même carte, table | Absent | Micro : taux de la caisse en moyenne des douze mois, plus la formation ; réel : barème TNS 2025-2026 sur l'assiette après abattement de 26 %. Impôt : surcroît d'impôt du foyer (ou versement libératoire au micro) |
| Frais déductibles préremplis | Même carte, aide du champ | Absent | Σ (TTC − TVA récupérée) des achats payés dans l'année (`prerempliDuComparateurReel`, test et mutation) ; achats de plus de 500 € HT comptés : « un bien durable s'amortit au réel » |

## Lot 44 — La semaine sur le Pilote (6/12)

| Nombre | Où | Avant | Maintenant |
|---|---|---|---|
| Attendu sur le compte cette semaine | Pilote, case « Cette semaine » (au téléphone « Attendu d'ici vendredi ») | Absent | Somme des factures émises non réglées dont l'échéance de paiement tombe dans la semaine, **samedi et dimanche compris** (le week-end, dès le jour même) — bornée au vendredi, une échéance du samedi n'aurait été attendue dans aucune semaine et serait passée directement en retard (`semaineDuPilote`, test nommé, mutation des deux bornes : il tombe). Les retards n'y entrent pas (ils n'ont plus de date à attendre, ils sont dans « À faire ») ; aucune projection du planning : seulement ce qui est facturé |
| Échéances de la semaine, une par facture | Même case, sous la frise | Absent | Jour, numéro, client, montant ; « Aucune facture n'arrive à échéance … » sinon |
| Journées de la semaine | Même case, frise de cinq jours | Absent (le planning ne se lisait qu'à l'Activité) | Client, quotité (½ j), lieu, congé, férié, libre — le même calcul que le compte rendu (`journeesDuMois`, sur deux mois quand la semaine les chevauche) |

## Lot 45 — Raccourcis clavier (6/12)

**Aucun nombre** ajouté, retiré ni modifié : le lot ne touche qu'à la navigation au clavier, à son aide et à son interrupteur. Consigné pour que l'absence se lise.

## Lot 43 bis — Le poids des frais sur Achats (7/12)

| Nombre | Où | Avant | Maintenant |
|---|---|---|---|
| Poids des frais de l'exercice (montant et % des recettes encaissées) | Achats, bande sous les tuiles | Absent (seulement dans le comparateur de Simulateurs) | Frais payés de l'exercice, TVA récupérée déduite, ÷ recettes encaissées — le prérempli du comparateur (`prerempliDuComparateurReel`), année ouverte par défaut au comparateur ; ignore la période choisie **et le filtre de compte** (« Compte perso démo » sélectionné, elle compte toujours tous les frais : l'abattement porte sur toute l'activité) |
| Équilibre micro / réel (frais au-delà desquels le réel l'emporte) | Même bande, trait et phrase | Absent | `fraisDEquilibre` de `comparerMicroEtReel`, le même que le comparateur (test « une seule source ») ; abstention avec le motif du comparateur |
| 34 % des recettes | Même bande, borne de la jauge | Absent | Abattement BNC × recettes encaissées |
| TVA déductible (tuile), « dont TVA » (colonne et total du registre) | Achats | Affichés en franchise : « 0 € » et « — » | **Retirés en franchise** (F8, décision du 6/12) ; gardés si la période porte de la TVA récupérable |

## Lot 66 — Le rapport de synthèse en PDF (8/12)

Le rapport ne calcule rien qu'un écran ne montre déjà, sauf la balance. Chaque ligne, sa source :

| Nombre | Portée | Source |
|---|---|---|
| CA réalisé, CA encaissé hors taxes | période | `realiseEtEncaisse` sur `moisDessines`, comme la carte « Chiffre d'affaires réalisé et encaissé » ; un test vérifie que l'encaissé égale celui de la composition du bénéfice, sur les quatre pas |
| Bénéfice net après cotisations, frais et impôt | période | `beneficeNetDeLaPeriode` (héros de l'Analyse) ; « avant impôt » et ◇ quand l'impôt ne se calcule pas ; montant sans marque, et « ◇ Réparti » sur un trimestre ou un mois en hypothèse — la règle du héros |
| **Balance** — entrées moins sorties du compte, TVA comprise | période | **Nouveau** (décision 31) : `balanceDuComptePro`, somme de `moisConstate` (Trésorerie) sur les mois de la période ; le mois en cours compte ce qui est daté. Mutation : retirer les sorties fait tomber deux tests nommés |
| Taux d'occupation, fin des jours signés | aujourd'hui | `activiteDeLAnnee` (case Activité du Pilote) |
| Clients qui t'ont payé | période | `poidsParClientEntre` (carte « CA encaissé par client ») — libellé aligné sur la source : des clients encaissés, pas facturés |
| Factures en attente, dont en retard | aujourd'hui | `encoursParAnciennete` (carte « Créances clients ») |
| Obligations en retard | aujourd'hui | `obligationsATraiter` puis `signeDe === 'en_retard'`, le décompte du titre d'Obligations |
| Reste à sortir | aujourd'hui | `resteASortir` (décision 31) |
| Tu peux te verser | aujourd'hui | Versable du Pilote (`etatPilote`) ; ◇ foyer fiscal incomplet ; « Rien » quand le disponible est négatif (décision 31) |
| Franchise, seuil majoré, plafond micro | année civile de la période | `seuilsDeLAnnee` ; projeté de l'année face au plafond (≈, `projete`, le « CA projeté 31/12 » du Pilote : 42 090 € sur la démonstration) ; une année close se lit au 31 décembre, sans projection |

## Lot 67 — La TVA de l'année du passage (8/12)

| Nombre | Où | Avant | Maintenant |
|---|---|---|---|
| Montant de la CA12 (et d'une CA3) | Obligations, liste et dossier ; Pilote, « À déclarer, à payer » | « ≈ 0 € » quand des encaissements d'après le passage à la TVA n'avaient pas de TVA saisie | **◇** et le motif, pièces nommées (`montantDuDossierTva`) ; le paiement reste attendu |
| Acomptes de TVA de juillet et de décembre | Obligations, Pilote | Absents quand la base de l'an passé s'estimait à zéro ; sans montant (« sur ton espace professionnel ») ; dus au-delà de 1 000 € | Présents dès 1 000 € (CGI 287, 3) ; montant ≈ 55 % / 40 % de la TVA de l'an passé, ◇ quand celle-ci ne se calcule pas |
| Provision de TVA du Pilote | Pilote, disponible | Compte pour zéro un encaissement sans TVA saisie | **Inchangé** — inscrit au lot 69 |

## Lot 68 — La valeur à déclarer, case par case (11/12)

Une source : `casesDeDeclaration` (`domain/calculs/casesDeDeclaration.ts`), lue par `casesDeTva` (`selecteurs.obligations.ts`). Chaque case est arrondie à l'euro (0,50 compté pour 1, notice 3310-CA3 2026, cadre B) ; les totaux sont la somme des cases arrondies.

| Nombre | Où | Avant | Maintenant |
|---|---|---|---|
| CA12 : 5A base et taxe | Obligations › dossier de TVA › « Les lignes de la déclaration » | « Base hors taxes encaissée » et « TVA collectée » du **trimestre écoulé**, sans numéro de case | Base et taxe au taux de 20 % des encaissements de l'**année** en régime de TVA (`parTaux`, pas `baseHt` qui porte la franchise) ; ◇ avec le motif quand un encaissement n'a pas de TVA connue ou mêle des taux sans détail |
| CA12 : AC base et taxe | même panneau | Ligne A3 « intracommunautaire », hors Union « à confirmer » | Tout service acheté à un prestataire non établi en France, Union ou non, payé en régime de TVA |
| CA12 : 16 · 19, 20, 22 · 26, 28 | même panneau | « TVA à reverser » ou « Crédit de TVA à reporter » | Une ligne par case ; 20 = achats payés + autoliquidée ; 28 jamais négatif, le crédit est dit |
| CA12 : 30 (acomptes) | même panneau | — | Juillet et décembre : payé s'il égale l'acompte calculé, sinon l'acompte calculé et ◇ (le paiement peut mêler le solde N−1) ; restant dû ; sous la dispense, le seul payé ; acompte incalculable mais payé : le payé, avec ◇ |
| CA12 : 33 · 54 · 56 (total à payer) | même panneau | — | 28 − 30, jamais négatif ; refusé si 28 ou 30 l'est. Mutation : 28 + 30 fait tomber trois tests nommés |
| Montant de la CA12 | pied du dossier, liste d'Obligations, Pilote | La TVA **avant** acomptes : mai annonçait ce que juillet et décembre avaient réglé, compté deux fois avec les obligations d'acompte | Le même solde au centime (`aPayerExact`), mêmes filtres que les cases, acomptes déduits ; la case 56 en est l'arrondi. Test nommé : sur une année au régime simplifié (CA12, acomptes, mois de franchise), la somme des obligations de TVA égale le dû de la Trésorerie au centime ; relire la case arrondie le fait tomber |
| CA12 : 57 (base des acomptes suivants) | même panneau ; **montant des acomptes** | Les acomptes partaient du solde du dossier, qui comptait l'autoliquidée d'un achat payé en franchise | 16 − 22 ; l'acompte = case 57 de N−1 × 55 % / 40 %, dispense sous 1 000 € |
| CA3 : A1, 08, A3, 16, 20, 23, TD, 28, 32 | même panneau, à partir de 2027 | Trois totaux | Une ligne par case ; 08 porte ◇ « la taxe de A3 s'y ajoute-t-elle ? » (la notice 2026 ne le dit pas). A3 porte tous les achats de la période, y compris ceux payés en franchise ; seule la part payée en régime de TVA se déduit en 20 |
| Montant d'une CA3 (dont celle du franchisé qui achète un service hors de France) | pied du dossier, Obligations, Pilote | Solde du dossier | Solde au centime, mêmes filtres que les cases ; la case 32 en est l'arrondi. Sur la CA3 du franchisé, les cases disaient 0 € quand le pied disait la TVA due (A3 filtrée comme sur la CA12) : corrigé, test nommé |
| CA12 d'un franchisé de toute l'année | panneau des lignes | — | « Aucune CA12 à déposer », sans cases à zéro |
| Acompte de TVA : base × part = à payer | Obligations › dossier de l'acompte | Un montant, sans calcul | Trois lignes ; lien vers la CA12 de N−1 |
| CFE : avis N−1 × m/12 = de côté | Obligations › dossier de la CFE | Rien (seule la Trésorerie le disait) | Trois lignes, mêmes sélecteurs que la Trésorerie (`cfeAuDouzieme`, `cfeDueSansReference`) ; la 1447-C dite sans montant |

## Lot 69 (11/12) — le passage à la TVA, au jour et à la prestation

| Indicateur | Écran | Avant | Après |
|---|---|---|---|
| « Redevable de la TVA depuis le … » | Trésorerie › seuils, rapport annuel | « depuis le 1ᵉʳ {mois} » | Au jour de l'encaissement qui fait franchir le seuil majoré (« depuis le 20 septembre 2026 »), règle et source dites (CGI 293 B, III ; rescrit BOI-RES-TVA-000198) ; « 1ᵉʳ janvier » pour une franchise perdue par l'an passé |
| « La TVA est due depuis … » | Réglages › fiscal | Le mois | Le jour, puis le mois des prestations qui la portent |
| TVA à reverser (provision) | Versable, enveloppes, composition, dette | Une prestation d'après le passage encaissée sans TVA comptait pour zéro | + reçu × 20/120 pour chacune (client en France) ; dépenses déduites au jour de paiement, plus au mois |
| TVA déductible (case 20 / dossier) | Obligations, Argent › TVA | Toute dépense du mois du dépassement | Seules celles payées à partir du jour du dépassement |
| Montant de la CA12 de l'année du passage | Obligations, Pilote | Refus dès qu'un encaissement d'après le passage était sans TVA | Refus seulement pour une PRESTATION d'après le passage ; mois de prestation pris à l'émission quand il n'est pas dit, et le motif le dit |
| Compteur « factures sans TVA » | À traiter | Au mois d'émission | Au mois de prestation |

## Lot 69 bis (11/12, en cours) — un prédicat, une obligation par paiement

| Indicateur | Écran | Avant | Après |
|---|---|---|---|
| TVA à reverser (provision) | Versable, enveloppes, composition, dette | Une prestation d'après le passage portant une TVA de **0** (facture émise en franchise) comptait pour zéro ; une facture sans TVA annulée par un avoir y restait | Le prédicat commun `tvaDueNonPortee` : 0 et nul se valent, ni annulée ni annulante — reçu × 20/120 |
| Montant de la CA12 / CA3 de l'année du passage | Obligations, Pilote | S'abstenait sur la seule TVA nulle | S'abstient aussi sur 0 connu pour une prestation d'après le passage, mêmes pièces que la provision |
| Compteur « factures sans TVA » | À traiter | Son propre calcul du passage (mois de prestation ≥ début) | Le prédicat commun (régime de la recette) ; même nombre que les pièces du dossier |
| Acomptes payés (case 30) et statut de chaque obligation de TVA | Obligations, Déclarer | Une échéance de TVA réglait toutes les obligations du mois de sa date (solde de la CA12 et CA3 d'avril en mai 2027) ; un solde payé en juillet comptait comme acompte | Lien `obligation` posé par « Saisir le paiement » ; sans lien, la limite la plus proche du mois. Une règle (`obligationDeTva`) pour les obligations et la case 30 |
| Acomptes payés dans la provision | Pilote | Non vérifié | Vérifié (test nommé) : l'acompte puis le solde soldent la TVA collectée, sans double retrait |
| Chiffre d'affaires encaissé (URSSAF, impôt, plafonds, analyse, performance, poids par client) | Pilote, Activité, Analyse, Trésorerie | Le reçu d'une prestation encaissée sans TVA après le passage | Le hors-taxes dérivé (`partsDe`) une fois « TVA à ta charge » fixée : 1 200 reçus → 1 000, au mois d'encaissement d'origine |
| Montant d'une facture dans la liste | Factures | « 1 200 € sans TVA » | Avec la TVA à ta charge : « 1 000 € HT · reçu 1 200 € » ; le détail dit la TVA et le jour du geste |
| Livre des recettes (CSV) | Argent › livre | Montant reçu, TVA vide | Hors-taxes et TVA dérivés pour une recette annotée |
| Pièces sans TVA du dossier | Obligations › dossier TVA, Déclarer | Le motif nommait trois pièces | Une liste (`PiecesSansTva`), chaque pièce ouvre le panneau de SA facture (`#/factures/tva-<id>`) : une pièce d'il y a un an tombait hors de la première page |
| Texte du compteur « factures émises sans TVA » | Obligations | Un chemin (avoir puis réémission) | Deux : réglée → « TVA à ta charge » ; pas encore réglée → avoir et réémission avant le paiement (le geste ne vaut que sur le reçu) |
| Cotisations provisionnées et déclaration URSSAF du mois d'encaissement | Pilote, Obligations | Sur le reçu | Sur le hors-taxes une fois la TVA à ta charge fixée : elles baissent, le versable monte (test nommé) |
| Date du passage à la TVA et jauge d'assujettissement | Trésorerie › seuils, Réglages | Sur les encaissements | Une base, `encaissementsRecus`, au **reçu** : le geste posé sur la recette qui fait franchir ne recule ni le passage ni la jauge (test nommé) |
| Facturé à l'émission (Activité « réalisé », Argent « chiffre par mois », facturé par mission) | Activité, Argent | Montant du document | **Inchangé, volontairement** : il dit ce que le document facture ; le chiffre d'affaires encaissé, lui, est hors taxes |

## Lot 30 (12/12) — nombres ajoutés ou rendus exacts

| Nombre lu à l'écran | Source | État |
|---|---|---|
| Graduations du graphe « Ton disponible, douze mois devant » (Pilote) — au plus trois, pas ronds, Mono 12 px | `ui/graduations.ts` (`graduationsDe`), sur le même `bas`/`haut` que la courbe | ✅ tests nommés |
| « N échéances d’ici <mois> » (Obligations, « À faire et à venir ») | `liste.aFaire` et la dernière limite publiée de `etapeQuiAttend` | ✅ test |
| « à déposer avant le … » (volet de la CA12) | `limiteCa12` — date **publiée** seulement ; une date calculée reste sur la frise | ✅ test |
| « dont TVA à ta charge » sur la ligne d'une facture — au centime, comme au volet | `partsDe(r).tva`, `eurExact` | ✅ |
| « ● Calcul exact au versement libératoire » (Analyse, mois ou trimestre) | `b.statut === 'publie'` sur une période infra-annuelle | ✅ test |

| Trésorerie, phrase du mois : « N € d’URSSAF le 31 (dont M € sur ce qui reste à encaisser) » | `sortiesParOrganisme` sépare l'`a_venir` du dû ; le dû est celui des Obligations | ✅ lot 30 bis (12/12) |
| Trésorerie, « Le flux du mois » : le montant de chaque ligne (encaissements et dû) | `selecteurs.flux` (`montant` de chaque ligne, déjà calculé) | ✅ lot 30 bis (12/12) — il n'était pas affiché |
| Clôture, étape 3 : « émise X €, le planning dit Y € » et l'écart signé ; brouillon déjà enregistré signalé | `brouillonsDeFacture` (`ecart`), `clotureDuMois.brouillonsEnregistres` | ✅ lot 30 bis (12/12) |
| Obligations : « N échéances d’ici <mois> [<année>] » — l'année quand la limite tombe une autre année | `CompteDesEcheances` | ✅ lot 30 bis (12/12) |
| Simulateurs, carte de l'impôt : chiffre d'affaires prérempli, et « Impôt estimé » affiché dès l'arrivée | `caEncaisseAnnee` (la source du comparateur), dérivé tant que rien n'est tapé — suit l'année choisie | ✅ lot 30 bis (13/12) — test nommé |

## 13/12 — Lot 71 : l'écart facturé / planning n'a plus qu'un sens

| Nombre | Où il se lit | Avant | Après |
|---|---|---|---|
| Écart du brouillon (mode FREEL) | Factures, carte « La facture de <mois> » ; Activité, clôture, « Déjà émises, à revoir » | Planning − facturé, calculé par le brouillon sur le nom exact du payeur | **Facturé − planning**, l'écart des lignes (`ecartAvecLePlanning`), comme sous les lignes du mode externe. La clôture affiche donc « −7 000 € » là où elle affichait « +7 000 € » pour du travail non facturé ; la phrase de la carte de la facture ne change pas de sens |
| « Déjà émise » d'un brouillon | Factures, clôture, « À faire » | Facture au nom exact du payeur | Toute facture que la répartition des lignes reconnaît : payeur, payeur de plage, client opérationnel — une reprise au nom du client final couvre le mois |

## 14/12 — Lot 71 : une fenêtre pour ce qu'un mois coûte (ligne 302)

| Nombre | Où il se lit | Avant | Après |
|---|---|---|---|
| Dépenses d'un mois de la projection | Trésorerie, « Tu peux te verser », solde prévu | Six derniers mois, TTC, sans borne au début d'activité | Douze derniers mois entiers bornés au début de l'activité (`moisDUnMoisOrdinaire`), TTC. Démonstration : versement tenable 1 896 → **1 921 €** |
| Dépenses à venir du bénéfice projeté | Analyse, « Résultat net après impôt », projeté au 31/12 | La moyenne de la Trésorerie (TTC, six mois) : 600 € | La même fenêtre, au **coût réel** : 462 € (77 € par mois, la dépense d'un mois ordinaire de « ce qu'il te faut »). Projeté ≈ 33 900 → **≈ 34 000 €** |

## 14/12 — Lot 71 : les fériés du réglage (ligne 240)

| Nombre | Où il se lit | Avant | Après |
|---|---|---|---|
| Jours ouvrés, jours visés, TJM plancher, CA prévu d'un mois, jours du CRA | Pilote, Activité, Analyse, CRA | Toujours le calendrier général | La zone de Réglages › Activité. En Alsace-Moselle, deux jours de moins par an quand ils tombent en semaine. Rien ne change en France, ni sur la démonstration |

## 14/12 — Lot 71 : le passage à la TVA prévu (ligne 283)

| Nombre | Où il se lit | Avant | Après |
|---|---|---|---|
| Solde prévu, TVA encaissée à venir, sorties de TVA | Trésorerie, graphe des douze mois et « Voir en tableau » | Un franchissement que seul le planning annonçait ne faisait porter aucune TVA aux factures qui le suivent | Depuis le mois du passage prévu (règle des seuils réels sur reçu + attendu), le planning porte 20 %. La TVA entre au solde et repart à la déclaration que le calendrier en tire. Le disponible et « Tu peux te verser » ne bougent pas. La phrase « Si le planning se réalise, tu passes à la TVA en … » s'ajoute aux hypothèses. La démonstration ne franchit pas |

## 14/12 — Lot 70 : utilité, justesse, lisibilité

### Liste A — les décisions, et l'indicateur qui y répond

La première version, envoyée le 13/12, n'a pas été conservée. Celle-ci est refaite d'après la demande du propriétaire : « quelles infos j'ai besoin d'avoir, et est-ce que je les comprends facilement ». **À corriger par lui au passage.**

| | Décision | Fréquence | Ce qui y répond aujourd'hui | Où | Ce qui manque |
|---|---|---|---|---|---|
| D1 | Combien me verser ce mois sans me mettre en danger | mensuelle | « Tenable chaque mois » ; disponible | Pilote (0) | Une seule réponse nommée : « disponible », « à te verser » (un stock) et « tu peux te verser » (un flux) se concurrencent |
| D2 | Mon activité tient-elle l'année | hebdomadaire | CA encaissé, CA projeté au 31/12, objectif en jours | Pilote (0) | La progression sur N−1 n'est pas sur le Pilote, et aucune capture ne l'a jamais montrée remplie |
| D3 | Combien je gagne vraiment | mensuelle | « Résultat net après impôt » et son projeté | Analyse (1) | Absent du Pilote ; le projeté n'a pas de nom ; le bénéfice porte quatre noms selon l'endroit |
| D4 | Que dois-je payer et quand | hebdomadaire | « À déclarer, à payer », Obligations | Pilote (0), Obligations (1) | Le total des trois prochains mois |
| D5 | Qui me doit de l'argent | hebdomadaire | « À faire » (retards), créances par ancienneté | Pilote (0), Analyse (1) | L'encours total sur le Pilote ; 6 010 € porte quatre libellés |
| D6 | Suis-je dans les clous du régime | trimestrielle | Seuils de l'année | Trésorerie (1), Analyse (1) | « Il reste 60 880 € » (sur l'encaissé) et « 41 510 € de marge » (sur le projeté) ne disent pas leur base ; aucun signal au Pilote avant un franchissement prévu |
| D7 | Mon prix est-il bon | à chaque devis | TJM plancher, du brut au net | Analyse (1) | Le plancher couvre le besoin, pas l'objectif, et ne le dit qu'en petit |
| D8 | Que dois-je facturer, rendre ce mois | mensuelle | « La facture de juin », clôture | Factures (1), Activité (1) | — |
| D9 | Préparer l'avenir (retraite, VL ou barème, micro ou réel) | annuelle | Simulateurs | (1) | Aucun nombre sur la retraite (trimestres validés) |

Les cinq indicateurs demandés : CA actuel et CA prévu sont sur le Pilote. Le bénéfice après impôt actuel, le bénéfice prévu et la progression sur N−1 sont à un clic, dans l'Analyse. Aucun ne donne un pourcentage d'évolution.

### Justesse — recalcul indépendant (démo au 10/06/2026, jeu d'essai au 30/06 et au 31/12)

Justes, recalculés à la main :
- CA encaissé (22 720 €, partout, hors taxes) ;
- CA projeté (42 090 € = 22 720 + 6 010 factures émises + 13 360 de planning signé) ;
- cotisations trimestrielles ;
- résultat net après impôt (18 077 €) ;
- impôt au versement libératoire et au barème ;
- créances (6 010 €) et CA par client.

Faux, à corriger dans ce lot :

| | Constat | Cause |
|---|---|---|
| J1 — tranché | Le solde retire une dépense payée depuis le compte **perso** (démo : 89 €) | **Décision du propriétaire (14/12)** : « Non, et on ne verra jamais de dépense depuis mon compte perso mais que du pro de toute façon. » Le calcul ne change pas. L'écart de 89 € n'existe que dans la démonstration, qui porte une dépense sur un compte perso. Si un jour une dépense perso devait être saisie, la règle est écrite : elle ne baisse pas le solde pro |
| J2 ✅ | « moyenne des six derniers mois » à la Trésorerie, faux depuis le lot 71 | Devenu « moyenne d'un mois ordinaire » |
| J3 ✅ | Comparaison N−1 : l'écran ne disait pas que l'an passé est une année de création (« 41 760 contre 7 440 » sur trois mois d'activité) | `PeriodeComparee.debutActivite` ; la carte le dit. Test et mutation |
| J4 ✅ | Simulateurs : « Barème progressif 0 € » et « Impôt estimé 373 € » pour le même revenu | La carte applique la décote par `impotDuFoyer`, ligne « Décote » affichée. Test et mutation |
| J5 ✅ | Le résultat net de l'exercice s'affichait exact alors que son statut est `hypothese` | « ◇ Estimé : un taux de 2026 n'est pas encore publié… ». Test et mutation |
| J6 ✅ | « soit 3 013 € par mois, de janvier à juin » divisait par six un juin entamé | « …, le mois en cours compté entier » |
| J7 ✅ | Retour du propriétaire : les barres de sorties des deux graphes (Trésorerie, Analyse › Année) comptaient « pour toi » comme une charge, et ne distinguaient pas l'arrivé de l'attendu | T1 : nouveau nombre `chargesActivite` (charges + dépenses + impôt mis de côté + autres débits, **jamais** le versé), seul dessiné ; mois clos en plein, mois futurs hachurés, mois courant les deux. « Versé à toi » se lit dans le détail du mois, sous « Net de l'activité ». Les barres des deux graphes ne montrent donc plus le même nombre que la colonne « sorties » du tableau et du rapport, qui garde le versé. Tests et six mutations |
| J8 ✅ | Mois courant : la projection retire la moyenne des dépenses entière alors que le solde a déjà payé une partie ; `sorties` et `entrees` du mois courant ignoraient l'arrivé | T1 bis : `depensesRestantesDuMois` = max(0, moyenne − déjà payé), seule source, lue par la courbe, les barres et le bénéfice projeté de l'Analyse ; entrées et sorties du mois courant = arrivé + attendu. Démonstration au 10/06 : tenable 1 921 → 1 927 €, point bas 2 471 → 2 474 €. Six mutations |
| T2 ✅ | Retour du propriétaire : impossible d'indiquer par mois ce qu'il s'est versé, ni de rattacher un débit du relevé ; pas de moyenne | Détail du mois sur la carte « Rémunération : capacité et versé » ; deux nombres nouveaux : **capacité moyenne** (mois terminés, ni refusés ni projetés) et **versé moyen** (mois connus seulement), chacun « sur N mois », tiret et motif sans mois. La somme des versements listés égale `remunerationDuMois` (test) |
| T3 ✅ | Retour du propriétaire : les informations de base (CA HT cumulé, CA prévu, ce qui reste, la déclaration à faire, la vision sur deux ans pour un banquier) ne se trouvent pas facilement | Écran **Synthèse**, nouveau. Il porte : CA à date, CA prévu, ce qui reste tout payé et son équivalent par mois entier, prochaine déclaration, cumul et N−1 (sans pourcentage après une année de création), poids des clients, carnet signé, couverture, délai médian, encours et retard, disponible, tenable, autonomie, jauges plafond et TVA, table sur deux ans, barres mensuelles avec leur moyenne, mois le plus bas, **repère HCSF** (avant impôt, toujours ◇). Aucun calcul concurrent : chaque ligne lit un sélecteur existant |
| T4 ✅ | Les cinq indicateurs demandés au Pilote (P1), l'encours et la TVA prévue (P4, P5), les périodes et les noms (P2, P3, P7), le jargon (P8) | Pilote : nouvelle case « Ton année » (CA HT encaissé et projeté, résultat net après impôt à date et projeté ◇, N−1 par `progressionSurLAnPasse`, source unique avec la Synthèse) ; dans « À faire », encours HT avec le retard et TVA due dès <mois> ◇. Libellés : « Tenable chaque mois », « À encaisser (HT) », « CA du mois », « TJM plancher — couvre ton besoin ». P6 (TJM pour l'objectif) n'est pas fait : il n'a pas de sélecteur |
| T5 ✅ | Le tenable comptait deux fois un versement à soi déjà fait dans le mois ; P6 absent ; retard dit deux fois dans « À faire » | `versementSoutenable(dispos, reserve, dejaVerse)` : V×(i+1) − min(V, d) ≤ D_i − R, avec d lu par `remunerationDuMois` (au 10/06 avec 1 000 € déjà versés : 1 843 → 1 927 €). Nouveau nombre **TJM pour ton objectif** (mêmes jours que le plancher, refus sans objectif). Compteur de « À faire » = lignes affichées. Neuf mutations |
| Salutation ✅ | « cinq décisions t'attendent » au-dessus de « 6 à traiter » | Salutation : « N choses à faire », N = lignes de « À faire » (`lignesDuAFaire`, remontée de la carte différée ; « Bonjour Camille. » tant qu'elle n'est pas chargée). Mutation tenue |
| T6 ✅ | Contrôle visuel du lot 70 : « Disponible aujourd'hui » sur le disponible du héros (Synthèse) ; filtre « À encaisser 0 » sous une tuile « À encaisser 6 010 € » ; prochaine déclaration = une TVA de 14 € sans date ; Trésorerie « · 30 juin », un jour inventé ; « Émettre » offert alors qu'un brouillon existe pour le payeur | Synthèse : « Disponible », le nom du héros. Filtre et tuile lisent `estAEncaisser` (émise, envoyée, en retard). `prochainesDeclarations` : la prochaine parmi les étapes datées, les autres en « Date à préciser ». `jourInconnu` : « en juin » au lieu d'un jour. `brouillonEnregistrePour` garde l'émission (Facturier, Rédaction, Clôture). Rentabilité par mission : « Au planning » au lieu de « Réalisé » (base dite). Hachures en `--muted-2`, attendu ≥ 8 px |
| T7 ✅ | « Date à préciser : … et 2 autres » comptait une étape de 2027 | `prochainesDeclarations` borne les étapes sans date à l'année affichée (« et 1 autre »). Trésorerie au téléphone : quand réserve et point bas se chevauchent, « réserve 2 470 € » garde son montant et le point bas devient « point bas en mai » (maquette téléphone) |

### Lisibilité — ce que la planche doit trancher

- **« Tu peux te verser »** désigne deux nombres : une somme aujourd'hui (7 527 €, Pilote) et un montant par mois (1 921 €, Trésorerie). La capacité de l'Analyse en est un troisième.
- **Une notion, plusieurs noms** :
  - le bénéfice (quatre noms) ;
  - les créances (quatre libellés) ;
  - le CA du mois (« généré », « réalisé », « devrait rapporter », « a produit ») ;
  - l'occupation (42 % sur l'année au Pilote, 93 % sur le mois au Planning).
- **Base non dite** : HT ou TTC aux Factures et au flux ; encaissé ou projeté aux seuils. « Encaissé sur la période 28 440 € » (filtre « Tout ») côtoie 22 720 € partout ailleurs.
- **Jargon** : CA3, DES, autoliquidée, sans explication au premier niveau.
- **Au Pilote**, ce qui manque des cinq demandés : bénéfice après impôt (actuel et projeté), progression sur N−1.

### Propositions — à dessiner sur une planche, soumise avant tout code

| | Proposition | Décision | Écran |
|---|---|---|---|
| P1 | **Au Pilote, les cinq demandés** : à côté de « CA encaissé » et « CA projeté 31/12 », le **résultat net après impôt** (à ce jour, et projeté au 31/12), et la **progression sur N−1** de l'encaissé, date à date (« +12 % sur l'an passé au 10 juin »), avec la mention « année de création » quand elle s'applique. Chargé à la demande (budget d'entrée) | D2, D3 | Pilote |
| P2 | **Un nom par notion** : « Tenable chaque mois » (flux, partout), ~~« Disponible aujourd'hui »~~ (écarté le 18/12 : « Disponible » et « Tu peux te verser » gardent leur nom) ; « Résultat net après impôt » partout pour le bénéfice ; « À encaisser » pour les créances ; « CA du mois » pour généré, réalisé, produit | D1, D3, D5 | Pilote, Trésorerie, Analyse, Factures, Planning |
| P3 | **La base dite près du chiffre** : « HT » sur tout CA ; « sur l'encaissé » / « sur le projeté » aux seuils ; la période près de « Encaissé sur la période » | D2, D6 | Pilote, Trésorerie, Analyse, Factures |
| P4 | **Un franchissement prévu se signale au Pilote** (« À faire » : « Le seuil de TVA sera franchi en août si le planning se réalise ») | D6 | Pilote |
| P5 | **L'encours total** au Pilote, dans « À faire » (« 6 010 € à encaisser, dont 1 200 € en retard ») | D5 | Pilote |
| P6 | **TJM plancher, deux lectures** : celui qui couvre le besoin, celui qui tient l'objectif | D7 | Analyse |
| P7 | **L'occupation dit sa période** : « sur l'année » au Pilote, « en juin » au Planning | D2 | Pilote, Planning |
| P8 | **Le jargon expliqué au premier niveau** : « CA3 (déclaration de TVA) », « DES », « autoliquidée » | D4 | Obligations, Pilote |
| P9 | **Retraite** : les trimestres validés par le CA de l'année. Seulement sur un barème sourcé (seuil en SMIC horaire, publication officielle) ; rien ne s'invente | D9 | Analyse ou Simulateurs |
| P10 | **Faux nommé** : à 390 px, les montants de « Rémunération : capacité et versé » | D1 | Analyse |
| P11 | **Restes du lot 30** : noms de la vue semaine à 390, séparateurs de milliers dans les champs, titre d'Obligations, en-tête du flux, cartes de l'Analyse hors maquette, fond du champ d'impôt | — | divers |

Sortis du plan le 12/11, non repris : les conseils automatiques (lignes 360, 1121, 1190).

## Lot 72 — La version banque de la Synthèse (19/12)

Demandée par le propriétaire après l'audit du 19/12 : la Synthèse imprimée
desservait un dossier de prêt (anonyme, « 1 en retard », carnet signé à 0 €,
repère de mensualité un quart au-dessus de ce qu'une banque calcule). Chaque
nombre de la feuille vient d'un sélecteur existant ; `selecteurs.synthese.banque`
ne pose que les règles de la lecture bancaire.

| Nombre lu | Source | Remarque |
|---|---|---|
| Revenu imposable de chaque année | `revenuApresAbattement` sur l'encaissé HT de l'année (`recettesEncaissees`), barème de décembre | Même encaissé que l'Analyse, testé (invariant 4) |
| Revenu retenu, deux lectures | `revenuRetenu` : moyenne des revenus imposables ANNUELS, divisée par 12 ; « années closes » (publié) ou « avec l'année en cours projetée » (hypothèse, ≈) | Jeu d'essai : 1 518 € ou ≈ 2 950 € par mois. Ce n'est pas le revenu de la Synthèse (3 948 € avant impôt, mois entiers) : une autre notion, nommée et définie sur la feuille |
| Mensualité au plus ; reste pour un nouveau crédit | `capaciteDEmprunt` : taux d'effort du HCSF × revenu retenu, moins les crédits en cours | Le repère de la Synthèse (≈ 1 382 €) reste, sur son revenu à elle ; la feuille donne ≈ 1 033 € |
| Montant empruntable, budget avec apport | `capitalEmpruntable` (annuité constante ; M × n à taux nul) | Seulement avec un taux saisi ; durée bornée par `dureeMaxHcsf` |
| CA HT par mois (graphe) | `recettesEncaissees`, mois par mois, 36 au plus | Axe chiffré, années séparées, premier mois et mois en cours nommés en légende |
| Planning : jours et montant | `etatDuCarnet().joursSignes` et `realiseEtEncaisse(…).realise`, sur les mêmes mois | Lit la mission sans date de fin que le carnet signé écarte (115 j, 57 190 € HT au jeu d'essai, contre « 0 j · 0 € ») |
| Tarif du jour, hausse déjà posée | `tarifALaDate` sur les rythmes du premier client de la mission | 480 € puis 500 € au 1ᵉʳ janvier 2027 au jeu d'essai |
| Premier client sur douze mois, client depuis | `poidsParClientEntre`, premier jour connu de la relation (mission, émission, encaissement) | |
| Délai médian, encours, retard | `recouvrementDe(facturesSuivies)`, `encoursParAnciennete` | Mêmes règles que la Synthèse |
| Trésorerie, provisions, disponible | `tresorerieDouzeMois().tresorerie` | Ceux du Pilote, testé |
| Jalons : deux ans, avis d'une année entière, trois ans | `jalonsDe(entreprise.debutActivite)` | Panneau seulement ; un 29 février se reporte au 28 |

## Lot 73 — L'irréversible et le faux de l'audit (19/12)

| Nombre lu | Source | Remarque |
|---|---|---|
| Capacité de l'année, en jours | `activiteDeLAnnee().objectif.vises` (`joursVises` : ouvrés moins le repos, congés posés décomptés du repos) | Renommée « Capacité » : un plafond calculé, pas un but choisi |
| À trouver | `capacite()` : min(capacité − fait − signé, jours ouvrés libres qui restent − repos restant) | Le passé non travaillé compte d'abord comme le repos du réglage. Contre-exemple : « 23,5 j » le 15/12 pour 11 jours ouvrés restants |
| Hors d'atteinte | capacité − fait − signé − à trouver | En pointillé dans la barre, seulement à partir d'une demi-journée |
| Capacité de l'année suivante (décembre) | `capaciteDeLAnneeSuivante` : la même règle sur les douze mois qui viennent, rien de fait | Signé lu sur les plannings des missions signées, coupés à l'échéance |
| TVA due depuis le … | `seuilsDeLAnnee().seuils.assujettissementTva` (`depuisLe`) | La règle de la phrase de la Trésorerie, lue aussi par la Synthèse ; remplace les anneaux et la jauge au-delà de 100 % |
| Impôt de ton activité (Simulateurs) | `impotDeLActiviteAuBareme` (surcroît d'impôt du foyer, décote, plafond du quotient, allègements), extrait du comparateur | Une seule règle pour le comparateur et le simulateur ; foyer lu par `foyerDe`, celui de la provision |

## Lot 74 — Le Pilote par questions (19/12)

| Nombre lu | Source | Remarque |
|---|---|---|
| Chiffre héros du Pilote : tenable chaque mois | `douzeMois(faits).versementTenable` et `moisContraignant` (la projection de la case « douze mois ») | Un seul tenable pour le héros et la courbe. Il remplace le disponible en tête : un montant qu'on ne peut pas prendre, la réserve en fait partie |
| Plafond du mois : « Tu peux te verser jusqu'à … » | `etatPilote().tresorerie.versable` (disponible − réserve, jamais négatif) | Le nom du versable à la Trésorerie ; absent si le foyer est incomplet ou le disponible négatif |
| Date du solde | dernier `mouvementsBancaires[].date` ; « à mettre à jour » au-delà de 7 jours | Le solde (`solde` → `soldeDerive`) est le relevé PLUS les faits notés depuis : la phrase le dit, « d'après ton relevé du … et ce que tu as noté depuis ». Sans relevé, le solde reste sans date plutôt qu'avec une date inventée |
| Ordre d'« À faire » | gravité (retard 0, à faire 1, information 2) ; l'encours en retard au rang 0, le passage à la TVA prévu au rang 1 ; tri stable | Trois lignes en vue ; le compteur et la salutation comptent toutes les lignes |
| Clôture du mois : étapes faites | `clotureDuMois(faits, mois, aujourdhui)` — la règle de l'onglet Clôture —, mois de `moisACloturer` (du 25 : le mois en cours ; jusqu'au 5 : le précédent) | « N étapes sur 4 » compte les étapes faites ; ✓ fait, ◇ à faire, ○ à venir, ▲ en retard, chaque signe doublé d'un mot pour le lecteur d'écran |

## Lot 75 — Le texte qui oriente (19/12)

| Nombre lu | Source | Remarque |
|---|---|---|
| Jours au planning du mois | `moisEnChiffres().joursTravailles` | Le nom suit le temps : « travaillés » pour un mois passé, « au planning » sinon ; « équivalent-jours » quand ils viennent des factures |
| Jours faits du mois en cours | `joursDuMoisJusquA(faits, mois, aujourd'hui).travailles` | La règle des « Faits » de « Ton année », jusqu'à aujourd'hui compris. Contre-exemple : « 15,5 j travaillés » le 15 décembre pour 9 faits |
| Total de la semaine, du mois (grille) | `planning.totalRetenu` | « Au planning cette semaine », « Au planning ce mois » |
| Mois de besoin (Synthèse) | `autonomieMois(versable, besoinMensuel)` | Sa base est dite : « Tu peux te verser · N mois de ton besoin » — pas la réserve |
| À payer plus tard (flux du mois) | `flux.sorties.aProvisionner` (volet à provisionner : URSSAF, CFP, impôt, CFE au douzième, TVA à reverser, selon le cas) | Aucune liste de natures en dur : elle varie d'un compte à l'autre |

## Lot 76 — Activité, ce qui sert (19/12)

| Nombre lu | Source | Remarque |
|---|---|---|
| Jours du mois | `moisEnChiffres().joursTravailles`, au repère de l'en-tête seulement | Le panneau « Le mois en chiffres » ne le redit plus ; il reste écrit sur le dénominateur de l'occupation (« 19,5 / 21 j ouvrés ») |
| Carnet signé, missions sans fin ni volume | `etatDuCarnet().carnet.signees` | Un nombre de missions plutôt que « Sans date de fin » répété ; la fin de visibilité le dit une fois |

## Lot 77 — Les mots justes, décision 38 (21/12)

| Nombre lu | Source | Remarque |
|---|---|---|
| Bénéfice avant impôt | `CompositionDuBenefice.beneficeAvantImpot` = encaissé − cotisations − CFP − CFE − dépenses, calculé une fois dans `composer` | Pilote, Analyse, Synthèse (carte et tableau), PDF. Le repère HCSF de la Synthèse le lisait en refaisant `benefice + impot` à la main |
| Bénéfice après impôt | `composition.benefice` = avant-impôt − impôt AFFICHÉ, au centime | Égal à l'avant-impôt sans impôt calculable ; alors l'écran ne l'affiche pas comme un après-impôt (« non calculé ») |
| Par mois | après impôt — ce qu'on compare à son besoin | Avant impôt seulement quand l'impôt ne se calcule pas, et dit tel |
| ◇ Estimé du bénéfice | `BeneficeNet.tauxEstime` (un barème non publié) | Le statut « hypothèse » seul l'écrivait aussi sous un bénéfice sans parts fiscales, où aucun taux ne manque |
| Barre de l'encaissé | ordre : après impôt, impôt sur le revenu, cotisations, CFP, CFE, dépenses | Part-de-tout en barre segmentée (règle E12) ; le passage en anneau, évoqué par le propriétaire le 21/12, reste à trancher avec l'Analyse en trois sections |
| Une journée facturée | `DecompositionDeJournee.avantImpot` ajouté | Volet : charges, « = Bénéfice avant impôt », impôt sur le revenu, « = Bénéfice après impôt » ; carte : colonne « Après impôt » |
| Dépenses | coût réel (`coutReelDeDepense`) | Le volet le dit ; Achats dit déjà « TTC » — la règle des graphes est dans `docs/GLOSSAIRE.md` |

## Lot 78 — Un chiffre, une règle (21/12)

Relevé sur le jeu d'essai au 15/12, sur le texte des écrans rendus — pas sur le code.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Bénéfice après impôt, par mois | Analyse 3 694 € (÷ 12, décembre entamé compté entier) ; Synthèse 4 049 € (÷ 11 mois entiers) ; jauge du CA cible comme l'Analyse | **4 049 €** partout, « sur les 11 mois entiers (de janvier à novembre) » — sans le total des mois entiers (44 538 €), plus grand que celui du dessus (44 324 € : décembre n'a encore porté que la CFE) : la Synthèse le porte | `resultatParMoisEntier` (déplacé dans `selecteurs.analyse`) |
| TJM moyen | 540 € (moyenne simple des tarifs signés : plafond de l'Analyse, jours facturables de la Trésorerie) ; 484 € (pondéré par les jours au planning : CA cible) | **484 €**, « TJM moyen de l'année » ; la moyenne simple seulement sans planning, et dite telle. « Encore 7 jours » → **8 jours** (Analyse et Trésorerie) ; démonstration 83 → 82 jours | `tarifDesContrats`, via `tarifDuCompte` |
| Impôt sur le revenu | 9 665 € (dû, Pilote, Trésorerie) ; 10 265 € (Analyse) ; rien ne les reliait | Inchangés, reliés : le détail du dû dit « 9 665 € à mettre de côté : 10 265 € sur ce qui est déjà entré […], moins 600 € d'acomptes déjà appelés » | `provisionImpotRevenu` |
| Bénéfice projeté au 31/12 | ≈ 59 822 € / ≈ 48 538 € (tableau de la Synthèse) ; ≈ 59 800 € / ≈ 48 500 € (Pilote, Analyse) | À la centaine partout | `beneficeNetProjete` + `centaine` |
| Marge sous le plafond | Trésorerie « Il reste 11 120 € avant le seuil, sur l'encaissé » ; Analyse « 3 920 € de marge prévue » | Trésorerie : « Marge prévue au 31 décembre : 3 920 €, avec ce qui est émis et signé ; 11 120 € sur l'encaissé à ce jour » | `seuilsDeLAnnee.projete` |
| À encaisser | Analyse « À encaisser d'ici décembre 7 200 € » à côté de « À encaisser 9 000 € HT » | « Attendu d'ici décembre / le 31 décembre » pour la part qui arrive avant la fin de l'année | — (libellé) |
| Capacité moyenne (rémunération) | « Capacité moyenne 4 968 € » | « Capacité moyenne avant impôt » | — (libellé) |
| Objectif | « Ton objectif, en net », « nets par mois » | « après impôt » (ou « avant » sans parts fiscales) | — (libellé) |
| Bénéfice, chiffre de tête (décision 39) | « Bénéfice avant impôt 54 589 € », l'après-impôt 44 324 € dessous (Pilote, Analyse, Synthèse) ; le rapport en gras sur l'avant-impôt | **« Bénéfice après impôt 44 324 € »**, son par mois (4 049 €), puis « Avant impôt sur le revenu : 54 589 € » ; projeté ≈ 48 500 € en tête, ≈ 59 800 € dessous ; le gras du rapport sur l'après-impôt. Tableaux et équations : ordre du calcul | `beneficeNet`, `beneficeNetProjete` |

## Lot 79 — Le flux du mois (21/12)

Relevé sur le jeu d'essai au 15/12.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Tête de la colonne du flux du mois (Trésorerie) | « Dû · 20 945 € » en décembre : le dû entier, dont 20 731 € qui ne tombent qu'en 2027 (URSSAF, TVA, impôt jusqu'en septembre) ; note « X payé · 20 945 € à venir » | **« À payer ce mois-ci · 214 € »** (la CFE du 15/12) : les lignes du mois, retards compris ; la note « déjà payé » (si quelque chose l'est) et « 20 731 € à payer plus tard » — la somme de ses lignes : « Échéances des mois suivants » (nouvelle, saisies non payées) et « À payer plus tard, sur tes encaissements » | `fluxDuMois` : `aPayerCeMois`, `payeCeMois`, `echeancesPlusTard`, `aPayerPlusTard` (sur `echeancesAPayer`) |
| Légende des graphes de trésorerie | Le flux mois par mois et la courbe du solde ne disaient pas ce qu'ils comptaient | « montants TTC, TVA comprise » sous les deux (règle des graphes du glossaire) ; le flux de l'année de l'Analyse › rémunération, même composant, le dit aussi | — (légende) |

## Lot 80 — La liste de fin d'année (21/12)

Relevé sur le jeu d'essai au 15/12.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Factures à encaisser, par année d'encaissement (Pilote, décembre) | 9 000 € HT en un total | **7 200 € HT** à échéance d'ici le 31 décembre, **1 800 € HT** après | `finDAnnee.factures`, sur `facturesAEncaisser` |
| Marge sous le plafond, selon la date d'encaissement (Pilote, décembre) | La marge prévue (3 920 €) et celle sur l'encaissé (11 120 €), à la Trésorerie, sans dire ce qui fait passer de l'une à l'autre | « Payée en décembre, **3 920 €** de marge prévue […] ; payée en janvier, **11 120 €** » | `seuilsDeLAnnee.projete` — les nombres de la Trésorerie, un test les compare |
| Versement PER noté (Pilote, décembre) | Dans Réglages › Impôt seulement | Le montant noté, ou « Aucun versement noté dans tes réglages » | `versementPerDeductible` |
| Année d'option du versement libératoire (Simulateurs) | 2027 en décembre 2026, avec le plafond de revenu de 2027 | **2028**, et 2027 dite fermée | `optionVlOuverte` |

## Lot 81 — Un mouvement du compte ne compte qu'une fois (21/12)

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Solde du compte, après un prélèvement classé | 10 000 € − 2 000 € d'URSSAF pointés payés, leur débit classé « sans contrepartie » faute de candidat : **6 000 €** | **8 000 €** : le débit se rattache à l'échéance | `ecrituresRapprochables`, `soldeDerive` inchangé |
| Charges du mois (flux) | 4 000 € dans le même cas | **2 000 €** | `arriveDuMois`, inchangé |
| Débits à classer (flux mois par mois) | Tus : « Rien n'est sorti » sur un mois au relevé non classé | « 3 débits à classer, 406 € » en décembre au jeu d'essai, hors des totaux | `PartDuMois.aClasser`, sur `estATraiter` |
| Impôt sur le revenu à mettre de côté | Un acompte prélevé sur le compte pro s'effaçait dès qu'un virement « pour l'impôt » existait la même année | Compté si le relevé pro le porte | `echeancesDuComptePro`, lu aussi par la part d'impôt |
| À trancher, sans candidat (relevé ; réunis en « À toi de dire » au lot 84) ; à rapprocher (Achats) | Un prélèvement était « sans candidat » | Il est « à trancher » | `candidatsPour` |

Le solde du jeu d'essai ne bouge pas (34 695,02 €) ; son relevé passe de 11 à 42 lignes, et l'écart avec la banque vaut exactement les quatre débits qu'aucun fait ne porte (344,80 €).

## Lot 82 — À toi sur la facture reçue (21/12)

Relevé sur le jeu d'essai au 30/11.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| À toi sur la facture reçue (Pilote) | Absent : seul le compte entier se lisait | **3 957 €** sur 8 640 € reçus : − 1 440 € de TVA, − 1 858 € d'URSSAF et CFP, − 1 385 € d'impôt | `facturesRecuesDuMois` : `etatPilote` avec la facture, moins `etatPilote` sans elle |
| Impôt qu'une facture ajoute | Absent | **1 385 €**, à ne pas confondre avec l'impôt du mois dans l'Analyse (taux moyen de l'année) : deux noms au glossaire | la même |

## Lot 83 — Un virement perso qui comprend de l'impôt (21/12)

Exemple : 3 000 € virés le 27/11 au jeu d'essai, dont 600 € pour l'impôt 2026.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Versé (Trésorerie, Analyse, flux) | 3 000 €, ou 0 € si tout était classé impôt | **2 400 €** | `partsDuVirement`, lu par `remunerationDuMois` |
| Impôt mis de côté (flux du mois) | 0 € ou 3 000 € | **600 €** | `partsDuVirement` |
| Impôt déjà mis de côté pour une année | Rangé par la date du virement | Rangé par **l'année choisie** | `virementsImpotDe` |
| « Ton dû baisse de » (à la saisie) | Absent | Le dû sans la part, moins le dû avec elle | `baisseDuDu`, sur `etatPilote` |

## Lot 84 — Les règles de classement et les repas (21/12)

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Relevé : « À trancher » et « Sans candidat » | Deux tuiles pour une même attente | **« À toi de dire »** : toutes les lignes en attente ; la pastille de « Ton relevé » dit le même nombre | `estATraiter` |
| Relevé : « Classées seules » | Absent | Les lignes rangées par FREEL et toujours rangées | `classeeSeule` |
| Trésorerie, carte Banque | « N à rapprocher » | **« N lignes t'attendent »** : le même nombre, dit comme au Relevé | `estATraiter`, `lignesQuiAttendent` |
| « N classée(s) seule(s) » (compte rendu d'import) | Absent | Parmi les lignes ajoutées par CET import | `classerLesSures` |
| « même bénéficiaire que N virements déjà classés » | Absent | Même libellé réduit, classés en versement | `demandePour` |
| Dû URSSAF après le prélèvement d'une période non déclarée | L'estimation restait au dû, le débit classé sortait du solde : compté deux fois | L'estimation s'éteint quand la ligne est confirmée | `payerCotisation` |

## Lot 85 — L'Analyse en trois onglets (22/12)

Relevé sur le jeu d'essai au 15/12.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Moyenne versable par mois | « Capacité moyenne avant impôt 4 968 € » ; dépenses TTC, CFE absente | **4 049 €**, le bénéfice après impôt par mois | `capaciteParMois` : impôt au taux moyen de l'année projetée (`tauxImpotBareme`), dépenses au coût réel, CFE au mois où elle est due |
| Moyenne versée par mois | « Versé moyen 3 000 € » | **3 000 €**, « sur N mois connus » quand sa base diffère | `moyennesDeRemuneration` |
| Versé au-delà du versable | Le vert couvrait la barre, sans chiffre | Hachuré et chiffré : +0,2 k€ en janvier, +0,5 k€ en septembre | la même |
| Entrées et sorties par nature | Entrées et sorties, sans nature | URSSAF, TVA, impôt, achats et CFE, versé à toi, à classer | `fluxParNature`, dont la somme est celle de la Trésorerie (test) |
| Balance d'un mois, et cumulée | Absente | **+3 690 €** en novembre ; −0,4 k€ en janvier, −1,3 k€ en juillet | `fluxParNature`, `balanceCumulee` |
| Dont versé en rémunération | Absent | 33 000 €, 46 % de l'encaissé, dans l'arc du bénéfice | `remunerationDuMois` |
| Cotisations et CFP ; dépenses et CFE | Quatre parts | Deux lignes, chacune la somme de ce que son volet écrit | `composer` |
| Jours à travailler par mois | « 10,7 jours », sous « CA cible et TJM plancher » | **11 jours** : entiers, arrondis au-dessus | `joursNecessaires` |
| TJM net, tout payé | Dans une table | 282 €, ou les bornes quand les missions diffèrent | `journeeFacturee` |
| Encaissé cumulé, attendu compris | Absent | En courbe, le pointillé pour l'attendu | `realiseEtEncaisse` |

## Lot 86 — Le texte derrière un « i » (22/12)

Aucun nombre ne change, aucun ne passe derrière un « i » sans rester lisible
ailleurs sur sa carte. Aucun calcul n'est touché.

## Lot 87 — Le Pilote, un seul montant à te verser (22/12)

Relevé sur le jeu d'essai au 30/11.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| À toi sur la facture reçue | 3 957 €, l'impôt que la facture ajoute | **4 322 €**, l'impôt au taux moyen de l'année projetée | `facturesRecuesDuMois`, `tauxImpotBareme` |
| Encore versable | « Il te reste » sans regarder le compte | **1 021 €**, et « À laisser sur ton compte » quand il ne suit pas | `facturesRecuesDuMois` (`reste`) |
| Impôt 2026 à provisionner | Absent du Pilote | **9 215 €**, dont 57 € en novembre | `impotAProvisionnerDe` |
| Seuil de CA, encaissé et prévu en % | Marge seule | **87 % et 95 %**, « pas de dépassement prévu » ou le mois | `plafondDeLAnnee` |
| Ce qui fait dépasser | Absent | Les factures et journées à décaler, et la prévision sans elles | `depassementDuSeuil` |
| Factures en retard, « à relancer » | Hors taxes, factures annulées comprises | TVA comprise, sans les annulées ni leurs avoirs | `sujetsATraiter` |
| TVA d'une facture reçue | Mêlée à la TVA des achats quand le dû était à zéro | Celle de la facture | `soldeDeTvaDe` |
| Parts en % sous les barres | Montants en légende | À toi, impôt, URSSAF, TVA ; disponible et dû | les mêmes sommes |
| Disponible à douze mois (courbe) | Au Pilote et à la Trésorerie | À la Trésorerie seulement | `tresorerieDouzeMois` |
| Tenable par mois | Chiffre de tête | Une ligne de « Ton compte », avec la date où il cesse de tenir | la même |

## Lot 88 — Le relevé dans « À faire » (22/12)

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Questions du relevé (Pilote) | Absent | **2** au 30/11 (46,80 € et 42 €) | `questionsDuReleve`, la liste et les mots du relevé |
| Choses à faire (salutation, « Les N ») | Les sujets | Les sujets, plus une si le relevé attend, quel que soit le nombre de questions | `AFaire` |

## Lot 89 — Obligations, ce qu'il y a à faire et quand (22/12)

Relevé sur le jeu d'essai au 15/12.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| « N choses à faire » | Celles de l'année choisie en liste, toutes au titre | Le titre, la liste, le rail et le Pilote comptent les mêmes, une ligne chacune | `nombreAFaire`, `sujetsATraiter` |
| Provision URSSAF après un paiement noté sans passer par « déclarée » | Retenue une seconde fois (4 598 € pour le T3) | Sort avec le paiement | `moisDeclares` |
| Retard | « En retard » | « En retard de 45 jours », le jour de la limite dans la ligne | `pastilleDe` |
| Montant d'une déclaration URSSAF | Cotisations, CFP et impôt en lignes ouvertes | Le montant à recopier et celui à payer ; le calcul au clic, du plus grand au plus petit | `ventilationDeclaration` |
| Mois d'une démarche | Sa limite | Le jour où elle est faite, sinon sa limite | `moisDuCalendrier` |
| Solde d'impôt de l'année en cours | Absent de l'année suivante | Au calendrier, « ≈ » | `obligationsEntre` |
| Frise de l'échéancier (V6) | Un graphe SVG, cinq lignes | Douze cases, le nom et le montant dans chacune | `obligationsEntre` |
| Reste à payer, prochaine limite (liste repliée) | Dans le résumé | Partis avec le pli | le dû, au Pilote et à la Trésorerie |

## Lot 90 — La Trésorerie, ton compte et la suite (22/12)

Relevé sur le jeu d'essai au 30/11, 600 € d'impôt compris dans le virement de novembre.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Solde, et les parts de l'anneau | Cascade solde, dû, disponible, versable | **34 845 €** : à toi 14 350 €, impôt 9 215 €, URSSAF 7 926 €, TVA 3 140 €, CFE 214 € | `etatPilote` |
| Composition de chaque part, payé compris | « Ce qui est dû », sans le payé de l'impôt | Les lignes retombent sur la part, l'écart se nomme | `compositionDeLaProvision`, `compositionAToi` |
| « À toi » au 30/11 | **13 964 € ou 14 350 €**, selon le graphe | 14 350 € partout | `moisConnus` lit `etatPilote` pour le mois en cours |
| Solde, à toi, provisions en fin de mois | La courbe du disponible, douze mois glissants | Douze barres par année choisie, réel plein et prévu hachuré, jusqu'au 31 décembre de l'an prochain | `moisConnus`, `moisPrevus` |
| Détail d'un mois | Le flux du mois en cours | N'importe quel mois : déjà là, bénéfice net, versé, écarts ; ou les provisions et ce qui est réglé | les mêmes |
| Point le plus bas | Au mois | **Au jour** : 10 504 € le 27 décembre | `pointLePlusBas` |
| Temps pour retrouver une mission | Absent | **≈ 8 mois**, au délai du dernier client | `relais` |
| Versement tenable et sa courbe | Trésorerie | Le tenable reste au Pilote (« Ton compte ») ; la courbe, à l'Analyse | `tresorerieDouzeMois` |
| Flux du mois, trois mois passés | Trésorerie | Le mois au clic ; le passé, à l'Analyse | — |
| Seuils de CA | Trésorerie | Pilote et Analyse, qui les disaient déjà | `plafondDeLAnnee` |
| Redevable de la TVA depuis le… | Trésorerie › seuils | Obligations › dossier de TVA | `seuilsDeLAnnee` |
| À provisionner l'impôt, mois par mois | Tableau dans le détail du dû | La ligne « Impôt » des provisions, mois par mois | `moisConnus` |

## Lot 91 — Impôts et cotisations, prévu et payé (22/12)

Relevé sur le jeu d'essai au 15/12, année 2026.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Total de l'année | Absent | **11 400 € payés sur 32 428 € prévus**, reste 21 028 €, 3 points à vérifier | `chargesDeLAnnee`, somme de ses quatre lignes |
| Cotisations et CFP | Prévu dans l'anneau, sans le payé | 8 356 € sur 16 365 € ; 4 598 € en retard (3ᵉ trimestre) ; 83 € de moins que le calcul, exactement la CFP | `ventilationDeclaration`, comme l'anneau |
| Impôt sur le revenu | Dû net des acomptes, à la Trésorerie | 600 € sur 10 265 € | `tauxImpotBareme`, comme l'anneau |
| TVA | Au trimestre, dans Obligations | 2 444 € sur 5 584 € ; le reste, 3 140 €, est la provision de la Trésorerie (test) | `dossierTvaDuTrimestre`, plus la TVA supposée, dite telle |
| CFE | Dans les dépenses | 0 € sur 214 €, à confirmer : un débit du relevé lui ressemble | `cfeDeLAnnee` |
| D'ici le 31 décembre | Absent | ≈ +4 300 € sur 7 200 € attendus | `chargesDeLAnnee(…).suite` |
| Parts de l'anneau | L'impôt avant les cotisations, dans l'ordre du calcul | Du plus grand au plus petit, après le bénéfice | `partsDe` |

## Lot 97 — La page Réglages (22/12)

| Indicateur | Où | Source |
|---|---|---|
| Ce qui reste à régler, par section et en tout | Liste des sections | `aRegler`, dérivé, jamais stocké |
| Fin et taux de l'ACRE, « Terminée le » une fois passée | Régime et cotisations | `finAcreDe`, `exonerationAcre`, inchangés |
| Heure de la dernière synchronisation | Liste des sections, Compte | La même que la pastille du haut |
| Prochain numéro de facture | Liste des sections, Factures | `numeroSuivant`, la même fonction que la rédaction |
| Objectif de CA, jours de repos, trésorerie de sécurité | Liste des sections | Les faits saisis |
| Les six valeurs du barème, leur date de vérification | Régime et cotisations | Inchangées |
| Mentions manquantes d'une facture | Rédaction | Compte désormais ton numéro de TVA, au-delà de 150 € HT |

## Lot 92 — L'Analyse refaite (22/12)

Relevé sur le jeu d'essai au 15/12, année 2026, 25 jours de congés par an.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Prévu de l'année | Absent | **91 107 €** (101 160 € sans congés) | `prevuEtEncaisse` |
| Projection | Au bout du trait pointillé | 79 680 €, écrite en tête | `realiseEtEncaisse`, comme avant |
| Écart projeté, et à fin novembre | Absent | −11 427 €, −11 747 € | `prevuEtEncaisse` |
| Causes de l'écart | Absentes | 24,5 jours travaillés en moins (−11 907 €), 1 en plus (+480 €) ; leur somme est l'écart (test) | idem |
| Parts de l'encaissé, et leur payé | Deux listes, les mêmes 16 365 € et 10 265 € deux fois | Une liste | `partsDe`, `chargesDeLAnnee` |
| Laissé, par mois | Absent | +1 049 € : le versable moins le versé, sur les mêmes mois seulement | `capaciteParMois` |
| À toi sur ton compte | « Disponible » | 13 750 €, sous le nom de la Trésorerie | `etatPilote` |
| Factures à encaisser | Ligne de l'onglet « Ce que tu te verses » | Même ligne, au pied de l'onglet | `encoursParAnciennete` |

## Lot 93 — Obligations en trois vues (22/12)

Relevé sur le jeu d'essai au 15/12.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Titre | « Trois choses à faire, dont une en retard » | Le même ; « 1 en retard, 2 à faire » au téléphone | `sujetsATraiter`, `titreCourt` |
| Retard | « En retard de 45 jours », en pastille | « 45 jours de retard », en mots ; sa longueur sur la roadmap | `motsDEtat`, `roadmap` |
| Douze cases de l'année | Nom, jour et montant répétés par mois | Une ligne par organisme (V6) | `obligationsEntre`, `roadmap` |
| Acomptes d'impôt | Un montant par mois | « 150 € par mois », une fois ; jusqu'en août en tirets | `chainesDImpot` |
| Solde d'impôt | Un montant par mois | Une ligne : « 4 fois 160 € » s'il y en a quatre | idem |
| Troisième prélèvement du solde 2026 | 26 novembre | **25 novembre** | `soldeImpot.ts` |
| Nombre de pièces à jour, à ajouter | Sur la porte fermée | Parti : les pièces se voient, chacune avec son état | `lirePiece` |

## Lot 94 — Simulateurs, un à la fois (22/12)

Relevé sur le jeu d'essai au 30/11/2026 (siège à Paris pour la CFE).

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Chiffre d'affaires de l'année | L'encaissé seul | 79 680 €, dont 7 200 € prévus | `revenuDeLAnnee`, la projection de la provision d'impôt |
| Impôt du foyer | Celui de l'activité seule | 11 285 € | `detailImpotFoyer`, contrôlé contre `impotDuFoyer` |
| Impôt de chaque tranche | Tableau, personne seule seulement | Sur sa marche : 3 955 € à 11 %, 7 329 € à 30 % | idem |
| Taux moyen | Absent | 13,5 % | idem |
| CA avant la tranche du dessus | Absent | 129 644 € ; le plafond du micro arrive avant, dans 3 920 € | `caAvantTrancheSuivante`, `plafondMicro` |
| Revenu du foyer et plafond du libératoire | Le plafond seul | 83 589 € pour 59 158 € | `detailImpotFoyer`, `plafondRfrVersementLiberatoire` |
| Impôt du foyer, avec et sans libératoire | L'activité seule, autres revenus oubliés | 5 938 € et 11 285 € | `comparerRegimes` |
| Micro et réel : ce qui reste, seuil | Refusé sous l'ACRE | 4 794 € de plus au micro ; le réel gagne à 10 842 € de frais | `comparerMicroEtReel` |
| CFE de l'année | Après recopie de l'avis | ≈ 77 € : 421 € × 17,83 %, plus 3 % de gestion | `estimerCfe`, `montantCfe` |
| Chiffre d'affaires de référence de la CFE | N−2 tel quel | 36 800 € : 27 600 € en 9 mois, ramenés à 12 | `caDeReferenceCfe` |
| CFE de l'an passé, de l'avis, de l'an prochain | L'avis | 0 €, 214 €, ≈ 79 € | `estimerCfe`, les échéances |

## Lot 95 — La page Factures en trois parties (22/12)

Relevé sur le jeu d'essai au 15/12, année 2026.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Facturé sur la période | Absent : le recouvrement le disait dans sa note | **77 160 €**, 13 factures, hors taxes | `bilanDe`, somme des trois parties |
| Payé | Tuile « Encaissé », et son taux dans la tuile « Recouvrement » | **68 160 €, 88 %** : le montant et sa part ensemble | `bilanDe` |
| À encaisser | Tuile | Le montant de « Tu attends le paiement », **9 000 €** ; « reste X € » sous « Payé » dès qu'un retard s'y ajoute. Le même total que la Trésorerie (test) | `bilanDe`, comme `encoursDe` |
| En retard | Tuile et filtre | Dans « Un souci » : le nombre, et le montant quand la partie contient autre chose | `bilanDe` |
| TVA à ta charge à fixer | L'état « Encaissée sans TVA », sans total | 2 factures, **2 000 €**, et le montant de chacune sur sa ligne | `tvaDueNonPortee`, `partsDe` |
| Délai habituel, dossier qui traîne | Note de la tuile | **26 jours**, la moyenne seulement quand elle s'écarte | `recouvrementDe` |
| Nombre de factures par état | Pastilles des filtres | Sous le nom de chaque partie | `bilanDe` |
| Annulées | Mêlées à la liste | 1 facture, 1 500 €, hors du total | `bilanDe` |
| Montant par client et par mission | Absent | Dans le filtre, du plus grand au plus petit | `choixDuFiltre` |
| Impayées d'une autre période | Dans « Tout », ouvert par défaut | Une ligne : leur nombre et leur montant | `impayeesAilleurs` |
| Hors taxes et TTC d'une facture | TTC en tête, HT dessous | **HT en tête**, comme les totaux ; le TTC dessous au bureau, au détail sur téléphone | `montantsDeLaFacture` |

## Lot 96 — La page Clients (22/12)

Relevé sur le jeu d'essai au 15/12, année 2026.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Facturé de l'année, HT | Absent | **77 160 €**, dont 72 960 € (95 %, 11 factures) et 4 200 € (5 %, 2 factures) | `vueClients` |
| Il te doit | HT seul, avoirs et brouillons compris | 7 200 € HT, 8 640 € TTC, attendus le 31 décembre ; 1 800 € et 2 160 € | `vueClients`, statuts de `suivre` |
| Il paie en | 31 j, 99 j au pire (un avoir compté) | **27 jours, 31 au plus long** ; 26 et 26 pour l'autre | `delaisParClient`, corrigé |
| Date probable de paiement | Absent | 26 décembre ; 6 janvier 2027 | émission + délai habituel |
| Jours pour payer, facture par facture | Absent | 12 barres (10 au téléphone) face à la date prévue | mêmes factures que la médiane (test) |
| TVA à ta charge, par client | Facture par facture | 2 000 € sur 2 factures | `tvaDueNonPortee`, `partsDe` |

## Lot 99 — La Synthèse en une page (22/12)

Relevé sur le jeu d'essai au 15/12/2026. Remplace les lignes du lot 72 sur le
revenu retenu et la mensualité.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Revenu retenu par mois | 1 518 € ou ≈ 2 950 € (÷ 12) | **3 303 €** (20 mois) ou **2 024 €** (avis 2025, 9 mois) | `revenuDepuisLeDebut`, `revenuDesAvis` |
| Ancienneté | 21 mois | **20 mois** révolus | `moisRevolus` |
| Carnet de commandes | 0 j · 0 € d'un côté, 115 j · 57 190 € de l'autre | **115 j · 57 190 €** partout | `planningDe` |
| Mensualité au plus | ≈ 1 382 € et ≈ 1 033 € | Une seule, dans Emprunter : 35 % du revenu retenu | `financer` |
| Capacité de rémunération par mois, par exercice | Absent | 2 386 €, 4 049 €, 4 423 € prévus | `beneficeNetEntre`, mois entiers |
| Prévisionnel 2027 | Absent | 92 116 € de CA, 66 828 € avant impôt, 53 081 € après | `previsionnelDe` |
| Occupation, tarif moyen, CA moyen par exercice | Absent | 76, 83 et 80 % ; 480, 484 et 500 € ; 3 067, 6 589 et 7 676 € | `exercicesDe` |
| CA et bénéfice net de chaque mois | Bénéfice seul, sur deux ans | Les deux, du réalisé au prévisionnel, avec une moyenne par année et l'unité dans le cadre | `moisDesExercices` |
| Prêt, mensualité, endettement, capacité d'emprunt | Capital et budget | Du prix à l'endettement | `calculs/financement` |

## Lot 113 — Le relevé se rapproche seul (23/12)

| Nombre lu | Avant | Après | Source |
|---|---|---|---|
| Lignes rapprochées automatiquement | « N lignes rangées, à enregistrer » | Leur nombre, une fois écrites, à l'import et à l'ouverture | `rapprocherLesSures` |
| Lignes à confirmer | Toutes les lignes rangées | Les seules factures encore dues que le relevé montre payées | `vueDesQuestions().rangees` |
| Écart avec la banque | Absent dès qu'une ligne précédait le solde de départ | Toujours lu ; ses causes sont nommées : questions, dépenses absentes du relevé | `ecartAvecLaBanque`, `saisiesAbsentes` |
| Solde | Comptait les mouvements d'avant le solde de départ | Ne les compte plus : ils y sont déjà | `soldeDerive` |
| Échéance réglée | Au montant noté | Au montant débité, quand il n'en diffère que de l'arrondi à l'euro | `rapprocherLesSures` |
| Impôt provisionné | Gardait un acompte payé depuis le compte personnel | Le déduit du virement qui l'a financé | `echeancesDuComptePro` |
| Achats sans catégorie | Absent | Leur nombre, et le total TTC par commerçant | `achatsAClasser` |
| Pas sur ton relevé | Absent | Le total TTC, puis chaque groupe avec son nombre et sa date | `saisiesAbsentes` |

## Lot 112 — Le relevé rangé par rubrique (23/12)

| Nombre lu | Avant | Après | Source |
|---|---|---|---|
| À vérifier (Relevé, Trésorerie, Pilote) | « À toi de dire » : toutes les lignes sans réponse | Les seuls doutes. À l'essai de la planche, sur 86 lignes fictives : 3 questions au lieu de 57 | `vueDesQuestions` |
| Lignes rangées, à enregistrer | Absent | Leur nombre et leurs mois, « 15 lignes rangées, de septembre à décembre » ; le même au Pilote | `vueDesQuestions().rangees` |
| Prévu et passé, par rubrique | Absent | Deux montants TTC par rubrique et par mois, l'écart quand il existe | `releveDuMois` |
| Rentré, sorti, dans le mois | Absent | En tête du mois | `releveDuMois` |
| « Dont impôt » d'un virement | Demandé à la main | Écrit sur la seule rémunération, déduit de l'habitude | `partageDuVirement` |
| « N à une pièce, N versements… » de l'année | Un compte de lignes réglées | **Retiré** : chaque rubrique dit son montant, ce que ce compte ne disait pas | — |
| Pas encore passé | Une liste d'état | Un pli sous le mois, avec le nombre | `attendus` |
| Solde, « à toi », provisions | — | Inchangés tant que « Enregistrer » n'est pas pressé | `solde`, `etatPilote` |

## Lot 111 — Le rapprochement du relevé (23/12)

Relevé sur le jeu d'essai au 15/12, deux virements vers l'autre compte ajoutés.

| Nombre lu | Avant | Après | Source |
|---|---|---|---|
| À toi de dire (Relevé, Trésorerie, Pilote) | Un compte de lignes | Un compte de **questions** : deux virements d'un même paiement n'en font qu'une ; leur total « à expliquer » dessous | `vueDesQuestions`, une seule source |
| Pas encore passé | Absent | Le nombre de ce qui est attendu, puis chaque date et montant ; « TTC », « estimé » ou « montant à venir » écrits | `attendus` |
| C'est rapproché | Lignes de l'année | Inchangé ; un regroupement se lit d'un bloc et compte ses lignes | `lignesReglees` |
| Sur ton autre compte | Absent | Sous le solde, ce qui y a été viré et n'a encore rien payé | `resteSurLAutreCompte` |
| Solde, après deux virements de 4 900 € qui ont payé 4 811,56 € | 34 695 € | **29 883 €**, dont 88,44 € sur l'autre compte | `solde` |
| À toi, au même moment | 13 750 € | **13 750 €** | `etatPilote` |
| À toi fin janvier, après avoir payé le T3 en décembre | −2 490 € | **2 108 €**, comme avant le paiement | `faitsAu` |
| Dépenses prévues, mois par mois | Une moyenne | Ce qui revient, à sa date et à son nom ; la moyenne pour le reste | `depensesPrevues` |
| Écart avec la banque | Un virement qui dort sur l'autre compte faisait un écart | Il n'en fait plus | `ecartAvecLaBanque` |

## Lot 110 — La page Missions (23/12)

| Nombre lu | Avant | Après | Source |
|---|---|---|---|
| Planifié jusqu'au | Absent : « Couvert, sans date de fin » | Le dernier jour posé d'une mission signée, et dans combien de temps | `etatDuCarnet().dernierJour` |
| Reste à produire, jours signés | Tuile « Carnet de commandes » | Bandeau, « HT » écrit | `etatDuCarnet().carnet`, inchangé |
| Reste à produire de chaque mission, en jours et en € HT | Absent | Fiche ; liste au téléphone | `valeurDuReste`, la somme des lignes fait le bandeau |
| Le même, par client final | Absent | Fiche d'une mission à plusieurs clients | `LigneDuCarnet.parClient` |
| Prochaine fin de mission ; prospects et leurs jours | Phrases sous la frise ; filtre | Bandeau | `echeance`, `joursCommandes` |
| Jours et occupation, mois par mois | Occupation du mois seul, tendance sans valeurs | Les douze mois, passés ou à venir : jours et % | `douzeMois`, par `moisEnChiffres` comme le Planning |
| Barre d'une mission | Ses dates | Ses jours posés ; hachuré quand elle est ouverte sans jour | `LigneDuCarnet.suites` |
| Jours par semaine de chaque période | Formulaire seulement | Sur la barre du client final | rythmes |
| Tarif à venir | Formulaire seulement | Fiche, « 500 € dès le … » | rythmes |
| Facturé, encaissé, reste à encaisser, jours faits | Tableau | Fiche, « HT » écrit | inchangés |
| Facturé des missions closes | Absent | Sur le pli « Terminées », une facture partagée comptée une fois | `factureDesCloses` |

Retirés : la courbe des douze derniers mois d'occupation (‹ les montre avec leurs valeurs) et la courbe des jours signés.

## Lot 109 — Un état à la fois (23/12)

Aucun nombre ne change ni ne disparaît : même source, autre place.

| Nombre lu | Avant | Après | Source |
|---|---|---|---|
| Total d'un état | À droite du titre de sa partie | Sur son bouton, toujours visible, avec HT, TTC ou l'unité | `Facturier.parties`, `etatAchats`, `comptesRendusDeLAnnee`, inchangés |
| Nombre de lignes, « dont en retard », « de TVA à vérifier » | Sous le titre | En tête de la liste montrée | idem |
| « en retard » de la prochaine déclaration, « dépassement prévu » du seuil | Sous le titre | Sur le bouton, en mots, et en tête de la liste | `synthese` |
| Lignes rapprochées de l'année, en Trésorerie | « 37 mouvements en 2026 », sous le titre | « 37 lignes » sur le bouton, la phrase en tête de la liste | `mouvementsBancaires` |

## Lot 108 — À qui va le compte rendu (23/12)

| Nombre lu | Avant | Après | Source |
|---|---|---|---|
| Jours d'un compte rendu | Par nom de client final, toutes agences additionnées | Par client facturé et client final ; réuni, les jours de la facture | `partsDuDocument`, `ventilerParFacturation` comme la facture |
| Total d'un état (« À envoyer ») | En jours | En documents : réuni et séparés compteraient deux fois les mêmes journées | `comptesRendusDeLAnnee` |
| « tâches écrites 4 semaines sur 5 » | Absent | Par client final, dans le document réuni | `notesCra` |
| Comptes rendus à envoyer, « Pour boucler le mois » | Un par client final | Ceux demandés chaque mois | `documentsDuMois`, `clotureDuMois` |

## Lot 106 — Le client d'une mission (23/12)

| Nombre lu | Avant | Après | Source |
|---|---|---|---|
| Nombre de clients, onglet Clients | fiches et noms des factures | et noms des missions, sauf perdues | `vueClients` |

## Lot 103 — Le contrôle final (23/12)

| Nombre lu | Avant | Après | Source |
|---|---|---|---|
| Carnet de commandes, Missions | « 1 mission », jours non comptés | 106 jours, 52 870 € | `etatDuCarnet` |
| Carnet de commandes, Synthèse (deux vues, PDF) | 115 jours, 57 190 € | 106 jours, 52 870 € | `etatDuCarnet`, par `planningDe` |
| Bénéfice net depuis janvier, détail d'« à toi » | la somme des mois, CFE répartie dès l'avis | celui de l'Analyse, l'écart dit en écart de provisions | `beneficeNetDeLAnnee` |

`src/integration/accord-des-ecrans.test.ts` compare ces montants, et « à toi »,
provisionné, encaissé, projeté, à encaisser, d'une page à l'autre à sept dates.

## Lot 105 — L'import du relevé, au téléphone (23/12)

Aucun nombre ajouté, retiré ou déplacé : un bouton de plus sur la rangée du titre.

## Lot 100 — L'accord des montants entre écrans (22/12)

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Reste à payer de l'année, à l'Analyse | 21 028 €, contre 20 945 € provisionnés à la Trésorerie | **20 945 €**, et « 83 € payés en moins que le calcul » | `chargesDeLAnnee(…).reste` ; accord avec `resteASortir` tenu par un test |

## Pilote, deuxième dessin (22/12)

Relevé sur le jeu d'essai au 30/11, puis au 15/12.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Chiffre de tête | À toi sur la facture reçue, 4 322 € | **Ce qui reste à te verser, 421 €** ; les 4 322 € au-dessus de la barre | `facturesRecuesDuMois` (`reste`) |
| Barre de la facture reçue | Quatre parts | La part « à toi » en morceaux : 3 000 € versés, 901 € d'avoir, le reste | la même |
| Reste du mois d'avant | Absent | **421 €** au 15/12 | `facturesRecuesDuMois` (`precedent`) |
| Disponible, dû | 13 750 € et 21 095 € | Les mêmes nombres, « à toi » et « provisionnés » | `etatPilote` |
| Argent jusqu'en | Absent | **≈ mars 2028**, le mois que dit la Trésorerie | `selecteurs.moisParMois` (`relais`) |
| Verdict du seuil au téléphone | « seuil de CA proche », à 85 % de l'encaissé | Celui du bureau : la prévision | `plafondDeLAnnee` |
| Échéance déjà au relevé | « Payer », 214 € | « Vérifier », 214 € | `echeancesAuReleve` |

## Lot 102 — Achats (22/12)

Relevé sur le jeu d'essai au 15/12, année 2026.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Dépensé | 0 € à l'ouverture (mois en cours) | **1 472 €**, 5 achats, l'année à l'ouverture | `pageAchats` |
| TVA récupérée | « TVA déductible » ; un billet de train avec sa pièce comptait | **160 €** ; un billet ne compte jamais, un « Déplacement » pas avant la réponse | `tvaDeDepense` |
| TVA à autoliquider d'un redevable | 12,00 € | **14,40 €** due et déduite, 20 % de 71,98 € | `tvaDeDepense`, `baseHtAutoliquidee` |
| Sans pièce | Tuile, plus trois rappels | 1 sur 5 ; le groupe porte 88,00 € | `pageAchats` |
| Répartition par poste | Absente | Matériel 960 €, assurance 310 €, logiciels 114 €, transport 88 € ; du plus grand au plus petit | `pageAchats` |
| À rapprocher | Tuile : relevé et dépenses mêlés | Deux groupes, « Pas encore notés » et « À vérifier », et leur montant | `pageAchats` |
| En ordre | Absent | 1 383,98 €, 4 achats | `pageAchats` |

## Lot 101 — La Trésorerie, « Ton compte » (22/12)

Relevé sur le jeu d'essai au 30/11. Aucun nombre du lot 90 n'est retiré.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Ce qui entre, ce qui sort dans un mois à venir | Une ligne « reste de novembre −5 321 € » mêlée aux dépenses | **+8 640 €** et **−8 658 €**, chaque sortie nommée ; la CFP avec l'URSSAF, comme dans sa provision | `fluxDuMois` ; `entre − sort` est la balance de `compteDuMois` (test) |
| Balance du mois | Absente | −18 € en décembre | `compteDuMois` |
| Argent des questions du relevé | Un compte de questions | **88,80 €**, et 2 questions | `questionsDuReleve` |
| Écart avec la banque | Le montant, sans sa cause | Le montant, et sa cause quand les questions l'expliquent au centime | `Ecart` |
| Mouvements rapprochés | Une liste | Leur nombre, par sorte : à une pièce, versements, classés seuls | `Releve.lignes` |
| Provisions du mois choisi | Une barre unie | Les couleurs de l'anneau, du plus grand au plus petit | `partsEmpilees` |

## Lot 98 — Le Planning et le Compte rendu (22/12)

Relevé sur le jeu d'essai au 15/12, décembre 2026 sauf mention contraire.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| Occupation | 86 % : une demi-journée de congé retirait la journée entière | **84 %**, sur 18,5 jours | `joursTravaillables`, `moisEnChiffres` (même nombre à l'onglet Missions) |
| CA du mois, jours au planning | 7 440 €, 15,5 j | Inchangés, en tête de page | `moisEnChiffres` |
| Télétravail | Compté sur les seules demi-journées placées à la main | 33 % des jours précisés | `lieuxDuMois`, la lecture du compte rendu ; l'autre calcul est supprimé |
| Congés de l'année | Le mois en chiffres | En tête, avec la part du mois | `moisEnChiffres` |
| Faits, à venir, en trop, congés, libres | Absent | 9, 6,5, 0, 3,5 et 3 jours, sous une barre | `repartirJours` |
| Total de chaque semaine | Absent | À droite de la grille | `planningDuMois` |
| Jours et montant par client | Deux cartes | « Par client », du plus grand montant au plus petit | `clientsDuMois` |
| Jours en trop | Un nombre de jours | Chaque jour, et ce qu'il porte ; quatre en avril | `clotureDuMois` |
| Étapes faites de la clôture | Le compte rendu « fait » dès que les lieux étaient dits | Fait quand il est envoyé à chaque client | `clotureDuMois`, `suiviCra` ; le Pilote lit le même |
| Jours et état de chaque compte rendu | Quatre derniers mois | L'année, par état, avec la date de la dernière étape | `comptesRendusDeLAnnee` |

## 23/12 — Lot 104, hors taxes ou TTC

Relevé sur le jeu d'essai au 15/12, ses deux factures sans TVA fixées « à ta charge ».

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| CA projeté face au seuil micro | 79 680 € | **77 680 € HT**, le même qu'au Simulateur | `chiffreParMois`, `seuilsDeLAnnee` |
| Marge sous le seuil micro | 3 920 € | **5 920 € HT** | `plafondDeLAnnee` |
| Facturé par client, par mission | 77 160 € | **75 160 € HT**, comme Factures | `partsDe` |
| Total du livre des recettes, recouvrement | Au montant reçu | Hors taxes, comme l'export | `totaliser`, `recouvrementDe` |
| TVA encore dans le chiffre d'affaires | Absent | 2 000 €, avant de la fixer | `tvaSupposeeDesEncaissementsSansTva` |

## 23/12 — Lot 107, TVA due ou pas

Relevé sur le jeu d'essai au 15/12.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| CA encaissé HT au jour du passage | Absent | 41 760 € HT le 26 juin 2026 | `origineDuPassage` |
| Seuil dépassé, prorata compris | Absent | 41 250 € HT | `seuilsTvaPourAnnee` |
| Cumul HT, encaissement par encaissement | Absent | Un graphe en marches et un tableau | `origineDuPassage` |
| Encaissé hors du seuil de TVA | Compté dedans | À part, quand il y en a | `recettesDuSeuilDeTva` |

## 23/12 — Lot 114, des montants justes

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| « À toi », provision d'impôt | Tout acompte saisi, même de l'an prochain | L'impôt né de l'encaissé, moins ce qui est prélevé ou appelé dans le mois | `echeancesDues`, `estAcompteAVenir` |
| Solde prévu, sorties d'impôt | Le solde entier à l'automne | Les acomptes programmés, puis le solde qu'ils laissent | `soldeApresAcomptes`, `sortiesAVenir` |
| Solde prévu, sorties de TVA | Toute la TVA à la prochaine échéance | Chaque acompte et chaque CA3 à son montant, le reste à la déclaration qui solde | `tvaDatee` |
| Sorties de juin et de juillet, démonstration | 2 516,96 € et 4 154 € | 2 501,96 € et 4 169 € : 15 € de TVA encaissée en juin, déclarée en juillet | idem |
| Plafond micro, dossier de la banque | « dépassé » sur le projeté | « dépassement prévu », « dépassé » sur l'encaissé | `RegimeBanque.dejaDepasse` |
| Fin du carnet, Synthèse | Le dernier des douze mois du graphe | Le mois du dernier jour posé | `EtatDuCarnet.dernierJour` |

## 23/12 — Lot 119, foyer par année, PER, doublons, intérêts

| Nombre lu | Où | Source unique |
|---|---|---|
| Encore déductible, total, reste qui se perd, à verser d'ici le 31 | Réglages › PER, Pilote › Avant le 31 décembre | `etatDuPer` |
| Impôt en moins, trésorerie nette après | Réglages › PER | `effetDuVersement`, qui relance les calculs du Pilote |
| Nouveau plafond de l'an prochain | Réglages › PER | `plafondNeDe` : 10 % du revenu, entre 10 % du PASS et 10 % de huit PASS |
| Retenu en trop sur tes autres revenus | Analyse › Impôt | `retenuEnTropDe`, lu aussi par la provision et le détail par mois |
| Intérêts de ton compte | Relevé du mois | `releveDuMois`, rubrique `interets` |

## 23/12 — Lot 118, des termes comptables

Aucun calcul ne change, seuls les noms et l'ordre au Pilote.

| Avant | Après | Source |
|---|---|---|
| « Encore à te verser », en grand | « Bénéfice après impôt » de la facture en grand, « Reste à te verser » dessous | `facturesRecuesDuMois` : `aToi`, puis `reste.encoreVersable` |
| « À toi » (compte) | « Trésorerie nette » | `tresorerie.dispo` |
| Morceaux de la barre : versé, avoir, dépenses | Écrits sous « Reste à te verser » | `ResteDuMois` |

## 23/12 — Lot 117, la tablette

Aucun nombre ne change. Les deux graphes de « Ce que tu te verses » et de « Tes journées » se lisent l'un sous l'autre jusqu'à 1 100 px.

## 23/12 — Lot 116, repérer une erreur d'impôt

| Nombre | Où | Source |
|---|---|---|
| Ce que coûterait la case 5HY | Obligations › Revenus | `erreurCase5HY` : bénéfice après abattement × taux des prélèvements sociaux |
| Impôt sur le revenu calculé par FREEL | Obligations › Revenus, à côté de l'avis | `comparaisonAvis` : l'impôt du foyer entier, comme l'avis, pas la part de l'activité |
| Prélèvements sociaux attendus : 0 € | même tableau | l'activité les paie à l'URSSAF |
| Écart d'un prélèvement d'impôt avec le prévu | question du relevé | `prelevementAnormal` |

## 23/12 — Lot 115, CFE estimée et jours effectifs

Relevé sur le jeu d'essai au 15/12.

| Nombre lu | Avant | Après | Source unique |
|---|---|---|---|
| CFE provisionnée, sans avis de l'an passé | 0 € jusqu'en novembre | Un douzième par mois de la CFE estimée pour la commune | `cfeEstimee`, `cfeAuDouzieme` |
| Montant de l'obligation « CFE » | Vide sans avis | Estimé, et dit comme tel | `cfeEstimee` |
| Carnet de commandes, jours et euros | 106 jours, 52 870 € | **96,1 jours, 47 898 € HT**, congés retirés | `etatDuCarnet` |
| Jours par mois, carte « Douze mois » | Le planning posé | inchangé : seuls les congés posés s'en retirent | `joursSignesDesMois` |

## 23/12 — Lot 120, la connexion

Aucun nombre ajouté, retiré ni recalculé.

## 24/12 — Lot 122, inviter et supprimer son compte

| Nombre | Où | Ce qu'il compte |
|---|---|---|
| Inscrits sur invités | Réglages › Compte, « Invités » | Les adresses de la liste dont le compte est créé ET confirmé, sur toutes les adresses de la liste |

## 23/12 — Lot 121, le démarrage guidé

| Nombre | Où | Ce qu'il compte |
|---|---|---|
| Jours, à facturer, payé vers le | Démarrage, mission, « Ce que ça donne » | Les jours du mois prochain selon le rythme saisi, jours fériés retirés, fois le tarif HT ; la date au délai du client |
| Choses à renseigner | Pilote, en tête | Les questions du démarrage encore sans réponse |
| Payé en (délai habituel), nombre de clients | Factures, Clients | Les totaux repris n'y entrent plus : ils donnaient « 0 jour » et un client « Encaissé avant FREEL » |
| Encaissé par rapport à l'an passé | Pilote, Analyse | Ne s'affiche plus quand rien n'est connu de l'an passé : l'écart valait tout l'encaissé |
| Cotisations payées, en retard | Analyse | Une période déclarée avant FREEL compte payée |

## 23/12 — Lot 123, prévu et payé

| Nombre | Où | Ce qu'il compte |
|---|---|---|
| À payer, d'après tes encaissements | Prévu et payé | URSSAF : cotisations et CFP de chaque mois encaissé HT, au taux du mois, comptées à la date limite, ou au jour du paiement s'il est venu avant. Impôt : celui de l'activité, aux dates officielles du solde |
| Vraiment payé | Prévu et payé | Les échéances payées et les prélèvements du relevé, chacun une fois |
| Payés en trop, pas payés, payés en moins, sans mois | Prévu et payé, grand chiffre | La somme des écarts d'un même sens. Deux sens ne s'additionnent pas : 700 € de trop et 700 € manquants ne font pas zéro |
| Prélevés en trop, puis après le prochain prélèvement | Prévu et payé, impôt | Le payé moins le dû à ce jour ; la même chose une fois les prélèvements programmés partis |
| Erreurs probables | Pilote | Le nombre d'écarts sans réponse, hors ceux que FREEL explique ou que « En retard » dit déjà |

Graphe ajouté : deux cumuls en **escalier**. Une ligne en biais aurait fait croire à un paiement un peu chaque jour, et croisé l'autre courbe là où rien ne se passe.

## 24/12 — Lot 124, Factures à l'encaissement

| Nombre | Où | Ce qu'il compte |
|---|---|---|
| Encaissé (remplace « Facturé » et « Payé ») | Factures | L'argent reçu dans la période, HT : l'encaissé de l'Analyse, tenu à sept dates par `accord-des-ecrans` |
| À encaisser | Factures | Tout ce qui n'est pas payé aujourd'hui, toutes années ; la note dit le retard |
| Part payée, en % | — | Retirée : elle rapportait un encaissé à un émis |
| Payé en (délai habituel) | Factures | Les factures payées dans la période, et non plus émises dans la période |
| Barre et montants des états | Factures | Payées dans la période, plus tout ce qui reste dû |

## 26/12 — Lot 126, le solde calé sur le relevé

| Nombre | Où | Ce qu'il compte |
|---|---|---|
| Solde | Pilote, Trésorerie, Synthèse, courbes | Départ, toutes les lignes du relevé, et les faits que le relevé ne peut pas encore montrer |
| Reçu, à confirmer | Pilote, Trésorerie | Les rentrées du relevé sans réponse, hors trésorerie nette |
| FREEL / Ta banque / Écart | « Compare avec ta banque » | Au jour de la dernière ligne, lignes écartées comprises : ce que la banque affiche |
| Écarts de provisions, par charge | Trésorerie, Mois par mois | Provision d'avant, plus ce que le mois fait naître, moins ce qui est payé, moins la provision de fin de mois ; la somme redonne l'écart |
| Écart avec la banque (ancien) | — | Retiré : il disait les lignes sans réponse, que le solde compte |

## 28/12 — Lot 139, l'Analyse après les retours

| Nombre | Où | Ce qu'il compte |
|---|---|---|
| Versable et versé, en moyenne | « Ce que tu te verses », en tête et en travers du graphe | Les moyennes des mois finis ; au moins deux mois finis pour tracer une ligne, aucune par exercice |
| « +0,5 » | Au-dessus d'un mois trop versé | Le versé moins le versable |
| « Échéance dans 16 jours » | Carte « À encaisser, HT » | La plus proche échéance d'une facture envoyée, pas encore en retard |
| Prévu, par mission | Volet « D'où vient le prévu » | Jours × tarif ; missions moins congés font le prévu |
| CA encaissé par client | « Tes journées » | HT, sur la période ; la somme est l'encaissé, au centime. Les jours sont ceux que le montant paie |

## 28/12 — Lot 134, un seul chiffre d'affaires

| Nombre | Où | Ce qu'il compte |
|---|---|---|
| Entré, TTC | Analyse, « Ce qui entre et ce qui sort » | Tout ce qui est arrivé, TVA comprise ; dessous, le CA HT encaissé et la TVA qu'il contient |
| Chiffre d'affaires HT | Simulateurs | `caDeLAnnee` : projeté au 31 décembre, avec l'encaissé et l'attendu écrits dessous ; encaissé pour une année close |
| CA de l'année, encaissé et projeté | Pilote, Analyse, Synthèse, seuils | `caEncaisseEntre` et `caDeLAnnee`, seules additions |
| Seuil de l'an passé | Analyse, volet du seuil ; Synthèse ; Frais réels | Celui de l'année dont le régime se joue : 83 600 € pour 2025, et non 77 700 € |

## Lot 128 — La commune de la CFE (28/12)

Aucun nombre ne change ; la commune retenue (`trouverCommuneCfe`) se lit sur sa ligne.

## 28/12 — Lot 129, voir le mot de passe

Aucun nombre ni graphe ajouté, déplacé ou retiré.

## 28/12 — Lot 136, Achats par catégorie

| Nombre | Où | Ce qu'il compte |
|---|---|---|
| Ce qui revient | Achats, en-tête | Le TTC payé sur la période des achats suivis, ou vus deux mois voisins à 1 € près, hors restaurant. Remplace « de dépenses récurrentes sur la période » |
| … par mois en ce moment | Sous le précédent, et en tête de « Ce qui revient » | Le coût annuel de ce qui est en cours aujourd'hui, divisé par douze : une RC Pro annuelle y compte pour un douzième |
| Ponctuel | Achats, en-tête | Dépensé moins ce qui revient |
| Mois par mois | Graphe | Le TTC de chaque mois de l'année, en deux parts ; « Tout » montre les douze derniers mois. Les mois hors de la période choisie sont estompés |
| Moyenne | Trait pointillé | Sur les mois commencés, depuis le premier achat noté : ni les mois à venir, ni ceux d'avant FREEL |
| Par catégorie | Barres, du plus gros au plus petit | Le TTC de la période et sa part. La somme redonne « Dépensé » (test). Remplace la barre par poste, qui fondait les petites en « autres » |
| Par an, changement de prix | « Ce qui revient » | Montant fois le rythme ; écart avec le montant d'avant, sur un an. Payée une seule fois : « rien à comparer » |

## 28/12 — Lot 135, le thème dans la barre du haut

Aucun montant nouveau. Le nombre de dépenses qui reviennent (celles en cours) se
lit sur sa propre ligne de Réglages › Trésorerie ; le nombre de lignes classées
seules remplace « n règles ».

## 28/12 — Lot 130, payée en avance ou en retard

| Nombre | Où | Ce qu'il compte |
|---|---|---|
| Jours en avance, en retard | Factures, chaque facture payée | Date de paiement moins échéance affichée (`ecartDePaiement`) ; zéro se dit « le jour prévu » |
| En avance, le jour prévu, en retard | Factures, tête de « C'est réglé » | Le nombre de factures de chaque cas, sur la liste affichée, filtres compris ; leur somme peut être sous le nombre de factures payées quand l'une n'a pas d'échéance |
| Payé en (délai habituel) | Factures | Inchangé : de l'émission au paiement, pas de l'échéance au paiement |

## 28/12 — Lot 141, Clients ouvre sur l'année

Montants du jeu d'essai au 15/12, un second client final ajouté pour l'anneau.

| Nombre | Où | Ce qu'il compte |
|---|---|---|
| Encaissé en 2026, 72 480 € HT | Clients, total de la liste | `caEncaisseAnnee`, le chiffre d'affaires de tous les écrans. Remplace « Facturé en 2026 », 77 160 € par date d'émission |
| Encaissé par client, et sa part | Clients, liste et fiche | HT, à la date du paiement, remboursements déduits ; leur somme et « Encaissé avant FREEL » font le total |
| En moyenne par mois, 6 589 € HT | L'année | L'encaissé des mois entiers, depuis le début de l'activité |
| À encaisser, 9 000 € HT, 10 800 € TTC ; payé en, 26 jours | L'année | Le bilan de l'onglet Factures (`bilanDe`), même calcul |
| Mois par mois, douze barres | L'année | Encaissé net par mois ; en pointillés l'attendu au mois de l'échéance, ou ce mois-ci s'il est en retard ; une phrase dit les remboursements |
| Qui te fait travailler, anneau | L'année | `encaisseParClientFinal`, ou l'encaissé par client facturé ; même total |
| Ses clients finaux, anneau | Fiche d'une agence qui en a plusieurs | Le même partage, pour elle seule |
| Attendus, et trois derniers reçus | L'année, Paiements | Jours avant l'échéance ; écart de paiement (`ecartDePaiement`) |

## 28/12 — Lot 140, les missions par année

| Nombre | Où | Ce qu'il compte |
|---|---|---|
| Au planning, déjà faits, congés à poser, pas comptés, à produire | Missions, sous les mois | Une année civile ; la soustraction tombe juste, et « à produire » est la somme des fiches |
| Jours et montant HT par année | Fiche | Les jours à venir de la mission, au tarif de chaque date |
| Congés déjà retirés | Fiche | Congés posés sur ses jours, plus sa part des congés de Réglages à poser |
| Jours et part des jours ouvrés, par mois | Missions | Inchangés ; janvier à décembre, le « % » passe dans le titre |

## 28/12 — Lot 137, le mode démo et le premier envoi

| Nombre | Où | Règle |
|---|---|---|
| Missions, factures, dépenses à envoyer | Fenêtre du premier envoi | Le compte de chaque liste du dossier ; un zéro ne s'écrit pas |

Aucun autre nombre ni graphe ajouté, déplacé ou retiré.

## 28/12 — Lot 142, la démo en chiffres ronds

Aucun indicateur ajouté ni retiré ; seuls les chiffres fictifs de la démo changent.

## 28/12 — Lot 138, le mois en cascade

| Nombre | Où | Ce qu'il compte |
|---|---|---|
| Rentrées, versé, impôts et cotisations, dépenses, à vérifier | Trésorerie, Mois par mois | Ce que le solde retient à la fin du mois et ne retenait pas à la fin du mois d'avant, TTC |
| Balance | Trésorerie, Mois par mois | Leur somme : solde de fin de mois moins celui d'avant |
| Mis en provisions / Pris sur tes provisions | Trésorerie, Mois par mois | Ce que le mois a mis de côté, moins ce qu'il a payé ; les deux se lisent dessous |
| Trésorerie nette | Trésorerie, Mois par mois | Balance, provisions et « à confirmer » ôtées : l'écart entre les deux trésoreries nettes du graphe |
| Provisions du mois, part par part | Sur la barre (k€) et sous le graphe (€) | Les parts de l'anneau, à la fin du mois choisi |

La cascade refusée au §5.5 allait du chiffre d'affaires à un « net » que le micro-BNC ne définit pas. Celle-ci ne montre que de l'argent passé sur le compte, et retombe sur le solde de la banque.
