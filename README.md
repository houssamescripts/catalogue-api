# Catalogue Produits — API REST

Cette API Express fournit les produits à [l’application React](https://github.com/houssamescripts/catalogue-frontend), authentifie les utilisateurs et enregistre leurs commandes dans MongoDB. Les routes, les contrôleurs et les modèles Mongoose sont séparés.

## Installation

Pour les deux dépôts, utiliser Node.js 24.15 ou une version plus récente de la branche 24, avec npm. Utiliser MongoDB Atlas ou un replica set MongoDB pour les commandes et les tests d’intégration. Une instance autonome ne prend pas en charge ces transactions. Les exemples locaux supposent un replica set déjà initialisé.

```bash
git clone https://github.com/houssamescripts/catalogue-api.git api
cd api
npm ci
```

## Configuration

Créer un fichier `.env` à la racine du dépôt. Si ce fichier existe déjà, conserver ses valeurs. Exemple pour MongoDB en local avec deux bases distinctes.

```dotenv
PORT=3000
MONGO_URI=mongodb://127.0.0.1:27017/catalogue
MONGO_URI_TEST=mongodb://127.0.0.1:27017/catalogue_test
JWT_SECRET=REMPLACER_PAR_UN_SECRET_ALEATOIRE
JWT_EXPIRES=15m
CLIENT_URL=http://localhost:5173
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=REMPLACER_PAR_UN_MOT_DE_PASSE_UNIQUE
```

Remplacer les deux valeurs commençant par `REMPLACER`. Ne jamais publier le fichier `.env`. Pour Atlas, remplacer les deux URI, préciser le nom de chaque base et autoriser l’adresse IP du poste dans *Network Access*.

## Lancement

### Peuplement de la partie 3

Utiliser un replica set ou Atlas. Pour la démonstration, définir `MONGO_URI` avec le nom de base `catalogue_demo` et configurer `ADMIN_EMAIL` et `ADMIN_PASSWORD` (8 caractères minimum). Vérifier que la base est vide puis lancer `npm run seed`. Le script refuse une autre base ou des collections métier déjà peuplées. Il ne supprime aucune donnée.

Le script importe 30 produits de DummyJSON, crée 50 clients fictifs et un administrateur, puis insère 300 avis et 200 commandes sur 12 mois. Le stock importé représente le solde après ces achats fictifs. Pour tester la connexion de `client1@example.test`, définir un mot de passe de démonstration distinct dans `DEMO_CLIENT_PASSWORD` avant le peuplement. Par défaut, les clients partagent un mot de passe aléatoire non affiché. Le compte administrateur utilise un hash indépendant.

Les avis déterminent la moyenne et le nombre de notes. Les écritures de produits ignorent les champs rating et ratingCount. Le peuplement ne modifie pas les notes importées dans les anciennes bases de la partie 2.

Dans mongosh, sélectionner la base de démonstration et contrôler les index.

```js
use catalogue_demo
db.reviews.getIndexes()
db.orders.getIndexes()
```

Le couple produit et client est unique dans les avis. Les autres index facilitent le parcours des avis récents et des commandes par client.

### Exercice 24 — Mesurer le coût d’une recherche

Depuis le dossier `api`, exécuter `node src/scripts/benchmark.js`. Le script utilise le serveur MongoDB de `MONGO_URI` et sélectionne explicitement la base séparée `catalogue_bench`. Il faut pouvoir y créer une collection et un index, et lire les avis de `catalogue_demo`.

Le premier lancement insère 50 000 produits par lots de 1 000 avec une graine fixe. Le script recherche les smartphones dont le prix est compris entre 100 et 800, triés par prix croissant. Il compare les plans avant et après la création de l’index `{ category: 1, price: 1 }`. Chaque série comporte un échauffement puis cinq mesures avec `explain('executionStats')`. Le champ executionTimeMillis présenté est celui de la mesure médiane, hors transfert des résultats au client.

Les relances réutilisent les produits et l’index. Si un index secondaire existe déjà, la première série impose un parcours de collection avec `hint({ $natural: 1 })` (natural vaut true). La deuxième laisse MongoDB choisir son plan. Le script vérifie également le nom de l’index utilisé pour paginer les avis dans la base de démonstration.

### Statistiques de vente

Les trois routes de statistiques retiennent les commandes paid et shipped. La date utilisée est celle de création de la commande. Les mois sans vente sont absents. Les produits archivés conservent leur catégorie. Seules les références introuvables sont classées dans « Sans catégorie ». Le chiffre d’affaires est calculé en centimes puis exprimé dans l’unité de prix du catalogue.

### Cache des statistiques

Après contrôle du rôle administrateur, Express réutilise les résultats pendant 60 secondes au maximum. Chaque indicateur a sa clé. Le calcul mensuel distingue chaque année et la vue globale. Le cache contient au plus 64 entrées par processus. Les requêtes simultanées partagent le calcul en cours. Les erreurs ne sont pas conservées.

Dans Postman, appeler deux fois GET /api/v1/stats/top-customers avec un jeton administrateur et consulter X-Cache dans les en-têtes de réponse. À froid, la première réponse indique MISS et la seconde HIT. Une commande enregistrée avec succès invalide toutes les entrées après validation de la transaction. La lecture suivante indique MISS. Une rupture de stock conserve le cache. La modification de la catégorie d’un produit invalide aussi le cache.

Une commande en attente ne contribue pas encore au chiffre d’affaires. Les modifications directes dans MongoDB ou depuis une autre instance peuvent rester invisibles jusqu’à expiration. Le redémarrage du processus vide le cache.


Depuis api, lancer `node src/scripts/compareStats.js` pour comparer en lecture seule les résultats mensuels de MongoDB et de JavaScript sur catalogue_demo. Les tailles indiquées sont celles des données sérialisées en JSON, hors protocole réseau. Les routes HTTP utilisent la base configurée dans MONGO_URI.

### Serveur

Démarrer ensuite le serveur avec `npm run dev` pour le rechargement automatique ou `npm start` pour un lancement simple.

Ouvrir [la route de contrôle](http://localhost:3000/api/v1/health) puis [le catalogue](http://localhost:3000/api/v1/products?limit=1). La première vérifie que le serveur répond. La seconde vérifie aussi la lecture dans MongoDB.

## Documentation interactive

Après le démarrage du serveur, ouvrir [Swagger UI](http://localhost:3000/api-docs/) pour explorer les 25 opérations. Le [document OpenAPI au format JSON](http://localhost:3000/api-docs.json) est généré à partir de `src/docs/openapi.js`.

1. Ouvrir `GET /products`, cliquer sur *Try it out*, saisir `5` dans `limit` puis cliquer sur *Execute*.
2. Pour une route protégée, exécuter `POST /auth/login` avec un compte de démonstration. Copier uniquement la valeur de `token`.
3. Cliquer sur *Authorize*, coller le jeton sans le préfixe `Bearer` et valider. Tester `GET /auth/me`, puis utiliser *Logout* dans la fenêtre *Authorize*.

Les requêtes sont envoyées à la véritable API. Utiliser une base de démonstration pour les opérations qui modifient des données. Ne pas partager les captures de la réponse de connexion.

## Session et journalisation

Le JWT d’accès dure 15 minutes par défaut. Les valeurs de `JWT_EXPIRES` de 1m à 15m sont acceptées. Une ancienne valeur de 1h revient à 15 minutes. Le client garde le JWT en mémoire et envoie le jeton Bearer sur les routes protégées.

La connexion crée aussi un cookie `catalogue_refresh` (HttpOnly, Secure, SameSite=Strict) limité à `/api/v1/auth`. Utiliser localhost pour les deux applications en développement et HTTPS en déploiement. MongoDB conserve uniquement l’empreinte SHA-256 du secret aléatoire et son expiration. Chaque renouvellement remplace le cookie pour sept jours. Seule la dernière session du compte est renouvelable. La déconnexion révoque le renouvellement. Un JWT déjà émis reste valable jusqu’à son expiration.

Hors tests, le terminal affiche la méthode, le modèle de route, le statut et la durée. Pour vérifier, ouvrir la route de contrôle et chercher `GET /api/v1/health 200` dans le terminal. Les corps, cookies, identifiants de route et paramètres de recherche sont exclus.

## Docker Compose pour la démonstration locale

Depuis le dossier `api`, ouvrir Docker Desktop. Pour une première installation, copier .env.example vers .env si ce fichier est absent. Renseigner DOCKER_JWT_SECRET et DOCKER_POSTGRES_PASSWORD avec deux valeurs distinctes. Pour générer chaque valeur localement, exécuter deux fois la commande suivante en conservant chaque résultat en privé.

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Le projet Compose catalogue-full utilise ses propres volumes et se lance depuis api.

```powershell
docker compose config --quiet
docker compose up -d --build --wait
docker compose ps
```

| Service | Accès | Vérification |
|---|---|---|
| mongo | Interne au réseau Docker, sans port publié | Un membre primaire dans le replica set rs0 |
| postgres | 127.0.0.1 sur le port 5434 | Base catalogue_sql, utilisateur catalogue |
| api | [Santé](http://localhost:3100/api/v1/health) et [Swagger](http://localhost:3100/api-docs/) | Réponse HTTP 200 |

Les contrôles de santé attendent que MongoDB accepte les écritures et que PostgreSQL accepte les connexions avant de lancer Express. L’API principale interroge MongoDB. Le serveur PostgreSQL est disponible pour les exercices SQL. Les versions Prisma et Sequelize se lancent séparément depuis api-sql. Leur configuration Docker indépendante utilise toujours le port 5433.

Les deux volumes sont initialement vides et indépendants d’Atlas. Le démarrage ne lance ni migration SQL ni peuplement. Une liste de produits vide est donc normale. MongoDB sans authentification est réservé à cette démonstration locale. Conserver le mot de passe PostgreSQL associé au volume après sa première initialisation.

```powershell
docker compose exec -T mongo mongosh --quiet --eval "db.hello().isWritablePrimary"
docker compose exec -T postgres psql -U catalogue -d catalogue_sql -c "SELECT current_database()"
curl.exe -fsS http://localhost:3100/api/v1/health
```

Pour connecter React, utiliser `VITE_API_URL=http://localhost:3100/api/v1` et redémarrer Vite. Les cookies de localhost sont partagés entre les ports. Éviter deux sessions simultanées sur les deux API. Pour arrêter ce projet et conserver ses données, exécuter `docker compose down`. Une installation antérieure du projet Compose api dispose de ses propres volumes et ne sera pas arrêtée par cette commande.

## Tests et couverture

La suite Jest comprend **99 tests répartis dans quinze fichiers**.

| Fichier dans `tests/` | Tests | Vérifications |
|---|---:|---|
| `softDelete.test.js` | 3 | Accès aux archives, anciens documents, retrait et restauration |
| `edgeCases.test.js` | 5 | Profil public, compte absent, jeton expiré, route inconnue et panne de transaction |
| `session.test.js` | 3 | Rotation du cookie, déconnexion, contrôle de l’origine et journalisation |
| `api.test.js` | 20 | Catalogue, authentification, droits d’accès, utilisateurs et commandes |
| `docs.test.js` | 3 | Swagger, OpenAPI et préautorisation CORS pour PATCH |
| `security.test.js` | 9 | Clés interdites, validation des types, coût bcrypt et confidentialité |
| `transactions.test.js` | 3 | Rupture, produit absent et concurrence sur la dernière unité |
| `statsCache.test.js` | 9 | Expiration, accès, concurrence, erreurs et invalidation après transaction |
| `stats.test.js` | 10 | Accès administrateur, confidentialité, calcul des ventes et filtre annuel |
| `productFilters.test.js` | 11 | Prix, stock, recherche, validation et pagination |
| `reviews.test.js` | 8 | Validation, unicité, pagination, droits et moyenne des avis |
| `favorites.test.js` | 4 | Accès, validation, ajout sans doublon et retrait |
| `checkout.test.js` | 2 | Parcours client et annulation de la commande en cas de panne |
| `db.test.js` | 2 | Simulation du succès et de l’échec de la connexion MongoDB |
| `errorHandler.test.js` | 7 | Réponses HTTP 400, 403, 409 et 500, dont le masquage des détails en production |

**Attention** — Avant de lancer la suite complète, vérifier que `MONGO_URI_TEST` cible une base distincte nommée `catalogue_test`. Le fichier `api.test.js` utilise des identifiants propres à chaque exécution et nettoie ses données après les tests.

Depuis le dossier `api`, choisir une commande selon l’objectif.

| Commande | Résultat |
|---|---|
| `npm test` | Exécute les 99 tests |
| `npm test -- --coverage` | Exécute les 99 tests et génère le rapport de couverture |
| `npm test -- --runTestsByPath tests/db.test.js tests/errorHandler.test.js` | Exécute les 9 tests unitaires sans connexion réelle à MongoDB |
| `npm test -- --runTestsByPath tests/docs.test.js` | Vérifie la documentation sans connexion à MongoDB |

### Avis et favoris

Pour tester uniquement ces deux modules, lancer `npm test -- --runTestsByPath tests/reviews.test.js tests/favorites.test.js`. Ces tests créent leurs propres données temporaires dans catalogue_test et les retirent ensuite.

Chaque ajout ou suppression d’avis recalcule la moyenne et le nombre de notes par agrégation dans la même transaction. La dernière suppression remet les deux valeurs à zéro. Pour lire la page suivante, transmettre la valeur de nextCursor dans cursor. Une valeur nulle marque la fin.

### Transactions et concurrence

Pour vérifier les commandes sur la base de test, lancer `npm test -- --runTestsByPath tests/transactions.test.js tests/checkout.test.js`. Les deux fichiers utilisent exclusivement des données temporaires dans catalogue_test.

Chaque commande regroupe les lignes identiques puis ouvre une session MongoDB. Dans `session.withTransaction()`, une écriture conditionnelle décrémente le stock de chaque produit seulement si la quantité demandée est disponible. Une rupture (400) ou un produit absent (404) annule les retraits précédents. Les prix proviennent de MongoDB. La création de la commande partage la même session, qui est fermée dans un bloc finally.

### Parcours client avec Jest et Supertest

Pour lancer uniquement le parcours client, utiliser cette commande dans le dossier `api`.

```bash
npm test -- --runTestsByPath tests/checkout.test.js
```

Le test utilise exclusivement la base `catalogue_test` de `MONGO_URI_TEST`. Il inscrit un client, le connecte et utilise son JWT pour commander deux articles au prix unitaire de 15. Il contrôle le total de 30, le passage du stock de 3 à 1 et la présence de la commande dans l'historique. Il supprime ensuite ses propres données de test. Supertest appelle Express directement, sans lancer `npm run dev`.

Le second test simule une panne après l’insertion de la commande, avant la validation de la transaction MongoDB. Il vérifie que le stock et le nombre de commandes restent inchangés. Le serveur ne répond avec le code 201 qu’après validation de la transaction.

### Couverture du code

Utiliser une base de test isolée nommée `catalogue_test` sur un replica set. Exécuter `npm test -- --coverage` et ouvrir `coverage/lcov-report/index.html`.

Si Jest signale une erreur d’import dynamique du pilote MongoDB sous Windows, lancer ces commandes dans une nouvelle fenêtre PowerShell. L’option ne vaut que pour ce terminal.

```powershell
$env:NODE_OPTIONS = "--experimental-vm-modules"
npm test -- --coverage
```

Le dernier bilan de la partie 3 porte sur 99 tests réussis dans 15 suites. Le périmètre de couverture exclut les scripts et le démarrage du serveur.

| Indicateur | Éléments exécutés | Couverture |
|---|---:|---:|
| Instructions | 542 / 547 | 99,09 % |
| Branches | 180 / 197 | 91,37 % |
| Fonctions | 84 / 84 | 100 % |
| Lignes | 486 / 486 | 100 % |

## Points d'accès

| Méthode et URL | Accès | Description |
|---|---|---|
| `GET /health` | Public | État du serveur |
| `POST /auth/register` | Public | Création d'un compte (rôle `user`) |
| `POST /auth/login` | Public | Connexion, renvoie le jeton JWT |
| `POST /auth/refresh` | Cookie valide | Renouvelle le JWT et le cookie |
| `POST /auth/logout` | Cookie si présent | Révoque le renouvellement et efface le cookie |
| `GET /auth/me` | Connecté | Profil de l'utilisateur courant |
| `GET /products` | Public | Liste paginée, filtrable, triable |
| `GET /products/categories` | Public | Liste des catégories |
| `GET /products/:id` | Public | Détails d'un produit |
| `POST /products` | Admin | Création |
| `PUT /products/:id` | Admin | Modification |
| `DELETE /products/:id` | Admin | Archiver le produit (204) |
| `GET /products/archived` | Admin | Archives paginées avec page et limit |
| `PATCH /products/:id/restore` | Admin | Restaurer le produit (200) |
| `POST /orders` | Connecté | Création d'une commande depuis le panier |
| `GET /orders` | Connecté | Ses commandes (toutes pour un admin) |
| `GET /orders/:id` | Propriétaire ou admin | Détails d'une commande |
| `GET /products/:id/reviews` | Public | Avis avec auteur, note et commentaire, limit de 1 à 50, cursor facultatif |
| `POST /products/:id/reviews` | Connecté | Note entière de 1 à 5, commentaire facultatif de 500 caractères maximum, doublon refusé (409) |
| `DELETE /reviews/:id` | Auteur ou admin | Supprimer un avis et recalculer la moyenne |
| `GET /users/me/favorites` | Connecté | Mes favoris avec titre, prix et miniature |
| `POST /users/me/favorites/:productId` | Connecté | Ajouter une seule fois, added vaut false si déjà présent |
| `DELETE /users/me/favorites/:productId` | Connecté | Retirer un favori |
| `GET /stats/top-customers` | Admin | Cinq clients classés par montant décroissant |
| `GET /stats/sales-by-category` | Admin | Chiffre d’affaires par catégorie actuelle, au prix de vente historique |
| `GET /stats/monthly-revenue?year=2026` | Admin | Montant et nombre de commandes par mois UTC, année facultative |
| `GET /users` | Admin | Liste des utilisateurs |

Toutes les URL sont préfixées par `/api/v1`. Le jeton est envoyé dans l'en-tête `Authorization: Bearer <token>`.

Paramètres de `GET /products` : `page`, `limit` (plafonné à 50), `category`, `q` (recherche dans le titre), `sort` (`price`, `-price`, `rating`, `-rating`). Les bornes facultatives `minPrice` et `maxPrice` sont inclusives. Le paramètre `inStock=true` exclut les ruptures. Avec `false` ou sans ce paramètre, tous les stocks sont acceptés. Un prix négatif ou des bornes inversées entraînent un code 400.

Avec `GET /api/v1/products?q=mascara&fullText=true&limit=5`, MongoDB recherche les mots du titre et de la description via l’index product_text. Le titre reçoit un poids de 5 et la description un poids de 1. Le score de pertinence est décroissant par défaut, avec départage par identifiant. Un tri explicite prend la priorité. La recherche classique par fragment de titre reste disponible sans fullText. Dans React, cocher « Titre et description » pour activer ce mode. Redémarrer le serveur pour que Mongoose initialise l’index.

Exemple combiné : `GET /api/v1/products?minPrice=10&maxPrice=50&inStock=true&sort=price&page=1&limit=5`.

La réponse contient `data`, `page`, `total` et `pages`.

## Sécurité

- Mots de passe hachés avec bcrypt (coût 12 pour les nouvelles inscriptions), jamais renvoyés (`select: false`)
- Jeton JWT (identifiant et rôle) avec expiration
- Contrôle d'accès par rôles (`auth` puis `authorize('admin')`)
- CORS limité à `CLIENT_URL`, en-têtes de protection avec helmet
- Limitation des tentatives sur `/auth/login` (10 par 15 minutes et par IP, réponse 429)
- Taille des corps de requête limitée à 10 ko
- Prix des commandes recalculé côté serveur, stock vérifié puis décrémenté
- Même message d'erreur pour un email inconnu et un mauvais mot de passe

Une requête sans jeton valide reçoit le code `401` sur une route protégée. Un utilisateur connecté qui tente une opération réservée aux administrateurs reçoit le code `403`.

### Entrées et mots de passe

Après le décodage JSON et avant les routes, sanitize examine les clés du corps, des tableaux imbriqués et des paramètres de requête. Les clés commençant par $ ou contenant un point entraînent une réponse 400. Les valeurs textuelles ordinaires peuvent contenir ces caractères. Les routes vérifient aussi le type des champs.

Pour comparer les coûts bcrypt, exécuter `node src/scripts/benchmarkBcrypt.js`. Après échauffement, les médianes de cinq mesures locales étaient de 116,8 ms (10), 463,9 ms (12) et 1 855,3 ms (14). Le coût 12 augmente le travail de hachage tout en restant sous une demi-seconde sur ce poste. Les anciens comptes restent compatibles. Vérifier les protections seules avec `npm test -- --runTestsByPath tests/security.test.js`.

### Accès MongoDB et rotation

Dans [Atlas](https://www.mongodb.com/docs/atlas/security-add-mongodb-users/), créer un utilisateur dédié à l’API avec le rôle readWrite sur catalogue uniquement. Pour les tests, la démonstration et les mesures, utiliser des identités séparées et des environnements de lancement distincts. Les scripts de la partie 3 sélectionnent explicitement leur base. Ne pas élargir les droits du serveur pour exécuter ces scripts.

Utiliser une URI mongodb+srv avec TLS et la validation des certificats active. Limiter les adresses autorisées aux clients nécessaires. Après configuration, vérifier le rôle avec connectionStatus, la lecture du catalogue et le refus d’accès à catalogue_test. Un résultat vide ne prouve pas un refus.

Pour renouveler les accès, créer une nouvelle identité restreinte, mettre à jour MONGO_URI hors Git, redémarrer les services, vérifier leur fonctionnement et retirer l’ancien accès une fois ses autres usages identifiés. Pour JWT_SECRET, générer un secret aléatoire indépendant, mettre à jour toutes les instances et les redémarrer. Les anciens JWT ne seront plus acceptés. En cas de compromission, révoquer également les sessions de renouvellement. Ne jamais publier de secret ou de sauvegarde dans Git.

### Sauvegarde et restauration

Depuis api, démarrer le projet Docker Compose catalogue-full et vérifier que mongo est sain. La sauvegarde ponctuelle utilise les outils du conteneur mongo. Elle concerne uniquement sa base catalogue. Les données Atlas et PostgreSQL ne sont pas incluses.

```powershell
npm run backup
```

Le script écrit dans CatalogueBackups sous le profil Windows, hors du projet. CATALOGUE_BACKUP_DIR permet de choisir un autre dossier privé. Le transfert binaire passe par Node, sans redirection texte PowerShell. Un fichier temporaire devient une archive .archive.gz après réussite de mongodump. Le nom contient la date UTC et une empreinte SHA-256. Garder le nom intact. Le contrôle détecte une corruption accidentelle mais ne garantit pas l’authenticité de l’archive. La compression ne chiffre pas les données. Placer les sauvegardes réelles dans un dossier chiffré à accès restreint. Préférer un moment sans écriture pour la cohérence entre collections.

Pour une restauration de contrôle, utiliser le chemin complet renvoyé par la sauvegarde. Remplacer le chemin ci-dessous par celui du fichier choisi.

```powershell
npm run restore -- "C:\chemin\catalogue-date-empreinte.archive.gz"
```

Le script vérifie l’empreinte avant de lancer mongorestore. Les collections sont restaurées dans une nouvelle base catalogue_restore suivie d’un identifiant unique. La base source reste intacte. Vérifier les documents et les index avant toute réutilisation. Les archives et les bases de contrôle ne sont pas supprimées automatiquement.

Pour tester hors Docker, installer MongoDB Database Tools et définir CATALOGUE_LOCAL_PORT dans le terminal sur le port d’un serveur MongoDB de test local sans authentification, accessible uniquement sur 127.0.0.1. Le script ne lit aucune URI Atlas. Ouvrir un nouveau terminal sans cette variable pour revenir à Docker.

#### Simulation de la planification Windows

La commande suivante simule une tâche quotidienne sans l’enregistrer. L’installation du projet et les commandes npm ne créent aucune tâche.

```powershell
.\src\scripts\scheduleBackup.ps1 -At 20:00 -WhatIf
```

L’activation est facultative et nécessite de lancer volontairement le script sans -WhatIf. La tâche utilise le compte Windows connecté, avec des droits limités. Docker Desktop et le service mongo doivent tourner à l’heure prévue. La tâche évite les exécutions simultanées et ne remplace pas automatiquement une tâche existante.

Documentation : [mongodump](https://www.mongodb.com/docs/database-tools/mongodump/) et [mongorestore](https://www.mongodb.com/docs/database-tools/mongorestore/).

### Audit des dépendances

Résultats du 14 décembre 2026, obtenus depuis le dossier `api`.

| Commande | Périmètre | Résultat |
|---|---|---|
| `npm audit` | Toutes les dépendances | 19 vulnérabilités de gravité modérée |
| `npm audit --omit=dev` | Dépendances de production | Aucune vulnérabilité connue détectée |

Les alertes concernent `glob` et `minimatch` dans les dépendances de développement de Jest et de Nodemon. Relancer les deux commandes après une mise à jour des dépendances. Les résultats peuvent aussi évoluer avec la publication de nouveaux avis de sécurité.

## Structure

```
api/
├── server.js            démarrage (connexion base puis écoute)
├── app.js               application Express (testable sans ouvrir de port)
├── tests/               tests Jest et Supertest
├── postman/             collection Postman exportée
└── src/
    ├── config/          connexion MongoDB
    ├── models/          User, Product, Order
    ├── controllers/     logique métier
    ├── routes/          routeurs Express
    ├── middlewares/     auth, authorize, validate, wrap, erreurs, limiteur
    └── scripts/         seed.js
```

## Collection Postman

1. Démarrer l’API sur une base de démonstration avec un compte administrateur.
2. Importer [Catalogue.postman_collection.json](postman/Catalogue.postman_collection.json) dans Postman.
3. Dans les variables de la collection, vérifier `baseUrl` (par défaut `http://localhost:3000/api/v1`) et renseigner localement `adminEmail` et `adminPassword`. Ne pas exporter les identifiants.
4. Dans le Collection Runner, lancer les 29 requêtes dans l’ordre, en une seule itération. Les scripts transmettent les jetons et les identifiants entre requêtes pendant cette exécution.

Chaque exécution complète crée un compte client et une commande qui restent en base. Elle archive le produit créé pour le test.

Pour un essai manuel, envoyer `POST /auth/login` avec un corps JSON contenant `email` et `password`. Copier la valeur de `token` dans *Authorization → Bearer Token* pour appeler `GET /auth/me`.
