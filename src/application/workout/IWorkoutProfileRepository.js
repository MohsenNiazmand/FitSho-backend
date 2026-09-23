export class IWorkoutProfileRepository {
  async findByUserId(_userId) {
    throw new Error('Method not implemented');
  }

  async upsert(_userId, _data) {
    throw new Error('Method not implemented');
  }

  async incrementFullWorkoutGenerations(_userId) {
    throw new Error('Method not implemented');
  }

  async resetFullWorkoutGenerations(_userId) {
    throw new Error('Method not implemented');
  }

  async incrementExerciseSwaps(_userId) {
    throw new Error('Method not implemented');
  }

  async resetExerciseSwaps(_userId) {
    throw new Error('Method not implemented');
  }
}
