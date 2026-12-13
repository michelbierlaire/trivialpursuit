# Spécification fonctionnelle — trivialpursuit

Version 1.7 — 9 décembre 2026 — soumise à validation finale (étape 0).

Ce document est la référence des exigences. Les choix déjà validés par Michel sont distingués des précisions de conception proposées pour clôturer l'étape 0. Aucun code applicatif n'est autorisé avant validation. Le nom du dépôt est `trivialpursuit`; le jeu aura une identité et un nom publics originaux, sans affiliation à Hasbro. Il s'agit d'un jeu indépendant de culture générale, avec ses propres plateau, graphismes et questions.

## 1. Objectifs et périmètre

- **APP-001** — Jeu en français pour iPad (Safari, orientation paysage prioritaire, portrait utilisable), installable sur l'écran d'accueil.
- **APP-002** — Après installation et téléchargement initial vérifiés, toutes les fonctions nécessaires à une partie doivent être disponibles hors connexion. Aucun compte, abonnement, publicité, télémétrie ni serveur applicatif.
- **APP-003** — De 1 à 6 joueurs ou équipes, réunis autour du même appareil. Noms personnalisables, pions distincts, ordre manuel ou tiré au sort. Pas d'adversaire IA ni jeu en réseau.
- **APP-004** — Esthétique classique et élégante (ivoire, bois, typographie lisible), identité graphique originale. Couleur ET symbole pour distinguer les catégories, commandes tactiles et accessibles, animations brèves désactivables, sons facultatifs et désactivables.

## 2. Catégories et plateau

| ID stable | Catégorie | Couleur indicative | Symbole |
|---|---|---|---|
| geography | Géographie | Bleu | Globe |
| entertainment | Divertissement | Rose | Étoile |
| history | Histoire | Ocre | Sablier |
| arts | Arts et littérature | Brun | Livre |
| science | Sciences et nature | Vert | Feuille |
| sports | Sports et loisirs | Orange | Trophée |

**BRD-001** — Plateau original symétrique à six branches reliant une boucle extérieure à un centre, avec six stations de maîtrise (une par catégorie), cases ordinaires et cases Relancer. Les six récompenses de couleur sont appelées quartiers dans cette spécification. La topologie originale ci-dessous et sa présentation circulaire sont validées par Michel le 9 décembre 2026.

### Topologie validée

Les nouvelles parties utilisent le plateau version 2, de 73 cases et 78 arêtes. Les parties sauvegardées sans version de plateau utilisent la version 1.

- Un centre C, 42 cases périphériques R0 à R41 et cinq cases intérieures sur chacune des six branches.
- Chaque branche i relie C à R(7i) en traversant S(i,1) à S(i,5). R(7i) est la station de maîtrise de catégorie i, signalée par un triangle. Une station se trouve à six déplacements du centre.
- Pour chaque secteur i et décalage k de 1 à 6, R(7i+k) est une case Relancer si k vaut 2 ou 5. Sinon, c'est une case ordinaire de catégorie (i+k) mod 6. Les branches utilisent la catégorie (i+j+2) mod 6 pour S(i,j).
- Les 54 cases ordinaires sont réparties à raison de neuf par catégorie. Il y a aussi six stations, douze cases Relancer et le centre.

### Plateau version 1 pour les parties sauvegardées

Anneau circulaire de 36 cases périphériques et six branches de quatre arêtes chacune. Les stations sont régulièrement espacées sur la circonférence. 55 sommets au total et 60 arêtes. Les indices de catégorie sont 0 à 5 dans l'ordre du tableau.

- Centre unique C.
- Périphérie : R0 à R35. Une arête relie Rk à R((k+1) mod 36), pour tout k.
- Pour chaque i de 0 à 5, le sommet R(6i) est la station de maîtrise de catégorie i.
- Chaque branche i est la chaîne C — S(i,1) — S(i,2) — S(i,3) — R(6i).
- Pour chaque secteur i et décalage k de 1 à 5, R(6i+k) est une case Relancer si k=3 ; sinon une case ordinaire de catégorie (i+k) mod 6.
- S(i,j), j=1,2,3, est une case ordinaire de catégorie (i+j+2) mod 6.
- Aucun autre sommet ni arête. 42 cases ordinaires (7 par catégorie), 6 stations de maîtrise, 6 cases Relancer et 1 centre.

Les centres des cases périphériques Rk sont régulièrement espacés sur un cercle : angle -90° + 10° × k, dans le sens horaire, en coordonnées écran. Les trois cases intérieures de chaque branche sont régulièrement espacées entre C et la station correspondante. Les coordonnées sont normalisées, indépendantes de la taille d'écran. La présentation validée est une roue aux cases périphériques jointives en secteurs annulaires, six branches radiales, fond ivoire et bordures dorées, avec une marque spécifique pour les stations et les relances. Les graphismes restent originaux ; les dimensions, symboles définitifs et finitions sont ajustables à l'étape UX.

## 3. Règles communes (validées)

| ID | Exigence |
|---|---|
| MOV-001 | Tous les joueurs commencent au centre. |
| MOV-002 | Dé équitable à six faces ; longueur du déplacement EXACTEMENT égale au résultat. |
| MOV-003 | Direction initiale libre ; changements aux intersections, sans demi-tour pendant un déplacement. |
| MOV-004 | Plusieurs pions peuvent occuper la même case ; aucune collision bloquante. |
| MOV-005 | Après lancer, afficher toutes les destinations admissibles ; sélectionner une destination, pas un chemin. |
| RULE-001 | Sur une case ordinaire, poser une question de sa catégorie ; réponse correcte : même joueur relance ; incorrecte : joueur suivant. |
| RULE-002 | Sur une station dont le quartier manque, une bonne réponse accorde ce quartier et permet de rejouer ; sinon joueur suivant. |
| RULE-003 | Une station dont le quartier est déjà acquis est traitée comme case ordinaire. |
| RULE-004 | Une case Relancer donne un nouveau lancer sans question. |
| RULE-005 | Au centre sans tous les quartiers, le joueur choisit librement une catégorie ; résultat comme pour une question ordinaire. |
| RULE-006 | Le dernier verdict peut être inversé avant l’action de jeu suivante. Le nouveau verdict recalcule le tour, les quartiers, les statistiques et l’issue de la partie. Protéger contre les doubles appuis et les actions hors phase. |
| RULE-007 | Aucun chronomètre obligatoire. Réponse orale et arbitrage manuel, également en solo. |

Précisions de déplacement validées le 9 décembre 2026 : le chemin peut traverser le centre sans s'arrêter. Seule la destination déclenche un effet : le passage par une station ou une case Relancer n'en déclenche aucun. Un demi-tour est le retour immédiat sur le sommet précédent pendant le même lancer ; lors de tout nouveau lancer, la direction initiale est libre, y compris l'arête empruntée à l'arrivée du lancer précédent. Les destinations distinctes sont les extrémités des parcours de longueur exactement d sans retour immédiat sur le sommet précédent. Ce n'est pas un calcul de plus court chemin.

Autres précisions proposées : un tour commence par un lancer et peut comprendre plusieurs lancers. L'ordre des joueurs est cyclique. Le joueur choisit un mode et une difficulté au début de la partie ; ces paramètres restent fixes pour la partie.

## 4. Victoire (validée)

- **FINAL-001** — Mode rapide : victoire immédiate après acquisition du sixième quartier.
- **FINAL-002** — Mode classique : après avoir obtenu les six quartiers, il faut atteindre exactement le centre.
- **FINAL-003** — Une seule carte finale comprend six questions, une par catégorie. Ordre quelconque, une seule tentative par question.
- **FINAL-004** — L'épreuve se termine après les six réponses. Au moins trois bonnes réponses sont nécessaires pour gagner.
- **FINAL-005** — Après échec, les six quartiers sont conservés, le tour se termine et le joueur doit quitter le centre puis y revenir avec un déplacement admissible pour une nouvelle tentative avec une nouvelle carte.
- **FINAL-006** — Source numérique : les six questions sont constituées en une carte au début de l'épreuve. Source physique : les six questions de la même carte réelle. La source reste fixe pour cette épreuve.

Précision proposée : après un échec, la prochaine arrivée hors centre lève la restriction ; un éventuel trajet revenant au centre sans arrivée hors centre ne déclenche pas une nouvelle épreuve. L'affichage distingue les catégories restantes, réussies et échouées.

## 5. Cartes et questions

- **Q-001** — Deux fournisseurs interchangeables : numérique et physique. Le choix est modifiable en cours de partie, entre deux séquences de questions ; une question commencée (ou une carte finale) doit être terminée dans sa source d'origine. Les positions et quartiers ne changent pas.
- **Q-002** — En mode physique, l'application indique la catégorie et demande aux joueurs de lire et arbitrer leur propre carte. Elle ne reproduit ni numérise les cartes commerciales. Une partie complète doit fonctionner même sans banque numérique. Correspondance des catégories selon l'édition physique choisie, expliquée dans le manuel.
- **Q-003** — En mode numérique, afficher la question sans la réponse ; révéler ensuite la réponse, les variantes acceptées, l'explication éventuelle et la référence documentaire. L'arbitrage est manuel, sans clavier ni reconnaissance vocale.
- **Q-004** — Difficulté par partie : facile, intermédiaire, difficile ou mixte (objectif 30/40/30 %). La difficulté n'a aucun effet en mode physique.
- **Q-005** — Questions ouvertes, originales, précises, en français, adaptées aux adultes francophones européens ; diversité géographique et thématique. Pas de génération par IA pendant la partie, ni copie des cartes d'un éditeur.
- **Q-006** — Banque pilote : 120 questions (20/catégorie) ; version 1.0 : au moins 600 (100/catégorie) ; objectif éditorial ultérieur : 6 000 (1 000/catégorie). Répartition cible 30 % faciles, 40 % intermédiaires, 30 % difficiles pour chaque catégorie.
- **Q-007** — Historique commun aux parties sur cet appareil ; éviter toute répétition si une question admissible non utilisée existe. Si la réserve est épuisée, réutiliser la question admissible la moins récemment posée, en excluant celles signalées. Si aucune question admissible n'existe, informer les joueurs et proposer les cartes physiques ou un import ; ne pas changer silencieusement de difficulté.
- **Q-008** — Une question possède ID stable, catégorie, difficulté, texte, réponse, variantes, explication optionnelle, sources vérifiables, tags, langue, date de vérification et informations de provenance/licence. Chaque réponse est vérifiée éditorialement ; les contrôles de schéma et de doublons ne prouvent pas son exactitude.
- **Q-009** — Import de banques JSON validées ; rejet d'un import invalide sans perte de données. Signalement local d'une question (erreur, ambiguïté ou difficulté), exclusion des tirages et export des signalements. Réinitialisation volontaire de l'historique, distincte des signalements.

## 6. Sauvegardes et expérience utilisateur

- **SAVE-001** — Sauvegarde locale automatique à chaque action validée, y compris choix de destination, dé, carte et phase de révélation, résultats partiels de l'épreuve finale.
- **SAVE-002** — Reprise exacte après fermeture, plusieurs parties sauvegardées, abandon/suppression avec confirmation, export et import JSON versionnés. Préférences, banques importées, historique, signalements préservés.
- **SAVE-003** — Une mise à jour ne doit pas perdre les sauvegardes ou interrompre une partie. En cas d'échec d'écriture, avertir immédiatement et proposer l'export.
- **UX-001** — Plateau aussi grand que possible, panneau joueurs/commandes, surlignage des destinations, joueur actif clairement identifié, règles accessibles pendant la partie, taille du texte réglable.
- **UX-002** — Affichage des statistiques locales par joueur et catégorie ; modification des noms sans modifier l'identité interne ; aucun envoi externe.
- **UX-003** — Le bouton « Corriger la dernière réponse » reste disponible avant l’action de jeu suivante, y compris à la fin de la partie. La suppression d’une sauvegarde requiert confirmation.
- **OFF-001** — Indiquer explicitement quand l'installation hors ligne est complète ; tester démarrage, partie complète et reprise en mode avion sur un iPad réel. Le stockage du navigateur n'est pas garanti contre une purge : export/import indispensable.

## 6.1. Profils et statistiques (validés)

- **PLR-001** — Au début d'une partie, sélectionner un profil permanent existant, créer un profil local ou ajouter un invité. Un joueur ou une équipe a un identifiant stable ; un nom n'est jamais une clé. Les invités n'alimentent pas un historique permanent de profil.
- **PLR-002** — Le moteur gère l'état de chaque participant et ses compteurs pendant la partie : position, quartiers, tour, progression finale et réponses correctes/incorrectes par catégorie.
- **PLR-003** — Un module indépendant de profils/statistiques conserve pour les profils permanents les parties jouées/gagnées, l'historique des parties et l'évolution des performances, ainsi que les taux de réussite global, par catégorie et par difficulté (si connue). Les données sont locales uniquement, sans compte en ligne.
- **PLR-004** — Les statistiques reposent sur les événements de jeu validés et doivent rester exactes après reprise de partie, changement de nom, import ou mise à jour ; aucun verdict ou résultat ne doit être comptabilisé deux fois.

Précisions de calcul proposées : taux = bonnes réponses / réponses évaluées, avec effectif affiché et absence de taux si le dénominateur est nul. Compter les verdicts de l'épreuve finale comme les autres réponses. Les cartes physiques sont comptées par catégorie et source, sans leur attribuer une difficulté numérique. Distinguer parties terminées et abandonnées ; les victoires ne concernent que les parties terminées. Les invités restent identifiables dans une sauvegarde de partie mais ne donnent pas lieu à un profil permanent.

## 7. Acceptation

La version 1.0 exige : parties complètes classique (physique et numérique) et rapide, jusqu'à six joueurs/équipes ; épreuve finale et échec/reprise conformes ; source interchangeable ; profils locaux et statistiques fiables, y compris après restauration ; 600 questions originales documentées et vérifiées ; installation sur écran d'accueil, mode avion, fermeture/reprise, mise à jour sans perte ; tests et contrôles qualité réussis ; documentation utilisateur et développeur. Voir [ROADMAP.md](ROADMAP.md).

## 8. Décisions restantes

Pour validation finale : précisions restantes sur les transitions et l'épuisement des questions, architecture détaillée. La stratégie initiale de tests et le principe TDD sont validés ; voir ARCHITECTURE.md. Nom public à choisir avant publication. Licence MIT proposée pour le code, licence distincte pour la banque originale à arrêter après examen des sources et des contributions ; aucune licence commerciale ni droit de redistribution supposé pour des contenus tiers. Pas de publication de jeu avant validation.
