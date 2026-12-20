const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const Product = require('../src/models/Product');
const Order = require('../src/models/Order');
const { tokens } = require('./catalogueFixture')();

const ids = [];
async function article(title, stock) {
  const _id = new mongoose.Types.ObjectId();
  ids.push(_id);
  await Product.create({ _id, title, category: 'Test transaction', price: 10, stock });
  return String(_id);
}

const buy = (client, ...products) => request(app).post('/api/v1/orders')
  .set('Authorization', tokens[client])
  .send({ items: products.map(productId => ({ productId, quantity: 1 })) });

// Nettoyer uniquement les articles de ce test avant la déconnexion de la fixture.
afterEach(async () => {
  if (ids.length && mongoose.connection.readyState === 1) {
    await Order.deleteMany({ 'items.product': { $in: ids } });
    await Product.deleteMany({ _id: { $in: ids } });
    ids.length = 0;
  }
});

test('rupture du second produit : le premier stock est restauré et aucune commande ne reste', async () => {
  const first = await article('Clavier', 3);
  const second = await article('Souris', 0);
  const response = await buy(0, first, second).expect(400);
  expect(response.body.message).toContain('Souris');
  expect((await Product.findById(first)).stock).toBe(3);
  expect((await Product.findById(second)).stock).toBe(0);
  expect(await Order.countDocuments({ 'items.product': { $in: [first, second] } })).toBe(0);
});

test('second produit inexistant : 404 et annulation du premier retrait', async () => {
  const first = await article('Écran', 2);
  await buy(0, first, String(new mongoose.Types.ObjectId())).expect(404);
  expect((await Product.findById(first)).stock).toBe(2);
  expect(await Order.countDocuments({ 'items.product': first })).toBe(0);
});

test('deux clients pour la dernière unité : une seule commande validée', async () => {
  const last = await article('Casque', 1);
  const results = await Promise.all([buy(0, last), buy(1, last)]);
  expect(results.map(r => r.status).sort()).toEqual([201, 400]);
  expect((await Product.findById(last)).stock).toBe(0);
  expect(await Order.countDocuments({ 'items.product': last })).toBe(1);
});
