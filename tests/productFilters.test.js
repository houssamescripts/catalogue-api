const mongoose = require('mongoose');
const request = require('supertest');
const { randomUUID } = require('node:crypto');
const Product = require('../src/models/Product');
const app = require('../app');

const category = randomUUID();
const list = options => request(app).get('/api/v1/products').query({ category, ...options });
beforeAll(async () => {
  const uri = process.env.MONGO_URI_TEST;
  if (!uri || new URL(uri).pathname !== '/catalogue_test') throw Error('Base de test requise');
  await mongoose.connect(uri, { dbName: 'catalogue_test', serverSelectionTimeoutMS: 10000 });
  await Product.init();
  await Product.insertMany([
    ['Stylo A+', 0, 3], ['Stylo A', 10, 1], ['Stylo B', 12, 0],
    ['Stylo C', 15.5, 2], ['Carnet', 14, 2], ['Stylo D', 16, 1],
  ].map(([title, price, stock]) => ({ title, price, stock, category })));
});

afterAll(async () => {
  try {
    if (mongoose.connection.readyState === 1) await Product.deleteMany({ category });
  } finally {
    await mongoose.disconnect();
  }
});

test('bornes incluses, recherche, disponibilité, tri et pagination', async () => {
  const options = { q: 'stylo', minPrice: 10, maxPrice: 15.5, inStock: true, sort: '-price', limit: 1 };
  const { body } = await list(options).expect(200);
  expect(body).toMatchObject({ total: 2, pages: 2, page: 1, data: [{ price: 15.5 }] });
  expect(body.data[0]).not.toHaveProperty('__v');
  expect(body.data[0]).toHaveProperty('description');
  const second = await list({ ...options, page: 2 }).expect(200);
  expect(second.body.data[0].price).toBe(10);
});
test('prix maximum zéro', async () => {
  expect((await list({ maxPrice: 0 }).expect(200)).body.total).toBe(1);
});
test('prix minimum seul et produits en rupture inclus', async () => {
  expect((await list({ minPrice: 12, inStock: false }).expect(200)).body.total).toBe(4);
});
test('le signe plus dans le titre est littéral', async () => {
  expect((await list({ q: 'A+' }).expect(200)).body.total).toBe(1);
});
test.each([{ minPrice: -1 }, { maxPrice: 'abc' }, { minPrice: 3, maxPrice: 2 }, { inStock: 'oui' }])(
  '400 pour un filtre invalide %j', options => list(options).expect(400)
);

test('plein texte sur deux champs, priorité au titre et pagination stable', async () => {
  const group = randomUUID();
  try {
    await Product.insertMany([
      { category: group, title: 'Dossier', description: 'Zéphyr', price: 7, stock: 0 },
      { category: group, title: 'Zéphyr', description: 'Papier', price: 12, stock: 2 },
    ]);
    const options = { category: group, fullText: true, q: 'zéphyr', limit: 1 };
    const first = (await list(options).expect(200)).body;
    const second = (await list({ ...options, page: 2 }).expect(200)).body;
    expect(first).toMatchObject({ total: 2, pages: 2, data: [{ title: 'Zéphyr' }] });
    expect(second.data[0].title).toBe('Dossier');
    expect(first.data[0].score).toBeGreaterThan(second.data[0].score);
    expect((await list({ ...options, sort: 'price' }).expect(200)).body.data[0].price).toBe(7);
    expect((await list({ ...options, inStock: true }).expect(200)).body.total).toBe(1);
  } finally {
    await Product.deleteMany({ category: group });
  }
});

test('plein texte sans terme refusé', () => list({ fullText: true, q: '  ' }).expect(400));
test('mode de recherche invalide refusé', () => list({ fullText: 'oui' }).expect(400));
