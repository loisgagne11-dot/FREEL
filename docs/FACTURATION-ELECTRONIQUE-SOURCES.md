# Facturation électronique — ce qui est établi, et ce qu'il reste à vérifier (lot 47)

Relevé du 4/12/2026. Il ne contient aucune donnée personnelle : le nom de la
plateforme agréée choisie par l'utilisateur reste hors du dépôt (décision 16).

## Établi (source officielle, recoupé)

| Fait | Source |
|---|---|
| Réception des factures électroniques obligatoire pour toutes les entreprises dès le **01/09/2026**, par une plateforme agréée | economie.gouv.fr, « Tout savoir sur la facturation électronique pour les entreprises » |
| Émission obligatoire pour les micro-entreprises, TPE et PME dès le **01/09/2027** | idem ; démarche « Je passe à la facturation électronique » sur impots.gouv.fr |
| Trois formats autorisés : **Factur-X** (PDF lisible + XML structuré), **UBL 2.1**, **CII** | idem |
| Les plateformes immatriculées figurent sur une liste publiée sur impots.gouv.fr | idem |
| Spécifications externes de la DGFiP : version **3.2** du 30/04/2026 (la 3.1 date du 31/10/2025) ; elles couvrent l'annuaire, la collecte et le traitement des données de facturation, de transaction et de paiement | impots.gouv.fr, « Spécifications externes et normes pour la facturation électronique » |
| Les formats et profils des factures et des statuts de cycle de vie relèvent de la norme **AFNOR XP Z12-012** | impots.gouv.fr, « Factures norme AFNOR » |

## NON établi — à lire dans la source primaire avant tout code

1. **La liste exacte des statuts de cycle de vie** (obligatoires / recommandés) et leurs libellés : section « cycle de vie » du dossier de spécifications externes v3.2 (PDF sur impots.gouv.fr) et norme XP Z12-012. Les libellés « déposée / rejetée (motif) / encaissée » de la liste de sortie sont une hypothèse de travail, pas une citation.
2. **Le profil Factur-X à produire** (EN 16931 / BASIC / MINIMUM…) et ce qu'exige un micro-entrepreneur en franchise de TVA (mentions, catégories de TVA). Une source d'éditeur dit que les franchisés sont soumis aux mêmes obligations : à confirmer sur le texte officiel.
3. **Ce que la plateforme choisie par l'utilisateur accepte à l'import.** Relevé du 4/12 dans les pages publiques de la plateforme (sans la nommer ici) : elle dit gérer **Factur-X, UBL 2.1 et CII**, être immatriculée, et gratuite. **Rien de public sur l'import par un logiciel tiers** (API, dépôt de fichier, authentification) : la documentation développeur n'a pas été trouvée. Ce sont des pages commerciales, pas une spécification. **Reste à vérifier dans son compte** : existe-t-il un « importer une facture » qui accepte un fichier XML ?
4. **Un validateur** utilisable sans service tiers à l'exécution (règle de sécurité 1 : rien d'externe à l'exécution). Un validateur hors ligne dans les tests, oui ; un appel réseau depuis l'application, non.
5. Factur-X est un **PDF/A-3** portant le XML : polices embarquées, profil couleur, métadonnées XMP — le générateur de PDF actuel (`craPdf.ts`) n'en produit pas. Choisir entre l'étendre et générer UBL/CII seul (XML, sans PDF/A-3), si la plateforme l'accepte.

## Décision à prendre avec le propriétaire

La plateforme annonçant les trois formats, **le chemin recommandé est CII (ou UBL) en XML seul** : aucun PDF/A-3 à fabriquer, un validateur hors ligne dans les tests. Factur-X reste possible plus tard si l'import l'exige. Si elle accepte **UBL ou CII en XML seul**, c'est le chemin le plus court et le plus sûr (aucun PDF/A-3 à fabriquer). Si elle exige **Factur-X**, le lot comprend un générateur PDF/A-3. Ce choix change le périmètre du lot de un à trois.
