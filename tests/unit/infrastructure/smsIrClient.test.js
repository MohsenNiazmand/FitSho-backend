import { jest } from '@jest/globals';
import { ExternalServiceError } from '../../../src/domain/errors/AppError.js';
import { SmsIrClient } from '../../../src/infrastructure/sms/SmsIrClient.js';

describe('SmsIrClient', () => {
  const config = {
    mode: 'sandbox',
    apiKey: 'ZZZZZZ',
    templateId: 123456,
    parameterName: 'Code',
    baseUrl: 'https://api.sms.ir/v1',
  };

  it('posts verify payload to sms.ir with expected headers', async () => {
    const httpClient = {
      post: jest.fn().mockResolvedValue({
        data: { status: 1, message: 'موفق', data: { messageId: 1, cost: 0 } },
      }),
    };
    const client = new SmsIrClient(config, httpClient);

    await client.sendVerificationCode({ mobileNumber: '09123456789', code: '482913' });

    expect(httpClient.post).toHaveBeenCalledWith(
      'https://api.sms.ir/v1/send/verify',
      {
        mobile: '9123456789',
        templateId: 123456,
        parameters: [{ name: 'Code', value: '482913' }],
      },
      {
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/plain',
          'x-api-key': 'ZZZZZZ',
        },
        validateStatus: expect.any(Function),
      }
    );
  });

  it('throws ExternalServiceError when sms.ir returns non-success status', async () => {
    const httpClient = {
      post: jest.fn().mockResolvedValue({
        data: { status: 102, message: 'اعتبار کافی نمیباشد' },
      }),
    };
    const client = new SmsIrClient(config, httpClient);

    await expect(
      client.sendVerificationCode({ mobileNumber: '09123456789', code: '123456' })
    ).rejects.toThrow(ExternalServiceError);
  });

  it('throws ExternalServiceError when the HTTP request fails', async () => {
    const httpClient = {
      post: jest.fn().mockRejectedValue(new Error('network down')),
    };
    const client = new SmsIrClient(config, httpClient);

    await expect(
      client.sendVerificationCode({ mobileNumber: '09123456789', code: '123456' })
    ).rejects.toThrow(ExternalServiceError);
  });

  it('returns sms.ir error message when the API responds with a non-success HTTP status', async () => {
    const httpClient = {
      post: jest.fn().mockResolvedValue({
        status: 400,
        data: { status: 113, message: 'قالب یافت نشد' },
      }),
    };
    const client = new SmsIrClient(config, httpClient);

    await expect(
      client.sendVerificationCode({ mobileNumber: '09123456789', code: '123456' })
    ).rejects.toThrow('قالب یافت نشد');
  });
});
