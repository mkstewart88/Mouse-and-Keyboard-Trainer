import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KEYSTONE_ACTIONS,
  KEYSTONE_COMBOS,
  MAZE_CLEAN_RUN_BONUS,
  computeErraticVelocity,
  didPassLevel,
  evaluateKeystoneInput,
  evaluateVectorInput,
  generateShiftingMaze,
  getApexLevelConfig,
  getCrossfireLevelConfig,
  getDirectionFromHeldKeys,
  getKeystoneLevelConfig,
  getMazeLevelConfig,
  getOppositeDirection,
  getTargetLevelConfig,
  getTargetPopScale,
  getTargetRadiusAtAge,
  getTargetSplitCount,
  getVectorLevelConfig,
  isCellSolid,
  isMazeSolvableIgnoringGates,
  isRealTargetKind,
  pickKeystonePrompt,
  pickNextDirection,
  scoreApexHit,
  scoreCrossfireHit,
  scoreKeystoneInput,
  scoreMazeClear,
  scoreTargetHit,
  scoreVectorInput,
  selectTargetKind,
  steerAsteroidTowardPlayer,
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
