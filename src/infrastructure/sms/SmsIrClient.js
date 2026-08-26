import axios from 'axios';
import { ExternalServiceError } from '../../domain/errors/AppError.js';
import { ISmsSender } from '../../application/auth/ISmsSender.js';

export class SmsIrClient extends ISmsSender {
  constructor(config, httpClient = axios) {
    super();
    this.config = config;
    this.httpClient = httpClient;
  }

  async sendVerificationCode({ mobileNumber, code }) {
    if (!this.config.apiKey) {
      throw new ExternalServiceError('SMS.ir API key is not configured');
    }

    try {
      const response = await this.httpClient.post(
        `${this.config.baseUrl}/send/verify`,
        {
          mobile: normalizeMobileForSmsIr(mobileNumber),
          templateId: this.config.templateId,
          parameters: [
            {
              name: this.config.parameterName,
              value: String(code),
            },
          ],
        },
        {
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/plain',
            'x-api-key': this.config.apiKey,
          },
          validateStatus: () => true,
        }
      );

      const body = response.data;
      if (!body || body.status !== 1) {
        throw new ExternalServiceError(body?.message ?? 'Failed to send OTP via SMS.ir');
      }

      return body.data;
    } catch (error) {
      if (error instanceof ExternalServiceError) {
        throw error;
      }

      const apiMessage = error.response?.data?.message;
      throw new ExternalServiceError(apiMessage ?? 'Failed to reach SMS.ir API');
    }
  }
}

export function normalizeMobileForSmsIr(mobileNumber) {
  if (typeof mobileNumber !== 'string') {
    return mobileNumber;
  }

  if (mobileNumber.startsWith('09')) {
    return mobileNumber.slice(1);
  }

  return mobileNumber;
}
