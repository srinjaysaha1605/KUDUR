import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClearedShareUrl,
  buildSharedSigilUrl,
  parseSharedSigilParams,
} from './sigilShare';

test('parseSharedSigilParams validates and normalizes shared name and color query params', () => {
  assert.equal(parseSharedSigilParams(''), null);
  assert.equal(parseSharedSigilParams('?autostart=1'), null);
  assert.equal(parseSharedSigilParams('?name=123!'), null);

  const basic = parseSharedSigilParams('?name=Élodie');
  assert.deepEqual(basic, { name: 'ELODIE', color: 'imperial-gold' });

  const withPreset = parseSharedSigilParams('?name=ALEXANDER&color=lapis-azure');
  assert.deepEqual(withPreset, { name: 'ALEXANDER', color: 'lapis-azure' });

  const withHex = parseSharedSigilParams('?name=XELA&color=%239c4dcc');
  assert.deepEqual(withHex, { name: 'XELA', color: '#9c4dcc' });

  const withBadColor = parseSharedSigilParams('?name=ANNA&color=not-a-color');
  assert.deepEqual(withBadColor, { name: 'ANNA', color: 'imperial-gold' });
});

test('buildSharedSigilUrl encodes name and non-default color while stripping autostart', () => {
  const defaultGold = buildSharedSigilUrl(
    'https://example.com/?autostart=1',
    'ALEXANDER',
    'imperial-gold',
  );
  assert.equal(defaultGold, 'https://example.com/?name=ALEXANDER');

  const lapis = buildSharedSigilUrl(
    'https://example.com/?name=OLD',
    'MARA ELENA SOLIS',
    'lapis-azure',
  );
  assert.equal(
    lapis,
    'https://example.com/?name=MARA+ELENA+SOLIS&color=lapis-azure',
  );

  const cleared = buildClearedShareUrl(lapis);
  assert.equal(cleared, 'https://example.com/');
});
