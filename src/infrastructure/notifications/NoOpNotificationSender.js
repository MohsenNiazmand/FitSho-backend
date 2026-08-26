import { INotificationSender } from '../../application/notifications/INotificationSender.js';

export class NoOpNotificationSender extends INotificationSender {
  async send(_payload) {
    return { successCount: 0, failureCount: 0 };
  }
}
