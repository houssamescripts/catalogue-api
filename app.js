const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const swaggerUi = require('swagger-ui-express');
const openapi = require('./src/docs/openapi');

const notFound = require('./src/middlewares/notFound');
const errorHandler = require('./src/middlewares/errorHandler');

const app = express();

if (process.env.NODE_ENV !== 'test') app.use(require('./src/middlewares/requestLogger'));
app.use(helmet());
app.use(cors({
  origin: process.env.CLIENT_URL,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '10kb' }));
app.use(require('./src/middlewares/sanitize'));

app.get('/api/v1/health', (req, res) => res.json({ status: 'OK' }));

app.use('/api/v1', require('./src/routes/reviewRoutes'));
app.use('/api/v1/users', require('./src/routes/favoriteRoutes'));
app.use('/api/v1/products', require('./src/routes/productRoutes'));
app.use('/api/v1/auth', require('./src/routes/authRoutes'));
app.use('/api/v1/users', require('./src/routes/userRoutes'));
app.use('/api/v1/stats', require('./src/routes/statsRoutes'));
app.use('/api/v1/orders', require('./src/routes/orderRoutes'));

// Documentation interactive et contrat OpenAPI au format JSON.
app.get('/api-docs.json', (req, res) => res.json(openapi));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(null, {
  customSiteTitle: 'Catalogue Produits | API',
  swaggerOptions: { url: '/api-docs.json', validatorUrl: null, persistAuthorization: false },
}));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
