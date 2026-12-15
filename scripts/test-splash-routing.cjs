/* global __dirname */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const tick = () => new Promise(setImmediate);

function fixture({ role, onboarding = false, reduced = false, corrupt = false, hold = false } = {}) {
  const effects = [], routes = [], timers = new Map(); let serial = 0, release;
  const values = role || corrupt ? ['fixture-token', corrupt ? '{' : JSON.stringify({ role }), String(onboarding)] : [null, null, String(onboarding)];
  const storage = new Promise(resolve => { release = () => resolve(values.map((value, i) => [String(i), value])); });
  if (!hold) release();
  const jsx = (type, props) => ({ type, props });
  const dependencies = {
    react: { useEffect: effect => effects.push(effect) }, 'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { ActivityIndicator: 'Spinner', Image: 'Image', Text: 'Text', View: 'View', StyleSheet: { create: s => s }, useWindowDimensions: () => ({ width: 375, height: 844 }) },
    'react-native-reanimated': { __esModule: true, default: { View: 'AnimatedView' }, useReducedMotion: () => reduced },
    'expo-router': { router: { replace: route => routes.push(route) } },
    'expo-status-bar': { StatusBar: 'StatusBar' },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 24, bottom: 16 }) },
    '@react-native-async-storage/async-storage': { multiGet: () => storage },
    '@/constants/colors': { Colors: { primary: '#D32F2F' } },
    '@/hooks/useDarkMode': { useDarkMode: () => ({ isDark: false, colors: { background: '#fff', text: '#111', textSecondary: '#666' } }) },
    '../assets/images/diskartech-watermark.png': { uri: 'fixture-logo' },
  };
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../app/index.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(code, { exports, require(name) { assert.ok(name in dependencies, name); return dependencies[name]; },
    setTimeout(callback, duration) { assert.equal(duration, 240); const id = ++serial; timers.set(id, callback); return id; },
    clearTimeout(id) { timers.delete(id); },
  });
  const tree = exports.default(); const cleanups = effects.map(effect => effect());
  return { tree, routes, timers, release, finish() { [...timers.values()].forEach(callback => callback()); timers.clear(); }, stop() { cleanups.forEach(cleanup => cleanup?.()); } };
}

test('the brief intro and saved session both finish before routing, with one replacement', async () => {
  const app = fixture({ role: 'student' }); await tick();
  assert.equal(app.routes.length, 0);
  app.finish(); await tick();
  assert.deepEqual(app.routes, ['/students/(tabs)/home']); app.stop();
});

test('reduced motion skips the intro delay and preserves account-specific destinations', async () => {
  for (const role of ['student', 'business', 'employer', 'household']) {
    const app = fixture({ role, reduced: true }); await tick();
    assert.equal(app.timers.size, 0); assert.equal(app.routes.length, 1);
    if (role === 'student') assert.equal(app.routes[0], '/students/(tabs)/home');
    else { assert.equal(app.routes[0].pathname, '/employer/(tabs)/dashboard'); assert.equal(app.routes[0].params.type, role === 'household' ? 'household' : 'business'); }
    app.stop();
  }
});

test('signed-out and corrupt sessions retain onboarding and welcome behavior', async () => {
  for (const [options, route] of [[{}, '/onboarding'], [{ onboarding: true }, '/auth/welcome'], [{ corrupt: true }, '/onboarding']]) {
    const app = fixture({ ...options, reduced: true }); await tick();
    assert.equal(app.routes[0], route); app.stop();
  }
});

test('unmount cancels the intro timer and cannot route after a delayed storage read', async () => {
  const app = fixture({ role: 'student', hold: true });
  app.stop(); assert.equal(app.timers.size, 0);
  app.release(); app.finish(); await tick(); assert.equal(app.routes.length, 0);
  const reduced = fixture({ role: 'household', reduced: true, hold: true });
  reduced.stop(); reduced.release(); await tick(); assert.equal(reduced.routes.length, 0);
});
