export class ISupplementRepository {
  /**
   * @param {object} supplement
   * @returns {Promise<object>}
   */
  // eslint-disable-next-line no-unused-vars
  async create(supplement) {
    throw new Error('ISupplementRepository.create() must be implemented');
  }

  /**
   * @param {string} id
   * @param {string} userId
   * @returns {Promise<object|null>}
   */
  // eslint-disable-next-line no-unused-vars
  async findByIdAndUserId(id, userId) {
    throw new Error('ISupplementRepository.findByIdAndUserId() must be implemented');
  }

  /**
   * @param {string} id
   * @param {string} userId
   * @param {object} data
   * @returns {Promise<object>}
   */
  // eslint-disable-next-line no-unused-vars
  async update(id, userId, data) {
    throw new Error('ISupplementRepository.update() must be implemented');
  }

  /**
   * @param {string} id
   * @param {string} userId
   * @returns {Promise<object>}
   */
  // eslint-disable-next-line no-unused-vars
  async delete(id, userId) {
    throw new Error('ISupplementRepository.delete() must be implemented');
  }

  /**
   * @param {string} userId
   * @returns {Promise<object[]>}
   */
  // eslint-disable-next-line no-unused-vars
  async listByUserId(userId) {
    throw new Error('ISupplementRepository.listByUserId() must be implemented');
  }

  /**
   * @returns {Promise<object[]>}
   */
  async listActiveAll() {
    throw new Error('ISupplementRepository.listActiveAll() must be implemented');
  }
}
