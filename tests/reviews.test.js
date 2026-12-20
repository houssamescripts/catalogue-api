const request = require('supertest');
const app = require('../app');
const Product = require('../src/models/Product');
const { product, tokens } = require('./catalogueFixture')();
const path = '/api/v1/products/' + product + '/reviews';
const post = (i, rating, comment) => request(app).post(path)
  .set('Authorization', tokens[i]).send({ rating, comment });
const remove = (i, id) => request(app).delete('/api/v1/reviews/' + id).set('Authorization', tokens[i]);

test('401 sans jeton', () => request(app).post(path).send({ rating: 5 }).expect(401));
test('400 note hors limites', () => post(0, 6).expect(400));
test('400 note décimale', () => post(0, 2.5).expect(400));
test('400 commentaire trop long', () => post(0, 4, 'a'.repeat(501)).expect(400));
test('400 curseur invalide', () => request(app).get(path + '?cursor=abc').expect(400));
test('400 identifiant invalide', () => request(app).get('/api/v1/products/abc/reviews').expect(400));
test('404 produit absent', () => request(app).get('/api/v1/products/000000000000000000000000/reviews').expect(404));

test('création, unicité, moyenne, curseur, droits et suppression du dernier avis', async () => {
  const first = (await post(0, 5, 'Excellent').expect(201)).body.review;
  await post(0, 1).expect(409);
  const second = (await post(1, 2).expect(201)).body.review;
  expect(await Product.findById(product)).toMatchObject({ rating: 3.5, ratingCount: 2 });
  const page = (await request(app).get(path + '?limit=1').expect(200)).body;
  expect(page.nextCursor).toBe(second._id);
  expect(page.data).toHaveLength(1);
  expect(Object.keys(page.data[0].user).sort()).toEqual(['_id', 'nom']);
  const last = (await request(app).get(path + '?limit=1&cursor=' + page.nextCursor).expect(200)).body;
  expect(last.data[0]._id).toBe(first._id);
  expect(last.nextCursor).toBeNull();
  await remove(1, first._id).expect(403);
  await remove(0, first._id).expect(204);
  expect(await Product.findById(product)).toMatchObject({ rating: 2, ratingCount: 1 });
  await remove(2, second._id).expect(204);
  await remove(2, second._id).expect(404);
  expect(await Product.findById(product)).toMatchObject({ rating: 0, ratingCount: 0 });
});
