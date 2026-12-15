/* global __dirname */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const jsx = (type, props) => ({ type, props });

function fixture(platform, dark = false, options = {}) {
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
    '@react-native-async-storage/async-storage': options.storage || { getItem: async () => null },
    react, 'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { Modal: 'Modal', View: 'View', Text: 'Text', TextInput: 'Input', TouchableOpacity: 'Button', ScrollView: 'Scroll',
      ActivityIndicator: 'Spinner', KeyboardAvoidingView: 'KeyboardAvoider', Platform: { OS: platform },
      StyleSheet: { absoluteFillObject: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 } },
      BackHandler: { addEventListener: (_name, callback) => { back = callback; return { remove() { if (back === callback) back = undefined; } }; } },
      Keyboard: { dismiss() { dismissed++; }, addListener: (name, callback) => { keyboard[name] = callback; return { remove() {} }; } } },
    'react-native-safe-area-context': { SafeAreaProvider: 'SafeProvider', SafeAreaView: 'SafeArea', useSafeAreaInsets: () => ({ top: 44, bottom: 24, left: 0, right: 0 }) },
    '@expo/vector-icons': { MaterialIcons: 'Icon' }, '@/api/axios': options.api || { post() { assert.fail('Layout checks must not contact DARA'); } },
    '@/hooks/useDarkMode': { useDarkMode: () => ({ colors: { surface: dark ? '#1e293b' : '#fff', background: dark ? '#0f172a' : '#eee', text: '#111' }, isDark: dark }) },
    'react-native-markdown-display': 'Markdown',
  };
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../components/common/SupportAiModal.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, { exports, AbortController, require: name => { assert.ok(name in dependencies, name); return dependencies[name]; }, setTimeout() {} });
  function find(node, type, predicate = () => true) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.map(child => find(child, type, predicate)).find(Boolean);
    return node.type === type && predicate(node.props) ? node.props : find(node.props?.children, type, predicate);
  }
  const f = {
    render() { cursor = 0; tree = exports.default({ visible, onClose, sessionUserId: '1', applicationId: options.applicationId }); effects.splice(0).forEach(effect => effect()); return f; },
    content() { return JSON.stringify(tree); },
    unmount() { slots.forEach(slot => slot?.cleanup?.()); },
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

const tick = () => new Promise(setImmediate);
function conversation(applicationId) {
  let token = 'token-a'; const requests = [];
  const f = fixture('android', false, {
    applicationId,
    storage: { getItem: async () => token },
    api: {
      get: async () => ({ data: { user_id: '1', name: 'Ana', role: 'student', suggestions: ['Who am I?'] } }),
      post: (url, payload, config) => new Promise((resolve, reject) => requests.push({ url, payload, config, resolve, reject })),
    },
  });
  return Object.assign(f, {
    requests, switchAccount() { token = 'token-b'; },
    async settle() { await tick(); f.render(); },
    send(text) { f.node('Input').onChangeText(text); f.render(); return f.node('Input').onSubmitEditing(); },
  });
}

test('support passes the current application ID without trusting it as authorization', async () => {
  const f = conversation(101); await f.settle();
  const sending = f.send('When is this interview?'); await tick();
  assert.equal(f.requests[0].payload.context_application_id, 101);
  assert.doesNotMatch(f.content(), /Current screen: Application #/);
  f.requests[0].resolve({ data: { user_id: '1', reply: 'Saved schedule.', source: 'Authenticated records' } }); await sending;
});

test('support sends the current question once and keeps identity/source metadata out of the chat UI', async () => {
  const f = conversation(); await f.settle();
  assert.doesNotMatch(f.content(), /Ana|student|Authenticated account/);
  const sending = f.send('Who am I?'); await tick();
  assert.equal(f.requests.length, 1);
  const request = f.requests[0];
  assert.equal(request.payload.session_user_id, '1');
  assert.equal(request.payload.history.length, 0);
  assert.equal(request.config.headers.Authorization, 'Bearer token-a');
  request.resolve({ data: { user_id: '1', reply: 'Your account is Ana.', source: 'Authenticated account' } });
  await sending; f.render(); assert.match(f.content(), /Your account is Ana/); assert.doesNotMatch(f.content(), /Source:|Authenticated account/);
  const second = f.send('Verified na ba ako?'); await tick();
  assert.equal(f.requests[1].payload.history.filter(turn => turn.text === 'Who am I?').length, 1);
  assert.equal(f.requests[1].payload.history.some(turn => turn.text === 'Verified na ba ako?'), false);
  f.requests[1].resolve({ data: { user_id: '1', reply: 'verified', source: 'Authenticated profile' } }); await second;
});

test('reset aborts a pending request and a late response cannot restore the old chat', async () => {
  const f = conversation(); await f.settle();
  const sending = f.send('old question'); await tick();
  f.node('Button', props => props.accessibilityLabel === 'Restart Chat').onPress(); f.render();
  assert.equal(f.requests[0].config.signal.aborted, true);
  f.requests[0].resolve({ data: { user_id: '1', reply: 'OLD ACCOUNT FACT' } }); await sending; f.render();
  assert.doesNotMatch(f.content(), /OLD ACCOUNT FACT|old question/);
  assert.equal(f.node('Input').editable, true);
});

test('reopening after a session token refresh aborts old work and permits a new request', async () => {
  const f = conversation(); await f.settle();
  const oldSend = f.send('old question'); await tick();
  f.show(false); f.switchAccount(); f.show(true); await f.settle();
  assert.equal(f.requests[0].config.signal.aborted, true);
  f.requests[0].resolve({ data: { user_id: '1', reply: 'STALE FACT' } }); await oldSend;
  const newSend = f.send('new question'); await tick();
  assert.equal(f.requests.length, 2);
  f.requests[1].resolve({ data: { user_id: '1', reply: 'fresh reply' } }); await newSend; f.render();
  assert.match(f.content(), /fresh reply/); assert.doesNotMatch(f.content(), /STALE FACT/);
});

test('switching session during a request discards private replies and old messages', async () => {
  const f = conversation(); await f.settle();
  const sending = f.send('account question'); await tick(); f.switchAccount();
  f.requests[0].resolve({ data: { user_id: '1', reply: 'PRIVATE OLD ACCOUNT' } }); await sending; f.render();
  assert.doesNotMatch(f.content(), /PRIVATE OLD ACCOUNT|account question/);
  assert.match(f.content(), /Account changed/);
});

test('empty responses and errors show an honest failure; unmount aborts work', async () => {
  const f = conversation(); await f.settle();
  let sending = f.send('question'); await tick();
  f.requests[0].resolve({ data: { user_id: '1' } }); await sending; f.render();
  assert.match(f.content(), /Hindi ko ma-verify/);
  sending = f.send('retry'); await tick(); f.unmount();
  assert.equal(f.requests[1].config.signal.aborted, true);
  f.requests[1].resolve({ data: { user_id: '1', reply: 'late reply' } }); await sending; f.render();
  assert.doesNotMatch(f.content(), /late reply/);
});

test('dark support paints the full bottom edge and hardware Back is scoped to the open chat', () => {
  const f = fixture('android', true);
  assert.equal(f.node('View').style.backgroundColor, '#1e293b');
  assert.equal(f.node('View').style.bottom, 0);
  assert.equal(f.back(), true); assert.equal(f.closed, 1); assert.equal(f.dismissed, 1);
  f.show(false); assert.equal(f.node('View'), undefined); assert.equal(f.back(), undefined);
});
