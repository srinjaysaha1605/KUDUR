import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SIGIL_COLOR_ID,
  normalizeHexColor,
  resolveSigilColorPalette,
  SIGIL_COLOR_PRESETS,
} from './sigilColors';

test('resolveSigilColorPalette resolves default and named presets deterministically', () => {
  const def = resolveSigilColorPalette();
  assert.equal(def.id, DEFAULT_SIGIL_COLOR_ID);
  assert.equal(def.primaryHex, '#e5a93b');
  assert.equal(def.isCustom, false);

  for (const preset of SIGIL_COLOR_PRESETS) {
    const resolved = resolveSigilColorPalette(preset.id);
    assert.equal(resolved.id, preset.id);
    assert.equal(resolved.primaryHex, preset.primaryHex);
    assert.equal(resolved.label, preset.label);
  }
});

test('normalizeHexColor and resolveSigilColorPalette support custom hex values and lift near-black tones', () => {
  assert.equal(normalizeHexColor('#ABC'), '#aabbcc');
  assert.equal(normalizeHexColor('  #7E57C2  '), '#7e57c2');
  assert.equal(normalizeHexColor('invalid'), null);

  const custom = resolveSigilColorPalette('#9c4dcc');
  assert.equal(custom.isCustom, true);
  assert.equal(custom.label, 'Custom (#9C4DCC)');
  assert.ok(custom.glowMatrixValues.includes('0.65 0'));

  // Near-black input should be lifted enough to remain visible on #050505
  const darkCustom = resolveSigilColorPalette('#050505');
  assert.notEqual(darkCustom.primaryHex, '#050505');
});
