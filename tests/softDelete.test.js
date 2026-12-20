const request = require('supertest');
const app = require('../app');
const Product = require('../src/models/Product');
const Order = require('../src/models/Order');
const { product, tokens } = require('./catalogueFixture')();
const base = '/api/v1/products';
const path = base + '/' + product;
const fav = '/api/v1/users/me/favorites';
const orders = '/api/v1/orders';
const admin = req => req.set('Authorization', tokens[2]);
const client = req => req.set('Authorization', tokens[0]);
const buy = () => client(request(app).post(orders)).send({ items: [{ productId: product, quantity: 1 }] });

test('archives et restauration réservées aux administrateurs', async () => {
  await request(app).get(base + '/archived').expect(401);
  await client(request(app).get(base + '/archived')).expect(403);
  await client(request(app).patch(path + '/restore')).expect(403);
  await client(request(app).delete(path)).expect(403);
});

test('un ancien produit sans deletedAt reste accessible', async () => {
  await Product.updateOne({ _id: product }, { $unset: { deletedAt: 1 }, $set: { category: product, stock: 3 } });
  await request(app).get(path).expect(200);
});

test('archivage, historique de commande, indisponibilité et restauration', async () => {
  await Product.updateOne({ _id: product }, { $set: { category: product, stock: 3 } });
  try {
    const id = (await buy().expect(201)).body.order._id;
    await client(request(app).post(fav + '/' + product)).expect(200);
    await client(request(app).post(path + '/reviews')).send({ rating: 5 }).expect(201);
    await admin(request(app).delete(path)).expect(204);
    await admin(request(app).delete(path)).expect(404);
    const stored = await Product.findById(product).select('+deletedAt');
    expect(stored.deletedAt).toBeInstanceOf(Date);
    expect(stored.stock).toBe(2);
    expect((await request(app).get(base).query({ category: product }).expect(200)).body.total).toBe(0);
    expect((await request(app).get(base + '/categories')).body).not.toContain(product);
    await request(app).get(path).expect(404);
    await admin(request(app).put(path)).send({ price: 9 }).expect(404);
    await request(app).get(path + '/reviews').expect(404);
    await client(request(app).post(path + '/reviews')).send({ rating: 4 }).expect(404);
    expect((await client(request(app).get(fav))).body.data).toHaveLength(0);
    await client(request(app).post(fav + '/' + product)).expect(404);
    await buy().expect(404);
    const history = await client(request(app).get(orders)).expect(200);
    expect(history.body.data.find(o => o._id === id).items[0]).toMatchObject({ title: 'Stylo', price: 4 });
    const archived = await admin(request(app).get(base + '/archived?limit=1')).expect(200);
    expect(archived.body.data[0]._id).toBe(product);
    await admin(request(app).patch(path + '/restore')).expect(200);
    await admin(request(app).patch(path + '/restore')).expect(404);
    expect((await request(app).get(path).expect(200)).body).toMatchObject({ stock: 2, ratingCount: 1, price: 4 });
    expect((await client(request(app).get(fav))).body.data[0]._id).toBe(product);
  } finally {
    await Order.deleteMany({ 'items.product': product });
  }
});
