/* global __dirname */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const jsx = (type, props) => ({ type, props });
const tick = () => new Promise(setImmediate);
function load(file, dependencies = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(code, { exports, console, require(name) { assert.ok(name in dependencies, name); return dependencies[name]; } });
  return exports;
}
const navigation = load('utils/sidebarNavigation.ts');
const consentKey = '@diskartech/startup-policy-consent';
const logout = load('utils/logoutStorage.ts', { '@/utils/startupConsent': { STARTUP_CONSENT_KEY: consentKey } });

function fixture(role = 'student', options = {}) {
  const state = [], effects = [], animations = []; let cursor = 0, visible = true, tree, closed = 0, toggled = 0;
  const pushed = [], replaced = [], notices = [];
  const storage = new Map([['userToken', 'fixture-token'], ['userData', 'fixture-user'], [consentKey, 'accepted']]);
  const react = {
    useState(initial) { const i = cursor++; if (!(i in state)) state[i] = initial; return [state[i], next => { state[i] = typeof next === 'function' ? next(state[i]) : next; }]; },
    useRef(initial) { const i = cursor++; if (!(i in state)) state[i] = { current: initial }; return state[i]; },
    useEffect(callback, deps) {
      const i = cursor++, previous = state[i];
      if (!previous || deps.some((value, n) => value !== previous.deps[n])) {
        const next = { deps, cleanup: previous?.cleanup }; state[i] = next;
        effects.push(() => { previous?.cleanup?.(); next.cleanup = callback(); });
      }
    },
  };
  class Value {
    constructor(value) { this.value = value; }
    addListener(listener) { this.listener = listener; return 'listener'; }
    removeListener() {}
    setValue(value) { this.value = value; this.listener?.({ value }); }
    interpolate(input) { return input; }
    stopAnimation(callback) { if (this.animation && !this.animation.done) { this.animation.done = true; this.animation.callback?.({ finished: false }); } callback?.(this.value); }
  }
  const native = {
    Modal: 'Modal', View: 'View', Text: 'Text', TouchableOpacity: 'Button', Pressable: 'Backdrop', ScrollView: 'Scroll', Switch: 'Switch', Image: 'Image',
    Platform: { OS: 'android' }, StatusBar: { currentHeight: 24 }, useWindowDimensions: () => ({ width: 375, height: 844 }),
    StyleSheet: { absoluteFill: { position: 'absolute', inset: 0 }, create: value => value },
    AccessibilityInfo: { isReduceMotionEnabled: async () => !!options.reducedMotion, addEventListener: () => ({ remove() {} }) },
    Easing: { cubic() {}, in: value => value, out: value => value },
    PanResponder: { create: handlers => ({ panHandlers: handlers }) },
    Animated: { Value, View: 'AnimatedView', timing: (value, config) => ({ start(callback) {
      const animation = { value, config, callback, done: false }; value.animation = animation;
      animations.push(animation);
      if (config.duration === 0) { animation.done = true; value.value = config.toValue; callback?.({ finished: true }); }
    } }) },
  };
  native.Animated.spring = native.Animated.timing;
  const component = load('components/ui/modals/SideDrawerMenu.tsx', {
    react, 'react/jsx-runtime': { jsx, jsxs: jsx }, 'react-native': native,
    '@expo/vector-icons': { MaterialIcons: 'Icon' },
    'expo-router': { usePathname: () => options.pathname || (role === 'student' ? '/students/home' : '/employer/dashboard'), useRouter: () => ({ push: route => pushed.push(route), replace: route => replaced.push(route) }) },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 44, bottom: 24 }) },
    '@react-native-async-storage/async-storage': { getAllKeys: async () => [...storage.keys()], multiRemove: async keys => keys.forEach(key => storage.delete(key)) },
    '@/components/ui/Avatar': 'Avatar', '@/components/ui/modals/NotificationModal': 'Confirmation',
    '@/hooks/useDarkMode': { useDarkMode: () => ({ isDark: false, colors: { surface: '#fff', text: '#111', border: '#ddd' }, toggleDarkMode: async () => { toggled++; } }) },
    '@/hooks/useToast': { useToast: () => ({ showToast: value => notices.push(value) }) },
    '@/constants/colors': { Colors: { primary: '#D32F2F' } }, '@/utils/logoutStorage': logout,
    '@/utils/sidebarNavigation': navigation, '../../../assets/images/diskartech-watermark.png': { uri: 'fixture-logo' },
  }).default;
  function nodes(node) {
    if (!node || typeof node !== 'object') return [];
    if (Array.isArray(node)) return node.flatMap(nodes);
    return [node, ...nodes(node.props?.children)];
  }
  const f = {
    pushed, replaced, storage, notices,
    render() { cursor = 0; tree = component({ visible, onClose: () => { closed++; visible = false; }, user: { name: 'Fixture Student', role, isVerified: options.verified }, onLogout: options.onLogout }); effects.splice(0).forEach(effect => effect()); return f; },
    node(type, label) { return nodes(tree).find(node => node.type === type && (!label || node.props.accessibilityLabel === label || node.props.testID === label)); },
    press(label) { const node = f.node('Button', label); assert.ok(node, label); node.props.onPress(); return f.render(); },
    finish() { animations.splice(0).forEach(animation => { if (!animation.done) { animation.done = true; animation.value.setValue(animation.config.toValue); animation.callback?.({ finished: true }); } }); return f.render(); },
    async settle() { await tick(); return f.render(); },
    setVisible(value) { visible = value; return f.render(); },
    get closed() { return closed; }, get toggled() { return toggled; }, get tree() { return tree; },
  };
  return f.render().finish();
}

test('role menus keep student and hirer routes separate and canonicalize employer aliases', () => {
  const student = navigation.sidebarNavigation('student');
  assert.equal(student.profileRoute, '/students/(tabs)/profile');
  assert.equal(student.sections.flatMap(section => section.items).some(item => item.route.startsWith('/employer/')), false);
  for (const role of ['business', 'employer', 'household']) {
    const model = navigation.sidebarNavigation(role);
    assert.equal(model.sections.flatMap(section => section.items).some(item => item.route.startsWith('/students/')), false);
    assert.ok(model.sections[0].items.find(item => item.key === 'post').route.endsWith(role === 'household' ? 'type=household' : 'type=business'));
  }
  assert.equal(navigation.sidebarNavigation('unknown').profileRoute, undefined);
});

test('active navigation ignores route groups, query strings and trailing slashes', () => {
  assert.equal(navigation.normalizeSidebarRoute('/employer/(tabs)/profile/?type=household#top'), '/employer/profile');
  const f = fixture('household', { pathname: '/employer/jobs' });
  assert.equal(f.node('Button', 'My jobs').props.accessibilityState.selected, true);
  assert.equal(f.node('Button', 'Dashboard').props.accessibilityState.selected, false);
});

test('navigation runs once after closing; selecting the current page only closes the drawer', () => {
  const f = fixture(); f.press('My applications'); f.press('My applications');
  assert.equal(f.pushed.length, 0);
  f.finish(); assert.deepEqual(f.pushed, ['/students/(tabs)/applications']); assert.equal(f.closed, 1);
  const current = fixture(); current.press('Home').finish(); assert.equal(current.pushed.length, 0); assert.equal(current.closed, 1);
});

test('theme control changes the theme without navigating or closing', async () => {
  const f = fixture(); f.node('Switch', 'Dark mode').props.onValueChange(); await tick();
  assert.equal(f.toggled, 1); assert.equal(f.closed, 0); assert.deepEqual(f.pushed, []);
});

test('logout cancellation preserves the account; confirmation clears account data but preserves consent', async () => {
  const f = fixture(); f.press('Log out');
  assert.equal(f.node('Confirmation').props.visible, true);
  f.node('Confirmation').props.onSecondaryPress(); f.render();
  assert.equal(f.storage.has('userToken'), true); assert.equal(f.replaced.length, 0);
  f.press('Log out'); f.node('Confirmation').props.onPrimaryPress(); f.finish(); await tick();
  assert.equal(f.storage.has('userToken'), false); assert.equal(f.storage.has(consentKey), true);
  assert.deepEqual(f.replaced, ['/auth/welcome']); assert.equal(f.notices.length, 1);
});

test('a caller-provided logout handler remains responsible for its session flow', async () => {
  let logoutCalls = 0;
  const f = fixture('household', { onLogout: async () => { logoutCalls++; } });
  f.press('Log out'); f.node('Confirmation').props.onPrimaryPress(); f.finish(); await tick();
  assert.equal(logoutCalls, 1); assert.equal(f.storage.has('userToken'), true); assert.equal(f.replaced.length, 0);
});

test('an interrupted close cannot hide a newly reopened drawer; reduced motion closes immediately', async () => {
  const f = fixture(); f.press('My applications'); f.setVisible(false); f.setVisible(true).finish();
  assert.ok(f.node('Modal')); assert.equal(f.pushed.length, 0);
  const reduced = fixture('student', { reducedMotion: true }); await reduced.settle();
  reduced.press('My applications'); assert.equal(reduced.pushed.length, 1); assert.equal(reduced.closed, 1);
});

test('horizontal swipes dismiss by distance or velocity; short drags return and vertical scroll stays free', () => {
  for (const gesture of [{ dx: -180, dy: 2, vx: -0.1 }, { dx: -25, dy: 2, vx: -0.8 }]) {
    const f = fixture(); const panel = f.node('AnimatedView', 'sidebar-panel').props;
    assert.equal(panel.onMoveShouldSetPanResponder(null, gesture), true);
    panel.onPanResponderGrant(); panel.onPanResponderMove(null, gesture); panel.onPanResponderRelease(null, gesture);
    f.finish(); assert.equal(f.closed, 1); assert.equal(f.pushed.length, 0);
  }
  const f = fixture(); const panel = f.node('AnimatedView', 'sidebar-panel').props;
  assert.equal(panel.onMoveShouldSetPanResponder(null, { dx: 5, dy: -80 }), false);
  panel.onPanResponderGrant();
  panel.onPanResponderMove(null, { dx: -25 });
  panel.onPanResponderRelease(null, { dx: -25, vx: -0.1 });
  f.finish(); assert.equal(f.closed, 0); assert.ok(f.node('Modal'));
  assert.equal(f.node('Button', 'Close navigation menu'), undefined);
});
