/* global __dirname */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const tick = () => new Promise(setImmediate);
function load(file, dependencies, globals = {}) {
  const filename = path.join(__dirname, '..', file);
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true,
  } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, ...globals, require(name) {
    assert.ok(name in dependencies, `Unexpected dependency ${name}`); return dependencies[name];
  } }, { filename });
  return exports;
}
function refreshFixture(enabled = true, options = {}) {
  let id = 0, change, connection, lifecycle, refreshes = 0, closes = 0;
  const timers = new Map();
  const appState = { currentState: 'active', addEventListener(_name, fn) { lifecycle = fn; return { remove() { lifecycle = null; } }; } };
  const { startApplicationRefresh } = load('utils/applicationRefresh.ts', {
    'react-native': { AppState: appState }, '@/utils/applicationRealtime': {
      applicationRealtimeEnabled: enabled,
      subscribeApplicationChanges(a, b) { change = a; connection = b; return () => { closes++; }; },
    },
  }, { setInterval(fn, delay) { const key = ++id; timers.set(key, { fn, delay }); return key; }, clearInterval(key) { timers.delete(key); } });
  const stop = startApplicationRefresh(async () => { refreshes++; if (options.refresh) await options.refresh(); }, options);
  return { timers, stop, change: value => change(value), connection: ready => connection(ready), lifecycle: value => lifecycle(value),
    get refreshes() { return refreshes; }, get closes() { return closes; } };
}

test('events filter to the current application and reconnect reconciles missed changes', async () => {
  const f = refreshFixture(true, { applicationId: '42' });
  assert.equal([...f.timers.values()][0].delay, 15000);
  f.connection(true); await tick();
  assert.equal(f.refreshes, 1);
  assert.equal([...f.timers.values()][0].delay, 60000);
  f.change({ application_id: 99, job_id: 1 }); await tick(); assert.equal(f.refreshes, 1);
  f.change({ application_id: 42, job_id: 1 }); await tick(); assert.equal(f.refreshes, 2);
  f.connection(false); assert.equal([...f.timers.values()][0].delay, 15000);
  f.connection(true); await tick(); assert.equal(f.refreshes, 3);
  f.stop(); assert.equal(f.timers.size, 0); assert.equal(f.closes, 1);
  f.change({ application_id: 42, job_id: 1 }); await tick(); assert.equal(f.refreshes, 3);
});

test('disabled trial preserves legacy polling; backgrounding disconnects and resume refreshes', async () => {
  const legacy = refreshFixture(false, { legacyIntervalMs: 3000 });
  assert.equal([...legacy.timers.values()][0].delay, 3000); legacy.stop();
  const f = refreshFixture();
  f.lifecycle('background'); assert.equal(f.timers.size, 0); assert.equal(f.closes, 1);
  f.change({ application_id: 42, job_id: 1 }); await tick(); assert.equal(f.refreshes, 0);
  f.lifecycle('active'); await tick(); assert.equal(f.refreshes, 1); assert.equal(f.timers.size, 1);
  f.stop();
});

test('event bursts coalesce while a request is in flight and never overlap', async () => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  const f = refreshFixture(true, { refresh: () => pending });
  for (let i = 0; i < 10; i++) f.change({ application_id: 42, job_id: 1 });
  assert.equal(f.refreshes, 1);
  release(); await tick(); assert.equal(f.refreshes, 2);
  f.stop();
});

function transportFixture(discover = false, failDiscoveryOnce = false) {
  let token = 'session-one', user = { id: 7 }, pusher, writes = [], events = [], ready = [];
  let nextTimer = 0; const retries = new Map();
  class Pusher {
    constructor(key, options) { this.key = key; this.options = options; this.handlers = {}; this.channelHandlers = {}; pusher = this;
      this.connection = { bind: (name, fn) => { this.handlers[name] = fn; } }; }
    subscribe(name) { this.channel = name; return { bind: (event, fn) => { this.channelHandlers[event] = fn; } }; }
    disconnect() { this.closed = true; }
    connect() { this.reconnects = (this.reconnects || 0) + 1; }
  }
  const { subscribeApplicationChanges } = load('utils/applicationRealtime.ts', {
    'pusher-js/react-native': Pusher,
    '@/api/axios': { get: async () => {
      if (failDiscoveryOnce) { failDiscoveryOnce = false; throw new Error('Offline'); }
      return { data: { enabled: true, key: 'discovered-key', host: 'backend.test', port: 443, tls: true, path: '/realtime' } };
    }, post: async (url, body) => { writes.push({ url, body }); return { data: { auth: 'signed' } }; } },
    '@react-native-async-storage/async-storage': { multiGet: async () => [['userToken', token], ['userData', JSON.stringify(user)]] },
  }, { process: { env: { EXPO_PUBLIC_APPLICATION_REALTIME_ENABLED: 'true', EXPO_PUBLIC_REVERB_APP_KEY: discover ? undefined : 'local', EXPO_PUBLIC_REVERB_HOST: discover ? undefined : '127.0.0.1' } }, setTimeout(fn, delay) { const id = ++nextTimer; retries.set(id, { fn, delay }); return id; }, clearTimeout(id) { retries.delete(id); } });
  const stop = subscribeApplicationChanges(data => events.push(data), value => ready.push(value));
  return { stop, writes, events, ready, retries, get client() { return pusher; }, switchAccount() { token = 'session-two'; user = { id: 8 }; } };
}

test('client authorizes a private channel and discards events after an account change', async () => {
  const f = transportFixture(); await tick();
  assert.equal(f.client.channel, 'private-application-updates.7');
  let auth;
  await f.client.options.channelAuthorization.customHandler({ socketId: '123.456', channelName: f.client.channel }, (error, data) => { auth = { error, data }; });
  assert.equal(auth.error, null); assert.equal(f.writes[0].url, '/broadcasting/auth');
  f.client.channelHandlers['pusher:subscription_succeeded'](); assert.deepEqual(f.ready, [true]);
  f.client.channelHandlers['application.changed']({ application_id: 42, job_id: 1 }); await tick(); assert.equal(f.events.length, 1);
  f.switchAccount();
  f.client.channelHandlers['application.changed']({ application_id: 42, job_id: 1 }); await tick();
  assert.equal(f.events.length, 1); assert.equal(f.client.closed, true);
  await f.client.options.channelAuthorization.customHandler({ socketId: '123.456', channelName: f.client.channel }, (error) => { auth = error; });
  assert.ok(auth); assert.equal(f.writes.length, 1);
  f.stop();
});

test('unmounting before storage resolves never creates a WebSocket', async () => {
  const f = transportFixture(); f.stop(); await tick(); assert.equal(f.client, undefined);
});

test('backend discovery and subscription retries recover without a screen restart', async () => {
  const f = transportFixture(true, true); await tick();
  assert.equal(f.client, undefined);
  const retry = [...f.retries.values()][0]; assert.equal(retry.delay, 15000);
  retry.fn(); await tick();
  assert.equal(f.client.key, 'discovered-key');
  assert.equal(f.client.options.wsPath, '/realtime');
  f.client.channelHandlers['pusher:subscription_error']();
  const retryAuth = [...f.retries.values()].at(-1); retryAuth.fn();
  assert.equal(f.client.reconnects, 1);
  f.client.channelHandlers['pusher:subscription_succeeded']();
  f.stop();
});
