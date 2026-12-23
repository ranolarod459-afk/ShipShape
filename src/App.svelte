<script>
  import { onMount } from 'svelte';
  import { registerSW } from 'virtual:pwa-register';
  import { db, ensureDefaults, makeId } from './db/dexie.js';
  import { localDayKey, formatDay, addDays, monthGrid, parseDayKey } from './lib/dates.js';
  import { nutritionTotals, remainingIntake } from './lib/nutrition.js';
  import { isScheduled } from './lib/recurrence.js';
  import { consistencyStats, streakStats } from './lib/streaks.js';
  import { phaseIsActive, rotationPhase } from './lib/rotation.js';
  import { exportBackup, importBackup } from './lib/backup.js';
  import { currentRoute, navigate } from './router.js';

  let route = $state(currentRoute());
  let today = $state(localDayKey());
  let trackers = $state([]);
  let todos = $state([]);
  let hobbies = $state([]);
  let routines = $state([]);
  let logs = $state([]);
  let goals = $state([]);
  let foodEntries = $state([]);
  let savedFoods = $state([]);
  let dayOverrides = $state([]);
  let nutritionGoals = $state([]);
  let settings = $state({ waterTarget: 8, calorieTarget: 2200, proteinTarget: 140, theme: 'dark' });
  let rotation = $state(null);
  let modal = $state('');
  let form = $state({});
  let todoFilter = $state('today');
  let promptInstall = $state(null);
  let installMessage = $state('');
  let toast = $state('');
  let isOnline = $state(typeof navigator === 'undefined' ? true : navigator.onLine);
  let selectedHobbyId = $state(location.hash.split('/')[1] || '');
  let newTodo = $state('');
  let plannerMonth = $state(localDayKey());
  let plannerDay = $state(localDayKey());
  let statsMonth = $state(localDayKey().slice(0, 7));
  let plannerTodoTitle = $state('');
  let fileInput = $state();

  let phaseInfo = $derived(rotationPhase(rotation, today));
  let activePhase = $derived(phaseInfo?.phase || null);
  let dayOverride = $derived(dayOverrides.find((item) => item.dayKey === today));
  let selectedDayOverride = $derived(dayOverrides.find((item) => item.dayKey === plannerDay));
  let selectedDayPhase = $derived(rotationPhase(rotation, plannerDay));
  let selectedDayRoutines = $derived(routines.filter((item) => phaseIsActive(item, selectedDayPhase?.phase || null) && isScheduled(item.recurrence, plannerDay)).map((routine) => ({
    ...routine,
    done: logs.some((item) => item.dayKey === plannerDay && item.sourceType === 'routine' && item.sourceId === routine.id)
  })));
  let selectedDayHobbies = $derived(hobbies.filter((item) => phaseIsActive(item, selectedDayPhase?.phase || null)));
  let selectedDayLogs = $derived(logs.filter((item) => item.dayKey === plannerDay));
  let selectedDayTodos = $derived(todos.filter((item) => item.dueDate === plannerDay || (!item.dueDate && plannerDay === today)));
  let selectedDayFoodTotals = $derived(nutritionTotals(foodEntries.filter((item) => item.dayKey === plannerDay)));
  let selectedDayNutritionGoal = $derived(nutritionGoalForDay(plannerDay));
  let selectedDayRemaining = $derived(remainingIntake(selectedDayNutritionGoal, selectedDayFoodTotals));
  let plannerMonthLabel = $derived(new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(parseDayKey(`${plannerMonth.slice(0, 7)}-01`)));
  let plannerDays = $derived(monthGrid(plannerMonth).map((dayKey) => {
    const phase = rotationPhase(rotation, dayKey);
    const scheduledRoutines = routines.filter((item) => phaseIsActive(item, phase?.phase || null) && isScheduled(item.recurrence, dayKey));
    const completedRoutines = scheduledRoutines.filter((routine) => logs.some((item) => item.dayKey === dayKey && item.sourceType === 'routine' && item.sourceId === routine.id));
    return {
      dayKey,
      phase,
      isCurrentMonth: dayKey.slice(0, 7) === plannerMonth.slice(0, 7),
      isToday: dayKey === today,
      routineCount: completedRoutines.length,
      routineTotal: scheduledRoutines.length,
      todoCount: todos.filter((item) => !item.done && item.dueDate === dayKey).length,
      override: dayOverrides.find((item) => item.dayKey === dayKey)
    };
  }));
  let dayFoods = $derived(foodEntries.filter((item) => item.dayKey === today));
  let totals = $derived(nutritionTotals(dayFoods));
  let activeNutritionGoal = $derived(nutritionGoals.filter((item) => item.effectiveFrom <= today).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0] || {
    calorieTarget: settings.calorieTarget, proteinTarget: settings.proteinTarget
  });
  let remaining = $derived(remainingIntake(activeNutritionGoal, totals));
  let nutritionMetrics = $derived([
    { label: 'Calories', value: remaining.calories, goal: activeNutritionGoal.calorieTarget, consumed: totals.calories, unit: '' },
    { label: 'Protein', value: remaining.protein, goal: activeNutritionGoal.proteinTarget, consumed: totals.protein, unit: 'g', amber: true },
    ...(remaining.carbs === null ? [] : [{ label: 'Carbs', value: remaining.carbs, goal: activeNutritionGoal.carbTarget, consumed: totals.carbs, unit: 'g' }]),
    ...(remaining.fat === null ? [] : [{ label: 'Fat', value: remaining.fat, goal: activeNutritionGoal.fatTarget, consumed: totals.fat, unit: 'g', amber: true }])
  ]);
  let activeRoutines = $derived(routines.filter((item) => phaseIsActive(item, activePhase) && isScheduled(item.recurrence, today)));
  let activeTrackers = $derived(trackers.filter((item) => phaseIsActive(item, activePhase)));
  let activeHobbies = $derived(hobbies.filter((item) => phaseIsActive(item, activePhase)));
  let todayLogs = $derived(logs.filter((item) => item.dayKey === today));
  let todayTodos = $derived(todos.filter((item) => !item.done && (!item.dueDate || item.dueDate <= today)));
  let selectedHobby = $derived(hobbies.find((item) => item.id === selectedHobbyId));
  let isIosDevice = $derived(/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  let pageTitle = $derived(({ today: 'Today', nutrition: 'Nutrition', hobbies: 'Hobbies', hobby: selectedHobby?.name || 'Hobby', routines: 'Routines', todos: 'Todos', more: 'More', goals: 'Goals', planner: 'Planner', stats: 'Stats', settings: 'Settings', download: 'Download' })[route] || 'Today');
  let visibleTodos = $derived(todos.filter((item) => {
    if (todoFilter === 'done') return item.done;
    if (todoFilter === 'upcoming') return !item.done && item.dueDate && item.dueDate > today;
    return !item.done && (!item.dueDate || item.dueDate <= today);
  }).sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999')));
  let waterCount = $derived(todayLogs.filter((item) => item.sourceType === 'tracker' && item.sourceId === '__water__').reduce((sum, item) => sum + Number(item.amount || 1), 0));
  let sleepLog = $derived(todayLogs.find((item) => item.sourceType === 'tracker' && item.sourceId === '__sleep__'));
  let moodLog = $derived(todayLogs.find((item) => item.sourceType === 'tracker' && item.sourceId === '__mood__'));
  let completedRoutines = $derived(activeRoutines.filter((routine) => todayLogs.some((item) => item.sourceType === 'routine' && item.sourceId === routine.id)).length);
  let backupDaysOld = $derived(settings.lastBackupAt ? Math.floor((Date.now() - new Date(settings.lastBackupAt).getTime()) / 86400000) : null);
  let nutritionConsistency = $derived(streakStats({
    logs: foodEntries.map((entry) => ({ dayKey: entry.dayKey })),
    recurrence: { type: 'daily' }, overrides: dayOverrides, today
  }).consistency);
  let statsStartDay = $derived(`${statsMonth}-01`);
  let statsEndDay = $derived((() => {
    const [year, month] = statsMonth.split('-').map(Number);
    const lastDay = localDayKey(new Date(year, month, 0, 12));
    return statsStartDay <= today && today < lastDay ? today : lastDay;
  })());
  let statsMonthDays = $derived((() => {
    let count = 0;
    for (let day = statsStartDay; day <= statsEndDay; day = addDays(day, 1)) count += 1;
    return Math.max(1, count);
  })());
  let statsMonthLabel = $derived(new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(parseDayKey(statsStartDay)));
  let statsFoods = $derived(foodEntries.filter((item) => item.dayKey >= statsStartDay && item.dayKey <= statsEndDay));
  let statsNutritionTotals = $derived(nutritionTotals(statsFoods));
  let statsAverageTargets = $derived((() => {
    let calorieTarget = 0;
    let proteinTarget = 0;
    let carbTarget = 0;
    let carbTargetDays = 0;
    for (let day = statsStartDay; day <= statsEndDay; day = addDays(day, 1)) {
      const effective = nutritionGoals.filter((item) => item.effectiveFrom <= day).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
      calorieTarget += Number(effective?.calorieTarget || settings.calorieTarget);
      proteinTarget += Number(effective?.proteinTarget || settings.proteinTarget);
      if (effective?.carbTarget != null) {
        carbTarget += Number(effective.carbTarget);
        carbTargetDays += 1;
      }
    }
    return {
      calories: Math.round(calorieTarget / statsMonthDays),
      protein: Math.round(proteinTarget / statsMonthDays),
      carbs: carbTargetDays ? Math.round(carbTarget / carbTargetDays) : null
    };
  })());
  let statsFoodConsistency = $derived(consistencyForPeriod(
    statsFoods.map((item) => ({ dayKey: item.dayKey })),
    { type: 'daily' }, null, statsStartDay, statsEndDay
  ));
  let statsTodos = $derived(todos.filter((item) => item.createdAt?.slice(0, 10) >= statsStartDay && item.createdAt?.slice(0, 10) <= statsEndDay));
  let statsCompletedTodos = $derived(todos.filter((item) => item.done && (item.doneAt?.slice(0, 10) || item.createdAt?.slice(0, 10)) >= statsStartDay && (item.doneAt?.slice(0, 10) || item.createdAt?.slice(0, 10)) <= statsEndDay));
  let statsLogCount = $derived(logs.filter((item) => item.dayKey >= statsStartDay && item.dayKey <= statsEndDay).length);
  let statsCare = $derived((() => {
    const careLogs = logs.filter((item) => item.dayKey >= statsStartDay && item.dayKey <= statsEndDay);
    const water = careLogs.filter((item) => item.sourceId === '__water__').reduce((sum, item) => sum + Number(item.amount || 1), 0);
    const sleepEntries = careLogs.filter((item) => item.sourceId === '__sleep__' && item.duration);
    const sleepHours = sleepEntries.reduce((sum, item) => sum + Number(item.duration), 0) / 60;
    return { water, averageSleep: sleepEntries.length ? (sleepHours / sleepEntries.length).toFixed(1) : null };
  })());
  let statsPhaseDays = $derived((() => {
    const days = { sea: 0, home: 0 };
    for (let day = statsStartDay; day <= statsEndDay; day = addDays(day, 1)) {
      const phase = rotationPhase(rotation, day)?.phase;
      if (phase === 'sea' || phase === 'home') days[phase] += 1;
    }
    return days;
  })());
  let statsHobbies = $derived(hobbies.map((hobby) => ({
    ...hobby,
    ...consistencyForPeriod(
      logsFor('hobby', hobby.id),
      { type: 'weekly', timesPerWeek: hobby.targetFrequency },
      hobby.phaseActive,
      laterDay(statsStartDay, hobby.createdAt?.slice(0, 10) || statsStartDay),
      statsEndDay
    ),
    sessions: logsFor('hobby', hobby.id).filter((item) => item.dayKey >= statsStartDay && item.dayKey <= statsEndDay).length
  })));
  let statsRoutines = $derived(routines.map((routine) => ({
    ...routine,
    ...consistencyForPeriod(
      logsFor('routine', routine.id),
      routine.recurrence,
      routine.phaseActive,
      laterDay(statsStartDay, routine.createdAt?.slice(0, 10) || statsStartDay),
      statsEndDay
    )
  })));
  let statsTrackers = $derived(trackers.map((tracker) => ({
    ...tracker,
    ...consistencyForPeriod(
      logsFor('tracker', tracker.id),
      { type: 'daily' },
      tracker.phaseActive,
      statsStartDay,
      statsEndDay
    ),
    count: logsFor('tracker', tracker.id).filter((item) => item.dayKey >= statsStartDay && item.dayKey <= statsEndDay).length
  })));
  let activeRoutineRows = $derived(activeRoutines.map((routine) => ({
    ...routine,
    done: todayLogs.some((item) => item.sourceType === 'routine' && item.sourceId === routine.id)
  })));
  let activeHobbyCards = $derived(activeHobbies.map((hobby) => ({
    ...hobby,
    stats: statsFor('hobby', hobby.id, { type: 'weekly', timesPerWeek: hobby.targetFrequency }, hobby.createdAt, hobby.phaseActive)
  })));
  let allHobbyCards = $derived(hobbies.map((hobby) => ({
    ...hobby,
    stats: statsFor('hobby', hobby.id, { type: 'weekly', timesPerWeek: hobby.targetFrequency }, hobby.createdAt, hobby.phaseActive)
  })));
  let mealGroups = $derived(['breakfast', 'lunch', 'dinner', 'snack'].map((meal) => {
    const entries = dayFoods.filter((entry) => entry.mealSlot === meal);
    return { meal, entries, totals: nutritionTotals(entries) };
  }));
  let hobbyView = $derived(selectedHobby ? {
    logs: logsFor('hobby', selectedHobby.id).sort((a, b) => b.dayKey.localeCompare(a.dayKey)),
    stats: statsFor('hobby', selectedHobby.id, { type: 'weekly', timesPerWeek: selectedHobby.targetFrequency }, selectedHobby.createdAt, selectedHobby.phaseActive)
  } : null);

  $effect(() => {
    if (settings.theme) document.documentElement.dataset.theme = settings.theme;
  });

  onMount(() => {
    const onHashChange = () => {
      route = currentRoute();
      selectedHobbyId = location.hash.split('/')[1] || '';
      refresh();
    };
    const onInstallPrompt = (event) => {
      event.preventDefault();
      promptInstall = event;
    };
    const onConnectivityChange = () => { isOnline = navigator.onLine; };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    window.addEventListener('online', onConnectivityChange);
    window.addEventListener('offline', onConnectivityChange);
    registerSW({ immediate: true });
    ensureDefaults().then(refresh).catch((error) => showToast(`Could not open local data: ${error.message}`));
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
      window.removeEventListener('online', onConnectivityChange);
      window.removeEventListener('offline', onConnectivityChange);
    };
  });

  async function refresh() {
    today = localDayKey();
    [trackers, todos, hobbies, routines, logs, goals, foodEntries, savedFoods, dayOverrides, nutritionGoals, settings, rotation] = await Promise.all([
      db.trackers.toArray(), db.todos.toArray(), db.hobbies.toArray(), db.routines.toArray(), db.logs.toArray(),
      db.goals.toArray(), db.foodEntries.toArray(), db.savedFoods.toArray(), db.dayOverrides.toArray(),
      db.nutritionGoals.toArray(), db.settings.get('main'), db.rotations.orderBy('startDate').last()
    ]);
    if (settings?.theme) document.documentElement.dataset.theme = settings.theme;
  }

  function showToast(message) {
    toast = message;
  }

  async function perform(action, successMessage) {
    try {
      await action();
      await refresh();
      if (successMessage) showToast(successMessage);
    } catch (error) {
      showToast(`Not saved: ${error.message}`);
    }
  }

  function openModal(kind, item = {}) {
    modal = kind;
    form = { ...item };
    if (kind === 'food' && !item.id) Object.assign(form, { mealSlot: 'lunch', quantity: 1, dayKey: item.dayKey || today, calories: 0, protein: 0 });
    if (kind === 'tracker' && !item.id) Object.assign(form, { icon: '✦', color: '#22d3ee', type: 'counter', target: 1, unit: 'times', phaseSea: true, phaseHome: true });
    if (kind === 'hobby' && !item.id) Object.assign(form, { icon: '✦', color: '#22d3ee', targetFrequency: 3, timeGoal: '', goalId: '', phaseSea: true, phaseHome: true });
    if (kind === 'routine' && !item.id) Object.assign(form, { recurrenceType: 'daily', timesPerWeek: 3, days: [], phaseSea: true, phaseHome: true });
    if (kind === 'todo' && !item.id) Object.assign(form, { dueDate: item.dueDate || (route === 'planner' ? plannerDay : today), goalId: '' });
    if (kind === 'goal' && !item.id) Object.assign(form, { currentValue: 0, targetValue: 1, unit: 'times', deadline: '' });
    if (kind === 'savedFood' && !item.id) Object.assign(form, { calories: 0, protein: 0, unit: '1 serving', mealSlotTag: 'snack' });
    if (kind === 'dayOverride') Object.assign(form, { dayKey: item.dayKey || plannerDay, type: item.type || 'rest', reason: item.reason || '' });
    if (kind === 'rotation' && !item.id) Object.assign(form, {
      startDate: today, seaDays: 42, homeDays: 42,
      lengthDays: Number(rotation?.lengthDays || 84)
    });
    if (kind === 'settings') Object.assign(form, {
      ...settings,
      carbTarget: activeNutritionGoal.carbTarget ?? '',
      fatTarget: activeNutritionGoal.fatTarget ?? '',
      startDate: rotation?.startDate || '',
      seaDays: rotation?.pattern.find((item) => item.phase === 'sea')?.days || 42,
      homeDays: rotation?.pattern.find((item) => item.phase === 'home')?.days || 42,
      ...item
    });
    if (kind === 'nutritionGoals') Object.assign(form, {
      calorieTarget: activeNutritionGoal.calorieTarget || settings.calorieTarget || 2200,
      proteinTarget: activeNutritionGoal.proteinTarget || settings.proteinTarget || 140,
      carbTarget: activeNutritionGoal.carbTarget ?? settings.carbTarget ?? '',
      fatTarget: activeNutritionGoal.fatTarget ?? settings.fatTarget ?? ''
    });
  }

  function closeModal() { modal = ''; form = {}; }

  async function submitModal(event) {
    event.preventDefault();
    const value = { ...form };
    const kind = modal;
    const action = async () => {
      if (kind === 'food') {
        if (!value.name?.trim()) throw new Error('Enter a food name.');
        await db.foodEntries.put({
          id: value.id || makeId(), name: value.name.trim(), calories: Number(value.calories || 0),
          protein: Number(value.protein || 0), carbs: optionalNumber(value.carbs), fat: optionalNumber(value.fat),
          quantity: Number(value.quantity || 1), mealSlot: value.mealSlot || 'snack',
          dayKey: value.dayKey || today, timestampUTC: value.timestampUTC || new Date().toISOString(), savedFoodId: value.savedFoodId || null
        });
      } else if (kind === 'hobby') {
        if (!value.name?.trim()) throw new Error('Enter a hobby name.');
        await db.hobbies.put({
          id: value.id || makeId(), name: value.name.trim(), icon: value.icon || '✦',
          color: value.color || '#22d3ee', targetFrequency: Number(value.targetFrequency || 1),
          timeGoal: optionalNumber(value.timeGoal), phaseActive: { sea: !!value.phaseSea, home: !!value.phaseHome },
          goalId: value.goalId || null, createdAt: value.createdAt || new Date().toISOString()
        });
      } else if (kind === 'tracker') {
        if (!value.name?.trim()) throw new Error('Enter a tracker name.');
        await db.trackers.put({
          id: value.id || makeId(), name: value.name.trim(), icon: value.icon || '✦',
          color: value.color || '#22d3ee', type: value.type || 'counter',
          target: Number(value.target || 1), unit: value.unit || 'times',
          phaseActive: { sea: !!value.phaseSea, home: !!value.phaseHome }
        });
      } else if (kind === 'routine') {
        if (!value.title?.trim()) throw new Error('Enter a routine name.');
        const recurrence = value.recurrenceType === 'days'
          ? { type: 'days', days: (value.days || []).map(Number) }
          : value.recurrenceType === 'weekly'
            ? { type: 'weekly', timesPerWeek: Number(value.timesPerWeek || 1) }
            : { type: 'daily' };
        await db.routines.put({
          id: value.id || makeId(), title: value.title.trim(), hobbyId: value.hobbyId || null,
          recurrence, phaseActive: { sea: !!value.phaseSea, home: !!value.phaseHome },
          createdAt: value.createdAt || new Date().toISOString()
        });
      } else if (kind === 'todo') {
        if (!value.title?.trim()) throw new Error('Enter a task.');
        const existing = value.id ? await db.todos.get(value.id) : null;
        await db.transaction('rw', db.todos, db.goals, async () => {
          await db.todos.put({
            id: value.id || makeId(), title: value.title.trim(), dueDate: value.dueDate || null,
            done: existing?.done || false, doneAt: existing?.doneAt || null,
            goalId: value.goalId || null, createdAt: value.createdAt || new Date().toISOString()
          });
          if (existing?.done && existing.goalId !== (value.goalId || null)) {
            await adjustGoalProgress(existing.goalId, -1);
            await adjustGoalProgress(value.goalId || null, 1);
          }
        });
      } else if (kind === 'goal') {
        if (!value.title?.trim() || Number(value.targetValue) <= 0) throw new Error('Add a title and a target greater than zero.');
        await db.goals.put({
          id: value.id || makeId(), title: value.title.trim(), targetValue: Number(value.targetValue),
          currentValue: Number(value.currentValue || 0), unit: value.unit || '', deadline: value.deadline || null
        });
      } else if (kind === 'savedFood') {
        if (!value.name?.trim()) throw new Error('Enter a food name.');
        await db.savedFoods.put({
          id: value.id || makeId(), name: value.name.trim(), calories: Number(value.calories || 0),
          protein: Number(value.protein || 0), carbs: optionalNumber(value.carbs), fat: optionalNumber(value.fat),
          unit: value.unit || '1 serving', mealSlotTag: value.mealSlotTag || null
        });
      } else if (kind === 'settings') {
        const nextSettings = {
          ...settings, waterTarget: Number(value.waterTarget || 8),
          calorieTarget: Number(value.calorieTarget || 2200), proteinTarget: Number(value.proteinTarget || 140),
          carbTarget: optionalNumber(value.carbTarget), fatTarget: optionalNumber(value.fatTarget),
          theme: value.theme || 'dark'
        };
        await db.settings.put(nextSettings);
        await saveNutritionGoalRecord(nextSettings);
        if (value.startDate && Number(value.seaDays) > 0 && Number(value.homeDays) > 0) {
          await db.rotations.put({
            id: rotation?.id || makeId(), startDate: value.startDate, lengthDays: Number(value.seaDays) + Number(value.homeDays),
            pattern: [{ phase: 'sea', days: Number(value.seaDays) }, { phase: 'home', days: Number(value.homeDays) }]
          });
        }
      } else if (kind === 'nutritionGoals') {
        const calorieTarget = Number(value.calorieTarget);
        const proteinTarget = Number(value.proteinTarget);
        const carbTarget = optionalNumber(value.carbTarget);
        const fatTarget = optionalNumber(value.fatTarget);
        if (!Number.isFinite(calorieTarget) || calorieTarget <= 0 || !Number.isFinite(proteinTarget) || proteinTarget <= 0) {
          throw new Error('Calories and protein targets must be greater than zero.');
        }
        if ((carbTarget !== undefined && (!Number.isFinite(carbTarget) || carbTarget < 0)) ||
            (fatTarget !== undefined && (!Number.isFinite(fatTarget) || fatTarget < 0))) {
          throw new Error('Optional macro targets must be zero or greater.');
        }
        await saveNutritionTargets({ calorieTarget, proteinTarget, carbTarget, fatTarget });
      } else if (kind === 'dayOverride') {
        if (!value.dayKey || !['rest', 'offPlan', 'excused'].includes(value.type)) throw new Error('Choose a valid day marker.');
        await db.dayOverrides.put({
          dayKey: value.dayKey, type: value.type, reason: value.reason?.trim() || ''
        });
      }
    };
    await perform(action, kind === 'food' ? 'Food saved' : 'Saved offline');
    closeModal();
  }

  function optionalNumber(value) {
    return value === '' || value == null ? undefined : Number(value);
  }

  async function saveNutritionTargets(values) {
    const nextSettings = {
      ...settings,
      calorieTarget: Number(values.calorieTarget),
      proteinTarget: Number(values.proteinTarget),
      carbTarget: optionalNumber(values.carbTarget),
      fatTarget: optionalNumber(values.fatTarget)
    };
    await db.settings.put(nextSettings);
    await saveNutritionGoalRecord(nextSettings);
  }

  async function saveNutritionGoalRecord(values) {
    const sameDayGoal = await db.nutritionGoals.where('effectiveFrom').equals(today).first();
    await db.nutritionGoals.put({
      id: sameDayGoal?.id || makeId(),
      calorieTarget: Number(values.calorieTarget),
      proteinTarget: Number(values.proteinTarget),
      carbTarget: optionalNumber(values.carbTarget),
      fatTarget: optionalNumber(values.fatTarget),
      effectiveFrom: today
    });
  }

  async function logFood(food) {
    await perform(() => db.foodEntries.add({
      id: makeId(), name: food.name, calories: Number(food.calories || 0), protein: Number(food.protein || 0),
      carbs: food.carbs, fat: food.fat, quantity: 1, mealSlot: food.mealSlotTag || 'snack',
      savedFoodId: food.id, timestampUTC: new Date().toISOString(), dayKey: today
    }), `${food.name} added`);
  }

  async function logSource(sourceType, sourceId, extra = {}, dayKey = today) {
    await perform(() => db.logs.add({
      id: makeId(), sourceType, sourceId, timestampUTC: new Date().toISOString(), dayKey, ...extra
    }), dayKey === today ? 'Logged for today' : `Logged for ${formatDay(dayKey)}`);
  }

  async function toggleRoutine(routine, dayKey = today) {
    const existing = logs.find((item) => item.dayKey === dayKey && item.sourceType === 'routine' && item.sourceId === routine.id);
    if (existing) await perform(() => db.logs.delete(existing.id), 'Routine unchecked');
    else await logSource('routine', routine.id, {}, dayKey);
  }

  async function addQuickTodo(dayKey = today) {
    const title = (dayKey === today ? newTodo : plannerTodoTitle).trim();
    if (!title) return;
    if (dayKey === today) newTodo = '';
    else plannerTodoTitle = '';
    await perform(() => db.todos.add({ id: makeId(), title, dueDate: dayKey, done: false, createdAt: new Date().toISOString() }), 'Task added');
  }

  async function toggleTodo(todo) {
    await perform(() => db.transaction('rw', db.todos, db.goals, async () => {
      const done = !todo.done;
      await db.todos.update(todo.id, { done, doneAt: done ? new Date().toISOString() : null });
      await adjustGoalProgress(todo.goalId, done ? 1 : -1);
    }), todo.done ? 'Task reopened' : 'Task completed');
  }

  async function adjustGoalProgress(goalId, amount) {
    if (!goalId || !amount) return;
    const goal = await db.goals.get(goalId);
    if (goal) await db.goals.update(goalId, { currentValue: Math.max(0, Number(goal.currentValue || 0) + amount) });
  }

  async function deleteTodo(todo) {
    if (!confirm(`Delete ${todo.title}?`)) return;
    await perform(() => db.transaction('rw', db.todos, db.goals, async () => {
      await db.todos.delete(todo.id);
      if (todo.done) await adjustGoalProgress(todo.goalId, -1);
    }), 'Task deleted');
  }

  async function deleteHobby(hobby) {
    if (!confirm(`Delete ${hobby.name} and its logged sessions?`)) return;
    await perform(() => db.transaction('rw', db.hobbies, db.logs, db.routines, db.goals, async () => {
      const sessions = await db.logs.where('[sourceType+sourceId]').equals(['hobby', hobby.id]).toArray();
      await db.hobbies.delete(hobby.id);
      await db.logs.where('[sourceType+sourceId]').equals(['hobby', hobby.id]).delete();
      await db.routines.where('hobbyId').equals(hobby.id).modify({ hobbyId: null });
      for (const session of sessions) await adjustGoalProgress(session.goalId, -1);
    }), 'Hobby and sessions deleted');
  }

  async function deleteDayOverride(dayKey) {
    await perform(() => db.dayOverrides.delete(dayKey), 'Day marker removed');
  }

  async function deleteActivityLog(entry) {
    if (entry.sourceType !== 'hobby') {
      await deleteEntry(entry.id, 'logs', statsLogLabel(entry));
      return;
    }
    await deleteHobbySession(entry);
  }

  function changePlannerMonth(amount) {
    const [year, month] = plannerMonth.split('-').map(Number);
    const date = new Date(year, month - 1 + amount, 1, 12);
    plannerMonth = localDayKey(date);
  }

  function changeStatsMonth(amount) {
    const [year, month] = statsMonth.split('-').map(Number);
    const date = new Date(year, month - 1 + amount, 1, 12);
    statsMonth = localDayKey(date).slice(0, 7);
  }

  async function setOverride(type) {
    const action = async () => {
      if (!type) await db.dayOverrides.delete(today);
      else await db.dayOverrides.put({ dayKey: today, type, reason: type === 'offPlan' ? 'Marked off plan' : '' });
    };
    await perform(action, type ? `${type === 'rest' ? 'Rest' : type === 'offPlan' ? 'Off-plan' : 'Excused'} day marked` : 'Day marker removed');
  }

  async function logWater() {
    await logSource('tracker', '__water__', { amount: 1 });
  }

  async function logTracker(tracker) {
    const existing = todayLogs.find((item) => item.sourceType === 'tracker' && item.sourceId === tracker.id);
    if (tracker.type === 'check' && existing) {
      await perform(() => db.logs.delete(existing.id), 'Tracker unchecked');
      return;
    }
    let duration;
    if (tracker.type === 'timer') {
      const minutes = prompt(`Minutes for ${tracker.name}`, '15');
      if (minutes === null) return;
      if (!Number.isFinite(Number(minutes)) || Number(minutes) < 0) {
        showToast('Enter a valid number of minutes.');
        return;
      }
      duration = Number(minutes);
    }
    await logSource('tracker', tracker.id, tracker.type === 'counter' ? { amount: 1 } : duration === undefined ? {} : { duration });
  }

  function trackerReadout(tracker) {
    const entries = todayLogs.filter((item) => item.sourceType === 'tracker' && item.sourceId === tracker.id);
    if (tracker.type === 'check') return entries.length ? 'Done today' : 'Tap to log';
    if (tracker.type === 'timer') return `${entries.reduce((sum, item) => sum + Number(item.duration || 0), 0)} min today`;
    const count = entries.reduce((sum, item) => sum + Number(item.amount || 1), 0);
    return `${count} / ${tracker.target} ${tracker.unit}`;
  }

  async function setMood() {
    const mood = prompt('How are you feeling? (e.g. steady, good, low)');
    if (!mood?.trim()) return;
    const existing = todayLogs.find((item) => item.sourceType === 'tracker' && item.sourceId === '__mood__');
    await perform(() => existing
      ? db.logs.update(existing.id, { note: mood.trim() })
      : db.logs.add({ id: makeId(), sourceType: 'tracker', sourceId: '__mood__', note: mood.trim(), dayKey: today, timestampUTC: new Date().toISOString() }),
    'Mood saved');
  }

  async function setSleep() {
    const hours = prompt('Hours of sleep', '7.5');
    if (hours === null) return;
    if (!Number.isFinite(Number(hours)) || Number(hours) < 0) {
      showToast('Enter a valid number of sleep hours.');
      return;
    }
    const existing = todayLogs.find((item) => item.sourceType === 'tracker' && item.sourceId === '__sleep__');
    await perform(() => existing
      ? db.logs.update(existing.id, { duration: Number(hours) * 60 })
      : db.logs.add({ id: makeId(), sourceType: 'tracker', sourceId: '__sleep__', duration: Number(hours) * 60, dayKey: today, timestampUTC: new Date().toISOString() }),
    'Sleep saved');
  }

  async function saveDayKey(entry, kind) {
    const dayKey = prompt('Assign this entry to a local day (YYYY-MM-DD)', entry.dayKey);
    if (!dayKey) return;
    const parsedDate = new Date(`${dayKey}T12:00:00`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey) || !Number.isFinite(parsedDate.getTime()) || localDayKey(parsedDate) !== dayKey) {
      showToast('Enter a valid local date in YYYY-MM-DD format.');
      return;
    }
    await perform(() => db.table(kind).update(entry.id, { dayKey }), 'Entry date corrected');
  }

  async function deleteEntry(id, kind, label) {
    if (!confirm(`Delete ${label}?`)) return;
    await perform(() => db.table(kind).delete(id), 'Deleted');
  }

  async function deleteTracker(tracker) {
    if (!confirm(`Delete ${tracker.name} and its logs?`)) return;
    await perform(() => db.transaction('rw', db.trackers, db.logs, async () => {
      await db.trackers.delete(tracker.id);
      await db.logs.where('[sourceType+sourceId]').equals(['tracker', tracker.id]).delete();
    }), 'Tracker and logs deleted');
  }

  async function logHobby(hobby) {
    await perform(() => db.transaction('rw', db.logs, db.goals, async () => {
      await db.logs.add({
        id: makeId(), sourceType: 'hobby', sourceId: hobby.id, goalId: hobby.goalId || null,
        timestampUTC: new Date().toISOString(), dayKey: today
      });
      await adjustGoalProgress(hobby.goalId, 1);
    }), `${hobby.name} session logged`);
  }

  async function logHobbyForDay(hobby, dayKey) {
    await perform(() => db.transaction('rw', db.logs, db.goals, async () => {
      await db.logs.add({
        id: makeId(), sourceType: 'hobby', sourceId: hobby.id, goalId: hobby.goalId || null,
        timestampUTC: new Date().toISOString(), dayKey
      });
      await adjustGoalProgress(hobby.goalId, 1);
    }), `${hobby.name} session logged`);
  }

  async function deleteHobbySession(entry) {
    if (!confirm('Delete this hobby session?')) return;
    await perform(() => db.transaction('rw', db.logs, db.goals, async () => {
      await db.logs.delete(entry.id);
      await adjustGoalProgress(entry.goalId, -1);
    }), 'Session deleted');
  }

  async function editLogNote(entry) {
    const note = prompt('Optional note for this log', entry.note || '');
    if (note === null) return;
    await perform(() => db.logs.update(entry.id, { note: note.trim() || null }), 'Log note saved');
  }

  async function exportData() {
    try {
      const backup = await exportBackup();
      const backupAt = new Date().toISOString();
      backup.data.settings = backup.data.settings.map((item) => item.id === 'main' ? { ...item, lastBackupAt: backupAt } : item);
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `shipshape-backup-${today}.json`;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      await db.settings.update('main', { lastBackupAt: backupAt });
      await refresh();
      showToast('Backup downloaded');
    } catch (error) {
      showToast(`Export failed: ${error.message}`);
    }
  }

  async function restoreData(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const backup = JSON.parse(await file.text());
      if (!confirm('Restore this backup? It will replace all ShipShape data on this device.')) return;
      await importBackup(backup);
      await refresh();
      showToast('Backup restored');
    } catch (error) {
      showToast(`Import failed: ${error.message}`);
    } finally {
      input.value = '';
    }
  }

  async function installApp() {
    if (promptInstall) {
      try {
        await promptInstall.prompt();
        const result = await promptInstall.userChoice;
        installMessage = result.outcome === 'accepted'
          ? 'ShipShape is being installed. Find its icon on your home screen.'
          : 'Installation was cancelled. You can try again from your browser menu.';
      } catch (error) {
        installMessage = `The browser could not open its install prompt: ${error.message}`;
      } finally {
        promptInstall = null;
      }
    } else if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) {
      installMessage = 'ShipShape is already installed on this device.';
    } else if (isIosDevice) {
      installMessage = 'iPhone requires Safari’s Add to Home Screen action: tap Share in Safari, choose “Add to Home Screen”, then tap Add.';
    } else {
      installMessage = 'This browser did not offer an install prompt. Open its menu and choose “Install app” or “Add to Home screen”.';
    }
  }

  function openHobby(hobby) {
    selectedHobbyId = hobby.id;
    navigate(`hobby/${hobby.id}`);
  }

  function logsFor(type, id) {
    return logs.filter((item) => item.sourceType === type && item.sourceId === id);
  }

  function statsFor(type, id, recurrence = { type: 'daily' }, createdAt = today, phaseActive) {
    const startDate = createdAt?.slice(0, 10) || logsFor(type, id).map((item) => item.dayKey).sort()[0] || today;
    const inactivePhaseDays = [];
    for (let day = startDate; day <= today; day = addDays(day, 1)) {
      const historicalPhase = rotationPhase(rotation, day)?.phase;
      if (historicalPhase && !phaseIsActive({ phaseActive }, historicalPhase)) {
        inactivePhaseDays.push({ dayKey: day, type: 'excused' });
      }
    }
    return streakStats({
      logs: logsFor(type, id), startDate, recurrence,
      overrides: [...dayOverrides, ...inactivePhaseDays], today
    });
  }

  function laterDay(first, second) {
    return first > second ? first : second;
  }

  function consistencyForPeriod(dayLogs, recurrence, phaseActive, startDate, endDate) {
    if (startDate > endDate) return { consistency: 0, completed: 0, scheduled: 0 };
    const inactivePhaseDays = [];
    if (rotation) {
      for (let day = startDate; day <= endDate; day = addDays(day, 1)) {
        const phase = rotationPhase(rotation, day)?.phase;
        if (phase && !phaseIsActive({ phaseActive }, phase)) inactivePhaseDays.push({ dayKey: day, type: 'excused' });
      }
    }
    return consistencyStats({
      logs: dayLogs,
      startDate,
      endDate,
      recurrence,
      overrides: [...dayOverrides.filter((item) => item.dayKey >= startDate && item.dayKey <= endDate), ...inactivePhaseDays]
    });
  }

  function statsLogLabel(entry) {
    if (entry.sourceType === 'hobby') return hobbies.find((item) => item.id === entry.sourceId)?.name || 'Hobby session';
    if (entry.sourceType === 'routine') return routines.find((item) => item.id === entry.sourceId)?.title || 'Routine';
    if (entry.sourceId === '__water__') return 'Water';
    if (entry.sourceId === '__sleep__') return 'Sleep';
    if (entry.sourceId === '__mood__') return 'Mood';
    return trackers.find((item) => item.id === entry.sourceId)?.name || 'Tracker';
  }

  function nutritionGoalForDay(dayKey) {
    return nutritionGoals.filter((item) => item.effectiveFrom <= dayKey).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0] || {
      calorieTarget: settings.calorieTarget, proteinTarget: settings.proteinTarget
    };
  }

  function todoLabel(todo) {
    if (!todo.dueDate) return 'No due date';
    if (todo.dueDate === today) return 'Due today';
    return formatDay(todo.dueDate);
  }

</script>

<svelte:head>
  <title>{pageTitle} · ShipShape</title>
  <meta name="theme-color" content={settings.theme === 'light' ? '#faf8ff' : '#0b1326'} />
</svelte:head>

<div class="app-shell">
  <main class={`page ${route === 'today' ? 'dashboard' : ''} ${route === 'nutrition' ? 'nutrition-page' : ''}`}>
    {#if route === 'today'}
      <header class="page-header full-span">
        <div class="stack" style="gap:8px">
          <h1>{formatDay(today)}</h1>
          <span class="badge accent">⚓ {phaseInfo ? `At ${phaseInfo.phase} · Week ${phaseInfo.week}` : 'Rotation not set'}</span>
        </div>
        <span class="badge">{isOnline ? '◉ Offline-ready' : '◉ Offline ✓'}</span>
      </header>

      <section class="self-care full-span" aria-label="Self-care">
        <button class="card metric-card" onclick={logWater}>
          <span class="row muted"><span>Water</span><span>💧</span></span>
          <strong>{waterCount}/{settings.waterTarget} <small>+1 cup</small></strong>
        </button>
        <button class="card metric-card" onclick={setSleep}>
          <span class="row muted"><span>Sleep</span><span>☾</span></span>
          <strong>{sleepLog ? `${(sleepLog.duration / 60).toFixed(1)}h` : '—'} <small>tap to log</small></strong>
        </button>
        <button class="card metric-card" onclick={setMood}>
          <span class="row muted"><span>Mood</span><span>☺</span></span>
          <strong>{moodLog?.note || 'Check in'}</strong>
        </button>
      </section>
      {#if activeTrackers.length}
        <section class="stack full-span">
          <div class="section-heading"><h2>Trackers</h2><button class="btn ghost" onclick={() => navigate('settings')}>Manage →</button></div>
          <div class="self-care">
            {#each activeTrackers as tracker (tracker.id)}
              <button class="card metric-card" onclick={() => logTracker(tracker)}>
                <span class="row muted"><span>{tracker.name}</span><span style={`color:${tracker.color}`}>{tracker.icon}</span></span>
                <strong>{trackerReadout(tracker)}</strong>
              </button>
            {/each}
          </div>
        </section>
      {/if}

      <section class="card stack full-span">
        <div class="section-heading"><h2>Nutrition</h2><span class="muted">Daily targets</span></div>
        {#each nutritionMetrics as metric}
          <div class="stack" style="gap:6px">
            <div class="row"><span>{metric.label}</span><span class="muted mono">{Math.max(0, metric.value).toLocaleString()}{metric.unit} / {metric.goal.toLocaleString()}{metric.unit} remaining</span></div>
            <div class={`progress ${metric.amber ? 'amber' : ''}`}><span style={`width:${Math.min(100, metric.goal ? metric.consumed / metric.goal * 100 : 0)}%`}></span></div>
          </div>
        {/each}
        <button class="btn primary wide" onclick={() => navigate('nutrition')}>＋ Log food</button>
        {#if dayOverride?.type === 'offPlan'}<span class="badge warm">Off-plan day · nutrition consistency protected</span>{/if}
      </section>

      <section class="stack full-span">
        <div class="section-heading"><h2>Today's routines</h2><span class="muted">{completedRoutines} of {activeRoutines.length} done</span></div>
        {#if activeRoutines.length}
          {#each activeRoutineRows as routine (routine.id)}
            <label class={`check-row ${routine.done ? 'done' : ''}`}>
              <input type="checkbox" checked={routine.done} onchange={() => toggleRoutine(routine)} />
              <span>{routine.title}</span>
            </label>
          {/each}
        {:else}
          <div class="card empty">No routines scheduled for this phase yet. <button class="btn ghost" onclick={() => navigate('routines')}>Add a routine</button></div>
        {/if}
      </section>

      <section class="stack full-span">
        <div class="section-heading"><h2>Hobbies</h2><button class="btn ghost" onclick={() => navigate('hobbies')}>View all →</button></div>
        {#if activeHobbies.length}
          <div class="hobby-grid">
            {#each activeHobbyCards as hobby (hobby.id)}
              <article class="card hobby-card">
                <button class="btn ghost" style="justify-content:flex-start;padding:0;border:0" onclick={() => openHobby(hobby)}>
                  <span style={`color:${hobby.color};font-size:21px`}>{hobby.icon}</span><strong>{hobby.name}</strong>
                </button>
                <span class="badge warm">🔥 {hobby.stats.streak} day streak</span>
                <button class="btn wide" onclick={() => logHobby(hobby)}>Log session</button>
              </article>
            {/each}
          </div>
        {:else}
          <div class="card empty">Make a little room for what you enjoy. <button class="btn ghost" onclick={() => openModal('hobby')}>Add a hobby</button></div>
        {/if}
      </section>

      <section class="stack full-span">
        <div class="section-heading"><h2>Today's todos</h2><button class="btn ghost" onclick={() => navigate('todos')}>View all →</button></div>
        <div class="row">
          <input class="input" bind:value={newTodo} onkeydown={(event) => event.key === 'Enter' && addQuickTodo()} placeholder="Quick add a task…" aria-label="Quick add a task" />
          <button class="icon-btn" aria-label="Add task" onclick={addQuickTodo}>＋</button>
        </div>
        {#if todayTodos.length}
          {#each todayTodos.slice(0, 4) as todo (todo.id)}
            <label class="check-row">
              <input type="checkbox" checked={todo.done} onchange={() => toggleTodo(todo)} />
              <span>{todo.title}</span>
            </label>
          {/each}
        {:else}<div class="card empty">Nothing due today. Take a breath.</div>{/if}
      </section>

      <section class="stack full-span">
        <div class="section-heading"><h2>Goals</h2><button class="btn ghost" onclick={() => navigate('goals')}>All goals →</button></div>
        {#if goals.length}
          {#each goals.slice(0, 3) as goal (goal.id)}
            <div class="card stack" style="gap:8px">
              <div class="row"><span>{goal.title}</span><span class="muted">{goal.currentValue}/{goal.targetValue} {goal.unit}</span></div>
              <div class="progress"><span style={`width:${Math.min(100, goal.currentValue / goal.targetValue * 100)}%`}></span></div>
            </div>
          {/each}
        {:else}<div class="card empty">Small steps add up. <button class="btn ghost" onclick={() => navigate('goals')}>Set a goal</button></div>{/if}
      </section>
    {:else if route === 'nutrition'}
      <header class="page-header full-span nutrition-header"><div><h1>Nutrition</h1><p class="muted">{formatDay(today)} · Offline ✓</p></div><div class="nutrition-actions"><button class="btn" onclick={() => openModal('nutritionGoals')}>Edit daily goals</button><button class="btn" onclick={() => setOverride(dayOverride?.type === 'offPlan' ? '' : 'offPlan')}>{dayOverride?.type === 'offPlan' ? 'On-plan today' : 'Mark off plan'}</button></div></header>
      {#if dayOverride?.type === 'offPlan'}<div class="notice full-span">Off-plan day · nutrition consistency is protected. Log whatever feels useful.</div>{/if}
      <section class="summary-grid full-span">
        {#each nutritionMetrics as metric}
          <div class="card stack nutrition-metric"><span class="muted">{metric.label} left</span><strong class="metric" style="font-size:25px">{Math.max(0, metric.value).toLocaleString()}{metric.unit}</strong><span class="muted">{metric.consumed} / {metric.goal}{metric.unit}</span><div class={`progress ${metric.amber ? 'amber' : ''}`}><span style={`width:${Math.min(100, metric.goal ? metric.consumed / metric.goal * 100 : 0)}%`}></span></div></div>
        {/each}
      </section>
      <p class="muted full-span">Food logged on {nutritionConsistency}% of scheduled days this month. Off-plan days are excluded.</p>
      <section class="stack full-span">
        <div class="section-heading"><h2>Quick-add saved</h2><button class="btn ghost" onclick={() => openModal('savedFood')}>＋ Save food</button></div>
        {#if savedFoods.length}
          <div class="stack">
            {#each savedFoods as food (food.id)}
              <article class="card row">
                <button class="saved-food-add" onclick={() => logFood(food)}><span>{food.name}<small class="muted" style="display:block">{food.calories} cal · {food.protein}g protein · {food.unit}</small></span><span class="badge accent">＋ Add</span></button>
                <div class="entry-actions"><button class="icon-btn" aria-label={`Edit ${food.name}`} onclick={() => openModal('savedFood', food)}>✎</button><button class="icon-btn danger-text" aria-label={`Delete ${food.name}`} onclick={() => deleteEntry(food.id, 'savedFoods', food.name)}>×</button></div>
              </article>
            {/each}
          </div>
        {:else}<div class="card empty">Save a frequent meal for quick logging.</div>{/if}
      </section>
      {#each mealGroups as group}
        <section class="stack full-span">
          <div class="section-heading"><h2>{group.meal[0].toUpperCase() + group.meal.slice(1)}</h2><span class="muted">{group.totals.calories} cal · {group.totals.protein}g</span></div>
          {#if group.entries.length}
            {#each group.entries as entry (entry.id)}
              <article class="card food-entry">
                <div class="stack" style="gap:3px"><strong>{entry.name} {entry.quantity > 1 ? `× ${entry.quantity}` : ''}</strong><span class="muted">{entry.calories * entry.quantity} cal · {entry.protein * entry.quantity}g protein · {entry.dayKey}</span></div>
                <div class="entry-actions">
                  <button class="icon-btn" aria-label="Correct entry date" onclick={() => saveDayKey(entry, 'foodEntries')}>⌖</button>
                  <button class="icon-btn" aria-label="Edit food" onclick={() => openModal('food', entry)}>✎</button>
                  <button class="icon-btn danger-text" aria-label="Delete food" onclick={() => deleteEntry(entry.id, 'foodEntries', entry.name)}>×</button>
                </div>
              </article>
            {/each}
          {:else}<div class="card empty">No {group.meal} entries yet.</div>{/if}
        </section>
      {/each}
      <div class="nutrition-dock full-span" aria-label="Quick food logging">
        <div><span class="muted">Today's total</span><strong>{totals.calories.toLocaleString()} kcal</strong><small>{totals.protein}g protein · {totals.carbs}g carbs</small></div>
        <button class="btn primary" onclick={() => openModal('food')}>＋ Add food</button>
      </div>
    {:else if route === 'hobbies'}
      <header class="page-header full-span"><h1>Hobbies</h1><button class="btn primary" onclick={() => openModal('hobby')}>＋ New hobby</button></header>
      {#if hobbies.length}
        <section class="hobby-grid full-span">
          {#each allHobbyCards as hobby (hobby.id)}
            <article class="card hobby-card">
              <div class="row"><button class="btn ghost" style="padding:0;border:0" onclick={() => openHobby(hobby)}><span style={`color:${hobby.color};font-size:22px`}>{hobby.icon}</span><strong>{hobby.name}</strong></button><div class="row"><button class="icon-btn" aria-label={`Edit ${hobby.name}`} onclick={() => openModal('hobby', { ...hobby, phaseSea: hobby.phaseActive?.sea !== false, phaseHome: hobby.phaseActive?.home !== false })}>✎</button><button class="icon-btn danger-text" aria-label={`Delete ${hobby.name}`} onclick={() => deleteHobby(hobby)}>×</button></div></div>
              <div class="row"><span class="badge warm">🔥 {hobby.stats.streak} day streak</span><span class="muted">{hobby.stats.consistency}% this month</span></div>
              <span class="muted">{hobby.phaseActive?.sea === false ? 'At sea inactive' : ''}{hobby.phaseActive?.home === false ? ' · At home inactive' : ''}</span>
              <button class="btn wide" onclick={() => logHobby(hobby)}>Log session</button>
              <button class="btn ghost wide" onclick={() => openHobby(hobby)}>View details →</button>
            </article>
          {/each}
        </section>
      {:else}<div class="card empty full-span">Your next favorite thing can start here. <button class="btn primary" onclick={() => openModal('hobby')}>Add a hobby</button></div>{/if}
      <section class="card stack full-span"><div class="section-heading"><h2>Routines</h2><button class="btn ghost" onclick={() => navigate('routines')}>Manage →</button></div><p class="muted">Build small, repeatable routines that travel with you between sea and home.</p><button class="btn" onclick={() => openModal('routine')}>＋ Add routine</button></section>
    {:else if route === 'hobby'}
      {#if selectedHobby}
        <header class="page-header full-span"><div class="row-start"><button class="icon-btn" onclick={() => navigate('hobbies')} aria-label="Back to hobbies">←</button><h1>{selectedHobby.icon} {selectedHobby.name}</h1></div><button class="btn" onclick={() => openModal('hobby', { ...selectedHobby, phaseSea: selectedHobby.phaseActive?.sea !== false, phaseHome: selectedHobby.phaseActive?.home !== false })}>Edit</button></header>
        <section class="summary-grid full-span"><div class="card stack"><span class="muted">Streak</span><strong>{hobbyView.stats.streak} days</strong></div><div class="card stack"><span class="muted">Consistency</span><strong>{hobbyView.stats.consistency}%</strong></div><div class="card stack"><span class="muted">Sessions</span><strong>{hobbyView.logs.length}</strong></div><div class="card stack"><span class="muted">Goal</span><strong>{goals.find((goal) => goal.id === selectedHobby.goalId)?.title || 'Not linked'}</strong></div></section>
        <button class="btn primary wide full-span" onclick={() => logHobby(selectedHobby)}>＋ Log session today</button>
        <section class="stack full-span"><div class="section-heading"><h2>Recent logs</h2><span class="muted">Saved offline</span></div>
          {#if hobbyView.logs.length}{#each hobbyView.logs.slice(0, 20) as entry (entry.id)}<div class="card row"><span>{formatDay(entry.dayKey)}{entry.note ? ` · ${entry.note}` : ''}</span><div class="entry-actions"><button class="icon-btn" aria-label="Edit session note" onclick={() => editLogNote(entry)}>✎</button><button class="icon-btn" aria-label="Correct entry date" onclick={() => saveDayKey(entry, 'logs')}>⌖</button><button class="icon-btn danger-text" aria-label="Delete session" onclick={() => deleteHobbySession(entry)}>×</button></div></div>{/each}{:else}<div class="card empty">No sessions logged yet.</div>{/if}
        </section>
      {:else}<div class="card empty full-span">This hobby could not be found. <button class="btn" onclick={() => navigate('hobbies')}>Back to hobbies</button></div>{/if}
    {:else if route === 'routines'}
      <header class="page-header full-span"><h1>Routines</h1><button class="btn primary" onclick={() => openModal('routine')}>＋ Add routine</button></header>
      {#if routines.length}
        {#each routines as routine (routine.id)}
          <article class="card stack full-span">
            <div class="row"><div><strong>{routine.title}</strong><p class="muted">{routine.recurrence.type === 'daily' ? 'Daily' : routine.recurrence.type === 'weekly' ? `${routine.recurrence.timesPerWeek}× per week` : routine.recurrence.days.map((day) => ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][day]).join(' / ')}</p></div><div class="row"><button class="icon-btn" aria-label="Edit routine" onclick={() => openModal('routine', { ...routine, recurrenceType: routine.recurrence.type, days: routine.recurrence.days || [], timesPerWeek: routine.recurrence.timesPerWeek, phaseSea: routine.phaseActive?.sea !== false, phaseHome: routine.phaseActive?.home !== false })}>✎</button><button class="icon-btn danger-text" aria-label="Delete routine" onclick={() => deleteEntry(routine.id, 'routines', routine.title)}>×</button></div></div>
            <div class="phase-control">{#each ['sea','home'] as phase}<label><input type="checkbox" checked={routine.phaseActive?.[phase] !== false} onchange={(event) => perform(() => db.routines.update(routine.id, { phaseActive: { ...routine.phaseActive, [phase]: event.currentTarget.checked } }), 'Phase updated')} /> At {phase}</label>{/each}</div>
          </article>
        {/each}
      {:else}<div class="card empty full-span">No routines yet. Start with one small habit. <button class="btn primary" onclick={() => openModal('routine')}>Add routine</button></div>{/if}
      <div class="card stack full-span"><h2>Day markers</h2><p class="muted">Rest and excused days are skipped by routine streaks.</p><div class="row"><button class="btn" onclick={() => setOverride('rest')}>Mark today rest</button><button class="btn" onclick={() => setOverride('excused')}>Mark excused</button></div></div>
    {:else if route === 'todos'}
      <header class="page-header full-span"><h1>Todos</h1><span class="muted">{todos.filter((item) => !item.done).length} remaining</span></header>
      <div class="segmented full-span" role="tablist" aria-label="Todo filter">{#each ['today','upcoming','done'] as filter}<button class={todoFilter === filter ? 'active' : ''} role="tab" aria-selected={todoFilter === filter} onclick={() => todoFilter = filter}>{filter === 'today' ? 'Today' : filter === 'upcoming' ? 'Upcoming' : 'Done'}</button>{/each}</div>
      <div class="row full-span"><input class="input" bind:value={newTodo} onkeydown={(event) => event.key === 'Enter' && addQuickTodo()} placeholder="Add a new task…" aria-label="Add a new task" /><button class="icon-btn" aria-label="Add task" onclick={addQuickTodo}>＋</button><button class="btn" onclick={() => openModal('todo')}>Details</button></div>
      <section class="stack full-span">
        {#if visibleTodos.length}
          {#each visibleTodos as todo (todo.id)}
            <article class="card row"><label class="row-start" style="flex:1"><input type="checkbox" checked={todo.done} onchange={() => toggleTodo(todo)} /><span><strong>{todo.title}</strong><small class="muted" style="display:block">{todoLabel(todo)}{todo.goalId ? ` · ${goals.find((goal) => goal.id === todo.goalId)?.title || ''}` : ''}</small></span></label><button class="icon-btn" aria-label="Edit task" onclick={() => openModal('todo', todo)}>✎</button><button class="icon-btn danger-text" aria-label="Delete task" onclick={() => deleteTodo(todo)}>×</button></article>
          {/each}
        {:else}<div class="card empty">Nothing in this view. <button class="btn" onclick={() => openModal('todo')}>Add a task</button></div>{/if}
      </section>
    {:else if route === 'more'}
      <header class="page-header full-span"><h1>More</h1></header>
      <nav class="more-list full-span">
        <a class="more-link" href="#planner"><span>▦　Planner</span><span>→</span></a>
        <a class="more-link" href="#goals"><span>◎　Goals</span><span>→</span></a>
        <a class="more-link" href="#stats"><span>▤　Stats</span><span>→</span></a>
        <a class="more-link" href="#settings"><span>⚙　Settings</span><span>→</span></a>
        <a class="more-link" href="#download"><span>⇩　Download</span><span>→</span></a>
      </nav>
    {:else if route === 'goals'}
      <header class="page-header full-span"><h1>Goals</h1><button class="btn primary" onclick={() => openModal('goal')}>＋ New goal</button></header>
      {#if goals.length}
        {#each goals as goal (goal.id)}
          <article class="card stack full-span"><div class="row"><div><strong>{goal.title}</strong><p class="muted">{goal.currentValue} / {goal.targetValue} {goal.unit}{goal.deadline ? ` · by ${formatDay(goal.deadline)}` : ''}</p></div><div class="row"><button class="btn" onclick={() => perform(() => db.goals.update(goal.id, { currentValue: Number(goal.currentValue) + 1 }), 'Progress updated')}>＋1</button><button class="icon-btn" aria-label="Edit goal" onclick={() => openModal('goal', goal)}>✎</button><button class="icon-btn danger-text" aria-label="Delete goal" onclick={() => deleteEntry(goal.id, 'goals', goal.title)}>×</button></div></div><div class="progress"><span style={`width:${Math.min(100, goal.currentValue / goal.targetValue * 100)}%`}></span></div></article>
        {/each}
      {:else}<div class="card empty full-span">Choose something meaningful to work toward. <button class="btn primary" onclick={() => openModal('goal')}>Create a goal</button></div>{/if}
    {:else if route === 'planner'}
      <header class="page-header full-span"><div><h1>Planner</h1><p class="muted">Your schedule stays on this device.</p></div><span class="badge accent">{selectedDayPhase ? `At ${selectedDayPhase.phase} · Week ${selectedDayPhase.week}` : 'Rotation not set'}</span></header>
      <section class="card stack full-span">
        <div class="row">
          <button class="icon-btn" aria-label="Previous month" onclick={() => changePlannerMonth(-1)}>‹</button>
          <h2>{plannerMonthLabel}</h2>
          <button class="icon-btn" aria-label="Next month" onclick={() => changePlannerMonth(1)}>›</button>
        </div>
        <div class="calendar-grid" aria-label={plannerMonthLabel}>
          {#each ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'] as weekday}<span class="calendar-weekday">{weekday}</span>{/each}
          {#each plannerDays as day (day.dayKey)}
            <button class={`planner-day ${day.isCurrentMonth ? '' : 'outside-month'} ${day.isToday ? 'today' : ''} ${plannerDay === day.dayKey ? 'selected' : ''}`} aria-label={`${formatDay(day.dayKey)}${day.phase ? `, at ${day.phase.phase}, week ${day.phase.week}` : ''}${day.override ? `, ${day.override.type} day` : ''}`} aria-pressed={plannerDay === day.dayKey} onclick={() => plannerDay = day.dayKey}>
              <span>{parseDayKey(day.dayKey).getDate()}</span>
              {#if day.phase}<small class={`phase-dot ${day.phase.phase}`}>{day.phase.phase === 'sea' ? 'S' : 'H'}</small>{/if}
              {#if day.routineTotal || day.todoCount}<small class="calendar-count">{day.routineCount}/{day.routineTotal}{day.todoCount ? ` · ${day.todoCount} todo` : ''}</small>{/if}
              {#if day.override}<small class="calendar-marker">●</small>{/if}
            </button>
          {/each}
        </div>
        <div class="row muted"><span><span class="phase-dot sea">S</span> At sea</span><span><span class="phase-dot home">H</span> At home</span><span>● Day marker</span></div>
      </section>
      <section class="card stack full-span">
        <div class="section-heading"><div><h2>{formatDay(plannerDay)}</h2><span class="muted">Daily view</span></div><input class="input date-picker" type="date" aria-label="Choose planner date" bind:value={plannerDay} /></div>
        {#if selectedDayOverride}
          <div class="notice row"><span>{selectedDayOverride.type === 'offPlan' ? 'Off-plan nutrition' : selectedDayOverride.type === 'rest' ? 'Rest day' : 'Excused day'}{selectedDayOverride.reason ? ` · ${selectedDayOverride.reason}` : ''}</span><button class="btn ghost" onclick={() => deleteDayOverride(plannerDay)}>Clear</button></div>
        {/if}
        <div class="row planner-markers">
          <button class="btn" onclick={() => openModal('dayOverride', selectedDayOverride || { dayKey: plannerDay })}>{selectedDayOverride ? 'Edit day marker' : '＋ Mark rest / off-plan / excused'}</button>
          <button class="btn" onclick={() => openModal('food', { dayKey: plannerDay })}>＋ Log food</button>
        </div>
      </section>
      <section class="stack full-span">
        <div class="section-heading"><h2>Scheduled routines</h2><span class="muted">{selectedDayRoutines.filter((item) => item.done).length}/{selectedDayRoutines.length} complete</span></div>
        {#if selectedDayRoutines.length}
          {#each selectedDayRoutines as routine (routine.id)}
            <label class={`check-row ${routine.done ? 'done' : ''}`}><input type="checkbox" checked={routine.done} onchange={() => toggleRoutine(routine, plannerDay)} /><span>{routine.title}</span></label>
          {/each}
        {:else}<div class="card empty">No routines scheduled for this day and phase.</div>{/if}
      </section>
      <section class="stack full-span">
        <div class="section-heading"><h2>Hobbies</h2><span class="muted">{selectedDayHobbies.length} active for this phase</span></div>
        {#if selectedDayHobbies.length}
          <div class="hobby-grid">{#each selectedDayHobbies as hobby (hobby.id)}<article class="card hobby-card"><strong>{hobby.icon} {hobby.name}</strong><button class="btn" onclick={() => logHobbyForDay(hobby, plannerDay)}>Log session</button></article>{/each}</div>
        {:else}<div class="card empty">No hobbies are active in this phase.</div>{/if}
      </section>
      <section class="stack full-span">
        <div class="section-heading"><h2>Todos</h2><button class="btn" onclick={() => openModal('todo', { dueDate: plannerDay })}>＋ Details</button></div>
        <div class="row"><input class="input" bind:value={plannerTodoTitle} onkeydown={(event) => event.key === 'Enter' && addQuickTodo(plannerDay)} placeholder={`Add a task for ${formatDay(plannerDay)}…`} aria-label="Add a task for this day" /><button class="icon-btn" aria-label="Add planner task" onclick={() => addQuickTodo(plannerDay)}>＋</button></div>
        {#if selectedDayTodos.length}
          {#each selectedDayTodos as todo (todo.id)}<article class="card row"><label class="row-start" style="flex:1"><input type="checkbox" checked={todo.done} onchange={() => toggleTodo(todo)} /><span>{todo.title}</span></label><button class="icon-btn" aria-label="Edit task" onclick={() => openModal('todo', todo)}>✎</button><button class="icon-btn danger-text" aria-label="Delete task" onclick={() => deleteTodo(todo)}>×</button></article>{/each}
        {:else}<div class="card empty">No tasks due on this day.</div>{/if}
      </section>
      <section class="stack full-span">
        <div class="section-heading"><h2>Nutrition</h2><span class="muted">{selectedDayFoodTotals.calories} cal · {selectedDayFoodTotals.protein}g protein</span></div>
        <div class="card stack">
          <div class="row"><span>Calories remaining</span><strong>{Math.max(0, selectedDayRemaining.calories).toLocaleString()} / {selectedDayNutritionGoal.calorieTarget}</strong></div>
          <div class="progress"><span style={`width:${Math.min(100, selectedDayFoodTotals.calories / selectedDayNutritionGoal.calorieTarget * 100)}%`}></span></div>
          <div class="row"><span>Protein remaining</span><strong>{Math.max(0, selectedDayRemaining.protein)}g / {selectedDayNutritionGoal.proteinTarget}g</strong></div>
          <div class="progress amber"><span style={`width:${Math.min(100, selectedDayFoodTotals.protein / selectedDayNutritionGoal.proteinTarget * 100)}%`}></span></div>
          {#if selectedDayRemaining.carbs !== null}
            <div class="row"><span>Carbs remaining</span><strong>{Math.max(0, selectedDayRemaining.carbs)}g / {selectedDayNutritionGoal.carbTarget}g</strong></div>
            <div class="progress"><span style={`width:${Math.min(100, selectedDayNutritionGoal.carbTarget ? selectedDayFoodTotals.carbs / selectedDayNutritionGoal.carbTarget * 100 : 0)}%`}></span></div>
          {/if}
        </div>
      </section>
      <section class="stack full-span">
        <div class="section-heading"><h2>Activity log</h2><span class="muted">{selectedDayLogs.length} entries</span></div>
        {#if selectedDayLogs.length}
          {#each selectedDayLogs as entry (entry.id)}
            <article class="card row"><span>{statsLogLabel(entry)}{entry.duration ? ` · ${entry.duration} min` : ''}{entry.note ? ` · ${entry.note}` : ''}</span><div class="entry-actions"><button class="icon-btn" aria-label="Edit log note" onclick={() => editLogNote(entry)}>✎</button><button class="icon-btn" aria-label="Correct entry date" onclick={() => saveDayKey(entry, 'logs')}>⌖</button><button class="icon-btn danger-text" aria-label="Delete log" onclick={() => deleteActivityLog(entry)}>×</button></div></article>
          {/each}
        {:else}<div class="card empty">Nothing logged on this day yet.</div>{/if}
      </section>
    {:else if route === 'stats'}
      <header class="page-header full-span"><div><h1>Stats</h1><p class="muted">Your trends, calculated from local data.</p></div><span class="badge accent">Offline ✓</span></header>
      <section class="card row full-span">
        <button class="icon-btn" aria-label="Previous month" onclick={() => changeStatsMonth(-1)}>‹</button>
        <h2>{statsMonthLabel}</h2>
        <button class="icon-btn" aria-label="Next month" onclick={() => changeStatsMonth(1)}>›</button>
        <input class="input date-picker" type="month" aria-label="Choose stats month" bind:value={statsMonth} />
      </section>
      <section class="summary-grid full-span">
        <div class="card stack"><span class="muted">Activity logs</span><strong class="metric">{statsLogCount}</strong></div>
        <div class="card stack"><span class="muted">Todos completed</span><strong class="metric">{statsCompletedTodos.length}</strong><small class="muted">{statsTodos.length} created this month</small></div>
        <div class="card stack"><span class="muted">Nutrition logged</span><strong class="metric">{statsFoodConsistency.consistency}%</strong><small class="muted">{statsFoodConsistency.completed}/{statsFoodConsistency.scheduled} scheduled days</small></div>
      </section>
      <section class="summary-grid full-span">
        <div class="card stack"><span class="muted">Water logged</span><strong class="metric">{statsCare.water} cups</strong></div>
        <div class="card stack"><span class="muted">Average sleep</span><strong class="metric">{statsCare.averageSleep === null ? '—' : `${statsCare.averageSleep}h`}</strong></div>
      </section>
      {#if rotation}<section class="card stack full-span"><h2>Rotation this month</h2><div class="row"><span>At sea</span><strong>{statsPhaseDays.sea} days</strong></div><div class="progress"><span style={`width:${statsPhaseDays.sea / statsMonthDays * 100}%`}></span></div><div class="row"><span>At home</span><strong>{statsPhaseDays.home} days</strong></div><div class="progress amber"><span style={`width:${statsPhaseDays.home / statsMonthDays * 100}%`}></span></div></section>{/if}
      <section class="card stack full-span">
        <h2>Nutrition averages per day</h2>
        <div class="row"><span>Calories</span><strong>{Math.round(statsNutritionTotals.calories / statsMonthDays)} / {statsAverageTargets.calories} kcal</strong></div>
        <div class="progress"><span style={`width:${Math.min(100, statsNutritionTotals.calories / statsMonthDays / statsAverageTargets.calories * 100)}%`}></span></div>
        <div class="row"><span>Protein</span><strong>{Math.round(statsNutritionTotals.protein / statsMonthDays)} / {statsAverageTargets.protein}g</strong></div>
        <div class="progress amber"><span style={`width:${Math.min(100, statsNutritionTotals.protein / statsMonthDays / statsAverageTargets.protein * 100)}%`}></span></div>
        {#if statsAverageTargets.carbs !== null}
          <div class="row"><span>Carbs</span><strong>{Math.round(statsNutritionTotals.carbs / statsMonthDays)} / {statsAverageTargets.carbs}g</strong></div>
          <div class="progress"><span style={`width:${Math.min(100, statsAverageTargets.carbs ? statsNutritionTotals.carbs / statsMonthDays / statsAverageTargets.carbs * 100 : 0)}%`}></span></div>
        {/if}
        <p class="muted">{statsNutritionTotals.calories} kcal · {statsNutritionTotals.protein}g protein · {statsNutritionTotals.carbs}g carbs logged in {statsMonthLabel.toLowerCase()}.</p>
      </section>
      <section class="stack full-span">
        <div class="section-heading"><h2>Hobby consistency</h2><span class="muted">Scheduled days completed</span></div>
        {#if statsHobbies.length}
          {#each statsHobbies as hobby (hobby.id)}
            <article class="card stack"><div class="row"><strong>{hobby.icon} {hobby.name}</strong><span class="muted">{hobby.sessions} sessions · {hobby.consistency}%</span></div><div class="progress"><span style={`width:${hobby.consistency}%`}></span></div><small class="muted">{hobby.completed}/{hobby.scheduled} scheduled days</small></article>
          {/each}
        {:else}<div class="card empty">Create a hobby to start tracking consistency.</div>{/if}
      </section>
      <section class="stack full-span">
        <div class="section-heading"><h2>Routine consistency</h2><span class="muted">{statsMonthLabel}</span></div>
        {#if statsRoutines.length}
          {#each statsRoutines as routine (routine.id)}
            <article class="card stack"><div class="row"><strong>{routine.title}</strong><span class="muted">{routine.completed}/{routine.scheduled} · {routine.consistency}%</span></div><div class="progress"><span style={`width:${routine.consistency}%`}></span></div></article>
          {/each}
        {:else}<div class="card empty">Create a routine to see consistency.</div>{/if}
      </section>
      <section class="stack full-span">
        <div class="section-heading"><h2>Tracker activity</h2><span class="muted">{statsMonthLabel}</span></div>
        {#if statsTrackers.length}
          {#each statsTrackers as tracker (tracker.id)}
            <article class="card stack"><div class="row"><strong>{tracker.icon} {tracker.name}</strong><span class="muted">{tracker.count} logs · {tracker.consistency}%</span></div><div class="progress"><span style={`width:${tracker.consistency}%`}></span></div></article>
          {/each}
        {:else}<div class="card empty">Add a tracker to see its activity here.</div>{/if}
      </section>
    {:else if route === 'settings'}
      <header class="page-header full-span"><h1>Settings</h1></header>
      <section class="card stack full-span">
        <div class="section-heading"><h2>Daily targets</h2><button class="btn" onclick={() => openModal('settings')}>Edit targets</button></div>
        <p class="muted">Water {settings.waterTarget} cups · {activeNutritionGoal.calorieTarget} calories · {activeNutritionGoal.proteinTarget}g protein · {activeNutritionGoal.carbTarget == null ? 'carbs not set' : `${activeNutritionGoal.carbTarget}g carbs`}</p>
      </section>
      <section class="card stack full-span"><div class="section-heading"><h2>Rotation</h2><button class="btn" onclick={() => openModal('settings')}>Edit rotation</button></div>{#if rotation}<p class="muted">Started {formatDay(rotation.startDate)} · {rotation.pattern.map((item) => `${item.days} days ${item.phase}`).join(' / ')}</p>{:else}<p class="muted">Add your sea/home cycle to keep routines phase-aware.</p>{/if}</section>
      <section class="card stack full-span"><div class="section-heading"><h2>Backup</h2><span class={`badge ${backupDaysOld === null || backupDaysOld > 7 ? 'danger-text' : ''}`}>{backupDaysOld === null ? 'No backup yet' : backupDaysOld === 0 ? 'Backed up today' : `Last backup ${backupDaysOld} days ago`}</span></div>{#if backupDaysOld === null || backupDaysOld > 7}<p class="muted">Keep an extra copy of your data somewhere safe.</p>{/if}<div class="row"><button class="btn primary" onclick={exportData}>Export all data</button><button class="btn" onclick={() => fileInput.click()}>Import JSON</button><input bind:this={fileInput} type="file" accept="application/json,.json" hidden onchange={restoreData} /></div></section>
      <section class="card stack full-span"><div class="section-heading"><h2>Appearance</h2><span class="muted">{settings.theme === 'dark' ? 'Dark mode' : 'Light mode'}</span></div><button class="btn" onclick={() => perform(() => db.settings.update('main', { theme: settings.theme === 'dark' ? 'light' : 'dark' }), 'Theme updated')}>Switch to {settings.theme === 'dark' ? 'light' : 'dark'} mode</button></section>
      <section class="card stack full-span">
        <div class="section-heading"><h2>Trackers</h2><button class="btn" onclick={() => openModal('tracker')}>＋ Add tracker</button></div>
        {#if trackers.length}
          {#each trackers as tracker (tracker.id)}
            <div class="stack" style="gap:8px">
              <div class="row"><span><span style={`color:${tracker.color}`}>{tracker.icon}</span>　<strong>{tracker.name}</strong><small class="muted"> · {tracker.type}</small></span><div class="row"><button class="icon-btn" aria-label="Edit tracker" onclick={() => openModal('tracker', { ...tracker, phaseSea: tracker.phaseActive?.sea !== false, phaseHome: tracker.phaseActive?.home !== false })}>✎</button><button class="icon-btn danger-text" aria-label="Delete tracker" onclick={() => deleteTracker(tracker)}>×</button></div></div>
              <div class="phase-control">{#each ['sea','home'] as phase}<label><input type="checkbox" checked={tracker.phaseActive?.[phase] !== false} onchange={(event) => perform(() => db.trackers.update(tracker.id, { phaseActive: { ...tracker.phaseActive, [phase]: event.currentTarget.checked } }), 'Phase updated')} /> At {phase}</label>{/each}</div>
            </div>
          {/each}
        {:else}<p class="muted">Add simple counters, check-ins, or manual time logs that are relevant to your day.</p>{/if}
      </section>
      <section class="card stack full-span"><h2>Install guide</h2><p class="muted">On iPhone, open ShipShape in Safari, tap Share, then “Add to Home Screen”. The app icon opens full-screen.</p><button class="btn" onclick={() => navigate('download')}>Open Download guide</button></section>
    {:else if route === 'download'}
      <header class="page-header full-span"><h1>Download ShipShape</h1></header>
      <section class="card stack full-span"><span class="badge accent">Built for offline life</span><h2>Take ShipShape with you</h2><p class="muted">Install the app once while connected. Your app shell and personal data stay on this device; it works offline after installation.</p>
        {#if isIosDevice}
          <div class="notice">On iPhone, open this link in Safari. Apple requires “Share → Add to Home Screen”; iOS does not allow websites to install a PWA by direct file download or a programmatic one-tap prompt.</div>
        {:else}
          <div class="notice">{promptInstall ? 'Your browser can install ShipShape directly.' : 'If your browser does not offer its install prompt, use the browser menu to install or add ShipShape to your home screen.'}</div>
        {/if}
        <button class="btn primary wide" onclick={installApp}>{promptInstall && !isIosDevice ? 'Download / Install ShipShape' : 'Install ShipShape'}</button>
        {#if installMessage}<p class="muted">{installMessage}</p>{/if}
        <p class="muted">After installation, the ShipShape icon appears on your home screen and opens full-screen with no browser chrome. Connectivity is only needed once to install or receive an app update.</p>
      </section>
    {/if}
  </main>
</div>

<nav class="tabbar" aria-label="Primary navigation">
  {#each [{ id: 'today', icon: '☼', label: 'Today' }, { id: 'nutrition', icon: '♧', label: 'Nutrition' }, { id: 'hobbies', icon: '♫', label: 'Hobbies' }, { id: 'todos', icon: '✓', label: 'Todos' }, { id: 'more', icon: '☰', label: 'More' }] as tab}
    <a href={`#${tab.id}`} class={`tab ${route === tab.id || (tab.id === 'more' && ['goals','planner','stats','settings','download'].includes(route)) ? 'active' : ''}`}><span class="icon">{tab.icon}</span><span>{tab.label}</span></a>
  {/each}
</nav>

{#if modal}
  <div class="modal-backdrop" role="presentation" onclick={(event) => event.target === event.currentTarget && closeModal()}>
    <div class="modal" role="dialog" aria-modal="true" aria-label={`Edit ${modal}`} tabindex="-1">
      <div class="section-heading"><h2>{modal === 'nutritionGoals' ? 'Daily nutrition goals' : `${form.id ? 'Edit' : 'Add'} ${modal === 'savedFood' ? 'saved food' : modal}`}</h2><button class="icon-btn" aria-label="Close" onclick={closeModal}>×</button></div>
      <form onsubmit={submitModal}>
        {#if modal === 'food'}
          <div class="form-grid">
            <label class="field full"><span>Food name</span><input class="input" bind:value={form.name} required /></label>
            <label class="field"><span>Calories</span><input class="input" type="number" min="0" bind:value={form.calories} /></label>
            <label class="field"><span>Protein (g)</span><input class="input" type="number" min="0" step="0.1" bind:value={form.protein} /></label>
            <label class="field"><span>Carbs (g)</span><input class="input" type="number" min="0" step="0.1" bind:value={form.carbs} /></label>
            <label class="field"><span>Fat (g)</span><input class="input" type="number" min="0" step="0.1" bind:value={form.fat} /></label>
            <label class="field"><span>Quantity</span><input class="input" type="number" min="0.1" step="0.1" bind:value={form.quantity} /></label>
            <label class="field"><span>Meal</span><select class="select" bind:value={form.mealSlot}>{#each ['breakfast','lunch','dinner','snack'] as meal}<option value={meal}>{meal}</option>{/each}</select></label>
            <label class="field full"><span>Day (local)</span><input class="input" type="date" bind:value={form.dayKey} /></label>
          </div>
        {:else if modal === 'hobby'}
          <div class="form-grid">
            <label class="field full"><span>Name</span><input class="input" bind:value={form.name} required /></label>
            <label class="field"><span>Icon (emoji)</span><input class="input" bind:value={form.icon} /></label>
            <label class="field"><span>Color</span><input class="input" type="color" bind:value={form.color} /></label>
            <label class="field"><span>Target sessions / week</span><input class="input" type="number" min="1" max="7" bind:value={form.targetFrequency} /></label>
            <label class="field"><span>Time goal (minutes)</span><input class="input" type="number" min="0" bind:value={form.timeGoal} /></label>
            <label class="field full"><span>Linked goal (optional)</span><select class="select" bind:value={form.goalId}><option value="">No goal</option>{#each goals as goal}<option value={goal.id}>{goal.title}</option>{/each}</select></label>
            <div class="field full"><span>Active during</span><div class="phase-control"><label><input type="checkbox" bind:checked={form.phaseSea} /> At sea</label><label><input type="checkbox" bind:checked={form.phaseHome} /> At home</label></div></div>
          </div>
        {:else if modal === 'tracker'}
          <div class="form-grid">
            <label class="field full"><span>Name</span><input class="input" bind:value={form.name} required /></label>
            <label class="field"><span>Icon (emoji)</span><input class="input" bind:value={form.icon} /></label>
            <label class="field"><span>Color</span><input class="input" type="color" bind:value={form.color} /></label>
            <label class="field"><span>Type</span><select class="select" bind:value={form.type}><option value="counter">Counter</option><option value="check">Check-in</option><option value="timer">Manual time log</option></select></label>
            {#if form.type === 'counter'}<label class="field"><span>Daily target</span><input class="input" type="number" min="1" bind:value={form.target} /></label><label class="field"><span>Unit</span><input class="input" bind:value={form.unit} /></label>{/if}
            <div class="field full"><span>Active during</span><div class="phase-control"><label><input type="checkbox" bind:checked={form.phaseSea} /> At sea</label><label><input type="checkbox" bind:checked={form.phaseHome} /> At home</label></div></div>
          </div>
        {:else if modal === 'routine'}
          <div class="form-grid">
            <label class="field full"><span>Routine</span><input class="input" bind:value={form.title} required /></label>
            <label class="field"><span>Schedule</span><select class="select" bind:value={form.recurrenceType}><option value="daily">Daily</option><option value="weekly">Times per week</option><option value="days">Specific weekdays</option></select></label>
            {#if form.recurrenceType === 'weekly'}<label class="field"><span>Times per week</span><input class="input" type="number" min="1" max="7" bind:value={form.timesPerWeek} /></label>{/if}
            {#if form.recurrenceType === 'days'}<div class="field full"><span>Weekdays</span><div class="phase-control">{#each ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'] as day, index}<label><input type="checkbox" checked={(form.days || []).includes(index)} onchange={(event) => form.days = event.currentTarget.checked ? [...(form.days || []), index] : (form.days || []).filter((value) => value !== index)} />{day}</label>{/each}</div></div>{/if}
            <label class="field full"><span>Linked hobby (optional)</span><select class="select" bind:value={form.hobbyId}><option value="">Standalone</option>{#each hobbies as hobby}<option value={hobby.id}>{hobby.name}</option>{/each}</select></label>
            <div class="field full"><span>Active during</span><div class="phase-control"><label><input type="checkbox" bind:checked={form.phaseSea} /> At sea</label><label><input type="checkbox" bind:checked={form.phaseHome} /> At home</label></div></div>
          </div>
        {:else if modal === 'todo'}
          <div class="form-grid">
            <label class="field full"><span>Task</span><input class="input" bind:value={form.title} required /></label>
            <label class="field"><span>Due date</span><input class="input" type="date" bind:value={form.dueDate} /></label>
            <label class="field"><span>Link to goal</span><select class="select" bind:value={form.goalId}><option value="">No goal</option>{#each goals as goal}<option value={goal.id}>{goal.title}</option>{/each}</select></label>
          </div>
        {:else if modal === 'goal'}
          <div class="form-grid">
            <label class="field full"><span>Goal</span><input class="input" bind:value={form.title} required /></label>
            <label class="field"><span>Current</span><input class="input" type="number" min="0" bind:value={form.currentValue} /></label>
            <label class="field"><span>Target</span><input class="input" type="number" min="1" bind:value={form.targetValue} required /></label>
            <label class="field"><span>Unit</span><input class="input" bind:value={form.unit} placeholder="books, sessions…" /></label>
            <label class="field"><span>Deadline</span><input class="input" type="date" bind:value={form.deadline} /></label>
          </div>
        {:else if modal === 'savedFood'}
          <div class="form-grid">
            <label class="field full"><span>Name</span><input class="input" bind:value={form.name} required /></label>
            <label class="field"><span>Calories</span><input class="input" type="number" min="0" bind:value={form.calories} /></label>
            <label class="field"><span>Protein (g)</span><input class="input" type="number" min="0" bind:value={form.protein} /></label>
            <label class="field"><span>Carbs (g)</span><input class="input" type="number" min="0" step="0.1" bind:value={form.carbs} /></label>
            <label class="field"><span>Fat (g)</span><input class="input" type="number" min="0" step="0.1" bind:value={form.fat} /></label>
            <label class="field"><span>Unit</span><input class="input" bind:value={form.unit} /></label>
            <label class="field"><span>Meal tag</span><select class="select" bind:value={form.mealSlotTag}>{#each ['breakfast','lunch','dinner','snack'] as meal}<option value={meal}>{meal}</option>{/each}</select></label>
          </div>
        {:else if modal === 'dayOverride'}
          <div class="form-grid">
            <label class="field"><span>Day</span><input class="input" type="date" bind:value={form.dayKey} required /></label>
            <label class="field"><span>Marker</span><select class="select" bind:value={form.type}><option value="rest">Rest day</option><option value="offPlan">Off-plan nutrition</option><option value="excused">Excused</option></select></label>
            <label class="field full"><span>Reason (optional)</span><textarea class="textarea" bind:value={form.reason}></textarea></label>
          </div>
        {:else if modal === 'settings'}
          <div class="form-grid">
            <label class="field"><span>Water target (cups)</span><input class="input" type="number" min="1" bind:value={form.waterTarget} /></label>
            <label class="field"><span>Calories</span><input class="input" type="number" min="1" bind:value={form.calorieTarget} /></label>
            <label class="field"><span>Protein (g)</span><input class="input" type="number" min="1" bind:value={form.proteinTarget} /></label>
            <label class="field"><span>Carbs (g, optional)</span><input class="input" type="number" min="0" bind:value={form.carbTarget} /></label>
            <label class="field"><span>Fat (g, optional)</span><input class="input" type="number" min="0" bind:value={form.fatTarget} /></label>
            <label class="field"><span>Theme</span><select class="select" bind:value={form.theme}><option value="dark">Dark</option><option value="light">Light</option></select></label>
            <label class="field"><span>Rotation start</span><input class="input" type="date" bind:value={form.startDate} /></label>
            <label class="field"><span>At sea (days)</span><input class="input" type="number" min="1" bind:value={form.seaDays} /></label>
            <label class="field"><span>At home (days)</span><input class="input" type="number" min="1" bind:value={form.homeDays} /></label>
          </div>
        {:else if modal === 'nutritionGoals'}
          <div class="form-grid">
            <p class="muted full">These targets take effect today. Earlier food logs and historical goals are unchanged.</p>
            <label class="field"><span>Calories per day</span><input class="input" type="number" min="1" step="1" bind:value={form.calorieTarget} required /></label>
            <label class="field"><span>Protein (g per day)</span><input class="input" type="number" min="1" step="1" bind:value={form.proteinTarget} required /></label>
            <label class="field"><span>Carbs (g per day, optional)</span><input class="input" type="number" min="0" step="0.1" bind:value={form.carbTarget} /></label>
            <label class="field"><span>Fat (g per day, optional)</span><input class="input" type="number" min="0" step="0.1" bind:value={form.fatTarget} /></label>
          </div>
        {/if}
        <div class="modal-actions"><button type="button" class="btn" onclick={closeModal}>Cancel</button><button type="submit" class="btn primary">{modal === 'nutritionGoals' ? 'Save daily goals' : 'Save offline'}</button></div>
      </form>
    </div>
  </div>
{/if}

{#if toast}<div class="toast" role="status"><span>{toast}</span><button aria-label="Dismiss message" onclick={() => toast = ''}>×</button></div>{/if}
