export function formatWorkoutProfileForApi(profile) {
  if (!profile) return null;

  return {
    id: profile.id,
    userId: profile.userId,
    disciplines: profile.disciplines ?? [],
    styles: profile.styles ?? {},
    goal: profile.goal,
    level: profile.level,
    daysPerWeek: profile.daysPerWeek,
    sessionMinutes: profile.sessionMinutes,
    location: profile.location,
    equipment: profile.equipment ?? [],
    injuries: profile.injuries ?? [],
    injuryNotes: profile.injuryNotes ?? null,
    painLevel: profile.painLevel ?? 0,
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  };
}
