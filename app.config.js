// Cache the installed client's runtime only in the local Metro process.
// EAS builds and updates retain app.json's native fingerprint policy.
module.exports = ({ config }) => {
  const localRuntime = process.env.DISKARTECH_LOCAL_RUNTIME_VERSION;
  if (!localRuntime || process.env.EAS_BUILD || process.env.EAS_BUILD_PROFILE) return config;
  if (!/^[a-f0-9]{40}$/i.test(localRuntime)) throw new Error('Invalid local development runtime fingerprint.');
  return { ...config, runtimeVersion: localRuntime };
};
