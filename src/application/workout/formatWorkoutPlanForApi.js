export function formatWorkoutPlanForApi(plan) {
  if (!plan) return null;

  return {
    id: plan.id,
    userId: plan.userId,
    status: plan.status,
    profileSnapshot: plan.profileSnapshot ?? null,
    summary: plan.summary ?? null,
    notes: plan.notes ?? { progression: '', safety: [] },
    sessions: plan.sessions ?? [],
    createdAt: plan.createdAt,
  };
}
