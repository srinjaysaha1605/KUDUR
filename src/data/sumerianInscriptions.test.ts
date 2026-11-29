import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LANDING_TOP_INSCRIPTION,
  LANDING_ACTION_INSCRIPTION,
  RETURN_INSCRIPTION,
  resolveInitialPhase,
  isValidCuneiformRange,
} from './sumerianInscriptions';

test('KUDUR cuneiform inscriptions use verified Sumero-Akkadian Unicode signs', () => {
  const inscriptions = [
    LANDING_TOP_INSCRIPTION.cuneiform,
    LANDING_ACTION_INSCRIPTION.cuneiform,
    RETURN_INSCRIPTION.cuneiform,
  ];
  for (const text of inscriptions) {
    for (const ch of Array.from(text)) {
      if (ch === ' ' || ch === '·') continue;
      assert.equal(isValidCuneiformRange(ch), true, `Invalid cuneiform glyph: ${ch}`);
    }
  }
});

test('resolveInitialPhase honors ?autostart=1 query param', () => {
  assert.equal(resolveInitialPhase(''), 'landing');
  assert.equal(resolveInitialPhase('?autostart=0'), 'landing');
  assert.equal(resolveInitialPhase('?autostart=1'), 'name-entry');
});
