import { getFcmConfig } from './fcmConfig.js';
import { FirebaseFcmSender } from './FirebaseFcmSender.js';
import { NoOpNotificationSender } from './NoOpNotificationSender.js';

export function createNotificationSender(config = getFcmConfig()) {
  if (config.enabled) {
    return new FirebaseFcmSender(config);
  }

  return new NoOpNotificationSender();
}
