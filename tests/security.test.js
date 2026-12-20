const request = require('supertest');
const { randomUUID } = require('node:crypto');
const bcrypt = require('bcrypt');
const app = require('../app');
const User = require('../src/models/User');

afterEach(() => jest.restoreAllMocks());

test('clé réservée refusée avant toute lecture en base', async () => {
  const lookup = jest.spyOn(User, 'findOne').mockImplementation(() => { throw Error('Lecture inattendue'); });
  const res = await request(app).post('/api/v1/auth/login')
    .send({ email: { $invalidField: 'test' }, password: randomUUID() }).expect(400);
  expect(res.body.message).toBe('Clé de requête interdite');
  expect(lookup).not.toHaveBeenCalled();
});

test('objet imbriqué dans un tableau', () =>
  request(app).post('/api/v1/orders').send({ items: [{ meta: { 'a.b': 1 } }] }).expect(400));

test.each(['$invalidField', 'objet.propriete', 'objet[$invalidField]'])(
  'paramètre interdit %s', key => request(app).get('/api/v1/health').query({ [key]: 'test' }).expect(400)
);

test('les valeurs textuelles contenant un point ou un dollar restent autorisées', () =>
  request(app).get('/api/v1/health').query({ note: 'Prix 1.50 $' }).expect(200));

test('une adresse email doit être une chaîne', () =>
  request(app).post('/api/v1/auth/login').send({ email: ['client@example.test'], password: randomUUID() }).expect(400));

test('un nombre ne remplace pas un mot de passe', () =>
  request(app).post('/api/v1/auth/register').send({ nom: 'Test', email: 'client@example.test', password: 123456789 }).expect(400));

test('inscription : coût 12, mot de passe absent de la réponse', async () => {
  jest.spyOn(User, 'findOne').mockResolvedValue(null);
  const create = jest.spyOn(User, 'create').mockImplementation(async doc => ({ ...doc, role: 'user' }));
  const res = await request(app).post('/api/v1/auth/register')
    .send({ nom: 'Test', email: 'client@example.test', password: randomUUID() }).expect(201);
  expect(bcrypt.getRounds(create.mock.calls[0][0].password)).toBe(12);
  expect(res.body.user).not.toHaveProperty('password');
});
