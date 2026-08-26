import { ISmsSender } from '../../application/auth/ISmsSender.js';

export class NoOpSmsSender extends ISmsSender {
  async sendVerificationCode(_payload) {
    return undefined;
  }
}
