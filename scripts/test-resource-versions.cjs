/* global __dirname */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const tick = () => new Promise(setImmediate);
function fixture() {
  let token = 'first', requests = 0, gate, fail = false;
  const dependencies = {
    '@/api/axios': { get: async url => { assert.equal(url, '/realtime/versions'); requests++; if (gate) await gate; if (fail) throw Error('Offline'); return { data: { enabled: true, versions: { profile: '1' } } }; } },
    '@react-native-async-storage/async-storage': { getItem: async () => token },
  };
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../utils/resourceVersions.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText;
  vm.runInNewContext(source, { exports, require(name) { assert.ok(name in dependencies, name); return dependencies[name]; } });
  return { read: exports.readResourceVersions, get requests() { return requests; }, token(value) { token = value; }, gate(value) { gate = value; }, fail(value) { fail = value; } };
}
test('many screens share one in-flight version request without caching later checks', async () => {
  const f = fixture(); let release; f.gate(new Promise(resolve => { release = resolve; }));
  const reads = Array.from({ length: 20 }, () => f.read()); await tick(); assert.equal(f.requests, 1);
  release(); await Promise.all(reads); f.gate(null); await f.read(); assert.equal(f.requests, 2);
});
test('logged-out and stale account checks cannot supply versions to another session', async () => {
  const f = fixture(); f.token(null); assert.equal(await f.read(), undefined); assert.equal(f.requests, 0);
  f.token('first'); let release; f.gate(new Promise(resolve => { release = resolve; })); const old = f.read(); await tick();
  f.token('second'); release(); assert.equal(await old, undefined); f.gate(null); assert.ok(await f.read()); assert.equal(f.requests, 2);
});
test('a failed request releases the shared check and a subsequent check can recover', async () => {
  const f = fixture(); f.fail(true); await assert.rejects(f.read(), /Offline/);
  f.fail(false); assert.ok(await f.read()); assert.equal(f.requests, 2);
});
