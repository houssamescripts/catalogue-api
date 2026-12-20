const path = require('node:path');
const { randomInt, randomUUID } = require('node:crypto');
require('dotenv').config({ path: path.join(__dirname, '../../.env'), quiet: true });
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const { bcryptCost } = require('../config/password');
const Product = require('../models/Product');
const User = require('../models/User');
const Order = require('../models/Order');
const Review = require('../models/Review');

const database = 'catalogue_demo';
const now = new Date();
const monthStart = offset => Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1);
function dates(i) {
  const offset = i % 12;
  const start = monthStart(offset);
  const end = offset === 0 ? now.getTime() : monthStart(offset - 1);
  const createdAt = new Date(start + Math.floor(Math.random() * (end - start)));
  return { createdAt, updatedAt: createdAt };
}

async function seed() {
  const { MONGO_URI, ADMIN_PASSWORD, ADMIN_EMAIL } = process.env;
  if (!MONGO_URI || !MONGO_URI.split('?')[0].endsWith('/' + database)) {
    throw new Error('Utiliser une base de démonstration dédiée nommée catalogue_demo.');
  }
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.trim().length < 8 ||
      ADMIN_PASSWORD.startsWith('REMPLACER_')) {
    throw new Error('Configurer ADMIN_EMAIL et ADMIN_PASSWORD (8 caractères minimum).');
  }
  await mongoose.connect(MONGO_URI, { dbName: database, autoIndex: false, autoCreate: false });
  const models = [User, Product, Review, Order];
  for (const model of models) {
    if (await model.exists({})) throw new Error('Base non vide. Aucune donnée remplacée.');
  }
  const response = await fetch('https://dummyjson.com/products?limit=30');
  if (!response.ok) throw new Error('DummyJSON indisponible');
  const { products } = await response.json();
  if (products.length !== 30) throw new Error('30 produits attendus.');

  // Les index doivent être prêts avant la première insertion.
  for (const model of models) {
    await model.createCollection();
    await model.createIndexes();
  }
  await Review.init();
  const clientHash = await bcrypt.hash(process.env.DEMO_CLIENT_PASSWORD || randomUUID(), bcryptCost);
  const adminHash = await bcrypt.hash(ADMIN_PASSWORD, bcryptCost);
  const createdAt = new Date(monthStart(11));

  await mongoose.connection.transaction(async session => {
    const catalog = await Product.insertMany(products.map(p => ({
      title: p.title, description: p.description, category: p.category,
      price: p.price, stock: p.stock, thumbnail: p.thumbnail, createdAt,
    })), { session });
    const clients = await User.insertMany(Array.from({ length: 50 }, (_, i) => ({
      nom: 'Client ' + (i + 1), email: 'client' + (i + 1) + '@example.test',
      password: clientHash, createdAt,
      favorites: [catalog[i % catalog.length]._id, catalog[(i + 1) % catalog.length]._id],
    })), { session });
    await User.create([{ nom: 'Admin', email: ADMIN_EMAIL, password: adminHash, role: 'admin' }], { session });

    // Six produits distincts par client, dix avis par produit.
    const comments = ['Décevant', 'À améliorer', 'Correct', 'Très bien', 'Excellent'];
    const reviews = Array.from({ length: 300 }, (_, i) => {
      const rating = randomInt(1, 6);
      return {
        user: clients[Math.floor(i / 6)]._id, product: catalog[i % catalog.length]._id,
        rating, comment: comments[rating - 1], ...dates(i),
      };
    });
    await Review.insertMany(reviews, { session });
    const ratings = await Review.aggregate([
      { $group: { _id: '$product', rating: { $avg: '$rating' }, ratingCount: { $sum: 1 } } },
    ]).session(session);
    await Product.bulkWrite(ratings.map(({ _id, rating, ratingCount }) => ({
      updateOne: { filter: { _id }, update: { $set: { rating, ratingCount } } },
    })), { session });

    // Historique fictif. Le stock importé représente le solde actuel.
    const orders = Array.from({ length: 200 }, (_, i) => {
      const first = randomInt(catalog.length);
      const items = Array.from({ length: randomInt(1, 4) }, (_, j) => {
        const p = catalog[(first + j) % catalog.length];
        return { product: p._id, title: p.title, price: p.price, quantity: randomInt(1, 4) };
      });
      const total = items.reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0) / 100;
      return { user: clients[randomInt(clients.length)]._id, items, total,
        status: ['pending', 'paid', 'shipped'][randomInt(3)], ...dates(i) };
    });
    await Order.insertMany(orders, { session });
  });
  console.log('catalogue_demo : 50 clients, 1 admin, 30 produits, 300 avis et 200 commandes.');
}

seed().catch(err => {
  console.error('Peuplement interrompu.', err.message.split(process.env.ADMIN_PASSWORD || '\0').join('[masqué]'));
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
