import { getSmsConfig } from './smsConfig.js';
import { NoOpSmsSender } from './NoOpSmsSender.js';
import { SmsIrClient } from './SmsIrClient.js';

export function createSmsSender(config = getSmsConfig()) {
  if (config.mode === 'noop') {
    return new NoOpSmsSender();
  }

  return new SmsIrClient(config);
}
