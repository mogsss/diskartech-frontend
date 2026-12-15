const { test } = require('node:test');
const assert = require('node:assert/strict');
const configure = require('../app.config');
const { devOptions, serverPort, existingServer } = require('./start-dev.cjs');
const { EventEmitter } = require('node:events');
const runtime = 'a'.repeat(40);

function environment(values, run) {
  const previous = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]));
  try {
    for (const [key, value] of Object.entries(values)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
    run();
  } finally {
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
}

test('local runtime override preserves the rest of app configuration', () => environment({ DISKARTECH_LOCAL_RUNTIME_VERSION: runtime, EAS_BUILD: undefined, EAS_BUILD_PROFILE: undefined }, () => {
  const config = { runtimeVersion: { policy: 'fingerprint' }, plugins: ['expo-router'] };
  const result = configure({ config });
  assert.equal(result.runtimeVersion, runtime);
  assert.equal(result.plugins, config.plugins);
  assert.deepEqual(config.runtimeVersion, { policy: 'fingerprint' });
}));

test('cloud build profiles retain fingerprint policy and invalid local overrides fail', () => {
  const config = { runtimeVersion: { policy: 'fingerprint' } };
  for (const profile of ['development', 'preview', 'production']) environment({ DISKARTECH_LOCAL_RUNTIME_VERSION: runtime, EAS_BUILD_PROFILE: profile }, () => assert.equal(configure({ config }), config));
  environment({ DISKARTECH_LOCAL_RUNTIME_VERSION: undefined, EAS_BUILD: undefined, EAS_BUILD_PROFILE: undefined }, () => assert.equal(configure({ config }), config));
  environment({ DISKARTECH_LOCAL_RUNTIME_VERSION: 'invalid', EAS_BUILD: undefined, EAS_BUILD_PROFILE: undefined }, () => assert.throws(() => configure({ config }), /Invalid local/));
});

const wifi = { 'Ethernet 2': [{ family: 'IPv4', address: '192.168.56.1' }], 'Wi-Fi': [{ family: 'IPv4', address: '192.168.100.110', internal: false }] };
test('switching Wi-Fi replaces the old advertised address without changing the caller environment', () => {
  const inherited = { REACT_NATIVE_PACKAGER_HOSTNAME: '192.168.254.156' };
  const options = devOptions([], wifi, runtime, inherited);
  assert.equal(options.environment.REACT_NATIVE_PACKAGER_HOSTNAME, '192.168.100.110');
  assert.equal(inherited.REACT_NATIVE_PACKAGER_HOSTNAME, '192.168.254.156');
  assert.equal(options.environment.DISKARTECH_LOCAL_RUNTIME_VERSION, runtime);
  assert.ok(options.args.includes('--lan'));
});

test('explicit tunnel, localhost and offline modes do not conflict with a default LAN flag', () => {
  for (const args of [['--tunnel'], ['--localhost'], ['--host', 'tunnel'], ['--host=localhost']]) {
    const options = devOptions(args, wifi, runtime, { REACT_NATIVE_PACKAGER_HOSTNAME: 'old' });
    assert.equal(options.environment.REACT_NATIVE_PACKAGER_HOSTNAME, undefined);
    assert.equal(options.args.includes('--lan'), false);
  }
  assert.equal(devOptions(['--offline'], wifi, runtime, {}).args.includes('--lan'), false);
});

test('custom port arguments select the same port for startup preparation', () => {
  assert.equal(serverPort([]), 8081);
  assert.equal(serverPort(['--port', '8087']), 8087);
  assert.equal(serverPort(['--port=8088']), 8088);
});

function probeResponse(body, code) {
  return (_options, onResponse) => {
    const request = new EventEmitter();
    request.setTimeout = () => request;
    queueMicrotask(() => {
      if (code) return request.emit('error', Object.assign(Error('Probe failed'), { code }));
      const response = new EventEmitter();
      response.setEncoding = () => {};
      onResponse(response);
      response.emit('data', body);
      response.emit('end');
    });
    return request;
  };
}
test('duplicate startup recognizes Expo without starting another server', async () => {
  assert.equal(await existingServer(8081, probeResponse('packager-status:running')), 'expo');
  assert.equal(await existingServer(8081, probeResponse('another service')), 'other');
  assert.equal(await existingServer(8081, probeResponse('', 'ECONNREFUSED')), 'free');
});
