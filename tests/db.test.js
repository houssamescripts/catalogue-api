const mongoose = require('mongoose');
const connectDB = require('../src/config/db');

jest.mock('mongoose', () => ({ connect: jest.fn() }));

beforeEach(() => {
  jest.replaceProperty(process, 'env', { ...process.env, MONGO_URI: 'mongodb://localhost/catalogue_test' });
  jest.spyOn(process, 'exit').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
  mongoose.connect.mockReset();
});

test('connectDB utilise la bonne URI et continue si la connexion fonctionne', async () => {
  mongoose.connect.mockResolvedValueOnce({});
  await connectDB();

  expect(mongoose.connect).toHaveBeenCalledWith(process.env.MONGO_URI);
  expect(process.exit).not.toHaveBeenCalled();
});

test('connectDB signale la panne et demande un arret avec le code 1', async () => {
  mongoose.connect.mockRejectedValueOnce(new Error('MongoDB indisponible'));
  await connectDB();

  expect(console.error).toHaveBeenCalledWith('MongoDB connection failed:', 'MongoDB indisponible');
  expect(process.exit).toHaveBeenCalledWith(1);
});
