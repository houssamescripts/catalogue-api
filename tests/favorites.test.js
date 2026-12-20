const request = require('supertest');
const app = require('../app');
const { product, tokens } = require('./catalogueFixture')();
const path = '/api/v1/users/me/favorites';
const item = path + '/' + product;
const list = i => request(app).get(path).set('Authorization', tokens[i]);

test('401 sans jeton', () => request(app).get(path).expect(401));
test('400 identifiant invalide', () => request(app).post(path + '/abc').set('Authorization', tokens[0]).expect(400));
test('404 produit absent', () => request(app).post(path + '/000000000000000000000000')
  .set('Authorization', tokens[0]).expect(404));
test('ajout sans doublon, isolation par client et retrait', async () => {
  for (const added of [true, false]) {
    await request(app).post(item).set('Authorization', tokens[0]).expect(200, { added });
  }
  expect((await list(0).expect(200)).body.data).toEqual([{ _id: product, title: 'Stylo', price: 4, thumbnail: '' }]);
  expect((await list(1).expect(200)).body.data).toEqual([]);
  await request(app).delete(item).set('Authorization', tokens[0]).expect(204);
  expect((await list(0).expect(200)).body.data).toEqual([]);
});
