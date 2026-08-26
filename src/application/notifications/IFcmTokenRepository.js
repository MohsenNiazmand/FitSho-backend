export class IFcmTokenRepository {
  /**
   * @param {string} userId
   * @param {{ token: string, deviceId?: string, platform?: string }} data
   * @returns {Promise<object>}
   */
  // eslint-disable-next-line no-unused-vars
  async upsert(userId, data) {
    throw new Error('IFcmTokenRepository.upsert() must be implemented');
  }

  /**
   * @param {string} userId
   * @param {string} token
   * @returns {Promise<object|null>}
   */
  // eslint-disable-next-line no-unused-vars
  async deleteByUserAndToken(userId, token) {
    throw new Error('IFcmTokenRepository.deleteByUserAndToken() must be implemented');
  }

  /**
   * @param {string} userId
   * @returns {Promise<object[]>}
   */
  // eslint-disable-next-line no-unused-vars
  async listByUserId(userId) {
    throw new Error('IFcmTokenRepository.listByUserId() must be implemented');
  }
}
