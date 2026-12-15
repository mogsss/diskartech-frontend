/* global __dirname */
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { spawnSync, spawn } = require('node:child_process');

const root = path.resolve(__dirname, '..');

function resolveRuntime() {
  const environment = { ...process.env };
  delete environment.DISKARTECH_LOCAL_RUNTIME_VERSION;
  const resolver = path.join(path.dirname(require.resolve('expo-updates/package.json')), 'bin/cli.js');
  const result = spawnSync(process.execPath, [resolver, 'runtimeversion:resolve', '--platform', 'android'], {
    cwd: root, env: environment, encoding: 'utf8', windowsHide: true, timeout: 90000,
  });
  if (result.error || result.status !== 0) throw new Error(result.error?.message || result.stderr || 'Runtime preparation failed.');
  const { runtimeVersion } = JSON.parse(result.stdout);
  if (!/^[a-f0-9]{40}$/i.test(runtimeVersion)) throw new Error('No valid native runtime fingerprint returned.');
  return runtimeVersion;
}

function devOptions(args, interfaces, runtime, inheritedEnvironment = process.env) {
  const environment = { ...inheritedEnvironment, DISKARTECH_LOCAL_RUNTIME_VERSION: runtime };
  const hostIndex = args.indexOf('--host');
  const host = args.find(arg => arg.startsWith('--host='))?.slice(7) ?? (hostIndex >= 0 ? args[hostIndex + 1] : undefined);
  const remoteOrLocal = args.includes('--tunnel') || args.includes('--localhost') || ['tunnel', 'localhost'].includes(host);
  const wifi = Object.entries(interfaces).find(([name, addresses]) => /^(wi-fi|wifi|wlan|wireless)/i.test(name)
    && addresses?.some(item => item.family === 'IPv4' && !item.internal && !item.address.startsWith('169.254.')));
  const address = wifi?.[1]?.find(item => item.family === 'IPv4' && !item.internal && !item.address.startsWith('169.254.'))?.address;
  if (remoteOrLocal) delete environment.REACT_NATIVE_PACKAGER_HOSTNAME;
  else if (address) environment.REACT_NATIVE_PACKAGER_HOSTNAME = address;
  const hasHostOption = args.some(arg => ['--tunnel', '--localhost', '--offline', '--lan', '--host'].includes(arg) || arg.startsWith('--host='));
  return {
    environment,
    args: ['start', '--dev-client', ...(hasHostOption ? [] : ['--lan']), '--max-workers', '2', ...args],
  };
}

function serverPort(args) {
  const index = args.indexOf('--port');
  const value = args.find(arg => arg.startsWith('--port='))?.slice(7) ?? (index >= 0 ? args[index + 1] : '8081');
  return Number(value);
}

function existingServer(port, get = http.get) {
  return new Promise(resolve => {
    const request = get({ hostname: '127.0.0.1', port, path: '/status' }, response => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { body = (body + chunk).slice(0, 128); });
      response.on('end', () => resolve(body.trim() === 'packager-status:running' ? 'expo' : 'other'));
      response.on('error', () => resolve('other'));
    });
    request.setTimeout(1000, () => request.destroy());
    request.on('error', error => resolve(error.code === 'ECONNREFUSED' ? 'free' : 'other'));
  });
}

function warmManifest(child, port) {
  let stopped = false, timer, request;
  const deadline = Date.now() + 90000;
  const stop = () => { stopped = true; clearTimeout(timer); request?.destroy(); };
  child.once('exit', stop);
  const retry = () => {
    if (stopped) return;
    if (Date.now() >= deadline) {
      stop();
      console.warn('Initial Android preparation took longer than expected. Check Metro before connecting the phone.');
      return;
    }
    timer = setTimeout(attempt, 500);
    timer.unref();
  };
  const attempt = () => {
    if (stopped) return;
    request = http.get({ hostname: '127.0.0.1', port, path: '/', headers: { 'expo-platform': 'android', accept: 'application/expo+json' } }, response => {
      response.resume();
      response.on('error', retry);
      response.on('end', () => {
        if (stopped) return;
        if (response.statusCode !== 200) return retry();
        stopped = true;
        child.removeListener('exit', stop);
        console.log('Android manifest ready. You can connect the phone now.');
      });
    });
    request.setTimeout(60000, () => request.destroy());
    request.on('error', retry);
  };
  attempt();
}

async function launch() {
  const extraArgs = process.argv.slice(2);
  const port = serverPort(extraArgs);
  if (Number.isInteger(port) && port > 0 && port <= 65535) {
    const state = await existingServer(port);
    if (state !== 'free') {
      console.log(state === 'expo'
        ? `Expo is already running on port ${port}. Use that server in the development app.`
        : `Port ${port} is already in use. Stop its current server before starting Expo.`);
      process.exitCode = state === 'expo' ? 0 : 1;
      return;
    }
  }
  console.log('Preparing Android runtime before Metro starts. This can take a few seconds...');
  // Resolve on every start: native/config changes cannot silently reuse an old fingerprint.
  const runtime = resolveRuntime();
  const options = devOptions(extraArgs, os.networkInterfaces(), runtime);
  const cli = path.join(path.dirname(require.resolve('expo/package.json')), 'bin/cli');
  console.log('Runtime ready. Starting the development server...');
  console.log('Wait for "Android manifest ready" before connecting the phone.');
  const child = spawn(process.execPath, [cli, ...options.args], {
    cwd: root, env: options.environment, stdio: 'inherit', windowsHide: true,
  });
  child.on('error', error => { console.error(error.message); process.exitCode = 1; });
  child.on('exit', code => { process.exitCode = code ?? 1; });
  if (Number.isInteger(port) && port > 0 && port <= 65535) warmManifest(child, port);
}

module.exports = { resolveRuntime, devOptions, serverPort, existingServer };
if (require.main === module) {
  launch().catch(error => { console.error(error.message); process.exitCode = 1; });
}
