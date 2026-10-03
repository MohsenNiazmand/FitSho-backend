const DEFAULT_VERSION = '1.0.0';

// APP_RELEASE_NOTES: one note per line (or separated by "|"), shown in the
// client's update dialog.
function parseReleaseNotes(raw) {
  if (!raw) return [];
  return raw
    .split(/\r?\n|\\n|\|/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function getAppVersionConfig() {
  return {
    latestVersion: process.env.APP_LATEST_VERSION ?? DEFAULT_VERSION,
    minSupportedVersion: process.env.APP_MIN_SUPPORTED_VERSION ?? DEFAULT_VERSION,
    forceUpdate: process.env.APP_FORCE_UPDATE === 'true',
    updateUrl: process.env.APP_UPDATE_URL ?? null,
    releaseNotes: parseReleaseNotes(process.env.APP_RELEASE_NOTES),
  };
}
