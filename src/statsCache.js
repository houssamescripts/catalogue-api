// Cache local à ce processus. Une entrée contient aussi le calcul en cours.
const entries = new Map();
const TTL_MS = 60_000;
const MAX_ENTRIES = 64;

async function sendStats(res, key, compute) {
  const now = Date.now();
  let entry = entries.get(key);
  const hit = !!entry && now < entry.expiresAt;
  if (!hit) {
    entries.delete(key);
    if (entries.size >= MAX_ENTRIES) entries.delete(entries.keys().next().value);
    entry = { expiresAt: now + TTL_MS, result: Promise.resolve().then(compute) };
    entries.set(key, entry);
  }
  let data;
  try {
    data = await entry.result;
  } catch (err) {
    // Un ancien calcul ne doit pas supprimer une entrée plus récente.
    if (entries.get(key) === entry) entries.delete(key);
    throw err;
  }
  res.set('Cache-Control', 'private, no-store');
  res.set('X-Cache', hit ? 'HIT' : 'MISS');
  res.json({ data });
}

function invalidateStats() {
  entries.clear();
}

module.exports = { sendStats, invalidateStats };
