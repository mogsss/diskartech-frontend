/* global __dirname */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const tick = () => new Promise(setImmediate);
const jsx = (type, props, key) => ({ type, props, key });

function load(file, dependencies = {}, globals = {}) {
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, console, ...globals, require(name) { assert.ok(name in dependencies, name); return dependencies[name]; } });
  return exports;
}
const geometry = load('utils/daraChathead.ts');

function hooks() {
  const slots = [], effects = []; let cursor = 0;
  const memo = (factory, deps) => {
    const index = cursor++, previous = slots[index];
    if (!previous || deps.some((value, i) => value !== previous.deps[i])) slots[index] = { value: factory(), deps };
    return slots[index].value;
  };
  return {
    react: {
      createContext: () => ({ Provider: 'Provider' }), useContext() {},
      useState(initial) {
        const index = cursor++; if (!(index in slots)) slots[index] = typeof initial === 'function' ? initial() : initial;
        return [slots[index], next => { slots[index] = typeof next === 'function' ? next(slots[index]) : next; }];
      },
      useRef(initial) { const index = cursor++; if (!(index in slots)) slots[index] = { current: initial }; return slots[index]; },
      useMemo: memo, useCallback: (callback, deps) => memo(() => callback, deps),
      useEffect(callback, deps) {
        const index = cursor++, previous = slots[index];
        if (!previous || deps.some((value, i) => value !== previous.deps[i])) {
          const next = { deps, cleanup: previous?.cleanup }; slots[index] = next;
          effects.push(() => { previous?.cleanup?.(); next.cleanup = callback(); });
        }
      },
    },
    render(factory) { cursor = 0; return factory(); },
    flush() { effects.splice(0).forEach(effect => effect()); },
    unmount() { slots.forEach(slot => slot?.cleanup?.()); },
  };
}

function find(node, type) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) return node.map(child => find(child, type)).find(Boolean);
  return node.type === type ? node : find(node.props?.children, type);
}

function bubbleFixture() {
  const h = hooks(), keyboard = {}, lifecycle = {}, timers = new Map(), values = [];
  let tree, pan, visible = true, opened = 0, nextTimer = 0, dimensions = { width: 390, height: 844 };
  const insets = { top: 44, bottom: 34, left: 0, right: 0 };
  class Value {
    constructor(value) { this.value = value; values.push(this); }
    setValue(value) { this.value = value; }
    stopAnimation(callback) { callback?.(this.value); }
  }
  class ValueXY extends Value { getTranslateTransform() { return [{ translateX: this.value.x }, { translateY: this.value.y }]; } }
  const animate = (value, config) => ({ start() {
    // RN promotes the entire AnimatedStyle graph when opacity uses the native driver.
    // A later JS-driven spring on a promoted position node throws on the device.
    if (config.useNativeDriver) values.forEach(node => { node.native = true; });
    else if (value.native) throw new Error('Attempting to run JS driven animation on animated node moved to native');
    value.setValue(config.toValue);
  } });
  const Component = load('components/common/DaraChathead.tsx', {
    react: h.react, 'react/jsx-runtime': { jsx, jsxs: jsx },
    '@expo/vector-icons': { MaterialIcons: 'Icon' }, '@/utils/daraChathead': geometry,
    '../../assets/images/diskartech-watermark.png': { uri: 'fixture-logo' },
    '@/hooks/useDarkMode': { useDarkMode: () => ({ colors: { primary: '#c00', surface: '#fff' } }) },
    'react-native-safe-area-context': { useSafeAreaInsets: () => insets },
    'react-native': {
      Animated: { View: 'AnimatedView', Value, ValueXY,
        timing: animate, spring: animate },
      AppState: { currentState: 'active', addEventListener: (_name, callback) => { lifecycle.change = callback; return { remove() { delete lifecycle.change; } }; } },
      Keyboard: { isVisible: () => false, addListener: (name, callback) => { keyboard[name] = callback; return { remove() { delete keyboard[name]; } }; } },
      PanResponder: { create: options => { pan = options; return { panHandlers: {} }; } },
      Pressable: 'Pressable', Text: 'Text', Image: 'Image', View: 'View', StyleSheet: { absoluteFillObject: {}, create: styles => styles }, useWindowDimensions: () => dimensions,
    },
  }, { setTimeout: (callback, delay) => { const id = ++nextTimer; timers.set(id, { callback, delay }); return id; }, clearTimeout: id => timers.delete(id) }).default;
  const f = {
    render() { tree = h.render(() => Component({ visible, onOpen: () => { opened++; } })); h.flush(); return f; },
    press() { return find(tree, 'Pressable').props; },
    idle() { const [id, timer] = [...timers].at(-1); assert.equal(timer.delay, 5000); timers.delete(id); timer.callback(); },
    resize(width, height) { dimensions = { width, height }; return f.render(); },
    setVisible(value) { visible = value; return f.render(); },
    showKeyboard() { keyboard.keyboardDidShow(); return f.render(); }, hideKeyboard() { keyboard.keyboardDidHide(); return f.render(); },
    state(value) { lifecycle.change(value); return f.render(); },
    get pan() { return pan; }, get point() { return values[0].value; }, get opacity() { return values[1].value; },
    get opened() { return opened; }, get shown() { return !!tree; }, get timerCount() { return timers.size; },
    unmount: h.unmount,
  };
  return f.render();
}

function providerFixture(initialPath = '/students/home') {
  const h = hooks(), routes = []; let pathname = initialPath, accepted = true, tree, pending;
  const storage = new Map([['userToken', 'session-1'], ['userData', '{"id":1,"role":"student"}']]);
  const Provider = load('components/common/DaraSupportProvider.tsx', {
    react: h.react, 'react/jsx-runtime': { jsx, jsxs: jsx },
    '@react-native-async-storage/async-storage': { multiGet: async keys => { if (pending) await pending; return keys.map(key => [key, storage.get(key) ?? null]); } },
    'expo-router': { router: { push: route => routes.push(route) }, usePathname: () => pathname, useGlobalSearchParams: () => ({}) },
    'react-native': { View: 'ScreenContainer' },
    '@/components/common/StartupConsentGate': { useStartupConsent: () => accepted },
    '@/utils/daraChathead': geometry, './DaraChathead': 'Bubble', './SupportAiModal': 'SupportModal',
  }).default;
  const f = {
    storage, routes,
    render() { tree = h.render(() => Provider({ children: jsx('Screen', {}) })); h.flush(); return f; },
    async settle() { for (let i = 0; i < 4; i++) { f.render(); await tick(); } return f; },
    navigate(route) { pathname = route; return f.render(); },
    consent(value) { accepted = value; return f.render(); }, block(promise) { pending = promise; },
    bubble() { return find(tree, 'Bubble').props; }, modal() { return find(tree, 'SupportModal'); },
    open() { find(tree, 'Provider').props.value.openDara(); return f.render(); },
    close() { find(tree, 'Provider').props.value.closeDara(); return f.render(); }, unmount: h.unmount,
  };
  return f;
}

test('only application detail screens supply a single valid application context', () => {
  assert.equal(geometry.daraApplicationContext('/students/application-details', '101'), 101);
  assert.equal(geometry.daraApplicationContext('/employer/applicant-details', '102'), 102);
  assert.equal(geometry.daraApplicationContext('/students/job-details', '101'), undefined);
  for (const value of [['101'], '-1', '1.2', 'NaN', '9007199254740993', undefined]) assert.equal(geometry.daraApplicationContext('/students/application-details', value), undefined);
});

test('bounds clear safe areas and floating tabs, and docking clamps both edges', () => {
  const b = geometry.daraBounds(390, 844, { top: 44, bottom: 34, left: 0, right: 0 });
  assert.equal(b.right + geometry.DARA_SIZE + 12, 390);
  assert.ok(b.bottom + geometry.DARA_SIZE < 844 - 130);
  assert.equal(geometry.snapDara({ x: -500, y: -500 }, b).x, b.left);
  assert.equal(geometry.snapDara({ x: 9999, y: 9999 }, b).y, b.bottom);
});

test('idle fades after five seconds; touching wakes the bubble and tapping opens support', () => {
  const f = bubbleFixture(); assert.equal(f.opacity, 1);
  f.idle(); assert.equal(f.opacity, 0.4);
  f.press().onPressIn(); assert.equal(f.opacity, 1); assert.equal(f.timerCount, 0);
  f.press().onPress(); assert.equal(f.opened, 1); f.press().onPressOut(); assert.equal(f.timerCount, 1);
  f.unmount(); assert.equal(f.timerCount, 0);
});

test('dragging is bounded, snaps to an edge, and never opens the chat accidentally', () => {
  const f = bubbleFixture(); f.press().onPressIn();
  assert.equal(f.pan.onMoveShouldSetPanResponderCapture({}, { dx: 2, dy: 2, numberActiveTouches: 1 }), false);
  assert.equal(f.pan.onMoveShouldSetPanResponderCapture({}, { dx: 8, dy: 0, numberActiveTouches: 1 }), true);
  f.pan.onPanResponderGrant(); f.pan.onPanResponderMove({}, { dx: -2000, dy: -2000 });
  f.pan.onPanResponderRelease(); assert.equal(f.point.x, 12); assert.equal(f.point.y, 112);
  f.press().onPress(); assert.equal(f.opened, 0);
  f.press().onPressIn(); f.press().onPress(); assert.equal(f.opened, 1); f.unmount();
});

test('keyboard, hidden state, and background hide the bubble and clean up idle timers', () => {
  const f = bubbleFixture(), y = f.point.y;
  f.showKeyboard(); assert.equal(f.shown, false); assert.equal(f.timerCount, 0);
  f.resize(390, 380); f.resize(390, 844); f.hideKeyboard(); assert.equal(f.point.y, y);
  f.state('background'); assert.equal(f.shown, false); assert.equal(f.timerCount, 0);
  f.state('active'); assert.equal(f.shown, true); assert.equal(f.opacity, 1);
  f.setVisible(false); assert.equal(f.shown, false); assert.equal(f.timerCount, 0); f.unmount();
});

test('fading followed by repeated drag releases and cancellation never mixes native and JS drivers', () => {
  const f = bubbleFixture();
  for (const dx of [-250, 300, -350, 200]) {
    f.idle(); assert.equal(f.opacity, 0.4); f.press().onPressIn();
    f.pan.onPanResponderGrant(); f.pan.onPanResponderMove({}, { dx, dy: -15 });
    assert.doesNotThrow(() => f.pan.onPanResponderRelease());
  }
  f.pan.onPanResponderGrant(); f.pan.onPanResponderMove({}, { dx: -100, dy: 50 });
  assert.doesNotThrow(() => f.pan.onPanResponderTerminate());
  assert.equal(f.opened, 0); f.unmount();
});

test('position stays on its selected edge across resizing and stays above navigation', () => {
  const f = bubbleFixture(); f.resize(844, 390); assert.equal(f.point.x + geometry.DARA_SIZE + 12, 844);
  assert.ok(f.point.y + geometry.DARA_SIZE < 390); f.resize(390, 844); assert.equal(f.point.x + geometry.DARA_SIZE + 12, 390); f.unmount();
});

test('authenticated screens share one support session across navigation and hide the head while open', async () => {
  const f = await providerFixture().settle(); assert.equal(f.bubble().visible, true);
  const key = f.modal().key; f.open(); assert.equal(f.modal().props.visible, true); assert.equal(f.bubble().visible, false);
  f.close(); assert.equal(f.bubble().visible, true);
  f.navigate('/students/applications'); await f.settle(); assert.equal(f.modal().key, key); assert.equal(f.bubble().visible, true);
  f.navigate('/online-interview-call'); await f.settle(); assert.equal(f.bubble().visible, false); assert.equal(f.modal().props.visible, false); f.unmount();
});

test('login, signup, consent and signed-out sessions never show the chathead', async () => {
  const f = await providerFixture('/auth/login').settle(); assert.equal(f.bubble().visible, false); assert.equal(f.modal(), undefined);
  f.navigate('/students/home'); await f.settle(); f.consent(false); await f.settle(); assert.equal(f.bubble().visible, false);
  f.storage.delete('userToken'); f.consent(true); await f.settle(); assert.equal(f.bubble().visible, false);
  f.open(); assert.equal(f.routes.at(-1), '/auth/login'); f.unmount();
});

test('switching accounts clears the support conversation and stale reads cannot reopen it after logout', async () => {
  const f = await providerFixture().settle(); const old = f.modal().key;
  f.storage.set('userToken', 'session-2'); f.storage.set('userData', '{"id":2}');
  f.navigate('/employer/dashboard'); await f.settle(); assert.notEqual(f.modal().key, old);
  let release; f.block(new Promise(resolve => { release = resolve; })); f.navigate('/settings');
  f.navigate('/auth/welcome'); release(); await f.settle(); assert.equal(f.bubble().visible, false); assert.equal(f.modal(), undefined); f.unmount();
});
