const { randomUUID } = require('node:crypto');
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../app');
const User = require('../src/models/User');
const Product = require('../src/models/Product');
const Order = require('../src/models/Order');

const uri = process.env.MONGO_URI_TEST;
const credentials = {
  email: 'checkout-' + randomUUID() + '@example.com',
  password: randomUUID(),
};
let product;

beforeAll(async () => {
  if (!uri || !/\/catalogue_test$/.test(uri.split('?')[0])) {
    throw new Error('MONGO_URI_TEST doit cibler la base catalogue_test.');
  }
  await mongoose.connect(uri, { dbName: 'catalogue_test', serverSelectionTimeoutMS: 10000 });
  product = await Product.create({
    title: 'Carnet A5', category: 'papeterie', price: 15, stock: 3,
  });
});

afterAll(async () => {
  try {
    if (product) {
      await Order.deleteMany({ 'items.product': product._id });
      await Product.deleteOne({ _id: product._id });
      await User.deleteOne({ email: credentials.email });
    }
  } finally {
    await mongoose.disconnect();
  }
});

test('Inscription, connexion, commande et historique du nouveau client', async () => {
  // 1. Créer un client via la route publique.
  const signup = await request(app).post('/api/v1/auth/register')
    .send({ nom: 'Client test', ...credentials }).expect(201);
  const client = signup.body.user;
  expect(client.role).toBe('user');
  expect(client).not.toHaveProperty('password');

  // 2. Obtenir un vrai JWT avec les mêmes identifiants.
  const login = await request(app).post('/api/v1/auth/login')
    .send(credentials).expect(200);
  expect(login.body.user.id).toBe(client.id);
  expect(login.body.token).toEqual(expect.any(String));
  const bearer = 'Bearer ' + login.body.token;

  // 3. Le client transmet uniquement le produit et la quantité.
  const checkout = await request(app).post('/api/v1/orders')
    .set('Authorization', bearer)
    .send({ items: [{ productId: product.id, quantity: 2 }] }).expect(201);
  const order = checkout.body.order;
  expect(order).toMatchObject({
    user: client.id, total: 30, status: 'pending',
    items: [{ product: product.id, price: 15, quantity: 2 }],
  });
  expect((await Product.findById(product.id)).stock).toBe(1);

  // 4. Relire la commande avec le même compte.
  const history = await request(app).get('/api/v1/orders')
    .set('Authorization', bearer).expect(200);
  expect(history.body.data).toMatchObject([
    { _id: order._id, total: 30, user: { _id: client.id } },
  ]);
});

test('Un échec avant le commit annule la commande et la baisse du stock', async () => {
  const before = await Product.findById(product.id);
  const filter = { 'items.product': product._id };
  const count = await Order.countDocuments(filter);
  const create = Order.create.bind(Order);
  const insert = jest.spyOn(Order, 'create').mockImplementationOnce(async (docs, options) => {
    await create(docs, options);
    throw new Error('Panne simulée avant le commit');
  });
  try {
    const controller = require('../src/controllers/orderController');
    const req = {
      user: { id: new mongoose.Types.ObjectId() },
      body: { items: [{ productId: product.id, quantity: 1 }] },
    };
    await expect(controller.create(req, {})).rejects.toThrow('Panne simulée avant le commit');
  } finally {
    insert.mockRestore();
  }
  expect((await Product.findById(product.id)).stock).toBe(before.stock);
  expect(await Order.countDocuments(filter)).toBe(count);
});
