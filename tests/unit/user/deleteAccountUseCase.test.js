import { jest } from '@jest/globals';
import { NotFoundError } from '../../../src/domain/errors/AppError.js';
import { DeleteAccountUseCase } from '../../../src/application/user/DeleteAccountUseCase.js';

const userRecord = {
  id: 'user-uuid-1',
  mobile: '09121234567',
  name: 'Ali',
  createdAt: new Date(),
  updatedAt: new Date(),
};

function makeUseCase({ findResult = userRecord } = {}) {
  const userRepository = {
    findById: jest.fn().mockResolvedValue(findResult),
    deleteById: jest.fn().mockResolvedValue(findResult),
  };

  const useCase = new DeleteAccountUseCase(userRepository);

  return { useCase, userRepository };
}

describe('DeleteAccountUseCase', () => {
  it('deletes the user and returns a success result', async () => {
    const { useCase, userRepository } = makeUseCase();

    const result = await useCase.execute('user-uuid-1');

    expect(userRepository.deleteById).toHaveBeenCalledWith('user-uuid-1');
    expect(result).toEqual({ success: true, message: 'Account deleted successfully' });
  });

  it('throws NotFoundError when the user does not exist', async () => {
    const { useCase, userRepository } = makeUseCase({ findResult: null });

    await expect(useCase.execute('user-uuid-1')).rejects.toThrow(NotFoundError);
    expect(userRepository.deleteById).not.toHaveBeenCalled();
  });
});
