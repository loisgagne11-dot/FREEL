# FREEL — mémoire de projet

Poste de pilotage d'un indépendant en micro-BNC. L'application vit dans `app/`
(Vite + React 19 + TypeScript strict). `index.html` à la racine est **l'ancienne
version, à conserver** : elle sert de référence fonctionnelle, elle ne se
supprime pas.

## La référence visuelle : `docs/design/direction/`

**Avant de dessiner ou de modifier un écran, regarder la maquette correspondante.**
Le propriétaire a retenu le 13/11 la direction « Calme, graphiques retravaillés » :
ses quatre thèmes tels quels, un dessin plus fin. `docs/design/DIRECTION-VISUELLE.md`
dit les règles ; `docs/design/direction/` porte les maquettes, leur feuille de
style — qui fait foi pour les mesures — et leurs captures.

```
cd app && node scripts/capturer-direction.mjs              # calme, + planche en nuit
cd app && node scripts/capturer-direction.mjs --mode=tous  # les quatre thèmes
```

Un écran sans maquette se dessine d'après la planche et les règles, **et se
soumet au propriétaire avant d'être codé** : deux directions ont été écartées
avant celle-ci, sur l'allure seule.

### Le handoff : mémoire, plus référence

`docs/design/captures/` rend chaque écran du handoff produit avec Claude Design
(`INDEX.md` fait la correspondance). Il n'est plus la référence de style depuis
le 12/11 ; il sert à retrouver ce qu'un écran montrait. La leçon qu'il a donnée
vaut toujours pour les maquettes : **une image contredit ce que la lecture du
code laisse supposer.** Elle l'a fait plusieurs fois :

- l'écran Argent porte **un graphe combiné entrées / sorties / solde**, pas deux
  graphes de barres séparés ;
- la répartition du solde est un **donut**, avec la phrase explicative et les
  montants à côté — pas seulement une barre segmentée ;
- l'échéancier est une **frise** avec repère « auj. », pas une liste groupée ;
- la capacité de versement se lit **versé à l'intérieur de la barre de
  capacité**, pas en deux barres côte à côte ;
- le rythme d'une mission se saisit **une ligne par mois**, avec jours et CA
  calculés en regard.

Les captures, celles des maquettes comme celles du handoff
(`node scripts/capturer-handoff.mjs`), ne se retouchent pas à la main : elles
cesseraient de dire la vérité sur le fichier dont elles sont tirées.

## Les trois axes de contrôle

Un écart ne se voit que si quelque chose le cherche. Trois inventaires, dont les
unités sont différentes :

| Document | Unité |
|---|---|
| `docs/AUDIT-REDESIGN-V1.11.md` | l'écran et sa conformité au design |
| `docs/AUDIT-ANCIENNE-VS-NOUVELLE.md` | la fonction — écran, action, module |
| `docs/AUDIT-GRAPHES-ET-INDICATEURS.md` | **un nombre que l'utilisateur lit à l'écran** |

Le troisième existe parce que les deux premiers ne pouvaient structurellement
pas voir un indicateur perdu à l'intérieur d'un écran existant : l'écran est là,
le magasin est câblé, les tests sont verts, et le chiffre a disparu.

**Les tenir fait partie du lot, pas de l'après.** Les lots B et C ont été livrés
et fusionnés pendant que les trois documents restaient datés du lot A : sept
visualisations et six indicateurs y manquaient, et une ligne se contredisait avec
sa propre section « reste à faire ». Un inventaire qu'on ne met pas à jour au
moment de la livraison ne signale plus rien — il devient la photographie d'un état
passé, et la seule chose qu'il garantit est qu'on cessera de le consulter.

## Livrer

Un lot n'est fini que quand les cinq sont vrais :

1. `cd app && npm run verifier` est vert ;
2. les captures sont regénérées et **relues** ;
3. les trois inventaires portent ce que le lot a changé ;
4. le contrôle visuel est passé sur les écrans touchés ;
5. `docs/LISTE-DE-SORTIE.md` porte ce que le lot a changé.

**Une PR par lot, ouverte au premier commit.** Quatre lots empilés sur une
branche dont la PR fusionne en cours de route se retrouvent sans PR ouverte :
plus rien ne les porte en revue, et c'est arrivé au lot C. Ne rien proposer à la
fusion qui ne soit fini au sens ci-dessus — et le dire explicitement quand ça
l'est.

`docs/VISION-PRODUIT.md` dit à quoi sert le produit ; s'y référer avant
d'arbitrer entre deux conceptions. Ce qui reste à faire vit dans
`docs/LISTE-DE-SORTIE.md`, et nulle part ailleurs. `docs/GLOSSAIRE.md` donne
le nom de chaque notion d'argent et ce qu'elle compte : un écran n'en emploie
pas d'autre (décision 38).

## Invariants

1. Les faits seuls sont stockés. Toute valeur dérivée se calcule dans un
   sélecteur — jamais persistée.
2. Les statuts sont dérivés, jamais stockés.
3. `Resolution<T>` (`publie | hypothese | refuse`) sur toute donnée qui engage :
   on s'abstient plutôt que d'inventer un taux ou un seuil.
4. Une source unique par notion. Deux calculs concurrents finissent par ne pas
   tomber d'accord.
5. Le schéma est versionné et **refuse** une version postérieure au lieu de la
   raboter. Une migration **descend jusqu'où les champs ont bougé** : une fusion
   de surface ne comble pas un champ apparu dans un élément de liste.
6. **Aucune donnée personnelle dans le dépôt.** Il est public. Les données de
   démonstration portent des valeurs manifestement factices. `tests/smoke-test.js`
   balaie le dépôt entier — y compris `docs/design/`, y compris les `.jsx`.
   Il reconnaît des **formes** (SIRET, IBAN, TVA, courriel hors domaine fictif) ;
   un prénom n'a pas de forme et lui échappe : à vérifier à l'œil.
7. Les budgets de performance ne se relèvent pas. Quand un budget dépasse, on
   **extrait** le module qui n'a rien à faire dans le lot.

## Sécurité

L'application va être publiée (décision 21). `docs/AUDIT-SECURITE.md` porte les
constats ; les lots 56 à 62 de la liste de sortie, ce qui reste. Cinq règles,
qui valent pour tout lot :

1. **Rien d'externe à l'exécution.** Ni CDN, ni traceur, ni police distante. La
   politique de contenu de `app/index.html` est le garde-fou, et elle ne
   s'assouplit pas plus qu'un budget ne se relève : on change le code, pas elle.
2. **Ce qui vient d'un fichier ou du réseau est hostile.** Validé par le schéma
   à l'entrée ; échappé à la sortie, selon la sortie — HTML, CSV, XML, adresse.
   Un libellé de relevé bancaire est choisi par un tiers.
3. **Aucun secret dans une page servie.** Ni clé de service, ni adresse de
   projet dans le dépôt. La clé publique ne protège rien : ce sont les règles
   d'accès qui protègent, et la sonde qui le constate.
4. **Le SQL est exécuté par l'utilisateur lui-même.** L'application constate
   par relecture ; un « succès » du serveur ne prouve rien (lot 25).
5. **L'ancienne version ne se supprime pas, elle se bride** — sur la copie
   publiée, jamais sur l'original.

## Vérification

`cd app && npm run verifier` enchaîne : typecheck, tests, build, câblage,
budgets, responsive, index, confidentialité, migration, vitesse, accessibilité (clavier et noms), fonctions clés (import, relevé, factures, compte rendu, synchronisation, accord des montants), fuites.
Aucun travail n'est fini avant qu'il soit vert.

La mutation est la preuve : après avoir corrigé un calcul, inverser la
correction doit faire échouer un test nommé. Sinon le test ne tient rien.

## Langue

Le code, les commentaires, les commits et les libellés sont **en français**.
Les commentaires disent *pourquoi*, avec le contre-exemple qui a motivé la
décision — pas *ce que* fait la ligne suivante.

**L'application tutoie.** C'est la voix du handoff — « Ton argent », « Tu peux
te verser », « Rien ne réclame ton attention » — et celle d'un outil personnel
qu'on ouvre tous les matins. Arbitré le 20/08 ; l'application vouvoyait jusque-là
et la passe a été faite d'un coup, sur les 31 fichiers concernés.

**Une exception, et une seule : ce qui part chez le client.** `relance.ts` écrit
des lettres de relance et des mises en demeure adressées au client, pas à
l'utilisateur. Elles vouvoient, et c'est le contraire d'une incohérence — une
mise en demeure tutoyée ne vaut rien.
Le courriel qui accompagne un compte rendu (`courrielCra.ts`, lot 44) part
chez le client lui aussi : il vouvoie.

Le piège de cette passe : un `vous` de politesse et un `vous` pluriel ne se
distinguent par aucune expression régulière, et `votre` s'accorde en genre avec
ce qui suit. Elle se relit à l'œil, jamais au `sed`.

## Règles du propriétaire (valent pour toute session, y compris après un résumé de contexte)

**Façon de travailler**

1. **Le conseiller (Opus) valide avant tout.** `.claude/settings.json` règle `advisorModel`. L'appeler avant de s'engager sur une approche (architecture, calcul fiscal ou comptable, design), quand on bloque, et **avant de déclarer un lot fini** : rien n'est proposé à la fusion sans son accord. Pas à chaque étape.
2. **Économie de jetons.** Lire par extraits, ne pas relire ce qu'on vient d'écrire, tests ciblés pendant le travail, `npm run verifier` complet (plus de 120 s : en arrière-plan) seulement avant de livrer. Les sous-agents de `.claude/agents/` (expert-plan, executant, controleur-visuel, controleur-adherence) sont permis quand ils servent ; pas sans nécessité.
3. **Parler le moins possible.** Ne signaler que : une question, un besoin du propriétaire, un blocage, et « tu peux fusionner la PR n° N ». Pas de comptes rendus d'étape.
4. **Dérouler `docs/LISTE-DE-SORTIE.md` dans son ordre**, jusqu'à ce que l'application soit finie sur le design ET les fonctions. Faire le plus utile et le plus ergonomique pour l'utilisateur. Priorités : irréversible → faux → laid.
5. **En attendant la fusion d'une PR, passer au lot suivant en autonomie**, pour que les fusions s'accumulent chez le propriétaire. Chaque lot a sa branche `claude/orchestration-redesign-screens-0ee3sz-lotNN`, créée depuis la pointe du lot précédent non fusionné (ou depuis `main` s'il n'y en a pas). **Toute PR vise `main`** — jamais la branche du lot précédent : GitHub ne la redirigerait pas à la fusion, et le travail resterait hors de `main` sans que rien ne le dise. Son texte dit « à fusionner après #N » ; le propriétaire fusionne dans l'ordre. Le dépôt fusionne par commits de fusion : une fois #N fusionnée, la PR suivante ne montre plus que ses propres commits, sans rebase (qui réécrirait les SHA et relancerait le CI pour rien). Ce travail empilé suit les mêmes cinq conditions de « Livrer » ; le conseiller valide chaque lot avant qu'il sorte du brouillon. Si un push sur une branche de lot est refusé, committer en local, le dire une fois, et attendre.
6. **PR en brouillon** avec « [EN COURS] » en tête du titre, ouverte au premier commit. Sortie du brouillon (`gh api -X POST repos/loisgagne11-dot/freel/pulls/<n>/ccr/ready_for_review`) seulement quand la définition de « Livrer » est remplie et le CI vert ; on le dit alors au propriétaire (« tu peux fusionner »). **Ne jamais fusionner soi-même.**
7. **Pousser uniquement sur la branche de travail et sur ses branches `-lotNN`** — celles-ci avec l'accord du propriétaire donné dans son prompt de reprise (à défaut, rester sur la branche de travail). Après une fusion : `git fetch origin main && git merge --ff-only origin/main`, puis pousser. Commits non fusionnés restants : les rebaser sur `origin/main` (force-with-lease permis, jamais sur `main`).
8. **Relève.** Si le contexte dépasse 250 000 jetons (`get_session`, `context_usage.used_tokens`) ou après deux lots livrés : écrire en tête du prochain lot de `docs/LISTE-DE-SORTIE.md` un bloc « État de reprise (date) » — fait, reste, PR ouverte, pièges, décisions du propriétaire reçues en conversation —, committer, pousser, puis créer la session de remplacement. **La lignée est limitée à 8 niveaux** : à la limite, aucune session ne peut être créée ni aucun rappel posé. On prévient alors le propriétaire (une ligne) et il relance à la main avec le prompt de `docs/PROMPT-REPRISE.md`.

**Confidentialité et langue**

9. Le dépôt est **public** : aucune donnée personnelle ou réelle du propriétaire — noms de clients, montants réels, identité, SIRET, IBAN, adresse, courriel, nom de la plateforme de facturation choisie — **pour tout ajout**, y compris commits, PR et issues. Les occurrences déjà présentes restent tant que le propriétaire n'a pas tranché (question ouverte : voir l'état de reprise). Démonstrations manifestement factices. Ne jamais manipuler ses identifiants Supabase ni rien exécuter sur son projet sans son accord explicite. Ses vraies données ne servent qu'à vérifier des chiffres et ne se copient que dans le dossier temporaire de la session.
10. Ne jamais supprimer l'ancienne version (`index.html` à la racine). Les données de l'utilisateur vivent à l'exécution, jamais en dur dans le code.
11. Aucun identifiant de modèle dans les commits, PR, code ou docs. Code, commentaires, commits et libellés en français ; l'application tutoie (sauf `relance.ts`) ; les commentaires disent POURQUOI, avec le contre-exemple.
12. Les budgets de performance ne se relèvent jamais : on extrait le module qui n'a rien à faire dans le lot. La mutation est la preuve : inverser une correction doit faire tomber un test nommé.
