import { jest } from '@jest/globals';
import {
  RegisterFcmTokenUseCase,
  UnregisterFcmTokenUseCase,
} from '../../../src/application/notifications/RegisterFcmTokenUseCase.js';
import { NoOpNotificationSender } from '../../../src/infrastructure/notifications/NoOpNotificationSender.js';
import { FirebaseFcmSender } from '../../../src/infrastructure/notifications/FirebaseFcmSender.js';

describe('RegisterFcmTokenUseCase', () => {
  it('registers an FCM token for the user', async () => {
    const fcmTokenRepository = {
      upsert: jest.fn().mockResolvedValue({
        id: 'token-1',
        token: 'abc',
        deviceId: 'device-1',
        platform: 'android',
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      }),
    };
    const useCase = new RegisterFcmTokenUseCase(fcmTokenRepository);

    const result = await useCase.execute('user-1', {
      token: 'abc',
      deviceId: 'device-1',
      platform: 'android',
    });

    expect(result.token).toBe('abc');
  });
});

describe('UnregisterFcmTokenUseCase', () => {
  it('removes an FCM token', async () => {
    const fcmTokenRepository = {
      deleteByUserAndToken: jest.fn().mockResolvedValue({ count: 1 }),
    };
    const useCase = new UnregisterFcmTokenUseCase(fcmTokenRepository);

    const result = await useCase.execute('user-1', 'abc');

    expect(result.success).toBe(true);
  });
});

describe('FirebaseFcmSender', () => {
  it('sends multicast notifications when configured', async () => {
    const messagingClient = {
      sendEachForMulticast: jest.fn().mockResolvedValue({ successCount: 1, failureCount: 0 }),
    };
    const sender = new FirebaseFcmSender(
      {
        enabled: true,
        projectId: 'proj',
        clientEmail: 'email',
        privateKey: 'key',
      },
      messagingClient
    );

    const result = await sender.send({
      tokens: ['token-1'],
      title: 'title',
      body: 'body',
      data: { type: 'meal_reminder' },
    });

    expect(result.successCount).toBe(1);
  });
});

describe('NoOpNotificationSender', () => {
  it('returns zero counts without sending', async () => {
    const sender = new NoOpNotificationSender();
    const result = await sender.send({ tokens: ['x'], title: 't', body: 'b' });
    expect(result).toEqual({ successCount: 0, failureCount: 0 });
  });
});
