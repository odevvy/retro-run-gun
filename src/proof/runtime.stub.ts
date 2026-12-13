import type { PlayScene } from '../scenes/PlayScene';
import type { TitleScene } from '../scenes/TitleScene';
import type { PlayProofCallbacks } from '../scenes/play/proofControls';

export function attachPlayProof(_scene: PlayScene, _proof: PlayProofCallbacks): void {}

export function shouldSkipTitleScreen(_params: URLSearchParams): boolean {
  return false;
}

export function installTitleProofFromQuery(_scene: TitleScene, _params: URLSearchParams): void {}

export function readDebugStartLevel2(_params: URLSearchParams): boolean {
  return false;
}