const bcrypt = require('bcrypt');
const { randomUUID } = require('node:crypto');

async function benchmark() {
  const sample = randomUUID();
  await bcrypt.hash(sample, 10);
  for (const cost of [10, 12, 14]) {
    const times = [];
    for (let i = 1; i <= 5; i++) {
      const label = 'bcrypt ' + cost + ' / ' + i;
      console.time(label);
      const start = performance.now();
      await bcrypt.hash(sample, cost);
      times.push(performance.now() - start);
      console.timeEnd(label);
    }
    times.sort((a, b) => a - b);
    console.log('Médiane ' + cost + ' : ' + times[2].toFixed(1) + ' ms');
  }
}
benchmark().catch(err => { console.error(err.name); process.exitCode = 1; });
