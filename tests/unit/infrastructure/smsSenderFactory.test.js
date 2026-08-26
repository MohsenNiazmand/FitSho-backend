import { jest } from '@jest/globals';

describe('createSmsSender', () => {
  it('returns NoOpSmsSender in noop mode', async () => {
    const { createSmsSender } = await import('../../../src/infrastructure/sms/smsSenderFactory.js');
    const { NoOpSmsSender: NoOpClass } = await import('../../../src/infrastructure/sms/NoOpSmsSender.js');

    const sender = createSmsSender({ mode: 'noop' });

    expect(sender).toBeInstanceOf(NoOpClass);
  });

  it('returns SmsIrClient in sandbox mode', async () => {
    const { createSmsSender } = await import('../../../src/infrastructure/sms/smsSenderFactory.js');
    const { SmsIrClient: ClientClass } = await import('../../../src/infrastructure/sms/SmsIrClient.js');

    const sender = createSmsSender({
      mode: 'sandbox',
      apiKey: 'ZZZZZZ',
      templateId: 123456,
      parameterName: 'Code',
      baseUrl: 'https://api.sms.ir/v1',
    });

    expect(sender).toBeInstanceOf(ClientClass);
  });
});

describe('getSmsConfig integration with factory', () => {
  it('uses noop sender when NODE_ENV is test', async () => {
    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'test';

    jest.resetModules();
    const { getSmsConfig } = await import('../../../src/infrastructure/sms/smsConfig.js');
    const { createSmsSender } = await import('../../../src/infrastructure/sms/smsSenderFactory.js');
    const { NoOpSmsSender } = await import('../../../src/infrastructure/sms/NoOpSmsSender.js');

    const sender = createSmsSender(getSmsConfig());
    expect(sender).toBeInstanceOf(NoOpSmsSender);

    process.env.NODE_ENV = originalEnv;
  });
});
