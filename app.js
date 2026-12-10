const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const notFound = require('./src/middlewares/notFound');
const errorHandler = require('./src/middlewares/errorHandler');

const app = express();

app.use(helmet());
app.use(cors({
  origin: process.env.CLIENT_URL,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '10kb' }));

app.get('/api/v1/health', (req, res) => res.json({ status: 'OK' }));

app.use('/api/v1/products', require('./src/routes/productRoutes'));
app.use('/api/v1/auth', require('./src/routes/authRoutes'));
app.use('/api/v1/users', require('./src/routes/userRoutes'));
app.use('/api/v1/orders', require('./src/routes/orderRoutes'));
app.use(notFound);
app.use(errorHandler);

module.exports = app;