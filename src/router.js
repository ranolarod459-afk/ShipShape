const knownRoutes = new Set([
  'today', 'nutrition', 'hobbies', 'hobby', 'routines', 'todos',
  'more', 'goals', 'planner', 'stats', 'settings', 'download'
]);

export function currentRoute() {
  const route = location.hash.slice(1).split('/')[0] || 'today';
  return knownRoutes.has(route) ? route : 'today';
}

export function navigate(route) {
  location.hash = route === 'today' ? '#today' : `#${route}`;
}
