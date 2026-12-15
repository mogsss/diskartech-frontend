/* global __dirname */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const tick = () => new Promise(setImmediate);

function fixture({ role, onboarding = false, reduced = false, corrupt = false, hold = false, painted = true } = {}) {
  const effects = [], routes = [], timers = new Map(), slots = []; let serial = 0, release, cursor = 0, tree;
  const values = role || corrupt ? ['fixture-token', corrupt ? '{' : JSON.stringify({ role }), String(onboarding)] : [null, null, String(onboarding)];
  const storage = new Promise(resolve => { release = () => resolve(values.map((value, i) => [String(i), value])); });
  if (!hold) release();
  const jsx = (type, props) => ({ type, props });
  const dependencies = {
    react: {
      useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = { value: initial }; return [slots[i].value, next => { slots[i].value = next; }]; },
      useEffect(effect, deps) { const i = cursor++; if (!slots[i] || deps.some((value, n) => value !== slots[i].deps[n])) {
        const previous = slots[i]; const next = { deps }; slots[i] = next;
        effects.push(() => { previous?.cleanup?.(); next.cleanup = effect(); });
      } },
    }, 'react/jsx-runtime': { jsx, jsxs: jsx },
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
    setTimeout(callback, duration) { assert.equal(duration, 1200); const id = ++serial; timers.set(id, callback); return id; },
    clearTimeout(id) { timers.delete(id); },
  });
  const render = () => { cursor = 0; tree = exports.default(); effects.splice(0).forEach(effect => effect()); };
  function find(node, type) { if (!node || typeof node !== 'object') return; if (Array.isArray(node)) return node.map(n => find(n, type)).find(Boolean); return node.type === type ? node : find(node.props?.children, type); }
  const app = { routes, timers, release,
    layout() { tree.props.onLayout(); render(); },
    logoReady() { find(tree, 'Image').props.onLoadEnd(); render(); },
    finish() { [...timers.values()].forEach(callback => callback()); timers.clear(); },
    stop() { slots.forEach(slot => slot?.cleanup?.()); },
  };
  render(); if (painted) { app.layout(); app.logoReady(); }
  return app;
}

test('the brief intro and saved session both finish before routing, with one replacement', async () => {
  const app = fixture({ role: 'student' }); await tick();
  assert.equal(app.routes.length, 0);
  app.finish(); await tick();
  assert.deepEqual(app.routes, ['/students/(tabs)/home']); app.stop();
});

test('reduced motion keeps the brand visible and preserves account-specific destinations', async () => {
  for (const role of ['student', 'business', 'employer', 'household']) {
    const app = fixture({ role, reduced: true }); await tick();
    assert.equal(app.timers.size, 1); assert.equal(app.routes.length, 0);
    app.finish(); await tick(); assert.equal(app.routes.length, 1);
    if (role === 'student') assert.equal(app.routes[0], '/students/(tabs)/home');
    else { assert.equal(app.routes[0].pathname, '/employer/(tabs)/dashboard'); assert.equal(app.routes[0].params.type, role === 'household' ? 'household' : 'business'); }
    app.stop();
  }
});

test('signed-out and corrupt sessions retain onboarding and welcome behavior', async () => {
  for (const [options, route] of [[{}, '/onboarding'], [{ onboarding: true }, '/auth/welcome'], [{ corrupt: true }, '/onboarding']]) {
    const app = fixture({ ...options, reduced: true }); app.finish(); await tick();
    assert.equal(app.routes[0], route); app.stop();
  }
});

test('the visibility timer cannot start until both layout and the logo are ready', async () => {
  const app = fixture({ role: 'student', painted: false }); await tick();
  assert.equal(app.timers.size, 0); assert.equal(app.routes.length, 0);
  app.layout(); assert.equal(app.timers.size, 0);
  app.logoReady(); assert.equal(app.timers.size, 1);
  app.finish(); await tick(); assert.equal(app.routes.length, 1); app.stop();
});

test('unmount cancels the intro timer and cannot route after a delayed storage read', async () => {
  const app = fixture({ role: 'student', hold: true });
  app.stop(); assert.equal(app.timers.size, 0);
  app.release(); app.finish(); await tick(); assert.equal(app.routes.length, 0);
  const reduced = fixture({ role: 'household', reduced: true, hold: true });
  reduced.stop(); reduced.release(); await tick(); assert.equal(reduced.routes.length, 0);
});
