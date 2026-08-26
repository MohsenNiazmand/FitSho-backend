import { jest } from '@jest/globals';

describe('getSmsConfig', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
    delete process.env.SMS_IR_API_KEY;
    delete process.env.SMS_IR_SANDBOX_API_KEY;
    delete process.env.SMS_IR_TEMPLATE_ID;
    delete process.env.SMS_IR_SANDBOX_TEMPLATE_ID;
    delete process.env.SMS_IR_VERIFY_PARAMETER_NAME;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  async function loadConfig() {
    const { getSmsConfig } = await import('../../../src/infrastructure/sms/smsConfig.js');
    return getSmsConfig();
  }

  it('returns noop mode in test environment', async () => {
    process.env.NODE_ENV = 'test';

    const config = await loadConfig();

    expect(config.mode).toBe('noop');
  });

  it('returns sandbox mode in development when sandbox key is set', async () => {
    process.env.NODE_ENV = 'development';
    process.env.SMS_IR_SANDBOX_API_KEY = 'ZZZZZZ';
    process.env.SMS_IR_SANDBOX_TEMPLATE_ID = '123456';

    const config = await loadConfig();

    expect(config).toEqual({
      mode: 'sandbox',
      apiKey: 'ZZZZZZ',
      templateId: 123456,
      parameterName: 'Code',
      baseUrl: 'https://api.sms.ir/v1',
    });
  });

  it('returns noop mode in development when sandbox key is missing', async () => {
    process.env.NODE_ENV = 'development';

    const config = await loadConfig();

    expect(config.mode).toBe('noop');
  });

  it('returns production mode with production credentials', async () => {
    process.env.NODE_ENV = 'production';
    process.env.SMS_IR_API_KEY = 'YYYYYY';
    process.env.SMS_IR_TEMPLATE_ID = '654321';
    process.env.SMS_IR_VERIFY_PARAMETER_NAME = 'CODE';

    const config = await loadConfig();

    expect(config).toEqual({
      mode: 'production',
      apiKey: 'YYYYYY',
      templateId: 654321,
      parameterName: 'CODE',
      baseUrl: 'https://api.sms.ir/v1',
    });
  });
});
