import test from 'node:test';
import assert from 'node:assert/strict';
import { phaseIsActive, rotationPhase } from '../src/lib/rotation.js';

const rotation = {
  startDate: '2025-01-01',
  lengthDays: 14,
  pattern: [{ phase: 'sea', days: 7 }, { phase: 'home', days: 7 }]
};

test('rotation phase repeats from the configured local start date', () => {
  assert.equal(rotationPhase(rotation, '2025-01-07').phase, 'sea');
  assert.equal(rotationPhase(rotation, '2025-01-08').phase, 'home');
  assert.equal(rotationPhase(rotation, '2025-01-08').week, 1);
  assert.equal(rotationPhase(rotation, '2025-01-15').phase, 'sea');
  assert.equal(rotationPhase(rotation, '2025-01-15').week, 1);
});

test('phase-active items are excluded only when a configured phase is inactive', () => {
  assert.equal(phaseIsActive({ phaseActive: { sea: true, home: false } }, 'sea'), true);
  assert.equal(phaseIsActive({ phaseActive: { sea: true, home: false } }, 'home'), false);
  assert.equal(phaseIsActive({ phaseActive: { sea: false, home: false } }, null), true);
});
