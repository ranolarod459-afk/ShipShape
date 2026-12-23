export function nutritionTotals(entries) {
  return entries.reduce((total, entry) => ({
    calories: total.calories + Number(entry.calories || 0) * Number(entry.quantity || 1),
    protein: total.protein + Number(entry.protein || 0) * Number(entry.quantity || 1),
    carbs: total.carbs + Number(entry.carbs || 0) * Number(entry.quantity || 1),
    fat: total.fat + Number(entry.fat || 0) * Number(entry.quantity || 1)
  }), { calories: 0, protein: 0, carbs: 0, fat: 0 });
}

export function remainingIntake(goals, totals) {
  return {
    calories: Number(goals?.calorieTarget || 0) - totals.calories,
    protein: Number(goals?.proteinTarget || 0) - totals.protein,
    carbs: goals?.carbTarget == null ? null : Number(goals.carbTarget) - totals.carbs,
    fat: goals?.fatTarget == null ? null : Number(goals.fatTarget) - totals.fat
  };
}
