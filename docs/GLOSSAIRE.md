# Glossaire — un nom par notion

Décision 38 du propriétaire (21/12/2026) : des termes justes et comptables, et
pour chaque chiffre ce qu'il compte et ce qu'il laisse de côté. Un écran qui
emploie un de ces mots le prend dans ce sens, et dans aucun autre. Un mot
retiré ne revient pas (`scripts/verifier-confidentialite.mjs`, `MOTS_RETIRES`).

La micro-entreprise compte **à l'encaissement** : un chiffre d'affaires est
celui des sommes reçues, une dépense celle qui est payée.

## Le bénéfice, de haut en bas

| Terme | Ce qu'il compte | Ce qu'il ne compte pas |
|---|---|---|
| **Chiffre d'affaires encaissé (CA HT)** | Les sommes reçues des clients sur la période, hors TVA. | La TVA collectée (elle se reverse) ; ce qui est facturé mais pas encore payé. |
| **CA projeté au 31/12** | L'encaissé, plus les factures envoyées à leur échéance et le planning signé au délai de paiement du client. | Les prospects ; toute tendance prolongée. |
| **Entré, TTC** | Tout ce que les clients ont versé sur le compte, TVA comprise. Il s'écrit toujours avec « TTC », et nomme le CA encaissé HT qu'il contient. | Ce n'est pas un chiffre d'affaires. |
| **CA prévu (Analyse)** | Les jours de chaque mission à son tarif, au rythme ou posés un par un, moins les congés de l'année (Réglages › Activité) répartis sur douze mois en part des jours ouvrés, au mois où le client doit payer. | Ce qui a été réellement travaillé, posé ou facturé : c'est la projection. |
| **Cotisations sociales** | Ce que l'URSSAF prend sur l'encaissé, au taux de chaque mois (ACRE comprise). | — |
| **CFP** | La contribution à la formation professionnelle : un pourcentage de l'encaissé, payé à l'URSSAF avec les cotisations. | Une dépense de formation : celle-là est une dépense. |
| **CFE** | La cotisation foncière des entreprises, d'après son avis. Sans avis, dans les provisions et le prévu : la base et le taux publiés pour la commune du siège, marqués « estimée » (décision 67). | Un montant deviné : si la commune ne publie pas sa base, elle n'est pas comptée, et l'écran le dit. |
| **Dépenses** | Les achats professionnels payés, à leur **coût réel** : le TTC, moins la TVA récupérée (plus la TVA qu'un franchisé doit sur un achat hors de France). | La TVA récupérée ; ce que tu te verses. |
| **Bénéfice avant impôt** | CA encaissé HT − cotisations − CFP − CFE − dépenses. Il suit l'après-impôt, juste dessous ; il ne passe en tête que si l'impôt ne se calcule pas, et l'intitulé le dit alors (décision 39). | L'impôt sur le revenu : c'est celui du foyer, pas une charge de l'entreprise. |
| **Impôt sur le revenu** | Au versement libératoire, un pourcentage de l'encaissé ; au barème, le taux moyen de l'année projetée appliqué à l'encaissé (ce que retire l'Analyse). « À mettre de côté » en retire les acomptes déjà prélevés ou appelés ce mois-ci (ce que dit le dû) ; ceux des mois à venir n'y entrent pas (décision 66). | Rien d'inventé : sans parts fiscales, il est « non calculé », jamais compté pour zéro. |
| **Bénéfice après impôt** | Bénéfice avant impôt − impôt sur le revenu, au centime. **Le chiffre de tête partout** (décision 39 : Pilote, Analyse, Synthèse, gras du rapport) ; un tableau ou une équation garde l'ordre du calcul, l'avant-impôt d'abord. C'est lui qui se dit « par mois » : ce qu'on compare à son besoin. | — |
| **Par mois** | Le bénéfice après impôt des **mois entiers** ÷ leur nombre ; le mois en cours n'en est jamais (au 15/12 : 44 538 € de janvier à novembre ÷ 11 = 4 049 €). L'écran écrit les mois et leur total. Un projeté au 31/12 se dit sur douze mois, ≈. | Le mois entamé : ses charges courent avant ses encaissements. |
| **Projeté (bénéfice)** | Arrondi à la centaine, précédé de ≈, sur tous les écrans. | — |
| **Revenu imposable** | Le CA encaissé moins l'abattement forfaitaire de 34 % (305 € au moins) : ce que retient l'administration en micro-BNC. | Les vraies charges : ce n'est pas un bénéfice. |

Exemple — jeu d'essai, 2026 au 15 décembre : 72 480 € encaissés − 16 220 €
de cotisations − 145 € de CFP − 214 € de CFE − 1 312 € de dépenses
= **54 589 € de bénéfice avant impôt** ; − 10 265 € d'impôt sur le revenu
= **44 324 € après impôt**.

Où on les lit : « Ton année » au Pilote (le bénéfice avant impôt en chiffre,
l'après-impôt dans la note), le héros de l'Analyse et son équation, la carte
et le tableau des années de la Synthèse, le rapport PDF. Toujours dans cet
ordre : l'avant-impôt d'abord, l'après-impôt dessous. L'après-impôt porte le
vert de la part du bénéfice ; l'avant-impôt, dont l'impôt reste à payer, ne le
porte pas.

## Le compte, aujourd'hui

| Terme | Ce qu'il compte |
|---|---|
| **Solde** | Ce qu'il y a sur ton compte : ton solde de départ, toutes les lignes du relevé, même sans réponse, et ce que tu as noté depuis la dernière. Répondre à une ligne ne le change jamais. |
| **Solde de ta banque** | Le montant que ta banque affiche après la dernière ligne du relevé, lu dans le fichier ou recopié par toi. FREEL s'y compare : égal, écart au centime, ou pas encore vérifié. |
| **Reçu, à confirmer** | Une rentrée du relevé sans réponse. Elle est dans le solde, pas dans la trésorerie nette : la TVA et les cotisations de cet argent sont peut-être dues. |
| **Dû** | Ce qui est dû et pas encore payé : URSSAF et CFP, impôt sur le revenu à mettre de côté, TVA due, CFE. |
| **À payer ce mois-ci** | La part du dû qui tombe d'ici la fin du mois, retards compris : la tête de la colonne du flux du mois (lot 79). Ce qui est déjà payé dans le mois se dit à côté, « déjà payé ». |
| **À payer plus tard** | Ce qui se paie après le mois : la somme de deux lignes du flux, « Échéances des mois suivants » (déjà saisies) et « À payer plus tard, sur tes encaissements » (les charges des encaissements pas encore déclarés, pas encore appelées). |
| **Disponible** | Solde − dû. |
| **Trésorerie nette** | Au Pilote, à la Trésorerie, à l'Analyse et à la Synthèse, solde − dû, à une date : ton bénéfice après impôt accumulé et pas encore versé, trésorerie de sécurité comprise. Un seul nom dans l'anneau, le graphe et leurs détails (« à toi » jusqu'au 23/12, décision 69). |
| **Écarts de provisions** | Ce qui a fait bouger la trésorerie nette d'un mois sans être ni son bénéfice ni un versement, charge par charge : mis de côté ou payé en plus, ou en moins. « Hors provisions » : frais, intérêts, lignes sans réponse. |
| **Provisionné, provisions** | Au Pilote (« provisionné » seulement) et à la Trésorerie, le dû, part par part : impôt, URSSAF (formation comprise), TVA, CFE. Ce qui est déjà sur le compte et en partira. |
| **Mis en provisions, pris sur tes provisions** | À la Trésorerie, ce que les provisions ont pris ou rendu dans un mois : ce qu'il a mis de côté, moins ce qu'il a payé d'impôts et de cotisations. |
| **Écart de provisions** | Ce que les provisions ont pris ou rendu dans un mois sans nouvel encaissement : un montant payé différent du montant prévu, un taux d'impôt qui bouge. |
| **Point le plus bas** | Le jour où la trésorerie nette est au plus bas dans ce qui reste de l'année choisie. |
| **Minimum souhaité** | Ce que tu veux te verser au moins chaque mois : le besoin mensuel des Réglages. Retiré de la trésorerie nette dans les mois à venir. |
| **Pour retrouver une mission** | Les mois entre la fin de tes missions et le moment où il faut avoir recommencé pour être payé à temps, au délai de paiement de ton dernier client. |
| **Trésorerie de sécurité** | Le montant gardé sur le compte quoi qu'il arrive, fixé dans Réglages › Trésorerie & versements ; le plancher tracé sur les courbes (« sécurité »). |
| **Intérêts de ton compte** | Ce que la banque te verse, moins sa retenue. Dans le solde ; hors chiffre d'affaires, hors bénéfice. |
| **Encore déductible (PER)** | Plafond épargne retraite de ton avis, moins ce que tu as déjà versé dans l'année. |
| **Retenu en trop** | L'impôt retenu à la source sur tes autres revenus, au-delà de l'impôt que ces revenus doivent seuls : il paie celui de l'activité. |
| **Tu peux te verser** | Disponible − trésorerie de sécurité, jamais négatif. En micro, se verser de l'argent n'est pas une charge : la personne et l'entreprise sont la même. |
| **Versé (ce que tu t'es versé)** | « Versé sur ton compte perso » : les virements vers ton compte personnel, moins ce qu'ils comprennent d'impôt : la part « pour toi ». La part d'impôt se dit à côté, avec l'année de revenus qu'elle règle. |
| **Rapprochée seule** | Une ligne du relevé que FREEL a écrite sans te demander, parce qu'elle est sûre : le montant au centime et la date (d'une échéance, d'un encaissement, d'un achat noté à l'avance), une règle posée, une dépense qui revient, ou une rubrique que le libellé nomme. Elle s'annule d'un geste. Plusieurs lignes à la fois ne se classent jamais seules : FREEL propose. |
| **Règle de classement** | Ce qu'une de tes réponses dit des lignes suivantes : même libellé, même montant au centime. Jamais déduite d'un libellé. |
| **À vérifier** | Au relevé, les questions en attente : les seules lignes où FREEL hésite. Plusieurs lignes d'un même paiement n'en font qu'une. Le même nombre au Relevé, à la Trésorerie et au Pilote (« À toi de dire » jusqu'au 23/12). « À classer » compte les seuls débits, d'un mois. |
| **À confirmer** | Une facture encore due que le relevé montre payée. Elle attend ton clic, parce qu'une facture encaissée entre au livre des recettes et ne s'en efface pas. |
| **Pas sur ton relevé** | Une dépense notée payée, dans une période que le relevé couvre, que la banque n'a jamais montrée. Elle ne baisse pas ton solde (elle le baissait jusqu'au 26/12), mais compte encore dans tes dépenses. |
| **Rubrique** | Où va une ligne du relevé : factures clients, rémunération, URSSAF, impôt, TVA, CFE, dépenses qui reviennent, autres dépenses, mon autre compte pro, frais de banque et remboursements, rien à voir avec mon activité. |
| **Prévu / passé** | Par rubrique et par mois : ce que FREEL attendait sur le compte, et ce que le relevé montre. En TTC, comme la banque. |
| **À payer d'après tes encaissements / vraiment payé** | Sur la page « Prévu et payé », URSSAF ou impôt d'une année, cumulés à ce jour : ce que tes encaissements HT font devoir, aux dates limites, et ce qui est parti (échéances payées et relevé, sans doublon). |
| **Erreur probable** | Un écart entre les deux que FREEL ne s'explique pas : payé en trop, payé en moins, prélevé sans mois, avis d'impôt trop élevé. Jamais une certitude : « sans doute ». Un retard n'en est pas une. |
| **Pas encore passé** | Ce que FREEL attend sur le compte et que le relevé n'a pas montré : échéances (saisies ou estimées), dépenses qui reviennent, factures à encaisser. |
| **Dépense qui revient** | Un achat attendu chaque mois, trimestre ou année (RC Pro, abonnement), TTC. Elle n'est une dépense qu'une fois passée au relevé ; d'ici là, la prévision du solde la compte à sa date. |
| **Sur ton autre compte** | Ce que tu as viré vers ton autre compte pro et qui n'a encore payé aucune échéance. Compté dans le solde : l'argent n'est pas dépensé. |
| **Frais ou remboursement** | Une ligne sans pièce qui compte dans le solde (« sans contrepartie » jusqu'au 23/12). « Rien à voir avec ton activité » ne compte nulle part (« ignorée »). |
| **À classer** | Les débits de ton relevé, sur le mois, dont tu n'as encore rien dit : leur nombre et leur montant TTC. Dans le solde, hors des charges et du net du mois : on ignore encore s'ils sont une échéance ou une dépense déjà comptée. |
| **Bénéfice après impôt de la facture reçue** | Au Pilote, le chiffre de tête (« à toi sur la facture reçue » jusqu'au 23/12). Une facture reçue ce mois-ci : ce qui est arrivé TTC, moins ce qu'elle ajoute au dû (TVA, URSSAF et CFP, impôt sur le revenu). Ni les dépenses, ni ce que tu t'es versé, ni les mois précédents. Son impôt est celui de l'année projetée au simulateur, **au taux moyen**, comme dans l'Analyse (décision 43 ; le lot 82 comptait l'impôt que la facture ajoute). |
| **Reste à te verser** | Au Pilote, sous le bénéfice de la facture (« encore à te verser » jusqu'au 23/12) : bénéfice après impôt des factures reçues ce mois-ci − la part des avoirs − les dépenses payées − ce que tu t'es déjà versé, sans dépasser ce que le compte permet en gardant de quoi payer le dû et la trésorerie de sécurité. Quand le compte retient quelque chose, une phrase le chiffre, « 121 € restent sur ton compte ». |
| **Pas encore versé de novembre** | Au Pilote, le mois suivant : ce qui restait à te verser à la fin du mois d'avant, − ce que tu t'es versé, les avoirs et les dépenses depuis, sans dépasser ce que le compte permet. |
| **Bénéfice après impôt du prochain paiement** | Au Pilote, quand rien n'est reçu dans le mois : ta part de la prochaine facture attendue, « ≈ » parce qu'elle est prévue. |
| **Impôt provisionné** (« à provisionner » pour la part d'un mois) | L'impôt de l'année projetée au simulateur, pour la part déjà encaissée, − ce qui est déjà prélevé pour la même année. Un virement du compte pro qui finance un prélèvement compte comme prélevé, une seule fois. Jamais « à ajouter », ni « à garder de côté ». |
| **TVA due** | La TVA collectée moins la TVA déductible, à payer à sa déclaration. |
| **Passage à la TVA** | Le jour où la franchise cesse : celui de l'encaissement qui dépasse le seuil majoré, ou le 1ᵉʳ janvier qui suit un dépassement du seuil de base. Se compte hors taxes, prorata compris l'année de création. | Les clients établis hors de France, les activités exonérées. |
| **TVA récupérée** | La TVA des achats payés sur la période que la loi laisse déduire, pièce à l'appui. Jamais celle d'un billet de transport de personnes ; pas celle d'un « Déplacement » tant qu'on n'a pas dit si c'en était un. | La TVA autoliquidée sur un achat hors de France : due et déduite ensemble, elle se dit à part. |
| **Ce qui revient** | À Achats : le TTC payé des dépenses suivies, et de celles que deux mois voisins montrent chez le même marchand à 1 € près. « Par mois en ce moment » est leur coût d'un an divisé par douze. | Un restaurant, même pris deux fois au même prix ; un abonnement arrêté, dans le « par mois en ce moment ». |
| **Ponctuel** | À Achats : le dépensé moins ce qui revient. | — |

## L'activité

| Terme | Ce qu'il compte |
|---|---|
| **Carnet de commandes** | Les missions signées : leurs jours restant à produire et ce qu'ils facturent. Une mission sans date de fin ni volume compte ses jours à venir au planning, douze mois au plus ; sans planning non plus, elle ne se compte pas, et l'écran le dit. Un seul calcul, `etatDuCarnet`, pour Activité › Missions et la Synthèse. |
| **Reste à produire** | Pour une mission, ses jours signés qui restent à travailler et leur valeur, hors taxes. Leur somme est le carnet de commandes. Congés posés et congés de Réglages encore à poser retirés, sauf d'un volume commandé, dû en entier. S'écrit toujours avec sa période. |
| **Planifié jusqu'au** | Le dernier jour posé au planning d'une mission signée. Ce n'est pas la fin du contrat : une mission sans date de fin a un planning qui s'arrête. |
| **TJM** | Le tarif journalier d'une mission, hors taxes. |
| **TJM moyen** | Le CA au planning de l'année ÷ ses jours au planning : une moyenne **pondérée par les jours**. Sans planning, la moyenne simple des tarifs signés, et la source le dit. |
| **Seuil de CA micro** | Le plafond de recettes du régime micro, hors taxes, prorata compris l'année de création ; une TVA à ta charge n'y entre pas. À ne pas confondre avec les seuils de la franchise de TVA, plus bas, lus au montant reçu. « Plafond micro » dans le dossier de financement, le rapport PDF et les Réglages, sous son nom réglementaire. |
| **Marge sous le plafond** | Le plafond − le CA projeté au 31/12 (« marge prévue ») ; l'écart avec l'encaissé à ce jour se dit dessous, nommé. |
| **Encaissé (Factures)** | Le chiffre d'affaires encaissé, rangé par date de paiement dans la période choisie : le montant de l'Analyse. | Une facture émise dans l'année et payée la suivante. |
| **À encaisser / attendu** | « À encaisser » : toutes les factures envoyées non payées, HT. « Attendu d'ici le 31 décembre » : la part qui arrive avant la fin de l'année, à l'échéance de chaque client. |
| **Payée en avance / en retard** | Les jours entre l'échéance d'une facture et son paiement : avant, « en avance » ; après, « en retard » ; le jour même, « le jour prévu ». À ne pas confondre avec « Payé en », le délai entre l'émission et le paiement. |
| **Non réparti** | Dans le partage par client final, ce qu'une agence a payé pour un mois sans jour au planning : rien ne dit chez qui le travail a été fait. |
| **Versable d'un mois** | Son encaissé HT − ses cotisations et la CFP − sa part de l'impôt de l'année projetée au simulateur − ses dépenses au coût réel − la CFE, au mois où elle est due. Sur l'année, la moyenne des mois finis est le bénéfice après impôt par mois ; sur un trimestre ou un mois, un écart reste, dit à l'écran : le bénéfice y répartit la CFE et l'impôt sur l'année, le versable compte la CFE quand elle est due. **À l'Analyse seulement** : « tu peux te verser », ailleurs, lit le compte et la trésorerie de sécurité. Sans impôt calculable, le libellé dit « avant impôt ». |
| **Balance d'un mois** | Tout ce qui entre sur le compte − tout ce qui en sort, versements et TVA compris. « Cumulé » additionne les mois de la période ; le solde y ajoute ce qu'il y avait avant. À la Trésorerie, les lignes du relevé sans réponse sont dedans, sur leur propre ligne : le solde les compte. À l'Analyse, elles restent dehors, et l'écran le dit : elles peuvent doubler une échéance déjà comptée. |

## Pour qui tu travailles

| Mot | Ce qu'il désigne | Ce qu'il n'est pas |
|---|---|---|
| **Client facturé** | Celui avec qui tu signes et que tu factures : une agence, une société de services, ou le client lui-même. | Pas forcément celui chez qui tu travailles. |
| **Client final** | L'entreprise où tu réalises la mission. Un client facturé peut en avoir plusieurs le même mois : autant de lignes sur sa facture. | Pas celui qui paie, sauf en direct. |
| **Client** | En direct, les deux sont le même : ce mot suffit. | — |

## Le dossier de financement (Synthèse › Emprunter)

Le vocabulaire du banquier, sur cette vue et son PDF seulement.

| Terme | Ce qu'il compte |
|---|---|
| **Réalisé** | L'encaissé jusqu'au jour du dossier. Jamais « projeté », « signé » ni « poursuivi » dans un document tendu à une banque. |
| **Prévisionnel** | L'année suivante : le rythme des missions en cours × leur tarif, moins les congés de Réglages, encaissé au délai du client. Une mission s'arrête à sa date de fin. |
| **Capacité de rémunération** | Le bénéfice après impôt, moyen par mois, sur les mois entiers : le « par mois » du tableau plus haut, sous le nom que lit une banque. |
| **Marge avant impôt** | Bénéfice avant impôt ÷ chiffre d'affaires. Pas « marge nette » : l'impôt n'en est pas retiré. |
| **Trésorerie nette** | Solde − dû : le disponible, sous son nom comptable. |
| **Dettes fiscales et sociales** | Le dû. |
| **Créances clients** | À encaisser, HT. |
| **Revenu retenu** | Le revenu imposable ÷ les **mois d'activité** (jamais ÷ 12 une année commencée en avril), plus celui du co-emprunteur. Deux lectures : depuis le début, ou le dernier avis d'imposition seul. |
| **Taux d'endettement** | (Mensualité du projet + crédits en cours) ÷ revenu retenu. Au plus 35 %, assurance comprise, sur 25 ans : la règle du HCSF. |
| **Capacité d'emprunt** | Le capital que rembourse la mensualité encore possible, au taux et à la durée saisis. |
| **Prélèvements sociaux** | Sur un avis d'impôt : CSG, CRDS et prélèvement de solidarité sur les loyers et les placements. Jamais sur l'activité, dont les contributions partent à l'URSSAF. |

## La règle des graphes

Chaque graphe dit dans sa légende ce qu'il compte.

- **Performance** (bénéfice, répartition de l'encaissé, rentabilité) : le CA
  hors taxes, les dépenses à leur coût réel. La TVA n'y entre jamais, ni en
  recette ni en dépense : elle ne fait que passer.
- **Trésorerie** (solde, flux, ce qui sort du compte) : l'argent qui bouge
  vraiment, TTC.
- Ce que tu te verses n'est jamais une dépense. L'impôt sur le revenu se
  montre à part des charges de l'entreprise.

Achats compte le **TTC payé** et le dit ; le bénéfice compte le **coût réel** et
le dit : les deux totaux diffèrent de la TVA récupérée.

## Mots retirés

| Retiré | Remplacé par | Quand |
|---|---|---|
| payeur, donneur d'ordre | client facturé | décision 60 (23/12) |
| client opérationnel | client final | décision 60 (le code garde l'ancien nom) |
| « Tous clients » (compte rendu) | Tout le mois, pour toi | décision 60 |
| réserve | trésorerie de sécurité | décision 38 (21/12) |
| carnet signé | carnet de commandes | décision 38 |
| TVA à reverser | TVA due | décision 38 |
| résultat net (avant ou après impôt) | bénéfice avant impôt, puis bénéfice après impôt | décision 38 |
| Formation, formation professionnelle (la part du CA) | CFP | décision 38 |
| versable, hors de l'Analyse | tu peux te verser | règle des cinq mots ; revenu à l'Analyse le 22/12, « moyenne versable par mois » (décision 42) ; au Pilote, « reste à te verser » |
| « disponible » et « dû » (Pilote, Trésorerie, Synthèse › Ton activité) | trésorerie nette, provisionné | un seul nom par notion, décision 69 |
| à toi (facture, mois, année) | bénéfice après impôt | décision 69 |
| versé à toi, versé pour toi | versé sur ton compte perso | décision 69 |
| provisions (hors de la Trésorerie), reste à sortir, hors provisions | dû | règle des cinq mots (le rapport PDF garde « Reste à sortir » dans ses obligations, décision 31) |
| matelas | trésorerie de sécurité | règle des cinq mots |

Gardé : « **Tu peux te verser** ». « Prélèvement possible » a été proposé et
refusé le 21/12 : le mot évoque l'argent que prend l'État.
