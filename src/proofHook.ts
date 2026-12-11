/** Present only when the page is opened with `?proof=1`. */
export type ProofControls = {
  /** Stand on the ground at this world x. */
  teleportTo(x: number): void;
  /** Stand on the exit so the clear card can show. */
  toExit(): void;
  /** Add run money without collecting a coin. */
  addMoney(amount: number): void;
  /** Open or close the upgrade menu. */
  toggleMenu(): void;
  /** Spawn coins like an enemy death at the player. */
  dropCoins(): void;
  /** Fire once into a solid step for screenshots. */
  wallShot(): void;
  /** Fire one upward shot for screenshots. */
  aimUpShot(): void;
  /** The arena camera is locked and the boss bar is up. */
  bossReady(): boolean;
  /** The walker is flashing a telegraph color. */
  bossTelegraph(): boolean;
  /** A chasing soldier has left the ground. */
  soldierInAir(): boolean;
  /** Clear stuck-time tracking for patrol checks. */
  resetSoldierStuckTrack(): void;
  /** Longest span any soldier went without horizontal progress. */
  maxSoldierStuckMs(): number;
  /** Full hearts and resume after soldier demo damage. */
  refillHearts(): void;
  bossHp(): number;
  bossMaxHp(): number;
  proofPrepareBossArena(): void;
  proofBossV1SkipIntroToFight(): void;
  proofBossV1LevelSpawnCount(): number;
  proofBossV1ActiveChaseSoldiers(): number;
  proofBossSpriteY(): number;
  proofGunshipAltitudeReport(): { cruiseYAfter: number; cruiseYBefore: number };
  proofBossV1SetOverlay(text: string): void;
  proofBossV1PrepBannerShot(): void;
  proofBossV2PrepBannerShot(): void;
  proofDialogV2Show(kind: 'gameOver' | 'advance' | 'win'): void;
  measureBossBannerV2Png(dataUrl: string): Promise<import('./boss/bossBannerV2Measure').BossBannerV2Measure | null>;
  measureBossBarV1Png(dataUrl: string): Promise<import('./boss/bossBarV1Measure').BossBarV1Measure | null>;
  bossV1CanvasPng1x(): Promise<string | null>;
  bossIntroSnapshot(): {
    introActive: boolean;
    bossX: number;
    bossY: number;
    arenaRight: number;
    barVisible: boolean;
    canDamage: boolean;
  };
  validateBossIntroStart(snapshot: {
    bannerVisible?: boolean;
    introActive: boolean;
    bossX: number;
    arenaRight: number;
    canDamage: boolean;
  }): readonly string[];
  validateBossIntroEnd(): readonly string[];
  proofBossIntroHoldBanner(on: boolean): void;
  bossIntroCanvasPng1x(): Promise<string | null>;
  bossIntroProofWaitMs(): number;
  /** Stand on the arena floor beneath the boss sprite. */
  alignUnderBoss(): void;
  spawnHomingHeart(): void;
  setHealth(hearts: number): void;
  playerHealth(): number;
  setCredits(amount: number): void;
  creditsRemaining(): number;
  /** Spend a heart and apply lethal damage (credit continue or game over). */
  forceLethalDamage(): void;
  grantWeapon(id: 'ak47' | 'minigun'): void;
  equipWeapon(id: 'ak47' | 'minigun' | 'deagle'): void;
  teleportToPreBossHealthPack(): void;
  /** Proof: collect the rightmost health pack. */
  forceCollectHealthPack(): void;
  /** Stand next to the AK chest and center the camera on it. */
  standBesideAkChest(): void;
  resumeCameraFollow(): void;
  /** 8× nearest-neighbor crop of the AK chest from the game canvas. */
  chestZoomPng8x(): string | null;
  prepHudReadabilityShot(): void;
  prepHudL2AlignShot(): void;
  hudLayoutMetrics(): import('./scenes/play/hud').HudLayoutMetrics;
  hudWeaponLine(): string;
  hudTopZoomPng4x(): Promise<string | null>;
  hudLeftZoomPng4x(): Promise<string | null>;
  hudFramePng1x(): Promise<string | null>;
  hudLeftRowStep(): number;
  hudMoneyZoomPng8x(): Promise<string | null>;
  hudScoreZoomPng8x(): Promise<string | null>;
  /** Sky-backed pose for an 8× player+gun crop. */
  prepWeaponArtShot(): void;
  /** Stand on flat ground for a clear player silhouette screenshot. */
  prepPlayerSilhouetteShot(): void;
  /** Player origin minus camera scroll (viewport x); stable while follow tracks. */
  playerViewportX(): number;
  /** Flat ground, camera follow on. */
  prepFlatRunShot(worldX?: number): void;
  /** 8× crop of rendered player + equipped gun from the game canvas. */
  playerWeaponZoomPng8x(): Promise<string | null>;
  /** 8× crop of the equipped gun image from the game canvas. */
  gunZoomPng8x(): Promise<string | null>;
  /** 8× nearest-neighbor crop of the rendered player from the game canvas. */
  playerZoomPng8x(): Promise<string | null>;
  /** 8× contact sheet of every player animation frame, labelled. */
  playerContactSheetPng8x(): string | null;
  validatePlayerTwoEyes(): readonly string[];
  validatePlayerFeetSeal(): readonly string[];
  playerGroundGapPx(): number;
  prepPlayerBootsShot(poseId: string): void;
  playerBootsZoomPng8x(): Promise<string | null>;
  playerFaceZoomPng8x(): Promise<string | null>;
  validateTreePlacement(): readonly string[];
  enemyContactSheetsPng8x(): {
    soldier: string | null;
    guard: string | null;
    flyer: string | null;
  };
  /** 8× nearest-neighbor crop of a rendered soldier from the game canvas. */
  soldierTextureZoomPng8x(): Promise<string | null>;
  flyerTextureZoomPng8x(): string | null;
  prepSoldierArtShot(): void;
  prepGuardArtShot(): void;
  prepFlyerArtShot(): void;
  aliveFlyerCount(): number;
  spawnMarkers(): readonly { kind: 'soldier' | 'flyer'; x: number; stand: boolean }[];
  /** Teleport near a spawn/flyer marker so it can activate. */
  prepEnemyMarker(markerX: number): void;
  /** Record enemy positions at the start of a stuck probe window. */
  snapshotStuckWatch(markerX: number): void;
  /** Compare to the snapshot; list chase enemies that barely moved. */
  reportStuckWatch(): readonly FrozenEnemyReport[];
  resetSoldierJumpProbe(): void;
  soldierJumpCount(): number;
  prepFlatChaseProbe(x: number): void;
  /** Place the player beyond the spot so soldiers chase through it. */
  prepRegressionStuckSpot(x: number): void;
  /** Level 2: stand on the top of stacked steel planks for drop-through proof. */
  prepPlankDropProof(): void;
  /** Player feet y in world space (sprite center + 12). */
  playerFeetY(): number;
  bannerPaddingMetrics(): { padTop: number; padBottom: number } | null;
  endPanelLines(): readonly string[];
  endPanelVisible(): boolean;
  bannerZoomPng4x(): Promise<string | null>;
  prepUpgradeMenuShot(
    mode: 'deagle_only' | 'all_weapons' | 'all_weapons_ak' | 'all_lower',
  ): void;
  upgradeMenuZoomPng4x(): Promise<string | null>;
  validateHudLayout(): readonly string[];
  measureHudCanvasAlignment(): Promise<import('./scenes/play/hudCanvasMetrics').HudCanvasMeasurements>;
  validateHudCanvasPixels(): Promise<string[]>;
  validateUpgradeMenuLayout(): readonly string[];
  validateUpgradeMenuOwnedWeapons(): readonly string[];
  validateShirtScrubbedOutsideTorso(): readonly string[];
  playerV15ShirtScrubPixelDiff(): readonly {
    id: string;
    changes: { x: number; y: number; before: string; after: string }[];
  }[];
  prepUpgradeMenuHeaderProof(): void;
  prepHudV15HeroIdleShot(): void;
  prepHudV15HeroShootShot(): void;
  hudV15FullCanvasPng1x(): Promise<string | null>;
  hudV15HeroIdleCrop6x(): Promise<string | null>;
  hudV15HeroShootCrop6x(): Promise<string | null>;
  measureUpgradeHeaderCanvasRows(): Promise<import('./scenes/play/upgradeMenuV15CanvasProof').UpgradeMenuV15CanvasMetrics | null>;
  measureUpgradeSelectedRowCanvasRows(): Promise<import('./scenes/play/upgradeMenuV15CanvasProof').UpgradeRowV15CanvasMetrics | null>;
  validateUpgradeHeaderCanvasMetrics(
    m: import('./scenes/play/upgradeMenuV15CanvasProof').UpgradeMenuV15CanvasMetrics,
  ): readonly string[];
  validateUpgradeRowCanvasMetrics(
    m: import('./scenes/play/upgradeMenuV15CanvasProof').UpgradeRowV15CanvasMetrics,
  ): readonly string[];
  upgradeMenuHeaderCrop6x(): Promise<string | null>;
  upgradeMenuSelectedRowCrop6x(): Promise<string | null>;
  prepUpgradeMenuV16Selection(weaponId: 'deagle' | 'ak47' | 'minigun', kind: string): void;
  measureUpgradeMenuV16Canvas1x(
    dataUrl: string,
  ): Promise<import('./scenes/play/upgradeMenuV16CanvasMeasure').UpgradeMenuV16Measure | null>;
  formatUpgradeMenuV16Measure(
    label: string,
    m: import('./scenes/play/upgradeMenuV16CanvasMeasure').UpgradeMenuV16Measure,
  ): string;
  validateUpgradeMenuV16Measure(
    m: import('./scenes/play/upgradeMenuV16CanvasMeasure').UpgradeMenuV16Measure,
  ): readonly string[];
  prepUpgradeMenuOwnedAk47(): void;
  validateGunGripAnchors(): readonly string[];
  gunPoseContactSheetPng8x(): Promise<string | null>;
  prepAimUpWeaponShot(id: 'deagle' | 'ak47' | 'minigun'): void;
  aimUpWeaponZoomPng8x(): Promise<string | null>;
  clearGunPoseLock(): void;
  startBenchFrameSample(): void;
  stopBenchFrameSample(): {
    frames: number;
    avgMs: number;
    worstMs: number;
    avgFps: number;
    worstFps: number;
  };
};

export type FrozenEnemyReport = {
  level: number;
  kind: 'soldier' | 'flyer';
  x: number;
  stand: boolean;
  deltaX: number;
  tile: string;
  nav: string;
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
