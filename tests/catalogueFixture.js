const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');
const Product = require('../src/models/Product');
const User = require('../src/models/User');
const Review = require('../src/models/Review');

module.exports = function catalogueFixture() {
  const product = new mongoose.Types.ObjectId();
  const persons = ['user', 'user', 'admin'].map(role => ({
    _id: new mongoose.Types.ObjectId(), role, nom: 'Test',
    email: randomUUID() + '@example.test',
  }));
  const tokens = [];
  beforeAll(async () => {
    const uri = process.env.MONGO_URI_TEST;
    if (!uri || new URL(uri).pathname !== '/catalogue_test') throw Error('Base de test requise');
    process.env.JWT_SECRET = randomUUID();
    await mongoose.connect(uri, { dbName: 'catalogue_test', serverSelectionTimeoutMS: 10000 });
    await Review.init();
    const hash = await require('bcrypt').hash(randomUUID(), 10);
    await User.insertMany(persons.map(person => ({ ...person, password: hash })));
    await Product.create({ _id: product, title: 'Stylo', price: 4, category: 'Test' });
    for (const person of persons) {
      tokens.push('Bearer ' + jwt.sign({ id: person._id, role: person.role }, process.env.JWT_SECRET, { expiresIn: '5m' }));
    }
  });
  afterAll(async () => {
    try {
      if (mongoose.connection.readyState === 1) {
        await Review.deleteMany({ product });
        await Product.deleteOne({ _id: product });
        await User.deleteMany({ _id: { $in: persons.map(p => p._id) } });
      }
    } finally {
      await mongoose.disconnect();
    }
  });
  return { product: String(product), tokens };
};
