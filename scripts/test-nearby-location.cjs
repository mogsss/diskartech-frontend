/* global __dirname */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'); const path = require('node:path'); const vm = require('node:vm'); const ts = require('typescript');
const tick = () => new Promise(setImmediate);
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
function fixture(options = {}) {
  const hooks = [], effects = [], timers = new Map(); let cursor = 0, nextTimer = 0, cleanup;
  const calls = { permission: 0, gps: 0 };
  const react = {
    useState(initial) { const i = cursor++; hooks[i] ??= initial; return [hooks[i], next => { hooks[i] = typeof next === 'function' ? next(hooks[i]) : next; }]; },
    useRef(initial) { const i = cursor++; return hooks[i] ??= { current: initial }; },
    useCallback(callback) { const i = cursor++; return hooks[i] ??= callback; },
    useEffect(callback) { const i = cursor++; if (!hooks[i]) { hooks[i] = true; effects.push(callback); } },
  };
  const location = {
    Accuracy: { Balanced: 3 },
    async getForegroundPermissionsAsync() { return options.permission || { granted: false, canAskAgain: true }; },
    async requestForegroundPermissionsAsync() { calls.permission++; return options.answer || { granted: true, canAskAgain: true }; },
    async hasServicesEnabledAsync() { return options.services !== false; },
    async getCurrentPositionAsync() { calls.gps++; return options.position || { coords: { latitude: 14, longitude: 121 } }; },
  };
  const filename = path.join(__dirname, '../hooks/useNearbyLocation.ts');
  const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, setTimeout(fn, delay) { const id = ++nextTimer; timers.set(id, { fn, delay }); return id; }, clearTimeout(id) { timers.delete(id); }, require(name) {
    if (name === 'react') return react; if (name === 'expo-location') return location; throw Error(name);
  } }, { filename });
  function render() { cursor = 0; const result = exports.useNearbyLocation(); effects.splice(0).forEach(effect => { cleanup = effect(); }); return result; }
  render();
  return { calls, timers, get current() { return render(); }, cleanup: () => cleanup() };
}

test('mount and ordinary data refreshes never ask for GPS permission', () => {
  const f = fixture(); for (let i = 0; i < 10; i++) f.current.getOrigin();
  assert.equal(f.calls.permission, 0); assert.equal(f.calls.gps, 0); assert.equal(f.current.source, 'profile'); f.cleanup();
});
test('explicit phone location asks once and returns memory-only coordinates', async () => {
  const f = fixture(); assert.equal(await f.current.requestPhoneLocation(), true);
  assert.equal(f.calls.permission, 1); assert.equal(f.calls.gps, 1); assert.equal(f.current.source, 'phone');
  assert.equal(f.current.getOrigin().coordinates.latitude, 14); assert.equal(f.timers.size, 0); f.cleanup();
});
test('already-granted permission is reused without another system prompt, including zero coordinates', async () => {
  const f = fixture({ permission: { granted: true, canAskAgain: true }, position: { coords: { latitude: 0, longitude: 0 } } });
  await f.current.requestPhoneLocation(); assert.equal(f.calls.permission, 0); assert.equal(f.current.getOrigin().coordinates.longitude, 0); f.cleanup();
});
test('denied permission falls back; permanent denial offers settings without asking again', async () => {
  for (const permanent of [false, true]) {
    const f = fixture(permanent ? { permission: { granted: false, canAskAgain: false } } : { answer: { granted: false, canAskAgain: true } });
    await f.current.requestPhoneLocation(); assert.equal(f.current.source, 'profile'); assert.equal(f.calls.gps, 0);
    assert.equal(f.current.needsSettings, permanent); assert.equal(f.calls.permission, permanent ? 0 : 1); f.cleanup();
  }
});
test('disabled phone location and invalid fixes fall back without blocking Nearby', async () => {
  for (const options of [{ services: false }, { position: { coords: { latitude: 91, longitude: 121 } } }]) {
    const f = fixture(options); await f.current.requestPhoneLocation();
    assert.equal(f.current.source, 'profile'); assert.equal(f.current.busy, false); assert.equal(f.current.getOrigin().coordinates, null); f.cleanup();
  }
});
test('timeout keeps profile fallback and a late GPS result cannot overwrite it', async () => {
  const gps = deferred(); const f = fixture({ position: gps.promise });
  const pending = f.current.requestPhoneLocation(); await tick();
  const timer = [...f.timers.values()][0]; assert.equal(timer.delay, 15000); timer.fn(); await pending;
  gps.resolve({ coords: { latitude: 15, longitude: 120 } }); await tick();
  assert.equal(f.current.source, 'profile'); assert.equal(f.current.getOrigin().coordinates, null); assert.equal(f.timers.size, 0); f.cleanup();
});
test('duplicate taps do not duplicate GPS requests and switching to profile cancels a late fix', async () => {
  const gps = deferred(); const f = fixture({ position: gps.promise });
  const first = f.current.requestPhoneLocation(); await tick();
  assert.equal(await f.current.requestPhoneLocation(), false); assert.equal(f.calls.permission, 1); assert.equal(f.calls.gps, 1);
  f.current.useProfileLocation(); gps.resolve({ coords: { latitude: 15, longitude: 120 } });
  assert.equal(await first, false); assert.equal(f.current.getOrigin().coordinates, null); f.cleanup();
});
test('leaving the screen discards an in-flight fix', async () => {
  const gps = deferred(); const f = fixture({ position: gps.promise }); const pending = f.current.requestPhoneLocation(); await tick();
  f.cleanup(); gps.resolve({ coords: { latitude: 15, longitude: 120 } }); assert.equal(await pending, false);
});
