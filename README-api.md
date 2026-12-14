# API Catalogue Produits (back-end)

API REST sécurisée pour le catalogue produits : Node.js, Express, MongoDB (Mongoose), JWT, bcrypt, Jest et Supertest. Architecture MVC.

## Prérequis

- Node.js 18 ou plus récent (le script de seed utilise `fetch`)
- Une base MongoDB : un cluster gratuit MongoDB Atlas, ou une installation locale

## Installation

```bash
git clone <url-du-depot-api>
cd api
npm install
```

Créer le fichier `.env` à partir du modèle, puis renseigner les vraies valeurs :

```bash
copy .env.example .env      # Windows
# cp .env.example .env       # macOS / Linux
```

| Variable | Rôle |
|---|---|
| `PORT` | Port de l'API (3000 par défaut) |
| `MONGO_URI` | URI MongoDB de l'application (base `catalogue`) |
| `MONGO_URI_TEST` | URI MongoDB des tests (base séparée `catalogue_test`) |
| `JWT_SECRET` | Secret de signature des jetons (longue chaîne aléatoire) |
| `JWT_EXPIRES` | Durée de validité du jeton (`1h`) |
| `CLIENT_URL` | Origine du front-end autorisée par CORS (`http://localhost:5173`) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Compte administrateur créé par le seed |

Le fichier `.env` n'est jamais versionné. Avec Atlas, ajouter votre adresse IP dans *Network Access*.

## Lancement

```bash
npm run seed    # insère 30 produits DummyJSON et crée le compte administrateur
npm run dev     # démarrage avec rechargement automatique (nodemon)
npm start       # démarrage simple
```

L'API écoute sur `http://localhost:3000/api/v1`. Test rapide : `GET /api/v1/health` renvoie `{ "status": "OK" }`.

Compte administrateur créé par le seed : `admin@catalogue.com` / `Admin1234` (modifiable avec `ADMIN_EMAIL` et `ADMIN_PASSWORD`).

## Tests

```bash
npm test                          # 20 tests Jest + Supertest
npx jest --coverage --runInBand   # rapport de couverture (dossier coverage/)
```

Les tests utilisent `MONGO_URI_TEST` et vident cette base à chaque exécution. Ils refusent de démarrer si l'URI ne contient pas `test`.

## Points d'accès

| Méthode et URL | Accès | Description |
|---|---|---|
| `POST /auth/register` | Public | Création d'un compte (rôle `user`) |
| `POST /auth/login` | Public | Connexion, renvoie le jeton JWT |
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

Paramètres de `GET /products` : `page`, `limit` (plafonné à 50), `category`, `q` (recherche dans le titre), `sort` (`price`, `-price`, `rating`). La réponse contient `data`, `page`, `total` et `pages`.

## Sécurité

- Mots de passe hachés avec bcrypt (10 tours), jamais renvoyés (`select: false`)
- Jeton JWT (identifiant et rôle) avec expiration
- Contrôle d'accès par rôles (`auth` puis `authorize('admin')`)
- CORS limité à `CLIENT_URL`, en-têtes de protection avec helmet
- Limitation des tentatives sur `/auth/login` (10 par 15 minutes et par IP, réponse 429)
- Taille des corps de requête limitée à 10 ko
- Prix des commandes recalculé côté serveur, stock vérifié puis décrémenté
- Même message d'erreur pour un email inconnu et un mauvais mot de passe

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

Importer le fichier du dossier `postman/` dans Postman. Les requêtes protégées demandent un jeton : se connecter avec `/auth/login`, puis le coller dans l'onglet *Authorization > Bearer Token*.