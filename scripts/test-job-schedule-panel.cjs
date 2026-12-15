/* global __dirname */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function load(relative, dependencies) {
  const filename = path.join(__dirname, '..', relative);
  const loaded = new Module(filename, module);
  loaded.require = name => { assert.ok(name in dependencies, `Unexpected dependency: ${name}`); return dependencies[name]; };
  loaded._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText, filename);
  return loaded.exports;
}

const base = load('constants/studentHomeTokens.ts', {});
const tokens = load('constants/jobDetailsTokens.ts', { './studentHomeTokens': base });
const jsx = (type, props) => ({ type, props });
function fixture(dark = false) {
  let reviewed = 0;
  const Panel = load('components/student/job-details/JobScheduleMatchPanel.tsx', {
    react: {}, 'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { View: 'View', Text: 'Text', TouchableOpacity: 'Button' },
    '@expo/vector-icons': { MaterialIcons: 'Icon' },
    '@/hooks/useDarkMode': { useDarkMode: () => ({ isDark: dark, colors: { text: dark ? '#F8FAFC' : '#0F172A', textSecondary: dark ? '#94A3B8' : '#64748B' } }) },
    '@/constants/studentHomeTokens': base, '@/constants/jobDetailsTokens': tokens,
  }).default;
  return { render: match => Panel({ match, onReview: () => { reviewed++; } }), get reviewed() { return reviewed; } };
}
function all(node, type) {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(child => all(child, type));
  return [...(node.type === type ? [node] : []), ...all(node.props?.children, type)];
}

test('full, partial and conflicting schedules have distinct semantic panels in both themes', () => {
  for (const dark of [false, true]) {
    const panel = fixture(dark);
    const backgrounds = new Set();
    for (const status of ['full', 'partial', 'conflict']) {
      const tree = panel.render({ status, percentage: status === 'full' ? 100 : status === 'partial' ? 60 : 0 });
      backgrounds.add(tree.props.style.backgroundColor);
      const title = all(tree, 'Text')[0].props.children.toLowerCase();
      assert.ok(title.includes(status === 'conflict' ? 'conflict' : status));
      const buttons = all(tree, 'Button');
      assert.equal(buttons.length, status === 'full' ? 0 : 1);
      if (buttons.length) buttons[0].props.onPress();
    }
    assert.equal(backgrounds.size, 3);
    assert.equal(panel.reviewed, 2);
  }
});

test('unknown or absent comparisons never claim a match or display a fabricated percentage', () => {
  const panel = fixture();
  const tree = panel.render({ status: 'unknown', percentage: 0 });
  assert.equal(all(tree, 'Text')[0].props.children, 'Schedule not compared');
  assert.equal(JSON.stringify(tree).includes('%'), false);
  assert.equal(panel.render(undefined), null);
});

test('missing, invalid and out-of-range percentages are omitted', () => {
  const panel = fixture();
  for (const percentage of [null, undefined, -1, 101, Infinity, NaN]) {
    assert.equal(JSON.stringify(panel.render({ status: 'partial', percentage })).includes('%'), false);
  }
  assert.ok(JSON.stringify(panel.render({ status: 'partial', percentage: 42 })).includes('42'));
});
