const DEFAULT_VERSION = '1.0.0';

export function getAppVersionConfig() {
  return {
    latestVersion: process.env.APP_LATEST_VERSION ?? DEFAULT_VERSION,
    minSupportedVersion: process.env.APP_MIN_SUPPORTED_VERSION ?? DEFAULT_VERSION,
    forceUpdate: process.env.APP_FORCE_UPDATE === 'true',
    updateUrl: process.env.APP_UPDATE_URL ?? null,
  };
}
