const request = require('supertest');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');
const app = require('../app');
const User = require('../src/models/User');
const Review = require('../src/models/Review');

const id = '000000000000000000000031';
const profile = '/api/v1/auth/me';
process.env.JWT_SECRET = randomUUID();
const bearer = (expiresIn = 60) => 'Bearer ' + jwt.sign({ id, role: 'user' }, process.env.JWT_SECRET, { expiresIn });

afterEach(() => jest.restoreAllMocks());

test('le profil ne contient que les champs publics du compte connecté', async () => {
  const user = { id, nom: 'Test', email: 'profil@example.test', role: 'user' };
  const read = jest.spyOn(User, 'findById').mockResolvedValue({ ...user, _id: id, password: 'privé', refreshHash: 'privé' });
  await request(app).get(profile).set('Authorization', bearer()).expect(200, { user });
  expect(read).toHaveBeenCalledWith(id);
});

test('un compte supprimé ne peut plus consulter son profil', async () => {
  jest.spyOn(User, 'findById').mockResolvedValue(null);
  await request(app).get(profile).set('Authorization', bearer()).expect(401, { message: 'Utilisateur introuvable' });
});

test('un jeton expiré est rejeté avant toute lecture du profil', async () => {
  const read = jest.spyOn(User, 'findById').mockResolvedValue(null);
  await request(app).get(profile).set('Authorization', bearer(-60)).expect(401);
  expect(read).not.toHaveBeenCalled();
});

test('une route inconnue renvoie une erreur JSON explicite', () =>
  request(app).get('/api/v1/inconnue').expect(404, { message: 'Route /api/v1/inconnue not found' }));

test('une panne de transaction sur un avis ne doit pas être interprétée comme un doublon', async () => {
  const error = new Error('Transaction interrompue');
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(Review.db, 'transaction').mockRejectedValue(error);
  await request(app).post('/api/v1/products/' + id + '/reviews')
    .set('Authorization', bearer()).send({ rating: 4 }).expect(500);
  expect(log).toHaveBeenCalledWith(error);
});
