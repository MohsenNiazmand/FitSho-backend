export function formatWorkoutProfileForApi(profile) {
  if (!profile) return null;

  return {
    id: profile.id,
    userId: profile.userId,
    disciplines: profile.disciplines ?? [],
    styles: profile.styles ?? {},
    primaryGoal: profile.primaryGoal,
    secondaryGoal: profile.secondaryGoal ?? null,
    level: profile.level,
    daysPerWeek: profile.daysPerWeek,
    sessionMinutes: profile.sessionMinutes,
    location: profile.location,
    equipment: profile.equipment ?? [],
    injuryAreas: profile.injuryAreas ?? [],
    medicalConditions: profile.medicalConditions ?? [],
    injuryNotes: profile.injuryNotes ?? null,
    painLevel: profile.painLevel ?? 0,
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  };
}
