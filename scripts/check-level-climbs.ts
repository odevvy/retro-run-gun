import { assertLevelsClimbable, maxJumpHeightPx, CLIMB_SAFETY_PX } from '../src/levels/climbReach';
import { level1Rows } from '../src/levels/level1';
import { level2Rows } from '../src/levels/level2';

assertLevelsClimbable([
  { name: 'level1', rows: level1Rows },
  { name: 'level2', rows: level2Rows },
]);

console.log(
  `climb check ok (max jump ${maxJumpHeightPx().toFixed(1)}px, safety ${CLIMB_SAFETY_PX}px)`,
);