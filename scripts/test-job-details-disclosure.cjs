// Run with: node --test scripts/test-job-details-disclosure.cjs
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

function fixture() {
  let cursor = 0;
  const state = [];
  const jsx = (type, props) => ({ type, props });
  const homeTokens = load('constants/studentHomeTokens.ts', {});
  const detailTokens = load('constants/jobDetailsTokens.ts', { './studentHomeTokens': homeTokens });
  const { DetailDisclosure } = load('components/student/job-details/DetailDisclosure.tsx', {
    react: { useState(initial) {
      const i = cursor++;
      state[i] ??= initial;
      return [state[i], next => { state[i] = next; }];
    } },
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': { Text: 'Text', View: 'View', TouchableOpacity: 'Button' },
    '@expo/vector-icons': { MaterialIcons: 'Icon' },
    'react-native-reanimated': {
      __esModule: true, default: { View: 'AnimatedView' },
      useAnimatedStyle: callback => callback(),
      // On native, withTiming returns an animation object, not a numeric angle.
      withTiming: (value, config) => ({ value, config }),
      Easing: { bezier: (...values) => values }, ReduceMotion: { System: 'system' },
    },
    '@/hooks/useDarkMode': { useDarkMode: () => ({ colors: { primary: '#DC2626' } }) },
    '@/constants/studentHomeTokens': homeTokens,
    '@/constants/jobDetailsTokens': detailTokens,
  });
  return (forceOpen = false) => {
    cursor = 0;
    const tree = DetailDisclosure({ enabled: true, preview: 'Preview', children: 'Full details', forceOpen });
    const toggle = tree.props.children[1];
    return { content: tree.props.children[0], button: toggle ? toggle.type(toggle.props) : null };
  };
}

test('native chevron passes the animation object to rotate without stringifying it', () => {
  const render = fixture();
  for (const expanded of [false, true]) {
    const { button } = render();
    const rotation = button.props.children[1].props.style.transform[0].rotate;
    assert.equal(typeof rotation, 'object', 'A stringified animation produces [object Object]deg and crashes Android');
    assert.equal(rotation.value, expanded ? '180deg' : '0deg');
    assert.equal(rotation.config.reduceMotion, 'system');
    assert.equal(button.props['aria-expanded'], expanded);
    button.props.onPress();
  }
});

test('schedule review forces full details visible without a collapse action', () => {
  const render = fixture();
  assert.equal(render().content, 'Preview');
  const review = render(true);
  assert.equal(review.content, 'Full details');
  assert.equal(review.button, null);
});
