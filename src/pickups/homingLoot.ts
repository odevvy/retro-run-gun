/** Loot that pops outward, then homes to the player (coins and heart drops). */
export type HomingLootKind = 'coin' | 'heart';

export const HOMING_TEXTURE: Record<HomingLootKind, string> = {
  coin: 'coin',
  heart: 'heart-drop',
};