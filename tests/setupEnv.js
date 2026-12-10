require('dotenv').config();
process.env.NODE_ENV = 'test';
process.env.MONGO_URI = process.env.MONGO_URI_TEST; // tests use the test DB only
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret';