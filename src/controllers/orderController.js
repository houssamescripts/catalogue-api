const { invalidateStats } = require('../statsCache');
const Product = require('../models/Product');
const Order = require('../models/Order');

exports.create = async (req, res) => {
  // Regrouper les doublons en conservant l'ordre du panier.
  const wanted = new Map();
  for (const { productId, quantity } of req.body.items) {
    const id = productId.toLowerCase();
    wanted.set(id, (wanted.get(id) || 0) + quantity);
  }

  const session = await Order.db.startSession();
  try {
    const order = await session.withTransaction(async () => {
      // La transaction peut être rejouée en cas de conflit entre deux clients.
      const items = [];
      for (const [id, quantity] of wanted) {
        const product = await Product.findOneAndUpdate(
          { _id: id, deletedAt: null, stock: { $gte: quantity } },
          { $inc: { stock: -quantity } },
          { session, returnDocument: 'before', projection: { title: 1, price: 1 } }
        );
        if (!product) {
          const existing = await Product.findOne({ _id: id, deletedAt: null }).select('title').session(session);
          if (!existing) throw Object.assign(new Error('Produit introuvable'), { status: 404 });
          throw Object.assign(new Error('Stock insuffisant pour "' + existing.title + '"'), { status: 400 });
        }
        items.push({ product: product._id, title: product.title, price: product.price, quantity });
      }

      const total = Math.round(items.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100) / 100;
      const [created] = await Order.create([{ user: req.user.id, items, total }], { session });
      return created;
    });
    invalidateStats(); // Uniquement après validation de la transaction.
    res.status(201).json({ order });
  } finally {
    await session.endSession();
  }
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
