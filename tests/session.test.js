const request = require('supertest');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const User = require('../src/models/User');
const app = require('../app');
const logger = require('../src/middlewares/requestLogger');

afterEach(() => jest.restoreAllMocks());

test('connexion, rotation, refus de réutilisation et déconnexion', async () => {
  const user = { _id: '123', role: 'user', password: await bcrypt.hash('Password123', 4) };
  jest.spyOn(User, 'findOne').mockReturnValue({ select: async () => user });
  jest.spyOn(User, 'findOneAndUpdate').mockImplementation(async (filter, update) => {
    if (filter.refreshHash && (filter.refreshHash !== user.refreshHash ||
      user.refreshUntil <= filter.refreshUntil.$gt)) return null;
    return Object.assign(user, update.$set);
  });
  jest.spyOn(User, 'updateOne').mockImplementation(async filter => {
    if (filter.refreshHash === user.refreshHash) delete user.refreshHash;
  });
  const login = await request(app).post('/api/v1/auth/login')
    .send({ email: 'client@example.org', password: 'Password123' }).expect(200);
  const jwtData = jwt.verify(login.body.token, process.env.JWT_SECRET);
  expect(jwtData.exp - jwtData.iat).toBe(900);
  const header = login.headers['set-cookie'][0];
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict']) expect(header).toContain(flag);
  const cookie = header.split(';')[0];
  expect(cookie).not.toContain(user.refreshHash);
  expect(login.body.user).not.toHaveProperty('refreshHash');
  const refresh = value => request(app).post('/api/v1/auth/refresh').set('Cookie', value);
  const rotated = await refresh(cookie).expect(200);
  const next = rotated.headers['set-cookie'][0].split(';')[0];
  expect(next).not.toBe(cookie);
  await refresh(cookie).expect(401);
  await request(app).post('/api/v1/auth/logout').set('Cookie', next).expect(204);
  await refresh(next).expect(401);
});

test('un cookie absent ou une origine externe ne renouvelle pas la session', async () => {
  await request(app).post('/api/v1/auth/refresh').expect(401);
  await request(app).post('/api/v1/auth/refresh').set('Origin', 'https://example.invalid').expect(403);
});

test('le journal exclut les valeurs privées', () => {
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  const res = new (require('node:events').EventEmitter)();
  res.statusCode = 200;
  const next = jest.fn();
  logger({ method: 'GET', originalUrl: '/api/v1/products/123?q=secret', route: { path: '/:id' } }, res, next);
  expect(next).toHaveBeenCalled();
  res.emit('finish');
  expect(log).toHaveBeenCalledWith('GET', '/api/v1/products/:id', 200, expect.stringMatching(/^\d+ms$/));
});
