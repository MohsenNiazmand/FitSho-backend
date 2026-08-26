export class IMealLogRepository {
  /**
   * @param {object} log
   * @returns {Promise<object>}
   */
  // eslint-disable-next-line no-unused-vars
  async create(log) {
    throw new Error('IMealLogRepository.create() must be implemented');
  }

  /**
   * @param {string} userId
   * @returns {Promise<object|null>}
   */
  // eslint-disable-next-line no-unused-vars
  async findLatestByUserId(userId) {
    throw new Error('IMealLogRepository.findLatestByUserId() must be implemented');
  }

  /**
   * @param {string} userId
   * @param {Date} start
   * @param {Date} end
   * @returns {Promise<number>}
   */
  // eslint-disable-next-line no-unused-vars
  async countForRange(userId, start, end) {
    throw new Error('IMealLogRepository.countForRange() must be implemented');
  }

  /**
   * @param {string} userId
   * @param {Date} start
   * @param {Date} end
   * @returns {Promise<object[]>}
   */
  // eslint-disable-next-line no-unused-vars
  async findForRange(userId, start, end) {
    throw new Error('IMealLogRepository.findForRange() must be implemented');
  }
}
