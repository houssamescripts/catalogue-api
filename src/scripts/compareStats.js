const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../../.env'), quiet: true });
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Order = require('../models/Order');
const { monthlyTotals } = require('../controllers/statsController');

async function compare() {
  await mongoose.connect(process.env.MONGO_URI, {
    dbName: 'catalogue_demo', autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 10000,
  });
  const orders = await Order.find({ status: { $in: ['paid', 'shipped'] } })
    .select('createdAt total -_id').lean();
  const groups = orders.reduce((map, order) => {
    const month = order.createdAt.toISOString().slice(0, 7);
    const row = map.get(month) || { month, amount: 0, orderCount: 0 };
    row.amount += Math.round(order.total * 100);
    row.orderCount++;
    return map.set(month, row);
  }, new Map());
  const js = [...groups.values()].sort((a, b) => a.month.localeCompare(b.month))
    .map(({ month, amount, orderCount }) => ({ month, revenue: amount / 100, orderCount }));
  const mongo = await monthlyTotals();
  assert.deepStrictEqual(mongo, js);
  console.log(JSON.stringify({ identical: true, orders: orders.length, months: mongo.length,
    ordersJsonBytes: Buffer.byteLength(JSON.stringify(orders)),
    totalsJsonBytes: Buffer.byteLength(JSON.stringify(mongo)), data: mongo }));
}

compare().catch(err => {
  console.error('Comparaison interrompue', err.name, err.code);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
