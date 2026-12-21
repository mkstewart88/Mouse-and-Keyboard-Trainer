import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FPS_FRAG_SPEC,
  FPS_WEAPONS,
  KEYSTONE_ACTIONS,
  KEYSTONE_COMBOS,
  MAZE_CLEAN_RUN_BONUS,
  buildCrouchBunkerLayout,
  buildJumpStairPitLayout,
  canDamageFpsTarget,
  clampFpsSensitivity,
  computeErraticVelocity,
  computeFpsLookDelta,
  computeFpsTargetOffset,
  didPassLevel,
  evaluateKeystoneInput,
  evaluateVectorInput,
  filterPointerLockDelta,
  generateShiftingMaze,
  getApexLevelConfig,
  getCrossfireLevelConfig,
  getDirectionFromHeldKeys,
  getFpsLevelConfig,
  getFpsMovePatternForLevel,
  getKeystoneLevelConfig,
  getMazeLevelConfig,
  getOppositeDirection,
  getTargetHitPitchMultiplier,
  getTargetLevelConfig,
  getTargetPopScale,
  getTargetRadiusAtAge,
  getTargetSplitCount,
  getVectorLevelConfig,
  isCellSolid,
  isMazeSolvableIgnoringGates,
  isRealTargetKind,
  isSegmentBlockedByBoxes,
  pickKeystonePrompt,
  pickNextDirection,
  scoreApexHit,
  scoreCrossfireHit,
  scoreFpsCourseCompletion,
  scoreFpsHit,
  scoreKeystoneInput,
  scoreMazeClear,
  scoreTargetHit,
  scoreVectorInput,
  selectTargetKind,
  steerAsteroidTowardPlayer,
  step2dVirtualPointer,
} from './rules';

test('Target Blitz higher levels reduce target lifetime, add archetypes, and raise pass threshold', () => {
  const l1 = getTargetLevelConfig(1);
  const l2 = getTargetLevelConfig(2);
  const l3 = getTargetLevelConfig(3);
  const l4 = getTargetLevelConfig(4);
  const l5 = getTargetLevelConfig(5);
  assert.ok(l5.targetLifetimeMs < l1.targetLifetimeMs);
  assert.ok(l5.targetRadius < l1.targetRadius);
  assert.ok(l5.passScore > l1.passScore);
  assert.ok(l5.maxConcurrent >= l1.maxConcurrent);
  assert.equal(l1.movingSpeed, 0);
  assert.equal(l1.armoredChance, 0);
  assert.ok(l2.armoredChance > 0);
  assert.equal(l1.hazardChance, 0);
  assert.equal(l2.erraticChance, 0);
  assert.ok(l3.hazardChance > 0);
  assert.ok(l3.erraticChance > 0);
  assert.equal(l1.sniperChance, 0);
  assert.ok(l2.sniperChance > 0);
  assert.equal(l2.blinkerChance, 0);
  assert.ok(l3.blinkerChance > 0);
  assert.equal(l3.shrinkerChance, 0);
  assert.ok(l4.shrinkerChance > 0);
  assert.equal(l3.splitterChance, 0);
  assert.ok(l4.splitterChance > 0);
  assert.ok(l5.splitCountMax >= 4);
});

test('Target radius contraction and spring pop-in curves behave smoothly', () => {
  const startR = getTargetRadiusAtAge('shrinker', 40, 0, 2000);
  const midR = getTargetRadiusAtAge('shrinker', 40, 1000, 2000);
  const endR = getTargetRadiusAtAge('shrinker', 40, 2000, 2000);
  assert.ok(startR > midR && midR > endR);
  assert.equal(getTargetRadiusAtAge('standard', 40, 1500, 2000), 40);
  assert.ok(endR >= 18);

  const birthScale = getTargetPopScale(0, 2000);
  const peakScale = getTargetPopScale(95, 2000);
  const steadyScale = getTargetPopScale(600, 2000);
  assert.ok(birthScale < steadyScale);
  assert.ok(peakScale > steadyScale);
  assert.equal(steadyScale, 1);
});

test('Target Blitz only spawns bonus or hazard alongside an active real target', () => {
  const l4 = getTargetLevelConfig(4);
  // rng always returning 0 would pick bonus/hazard if allowed
  const emptyBoardPick = selectTargetKind(l4, [], () => 0);
  assert.equal(isRealTargetKind(emptyBoardPick), true);
  assert.notEqual(emptyBoardPick, 'bonus');
  assert.notEqual(emptyBoardPick, 'hazard');

  const hazardOnlyPick = selectTargetKind(l4, ['hazard'], () => 0);
  assert.equal(isRealTargetKind(hazardOnlyPick), true);

  const bonusWithReal = selectTargetKind(l4, ['standard'], () => 0);
  assert.equal(bonusWithReal, 'bonus');

  const noDoubleBonus = selectTargetKind(l4, ['standard', 'bonus'], () => 0);
  assert.equal(noDoubleBonus, 'hazard');

  // Split counts stay within 2–4
  for (let i = 0; i < 20; i++) {
    const cnt = getTargetSplitCount(5, () => i / 20);
    assert.ok(cnt >= 2 && cnt <= 4);
  }

  // Erratic steering produces changing velocity components over time
  const v0 = computeErraticVelocity(120, 0.1, 0.3, 0.5);
  const v1 = computeErraticVelocity(120, 0.45, 0.3, 0.5);
  assert.notEqual(Math.round(v0.vx), Math.round(v1.vx));
});

test('Target Blitz rewards closer to bullseye, faster clicks, bonus, and archetype multipliers', () => {
  const bullseyeFast = scoreTargetHit(2, 50, 220, 2000, 0);
  const outerFast = scoreTargetHit(44, 50, 220, 2000, 0);
  const bullseyeSlow = scoreTargetHit(2, 50, 1750, 2000, 0);
  const bonusFast = scoreTargetHit(2, 50, 220, 2000, 0, true);
  const armoredFinish = scoreTargetHit(2, 50, 220, 2000, 0, false, 1.35);

  assert.equal(bullseyeFast.zone, 'BULLSEYE');
  assert.equal(outerFast.zone, 'OUTER');
  assert.ok(bullseyeFast.points > outerFast.points);
  assert.ok(bullseyeFast.points > bullseyeSlow.points);
  assert.ok(bonusFast.points > bullseyeFast.points);
  assert.ok(armoredFinish.points > bullseyeFast.points);
});

test('Shift Maze generates open 2x2 start chamber, alternating gates, and solvable layout', () => {
  const maze = generateShiftingMaze(2, 4242);
  assert.equal(maze.cells[1][1], 'start');
  assert.equal(maze.cells[1][2], 'floor');
  assert.equal(maze.cells[2][1], 'floor');
  assert.equal(maze.cells[2][2], 'floor');
  assert.equal(maze.cells[maze.goalRow][maze.goalCol], 'goal');
  assert.equal(isMazeSolvableIgnoringGates(maze), true);

  assert.equal(isCellSolid('gateA', 'A'), true);
  assert.equal(isCellSolid('gateA', 'B'), false);
  assert.equal(isCellSolid('gateB', 'A'), false);
  assert.equal(isCellSolid('gateB', 'B'), true);
  assert.equal(isCellSolid('wall', 'A'), true);
  assert.equal(isCellSolid('floor', 'A'), false);
});

test('Shift Maze scoring rewards faster clears, orbs, and zero-crash clean runs', () => {
  const l1 = getMazeLevelConfig(1);
  const l4 = getMazeLevelConfig(4);
  assert.ok(l4.shiftIntervalSec < l1.shiftIntervalSec);
  assert.ok(l4.passScore > l1.passScore);

  const cleanRun = scoreMazeClear(28, 36, 3, 1, 0);
  const crashedRun = scoreMazeClear(28, 36, 3, 1, 2);
  const slowRun = scoreMazeClear(4, 36, 0, 1, 1);
  assert.equal(cleanRun - crashedRun, MAZE_CLEAN_RUN_BONUS);
  assert.ok(cleanRun > slowRun);
  assert.equal(didPassLevel(cleanRun, l1.passScore), true);
});

test('Vector Rush maps all 8 directions and opposite vectors cleanly', () => {
  assert.equal(getDirectionFromHeldKeys(new Set(['w'])), 'N');
  assert.equal(getDirectionFromHeldKeys(new Set(['w', 'd'])), 'NE');
  assert.equal(getDirectionFromHeldKeys(new Set(['d'])), 'E');
  assert.equal(getDirectionFromHeldKeys(new Set(['s', 'd'])), 'SE');
  assert.equal(getDirectionFromHeldKeys(new Set(['s'])), 'S');
  assert.equal(getDirectionFromHeldKeys(new Set(['s', 'a'])), 'SW');
  assert.equal(getDirectionFromHeldKeys(new Set(['a'])), 'W');
  assert.equal(getDirectionFromHeldKeys(new Set(['w', 'a'])), 'NW');
  assert.equal(getDirectionFromHeldKeys(new Set(['w', 's'])), null);
  assert.equal(getDirectionFromHeldKeys(new Set(['arrowup', 'arrowright'])), 'NE');

  assert.equal(getOppositeDirection('N'), 'S');
  assert.equal(getOppositeDirection('NE'), 'SW');
  assert.equal(getOppositeDirection('E'), 'W');
  assert.equal(getOppositeDirection('NW'), 'SE');
});

test('Vector Rush treats single component of a diagonal chord as partial, not wrong', () => {
  assert.equal(evaluateVectorInput('NE', new Set(['w'])), 'PARTIAL_CHORD');
  assert.equal(evaluateVectorInput('NE', new Set(['d'])), 'PARTIAL_CHORD');
  assert.equal(evaluateVectorInput('NE', new Set(['w', 'd'])), 'MATCH');
  assert.equal(evaluateVectorInput('NE', new Set(['s'])), 'WRONG');
  assert.equal(evaluateVectorInput('N', new Set(['d'])), 'WRONG');
});

test('Vector Rush never repeats identical consecutive directions and rewards reverse/overdrive', () => {
  const cfg1 = getVectorLevelConfig(1);
  const cfg3 = getVectorLevelConfig(3);
  const cfg5 = getVectorLevelConfig(5);
  assert.ok(cfg5.promptWindowMs < cfg1.promptWindowMs);
  assert.ok(cfg5.passScore > cfg1.passScore);
  assert.equal(cfg1.reverseChance, 0);
  assert.ok(cfg3.reverseChance > 0);

  let prev: ReturnType<typeof pickNextDirection> = 'N';
  for (let i = 0; i < 40; i++) {
    const next = pickNextDirection(prev, 0.5);
    assert.notEqual(next, prev);
    prev = next;
  }

  const baseScore = scoreVectorInput(250, 2000, false, 2, false);
  const reverseScore = scoreVectorInput(250, 2000, false, 2, true);
  const overdriveScore = scoreVectorInput(250, 2000, false, 6, false);
  assert.ok(reverseScore > baseScore);
  assert.ok(overdriveScore > baseScore);
});

test('Crossfire grants strafing multiplier when moving during target hits', () => {
  const l1 = getCrossfireLevelConfig(1);
  const l4 = getCrossfireLevelConfig(4);
  assert.ok(l4.droneSpeed > l1.droneSpeed);
  assert.ok(l4.droneIntervalMs < l1.droneIntervalMs);

  const staticHit = scoreCrossfireHit(4, 48, 250, 2000, 1, false);
  const movingHit = scoreCrossfireHit(4, 48, 250, 2000, 1, true);
  assert.ok(movingHit.points > staticHit.points);

  // Asteroids gently curve toward the player ship without snapping instantaneously
  const initialAngle = Math.atan2(0, 120);
  const steered = steerAsteroidTowardPlayer(120, 0, 0, 0, 100, 100, 0.5, 0.2);
  const nextAngle = Math.atan2(steered.vy, steered.vx);
  assert.ok(nextAngle > initialAngle && nextAngle < Math.PI / 4);
  assert.ok(Math.abs(Math.hypot(steered.vx, steered.vy) - 120) < 0.01);
});

test('Keystone uses natural gaming combos and validates chords strictly', () => {
  const l1 = getKeystoneLevelConfig(1);
  const l4 = getKeystoneLevelConfig(4);
  assert.ok(l4.promptWindowMs < l1.promptWindowMs);
  assert.ok(l4.comboChance > l1.comboChance);
  assert.ok(KEYSTONE_ACTIONS.length >= 6);
  assert.ok(KEYSTONE_COMBOS.length >= 20);

  // Ensure curated combos never pair Q with movement keys or awkward S/diagonal+E/F/G/V chords
  for (const combo of KEYSTONE_COMBOS) {
    if (combo.actionKey === 'q') {
      assert.equal(combo.dir, null, 'Q ability stays standalone without awkward movement chords');
    }
    if (combo.actionKey === 'e' || combo.actionKey === 'f' || combo.actionKey === 'g' || combo.actionKey === 'v') {
      assert.ok(combo.dir === null || combo.dir === 'N', `Natural combo only for ${combo.actionKey}`);
    }
  }

  const prompt = pickKeystonePrompt(2, null, () => 0.1);
  assert.ok(prompt.requiredKeys.length >= 1);
  assert.ok(prompt.detailLabel.length > 0);

  const exact = evaluateKeystoneInput(
    {
      dir: 'N',
      action: KEYSTONE_ACTIONS[0],
      requiredKeys: ['w', 'space'],
      displayLabel: 'W + SPACE',
      roleLabel: 'FORWARD JUMP',
      detailLabel: 'Run and clear gaps',
    },
    new Set(['w', 'space']),
  );
  assert.equal(exact, 'MATCH');

  const partial = evaluateKeystoneInput(
    {
      dir: 'N',
      action: KEYSTONE_ACTIONS[0],
      requiredKeys: ['w', 'space'],
      displayLabel: 'W + SPACE',
      roleLabel: 'FORWARD JUMP',
      detailLabel: 'Run and clear gaps',
    },
    new Set(['w']),
  );
  assert.equal(partial, 'PARTIAL_CHORD');

  const wrong = evaluateKeystoneInput(
    {
      dir: 'N',
      action: KEYSTONE_ACTIONS[0],
      requiredKeys: ['w', 'space'],
      displayLabel: 'W + SPACE',
      roleLabel: 'FORWARD JUMP',
      detailLabel: 'Run and clear gaps',
    },
    new Set(['w', 'q']),
  );
  assert.equal(wrong, 'WRONG');

  assert.ok(
    scoreKeystoneInput(300, 2500, 2, 0) > scoreKeystoneInput(300, 2500, 1, 0),
  );
});

test('Apex Ops scales clip/hazards cleanly and rewards focus and moving precision', () => {
  const l1 = getApexLevelConfig(1);
  const l5 = getApexLevelConfig(5);
  assert.ok(l5.droneSpeed > l1.droneSpeed);
  assert.ok(l5.passScore > l1.passScore);
  assert.equal(l1.clipSize, 8);

  const plain = scoreApexHit(2, 46, 260, 2000, 1, {});
  const focused = scoreApexHit(2, 46, 260, 2000, 1, { isFocused: true });
  const focusedMoving = scoreApexHit(2, 46, 260, 2000, 1, { isFocused: true, isMoving: true });
  assert.ok(focused.points > plain.points);
  assert.ok(focusedMoving.points > focused.points);
});

test('FPS Range unlocks weapons across L1-L4, enforces strict color/shape damage, and scales movement + speed/accuracy score', () => {
  const l1 = getFpsLevelConfig(1);
  const l2 = getFpsLevelConfig(2);
  const l3 = getFpsLevelConfig(3);
  const l4 = getFpsLevelConfig(4);

  // Level 1: Carbine only + crouch & jump
  assert.deepEqual(l1.allowedWeapons, [1]);
  assert.equal(l1.hasFrag, false);
  assert.equal(l1.shotgunCount, 0);
  assert.equal(l1.sniperCount, 0);
  assert.equal(l1.fragCount, 0);
  assert.ok(l1.crouchCount > 0 && l1.jumpCount > 0);

  // Level 2: adds Shotgun
  assert.deepEqual(l2.allowedWeapons, [1, 2]);
  assert.equal(l2.hasFrag, false);
  assert.ok(l2.shotgunCount > 0);
  assert.equal(l2.sniperCount, 0);

  // Level 3: adds Sniper
  assert.deepEqual(l3.allowedWeapons, [1, 2, 3]);
  assert.equal(l3.hasFrag, false);
  assert.ok(l3.shotgunCount > 0 && l3.sniperCount > 0);

  // Level 4: adds Frag
  assert.deepEqual(l4.allowedWeapons, [1, 2, 3]);
  assert.equal(l4.hasFrag, true);
  assert.ok(l4.fragCount > 0 && l4.crouchCount > 0 && l4.jumpCount > 0);
  assert.ok(l4.moveSpeedMult > l1.moveSpeedMult);

  // Shapes & colors match 4 distinct classes
  assert.equal(FPS_WEAPONS[1].shape, 'triangle');
  assert.equal(FPS_WEAPONS[1].colorName, 'YELLOW');
  assert.equal(FPS_WEAPONS[2].shape, 'circle');
  assert.equal(FPS_WEAPONS[2].colorName, 'BLUE');
  assert.equal(FPS_WEAPONS[3].shape, 'square');
  assert.equal(FPS_WEAPONS[3].colorName, 'GREEN');
  assert.equal(FPS_FRAG_SPEC.shape, 'pentagon');
  assert.equal(FPS_FRAG_SPEC.colorName, 'RED');

  // Strict weapon-only damage checks (even Carbine targets only take [1] Carbine)
  assert.equal(canDamageFpsTarget('carbine', 1).allowed, true);
  assert.equal(canDamageFpsTarget('carbine', 2).allowed, false);
  assert.equal(canDamageFpsTarget('carbine', 'frag').allowed, false);
  assert.equal(canDamageFpsTarget('shotgun', 2).allowed, true);
  assert.equal(canDamageFpsTarget('shotgun', 1).allowed, false);
  assert.equal(canDamageFpsTarget('sniper', 3).allowed, true);
  assert.equal(canDamageFpsTarget('sniper', 1).allowed, false);
  assert.equal(canDamageFpsTarget('frag', 'frag').allowed, true);
  assert.equal(canDamageFpsTarget('frag', 2).allowed, false);

  // Harder movement patterns on higher levels
  assert.equal(getFpsMovePatternForLevel(1, 0, 'carbine'), 'static');
  assert.equal(getFpsMovePatternForLevel(3, 0, 'carbine'), 'figure8');
  assert.equal(getFpsMovePatternForLevel(4, 0, 'carbine'), 'weave');
  assert.equal(getFpsMovePatternForLevel(5, 0, 'carbine'), 'orbit');

  const off = computeFpsTargetOffset('figure8', 1.1, 0.3, 1.5, 0.7, 1.5);
  assert.ok(Math.abs(off.dx) > 0 || Math.abs(off.dy) > 0);

  const hit = scoreFpsHit({
    bullseyeNorm: 0.1,
    distanceMeters: 15,
    weaponId: 1,
    targetKind: 'carbine',
    streak: 1,
  });
  assert.ok(hit.points > 0);

  const fastHighAcc = scoreFpsCourseCompletion({
    clearedAll: true,
    accuracyPercent: 95,
    timeRemainingSec: 32,
  });
  const slowSameAcc = scoreFpsCourseCompletion({
    clearedAll: true,
    accuracyPercent: 95,
    timeRemainingSec: 12,
  });
  const fastLowAcc = scoreFpsCourseCompletion({
    clearedAll: true,
    accuracyPercent: 45,
    timeRemainingSec: 32,
  });
  assert.ok(fastHighAcc.timeBonus > slowSameAcc.timeBonus);
  assert.ok(fastHighAcc.accuracyBonus > fastLowAcc.accuracyBonus);
  assert.ok(fastHighAcc.totalBonus > slowSameAcc.totalBonus);
});

test('FPS crouch bunker blocks all exterior and standing sightlines while permitting crouched interior shots', () => {
  for (const sideDir of [1, -1] as const) {
    const bunker = buildCrouchBunkerLayout(-15.2, -7.5, sideDir);
    const t = bunker.target;
    const r = t.radius * 1.15;
    const samplePoints = [
      t,
      { x: t.x - r, y: t.y, z: t.z },
      { x: t.x + r, y: t.y, z: t.z },
      { x: t.x, y: t.y + r, z: t.z },
      { x: t.x, y: t.y - r * 0.8, z: t.z },
      { x: t.x, y: t.y, z: t.z - r },
      { x: t.x, y: t.y, z: t.z + r },
    ];

    const exteriorViewpoints = [
      { x: -15.2, y: 1.65, z: -2.0 }, // standing directly outside tunnel
      { x: -15.2, y: 0.95, z: -4.0 }, // crouched outside tunnel looking in
      { x: -15.2 - 1.1 * sideDir, y: 0.95, z: -5.5 }, // crouched extreme diagonal outside lip
      { x: -15.2 + 4.1 * sideDir, y: 1.65, z: 4.0 }, // standing directly downrange in front
      { x: -15.2 + 4.1 * sideDir, y: 4.2, z: 5.0 }, // elevated platform far outside
      { x: -15.2 + 12 * sideDir, y: 1.65, z: -9.25 }, // side flank
      { x: -15.2 + 2 * sideDir, y: 1.65, z: -20.0 }, // rear flank
    ];

    for (const eye of exteriorViewpoints) {
      for (const pt of samplePoints) {
        assert.equal(
          isSegmentBlockedByBoxes(eye, pt, bunker.boxes),
          true,
          `Expected exterior ray (${eye.x},${eye.y},${eye.z}) -> (${pt.x},${pt.y},${pt.z}) to be blocked (sideDir=${sideDir})`,
        );
      }
    }

    // Crouched inside past the corner must have clear line of sight
    const crouchedInside = { x: -15.2 + 0.4 * sideDir, y: 0.95, z: -10.5 };
    assert.equal(isSegmentBlockedByBoxes(crouchedInside, t, bunker.boxes), false);
  }
});

test('FPS jump stair pit blocks all ground and mid-stair sightlines and clears from the top stair landing', () => {
  const pit = buildJumpStairPitLayout(14.5, -5.5);
  const t = pit.target;
  const r = t.radius * 1.15;
  const samplePoints = [
    t,
    { x: t.x - r, y: t.y, z: t.z },
    { x: t.x + r, y: t.y, z: t.z },
    { x: t.x, y: t.y + r, z: t.z },
    { x: t.x, y: t.y, z: t.z - r },
    { x: t.x, y: t.y, z: t.z + r },
  ];

  const nonTopViewpoints = [
    { x: 14.5, y: 1.65, z: 4.0 }, // standing on ground in front
    { x: 14.5, y: 3.33, z: -1.2 }, // max ground jump apex just outside stairs
    { x: 14.5, y: 2.45, z: -2.7 }, // standing on Step 1 (0.80m)
    { x: 14.5, y: 3.25, z: -4.2 }, // standing on Step 2 (1.60m)
    { x: 8.0, y: 3.33, z: -9.15 }, // max ground jump on left flank
    { x: 20.5, y: 3.33, z: -9.15 }, // max ground jump on right flank
    { x: 14.5, y: 3.33, z: -18.0 }, // max ground jump behind pit
  ];

  for (const eye of nonTopViewpoints) {
    for (const pt of samplePoints) {
      assert.equal(
        isSegmentBlockedByBoxes(eye, pt, pit.boxes),
        true,
        `Expected non-landing ray (${eye.x},${eye.y},${eye.z}) -> (${pt.x},${pt.y},${pt.z}) to be blocked`,
      );
    }
  }

  // Standing on the 2.40m top landing (eye = 2.40 + 1.65 = 4.05m) overlooks the pit cleanly
  const topLandingEye = { x: 14.5, y: 4.05, z: -5.85 };
  assert.equal(isSegmentBlockedByBoxes(topLandingEye, t, pit.boxes), false);

  // Player-only containment volume spans full pit footprint (14.5-2.35..14.5+2.35, -5.5-6.05..-5.5-1.05) up to 8m
  const barrier = pit.boxes.find((b) => b.playerOnly);
  assert.ok(barrier);
  assert.ok(barrier.w >= 4.7 && barrier.d >= 5.0 && barrier.minY === 0 && barrier.maxY >= 8.0);
});

test('FPS crouch bunker and jump pit boxes have zero overlapping 3D volumes (no Z-fighting)', () => {
  const layouts = [
    buildCrouchBunkerLayout(-15.2, -4.8, 1).boxes,
    buildCrouchBunkerLayout(15.2, -16.8, -1).boxes,
    buildJumpStairPitLayout(14.5, -5.5).boxes,
  ];
  for (const boxes of layouts) {
    const visible = boxes.filter((b) => !b.playerOnly);
    for (let i = 0; i < visible.length; i++) {
      for (let j = i + 1; j < visible.length; j++) {
        const a = visible[i];
        const b = visible[j];
        const ox = Math.min(a.cx + a.w / 2, b.cx + b.w / 2) - Math.max(a.cx - a.w / 2, b.cx - b.w / 2);
        const oy = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
        const oz = Math.min(a.cz + a.d / 2, b.cz + b.d / 2) - Math.max(a.cz - a.d / 2, b.cz - b.d / 2);
        assert.ok(
          ox <= 1e-6 || oy <= 1e-6 || oz <= 1e-6,
          `Boxes ${i} and ${j} overlap in 3D (${ox}, ${oy}, ${oz})`,
        );
      }
    }
  }
});

test('FPS sensitivity helper clamps bounds, snaps 0.05 steps, and scales look deltas cleanly', () => {
  assert.equal(clampFpsSensitivity(Number.NaN), 1.0);
  assert.equal(clampFpsSensitivity(0.01), 0.2);
  assert.equal(clampFpsSensitivity(9.5), 3.0);
  assert.equal(clampFpsSensitivity(1.37), 1.35);

  const base = computeFpsLookDelta(100, -50, 1, 1.0);
  const doubled = computeFpsLookDelta(100, -50, 1, 2.0);
  const zoomed = computeFpsLookDelta(100, -50, 0.5, 2.0);
  assert.ok(Math.abs(doubled.dYaw - base.dYaw * 2) < 1e-9);
  assert.ok(Math.abs(doubled.dPitch - base.dPitch * 2) < 1e-9);
  assert.ok(Math.abs(zoomed.dYaw - base.dYaw) < 1e-9);
});

test('2D virtual pointer scales mouse deltas by aim sensitivity and clamps inside canvas bounds', () => {
  const half = step2dVirtualPointer(640, 360, 40, -20, 1280, 720, 0.5);
  assert.deepEqual(half, { x: 660, y: 350 });

  const oneX = step2dVirtualPointer(640, 360, 40, -20, 1280, 720, 1.0);
  assert.deepEqual(oneX, { x: 680, y: 340 });

  const fast = step2dVirtualPointer(640, 360, 40, -20, 1280, 720, 2.5);
  assert.deepEqual(fast, { x: 740, y: 310 });

  const clampedHigh = step2dVirtualPointer(1260, 700, 100, 100, 1280, 720, 3.0);
  assert.deepEqual(clampedHigh, { x: 1278, y: 718 });

  const clampedLow = step2dVirtualPointer(12, 12, -100, -100, 1280, 720, 2.0);
  assert.deepEqual(clampedLow, { x: 2, y: 2 });
});

test('Pointer lock delta filter drops settle-window events and OS warp spikes while preserving fast flicks', () => {
  assert.equal(filterPointerLockDelta(20, -10, 0), null);
  assert.equal(filterPointerLockDelta(20, -10, 139), null);
  assert.equal(filterPointerLockDelta(520, 0, 200), null);
  assert.equal(filterPointerLockDelta(0, -450, 200), null);
  assert.equal(filterPointerLockDelta(0, 0, 200), null);
  assert.equal(filterPointerLockDelta(Number.NaN, 5, 200), null);

  assert.deepEqual(filterPointerLockDelta(24, -12, 140), { dx: 24, dy: -12 });
  assert.deepEqual(filterPointerLockDelta(280, -240, 250), { dx: 280, dy: -240 });
});

test('2D virtual pointer scales constant hand speed strictly linearly across speeds below and above 1.0 without edge spikes', () => {
  const speeds = [0.2, 0.35, 0.5, 0.75, 0.9, 1.0, 1.25, 1.5, 2.0, 2.5, 3.0];
  for (const sens of speeds) {
    let x = 100;
    let y = 100;
    const stepX = 12;
    const stepY = 8;
    const deltasX: number[] = [];
    const deltasY: number[] = [];
    for (let i = 0; i < 20; i++) {
      const next = step2dVirtualPointer(x, y, stepX, stepY, 1920, 1080, sens);
      deltasX.push(next.x - x);
      deltasY.push(next.y - y);
      x = next.x;
      y = next.y;
    }
    const expectedDx = stepX * sens;
    const expectedDy = stepY * sens;
    for (let i = 0; i < deltasX.length; i++) {
      assert.ok(
        Math.abs(deltasX[i] - expectedDx) < 1e-9,
        `Expected constant step dx=${expectedDx} at sens=${sens}, got ${deltasX[i]} on step ${i}`,
      );
      assert.ok(
        Math.abs(deltasY[i] - expectedDy) < 1e-9,
        `Expected constant step dy=${expectedDy} at sens=${sens}, got ${deltasY[i]} on step ${i}`,
      );
    }
  }
});

test('Target hit audio pitch multiplier climbs monotonically and holds at peak without wrapping on streaks 8+', () => {
  let prev = 0;
  for (let s = 1; s <= 20; s++) {
    const mult = getTargetHitPitchMultiplier(s);
    assert.ok(mult >= prev, `Expected pitch at streak ${s} (${mult}) >= previous (${prev})`);
    prev = mult;
  }
  assert.equal(getTargetHitPitchMultiplier(1), 1);
  assert.equal(getTargetHitPitchMultiplier(8), 2);
  assert.equal(getTargetHitPitchMultiplier(15), 2);
});





