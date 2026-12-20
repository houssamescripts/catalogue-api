const Product = require('../models/Product');
const Review = require('../models/Review');

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

// product est déjà un ObjectId. La lecture voit les écritures de la transaction.
async function recalculate(product, session) {
  const [stats] = await Review.aggregate([
    { $match: { product } },
    { $group: { _id: null, rating: { $avg: '$rating' }, ratingCount: { $sum: 1 } } },
  ]).session(session);
  await Product.updateOne({ _id: product }, {
    $set: { rating: stats?.rating ?? 0, ratingCount: stats?.ratingCount ?? 0 },
  }, { session });
}

exports.create = async (req, res) => {
  try {
    const review = await Review.db.transaction(async session => {
      const product = await Product.exists({ _id: req.params.id, deletedAt: null }).session(session);
      if (!product) fail(404, 'Produit introuvable');
      const { rating, comment } = req.body;
      const [created] = await Review.create([{
        product: product._id, user: req.user.id, rating, comment,
      }], { session });
      await recalculate(product._id, session);
      return created;
    });
    res.status(201).json({ review });
  } catch (err) {
    if (err.code === 11000) fail(409, 'Vous avez déjà noté ce produit');
    throw err;
  }
};

exports.list = async (req, res) => {
  const product = req.params.id;
  if (!await Product.exists({ _id: product, deletedAt: null })) fail(404, 'Produit introuvable');
  const limit = Math.min(Number(req.query.limit ?? 10), 50);
  const filter = { product };
  if (req.query.cursor) filter._id = { $lt: req.query.cursor };
  const data = await Review.find(filter).sort({ _id: -1 }).limit(limit + 1)
    .select('user rating comment createdAt').populate('user', 'nom').lean();
  const more = data.length > limit;
  if (more) data.pop();
  res.json({ data, nextCursor: more ? data.at(-1)._id : null });
};

exports.remove = async (req, res) => {
  await Review.db.transaction(async session => {
    const review = await Review.findById(req.params.id).session(session);
    if (!review) fail(404, 'Avis introuvable');
    if (req.user.role !== 'admin' && !review.user.equals(req.user.id)) {
      fail(403, 'Seul l’auteur ou un administrateur peut supprimer cet avis');
    }
    await Review.deleteOne({ _id: review._id }, { session });
    await recalculate(review.product, session);
  });
  res.status(204).end();
};
