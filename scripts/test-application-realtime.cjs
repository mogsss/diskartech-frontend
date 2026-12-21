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
  let id = 0, change, connection, lifecycle, notification, refreshes = 0, closes = 0, notificationCloses = 0;
  const timers = new Map();
  let versionReads = 0, versionFailure = false;
  const versions = { jobs: '1', applications: '1', profile: '1', announcements: '1' };
  const appState = { currentState: 'active', addEventListener(_name, fn) { lifecycle = fn; return { remove() { lifecycle = null; } }; } };
  const { startApplicationRefresh } = load('utils/applicationRefresh.ts', {
    '@/utils/resourceVersions': { readResourceVersions: async () => { versionReads++; if (versionFailure) throw Error('Offline'); return { enabled, versions: { ...versions } }; } },
    '@/utils/chat': { getLoggedInUserId: async () => '7' },
    '@/utils/notifications': { subscribeToAppNotifications: (userId, callback) => { assert.equal(userId, '7'); notification = callback; return () => { notificationCloses++; }; } },
    'react-native': { AppState: appState }, '@/utils/applicationRealtime': {
      applicationRealtimeEnabled: enabled,
      subscribeResourceChanges(a, b) { change = a; connection = b; return () => { closes++; }; },
    },
  }, {
    setInterval(fn, delay) { const key = ++id; timers.set(key, { fn, delay }); return key; }, clearInterval(key) { timers.delete(key); },
    setTimeout(fn, delay) { const key = ++id; timers.set(key, { fn, delay }); return key; }, clearTimeout(key) { timers.delete(key); },
  });
  const stop = startApplicationRefresh(async () => { refreshes++; if (options.refresh) await options.refresh(); }, options);
  return { timers, stop, change: value => change(value), notify: value => notification?.(value),
    runTimer(key) { const timer = timers.get(key); if (timer) { timers.delete(key); timer.fn(); } },
    connection: ready => connection(ready), lifecycle: value => lifecycle(value),
    setVersion(topic, version) { versions[topic] = version; }, failVersions(value) { versionFailure = value; }, get versionReads() { return versionReads; },
    get refreshes() { return refreshes; }, get closes() { return closes; }, get notificationCloses() { return notificationCloses; } };
}

test('student application status notifications refresh the matching screen without polling', async () => {
  const f = refreshFixture(true, { applicationId: '42', applicationNotifications: true });
  await tick();
  assert.equal(f.timers.size, 0);
  f.notify({ type: 'application', target_id: '42' });
  f.notify({ type: 'application_status', target_id: '41' });
  assert.equal(f.timers.size, 0);
  f.notify({ type: 'application_status', target_id: '42' });
  assert.equal(f.timers.size, 1);
  f.runTimer([...f.timers.keys()][0]); await tick();
  assert.equal(f.refreshes, 1);
  assert.equal(f.timers.size, 0);
  f.stop(); assert.equal(f.notificationCloses, 1);
});

test('events filter to the current application and reconnect reconciles missed changes', async () => {
  const f = refreshFixture(true, { applicationId: '42' });
  assert.equal(f.timers.size, 0);
  f.connection(true); await tick();
  assert.equal(f.refreshes, 1);
  assert.equal(f.timers.size, 0);
  f.change({ application_id: 99, job_id: 1 }); await tick(); assert.equal(f.refreshes, 1);
  f.change({ application_id: 42, job_id: 1 }); await tick(); assert.equal(f.refreshes, 2);
  f.connection(false); assert.equal(f.timers.size, 0);
  f.setVersion('applications', '2'); f.connection(true); await tick(); assert.equal(f.refreshes, 3);
  f.stop(); assert.equal(f.timers.size, 0); assert.equal(f.closes, 1);
  f.change({ application_id: 42, job_id: 1 }); await tick(); assert.equal(f.refreshes, 3);
});

test('disabled realtime never polls; backgrounding disconnects and resume refreshes', async () => {
  const legacy = refreshFixture(false);
  assert.equal(legacy.timers.size, 0); legacy.stop();
  const f = refreshFixture();
  f.lifecycle('background'); assert.equal(f.timers.size, 0); assert.equal(f.closes, 1);
  f.change({ application_id: 42, job_id: 1 }); await tick(); assert.equal(f.refreshes, 0);
  f.lifecycle('active'); await tick(); assert.equal(f.refreshes, 1); assert.equal(f.timers.size, 0);
  f.stop();
});

test('event bursts coalesce while a request is in flight and never overlap', async () => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  const f = refreshFixture(true, { refresh: () => pending });
  for (let i = 0; i < 10; i++) f.change({ application_id: 42, job_id: 1 });
  await tick(); assert.equal(f.refreshes, 1);
  release(); await tick(); assert.equal(f.refreshes, 2);
  f.stop();
});

function transportFixture(discover = false, failDiscoveryOnce = false, role = '') {
  let token = 'session-one', user = { id: 7, role }, pusher, writes = [], events = [], ready = [];
  let nextTimer = 0; const retries = new Map(); const clients = []; const channels = new Map();
  class Pusher {
    constructor(key, options) { this.key = key; this.options = options; this.handlers = {}; this.channelHandlers = {}; pusher = this; clients.push(this);
      this.connection = { bind: (name, fn) => { this.handlers[name] = fn; } }; }
    subscribe(name) { this.channel = name; const handlers = {}; channels.set(name, handlers); if (name.startsWith('private-application-updates')) this.channelHandlers = handlers; return { bind: (event, fn) => { handlers[event] = fn; } }; }
    disconnect() { this.closed = true; }
    connect() { this.reconnects = (this.reconnects || 0) + 1; }
  }
  const { subscribeApplicationChanges, subscribeResourceChanges, reconcileRealtimeSession } = load('utils/applicationRealtime.ts', {
    'pusher-js/react-native': Pusher,
    '@/api/axios': { get: async () => {
      if (failDiscoveryOnce) { failDiscoveryOnce = false; throw new Error('Offline'); }
      return { data: { enabled: true, key: 'discovered-key', host: 'backend.test', port: 443, tls: true, path: '/realtime', topics: ['applications', 'jobs', 'profile'] } };
    }, post: async (url, body) => { writes.push({ url, body }); return { data: { auth: 'signed' } }; } },
    '@react-native-async-storage/async-storage': { multiGet: async () => [['userToken', token], ['userData', JSON.stringify(user)]] },
  }, { process: { env: { EXPO_PUBLIC_APPLICATION_REALTIME_ENABLED: 'true', EXPO_PUBLIC_REVERB_APP_KEY: discover ? undefined : 'local', EXPO_PUBLIC_REVERB_HOST: discover ? undefined : '127.0.0.1' } }, setTimeout(fn, delay) { const id = ++nextTimer; retries.set(id, { fn, delay }); return id; }, clearTimeout(id) { retries.delete(id); } });
  const stop = subscribeApplicationChanges(data => events.push(data), value => ready.push(value));
  return { stop, writes, events, ready, retries, clients, channels, subscribeResourceChanges, reconcileRealtimeSession, get client() { return pusher; }, switchAccount() { token = 'session-two'; user = { id: 8 }; } };
}

test('client authorizes a private channel and discards events after an account change', async () => {
  const f = transportFixture(); await tick();
  assert.ok(f.channels.has('private-application-updates.7'));
  assert.ok(f.channels.has('private-announcements'));
  let auth;
  await f.client.options.channelAuthorization.customHandler({ socketId: '123.456', channelName: f.client.channel }, (error, data) => { auth = { error, data }; });
  assert.equal(auth.error, null); assert.equal(f.writes[0].url, '/broadcasting/auth');
  f.client.channelHandlers['pusher:subscription_succeeded'](); assert.deepEqual(f.ready, []);
  f.channels.get('private-announcements')['pusher:subscription_succeeded'](); assert.deepEqual(f.ready, [true]);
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

test('announcement events use the shared connection and ignore malformed or stale-session events', async () => {
  const f = transportFixture(); await tick(); const changes = [];
  const stop = f.subscribeResourceChanges(change => changes.push(change), () => {}); await tick();
  const notices = f.channels.get('private-announcements');
  notices['notice.changed']({ topic: 'reports' }); await tick(); assert.equal(changes.length, 0);
  notices['notice.changed']({ topic: 'announcements' }); await tick();
  assert.deepEqual(changes.map(change => change.topic), ['announcements']);
  f.switchAccount(); notices['notice.changed']({ topic: 'announcements' }); await tick();
  assert.equal(changes.length, 1); assert.equal(f.client.closed, true); f.stop(); stop();
});

test('backend discovery and subscription retries recover without a screen restart', async () => {
  const f = transportFixture(true, true); await tick();
  assert.equal(f.client, undefined);
  const retry = [...f.retries.values()][0]; assert.ok(retry.delay >= 5000 && retry.delay < 6000);
  retry.fn(); await tick();
  assert.equal(f.client.key, 'discovered-key');
  assert.equal(f.client.options.wsPath, '/realtime');
  f.client.channelHandlers['pusher:subscription_error']();
  const retryAuth = [...f.retries.values()].at(-1); retryAuth.fn();
  assert.equal(f.client.reconnects, 1);
  f.client.channelHandlers['pusher:subscription_succeeded']();
  f.stop();
});


test('one connection is shared by many screens and released only by the last screen', async () => {
  const f = transportFixture(false, false, 'student'); await tick();
  const stops = Array.from({ length: 100 }, () => f.subscribeResourceChanges(() => {}, () => {}));
  await tick();
  assert.equal(f.clients.length, 1);
  assert.equal(f.channels.size, 3);
  f.stop(); stops.slice(0, -1).forEach(stop => stop());
  assert.notEqual(f.client.closed, true);
  stops.at(-1)(); assert.equal(f.client.closed, true);
});

test('job feed and profile events reach resource subscribers; old sessions are disconnected', async () => {
  const f = transportFixture(false, false, 'student'); await tick();
  const changes = [];
  const stop = f.subscribeResourceChanges(change => changes.push(change), () => {}); await tick();
  f.channels.get('private-job-feed')['resource.changed']({ topic: 'jobs' });
  f.channels.get('private-application-updates.7')['resource.changed']({ topic: 'profile' });
  await tick(); assert.deepEqual(changes.map(change => change.topic), ['jobs', 'profile']);
  assert.equal(f.events.length, 0, 'The legacy application adapter filters resource events');
  f.switchAccount(); await f.reconcileRealtimeSession(); assert.equal(f.client.closed, true);
  f.stop(); stop();
});

test('topic-specific screens ignore unrelated events without scheduling data polling', async () => {
  const f = refreshFixture(true, { topics: ['profile'] });
  assert.equal(f.timers.size, 0);
  f.change({ topic: 'jobs' }); await tick(); assert.equal(f.refreshes, 0);
  f.change({ topic: 'profile' }); await tick(); assert.equal(f.refreshes, 1);
  f.connection(true); await tick(); assert.equal(f.timers.size, 0);
  f.stop();
});


test('verification recovers missed reviews only while visible, even without realtime', async () => {
  for (const enabled of [true, false]) {
    const f = refreshFixture(enabled, { topics: ['profile'], fallbackMs: 10000 });
    if (enabled) {
      f.change({ topic: 'profile' });
      await tick();
      assert.equal(f.refreshes, 1);
    }
    const before = f.refreshes;
    assert.equal(f.timers.size, 1);
    const [[key, timer]] = f.timers;
    assert.equal(timer.delay, 10000);
    f.runTimer(key);
    await tick();
    assert.equal(f.refreshes, before + 1);
    assert.equal(f.timers.size, 1);
    f.lifecycle('background');
    assert.equal(f.timers.size, 0);
    f.lifecycle('active');
    await tick();
    assert.equal(f.refreshes, before + 2);
    assert.equal(f.timers.size, 1);
    f.stop();
    assert.equal(f.timers.size, 0);
  }
});

test('unchanged foreground and reconnect do not refetch data; missed changes reconcile once', async () => {
  const f = refreshFixture(true, { topics: ['profile', 'jobs', 'applications'] });
  f.connection(true); await tick(); assert.equal(f.refreshes, 1);
  f.connection(false); f.connection(true); await tick(); assert.equal(f.refreshes, 1);
  f.lifecycle('background'); f.lifecycle('active'); await tick(); f.connection(true); await tick();
  assert.equal(f.refreshes, 1); assert.equal(f.timers.size, 0);
  f.lifecycle('background'); f.setVersion('jobs', '2'); f.lifecycle('active'); await tick();
  assert.equal(f.refreshes, 2); f.connection(true); await tick(); assert.equal(f.refreshes, 2);
  f.stop();
});

test('a known live change still refreshes when the version cache check is unavailable', async () => {
  const f = refreshFixture(); f.connection(true); await tick(); f.failVersions(true);
  f.change({ topic: 'jobs' }); await tick(); assert.equal(f.refreshes, 2); f.stop();
});

test('unrelated version changes do not refresh a profile-only screen', async () => {
  const f = refreshFixture(true, { topics: ['profile'] }); f.connection(true); await tick();
  f.setVersion('jobs', '2'); f.connection(true); await tick(); assert.equal(f.refreshes, 1);
  f.setVersion('profile', '2'); f.connection(true); await tick(); assert.equal(f.refreshes, 2); f.stop();
});
