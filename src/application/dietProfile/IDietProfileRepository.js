export class IDietProfileRepository {
  /**
   * @param {string} userId
   * @returns {Promise<object|null>}
   */
  // eslint-disable-next-line no-unused-vars
  async findByUserId(userId) {
    throw new Error('IDietProfileRepository.findByUserId() must be implemented');
  }

  /**
   * @param {string} userId
   * @param {object} data
   * @returns {Promise<object>}
   */
  // eslint-disable-next-line no-unused-vars
  async upsert(userId, data) {
    throw new Error('IDietProfileRepository.upsert() must be implemented');
  }

  /**
   * @param {string} userId
   * @param {object} mealSlots
   * @returns {Promise<object>}
   */
  // eslint-disable-next-line no-unused-vars
  async updateMealSlots(userId, mealSlots) {
    throw new Error('IDietProfileRepository.updateMealSlots() must be implemented');
  }
}
