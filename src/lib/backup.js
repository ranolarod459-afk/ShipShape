import { db } from '../db/dexie.js';

const tables = ['trackers', 'todos', 'hobbies', 'routines', 'logs', 'goals', 'nutritionGoals', 'foodEntries', 'savedFoods', 'dayOverrides', 'rotations', 'settings'];

export async function exportBackup() {
  const data = {};
  for (const name of tables) data[name] = await db.table(name).toArray();
  return { app: 'ShipShape', version: 1, exportedAt: new Date().toISOString(), data };
}

export async function importBackup(backup) {
  if (backup?.app !== 'ShipShape' || backup?.version !== 1 || !backup.data || typeof backup.data !== 'object') {
    throw new Error('This file is not a supported ShipShape backup.');
  }
  await db.transaction('rw', tables.map((name) => db.table(name)), async () => {
    for (const name of tables) {
      if (!Array.isArray(backup.data[name])) throw new Error(`Backup is missing the ${name} data.`);
    }
    for (const name of tables) await db.table(name).clear();
    for (const name of tables) await db.table(name).bulkAdd(backup.data[name]);
  });
}
