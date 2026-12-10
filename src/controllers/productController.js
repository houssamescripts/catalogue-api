const Product = require('../models/Product');

const ALLOWED = ['title', 'description', 'category', 'price', 'stock', 'rating', 'thumbnail'];
const pick = (obj) => Object.fromEntries(ALLOWED.filter((k) => k in obj).map((k) => [k, obj[k]]));
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

exports.list = async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 12, 1), 50);

  const filter = {};
  if (req.query.category) filter.category = req.query.category;
  if (req.query.q) filter.title = { $regex: escapeRegex(req.query.q), $options: 'i' };

  const sortMap = { price: { price: 1 }, '-price': { price: -1 }, rating: { rating: 1 }, '-rating': { rating: -1 } };
  const sort = sortMap[req.query.sort] || { createdAt: -1 };

  const [data, total] = await Promise.all([
    Product.find(filter).sort(sort).skip((page - 1) * limit).limit(limit),
    Product.countDocuments(filter),
  ]);

  res.json({ data, page, total, pages: Math.ceil(total / limit) });
};

exports.categories = async (req, res) => {
  const categories = await Product.distinct('category');
  res.json(categories.sort());
};

exports.getOne = async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) return res.status(404).json({ message: 'Produit introuvable' });
  res.json(product);
};

exports.create = async (req, res) => {
  const product = await Product.create(pick(req.body));
  res.status(201).json(product);
};

exports.update = async (req, res) => {
  const product = await Product.findByIdAndUpdate(req.params.id, pick(req.body), {
    new: true,
    runValidators: true,
  });
  if (!product) return res.status(404).json({ message: 'Produit introuvable' });
  res.json(product);
};

exports.remove = async (req, res) => {
  const product = await Product.findByIdAndDelete(req.params.id);
  if (!product) return res.status(404).json({ message: 'Produit introuvable' });
  res.status(204).send();
};  