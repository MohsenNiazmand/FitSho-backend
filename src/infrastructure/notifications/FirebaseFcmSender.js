import { INotificationSender } from '../../application/notifications/INotificationSender.js';
import { ExternalServiceError } from '../../domain/errors/AppError.js';
import { getFcmConfig } from './fcmConfig.js';

const STALE_TOKEN_ERROR_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

let initialized = false;
let adminModule = null;

function collectInvalidTokens(tokens, response) {
  const invalidTokens = [];

  if (!Array.isArray(response.responses)) {
    return invalidTokens;
  }

  response.responses.forEach((result, index) => {
    if (!result.success && STALE_TOKEN_ERROR_CODES.has(result.error?.code)) {
      invalidTokens.push(tokens[index]);
    }
  });

  return invalidTokens;
}

async function getAdminModule() {
  if (!adminModule) {
    adminModule = await import('firebase-admin');
  }

  return adminModule.default;
}

async function ensureFirebaseApp(config) {
  if (initialized) {
    return;
  }

  const admin = await getAdminModule();
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: config.projectId,
      clientEmail: config.clientEmail,
      privateKey: config.privateKey,
    }),
  });

  initialized = true;
}

export class FirebaseFcmSender extends INotificationSender {
  constructor(config = getFcmConfig(), messagingClient = null) {
    super();
    this.config = config;
    this.messagingClient = messagingClient;
  }

  async send({ tokens, title, body, data = {} }) {
    if (!this.config.enabled) {
      throw new ExternalServiceError('FCM is not configured');
    }

    if (!Array.isArray(tokens) || tokens.length === 0) {
      return { successCount: 0, failureCount: 0 };
    }

    if (this.messagingClient) {
      const response = await this.messagingClient.sendEachForMulticast({
        tokens,
        notification: { title, body },
        data: Object.fromEntries(
          Object.entries(data).map(([key, value]) => [key, String(value)])
        ),
      });

      return {
        successCount: response.successCount,
        failureCount: response.failureCount,
        invalidTokens: collectInvalidTokens(tokens, response),
      };
    }

    await ensureFirebaseApp(this.config);
    const admin = await getAdminModule();
    const messaging = admin.messaging();

    try {
      const response = await messaging.sendEachForMulticast({
        tokens,
        notification: { title, body },
        data: Object.fromEntries(
          Object.entries(data).map(([key, value]) => [key, String(value)])
        ),
      });

      return {
        successCount: response.successCount,
        failureCount: response.failureCount,
        invalidTokens: collectInvalidTokens(tokens, response),
      };
    } catch {
      throw new ExternalServiceError('Failed to send FCM notification');
    }
  }
}

export function resetFirebaseAppForTests() {
  initialized = false;
  adminModule = null;
}
