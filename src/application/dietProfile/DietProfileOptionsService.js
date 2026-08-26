import { ACTIVITY_LEVELS, DIETARY_PREFERENCES, GENDERS, GOALS } from './dietProfileOptionsConfig.js';

export class DietProfileOptionsService {
  getOptionsForUser(_user = null) {
    const isPro = this._isProUser(_user);

    return {
      genders: GENDERS,
      goals: GOALS,
      activityLevels: ACTIVITY_LEVELS,
      dietaryPreferences: DIETARY_PREFERENCES.map((item) => ({
        id: item.id,
        label: item.label,
        isAvailable: isPro || item.freeTier !== false,
      })),
    };
  }

  getGoalById(id) {
    return GOALS.find((item) => item.id === id) ?? null;
  }

  getActivityLevelById(id) {
    return ACTIVITY_LEVELS.find((item) => item.id === id) ?? null;
  }

  getGenderById(id) {
    return GENDERS.find((item) => item.id === id) ?? null;
  }

  getDietaryPreferenceById(id) {
    return DIETARY_PREFERENCES.find((item) => item.id === id) ?? null;
  }

  isDietaryPreferenceAvailable(id, user = null) {
    const preference = this.getDietaryPreferenceById(id);
    if (!preference) {
      return false;
    }

    return this._isProUser(user) || preference.freeTier !== false;
  }

  _isProUser(_user) {
    return false;
  }
}
