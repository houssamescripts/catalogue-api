const Product = require('../models/Product');
const Order = require('../models/Order');

exports.create = async (req, res) => {
  // merge duplicate productIds
  const wanted = new Map();
  for (const { productId, quantity } of req.body.items) {
    wanted.set(productId, (wanted.get(productId) || 0) + quantity);
  }

  // Toutes les écritures partagent la même session. Une exception annule la commande entière.
  const order = await Order.db.transaction(async session => {
    const products = await Product.find({ _id: { $in: [...wanted.keys()] } }).session(session);
    if (products.length !== wanted.size) {
      throw Object.assign(new Error('Produit introuvable'), { status: 404 });
    }

    const items = [];
    for (const product of products) {
      const quantity = wanted.get(product.id);
      const result = await Product.updateOne(
        { _id: product._id, stock: { $gte: quantity } },
        { $inc: { stock: -quantity } },
        { session }
      );
      if (result.modifiedCount !== 1) {
        throw Object.assign(new Error('Stock insuffisant pour "' + product.title + '"'), { status: 400 });
      }
      items.push({ product: product._id, title: product.title, price: product.price, quantity });
    }

    const total = Math.round(items.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100) / 100;
    const [created] = await Order.create([{ user: req.user.id, items, total }], { session });
    return created;
  });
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