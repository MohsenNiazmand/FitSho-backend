export class IWorkoutPlanRepository {
  async create(_plan) {
    throw new Error('Method not implemented');
  }

  async findActiveByUserId(_userId) {
    throw new Error('Method not implemented');
  }

  async archiveActiveByUserId(_userId) {
    throw new Error('Method not implemented');
  }

  async listByUserId(_userId, _options) {
    throw new Error('Method not implemented');
  }

  async deleteById(_id, _userId) {
    throw new Error('Method not implemented');
  }

  async updateDays(_id, _days) {
    throw new Error('Method not implemented');
  }
}
