import { getAppVersionConfig } from '../../../src/infrastructure/appVersion/appVersionConfig.js';

const ENV_KEYS = [
  'APP_LATEST_VERSION',
  'APP_MIN_SUPPORTED_VERSION',
  'APP_FORCE_UPDATE',
  'APP_UPDATE_URL',
  'APP_RELEASE_NOTES',
];

describe('getAppVersionConfig', () => {
  let savedEnv;

  beforeEach(() => {
    savedEnv = {};
    for (const key of ENV_KEYS) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = savedEnv[key];
      }
    }
  });

  it('falls back to safe defaults when nothing is configured', () => {
    expect(getAppVersionConfig()).toEqual({
      latestVersion: '1.0.0',
      minSupportedVersion: '1.0.0',
      forceUpdate: false,
      updateUrl: null,
      releaseNotes: [],
    });
  });

  it('reads values from env when set', () => {
    process.env.APP_LATEST_VERSION = '1.3.0';
    process.env.APP_MIN_SUPPORTED_VERSION = '1.1.0';
    process.env.APP_FORCE_UPDATE = 'true';
    process.env.APP_UPDATE_URL = 'https://cafebazaar.ir/app/com.fitsho.app';

    expect(getAppVersionConfig()).toEqual({
      latestVersion: '1.3.0',
      minSupportedVersion: '1.1.0',
      forceUpdate: true,
      updateUrl: 'https://cafebazaar.ir/app/com.fitsho.app',
      releaseNotes: [],
    });
  });

  it('splits APP_RELEASE_NOTES by "|" or newline and drops blanks', () => {
    process.env.APP_RELEASE_NOTES = 'برنامه تمرین اضافه شد| بهبود عملکرد ||\nرفع اشکال';

    expect(getAppVersionConfig().releaseNotes).toEqual([
      'برنامه تمرین اضافه شد',
      'بهبود عملکرد',
      'رفع اشکال',
    ]);
  });

  it('only treats the exact string "true" as forceUpdate', () => {
    process.env.APP_FORCE_UPDATE = 'yes';

    expect(getAppVersionConfig().forceUpdate).toBe(false);
  });
});
