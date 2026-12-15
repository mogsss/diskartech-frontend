// Run with: node --test scripts/test-job-directions.cjs
/* global __dirname */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const exportsForTest = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, '../utils/jobDirections.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, { exports: exportsForTest });
const { getJobDirectionsUrl } = exportsForTest;
const destination = (job, address = 'Pinamalayan') => new URL(getJobDirectionsUrl(job, address)).searchParams.get('destination');

test('workplace coordinates take priority over the employer address', () => {
  assert.equal(destination({ latitude: '13.03', longitude: '121.48', employer: { latitude: 14, longitude: 122 } }), '13.03,121.48');
});
test('coordinate pairs are not mixed across job and employer', () => {
  assert.equal(destination({ latitude: 13, employer: { longitude: 121 } }, 'Cafe & Bakery, Poblacion'), 'Cafe & Bakery, Poblacion');
  assert.equal(destination({ household: { latitude: 13, longitude: 121 } }), '13,121');
});
test('invalid coordinates fall back to the real address', () => {
  for (const coordinates of [{ latitude: null, longitude: null }, { latitude: '', longitude: '' }, { latitude: 100, longitude: 181 }, { latitude: 0, longitude: 0 }]) {
    assert.equal(destination(coordinates, 'Poblacion, Pinamalayan'), 'Poblacion, Pinamalayan');
  }
});
test('missing workplace data never opens a made-up destination', () => {
  for (const address of ['', 'Location upon request', 'Not specified', 'Location provided upon hiring']) assert.equal(getJobDirectionsUrl({}, address), null);
});
