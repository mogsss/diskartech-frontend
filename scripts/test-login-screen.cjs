/* global __dirname */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function fixture() {
  const slots = [], calls = [], writes = [], routes = [], redirects = [], pushes = [];
  let cursor = 0, tree, prompts = 0;
  const jsx = (type, props) => ({ type, props });
  const api = { post: async () => { throw { response: { status: 401, data: { message: 'Incorrect password.' } } }; } };
  const react = {
    useState(initial) { const i = cursor++; if (!(i in slots)) slots[i] = initial; return [slots[i], value => { slots[i] = typeof value === 'function' ? value(slots[i]) : value; }]; },
    useRef(initial) { const i = cursor++; if (!(i in slots)) slots[i] = { current: initial }; return slots[i]; },
    useCallback: callback => callback, useEffect() {},
  };
  const dependencies = {
    react, 'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { Text: 'Text', View: 'View', Image: 'Image', TouchableOpacity: 'Button', ScrollView: 'Scroll', KeyboardAvoidingView: 'KeyboardView', ActivityIndicator: 'Spinner', Keyboard: { dismiss() {} }, Platform: { OS: 'android' }, StyleSheet: { create: s => s } },
    '@/components/ui/InputField': 'Field', '@/components/ui/DiskarTechWordmark': 'Wordmark', '@/components/ui/modals/NotificationModal': 'Notice',
    '@/constants/colors': { Colors: { primary: '#D32F2F' } },
    '@/hooks/useDarkMode': { useDarkMode: () => ({ isDark: false, colors: {} }) },
    '@expo/vector-icons': { MaterialIcons: 'Icon' },
    'expo-router': { router: { back() {}, push: route => routes.push(route) }, useLocalSearchParams: () => ({}) },
    'expo-status-bar': { StatusBar: 'StatusBar' },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 24, bottom: 16 }) },
    '@/api/axios': { post: (...args) => { calls.push(args); return api.post(...args); } },
    '@react-native-async-storage/async-storage': { getItem: async () => null, setItem: async (...args) => { writes.push(args); } },
    '@/utils/authNavigation': { redirectUserByRole: role => redirects.push(role) },
    '@/utils/notifications': { registerAndSyncPushToken: id => pushes.push(id) },
    '@/utils/googleAuth': { promptNativeGoogleSignIn: async () => { prompts++; return { email: 'google@example.test' }; } },
    '../../assets/images/google-g.png': { uri: 'fixture-google' },
  };
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../app/auth/login.tsx'), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(code, { exports, require(name) { assert.ok(name in dependencies, name); return dependencies[name]; }, setTimeout(callback) { callback(); } });
  function find(node, predicate) { if (!node || typeof node !== 'object') return; if (Array.isArray(node)) return node.map(n => find(n, predicate)).find(Boolean); return predicate(node) ? node : find(node.props?.children, predicate); }
  const app = {
    api, calls, writes, routes, redirects, pushes,
    render() { cursor = 0; tree = exports.default(); },
    field(label) { app.render(); return find(tree, n => n.type === 'Field' && n.props.label === label).props; },
    input(label, value) { app.field(label).onChangeText(value); },
    button(label) { app.render(); return find(tree, n => n.type === 'Button' && n.props.accessibilityLabel === label).props; },
    notice() { app.render(); return find(tree, n => n.type === 'Notice').props; },
    credentials() { app.input('Email address', ' user@example.test '); app.input('Password', 'existing-password'); },
    get prompts() { return prompts; },
  };
  return app;
}

test('login validates email and required password locally and preserves corrected inputs', async () => {
  const app = fixture(); await app.button('Log in').onPress();
  assert.match(app.field('Email address').error, /required/); assert.match(app.field('Password').error, /required/);
  app.input('Email address', 'invalid'); assert.match(app.field('Email address').error, /valid email/);
  await app.button('Log in').onPress(); assert.equal(app.calls.length, 0);
  app.credentials(); await app.button('Log in').onPress();
  assert.equal(app.calls.length, 1); assert.equal(app.calls[0][1].email, 'user@example.test');
  assert.equal(app.field('Email address').value, ' user@example.test ');
  assert.equal(app.field('Password').value, 'existing-password'); assert.match(app.field('Password').error, /Incorrect/);
  assert.equal(app.writes.length, 0);
});

test('rate limits keep entered credentials and show the existing retry message', async () => {
  const app = fixture(); app.credentials();
  app.api.post = async () => { throw { response: { status: 429, data: { retry_after: 90 } } }; };
  await app.button('Log in').onPress(); assert.equal(app.notice().visible, true);
  assert.equal(app.notice().title, 'Please wait before signing in'); assert.match(app.notice().message, /90 seconds/);
  assert.equal(app.field('Password').value, 'existing-password'); assert.equal(app.button('Log in').disabled, false);
});

test('duplicate login and Google taps share the in-flight guard; connection errors allow retry', async () => {
  const app = fixture(); app.credentials(); let rejectRequest;
  app.api.post = () => new Promise((_, reject) => { rejectRequest = reject; });
  const submit = app.button('Log in').onPress; const pending = submit(); await submit();
  await app.button('Continue with Google').onPress(); assert.equal(app.prompts, 0); assert.equal(app.calls.length, 1);
  rejectRequest(new Error('Offline')); await pending;
  assert.equal(app.notice().title, 'Connection Error'); assert.equal(app.field('Password').value, 'existing-password');
  assert.equal(app.button('Log in').disabled, false);
});

for (const role of ['student', 'employer', 'household']) test(`${role}: successful login retains remembered-session, storage and role routing behavior`, async () => {
  const app = fixture(); app.credentials(); app.button('Remember me').onPress();
  app.api.post = async () => ({ data: { status: 'success', token: 'fixture-token', user: { id: 21, role }, profile: { name: 'Fixture' } } });
  await app.button('Log in').onPress();
  assert.equal(app.calls[0][1].rememberme, true); assert.deepEqual(app.redirects, [role]);
  assert.equal(app.writes[0][0], 'userToken'); assert.deepEqual(app.pushes, [21]);
});

test('an unverified account still opens the email verification action', async () => {
  const app = fixture(); app.credentials();
  app.api.post = async () => { throw { response: { status: 403, data: { token: 'pending-token', user: { id: 21, role: 'student' } } } }; };
  await app.button('Log in').onPress(); assert.equal(app.notice().title, 'Email Not Verified');
  app.notice().onPrimaryPress(); assert.equal(app.routes[0].pathname, '/auth/verify-email');
});
