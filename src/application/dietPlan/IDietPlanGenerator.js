export class IDietPlanGenerator {
  /**
   * @param {{ system: string, user: string }} prompt
   * @returns {Promise<object>} weekly diet plan matching the schema
   */
  // eslint-disable-next-line no-unused-vars
  async generate(prompt) {
    throw new Error('IDietPlanGenerator.generate() must be implemented');
  }
}
