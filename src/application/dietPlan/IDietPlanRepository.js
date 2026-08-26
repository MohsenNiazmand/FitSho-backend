export class IDietPlanRepository {
  /**
   * @param {object} plan
   * @returns {Promise<object>}
   */
  // eslint-disable-next-line no-unused-vars
  async create(plan) {
    throw new Error('IDietPlanRepository.create() must be implemented');
  }

  /**
   * @param {string} userId
   * @returns {Promise<object|null>}
   */
  // eslint-disable-next-line no-unused-vars
  async findActiveByUserId(userId) {
    throw new Error('IDietPlanRepository.findActiveByUserId() must be implemented');
  }

  /**
   * @param {string} userId
   * @returns {Promise<number>}
   */
  // eslint-disable-next-line no-unused-vars
  async archiveActiveByUserId(userId) {
    throw new Error('IDietPlanRepository.archiveActiveByUserId() must be implemented');
  }

  /**
   * @param {string} userId
   * @param {{ page: number, limit: number }} params
   * @returns {Promise<{ items: object[], total: number }>}
   */
  // eslint-disable-next-line no-unused-vars
  async listByUserId(userId, params) {
    throw new Error('IDietPlanRepository.listByUserId() must be implemented');
  }

  /**
   * @param {string} id
   * @param {string} userId
   * @returns {Promise<boolean>}
   */
  // eslint-disable-next-line no-unused-vars
  async deleteById(id, userId) {
    throw new Error('IDietPlanRepository.deleteById() must be implemented');
  }
}
