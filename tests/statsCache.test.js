const request = require('supertest');
const app = require('../app');
const { sendStats, invalidateStats } = require('../src/statsCache');
const Product = require('../src/models/Product');
const Order = require('../src/models/Order');

beforeEach(invalidateStats);
afterEach(() => jest.restoreAllMocks());

const response = () => ({ set: jest.fn(), json: jest.fn() });

test('expiration après 60 secondes, sans attendre réellement une minute', async () => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(0);
  const load = jest.fn().mockResolvedValue([]);
  await sendStats(response(), 'a', load);
  clock.mockReturnValue(59999);
  await sendStats(response(), 'a', load);
  expect(load).toHaveBeenCalledTimes(1);
  clock.mockReturnValue(60000);
  await sendStats(response(), 'a', load);
  expect(load).toHaveBeenCalledTimes(2);
});

test('deux lectures simultanées partagent le même calcul', async () => {
  const load = jest.fn().mockResolvedValue([]);
  await Promise.all([sendStats(response(), 'a', load), sendStats(response(), 'a', load)]);
  expect(load).toHaveBeenCalledTimes(1);
});

test('une erreur ne reste pas en cache', async () => {
  const load = jest.fn().mockRejectedValueOnce(Error('panne')).mockResolvedValue([]);
  await expect(sendStats(response(), 'a', load)).rejects.toThrow('panne');
  await sendStats(response(), 'a', load);
  expect(load).toHaveBeenCalledTimes(2);
});

test('un calcul ancien en échec ne supprime pas le nouveau résultat', async () => {
  let reject;
  const pending = new Promise((_, fail) => { reject = fail; });
  const old = sendStats(response(), 'a', () => pending);
  invalidateStats();
  await sendStats(response(), 'a', () => [42]);
  reject(Error('panne'));
  await expect(old).rejects.toThrow('panne');
  const res = response();
  await sendStats(res, 'a', () => []);
  expect(res.json).toHaveBeenCalledWith({data:[42]});
});

test('éviction de la première entrée au-delà de 64 clés', async () => {
  for (let i = 0; i < 65; i++) await sendStats(response(), String(i), () => []);
  const res = response();
  await sendStats(res, '0', () => []);
  expect(res.set).toHaveBeenCalledWith('X-Cache', 'MISS');
});

describe('Statistiques Express et MongoDB', () => {
  const { product, tokens } = require('./catalogueFixture')();
  const read = (path, i = 2) => request(app).get('/api/v1/stats/' + path).set('Authorization', tokens[i]);
  const buy = quantity => request(app).post('/api/v1/orders').set('Authorization', tokens[0])
    .send({ items: [{ productId: product, quantity }] });
  afterEach(async () => {
    if (Order.db.readyState === 1) await Order.deleteMany({ 'items.product': product });
  });

  test('le cache ne contourne pas les droits et évite une seconde agrégation', async () => {
    const aggregate = jest.spyOn(Order, 'aggregate');
    const first = await read('top-customers').expect(200).expect('X-Cache', 'MISS');
    await read('top-customers', 0).expect(403);
    await read('top-customers').expect(200, first.body).expect('X-Cache', 'HIT');
    expect(aggregate).toHaveBeenCalledTimes(1);
  });

  test('chaque année et la vue globale ont leur propre clé', async () => {
    for (const path of ['monthly-revenue', 'monthly-revenue?year=2025', 'monthly-revenue?year=2026']) {
      await read(path).expect(200).expect('X-Cache', 'MISS');
      await read(path).expect(200).expect('X-Cache', 'HIT');
    }
  });

  test('une commande refusée conserve le cache, une commande validée invalide toutes les vues', async () => {
    await Product.updateOne({ _id: product }, { stock: 1 });
    const paths = ['top-customers', 'sales-by-category', 'monthly-revenue?year=2026'];
    for (const path of paths) await read(path).expect(200).expect('X-Cache', 'MISS');
    await buy(2).expect(400);
    await read(paths[0]).expect(200).expect('X-Cache', 'HIT');
    await buy(1).expect(201);
    for (const path of paths) await read(path).expect(200).expect('X-Cache', 'MISS');
  });

  test('modifier la catégorie invalide les ventes par catégorie', async () => {
    await read('sales-by-category').expect(200);
    await request(app).put('/api/v1/products/' + product).set('Authorization', tokens[2])
      .send({ category: 'Papeterie' }).expect(200);
    await read('sales-by-category').expect(200).expect('X-Cache', 'MISS');
  });
});
