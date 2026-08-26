import { NotFoundError } from '../../domain/errors/AppError.js';

export class DeleteAccountUseCase {
  constructor(userRepository) {
    this.userRepository = userRepository;
  }

  async execute(userId) {
    const user = await this.userRepository.findById(userId);

    if (!user) {
      throw new NotFoundError('User not found');
    }

    await this.userRepository.deleteById(userId);

    return { success: true, message: 'Account deleted successfully' };
  }
}
