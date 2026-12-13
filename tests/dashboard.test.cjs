const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = (name) => fs.readFileSync(path.join(__dirname, '..', 'js', name + '.js'), 'utf8');
const crypto = require('node:crypto').webcrypto;
const backup = vm.createContext({
  crypto,
  TextEncoder,
  TextDecoder,
  M: { addEventListener() {} },
  b64: (data) => Buffer.from(data).toString('base64'),
  unb64: (data) => Buffer.from(data, 'base64'),
});
vm.runInContext(read('backup'), backup);
test('encrypted backups round trip large files and reject tampering and incorrect passwords', async () => {
  const source = { tx: [{ note: 'private transaction', receipt: 'a'.repeat(90000) }] };
  const password = 'temporary backup password';
  const file = await backup.protectBackup(source, password);
  assert.ok(!JSON.stringify(file).includes(source.tx[0].note));
  assert.equal(JSON.stringify(await backup.unlockBackup(file, password)), JSON.stringify(source));
  await assert.rejects(backup.unlockBackup(file, password + 'x'));
  file.payload = (file.payload.startsWith('A') ? 'B' : 'A') + file.payload.slice(1);
  await assert.rejects(backup.unlockBackup(file, password));
});
test('calendar handles a custom period across leap day and separates transfers and adjustments', () => {
  const entries = ['in', 'out', 'out', 'adj', 'xf'].map((type, index) => ({
    type,
    amt: [30, 0.1, 0.2, 4, 15][index],
    d: +new Date(2024, 1, 29, 10),
  }));
  const context = vm.createContext({
    inO: () => entries,
    perO: () => [0, 0, new Date(2024, 1, 25), new Date(2024, 2, 24)],
    sum: (list, fn) => list.reduce((n, t) => n + fn(t), 0),
    r2: (n) => Math.round(n * 100) / 100,
    ymd: (d) => new Date(d).toDateString(),
  });
  const script = read('dashboard');
  vm.runInContext(
    script.slice(script.indexOf('function periodStats'), script.indexOf('function weekChart')),
    context,
  );
  const stats = context.periodStats(0);
  assert.equal(stats.days.length, 29);
  assert.equal(stats.days[4].total, 0.3);
  assert.equal(stats.days[4].items.length, 2);
  assert.equal(stats.income, 30);
  assert.equal(stats.days[5].total, 0);
});
test('offline manifest covers every local script and stylesheet', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const worker = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  for (const [, asset] of html.matchAll(/(?:href|src)="([^"]+\.(?:js|css))"/g)) {
    assert.ok(worker.includes(asset), asset);
    assert.ok(fs.existsSync(path.join(__dirname, '..', asset)));
  }
});
