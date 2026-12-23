import { db, makeId } from '../dexie.js';
import { localDayKey } from '../../lib/dates.js';

export const repositories = {
  trackers: { all: () => db.trackers.toArray(), save: (item) => db.trackers.put({ ...item, id: item.id || makeId() }), remove: (id) => db.trackers.delete(id) },
  todos: { all: () => db.todos.toArray(), save: (item) => db.todos.put({ ...item, id: item.id || makeId(), createdAt: item.createdAt || new Date().toISOString() }), remove: (id) => db.todos.delete(id) },
  hobbies: { all: () => db.hobbies.toArray(), save: (item) => db.hobbies.put({ ...item, id: item.id || makeId() }), remove: (id) => db.hobbies.delete(id) },
  routines: { all: () => db.routines.toArray(), save: (item) => db.routines.put({ ...item, id: item.id || makeId(), createdAt: item.createdAt || new Date().toISOString() }), remove: (id) => db.routines.delete(id) },
  logs: {
    all: () => db.logs.toArray(),
    add: (item) => db.logs.add({ ...item, id: item.id || makeId(), timestampUTC: item.timestampUTC || new Date().toISOString(), dayKey: item.dayKey || localDayKey() }),
    remove: (id) => db.logs.delete(id)
  },
  goals: { all: () => db.goals.toArray(), save: (item) => db.goals.put({ ...item, id: item.id || makeId() }), remove: (id) => db.goals.delete(id) },
  foods: { all: () => db.foodEntries.toArray(), save: (item) => db.foodEntries.put({ ...item, id: item.id || makeId(), timestampUTC: item.timestampUTC || new Date().toISOString(), dayKey: item.dayKey || localDayKey() }), remove: (id) => db.foodEntries.delete(id) },
  savedFoods: { all: () => db.savedFoods.toArray(), save: (item) => db.savedFoods.put({ ...item, id: item.id || makeId() }), remove: (id) => db.savedFoods.delete(id) }
};
