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

**Uniquement pour initialiser une base de démonstration**, exécuter `npm run seed`. Le script remplace tous les produits par 30 articles de DummyJSON et recrée le compte associé à `ADMIN_EMAIL`. Le script exige un mot de passe administrateur personnel de 8 caractères minimum avant toute modification. Il ne l’affiche pas.

Démarrer ensuite le serveur avec `npm run dev` pour le rechargement automatique ou `npm start` pour un lancement simple.

Ouvrir [la route de contrôle](http://localhost:3000/api/v1/health) puis [le catalogue](http://localhost:3000/api/v1/products?limit=1). La première vérifie que le serveur répond. La seconde vérifie aussi la lecture dans MongoDB.

## Documentation interactive

Après le démarrage du serveur, ouvrir [Swagger UI](http://localhost:3000/api-docs/) pour explorer les 16 opérations. Le [document OpenAPI au format JSON](http://localhost:3000/api-docs.json) est généré à partir de `src/docs/openapi.js`.

1. Ouvrir `GET /products`, cliquer sur *Try it out*, saisir `5` dans `limit` puis cliquer sur *Execute*.
2. Pour une route protégée, exécuter `POST /auth/login` avec un compte de démonstration. Copier uniquement la valeur de `token`.
3. Cliquer sur *Authorize*, coller le jeton sans le préfixe `Bearer` et valider. Tester `GET /auth/me`, puis utiliser *Logout* dans la fenêtre *Authorize*.

Les requêtes sont envoyées à la véritable API. Utiliser une base de démonstration pour les opérations qui modifient des données. Ne pas partager les captures de la réponse de connexion.

## Session et journalisation

Le JWT d’accès dure 15 minutes par défaut. Les valeurs de `JWT_EXPIRES` de 1m à 15m sont acceptées. Une ancienne valeur de 1h revient à 15 minutes. Le client garde le JWT en mémoire et envoie le jeton Bearer sur les routes protégées.

La connexion crée aussi un cookie `catalogue_refresh` (HttpOnly, Secure, SameSite=Strict) limité à `/api/v1/auth`. Utiliser localhost pour les deux applications en développement et HTTPS en déploiement. MongoDB conserve uniquement l’empreinte SHA-256 du secret aléatoire et son expiration. Chaque renouvellement remplace le cookie pour sept jours. Seule la dernière session du compte est renouvelable. La déconnexion révoque le renouvellement. Un JWT déjà émis reste valable jusqu’à son expiration.

Hors tests, le terminal affiche la méthode, le modèle de route, le statut et la durée. Pour vérifier, ouvrir la route de contrôle et chercher `GET /api/v1/health 200` dans le terminal. Les corps, cookies, identifiants de route et paramètres de recherche sont exclus.

## Docker Compose pour la démonstration locale

Depuis le dossier `api`, avec Docker Desktop démarré et un secret JWT personnel dans `.env`, exécuter les commandes suivantes.

```bash
docker compose config --quiet
docker compose up -d --build
docker compose ps
docker compose logs --tail 20 api
```

Vérifier [la santé de l’API Docker](http://localhost:3001/api/v1/health). Le conteneur utilise une base MongoDB vide et indépendante d’Atlas, dans un volume persistant avec un replica set à un membre. MongoDB ne publie aucun port sur la machine. Cette configuration locale sans authentification MongoDB est réservée à la démonstration. Pour connecter React, utiliser `VITE_API_URL=http://localhost:3001/api/v1` et redémarrer Vite. Les cookies de localhost sont partagés entre les ports. Éviter deux sessions simultanées sur les deux API. Arrêter avec `docker compose down` pour conserver le volume.

## Tests et couverture

La suite Jest comprend **36 tests répartis dans six fichiers**.

| Fichier dans `tests/` | Tests | Vérifications |
|---|---:|---|
| `session.test.js` | 3 | Rotation du cookie, déconnexion, contrôle de l’origine et journalisation |
| `api.test.js` | 20 | Catalogue, authentification, droits d’accès, utilisateurs et commandes |
| `docs.test.js` | 2 | Documentation Swagger et OpenAPI |
| `checkout.test.js` | 2 | Parcours client et annulation de la commande en cas de panne |
| `db.test.js` | 2 | Simulation du succès et de l’échec de la connexion MongoDB |
| `errorHandler.test.js` | 7 | Réponses HTTP 400, 403, 409 et 500, dont le masquage des détails en production |

**Attention** — Avant de lancer la suite complète, vérifier que `MONGO_URI_TEST` cible une base distincte nommée `catalogue_test`. Le fichier `api.test.js` efface les utilisateurs, produits et commandes de cette base avant ses tests.

Depuis le dossier `api`, choisir une commande selon l’objectif.

| Commande | Résultat |
|---|---|
| `npm test` | Exécute les 36 tests |
| `npm test -- --coverage` | Exécute les 36 tests et génère le rapport de couverture |
| `npm test -- --runTestsByPath tests/db.test.js tests/errorHandler.test.js` | Exécute les 9 tests unitaires sans connexion réelle à MongoDB |
| `npm test -- --runTestsByPath tests/docs.test.js` | Vérifie la documentation sans connexion à MongoDB |

### Parcours client avec Jest et Supertest

Pour lancer uniquement le parcours client, utiliser cette commande dans le dossier `api`.

```bash
npm test -- --runTestsByPath tests/checkout.test.js
```

Le test utilise exclusivement la base `catalogue_test` de `MONGO_URI_TEST`. Il inscrit un client, le connecte et utilise son JWT pour commander deux articles au prix unitaire de 15. Il contrôle le total de 30, le passage du stock de 3 à 1 et la présence de la commande dans l'historique. Il supprime ensuite ses propres données de test. Supertest appelle Express directement, sans lancer `npm run dev`.

Le second test simule une panne après l’insertion de la commande, avant la validation de la transaction MongoDB. Il vérifie que le stock et le nombre de commandes restent inchangés. Le serveur ne répond avec le code 201 qu’après validation de la transaction.

### Couverture du code

Après un lancement avec `--coverage`, ouvrir `coverage/lcov-report/index.html` puis sélectionner **All files**. Le 15 décembre 2026, les 36 tests ont réussi, y compris le test d’annulation de la transaction MongoDB.

| Indicateur | Éléments exécutés | Couverture |
|---|---:|---:|
| Instructions | 317 / 331 | 95,77 % |
| Branches | 84 / 99 | 84,84 % |
| Fonctions | 51 / 55 | 92,72 % |
| Lignes | 290 / 297 | 97,64 % |

La couverture des lignes est passée de 86,97 % à 97,64 % au fil des ajouts de tests et des modifications du code.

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
| `DELETE /products/:id` | Admin | Suppression |
| `POST /orders` | Connecté | Création d'une commande depuis le panier |
| `GET /orders` | Connecté | Ses commandes (toutes pour un admin) |
| `GET /orders/:id` | Propriétaire ou admin | Détails d'une commande |
| `GET /users` | Admin | Liste des utilisateurs |

Toutes les URL sont préfixées par `/api/v1`. Le jeton est envoyé dans l'en-tête `Authorization: Bearer <token>`.

Paramètres de `GET /products` : `page`, `limit` (plafonné à 50), `category`, `q` (recherche dans le titre), `sort` (`price`, `-price`, `rating`, `-rating`). La réponse contient `data`, `page`, `total` et `pages`.

## Sécurité

- Mots de passe hachés avec bcrypt (10 tours), jamais renvoyés (`select: false`)
- Jeton JWT (identifiant et rôle) avec expiration
- Contrôle d'accès par rôles (`auth` puis `authorize('admin')`)
- CORS limité à `CLIENT_URL`, en-têtes de protection avec helmet
- Limitation des tentatives sur `/auth/login` (10 par 15 minutes et par IP, réponse 429)
- Taille des corps de requête limitée à 10 ko
- Prix des commandes recalculé côté serveur, stock vérifié puis décrémenté
- Même message d'erreur pour un email inconnu et un mauvais mot de passe

Une requête sans jeton valide reçoit le code `401` sur une route protégée. Un utilisateur connecté qui tente une opération réservée aux administrateurs reçoit le code `403`.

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
4. Dans le Collection Runner, lancer les 20 requêtes dans l’ordre, en une seule itération. Les scripts transmettent les jetons et les identifiants entre requêtes pendant cette exécution.

Chaque exécution complète crée un compte client et une commande qui restent en base. Elle supprime le produit créé pour le test.

Pour un essai manuel, envoyer `POST /auth/login` avec un corps JSON contenant `email` et `password`. Copier la valeur de `token` dans *Authorization → Bearer Token* pour appeler `GET /auth/me`.
