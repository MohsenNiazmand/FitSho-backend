export function formatDietPlanForApi(plan) {
  if (!plan) {
    return plan;
  }

  return {
    id: plan.id,
    status: plan.status,
    dailyCalorieTarget: plan.dailyCalorieTarget,
    days: plan.days,
    createdAt: plan.createdAt,
  };
}
