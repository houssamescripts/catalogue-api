const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const Product = require('../models/Product');
const User = require('../models/User');

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@catalogue.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Admin1234';

async function seed() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log('MongoDB connected');

  // 1. Products from DummyJSON
  const res = await fetch('https://dummyjson.com/products?limit=30');
  if (!res.ok) throw new Error(`DummyJSON error: ${res.status}`);
  const { products } = await res.json();

  const docs = products.map((p) => ({
    title: p.title,
    description: p.description,
    category: p.category,
    price: p.price,
    stock: p.stock,
    rating: p.rating,
    thumbnail: p.thumbnail,
  }));

  await Product.deleteMany({});
  await Product.insertMany(docs);
  console.log(`${docs.length} products inserted`);

  // 2. Admin account
  await User.deleteOne({ email: ADMIN_EMAIL });
  const hash = await bcrypt.hash(ADMIN_PASSWORD, 10);
  await User.create({ nom: 'Admin', email: ADMIN_EMAIL, password: hash, role: 'admin' });
  console.log(`Admin created: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});