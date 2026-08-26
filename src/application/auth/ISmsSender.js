export class ISmsSender {
  async sendVerificationCode(_payload) {
    throw new Error('sendVerificationCode must be implemented');
  }
}
