const errorHandler = require('../src/middlewares/errorHandler');

function checkResponse(error, status, message) {
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  errorHandler(error, {}, res, jest.fn());
  expect(res.status).toHaveBeenCalledWith(status);
  expect(res.json).toHaveBeenCalledWith({ message });
}

afterEach(() => jest.restoreAllMocks());

test('400 - regroupe les erreurs de validation', () => {
  const errors = { title: { message: 'Titre requis' }, price: { message: 'Prix invalide' } };
  checkResponse({ name: 'ValidationError', errors }, 400, 'Titre requis, Prix invalide');
});

test('400 - identifiant invalide', () => {
  checkResponse({ name: 'CastError' }, 400, 'Identifiant invalide');
});

test('409 - doublon MongoDB', () => {
  checkResponse({ code: 11000 }, 409, 'Cette valeur existe déjà');
});

test('400 - JSON mal forme', () => {
  checkResponse({ type: 'entity.parse.failed' }, 400, 'JSON invalide');
});

test('conserve le statut et le message explicites', () => {
  checkResponse({ status: 403, message: 'Acces interdit' }, 403, 'Acces interdit');
});

test.each([
  ['test', 'Erreur interne de test'],
  ['production', 'Internal server error'],
])('500 - message adapte en environnement %s', (env, expected) => {
  jest.replaceProperty(process, 'env', { ...process.env, NODE_ENV: env });
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  const error = new Error('Erreur interne de test');
  checkResponse(error, 500, expected);
  expect(log).toHaveBeenCalledWith(error);
});
