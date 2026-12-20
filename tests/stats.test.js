const request = require('supertest');
const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const app = require('../app');
const User = require('../src/models/User');
const Product = require('../src/models/Product');
const Order = require('../src/models/Order');

const base = '/api/v1/stats/';
const paths = ['top-customers', 'sales-by-category', 'monthly-revenue'];
const category = randomUUID();
const product = new mongoose.Types.ObjectId();
const ids = Array.from({ length: 7 }, () => new mongoose.Types.ObjectId());
const admin = path => request(app).get(base + path).set('Authorization', token('admin'));
const token = role => 'Bearer ' + jwt.sign({ id: String(ids[0]), role }, process.env.JWT_SECRET, { expiresIn: '5m' });

beforeAll(async () => {
  const uri = process.env.MONGO_URI_TEST;
  if (!uri || new URL(uri).pathname !== '/catalogue_test') throw Error('Base de test requise');
  process.env.JWT_SECRET = randomUUID();
  await mongoose.connect(uri, { dbName: 'catalogue_test', serverSelectionTimeoutMS: 10000 });
  const password = await require('bcrypt').hash(randomUUID(), 10);
  await User.insertMany(ids.map((_id, i) => ({
    _id, nom: 'Client ' + i, email: String(_id) + '@example.test', password, role: i ? 'user' : 'admin',
  })));
  await Product.create({ _id: product, category, title: 'Test', price: 99 });
  await Order.insertMany(ids.map((user, i) => ({
    user, status: i === 0 ? 'pending' : i % 2 ? 'paid' : 'shipped',
    items: [{ product, title: 'Test', price: 1.25, quantity: i || 100 }],
    total: 1.25 * (i || 100), createdAt: new Date(i === 6 ? '2099-01-01T00:00:00Z' : '2098-12-31T23:59:59Z'),
  })));
});

afterAll(async () => {
  try {
    if (mongoose.connection.readyState === 1) {
      await Order.deleteMany({ 'items.product': product });
      await Product.deleteOne({ _id: product });
      await User.deleteMany({ _id: { $in: ids } });
    }
  } finally {
    await mongoose.disconnect();
  }
});

test.each(paths)('401 sans connexion sur %s', path => request(app).get(base + path).expect(401));
test.each(paths)('403 pour un client sur %s', path =>
  request(app).get(base + path).set('Authorization', token('user')).expect(403));

test('top 5 décroissant sans champs privés et sans commande en attente', async () => {
  const { data } = (await admin(paths[0]).expect(200)).body;
  expect(data).toHaveLength(5);
  for (const row of data) {
    expect(Object.keys(row).sort()).toEqual(['nom', 'orderCount', 'revenue', 'userId']);
    expect(row.userId).not.toBe(String(ids[0]));
  }
  const totals = data.map(row => row.revenue);
  expect(totals).toEqual([...totals].sort((a, b) => b - a));
  expect(totals[0]).toBeGreaterThanOrEqual(7.5);
});
test('catégorie au prix de vente et quantités réelles', async () => {
  const { data } = (await admin(paths[1]).expect(200)).body;
  expect(data).toContainEqual({ category, revenue: 26.25 });
});
test('année UTC, fin décembre et exclusion des commandes en attente', async () => {
  const { data } = (await admin(paths[2] + '?year=2098').expect(200)).body;
  expect(data).toEqual([{ month: '2098-12', revenue: 18.75, orderCount: 5 }]);
});
test('400 pour une année invalide', () => admin(paths[2] + '?year=abc').expect(400));
