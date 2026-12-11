/* global __dirname */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const jsx = (type, props) => ({ type, props });

function fixture(platform, dark = false) {
  const slots = [], effects = [], keyboard = {}; let cursor = 0, tree, closed = 0, dismissed = 0, visible = true, back;
  const onClose = () => { closed++; };
  const react = {
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], next => { slots[i] = typeof next === 'function' ? next(slots[i]) : next; }]; },
    useRef(initial) { const i = cursor++; if (!(i in slots)) slots[i] = { current: initial }; return slots[i]; },
    useEffect(callback, deps) {
      const i = cursor++, previous = slots[i];
      if (!previous || deps.some((item, n) => item !== previous.deps[n])) {
        const next = { deps, cleanup: previous?.cleanup }; slots[i] = next;
        effects.push(() => { previous?.cleanup?.(); next.cleanup = callback(); });
      }
    },
  };
  const dependencies = {
    react, 'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { Modal: 'Modal', View: 'View', Text: 'Text', TextInput: 'Input', TouchableOpacity: 'Button', ScrollView: 'Scroll',
      ActivityIndicator: 'Spinner', KeyboardAvoidingView: 'KeyboardAvoider', Platform: { OS: platform },
      StyleSheet: { absoluteFillObject: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 } },
      BackHandler: { addEventListener: (_name, callback) => { back = callback; return { remove() { if (back === callback) back = undefined; } }; } },
      Keyboard: { dismiss() { dismissed++; }, addListener: (name, callback) => { keyboard[name] = callback; return { remove() {} }; } } },
    'react-native-safe-area-context': { SafeAreaProvider: 'SafeProvider', SafeAreaView: 'SafeArea', useSafeAreaInsets: () => ({ top: 44, bottom: 24, left: 0, right: 0 }) },
    '@expo/vector-icons': { MaterialIcons: 'Icon' }, '@/api/axios': { post() { assert.fail('Layout checks must not contact DARA'); } },
    '@/hooks/useDarkMode': { useDarkMode: () => ({ colors: { surface: dark ? '#1e293b' : '#fff', background: dark ? '#0f172a' : '#eee', text: '#111' }, isDark: dark }) },
    'react-native-markdown-display': 'Markdown',
  };
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../components/common/SupportAiModal.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, { exports, require: name => { assert.ok(name in dependencies, name); return dependencies[name]; }, setTimeout() {} });
  function find(node, type, predicate = () => true) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.map(child => find(child, type, predicate)).find(Boolean);
    return node.type === type && predicate(node.props) ? node.props : find(node.props?.children, type, predicate);
  }
  const f = {
    render() { cursor = 0; tree = exports.default({ visible, onClose }); effects.splice(0).forEach(effect => effect()); return f; },
    node(type, predicate) { return find(tree, type, predicate); },
    keyboard(show) { keyboard[platform === 'ios' ? show ? 'keyboardWillShow' : 'keyboardWillHide' : show ? 'keyboardDidShow' : 'keyboardDidHide']({ endCoordinates: { height: 320 } }); return f.render(); },
    show(value) { visible = value; return f.render(); }, back() { return back?.(); },
    get closed() { return closed; }, get dismissed() { return dismissed; },
  };
  return f.render();
}

for (const platform of ['android', 'ios']) test(`${platform}: full-screen support keeps the composer above the keyboard without double insets`, () => {
  const f = fixture(platform);
  assert.equal(f.node('Modal'), undefined, 'support shares the app window instead of a separate native dialog');
  assert.equal(f.node('View').style.top, 0); assert.equal(f.node('View').style.bottom, 0);
  assert.equal(f.node('View').style.height, undefined);
  assert.equal(f.node('View').style.borderTopLeftRadius, undefined);
  assert.equal(f.node('KeyboardAvoider'), undefined, 'use the working chat screen strategy without another keyboard adjustment');
  assert.equal(f.node('View').style.paddingBottom, 0);
  assert.equal(f.node('SafeArea').edges.includes('bottom'), false);
  assert.equal(f.node('View', props => props.testID === 'dara-message-composer').style.paddingBottom, 24, 'apply the bottom inset only at the composer');
  f.keyboard(true);
  assert.equal(f.node('SafeArea').edges.includes('bottom'), false);
  assert.equal(f.node('View').style.paddingBottom, 320 + (platform === 'android' ? 14 : 4));
  assert.equal(f.node('View', props => props.testID === 'dara-message-composer').style.paddingBottom, 12);
  assert.equal(f.node('View').style.bottom, 0, 'the overlay continues covering the available viewport');
  f.keyboard(false);
  assert.equal(f.node('View').style.paddingBottom, 0, 'no stale keyboard gap after dismissal');
  assert.equal(f.node('View', props => props.testID === 'dara-message-composer').style.paddingBottom, 24);
  f.node('Button', props => props.accessibilityLabel === 'Close DARA chat').onPress();
  assert.equal(f.closed, 1); assert.equal(f.dismissed, 1);
});

test('dark support paints the full bottom edge and hardware Back is scoped to the open chat', () => {
  const f = fixture('android', true);
  assert.equal(f.node('View').style.backgroundColor, '#1e293b');
  assert.equal(f.node('View').style.bottom, 0);
  assert.equal(f.back(), true); assert.equal(f.closed, 1); assert.equal(f.dismissed, 1);
  f.show(false); assert.equal(f.node('View'), undefined); assert.equal(f.back(), undefined);
});
