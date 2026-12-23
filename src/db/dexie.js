import Dexie from 'dexie';
import { localDayKey } from '../lib/dates.js';

export const db = new Dexie('ShipShape');

db.version(1).stores({
  trackers: 'id, name, type',
  todos: 'id, title, dueDate, done, goalId, createdAt',
  hobbies: 'id, name',
  routines: 'id, title, hobbyId, createdAt',
  logs: 'id, sourceType, sourceId, timestampUTC, dayKey, [sourceType+sourceId], [dayKey+sourceType]',
  goals: 'id, title, deadline',
  nutritionGoals: 'id, effectiveFrom',
  foodEntries: 'id, name, mealSlot, timestampUTC, dayKey, savedFoodId',
  savedFoods: 'id, name',
  dayOverrides: 'dayKey, type',
  rotations: 'id, startDate',
  settings: 'id'
});

export const makeId = () => crypto.randomUUID();

export async function ensureDefaults() {
  const settings = await db.settings.get('main');
  if (!settings) {
    await db.settings.put({
      id: 'main', waterTarget: 8, calorieTarget: 2200, proteinTarget: 140,
      theme: 'dark', lastBackupAt: null
    });
  }
  if ((await db.nutritionGoals.count()) === 0) {
    await db.nutritionGoals.add({
      id: makeId(), calorieTarget: 2200, proteinTarget: 140,
      effectiveFrom: localDayKey()
    });
  }
  if ((await db.savedFoods.count()) === 0) {
    await db.savedFoods.bulkAdd([
      { id: makeId(), name: 'Ship rice bowl', calories: 600, protein: 25, unit: '1 bowl', mealSlotTag: 'lunch' },
      { id: makeId(), name: 'Whey + oats', calories: 320, protein: 30, unit: '1 serving', mealSlotTag: 'breakfast' }
    ]);
  }
}
