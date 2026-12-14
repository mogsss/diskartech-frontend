/* global __dirname */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const { spawnSync, spawn } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const cachePath = path.join(root, '.expo/development-runtime.json');
function nativeInputsHash() {
  const hash = crypto.createHash('sha256');
  for (const file of ['app.json', 'app.config.js', 'package-lock.json', 'eas.json']) {
    hash.update(file); hash.update(fs.readFileSync(path.join(root, file)));
  }
  return hash.digest('hex');
}

function readRuntime() {
  const inputs = nativeInputsHash();
  try {
    const saved = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    if (saved.inputs === inputs && /^[a-f0-9]{40}$/i.test(saved.runtimeVersion)) return saved.runtimeVersion;
  } catch { /* New checkout or a changed native configuration. */ }
  console.log('Preparing the native runtime once before Metro starts…');
  const resolver = path.join(path.dirname(require.resolve('expo-updates/package.json')), 'bin/cli.js');
  const environment = { ...process.env };
  delete environment.DISKARTECH_LOCAL_RUNTIME_VERSION;
  const result = spawnSync(process.execPath, [resolver, 'runtimeversion:resolve', '--platform', 'android'], {
    cwd: root, env: environment, encoding: 'utf8', windowsHide: true,
  });
  if (result.status !== 0) throw new Error(result.stderr || result.error?.message || 'Unable to prepare the native runtime.');
  const { runtimeVersion } = JSON.parse(result.stdout);
  if (!/^[a-f0-9]{40}$/i.test(runtimeVersion)) throw new Error('No native runtime fingerprint returned.');
  fs.mkdirSync(path.dirname(cachePath), { recursive: true });
  fs.writeFileSync(cachePath, JSON.stringify({ inputs, runtimeVersion }, null, 2));
  return runtimeVersion;
}

function launch() {
  const extraArgs = process.argv.slice(2);
  const hasHostOption = extraArgs.some(arg => ['--tunnel', '--localhost', '--offline', '--lan', '--host'].includes(arg) || arg.startsWith('--host='));
  const environment = { ...process.env, DISKARTECH_LOCAL_RUNTIME_VERSION: readRuntime() };
  const interfaces = os.networkInterfaces();
  const wifi = Object.entries(interfaces).find(([name]) => /^(wi-fi|wifi|wlan|wireless)/i.test(name));
  const address = wifi?.[1]?.find(item => item.family === 'IPv4' && !item.internal && !item.address.startsWith('169.254.'))?.address;
  // A laptop can change networks; don't reuse an IP from its previous Wi-Fi.
  if (extraArgs.includes('--tunnel')) delete environment.REACT_NATIVE_PACKAGER_HOSTNAME;
  else if (address) environment.REACT_NATIVE_PACKAGER_HOSTNAME = address;
  if (address && !extraArgs.includes('--tunnel')) console.log(`Development server: http://${address}:8081`);
  const cli = path.join(path.dirname(require.resolve('expo/package.json')), 'bin/cli');
  const child = spawn(process.execPath, [cli, 'start', '--dev-client', ...(hasHostOption ? [] : ['--lan']), '--max-workers', '2', ...extraArgs], {
    cwd: root, env: environment, stdio: 'inherit', windowsHide: true,
  });
  child.on('error', error => { console.error(error.message); process.exitCode = 1; });
  child.on('exit', code => { process.exitCode = code ?? 1; });
}

module.exports = { nativeInputsHash, readRuntime };
if (require.main === module) {
  try { launch(); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
