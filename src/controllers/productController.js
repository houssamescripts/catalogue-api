const { invalidateStats } = require('../statsCache');
const Product = require('../models/Product');

const ALLOWED = ['title', 'description', 'category', 'price', 'stock', 'thumbnail'];
const pick = (obj) => Object.fromEntries(ALLOWED.filter((k) => k in obj).map((k) => [k, obj[k]]));
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

exports.list = async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 12, 1), 50);

  const { minPrice, maxPrice, inStock } = req.query;
  if (Number(minPrice) > Number(maxPrice)) {
    return res.status(400).json({ message: 'Le prix minimum dépasse le prix maximum' });
  }
  const filter = { deletedAt: null };
  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.price = {};
    if (minPrice !== undefined) filter.price.$gte = Number(minPrice);
    if (maxPrice !== undefined) filter.price.$lte = Number(maxPrice);
  }
  if (inStock === 'true') filter.stock = { $gt: 0 };
  if (req.query.category) filter.category = req.query.category;
  const fullText = req.query.fullText === 'true';
  const terms = req.query.q?.trim();
  if (fullText && !terms) {
    return res.status(400).json({ message: 'Saisissez un mot pour la recherche plein texte' });
  }
  if (fullText) filter.$text = { $search: terms };
  else if (req.query.q) filter.title = { $regex: escapeRegex(req.query.q), $options: 'i' };

  const sortMap = { price: { price: 1 }, '-price': { price: -1 }, rating: { rating: 1 }, '-rating': { rating: -1 } };
  const fallback = fullText ? { score: { $meta: 'textScore' } } : { createdAt: -1 };
  const sort = Object.hasOwn(sortMap, req.query.sort) ? sortMap[req.query.sort] : fallback;
  const products = Product.find(filter)
    .select('title description category price stock rating ratingCount thumbnail');
  if (fullText) products.select({ score: { $meta: 'textScore' } });
  sort._id = 1; // Ordre stable pour les produits de même prix ou de même note.

  const [data, total] = await Promise.all([
    products.sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    Product.countDocuments(filter),
  ]);

  res.json({ data, page, total, pages: Math.ceil(total / limit) });
};

exports.categories = async (req, res) => {
  const categories = await Product.distinct('category', { deletedAt: null });
  res.json(categories.sort());
};

exports.getOne = async (req, res) => {
  const product = await Product.findOne({ _id: req.params.id, deletedAt: null });
  if (!product) return res.status(404).json({ message: 'Produit introuvable' });
  res.json(product);
};

exports.create = async (req, res) => {
  const product = await Product.create(pick(req.body));
  res.status(201).json(product);
};

exports.update = async (req, res) => {
  const product = await Product.findOneAndUpdate({ _id: req.params.id, deletedAt: null }, pick(req.body), {
    new: true,
    runValidators: true,
  });
  if (!product) return res.status(404).json({ message: 'Produit introuvable' });
  if (Object.hasOwn(req.body, 'category')) invalidateStats();
  res.json(product);
};

exports.archived = async (req, res) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 50);
  const filter = { deletedAt: { $ne: null } };
  const [data, total] = await Promise.all([
    Product.find(filter).select('+deletedAt').sort({ deletedAt: -1, _id: 1 })
      .skip((page - 1) * limit).limit(limit).lean(),
    Product.countDocuments(filter),
  ]);
  res.json({ data, page, total, pages: Math.ceil(total / limit) });
};

exports.restore = async (req, res) => {
  const product = await Product.findOneAndUpdate(
    { _id: req.params.id, deletedAt: { $ne: null } },
    { $set: { deletedAt: null } }, { returnDocument: 'after' }
  );
  if (!product) return res.status(404).json({ message: 'Produit archivé introuvable' });
  res.json(product);
};

exports.remove = async (req, res) => {
  const product = await Product.findOneAndUpdate(
    { _id: req.params.id, deletedAt: null }, { $set: { deletedAt: new Date() } }
  );
  if (!product) return res.status(404).json({ message: 'Produit introuvable' });
  res.status(204).send();
};
