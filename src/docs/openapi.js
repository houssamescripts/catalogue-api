// Schémas partagés par les requêtes et les réponses.
const ref = name => ({ $ref: '#/components/schemas/' + name });
const array = items => ({ type: 'array', items });
const object = (properties, required) => ({
  type: 'object', properties, ...(required ? { required } : {}),
});
const text = { type: 'string' };
const id = { ...text, pattern: '^[a-fA-F0-9]{24}$', example: '64b123456789012345678901' };
const email = { ...text, format: 'email', example: 'client@example.com' };
const password = { ...text, format: 'password', writeOnly: true };
const price = { type: 'number', minimum: 0, example: 15 };
const quantity = { type: 'integer', minimum: 1, example: 2 };
const timestamps = {
  createdAt: { ...text, format: 'date-time' },
  updatedAt: { ...text, format: 'date-time' },
};
const user = { nom: { ...text, example: 'Sam' }, email, role: { ...text, enum: ['user', 'admin'] } };
const product = {
  title: { ...text, minLength: 1, example: 'Carnet A5' },
  category: { ...text, minLength: 1, example: 'papeterie' },
  price, stock: { type: 'integer', minimum: 0, example: 10 },
  description: text, thumbnail: text, rating: { type: 'number', minimum: 0, maximum: 5 },
};
const order = {
  _id: id, ...timestamps,
  items: array(object({ product: id, title: text, price, quantity })),
  total: { type: 'number', example: 30 },
  status: { ...text, enum: ['pending', 'paid', 'shipped'] },
};

const schemas = {
  Erreur: object({ message: text, errors: array(object({ field: text, message: text })) }, ['message']),
  Inscription: object({ nom: user.nom, email, password: { ...password, minLength: 8 } },
    ['nom', 'email', 'password']),
  Connexion: object({ email, password }, ['email', 'password']),
  Profil: object({ id, ...user }),
  Produit: object({ _id: id, ...product, ...timestamps }),
  NouveauProduit: object(product, ['title', 'category', 'price', 'stock']),
  Modification: object(product),
  Catalogue: object({
    data: array(ref('Produit')), page: { type: 'integer', example: 1 },
    total: { type: 'integer', example: 30 }, pages: { type: 'integer', example: 3 },
  }),
  Panier: object({
    items: { ...array(object({ productId: id, quantity }, ['productId', 'quantity'])), minItems: 1 },
  }, ['items']),
  CommandeCreee: object({ ...order, user: id }),
  Commande: object({ ...order, user: object({ _id: id, nom: text, email }) }),
};

// OpenAPI décrit les données JSON et les codes HTTP de chaque opération.
const json = schema => ({ 'application/json': { schema } });
const response = (description, schema) => ({ description, ...(schema ? { content: json(schema) } : {}) });
const body = name => ({ required: true, content: json(ref(name)) });
const error = description => response(description, ref('Erreur'));
const auth = [{ bearerAuth: [] }];
const invalid = error('Données ou identifiant invalides');
const unauthorized = error('Jeton absent, invalide ou expiré');
const forbidden = error('Droits insuffisants');
const adminErrors = { 401: unauthorized, 403: forbidden };
const missing = error('Produit introuvable');
const byId = [{ name: 'id', in: 'path', required: true, description: 'Identifiant MongoDB', schema: id }];
const query = (name, schema, description) => ({ name, in: 'query', schema, description });
const profile = object({ user: ref('Profil') });

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'Catalogue Produits', version: '1.0.0',
    description: 'Commencez par GET /products. Pour les routes protégées, utilisez POST /auth/login puis collez le jeton seul dans Authorize. Les écritures modifient la base connectée. Utilisez une base de démonstration.',
  },
  servers: [{ url: '/api/v1' }],
  components: {
    schemas,
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
  },
  paths: {
    '/health': {
      get: {
        tags: ['Serveur'], summary: 'Vérifier que le serveur répond',
        responses: { 200: response('Serveur disponible', object({ status: { ...text, example: 'OK' } })) },
      },
    },
    '/auth/register': {
      post: {
        tags: ['Authentification'], summary: 'Créer un compte utilisateur',
        description: 'Le serveur attribue le rôle user. Le mot de passe doit contenir au moins 8 caractères.',
        requestBody: body('Inscription'),
        responses: { 201: response('Compte créé', profile), 400: invalid, 409: error('Email déjà utilisé') },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Authentification'], summary: 'Obtenir un JWT de 15 minutes et un cookie HttpOnly',
        requestBody: body('Connexion'),
        responses: {
          200: response('Connexion réussie', object({ token: text, user: ref('Profil') })),
          400: invalid, 401: error('Identifiants incorrects'),
          429: error('Limite atteinte. 10 tentatives par adresse IP sur 15 minutes.'),
        },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Authentification'], summary: 'Renouveler le JWT et le cookie',
        description: 'Le navigateur envoie automatiquement le cookie catalogue_refresh.',
        responses: { 200: response('Session renouvelée', object({ token: text, user: ref('Profil') })), 401: unauthorized, 403: error('Origine refusée') },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Authentification'], summary: 'Révoquer le cookie de renouvellement',
        responses: { 204: { description: 'Cookie supprimé' }, 403: error('Origine refusée') },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Authentification'], summary: 'Consulter son profil', security: auth,
        responses: { 200: response('Profil connecté', profile), 401: unauthorized },
      },
    },
    '/products': {
      get: {
        tags: ['Produits'], summary: 'Rechercher, filtrer et trier les produits',
        parameters: [
          query('page', { type: 'integer', minimum: 1, default: 1 }, 'Numéro de page'),
          query('limit', { type: 'integer', minimum: 1, maximum: 50, default: 12 }, 'Produits par page'),
          query('category', text, 'Catégorie exacte, par exemple beauty'),
          query('q', text, 'Texte recherché dans le titre, sans distinction de casse'),
          query('sort', { ...text, enum: ['price', '-price', 'rating', '-rating'] }, 'Le préfixe - indique un ordre décroissant. Par défaut, les plus récents en premier.'),
        ],
        responses: { 200: response('Page du catalogue', ref('Catalogue')) },
      },
      post: {
        tags: ['Produits'], summary: 'Ajouter un produit (admin)', security: auth,
        requestBody: body('NouveauProduit'),
        responses: { 201: response('Produit créé', ref('Produit')), 400: invalid, ...adminErrors },
      },
    },
    '/products/categories': {
      get: {
        tags: ['Produits'], summary: 'Lister les catégories sans doublons',
        responses: { 200: response('Catégories triées', array(text)) },
      },
    },
    '/products/{id}': {
      parameters: byId,
      get: {
        tags: ['Produits'], summary: 'Consulter un produit',
        responses: { 200: response('Fiche produit', ref('Produit')), 400: invalid, 404: missing },
      },
      put: {
        tags: ['Produits'], summary: 'Modifier un produit (admin)', security: auth,
        description: 'Seuls les champs envoyés sont mis à jour.',
        requestBody: body('Modification'),
        responses: { 200: response('Produit modifié', ref('Produit')), 400: invalid, ...adminErrors, 404: missing },
      },
      delete: {
        tags: ['Produits'], summary: 'Supprimer un produit (admin)', security: auth,
        responses: { 204: response('Produit supprimé, sans contenu'), 400: invalid, ...adminErrors, 404: missing },
      },
    },
    '/orders': {
      post: {
        tags: ['Commandes'], summary: 'Valider un panier', security: auth,
        description: 'Copiez un _id de GET /products dans productId. Le serveur vérifie le stock, recalcule le total et décrémente le stock.',
        requestBody: body('Panier'),
        responses: {
          201: response('Commande enregistrée', object({ order: ref('CommandeCreee') })),
          400: error('Panier invalide ou stock insuffisant'), 401: unauthorized, 404: missing,
        },
      },
      get: {
        tags: ['Commandes'], summary: 'Lister ses commandes', security: auth,
        description: 'Un administrateur voit toutes les commandes.',
        responses: { 200: response('Commandes récentes en premier', object({ data: array(ref('Commande')) })), 401: unauthorized },
      },
    },
    '/orders/{id}': {
      parameters: byId,
      get: {
        tags: ['Commandes'], summary: 'Consulter une commande (propriétaire ou admin)', security: auth,
        responses: {
          200: response('Détail de la commande', object({ order: ref('Commande') })),
          400: invalid, 401: unauthorized, 403: forbidden, 404: error('Commande introuvable'),
        },
      },
    },
    '/users': {
      get: {
        tags: ['Administration'], summary: 'Lister les utilisateurs (admin)', security: auth,
        responses: {
          200: response('Utilisateurs sans mot de passe', object({ data: array(object({ _id: id, ...user, ...timestamps })) })),
          ...adminErrors,
        },
      },
    },
  },
};
