const { sendStats } = require('../statsCache');
const Order = require('../models/Order');

const sales = { status: { $in: ['paid', 'shipped'] } };
const cents = field => ({ $round: [{ $multiply: [field, 100] }, 0] });
const revenue = { $divide: ['$amount', 100] };

exports.topCustomers = (req, res) => sendStats(res, 'topCustomers', () =>
  Order.aggregate([
    { $match: sales },
    { $group: { _id: '$user', amount: { $sum: cents('$total') }, orderCount: { $sum: 1 } } },
    { $sort: { amount: -1, _id: 1 } },
    { $limit: 5 },
    { $lookup: {
      from: 'users', localField: '_id', foreignField: '_id', as: 'customer',
      pipeline: [{ $project: { nom: 1 } }],
    } },
    { $unwind: { path: '$customer', preserveNullAndEmptyArrays: true } },
    { $project: { _id: 0, userId: '$_id', nom: { $ifNull: ['$customer.nom', 'Compte supprimé'] },
      orderCount: 1, revenue } },
  ])
);

exports.salesByCategory = (req, res) => sendStats(res, 'salesByCategory', () =>
  Order.aggregate([
    { $match: sales },
    { $unwind: '$items' },
    { $lookup: {
      from: 'products', localField: 'items.product', foreignField: '_id', as: 'product',
      pipeline: [{ $project: { category: 1 } }],
    } },
    { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
    { $group: {
      _id: { $ifNull: ['$product.category', 'Sans catégorie'] },
      amount: { $sum: cents({ $multiply: ['$items.price', '$items.quantity'] }) },
    } },
    { $sort: { amount: -1, _id: 1 } },
    { $project: { _id: 0, category: '$_id', revenue } },
  ])
);

exports.monthlyTotals = function monthlyTotals(year) {
  const filter = { ...sales };
  if (year !== undefined) {
    const y = Number(year);
    filter.createdAt = { $gte: new Date(Date.UTC(y, 0)), $lt: new Date(Date.UTC(y + 1, 0)) };
  }
  return Order.aggregate([
    { $match: filter },
    { $group: {
      _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: 'UTC' } },
      amount: { $sum: cents('$total') }, orderCount: { $sum: 1 },
    } },
    { $sort: { _id: 1 } },
    { $project: { _id: 0, month: '$_id', revenue, orderCount: 1 } },
  ]);
};

exports.monthlyRevenue = async (req, res) => {
  const { year } = req.query;
  return sendStats(res, 'monthly:' + (year ?? 'all'), () => exports.monthlyTotals(year));
};
