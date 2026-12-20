const { spawn } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const { createReadStream, createWriteStream } = require('node:fs');
const { mkdir, rename, rm, stat } = require('node:fs/promises');
const { pipeline } = require('node:stream/promises');
const { homedir } = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const folder = path.resolve(process.env.CATALOGUE_BACKUP_DIR || path.join(homedir(), 'CatalogueBackups'));
const port = process.env.CATALOGUE_LOCAL_PORT;

// Aucun accès à .env ou à Atlas pour les outils de sauvegarde.
function tool(name, args, file, restore = false) {
  if (port && (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535)) {
    throw Error('Port local invalide');
  }
  const command = port ? name : 'docker';
  const prefix = port ? ['--host=127.0.0.1', '--port=' + port]
    : ['compose', 'exec', '-T', 'mongo', name];
  const child = spawn(command, [...prefix, '--gzip', '--archive', ...args], {
    cwd: root, windowsHide: true, stdio: restore ? ['pipe', 'ignore', 'inherit'] : ['ignore','pipe','inherit']
  });
  const done = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', code => code === 0 ? resolve() : reject(Error(name + ' interrompu (' + code + ')')));
  });
  const transfer = restore ? pipeline(createReadStream(file), child.stdin)
    : pipeline(child.stdout, createWriteStream(file, { flags: 'wx', mode: 0o600 }));
  return Promise.all([transfer, done]).catch(async err => {
    child.kill();
    await Promise.allSettled([transfer, done]);
    throw err;
  });
}

async function checksum(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

async function backup() {
  const rel = path.relative(path.dirname(root), folder);
  if (!rel || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel))) {
    throw Error('Choisir un répertoire hors du projet.');
  }
  await mkdir(folder, { recursive: true, mode: 0o700 });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const tmp = path.join(folder, randomUUID() + '.partial');
  try {
    await tool('mongodump', ['--db=catalogue'], tmp);
    if (!(await stat(tmp)).size) throw Error('Archive vide');
    const file = path.join(folder, 'catalogue-' + stamp + '-' + await checksum(tmp) + '.archive.gz');
    await rename(tmp, file);
    console.log('Archive vérifiée et enregistrée', file);
  } finally {
    await rm(tmp, { force: true });
  }
}

async function restore(file) {
  const match = /^catalogue-[0-9TZ-]+-([a-f0-9]{64})\.archive\.gz$/.exec(path.basename(file));
  if (!match || await checksum(file) !== match[1]) throw Error('Nom ou empreinte SHA-256 invalide');
  const target = 'catalogue_restore_' + randomUUID().replaceAll('-', '');
  console.log('Base cible', target);
  await tool('mongorestore', ['--stopOnError', '--nsInclude=catalogue.*',
    '--nsFrom=catalogue.*', '--nsTo=' + target + '.*'], file, true);
  console.log('Restauration terminée', target);
}

async function main() {
  const [action, file, ...extra] = process.argv.slice(2);
  if (action === 'backup' && !file) return backup();
  if (action === 'restore' && file && !extra.length) return restore(path.resolve(file));
  throw Error('Utiliser npm run backup ou npm run restore -- <archive>');
}
main().catch(err => { console.error(err.message); process.exitCode = 1; });
