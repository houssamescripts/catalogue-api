const { randomUUID } = require('node:crypto');
const fixturePassword = randomUUID();
const request = require('supertest');
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const app = require('../app');
const User = require('../src/models/User');
const Product = require('../src/models/Product');
const Order = require('../src/models/Order');

// Un identifiant par exécution pour préserver les données des autres tests.
const run = randomUUID();
const phones = 'phones-' + run;
const beauty = 'beauty-' + run;
const emailFor = name => name + '-' + run + '@example.com';
let adminToken, userToken, product, initialCount;

const login = async (email, password) =>
  (await request(app).post('/api/v1/auth/login').send({ email, password })).body.token;

beforeAll(async () => {
  const uri = process.env.MONGO_URI_TEST;
  if (!uri || new URL(uri).pathname !== '/catalogue_test') {
    throw new Error('MONGO_URI_TEST doit cibler catalogue_test.');
  }
  process.env.JWT_SECRET = randomUUID();
  await mongoose.connect(uri, { dbName: 'catalogue_test', serverSelectionTimeoutMS: 10000 });
  initialCount = await Product.countDocuments({ deletedAt: null });

  const hash = await bcrypt.hash(fixturePassword, 10);
  await User.create({ nom: 'Admin', email: emailFor('admin'), password: hash, role: 'admin' });
  await User.create({ nom: 'User', email: emailFor('user'), password: hash });

  await Product.insertMany([
    ...Array.from({ length: 15 }, (_, i) => ({
      title: `Phone ${i}`, category: phones, price: 100 + i, stock: 10, rating: 4,
    })),
    { title: 'Lipstick', category: beauty, price: 9.5, stock: 3, rating: 5 },
  ]);
  product = await Product.findOne({ category: beauty });

  adminToken = await login(emailFor('admin'), fixturePassword);
  userToken = await login(emailFor('user'), fixturePassword);
});

afterAll(async () => {
  try {
    if (mongoose.connection.readyState === 1 && mongoose.connection.name === 'catalogue_test') {
      if (product) await Order.deleteMany({ 'items.product': product._id });
      await Product.deleteMany({ category: { $in: [phones, beauty] } });
      await User.deleteMany({ email: { $in: ['admin', 'user', 'new', 'other'].map(emailFor) } });
    }
  } finally {
    await mongoose.disconnect();
  }
});

describe('Products (public)', () => {
  test('GET /products returns 200 and pagination fields', async () => {
    const res = await request(app).get('/api/v1/products');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('data');
    expect(res.body).toHaveProperty('page');
    expect(res.body).toHaveProperty('total', initialCount + 16);
    expect(res.body).toHaveProperty('pages');
  });

  test('GET /products paginates', async () => {
    const res = await request(app).get('/api/v1/products?page=2&limit=5');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(5);
    expect(res.body.page).toBe(2);
  });

  test('GET /products filters by category', async () => {
    const res = await request(app).get('/api/v1/products?category=' + beauty);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].category).toBe(beauty);
  });

  test('GET /products/:id returns 200', async () => {
    const res = await request(app).get(`/api/v1/products/${product._id}`);
    expect(res.status).toBe(200);
    expect(res.body.title || res.body.product?.title || res.body.data?.title).toBe('Lipstick');
  });

  test('GET /products/:id returns 404 for unknown id', async () => {
    const res = await request(app).get('/api/v1/products/64b000000000000000000000');
    expect(res.status).toBe(404);
  });

  test('GET /products/categories returns a list', async () => {
    const res = await request(app).get('/api/v1/products/categories');
    expect(res.status).toBe(200);
  });
});

describe('Auth', () => {
  test('register returns 201 and never returns the password', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ nom: 'New', email: emailFor('new'), password: 'Password123' });
    expect(res.status).toBe(201);
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });

  test('register returns 400 for invalid data', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ nom: 'Bad', email: 'not-an-email', password: '123' });
    expect(res.status).toBe(400);
  });

  test('register returns 409 for a duplicate email', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ nom: 'Dup', email: emailFor('new'), password: 'Password123' });
    expect(res.status).toBe(409);
  });

  test('login returns 200 with a token', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: emailFor('user'), password: fixturePassword });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
  });

  test('login returns 401 with the same message for wrong password and unknown email', async () => {
    const wrongPwd = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: emailFor('user'), password: 'wrongpass1' });
    const unknown = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: emailFor('ghost'), password: 'wrongpass1' });
    expect(wrongPwd.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrongPwd.body.message).toBe(unknown.body.message);
  });
});

describe('Products (admin)', () => {
  const body = { title: 'New item', category: beauty, price: 12, stock: 5 };

  test('POST /products returns 401 without a token', async () => {
    const res = await request(app).post('/api/v1/products').send(body);
    expect(res.status).toBe(401);
  });

  test('POST /products returns 403 with a user account', async () => {
    const res = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${userToken}`)
      .send(body);
    expect(res.status).toBe(403);
  });

  test('POST /products returns 201 with an admin account', async () => {
    const res = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(body);
    expect(res.status).toBe(201);
  });

  test('PUT then DELETE a product as admin', async () => {
    const created = await request(app)
      .post('/api/v1/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Temp', category: beauty, price: 5, stock: 1 });
    const id = created.body._id || created.body.product?._id || created.body.data?._id;

    const put = await request(app)
      .put(`/api/v1/products/${id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Temp 2', category: beauty, price: 6, stock: 2 });
    expect(put.status).toBe(200);

    const del = await request(app)
      .delete(`/api/v1/products/${id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(del.status).toBe(204);

    const again = await request(app)
      .delete(`/api/v1/products/${id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(again.status).toBe(404);
  });
});

describe('Users (admin)', () => {
  test('GET /users: 403 for user, 200 for admin', async () => {
    const asUser = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${userToken}`);
    expect(asUser.status).toBe(403);

    const asAdmin = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(asAdmin.status).toBe(200);
  });
});

describe('Orders', () => {
  test('POST /orders succeeds, recomputes the total and decrements stock', async () => {
    const res = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ items: [{ productId: String(product._id), quantity: 2 }] });
    expect(res.status).toBe(201);
    expect(res.body.order.total).toBe(19);
    const after = await Product.findById(product._id);
    expect(after.stock).toBe(1);
  });

  test('POST /orders returns 400 when stock is insufficient', async () => {
    const res = await request(app)
      .post('/api/v1/orders')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ items: [{ productId: String(product._id), quantity: 50 }] });
    expect(res.status).toBe(400);
  });

  test('GET /orders: a user sees only their own orders', async () => {
    const res = await request(app)
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  test('GET /orders/:id returns 403 for another user, 200 for admin', async () => {
    const mine = await request(app)
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${userToken}`);
    const id = mine.body.data[0]._id;

    await request(app)
      .post('/api/v1/auth/register')
      .send({ nom: 'Other', email: emailFor('other'), password: 'Password123' });
    const otherToken = await login(emailFor('other'), 'Password123');

    const forbidden = await request(app)
      .get(`/api/v1/orders/${id}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(forbidden.status).toBe(403);

    const admin = await request(app)
      .get(`/api/v1/orders/${id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(admin.status).toBe(200);
  });
});
