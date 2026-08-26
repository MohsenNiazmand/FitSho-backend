export class INotificationSender {
  /**
   * @param {{ tokens: string[], title: string, body: string, data?: object }} payload
   * @returns {Promise<{ successCount: number, failureCount: number, invalidTokens?: string[] }>}
   */
  // eslint-disable-next-line no-unused-vars
  async send(payload) {
    throw new Error('INotificationSender.send() must be implemented');
  }
}
