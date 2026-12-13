import type { PlayScene } from '../scenes/PlayScene';
import type { TitleScene } from '../scenes/TitleScene';
import {
  attachPlayProofControls,
  type PlayProofCallbacks,
} from '../scenes/play/proofControls';

export type { PlayProofCallbacks };

export function attachPlayProof(scene: PlayScene, proof: PlayProofCallbacks): void {
  attachPlayProofControls(scene, proof);
}

export function shouldSkipTitleScreen(params: URLSearchParams): boolean {
  return (
    (params.get('proof') === '1' && params.get('proofTitle') !== '1') ||
    params.get('level') === '2'
  );
}

export function installTitleProofFromQuery(scene: TitleScene, params: URLSearchParams): void {
  if (params.get('proofTitle') !== '1') {
    return;
  }
  (window as Window & { __proofTitle?: ReturnType<TitleScene['buildTitleProofApi']> }).__proofTitle =
    scene.buildTitleProofApi();
}

export function readDebugStartLevel2(params: URLSearchParams): boolean {
  return params.get('level') === '2';
}