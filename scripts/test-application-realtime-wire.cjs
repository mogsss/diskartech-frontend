/* global __dirname */
// Real local API + Reverb integration; uses a disposable SQLite fixture and closes both servers.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const WebSocket = require('ws');
const net = require('node:net');
const mobile = process.argv.includes('--mobile');
const backend = path.resolve(process.env.TRIAL_BACKEND || path.join(__dirname, mobile ? '../../diskartech-backend' : '../../backend-websocket-trial'));
const scratchRoot = path.join(backend, 'storage/framework/testing');
fs.mkdirSync(scratchRoot, { recursive: true });
const scratch = fs.mkdtempSync(path.join(scratchRoot, 'realtime-trial-'));
const database = path.join(scratch, 'realtime-trial.sqlite');
fs.writeFileSync(database, '');
const apiPort = Number(process.env.TRIAL_API_PORT || 18092);
const wsPort = Number(process.env.TRIAL_WS_PORT || 18093);
const proxyPort = Number(process.env.TRIAL_PROXY_PORT || 18094);
const origin = `http://127.0.0.1:${proxyPort}`;
const env = { ...process.env, APP_ENV: 'testing', APP_KEY: `base64:${randomBytes(32).toString('base64')}`,
  APP_DEBUG: 'false', APP_URL: origin, DB_CONNECTION: 'sqlite', DB_DATABASE: database, DB_URL: '',
  SESSION_DRIVER: 'database', SESSION_SECURE_COOKIE: 'false', SESSION_DOMAIN: '', ADMIN_DOMAIN: '', CACHE_STORE: 'database', QUEUE_CONNECTION: 'sync', BCRYPT_ROUNDS: '4',
  APPLICATION_REALTIME_ENABLED: 'true', BROADCAST_CONNECTION: 'reverb',
  REVERB_APP_ID: 'local-trial', REVERB_APP_KEY: 'local-trial-key', REVERB_APP_SECRET: randomBytes(24).toString('hex'),
  REVERB_HOST: '127.0.0.1', REVERB_PORT: String(wsPort), REVERB_SCHEME: 'http', REVERB_ALLOWED_ORIGINS: 'localhost,127.0.0.1' };
const servers = [], sockets = [];
const adminCookies = new Map();
let adminCsrf = '';
async function adminRequest(route, body, method = 'GET') {
  const response = await fetch(origin + route, { method, redirect: 'manual', headers: {
    Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': adminCsrf,
    Cookie: [...adminCookies].map(([key, value]) => `${key}=${value}`).join('; '),
  }, body: body === undefined ? undefined : JSON.stringify(body) });
  for (const cookie of response.headers.getSetCookie()) {
    const pair = cookie.split(';')[0], index = pair.indexOf('=');
    adminCookies.set(pair.slice(0, index), pair.slice(index + 1));
  }
  return response;
}
let logs = '';
function server(args, executable = 'php') {
  const child = spawn(executable, args, { cwd: backend, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  servers.push(child);
  child.stdout.on('data', chunk => { logs += chunk; }); child.stderr.on('data', chunk => { logs += chunk; });
  return child;
}
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
function listening(port) {
  return new Promise(resolve => {
    const socket = net.connect({ port, host: '127.0.0.1' });
    socket.on('connect', () => { socket.destroy(); resolve(true); });
    socket.on('error', () => { socket.destroy(); resolve(false); });
    socket.setTimeout(500, () => { socket.destroy(); resolve(false); });
  });
}
async function until(predicate, label) {
  for (let i = 0; i < 100; i++) { if (await predicate()) return; await sleep(100); }
  throw new Error(`Timed out: ${label}`);
}
function message(socket, name) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off('message', handle); reject(new Error(`Missing ${name}`)); }, 10000);
    function handle(raw) { const data = JSON.parse(raw); if (data.event === name) { clearTimeout(timer); socket.off('message', handle); resolve(typeof data.data === 'string' ? JSON.parse(data.data) : data.data); } }
    socket.on('message', handle);
  });
}
async function request(tokens, id, route, body, method = 'POST') {
  return fetch(origin + '/api' + route, { method, headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${tokens[id]}` }, body: body === undefined ? undefined : JSON.stringify(body) });
}
// Exercise the shipped React Native bundle, including its actual CommonJS export shape.
async function testMobileClient(tokens) {
  const vm = require('node:vm');
  const ts = require('typescript');
  const bundle = { exports: {} };
  vm.runInNewContext(fs.readFileSync(require.resolve('pusher-js/dist/react-native/pusher'), 'utf8'), {
    module: bundle, setTimeout, clearTimeout, setInterval, clearInterval, console,
    WebSocket: class extends WebSocket {
      constructor(url) { super(url, { origin }); }
    },
    require(name) {
      assert.equal(name, '@react-native-community/netinfo');
      return { fetch: async () => ({ type: 'wifi' }), addEventListener() {} };
    },
  });
  async function api(route, body) {
    const response = await request(tokens, 2, route, body, body ? 'POST' : 'GET');
    assert.equal(response.status, 200, route);
    return { data: await response.json() };
  }
  const deps = {
    'pusher-js/react-native': bundle.exports,
    '@/api/axios': { get: route => api(route), post: api },
    '@react-native-async-storage/async-storage': {
      multiGet: async () => [['userToken', tokens[2]], ['userData', JSON.stringify({ id: 2, role: 'student' })]],
    },
  };
  const source = fs.readFileSync(path.join(__dirname, '../utils/applicationRealtime.ts'), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true,
  } }).outputText;
  const client = {};
  vm.runInNewContext(code, { exports: client, require: name => deps[name], process: { env: {} }, setTimeout, clearTimeout });
  const events = [];
  let ready = false;
  const stop = client.subscribeResourceChanges(change => events.push(change.topic), value => { ready = value; });
  try {
    await until(() => ready, 'React Native private subscriptions');
    for (const action of ['report', 'profile']) {
      const result = spawnSync('php', ['scripts/realtime-mutate.php', action], { cwd: backend, env, encoding: 'utf8', windowsHide: true });
      assert.equal(result.status, 0, result.stderr);
      await until(() => events.includes(action === 'report' ? 'reports' : 'profile'), action);
    }
    console.log('PASS: React Native client received private report and verification events through Reverb.');
  } finally { stop(); }
}
async function subscribe(tokens, id, requestedChannel) {
  const socket = new WebSocket(`ws://127.0.0.1:${proxyPort}/realtime/app/local-trial-key?protocol=7&client=js&version=8.6.0`, { origin: 'http://localhost' });
  sockets.push(socket);
  const established = message(socket, 'pusher:connection_established');
  socket.on('error', () => {});
  socket.events = []; socket.resources = [];
  socket.on('message', raw => { const data = JSON.parse(raw); if (data.event === 'application.changed') socket.events.push(JSON.parse(data.data)); if (data.event === 'resource.changed') socket.resources.push(JSON.parse(data.data)); if (data.event === 'pusher:ping') socket.send(JSON.stringify({ event: 'pusher:pong', data: {} })); });
  const { socket_id } = await established; socket.socketId = socket_id;
  const channel = requestedChannel || `private-application-updates.${id}`;
  const auth = channel === 'private-admin-updates'
    ? await adminRequest('/admin/broadcasting/auth', { socket_id, channel_name: channel }, 'POST')
    : await request(tokens, id, '/broadcasting/auth', { socket_id, channel_name: channel });
  assert.equal(auth.status, 200, 'private channel authorization');
  const signed = await auth.json();
  const subscribed = message(socket, 'pusher_internal:subscription_succeeded');
  socket.send(JSON.stringify({ event: 'pusher:subscribe', data: { channel, auth: signed.auth } }));
  await subscribed;
  return socket;
}
(async () => {
  try {
    const fixture = spawnSync('php', ['scripts/realtime-fixture.php'], { cwd: backend, env, encoding: 'utf8', windowsHide: true });
    assert.equal(fixture.status, 0, 'disposable fixture setup: ' + fixture.stderr);
    const { tokens } = JSON.parse(fixture.stdout);
    server(['-S', `127.0.0.1:${apiPort}`, '-t', 'public', 'public/index.php']);
    let reverb = server(['artisan', 'reverb:start', '--host=127.0.0.1', `--port=${wsPort}`, '--no-interaction']);
    const apache = process.env.TRIAL_APACHE_BIN || 'C:/xampp/apache/bin/httpd.exe';
    const apacheRoot = path.resolve(path.dirname(apache), '..').replace(/\\/g, '/');
    const slash = value => value.replace(/\\/g, '/');
    const configPath = slash(path.join(scratch, 'apache-trial.conf'));
    const proxyRules = fs.readFileSync(path.join(backend, 'docker/reverb-proxy.conf'), 'utf8').replaceAll('127.0.0.1:8080', `127.0.0.1:${wsPort}`);
    fs.writeFileSync(configPath, `ServerRoot "${apacheRoot}"
Listen 127.0.0.1:${proxyPort}
ServerName 127.0.0.1
PidFile "${slash(path.join(scratch, 'httpd.pid'))}"
ErrorLog "${slash(path.join(scratch, 'apache.log'))}"
LoadModule authz_core_module modules/mod_authz_core.so
LoadModule log_config_module modules/mod_log_config.so
LoadModule proxy_module modules/mod_proxy.so
LoadModule proxy_http_module modules/mod_proxy_http.so
LoadModule proxy_wstunnel_module modules/mod_proxy_wstunnel.so
DocumentRoot "${slash(scratch)}"
ProxyPreserveHost On
${proxyRules}
ProxyPass "/" "http://127.0.0.1:${apiPort}/"
ProxyPassReverse "/" "http://127.0.0.1:${apiPort}/"
`);
    const configCheck = spawnSync(apache, ['-t', '-f', configPath], { encoding: 'utf8', windowsHide: true });
    assert.equal(configCheck.status, 0, 'Apache proxy config: ' + configCheck.stderr);
    server(['-X', '-f', configPath], apache);
    await until(async () => { try { return (await fetch(origin + '/up')).ok; } catch { return false; } }, 'HTTP server behind Apache');
    await until(() => listening(wsPort), 'Reverb listener');
    const publicConfig = await request(tokens, 1, '/realtime/config', undefined, 'GET');
    const discovered = await publicConfig.json();
    assert.equal(discovered.path, '/realtime');
    assert.equal(discovered.enabled, true);
    assert.equal('secret' in discovered, false);
    if (mobile) {
      await testMobileClient(tokens);
      return;
    }
    const employer = await subscribe(tokens, 1), student = await subscribe(tokens, 2), household = await subscribe(tokens, 3), householdStudent = await subscribe(tokens, 4), unrelated = await subscribe(tokens, 5);
    const loginPage = await adminRequest('/admin/login');
    const loginHtml = await loginPage.text();
    adminCsrf = loginHtml.match(/name="_token"[^>]*value="([^"]+)"/)?.[1] || '';
    const login = await adminRequest('/admin/login', { email: 'trial-admin@example.test', password: 'Local-fixture-password1!' }, 'POST');
    assert.equal(login.status, 302, 'local admin signs in');
    const announcementPage = await adminRequest('/admin/announcements');
    assert.equal(announcementPage.status, 200);
    const announcementHtml = await announcementPage.text();
    adminCsrf = announcementHtml.match(/name="csrf-token" content="([^"]+)"/)?.[1] || '';
    assert.ok(adminCsrf, 'admin page contains a CSRF token');
    assert.equal(announcementHtml.includes('setInterval('), false, 'admin bell has no recurring polling');
    const adminSocket = await subscribe(tokens, 1, 'private-admin-updates');
    const announcementSockets = await Promise.all([1, 2, 3].map(id => subscribe(tokens, id, 'private-announcements')));
    const deliveries = [adminSocket, ...announcementSockets].map(socket => message(socket, 'notice.changed'));
    const announcement = { request_key: require('node:crypto').randomUUID(), category: 'Service update', title: 'Local integration announcement', message: 'Only disposable test accounts receive this message.' };
    const publish = await adminRequest('/admin/announcements', announcement, 'POST');
    assert.equal(publish.status, 302, 'real admin publish endpoint');
    for (const delivered of await Promise.all(deliveries)) assert.deepEqual(delivered, { topic: 'announcements' });
    for (const id of [1, 2, 3]) {
      const feed = await request(tokens, id, '/announcements', undefined, 'GET');
      assert.equal(feed.status, 200); assert.equal((await feed.json()).announcements[0].title, announcement.title);
    }
    const replay = await adminRequest('/admin/announcements', announcement, 'POST');
    assert.equal(replay.status, 302);
    const history = await adminRequest('/admin/announcements/history');
    assert.ok((await history.json()).html.includes(announcement.title));
    const reportEvent = message(adminSocket, 'notice.changed');
    const reportWrite = spawnSync('php', ['scripts/realtime-mutate.php', 'report'], { cwd: backend, env, encoding: 'utf8', windowsHide: true });
    assert.equal(reportWrite.status, 0, reportWrite.stderr);
    assert.deepEqual(await reportEvent, { topic: 'reports' });
    const reports = await adminRequest('/admin/notifications/poll');
    assert.equal(reports.status, 200); assert.equal((await reports.json()).pending_count, 1);
    console.log('PASS: actual admin login, publish, saved history, all user roles, private announcement WebSockets, and admin report events.');
    const forbidden = await request(tokens, 5, '/broadcasting/auth', { socket_id: '123.456', channel_name: 'private-application-updates.2' });
    assert.equal(forbidden.status, 403);
    for (const [socket, id] of [[student, 2], [householdStudent, 4]]) {
      const response = await request(tokens, id, '/broadcasting/auth', { socket_id: socket.socketId, channel_name: 'private-job-feed' });
      assert.equal(response.status, 200); const signed = await response.json();
      const done = message(socket, 'pusher_internal:subscription_succeeded');
      socket.send(JSON.stringify({ event: 'pusher:subscribe', data: { channel: 'private-job-feed', auth: signed.auth } })); await done;
    }
    const versionsBefore = await (await request(tokens, 2, '/realtime/versions', undefined, 'GET')).json();
    assert.equal(versionsBefore.enabled, true);
    for (const action of ['profile', 'job']) {
      const mutation = spawnSync('php', ['scripts/realtime-mutate.php', action], { cwd: backend, env, encoding: 'utf8', windowsHide: true });
      assert.equal(mutation.status, 0, 'model update fixture: ' + mutation.stderr);
    }
    await until(() => student.resources.some(e => e.topic === 'profile') && student.resources.some(e => e.topic === 'jobs') && householdStudent.resources.some(e => e.topic === 'jobs') && employer.resources.some(e => e.topic === 'jobs'), 'job feed and owner profile updates');
    assert.equal(householdStudent.resources.some(e => e.topic === 'profile'), false);
    assert.equal(unrelated.resources.length, 0);
    assert.deepEqual(student.resources.find(e => e.topic === 'profile'), { topic: 'profile' });
    console.log('PASS: job and verification events reach the proper private channels with no private data in feed events.');
    const versionsAfter = await (await request(tokens, 2, '/realtime/versions', undefined, 'GET')).json();
    assert.notEqual(versionsAfter.versions.profile, versionsBefore.versions.profile);
    assert.notEqual(versionsAfter.versions.jobs, versionsBefore.versions.jobs);
    const unchanged = await (await request(tokens, 2, '/realtime/versions', undefined, 'GET')).json();
    assert.deepEqual(unchanged, versionsAfter, 'checking versions never changes them');
    const otherVersions = await (await request(tokens, 5, '/realtime/versions', undefined, 'GET')).json();
    assert.equal(otherVersions.versions.profile, '0');
    const adminVersions = await (await adminRequest('/admin/realtime/versions')).json();
    assert.notEqual(adminVersions.versions.users, '0');
    assert.notEqual(adminVersions.versions.jobs, '0');
    console.log('PASS: real API versions persist across worker processes, remain stable without writes, and isolate private profiles.');
    const extraClients = [];
    for (let i = 0; i < 25; i++) extraClients.push(await subscribe(tokens, 2));
    const burstStart = Date.now();
    const profileBurst = spawnSync('php', ['scripts/realtime-mutate.php', 'profile'], { cwd: backend, env, encoding: 'utf8', windowsHide: true });
    assert.equal(profileBurst.status, 0, profileBurst.stderr);
    await until(() => extraClients.every(socket => socket.resources.some(event => event.topic === 'profile')), '25 simultaneous client deliveries');
    console.log(`PASS: 25 additional simultaneous clients received the private profile change (${Date.now() - burstStart} ms including the fixture write).`);

    const tomorrow = new Date(Date.now() + 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
    for (const [id, application] of [[1, 100], [3, 300]]) {
      const result = await request(tokens, id, `/employer/applications/${application}/status`, { status: 'accepted', start_date: tomorrow }, 'PUT');
      assert.equal(result.status, 200, 'actual hiring API');
    }
    await until(() => employer.events.length === 1 && student.events.length === 1 && household.events.length === 1 && householdStudent.events.length === 1, 'both hirers and assigned students receive updates');
    assert.equal(unrelated.events.length, 0);
    assert.deepEqual(student.events[0], { application_id: 100, job_id: 10 });
    assert.deepEqual(householdStudent.events[0], { application_id: 300, job_id: 30 });
    console.log('PASS: employer and household hires deliver private WebSocket events through the production Apache proxy path.');
    // A real server outage must not turn a saved change into a failed API request.
    reverb.kill(); await new Promise(resolve => reverb.once('exit', resolve));
    const offlinePublish = await adminRequest('/admin/announcements', { ...announcement, request_key: require('node:crypto').randomUUID(), title: 'Saved during socket outage' }, 'POST');
    assert.equal(offlinePublish.status, 302);
    const savedFeed = await request(tokens, 2, '/announcements', undefined, 'GET');
    assert.equal((await savedFeed.json()).announcements.length, 2, 'socket outage does not lose persisted announcements');
    const duringOutage = await request(tokens, 1, '/employer/applications/100/status', { status: 'rejected' }, 'PUT');
    assert.equal(duringOutage.status, 200);
    console.log('PASS: an unavailable WebSocket server does not break the application API.');
    reverb = server(['artisan', 'reverb:start', '--host=127.0.0.1', `--port=${wsPort}`, '--no-interaction']);
    await until(() => listening(wsPort), 'Reverb listener');
    const reconnected = await subscribe(tokens, 2);
    const result = await request(tokens, 1, '/employer/applications/100/status', { status: 'accepted', start_date: tomorrow }, 'PUT');
    assert.equal(result.status, 200);
    await until(() => reconnected.events.length === 1, 'events after reconnect');
    console.log('PASS: clients can reconnect and receive later application updates.');
  } finally {
    sockets.forEach(socket => socket.terminate());
    for (const child of servers) if (child.exitCode === null) child.kill();
    await Promise.all(servers.map(child => child.exitCode === null ? new Promise(resolve => child.once('exit', resolve)) : Promise.resolve()));
    // Remove only the exact scratch directory created above.
    assert.ok(path.resolve(scratch).startsWith(path.resolve(scratchRoot) + path.sep + 'realtime-trial-'));
    fs.rmSync(scratch, { recursive: true, force: true });
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
