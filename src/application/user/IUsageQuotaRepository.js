export class IUsageQuotaRepository {
  /**
   * @param {string} mobile
   * @returns {Promise<object|null>}
   */
  // eslint-disable-next-line no-unused-vars
  async findByMobile(mobile) {
    throw new Error('IUsageQuotaRepository.findByMobile() must be implemented');
  }

  /**
   * @param {string} mobile
   * @param {object} quotaData
   * @param {object} [tx]
   * @returns {Promise<object>}
   */
  // eslint-disable-next-line no-unused-vars
  async upsertQuota(mobile, quotaData, tx) {
    throw new Error('IUsageQuotaRepository.upsertQuota() must be implemented');
  }

  /**
   * @param {string} mobile
   * @param {object} [tx]
   * @returns {Promise<object>}
   */
  // eslint-disable-next-line no-unused-vars
  async deleteByMobile(mobile, tx) {
    throw new Error('IUsageQuotaRepository.deleteByMobile() must be implemented');
  }
}
