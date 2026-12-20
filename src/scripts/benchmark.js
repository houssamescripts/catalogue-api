const path = require('node:path');
const mongoose = require('mongoose');
require('dotenv').config({ path: path.join(__dirname, '../../.env'), quiet: true });

const dbName = 'catalogue_bench';
const size = 50000;
const batch = 1000;
const dataset = 'tp-index-v1';
const filter = { category: 'smartphones', price: { $gte: 100, $lte: 800 } };
const index = { category: 1, price: 1 };

// Générateur pseudo-aléatoire à graine fixe pour reproduire le même catalogue.
function* generate() {
  let state = 20261215;
  function random(n) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state * n / 4294967296);
  }
  const categories = ['smartphones', 'beauty', 'books', 'sports', 'clothing',
    'groceries', 'furniture', 'laptops', 'tablets', 'watches'];
  for (let i = 0; i < size; i++) {
    yield { _id: i + 1, dataset, title: 'Article ' + (i + 1),
      category: categories[random(categories.length)], price: random(200001) / 100, stock: random(101) };
  }
}

async function prepare(products) {
  const count = await products.countDocuments();
  if (count && (count > size || await products.countDocuments({ dataset }) !== count ||
      await products.countDocuments({ _id: { $gte: 1, $lte: count } }) !== count)) {
    throw new Error('Collection non reconnue, arrêt sans suppression.');
  }
  let rows = [];
  for (const row of generate()) {
    if (row._id <= count) continue;
    rows.push(row);
    if (rows.length === batch) {
      await products.insertMany(rows);
      rows = [];
    }
  }
  if (rows.length) await products.insertMany(rows);
  if (await products.countDocuments() !== size) throw new Error('Peuplement incomplet.');
}

function summarize(explain) {
  const stats = explain.executionStats;
  const plan = explain.queryPlanner.winningPlan;
  const stages = [];
  let indexName;
  for (let node = plan.queryPlan || plan; node; node = node.inputStage) {
    stages.push(node.stage);
    if (node.indexName) indexName = node.indexName;
  }
  return { stages, indexName, totalDocsExamined: stats.totalDocsExamined,
    totalKeysExamined: stats.totalKeysExamined, nReturned: stats.nReturned,
    executionTimeMillis: stats.executionTimeMillis };
}

async function measure(products, natural) {
  const run = async () => {
    const cursor = products.find(filter).sort({ price: 1 });
    if (natural) cursor.hint({ $natural: 1 });
    return summarize(await cursor.explain('executionStats'));
  };
  await run(); // Échauffement hors mesures
  const samples = [];
  for (let i = 0; i < 5; i++) samples.push(await run());
  samples.sort((a, b) => a.executionTimeMillis - b.executionTimeMillis);
  return { ...samples[2], timesMs: samples.map(s => s.executionTimeMillis) };
}

async function main() {
  await mongoose.connect(process.env.MONGO_URI, { dbName, serverSelectionTimeoutMS: 10000 });
  const db = mongoose.connection.db;
  if (db.databaseName !== dbName) throw new Error('Base incorrecte');
  // Collection native pour ne pas créer les index automatiques du modèle Product.
  const products = db.collection('products');
  await prepare(products);
  const existing = await products.indexes();
  const natural = existing.some(i => i.name !== '_id_');
  const before = await measure(products, natural);
  const indexName = await products.createIndex(index);
  const after = await measure(products, false);
  console.log(JSON.stringify({ dbName, size, filter, natural, before, after }));
  if (!before.stages.includes('COLLSCAN') || after.indexName !== indexName ||
      before.nReturned !== after.nReturned) throw new Error('Plans ou résultats à vérifier');

  // Lecture seule de la deuxième page des avis, sans imposer un index.
  const reviews = mongoose.connection.getClient().db('catalogue_demo').collection('reviews');
  const first = await reviews.findOne({}, { projection: { product: 1 } });
  if (!first) throw new Error('Aucun avis dans catalogue_demo');
  const last = await reviews.findOne({ product: first.product }, { sort: { _id: -1 } });
  const reviewPlan = summarize(await reviews.find({ product: first.product, _id: { $lt: last._id } })
    .sort({ _id: -1 }).limit(6).explain('executionStats'));
  console.log(JSON.stringify({ reviewPlan }));
  if (reviewPlan.indexName !== 'product_1__id_-1') throw new Error('Index des avis à vérifier');
}

main().catch(err => {
  console.error('Benchmark interrompu', err.name, err.code || err.cause?.code || '',
    err.name === 'Error' ? err.message : '');
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
