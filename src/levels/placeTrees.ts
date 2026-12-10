import Phaser from 'phaser';
import type { BuiltLevel } from './types';

export const TREE_TRUNK_H = 48;

export type PlacedTree = {
  x: number;
  trunkBaseY: number;
  canopyBaseY: number;
};

export type TreePlacementOptions = {
  scrollFactor: number;
  startCol: number;
  stepCol: number;
  withCrates?: boolean;
};

/** Trunk feet on `deckY`; canopy bottom on trunk top. Skips columns with no deck. */
export function placeLevelTrees(
  scene: Phaser.Scene,
  level: BuiltLevel,
  options: TreePlacementOptions,
): PlacedTree[] {
  const placed: PlacedTree[] = [];
  for (let col = options.startCol; col < level.deckY.length; col += options.stepCol) {
    const ground = level.deckY[col];
    if (ground === null || ground === undefined) {
      continue;
    }
    const x = col * 16 + 8;
    const trunkTop = ground - TREE_TRUNK_H;
    scene.add
      .image(x, trunkTop, 'canopy')
      .setOrigin(0.5, 1)
      .setScrollFactor(options.scrollFactor)
      .setDepth(0);
    scene.add
      .image(x, ground, 'trunk')
      .setOrigin(0.5, 1)
      .setScrollFactor(options.scrollFactor)
      .setDepth(1);
    placed.push({ x, trunkBaseY: ground, canopyBaseY: trunkTop });
    if (options.withCrates && col % (options.stepCol * 2) === options.startCol) {
      scene.add.image(x + 18, ground, 'crate').setOrigin(0.5, 1).setDepth(1);
    }
  }
  return placed;
}

/** Trunk and canopy images spawned as level decoration (not title parallax). */
export function countTreeSprites(scene: Phaser.Scene): number {
  let count = 0;
  for (const child of scene.children.list) {
    if (!(child instanceof Phaser.GameObjects.Image)) {
      continue;
    }
    const key = child.texture.key;
    if (key === 'trunk' || key === 'canopy') {
      count += 1;
    }
  }
  return count;
}

export function validateLevelTreeCount(levelIndex: 1 | 2, placed: number, sprites: number): string[] {
  const errors: string[] = [];
  if (levelIndex === 2) {
    if (placed !== 0) {
      errors.push(`L2: expected 0 placed trees, got ${placed}`);
    }
    if (sprites !== 0) {
      errors.push(`L2: expected 0 tree sprites, got ${sprites}`);
    }
  }
  if (levelIndex === 1 && placed === 0) {
    errors.push('L1: expected trees on the jungle level');
  }
  return errors;
}

export function validatePlacedTrees(level: BuiltLevel, trees: readonly PlacedTree[]): string[] {
  const errors: string[] = [];
  for (const tree of trees) {
    const col = Math.floor(tree.x / 16);
    const deck = level.deckY[col];
    if (deck === null || deck === undefined) {
      errors.push(`tree at x=${tree.x} col=${col} has no deck`);
      continue;
    }
    if (tree.trunkBaseY !== deck) {
      errors.push(`tree at x=${tree.x} trunk base ${tree.trunkBaseY} != deck ${deck}`);
    }
    if (tree.canopyBaseY !== tree.trunkBaseY - TREE_TRUNK_H) {
      errors.push(
        `tree at x=${tree.x} canopy ${tree.canopyBaseY} != trunk top ${tree.trunkBaseY - TREE_TRUNK_H}`,
      );
    }
  }
  return errors;
}