/* global __dirname */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const tick = async () => { for (let i = 0; i < 5; i++) await new Promise(setImmediate); };

function fixture() {
  let userId = '1', fail = false, gate, lifecycle, connections = 0, closes = 0, requests = 0, inflight = 0, peak = 0;
  let items = [{ id: 'announcement_1', title: 'Test announcement', type: 'announcement', read: false, timestampMs: 100 }];
  let change, connected;
  const dependencies = {
    '@/api/axios': { get: async url => {
      assert.equal(url, '/announcements'); requests++; peak = Math.max(peak, ++inflight);
      try { if (gate) await gate; if (fail) throw Error('Offline'); return { data: { announcements: structuredClone(items) } }; }
      finally { inflight--; }
    } },
    '@react-native-async-storage/async-storage': { getItem: async () => JSON.stringify({ id: userId }) },
    'react-native': { AppState: { currentState: 'active', addEventListener: (_name, callback) => {
      lifecycle = callback; return { remove() { lifecycle = null; } };
    } } },
    './applicationRealtime': { subscribeResourceChanges: (onChange, onConnection) => {
      connections++; change = onChange; connected = onConnection; return () => { closes++; };
    } },
  };
  const helperExports = {};
  const helperCode = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../utils/applicationRefresh.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(helperCode, { exports: helperExports, require(name) {
    if (name === 'react-native') return dependencies['react-native'];
    if (name === '@/utils/chat') return { getLoggedInUserId: async () => userId };
    if (name === '@/utils/notifications') return { subscribeToAppNotifications: () => () => {} };
    if (name === '@/utils/resourceVersions') return { readResourceVersions: async () => ({ enabled: true, versions: { announcements: '1' } }) };
    assert.equal(name, '@/utils/applicationRealtime'); return { ...dependencies['./applicationRealtime'], applicationRealtimeEnabled: true };
  } });
  dependencies['./applicationRefresh'] = helperExports;
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../utils/announcements.ts'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require(name) { assert.ok(name in dependencies, name); return dependencies[name]; },
    setInterval() { assert.fail('Announcement refresh must never poll'); } });
  return { ...exports, setUser: id => { userId = id; }, fail: value => { fail = value; },
    setItems: value => { items = value; }, block: promise => { gate = promise; },
    event: topic => change({ topic }), ready: value => connected(value), background: () => lifecycle('background'), foreground: () => lifecycle('active'),
    get requests() { return requests; }, get connections() { return connections; }, get closes() { return closes; }, get peak() { return peak; } };
}

test('many screens share one announcement subscription; the last unmount closes it', async () => {
  const f = fixture(), a = [], b = [];
  const stopA = f.subscribeAnnouncements('1', value => a.push(value));
  const stopB = f.subscribeAnnouncements('1', value => b.push(value));
  await tick();
  assert.equal(f.connections, 1); assert.equal(f.requests, 1);
  assert.equal(a.at(-1).items[0].title, 'Test announcement');
  assert.equal(b.at(-1).items[0].id, 'announcement_1');
  stopA(); assert.equal(f.closes, 0); stopB(); assert.equal(f.closes, 1);
});

test('only announcement events reload the feed; bursts coalesce without concurrent requests', async () => {
  const f = fixture(); const values = [];
  const stop = f.subscribeAnnouncements('1', value => values.push(value)); await tick();
  f.event('jobs'); await tick(); assert.equal(f.requests, 1);
  let release; f.block(new Promise(resolve => { release = resolve; }));
  f.event('announcements'); await tick();
  for (let i = 0; i < 20; i++) f.event('announcements');
  assert.equal(f.requests, 2);
  release(); await tick();
  assert.equal(f.requests, 3); assert.equal(f.peak, 1); stop();
});

test('reconnect and foreground load saved notices; outages preserve the last feed and can retry', async () => {
  const f = fixture(); const values = [];
  const stop = f.subscribeAnnouncements('1', value => values.push(value)); await tick();
  f.fail(true); f.event('announcements'); await tick();
  assert.equal(values.at(-1).error, true); assert.equal(values.at(-1).items.length, 1);
  f.fail(false); f.setItems([{ id: 'announcement_2', title: 'Saved while offline' }]);
  f.refreshAnnouncements('1'); await tick(); assert.equal(values.at(-1).error, false);
  assert.equal(values.at(-1).items[0].id, 'announcement_2');
  f.background(); assert.equal(f.closes, 1);
  f.foreground(); await tick(); assert.equal(f.connections, 2);
  const requests = f.requests; f.ready(true); await tick(); assert.equal(f.requests, requests); stop();
});

test('an account change or unmount discards in-flight announcement responses', async () => {
  const f = fixture(); const values = [];
  let release; f.block(new Promise(resolve => { release = resolve; }));
  const stop = f.subscribeAnnouncements('1', value => values.push(value)); await tick();
  f.setUser('2'); release(); await tick(); assert.equal(values.length, 1);
  stop();
  const later = []; const stopLater = f.subscribeAnnouncements('2', value => later.push(value));
  stopLater(); await tick(); assert.equal(later.length, 1);
});
