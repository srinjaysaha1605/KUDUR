import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeName } from './normalize';
import { generateKudurSigil } from './sigilEngine';
import { SIGIL_VIEWBOX_SIZE } from './refinement';
import { getStageForElapsedMs, MANIFESTATION_STAGES } from './manifestationTimeline';
import {
  computeStructuralSimilarity,
  extractStructuralSignature,
} from './structuralSimilarity';

test('normalizeName handles uppercase, diacritics, multi-word boundaries, and unsupported chars', () => {
  const accented = normalizeName('  Élodie   Vance ');
  assert.equal(accented.valid, true);
  if (accented.valid) {
    assert.equal(accented.normalized, 'ELODIE VANCE');
    assert.deepEqual(accented.words, ['ELODIE', 'VANCE']);
    assert.equal(accented.letters.length, 11);
  }

  const invalid = normalizeName('Alex 99!');
  assert.equal(invalid.valid, false);
  if (!invalid.valid) {
    assert.equal(invalid.reason, 'unsupported');
    assert.ok(invalid.unsupportedChars.includes('9'));
    assert.ok(invalid.unsupportedChars.includes('!'));
    assert.ok(invalid.message.includes('Unsupported'));
  }

  const empty = normalizeName('   ');
  assert.equal(empty.valid, false);
  if (!empty.valid) {
    assert.equal(empty.reason, 'empty');
  }
});

test('sigil generation is strictly deterministic for identical normalized names', async () => {
  const first = await generateKudurSigil('Alexander');
  const second = await generateKudurSigil('  ALEXANDER  ');
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  if (first.ok && second.ok) {
    assert.equal(first.sigil.sigilCode, second.sigil.sigilCode);
    assert.equal(first.sigil.hashHex, second.sigil.hashHex);
    assert.equal(first.sigil.svgClean, second.sigil.svgClean);
    assert.equal(first.sigil.svgWithConstruction, second.sigil.svgWithConstruction);
  }
});

test('diacritics map identically to base uppercase Latin characters', async () => {
  const plain = await generateKudurSigil('ELODIE');
  const accented = await generateKudurSigil('Élodie');
  assert.equal(plain.ok, true);
  assert.equal(accented.ok, true);
  if (plain.ok && accented.ok) {
    assert.equal(plain.sigil.sigilCode, accented.sigil.sigilCode);
    assert.equal(plain.sigil.svgClean, accented.sigil.svgClean);
  }
});

test('order sensitivity and individuality: ALEX, XELA, ANNA, ALEXANDER, and multi-word names are distinct', async () => {
  const inputs = ['A', 'ALEX', 'XELA', 'ANNA', 'ALEXANDER', 'ALEXANDER VANCE'];
  const svgs = new Set<string>();
  const codes = new Set<string>();

  for (const name of inputs) {
    const res = await generateKudurSigil(name);
    assert.equal(res.ok, true);
    if (res.ok) {
      svgs.add(res.sigil.svgClean);
      codes.add(res.sigil.sigilCode);
    }
  }
  assert.equal(svgs.size, inputs.length);
  assert.equal(codes.size, inputs.length);
});

test('architectural diversity: corpus names span diverse families, symmetry systems, center treatments, and ornament strategies', async () => {
  const names = [
    'A',
    'ALEX',
    'XELA',
    'ANNA',
    'ALEXANDER',
    'ALEXANDER VANCE',
    'MARA ELENA SOLIS',
    'MAXIMILIAN ALEXANDER THORNTON',
    'ELODIE',
    'KUDUR',
    'SOPHIA CHEN',
    'DARIUS KANE',
    'LILITH',
    'GILGAMESH',
    'SRINJAY',
    'PARTHIBA',
    'DATTATREYA',
  ];

  const families = new Set<string>();
  const centerModes = new Set<string>();
  const ornamentStrategies = new Set<string>();
  const symmetrySystems = new Set<string>();

  for (const name of names) {
    const res = await generateKudurSigil(name);
    assert.equal(res.ok, true, `Failed to generate for ${name}`);
    if (!res.ok) continue;

    const { sigil } = res;
    const { quality, geometry, designParameters } = sigil;

    families.add(designParameters.family);
    centerModes.add(designParameters.centerMode);
    ornamentStrategies.add(designParameters.ornamentStrategy);
    symmetrySystems.add(designParameters.symmetrySystem);

    assert.equal(
      quality.passed,
      true,
      `Quality check failed for ${name} (${designParameters.symmetrySystem}/${designParameters.family}/${designParameters.centerMode}): ${quality.issues.join('; ')}`,
    );
    assert.ok(
      quality.symmetryErrorPx < 0.05,
      `${name} symmetry drift: ${quality.symmetryErrorPx}`,
    );
    if (designParameters.symmetrySystem !== 'rotational-chiral') {
      assert.ok(
        quality.leftRightBalanceRatio >= 0.99 && quality.leftRightBalanceRatio <= 1.01,
        `${name} weight balance: ${quality.leftRightBalanceRatio}`,
      );
    }
    assert.ok(
      quality.centerOffsetPx < 2,
      `${name} center offset: ${quality.centerOffsetPx}`,
    );

    const primary = geometry.paths.filter((p) => p.role === 'primary');
    const secondary = geometry.paths.filter((p) => p.role === 'secondary');
    assert.ok(primary.length >= 3, `${name} missing primary frame`);
    assert.ok(secondary.length >= 2, `${name} missing secondary structure`);
    assert.ok(sigil.breakdown.fractal.maxGeneration <= 2);

    const { bounds } = geometry;
    assert.ok(bounds.minX >= 40 && bounds.minY >= 40);
    assert.ok(bounds.maxX <= SIGIL_VIEWBOX_SIZE - 40 && bounds.maxY <= SIGIL_VIEWBOX_SIZE - 40);
    assert.ok(sigil.svgClean.includes('viewBox="0 0 800 800"'));
    assert.ok(!sigil.svgClean.includes('NaN'));
    assert.ok(!sigil.svgClean.includes('Infinity'));

    // Verify open-void centerMode truly leaves the inner center open (no stroke segments crossing within r=28 of center)
    if (designParameters.centerMode === 'open-void' && designParameters.family !== 'interlocking') {
      const centerObstructions = geometry.paths.filter((p) => {
        const mx = (p.p0.x + 2 * p.control.x + p.p1.x) * 0.25;
        const my = (p.p0.y + 2 * p.control.y + p.p1.y) * 0.25;
        return Math.hypot(mx - 400, my - 400) < 28;
      });
      assert.equal(
        centerObstructions.length,
        0,
        `${name} open-void had unexpected central path obstruction`,
      );
    }
  }

  assert.ok(
    families.size >= 4,
    `Expected >= 4 distinct architectural families, got ${families.size}: ${[...families].join(', ')}`,
  );
  assert.ok(
    symmetrySystems.size >= 3,
    `Expected >= 3 distinct symmetry systems, got ${symmetrySystems.size}: ${[...symmetrySystems].join(', ')}`,
  );
  assert.ok(
    centerModes.size >= 3,
    `Expected >= 3 distinct center modes, got ${centerModes.size}: ${[...centerModes].join(', ')}`,
  );
  assert.ok(
    ornamentStrategies.size >= 3,
    `Expected >= 3 distinct ornament strategies, got ${ornamentStrategies.size}: ${[...ornamentStrategies].join(', ')}`,
  );
});

test('Organic Closure System produces diverse variable enclosures, reduces loose ends, and preserves symmetry', async () => {
  const names = [
    'SRINJAY',
    'PARTHIBA',
    'DATTATREYA',
    'ALEX',
    'XELA',
    'ALEXANDER',
    'ELODIE',
    'ANNA',
    'GILGAMESH',
    'MARA ELENA SOLIS',
    'KUDUR',
  ];

  const enclosureKinds = new Set<string>();
  const closureStyles = new Set<string>();

  for (const name of names) {
    const res = await generateKudurSigil(name);
    assert.equal(res.ok, true, `Failed to generate for ${name}`);
    if (!res.ok) continue;

    const { sigil } = res;
    enclosureKinds.add(sigil.closure.profile.enclosure);
    closureStyles.add(sigil.closure.profile.style);

    assert.equal(
      sigil.quality.passed,
      true,
      `Quality check failed for ${name}: ${sigil.quality.issues.join('; ')}`,
    );
    assert.ok(
      sigil.quality.symmetryErrorPx < 0.05,
      `${name} symmetry drift after Organic Closure: ${sigil.quality.symmetryErrorPx}`,
    );
    assert.equal(
      sigil.quality.isolatedFragmentCount,
      0,
      `${name} left isolated fragments (${sigil.quality.isolatedFragmentCount})`,
    );
    assert.equal(
      sigil.quality.openEndpointCount,
      0,
      `${name} left unclosed loose endpoints (${sigil.quality.openEndpointCount})`,
    );
    assert.ok(
      sigil.closure.afterTopology.openEndpoints.length <=
        sigil.closure.beforeTopology.openEndpoints.length,
      `${name} closure should not increase open endpoints`,
    );
  }

  assert.ok(
    enclosureKinds.size >= 3,
    `Expected >= 3 variable enclosure kinds (not forced circular borders), got ${enclosureKinds.size}: ${[...enclosureKinds].join(', ')}`,
  );
  assert.ok(
    closureStyles.size >= 3,
    `Expected >= 3 closure styles, got ${closureStyles.size}: ${[...closureStyles].join(', ')}`,
  );
});

test('benchmark self-test names exhibit high structural divergence and pass similarity checks', async () => {
  const benchmarks = ['SRINJAY', 'PARTHIBA', 'DATTATREYA', 'ALEX', 'XELA', 'ALEXANDER'];
  const entries = [];

  for (const name of benchmarks) {
    const res = await generateKudurSigil(name);
    assert.equal(res.ok, true, `Benchmark generation failed for ${name}`);
    if (!res.ok) continue;
    assert.equal(
      res.sigil.quality.passed,
      true,
      `Benchmark quality failed for ${name}: ${res.sigil.quality.issues.join('; ')}`,
    );
    const sig = extractStructuralSignature(res.sigil.geometry, res.sigil.designParameters);
    entries.push({ name, sigil: res.sigil, sig });
  }

  const symmetries = new Set(entries.map((e) => e.sigil.designParameters.symmetrySystem));
  const families = new Set(entries.map((e) => e.sigil.designParameters.family));
  const centers = new Set(entries.map((e) => e.sigil.designParameters.centerMode));

  assert.ok(
    symmetries.size >= 2,
    `Expected benchmark names to span multiple symmetry systems, got: ${[...symmetries].join(', ')}`,
  );
  assert.ok(
    families.size >= 3,
    `Expected benchmark names to span >= 3 architectural families, got: ${[...families].join(', ')}`,
  );
  assert.ok(
    centers.size >= 2,
    `Expected benchmark names to span >= 2 center treatments, got: ${[...centers].join(', ')}`,
  );

  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const a = entries[i];
      const b = entries[j];
      const sim = computeStructuralSimilarity(a.sig, b.sig);
      assert.ok(
        sim < 0.88,
        `Pair ${a.name} vs ${b.name} is structurally too similar (sim=${sim.toFixed(3)})`,
      );
    }
  }
});

test('manifestation timeline defines 8 sequential stages', () => {
  assert.equal(MANIFESTATION_STAGES.length, 8);
  assert.equal(getStageForElapsedMs(0).title, 'Recognition');
  assert.equal(getStageForElapsedMs(700).title, 'Alignment');
  assert.equal(getStageForElapsedMs(6400).title, 'Revelation');
});
