/* global __dirname */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const tick = () => new Promise(setImmediate);
function fixture() {
  let uid = '7', pathname = '/students/home', cursor = 0, foreground, root, holdToken;
  const slots = [], pending = [], subscriptions = [], removals = [];
  const deps = {
    '@/utils/applicationRealtime': { reconcileRealtimeSession: async () => {} },
    '@/components/common/StartupConsentGate': { useStartupConsent: () => true },
    '@/utils/chat': { getLoggedInUserId: async () => uid },
    '@/utils/notifications': {
      registerForPushNotificationsAsync() {},
      registerAndSyncPushToken: async () => { if (holdToken) await holdToken; },
      subscribeToAppNotifications: id => { subscriptions.push(id); return () => removals.push(id); },
      subscribeToIncomingChatNotifications: id => { subscriptions.push(id); return () => removals.push(id); },
    },
    'expo-notifications': { addNotificationResponseReceivedListener: () => ({ remove() {} }) },
    'expo-router': { router: { push() {} }, usePathname: () => pathname },
    'react-native': { AppState: { addEventListener: (_name, callback) => { foreground = callback; return { remove() { foreground = null; } }; } } },
    react: {
      useRef: value => slots[cursor++] ??= { current: value },
      useEffect(callback, dependencies) {
        const id = cursor++;
        if (!slots[id] || dependencies.some((value, index) => !Object.is(value, slots[id].dependencies[index]))) {
          pending.push(() => { slots[id]?.cleanup?.(); slots[id] = { dependencies, cleanup: callback() }; });
        }
      },
    },
  };
  const filename = path.join(__dirname, '../components/common/AppNotificationListeners.tsx');
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
    { exports, require(name) { assert.ok(name in deps, name); return deps[name]; }, setInterval() { assert.fail('Session synchronization must not poll'); } });
  root = exports.default;
  const render = () => { cursor = 0; root(); pending.splice(0).forEach(callback => callback()); };
  render();
  return { subscriptions, removals, navigate(value) { pathname = value; render(); }, switchUser(value) { uid = value; },
    foreground: () => foreground('active'), hold(value) { holdToken = value; }, stop() { slots.forEach(slot => slot.cleanup?.()); } };
}

test('navigation and foreground reconcile sessions without recreating unchanged listeners or polling', async () => {
  const app = fixture(); await tick(); assert.deepEqual(app.subscriptions, ['7', '7']);
  app.navigate('/students/applications'); app.foreground(); await tick();
  assert.deepEqual(app.subscriptions, ['7', '7']);
  app.switchUser('8'); app.navigate('/employer/jobs'); await tick();
  assert.deepEqual(app.removals, ['7', '7']); assert.deepEqual(app.subscriptions, ['7', '7', '8', '8']);
  app.switchUser(null); app.navigate('/auth/login'); await tick();
  assert.deepEqual(app.removals, ['7', '7', '8', '8']); app.stop();
});

test('account changes during token synchronization never attach listeners for the old account', async () => {
  const app = fixture(); await tick();
  let release; app.hold(new Promise(resolve => { release = resolve; }));
  app.switchUser('8'); app.navigate('/auth/login'); await tick();
  app.switchUser('9'); app.navigate('/students/home'); release(); await tick(); await tick();
  assert.deepEqual(app.subscriptions, ['7', '7', '9', '9']); app.stop();
});

test('unmount during token synchronization cannot leave active notification listeners', async () => {
  const app = fixture(); await tick(); let release;
  app.hold(new Promise(resolve => { release = resolve; })); app.switchUser('8'); app.navigate('/auth/login'); await tick();
  app.stop(); release(); await tick(); assert.deepEqual(app.subscriptions, ['7', '7']);
});
