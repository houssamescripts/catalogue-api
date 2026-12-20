const User = require('../models/User');
const Product = require('../models/Product');

exports.list = async (req, res) => {
  const user = await User.findById(req.user.id).select('favorites')
    .populate({ path: 'favorites', select: 'title price thumbnail', match: { deletedAt: null } }).lean();
  if (!user) return res.status(401).json({ message: 'Utilisateur introuvable' });
  res.json({ data: user.favorites });
};

exports.add = async (req, res) => {
  const id = req.params.id;
  if (!await Product.exists({ _id: id, deletedAt: null })) {
    return res.status(404).json({ message: 'Produit introuvable' });
  }
  // updatedAt peut changer même si le favori existe déjà.
  const before = await User.findByIdAndUpdate(req.user.id, { $addToSet: { favorites: id } },
    { returnDocument: 'before' }).select('favorites');
  if (!before) return res.status(401).json({ message: 'Utilisateur introuvable' });
  res.json({ added: !before.favorites.some(product => product.equals(id)) });
};

exports.remove = async (req, res) => {
  const result = await User.updateOne({ _id: req.user.id }, { $pull: { favorites: req.params.id } });
  if (!result.matchedCount) return res.status(401).json({ message: 'Utilisateur introuvable' });
  res.status(204).end();
};
