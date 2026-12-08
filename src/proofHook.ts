/** Present only when the page is opened with `?proof=1`. */
export type ProofControls = {
  /** Stand on the ground at this world x. */
  teleportTo(x: number): void;
  /** Stand on the exit so the clear card can show. */
  toExit(): void;
};

type ProofWindow = Window & { __proof?: ProofControls };

/**
 * Headless proof can move the player without playing the level in real time.
 * Normal visits never install the API.
 */
export function attachProofHook(controls: ProofControls): void {
  if (new URLSearchParams(window.location.search).get('proof') !== '1') {
    return;
  }
  (window as ProofWindow).__proof = controls;
}
