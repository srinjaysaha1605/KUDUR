import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dampValue,
  computeBreathingScale,
  evaluateEnergyWave,
  generateFibonacciSpherePoints,
} from './orbMath';

test('dampValue converges monotonically toward target', () => {
  const step1 = dampValue(0, 1, 6, 0.016);
  const step2 = dampValue(step1, 1, 6, 0.016);
  assert.ok(step1 > 0 && step1 < 1);
  assert.ok(step2 > step1 && step2 < 1);
});

test('computeBreathingScale stays bounded around 1.0', () => {
  for (let t = 0; t < 20; t += 0.25) {
    const scale = computeBreathingScale(t, 6.4, 0.025);
    assert.ok(scale >= 0.97 && scale <= 1.03, `Out of bounds scale: ${scale}`);
  }
});

test('evaluateEnergyWave surges then decays cleanly', () => {
  const before = evaluateEnergyWave(-0.1);
  assert.equal(before.active, false);
  assert.equal(before.intensity, 0);

  const peak = evaluateEnergyWave(0.22);
  assert.equal(peak.active, true);
  assert.ok(peak.intensity > 0.5);
  assert.ok(peak.radius > 1.5);

  const after = evaluateEnergyWave(1.5);
  assert.equal(after.active, false);
  assert.equal(after.intensity, 0);
});

test('generateFibonacciSpherePoints produces normalized unit vectors', () => {
  const points = generateFibonacciSpherePoints(128);
  assert.equal(points.length, 128 * 3);
  for (let i = 0; i < 128; i++) {
    const x = points[i * 3];
    const y = points[i * 3 + 1];
    const z = points[i * 3 + 2];
    const len = Math.sqrt(x * x + y * y + z * z);
    assert.ok(Math.abs(len - 1) < 1e-4, `Point ${i} not unit length: ${len}`);
  }
});
