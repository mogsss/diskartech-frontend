// Run with: node --test scripts/test-home-bookmark-toast.cjs
/* global __dirname */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function find(node, predicate) {
  if (!node || typeof node !== 'object') return undefined;
  if (Array.isArray(node)) return node.map(child => find(child, predicate)).find(Boolean);
  return predicate(node) ? node : find(node.props?.children, predicate);
}

async function fixture({ initiallySaved = false, fail = false, gps = false, delayedProfile = null } = {}) {
  const hooks = [], focusEffects = [], toasts = [], nearbyReads = [];
  let locationRequests = 0; let origin = { revision: 0, coordinates: null };
  const job = { id: 7, title: 'Assistant', salary: 100, salary_type: 'hour' };
  let saved = initiallySaved, cursor = 0, tree, requests = 0;
  const jsx = (type, props) => ({ type, props });
  const dependencies = {
    react: { useState(initial) {
      const index = cursor++;
      hooks[index] ??= { value: initial };
      return [hooks[index].value, next => { hooks[index].value = typeof next === 'function' ? next(hooks[index].value) : next; }];
    }, useCallback: callback => callback },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': {
      ...Object.fromEntries(['View', 'Text', 'FlatList', 'ScrollView', 'TouchableOpacity', 'ActivityIndicator', 'RefreshControl'].map(name => [name, name])),
      BackHandler: { addEventListener: () => ({ remove() {} }) },
    },
    '@expo/vector-icons': { MaterialIcons: 'Icon' },
    'expo-linear-gradient': { LinearGradient: 'LinearGradient' },
    'expo-router': { router: { push() {} }, useFocusEffect: effect => focusEffects.push(effect) },
    '@react-native-async-storage/async-storage': { getItem: async () => null },
    '@/api/axios': {
      async get(url) {
        if (url === '/student/nearby-jobs') { nearbyReads.push({ method: 'GET' }); if (delayedProfile) return delayedProfile.promise; }
        if (url === '/student/applications') return { data: { status: 'success', applications: [] } };
        if (url === '/student/saved-jobs') return { data: { status: 'success', jobs: saved ? [job] : [] } };
        return { data: { status: 'success', jobs: [job], matched_jobs: [job], matched_by: 'fallback_math' } };
      },
      async post(url, body) {
        if (url === '/student/nearby-jobs') { nearbyReads.push({ method: 'POST', body }); return { data: { status: 'success', jobs: [{ ...job, id: 8 }] } }; }
        assert.equal(url, '/student/toggle-save-job'); assert.equal(body.job_id, '7'); requests++;
        if (fail) throw Error('Unavailable');
        saved = !saved;
        return { data: { status: 'success', message: saved ? 'Job saved successfully' : 'Job removed from saved items' } };
      },
    },
    '@/utils/media': { resolveMediaUrl: value => value },
    '@/utils/jobFeatured': { buildForYouJobs: matched => matched, isFeaturedJob: () => false, moveAppliedJobsLast: jobs => jobs },
    '@/utils/jobApplications': { getAppliedJobIds: () => new Set() },
    '@/utils/fuzzySearch': { matchJobWithQuery: () => ({ score: 1, matches: true }) },
    '@/hooks/useNearbyLocation': { useNearbyLocation: () => ({
      source: origin.coordinates ? 'phone' : 'profile', busy: false, message: 'Location source', needsSettings: false,
      getOrigin: () => origin, hasAttempted: () => !gps || locationRequests > 0,
      async requestPhoneLocation() { if (!gps) return false; locationRequests++; origin = { revision: origin.revision + 1, coordinates: { latitude: 14, longitude: 121 } }; return true; },
      useProfileLocation() { origin = { revision: origin.revision + 1, coordinates: null }; },
    }) },
    '@/hooks/useDarkMode': { useDarkMode: () => ({ colors: {}, isDark: true }) },
    '@/hooks/useToast': { useToast: () => ({ showToast: options => toasts.push(options) }) },
    '@/hooks/useUnreadNotifications': { useUnreadNotifications: () => ({ hasUnread: false }) },
    '@/components/student/HomeJobCard': 'HomeJobCard', '@/components/ui/SearchBar': 'SearchBar',
    '@/components/student/StudentTabBarSpacer': 'StudentTabBarSpacer',
    '@/components/student/StudentHeaderActions': 'StudentHeaderActions',
    '@/components/ui/SafeStatusBar': 'SafeStatusBar', '@/components/ui/modals/SideDrawerMenu': 'SideDrawerMenu',
  };
  dependencies['@/utils/applicationRefresh'] = { startApplicationRefresh: () => () => {} };
  const filename = path.join(__dirname, '..', 'app/students/(tabs)/home.tsx');
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText, { exports, setInterval: () => 0, clearInterval() {}, console: { error() {} }, require(name) {
    assert.ok(name in dependencies, `Unexpected dependency: ${name}`); return dependencies[name];
  } }, { filename });
  const render = () => { cursor = 0; tree = exports.default(); };
  const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); render(); };
  render(); focusEffects.splice(0).forEach(effect => effect()); await settle();
  const list = () => find(tree, node => node.type === 'FlatList');
  return {
    hasControl: label => Boolean(find(list().props.ListHeaderComponent, node => node.props?.accessibilityLabel === label)),
    refresh: () => list().props.refreshControl.props.onRefresh(),
    toasts, settle, nearbyReads, locationRequests: () => locationRequests, firstJobId: () => list().props.data[0]?.id, requests: () => requests,
    select(label) { find(list().props.ListHeaderComponent, node => node.props?.accessibilityLabel === label).props.onPress(); render(); },
    card() { return find(list().props.renderItem({ item: list().props.data[0] }), node => node.type === 'HomeJobCard'); },
    count: () => list().props.data.length,
  };
}

test('Home All jobs, Nearby and For you show success toasts for saving and removing jobs', async () => {
  for (const label of ['All jobs', 'Nearby', 'Recommended jobs']) {
    const app = await fixture(); app.select(label);
    await app.card().props.onBookmark(); await app.settle();
    assert.equal(app.toasts[0].type, 'success');
    assert.equal(app.toasts[0].title, 'Job saved');
    assert.equal(app.toasts[0].message, 'Job saved successfully');
    assert.equal(app.card().props.job.bookmarked, true);
    await app.card().props.onBookmark(); await app.settle();
    assert.equal(app.toasts[1].title, 'Job removed');
    assert.equal(app.card().props.job.bookmarked, false);
    assert.equal(app.requests(), 2);
  }
});

test('removing a job from the Saved tab shows a toast and removes it from the list', async () => {
  const app = await fixture({ initiallySaved: true }); app.select('Saved');
  await app.card().props.onBookmark(); await app.settle();
  assert.equal(app.toasts[0].title, 'Job removed');
  assert.equal(app.count(), 0);
});

test('a failed bookmark request shows an error toast without changing the saved state', async () => {
  const app = await fixture({ fail: true });
  await app.card().props.onBookmark(); await app.settle();
  assert.equal(app.toasts[0].type, 'error');
  assert.equal(app.toasts[0].title, 'Could not update saved jobs');
  assert.equal(app.card().props.job.bookmarked, false);
  assert.equal(app.count(), 1);
});


test('Nearby tab uses phone coordinates in a POST body after an explicit location request', async () => {
  const app = await fixture({ gps: true }); assert.equal(app.locationRequests(), 0);
  app.select('Nearby'); await app.settle();
  assert.equal(app.locationRequests(), 1);
  const phone = app.nearbyReads.find(read => read.method === 'POST');
  assert.equal(phone.body.latitude, 14); assert.equal(phone.body.longitude, 121); assert.equal(app.firstJobId(), 8);
});

test('a late saved-location response cannot replace the phone-location results', async () => {
  let resolve; const delayedProfile = { promise: new Promise(done => { resolve = done; }) };
  const app = await fixture({ gps: true, delayedProfile }); app.select('Nearby'); await app.settle();
  assert.equal(app.firstJobId(), 8);
  resolve({ data: { status: 'success', jobs: [{ id: 7, title: 'Old profile result' }] } }); await app.settle();
  assert.equal(app.firstJobId(), 8);
});


test('Nearby has no persistent location buttons and rechecks from tab taps or pull-to-refresh', async () => {
  const app = await fixture({ gps: true }); app.select('Nearby'); await app.settle();
  for (const label of ['Use current phone location', 'Use saved profile location', 'Open location permission settings']) assert.equal(app.hasControl(label), false);
  assert.equal(app.locationRequests(), 1);
  app.select('Nearby'); await app.settle(); assert.equal(app.locationRequests(), 2);
  await app.refresh(); await app.settle(); assert.equal(app.locationRequests(), 3);
});
