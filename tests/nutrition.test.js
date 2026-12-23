import test from 'node:test';
import assert from 'node:assert/strict';
import { nutritionTotals, remainingIntake } from '../src/lib/nutrition.js';

test('nutrition totals account for quantity and missing optional nutrients', () => {
  assert.deepEqual(nutritionTotals([
    { calories: 300, protein: 20, quantity: 2, carbs: 25 },
    { calories: 100, protein: 5 }
  ]), { calories: 700, protein: 45, carbs: 50, fat: 0 });
});

test('remaining intake does not go below zero and supports optional targets', () => {
  assert.deepEqual(remainingIntake({ calorieTarget: 500, proteinTarget: 30 }, {
    calories: 600, protein: 10, carbs: 40, fat: 5
  }), { calories: -100, protein: 20, carbs: null, fat: null });
});

test('remaining intake applies user-defined calorie, protein, carb, and fat targets', () => {
  assert.deepEqual(remainingIntake({ calorieTarget: 2100, proteinTarget: 125, carbTarget: 230, fatTarget: 65 }, {
    calories: 700, protein: 45, carbs: 80, fat: 20
  }), { calories: 1400, protein: 80, carbs: 150, fat: 45 });
});
