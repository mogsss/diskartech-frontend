// Local Metro gets the runtime resolved once by scripts/start-dev.cjs.
// Cloud builds keep app.json's original fingerprint policy.
module.exports = ({ config }) => {
  const runtime = process.env.DISKARTECH_LOCAL_RUNTIME_VERSION;
  if (!runtime || process.env.EAS_BUILD || process.env.EAS_BUILD_PROFILE) return config;
  if (!/^[a-f0-9]{40}$/i.test(runtime)) throw new Error('Invalid local development runtime fingerprint.');
  return { ...config, runtimeVersion: runtime };
};
