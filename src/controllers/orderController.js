const Product = require('../models/Product');
const Order = require('../models/Order');

exports.create = async (req, res) => {
  // merge duplicate productIds
  const wanted = new Map();
  for (const { productId, quantity } of req.body.items) {
    wanted.set(productId, (wanted.get(productId) || 0) + quantity);
  }

  // re-read products from the DB: the client never sends prices
  const products = await Product.find({ _id: { $in: [...wanted.keys()] } });
  if (products.length !== wanted.size) {
    return res.status(404).json({ message: 'Produit introuvable' });
  }

  for (const p of products) {
    if (p.stock < wanted.get(p.id)) {
      return res.status(400).json({ message: `Stock insuffisant pour "${p.title}"` });
    }
  }

  // atomic stock decrement, with rollback if another order took the stock meanwhile
  const done = [];
  for (const p of products) {
    const qty = wanted.get(p.id);
    const r = await Product.updateOne(
      { _id: p._id, stock: { $gte: qty } },
      { $inc: { stock: -qty } }
    );
    if (r.modifiedCount === 0) {
      for (const d of done) await Product.updateOne({ _id: d.id }, { $inc: { stock: d.qty } });
      return res.status(400).json({ message: `Stock insuffisant pour "${p.title}"` });
    }
    done.push({ id: p._id, qty });
  }

  const items = products.map((p) => ({
    product: p._id,
    title: p.title,
    price: p.price,
    quantity: wanted.get(p.id),
  }));
  const total = Math.round(items.reduce((s, i) => s + i.price * i.quantity, 0) * 100) / 100;

  const order = await Order.create({ user: req.user.id, items, total });
  res.status(201).json({ order });
};

exports.list = async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { user: req.user.id };
  const orders = await Order.find(filter).populate('user', 'nom email').sort('-createdAt');
  res.json({ data: orders });
};

exports.getOne = async (req, res) => {
  const order = await Order.findById(req.params.id).populate('user', 'nom email');
  if (!order) return res.status(404).json({ message: 'Commande introuvable' });
  const ownerId = (order.user._id || order.user).toString();
  if (req.user.role !== 'admin' && ownerId !== req.user.id) {
    return res.status(403).json({ message: 'Accès refusé' });
  }
  res.json({ order });
};