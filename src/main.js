import * as THREE from "three";
import "./style.css";
import { createToyCharacter, animateToyCharacter } from "./game/character.js";
import { normalizePlayerName } from "./game/lobby.js";
import { createSeededRandom } from "./game/random.js";
import { createAudioSystem } from "./game/audio.js";
import { initializeCrazyGames } from "./game/crazygames.js";
import { clearMovementKeys, shouldPauseForFocusLoss, shouldPauseForHiddenPage } from "./game/lifecycle.js";
import { getGamepadMovement, getGamepadButtons, getConnectedGamepad, getGamepadLook, getGamepadMemoryPad, getGamepadStatus, requestGamepadRumble } from "./game/gamepad.js";
import { getAvailableStorage } from "./game/storage.js";
import { getDailyChallenge, createDailyState, applyDailyResult } from "./game/daily-challenge.js";
import {
  GAME_DURATION,
  WAVE_INTERVAL,
  WARNING_DURATION,
  TILE_RECOVERY,
  clamp,
  normalizeVector,
  hasSafeSupport,
  chooseWaveTiles,
  isHazardCollision,
  isFreezeInputViolation,
  getFreezeDuration,
  getNextFreezeDelay,
  createMemorySequence,
  evaluateMemoryTap,
  getLootValue,
  addLootScore,
  calculateRoundXp,
  getUnlockedColorIds,
  getUnlockedAchievementIds
} from "./game/rules.js";

const container = document.querySelector("#game-container");
const gameShell = document.querySelector(".game-shell");
const memoryPanel = document.querySelector("#memory-panel");
const memoryRoundLabel = document.querySelector("#memory-round");
const memoryStatus = document.querySelector("#memory-status");
const memoryPads = [...document.querySelectorAll(".memory-pad")];
const countdownOverlay = document.querySelector("#countdown-overlay");
const countdownValue = document.querySelector("#countdown-value");
const countdownLabel = document.querySelector("#countdown-label");
const timeValue = document.querySelector("#time-value");
const waveValue = document.querySelector("#wave-value");
const statusValue = document.querySelector("#status-value");
const overlay = document.querySelector("#screen-overlay");
const dialogKicker = document.querySelector("#dialog-kicker");
const dialogTitle = document.querySelector("#dialog-title");
const dialogCopy = document.querySelector("#dialog-copy");
const playButton = document.querySelector("#play-button");
const pauseButton = document.querySelector("#pause-button");
const gamepadStatus = document.querySelector("#gamepad-status");
const soundButton = document.querySelector("#sound-button");
const audio = createAudioSystem();
let crazyGamesBridge = null;
let crazyGameplayActive = false;
let platformMuted = false;
let userMuted = false;
function syncSoundSetting() {
  const muted = platformMuted || userMuted;
  audio.setMuted(muted);
  soundButton.textContent = platformMuted ? "MUTED BY PLATFORM" : muted ? "SOUND OFF" : "SOUND ON";
  soundButton.disabled = platformMuted;
  soundButton.setAttribute("aria-pressed", String(!muted));
  soundButton.setAttribute("aria-label", platformMuted ? "Audio muted by CrazyGames settings" : muted ? "Turn sound on" : "Turn sound off");
}
function startCrazyGameplay() {
  if (crazyGameplayActive) return;
  crazyGameplayActive = true;
  crazyGamesBridge?.gameplayStart();
}
function stopCrazyGameplay() {
  if (!crazyGameplayActive) return;
  crazyGameplayActive = false;
  crazyGamesBridge?.gameplayStop();
}
initializeCrazyGames({
  onMuteChange: (muted) => {
    platformMuted = muted;
    syncSoundSetting();
  }
}).then((bridge) => {
  crazyGamesBridge = bridge;
  if (!bridge) return;
  syncSoundSetting();
  if (crazyGameplayActive && state.running && !state.paused) bridge.gameplayStart();
  if (bridge.storage) attachCrazyGamesStorage(bridge.storage);
});
let lastTileDropSoundAt = -Infinity;
const pauseOverlay = document.querySelector("#pause-overlay");
const resumeButton = document.querySelector("#resume-button");
const restartButton = document.querySelector("#restart-button");
const quitButton = document.querySelector("#quit-button");
const characterName = document.querySelector("#character-name");
const characterDescription = document.querySelector("#character-description");
const colorName = document.querySelector("#color-name");
const characterButtons = [
  document.querySelector("#character-bubble"),
  document.querySelector("#character-sprout"),
  document.querySelector("#character-comet")
];
const colorButtons = [...document.querySelectorAll(".color-option")];
const fallModeButton = document.querySelector("#mode-fall");
const dodgeModeButton = document.querySelector("#mode-dodge");
const speedModeButton = document.querySelector("#mode-speed");
const freezeModeButton = document.querySelector("#mode-freeze");
const memoryModeButton = document.querySelector("#mode-memory");
const lootModeButton = document.querySelector("#mode-loot");
const modeLabel = document.querySelector("#mode-label");
const joystick = document.querySelector("#joystick");
const joystickKnob = document.querySelector("#joystick-knob");
const jumpButton = document.querySelector("#jump-button");
const dashButton = document.querySelector("#dash-button");
const roundProgress = document.querySelector("#round-progress");
const roundProgressFill = document.querySelector("#round-progress-fill");
const dashStatus = document.querySelector("#dash-status");
const dailyTitle = document.querySelector("#daily-title");
const dailyDescription = document.querySelector("#daily-description");
const dailyProgress = document.querySelector("#daily-progress");
const dailyReward = document.querySelector("#daily-reward");
const partyOverlay = document.querySelector("#party-overlay");
const openPartyButton = document.querySelector("#open-party-button");
const partyCloseButton = document.querySelector("#party-close");
const partyNameInput = document.querySelector("#party-name");
const partyCodeInput = document.querySelector("#party-code-input");
const partyCreateButton = document.querySelector("#party-create");
const partyJoinButton = document.querySelector("#party-join");
const partyCopyButton = document.querySelector("#party-copy");
const partyReadyButton = document.querySelector("#party-ready");
const partyLeaveButton = document.querySelector("#party-leave");
const partyStartButton = document.querySelector("#party-start");
const partyRoomCodeLabel = document.querySelector("#party-room-code");
const partyStatus = document.querySelector("#party-status");
const partyPlayerCount = document.querySelector("#party-player-count");
const partyPlayerList = document.querySelector("#party-player-list");
const configuredPartyServer = import.meta.env.VITE_PARTY_SERVER_URL?.trim();
const partyServerUrl = configuredPartyServer || (import.meta.env.DEV ? `${location.protocol === "https:" ? "wss:" : "ws:"}//${location.hostname}:3001` : "");
if (!partyServerUrl) openPartyButton.hidden = true;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8bdcf2);
scene.fog = new THREE.Fog(0x8bdcf2, 24, 58);

const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 100);
camera.position.set(0, 8.2, 10.8);

const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
let prefersReducedMotion = reducedMotionQuery.matches;
reducedMotionQuery.addEventListener("change", (event) => {
  prefersReducedMotion = event.matches;
});
const coarsePointerQuery = window.matchMedia("(any-pointer: coarse)");
const getRenderPixelRatio = () => Math.min(window.devicePixelRatio || 1, coarsePointerQuery.matches ? 1.25 : 1.7);
const renderer = new THREE.WebGLRenderer({ antialias: !coarsePointerQuery.matches, powerPreference: "high-performance" });
renderer.setPixelRatio(getRenderPixelRatio());
renderer.shadowMap.enabled = !coarsePointerQuery.matches;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
container.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xe8fbff, 0x7184a0, 2.1));
const sun = new THREE.DirectionalLight(0xfff5dc, 3.1);
sun.position.set(-7, 13, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(coarsePointerQuery.matches ? 512 : 1024, coarsePointerQuery.matches ? 512 : 1024);
sun.shadow.camera.left = -15;
sun.shadow.camera.right = 15;
sun.shadow.camera.top = 15;
sun.shadow.camera.bottom = -15;
sun.shadow.bias = -0.00025;
scene.add(sun);

const fill = new THREE.DirectionalLight(0xffffff, 0.8);
fill.position.set(7, 5, -8);
scene.add(fill);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(180, 180),
  new THREE.MeshStandardMaterial({ color: 0x7dc9b3, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -5.5;
ground.receiveShadow = true;
scene.add(ground);

const grid = {
  columns: 7,
  rows: 7,
  tileSize: 1.78,
  gap: 0.14
};
grid.stride = grid.tileSize + grid.gap;
grid.width = grid.columns * grid.tileSize + (grid.columns - 1) * grid.gap;
grid.minX = -grid.width / 2;
grid.minZ = -grid.width / 2;
grid.maxX = grid.minX + grid.width;
grid.maxZ = grid.minZ + grid.width;

const platform = new THREE.Mesh(
  new THREE.BoxGeometry(grid.width + 1.2, 0.5, grid.width + 1.2),
  new THREE.MeshStandardMaterial({ color: 0x344c70, roughness: 0.84 })
);
platform.position.set(0, -0.38, 0);
platform.castShadow = true;
platform.receiveShadow = true;
scene.add(platform);

const tiles = [];
const tileGeometry = new THREE.BoxGeometry(grid.tileSize, 0.24, grid.tileSize);
const tileMaterials = [
  new THREE.MeshStandardMaterial({ color: 0x5c84c9, roughness: 0.58, metalness: 0.04 }),
  new THREE.MeshStandardMaterial({ color: 0x72a3d8, roughness: 0.58, metalness: 0.04 }),
  new THREE.MeshStandardMaterial({ color: 0x66b8b0, roughness: 0.58, metalness: 0.04 })
];
const edgeMaterial = new THREE.MeshStandardMaterial({ color: 0x304e7a, roughness: 0.8 });

for (let row = 0; row < grid.rows; row += 1) {
  for (let column = 0; column < grid.columns; column += 1) {
    const id = row * grid.columns + column;
    const tile = new THREE.Mesh(tileGeometry, tileMaterials[(row + column) % tileMaterials.length].clone());
    tile.position.set(
      grid.minX + column * grid.stride + grid.tileSize / 2,
      0,
      grid.minZ + row * grid.stride + grid.tileSize / 2
    );
    tile.castShadow = true;
    tile.receiveShadow = true;
    tile.userData = { id, state: "safe", warningAt: 0, recoverAt: 0 };
    scene.add(tile);
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(grid.tileSize + 0.05, 0.08, grid.tileSize + 0.05),
      edgeMaterial
    );
    trim.position.set(tile.position.x, -0.15, tile.position.z);
    scene.add(trim);
    tile.userData.trim = trim;
    tiles.push(tile);
  }
}

function addCloud(x, y, z, scale) {
  const cloud = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf4fdff, roughness: 1 });
  for (let i = 0; i < 4; i += 1) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 10), cloudMat);
    puff.position.set((i - 1.5) * 0.72, (i % 2) * 0.18, Math.sin(i * 2) * 0.12);
    puff.scale.set(1.15, 0.68, 0.72);
    cloud.add(puff);
  }
  cloud.position.set(x, y, z);
  cloud.scale.setScalar(scale);
  scene.add(cloud);
  return cloud;
}

const clouds = [
  addCloud(-11, 4.5, -8, 1.35),
  addCloud(10, 5.5, -11, 1.1),
  addCloud(12, 3.6, 7, 0.9),
  addCloud(-12, 6.2, 8, 0.8)
];

const decorGroup = new THREE.Group();
scene.add(decorGroup);
for (let i = 0; i < 9; i += 1) {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.38 + (i % 3) * 0.08, 0.045, 8, 24),
    new THREE.MeshStandardMaterial({ color: [0xffcf67, 0xff8d76, 0x9b91ef][i % 3], roughness: 0.45 })
  );
  const angle = (i / 9) * Math.PI * 2;
  ring.position.set(Math.cos(angle) * 10.5, 2 + (i % 3) * 0.85, Math.sin(angle) * 10.5);
  ring.rotation.set(Math.PI / 2.8, angle, 0);
  decorGroup.add(ring);
}

const characterLooks = [
  { id: "bubble", name: "BUBBLE BOT", description: "A cheerful all-rounder with a big heart and bouncy steps.", headColor: 0xffd2a3, shoeColor: 0x5b63d8 },
  { id: "sprout", name: "SPROUT", description: "A curious little explorer, ready to grow into the chaos.", headColor: 0xc9f19a, shoeColor: 0x477c59, ears: true },
  { id: "comet", name: "COMET", description: "A speedy space cadet with a visor and cosmic confidence.", headColor: 0xb7d9ff, shoeColor: 0x394c78, visor: true }
];
const suitColors = {
  coral: { label: "CORAL", value: 0xff8b62, accent: 0xc8ff65 },
  blue: { label: "BLUE", value: 0x579fe0, accent: 0xffd166 },
  purple: { label: "PURPLE", value: 0x9b83df, accent: 0x8df0d0 },
  lime: { label: "LIME", value: 0x8ecb64, accent: 0xff987c },
  gold: { label: "GOLD", value: 0xe4b84f, accent: 0xfff0a8 },
  mint: { label: "MINT", value: 0x65cbb0, accent: 0xffd8a8 }
};
const PROGRESS_KEY = "chaos-club-progress-v1";
let progressStorage = getAvailableStorage(() => window.localStorage);
const xpValue = document.querySelector("#xp-value");
const unlockHint = document.querySelector("#unlock-hint");
const achievementCount = document.querySelector("#achievement-count");
const achievementChips = [...document.querySelectorAll("[data-achievement]")];
function loadProgress() {
  try {
    const saved = JSON.parse(progressStorage.getItem(PROGRESS_KEY) || "{}");
    return {
      xp: Number.isFinite(saved.xp) ? Math.max(0, saved.xp) : 0,
      roundsPlayed: Number.isFinite(saved.roundsPlayed) ? Math.max(0, saved.roundsPlayed) : 0,
      wins: Number.isFinite(saved.wins) ? Math.max(0, saved.wins) : 0,
      bestSurvival: Number.isFinite(saved.bestSurvival) ? Math.max(0, saved.bestSurvival) : 0
    };
  } catch {
    return { xp: 0, roundsPlayed: 0, wins: 0, bestSurvival: 0 };
  }
}
let progression = loadProgress();
const dailyChallenge = getDailyChallenge();
const DAILY_KEY = "chaos-club-daily-v1";
function loadDailyState() {
  try { return createDailyState(dailyChallenge, JSON.parse(progressStorage.getItem(DAILY_KEY) || "null")); }
  catch { return createDailyState(dailyChallenge); }
}
let dailyState = loadDailyState();
function attachCrazyGamesStorage(storage) {
  try {
    const legacyStorage = getAvailableStorage(() => window.localStorage);
    for (const key of [PROGRESS_KEY, DAILY_KEY]) {
      const legacyValue = legacyStorage.getItem(key);
      if (storage.getItem(key) === null && legacyValue !== null) storage.setItem(key, legacyValue);
    }
    progressStorage = storage;
    progression = loadProgress();
    dailyState = loadDailyState();
    syncProgressUI();
    syncDailyUI();
  } catch (error) {
    console.warn("CrazyGames cloud save is unavailable. Keeping local progress.", error);
  }
}
function syncDailyUI() {
  dailyTitle.textContent = dailyChallenge.title;
  dailyDescription.textContent = dailyChallenge.description;
  dailyProgress.textContent = dailyState.completed ? "COMPLETED" : `${dailyState.progress}/${dailyChallenge.target} ${dailyChallenge.unit.toUpperCase()}`;
  dailyReward.textContent = dailyState.completed ? "REWARD CLAIMED" : `+${dailyChallenge.reward} XP`;
}
function saveDailyState() {
  try { progressStorage.setItem(DAILY_KEY, JSON.stringify(dailyState)); } catch { /* Local storage may be unavailable. */ }
}
function saveProgress() {
  try { progressStorage.setItem(PROGRESS_KEY, JSON.stringify(progression)); } catch { /* Storage may be unavailable in private browsing. */ }
}
function syncProgressUI() {
  const unlocked = getUnlockedColorIds(progression.xp);
  const achievements = getUnlockedAchievementIds(progression);
  achievementCount.textContent = `${achievements.length}/${achievementChips.length}`;
  achievementChips.forEach((chip) => {
    const earned = achievements.includes(chip.dataset.achievement);
    chip.classList.toggle("is-unlocked", earned);
    chip.setAttribute("aria-label", `${chip.title}: ${earned ? "unlocked" : "locked"}`);
  });
  xpValue.textContent = `${progression.xp} XP`;
  colorButtons.forEach((button) => {
    const isUnlocked = unlocked.includes(button.dataset.color);
    button.disabled = !isUnlocked;
    button.title = isUnlocked ? suitColors[button.dataset.color].label : `Unlock at ${button.dataset.color === "gold" ? 35 : 75} XP`;
    button.setAttribute("aria-label", isUnlocked ? suitColors[button.dataset.color].label : `${suitColors[button.dataset.color].label}, locked`);
  });
  if (!unlocked.includes("gold")) unlockHint.textContent = `Earn ${Math.max(0, 35 - progression.xp)} more XP to unlock GOLD. MINT unlocks at 75 XP.`;
  else if (!unlocked.includes("mint")) unlockHint.textContent = `GOLD unlocked! Earn ${75 - progression.xp} more XP to unlock MINT.`;
  else unlockHint.textContent = "GOLD and MINT unlocked. Keep playing to build your Club XP.";
}
let selectedLook = 0;
let selectedColor = "coral";
let character = createToyCharacter(THREE, { ...characterLooks[0], bodyColor: suitColors.coral.value, accentColor: suitColors.coral.accent });
const hazards = [];
const remotePlayers = new Map();
let lastPartySyncAt = 0;
const pickups = [];
const lootItems = [];
const pickupGeometry = new THREE.OctahedronGeometry(0.38, 0);
const pickupMaterial = new THREE.MeshStandardMaterial({ color: 0xffd36e, emissive: 0xc47a16, emissiveIntensity: 0.7, metalness: 0.12, roughness: 0.28 });
const pickupRingGeometry = new THREE.TorusGeometry(0.56, 0.045, 8, 24);
const pickupRingMaterial = new THREE.MeshBasicMaterial({ color: 0xfff0a8 });
const lootGeometries = [new THREE.OctahedronGeometry(0.27, 0), new THREE.SphereGeometry(0.3, 12, 10), new THREE.BoxGeometry(0.52, 0.42, 0.42)];
const lootMaterials = [
  new THREE.MeshStandardMaterial({ color: 0xffd36e, emissive: 0xb87512, emissiveIntensity: 0.5, metalness: 0.25, roughness: 0.3 }),
  new THREE.MeshStandardMaterial({ color: 0xff9b83, emissive: 0x9b3d2b, emissiveIntensity: 0.28, roughness: 0.48 }),
  new THREE.MeshStandardMaterial({ color: 0x9db9f2, emissive: 0x405eaa, emissiveIntensity: 0.35, metalness: 0.18, roughness: 0.32 })
];
const lootRingGeometry = new THREE.TorusGeometry(0.48, 0.035, 7, 20);
const lootRingMaterial = new THREE.MeshBasicMaterial({ color: 0xfff0b8 });

const particles = [];
const particleGeometry = new THREE.SphereGeometry(0.075, 7, 6);
const particleColors = { mint: 0x9cf0d0, gold: 0xffd16a, coral: 0xff8b72, blue: 0x8bdcf2, white: 0xffffff };

function spawnBurst(x, y, z, color = particleColors.mint, count = 12, power = 2.1) {
  if (prefersReducedMotion) return;
  for (let i = 0; i < count; i += 1) {
    if (particles.length >= 110) {
      const oldest = particles.shift();
      scene.remove(oldest.mesh);
      oldest.material.dispose();
    }
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false });
    const mesh = new THREE.Mesh(particleGeometry, material);
    mesh.position.set(x, y, z);
    const direction = new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 1.5 + 0.25, (Math.random() - 0.5) * 2).normalize();
    mesh.scale.setScalar(0.55 + Math.random() * 0.8);
    scene.add(mesh);
    particles.push({ mesh, material, velocity: direction.multiplyScalar(power * (0.55 + Math.random() * 0.75)), life: 0.38 + Math.random() * 0.32, maxLife: 0.7 });
  }
}

function updateParticles(dt) {
  if (prefersReducedMotion) {
    for (const particle of particles) {
      scene.remove(particle.mesh);
      particle.material.dispose();
    }
    particles.length = 0;
    return;
  }
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const particle = particles[i];
    particle.life -= dt;
    if (particle.life <= 0) {
      scene.remove(particle.mesh);
      particle.material.dispose();
      particles.splice(i, 1);
      continue;
    }
    particle.velocity.y -= 5.8 * dt;
    particle.mesh.position.addScaledVector(particle.velocity, dt);
    particle.mesh.rotation.x += dt * 5;
    particle.mesh.rotation.z += dt * 4;
    const fade = Math.max(0, particle.life / particle.maxLife);
    particle.material.opacity = fade;
    particle.mesh.scale.setScalar(fade * 0.8);
  }
}

const hazardGeometry = new THREE.SphereGeometry(0.58, 20, 16);
const hazardRingGeometry = new THREE.TorusGeometry(0.61, 0.055, 8, 24);
const hazardRingMaterial = new THREE.MeshStandardMaterial({ color: 0xffd16a, roughness: 0.38 });
scene.add(character);

// A small turntable gives the selected toy a proper pre-match showroom.
const showroom = new THREE.Group();
const podiumBase = new THREE.Mesh(
  new THREE.CylinderGeometry(1.34, 1.48, 0.24, 48),
  new THREE.MeshStandardMaterial({ color: 0x476b8b, roughness: 0.48, metalness: 0.12 })
);
podiumBase.position.y = -0.02;
podiumBase.castShadow = true;
podiumBase.receiveShadow = true;
showroom.add(podiumBase);
const podiumTop = new THREE.Mesh(
  new THREE.CylinderGeometry(1.22, 1.34, 0.12, 48),
  new THREE.MeshStandardMaterial({ color: 0xffd36e, roughness: 0.42, metalness: 0.08 })
);
podiumTop.position.y = 0.16;
podiumTop.castShadow = true;
showroom.add(podiumTop);
const podiumRing = new THREE.Mesh(
  new THREE.TorusGeometry(1.42, 0.045, 10, 56),
  new THREE.MeshStandardMaterial({ color: 0xff9277, emissive: 0x6f281c, emissiveIntensity: 0.18, roughness: 0.35 })
);
podiumRing.rotation.x = Math.PI / 2;
podiumRing.position.y = 0.12;
showroom.add(podiumRing);
const halo = new THREE.Mesh(
  new THREE.TorusGeometry(1.08, 0.035, 10, 56),
  new THREE.MeshStandardMaterial({ color: 0x9cf0d0, emissive: 0x2b8b75, emissiveIntensity: 0.22, roughness: 0.35 })
);
halo.rotation.x = Math.PI / 2;
halo.position.y = 2.85;
showroom.add(halo);
scene.add(showroom);
showroom.visible = true;
const showroomCameraPosition = new THREE.Vector3(0, 4.15, 7.6);

const state = {
  running: false,
  paused: false,
  finished: false,
  elapsed: 0,
  nextWaveAt: WAVE_INTERVAL,
  wave: 0,
  cameraYaw: 0,
  cameraPitch: 0,
  move: { x: 0, y: 0 },
  velocityX: 0,
  velocityZ: 0,
  verticalVelocity: 0,
  jumpHeight: 0,
  dashUntil: 0,
  dashReadyAt: 0,
  falling: false,
  landingTimer: 0,
  dashTrailAt: 0,
  pointerDown: false,
  lastPointerX: 0,
  lastPointerY: 0,
  bestTime: 0,
  mode: "fall",
  nextHazardAt: 950,
  hazardsDodged: 0,
  pickupsCollected: 0,
  freezeActive: false,
  freezeUntil: 0,
  nextFreezeAt: 2800,
  freezesSurvived: 0,
  memorySequence: [],
  memoryIndex: 0,
  memoryRevealIndex: 0,
  memoryLitPad: -1,
  memoryPhase: "idle",
  memoryNextAt: 0,
  memoryRound: 1,
  memoryStarted: false,
  lootScore: 0,
  nextLootAt: 900,
  countdownRemaining: 0
};

const clock = new THREE.Clock();
const cameraTarget = new THREE.Vector3(0, 1.2, 0);
const cameraDesired = new THREE.Vector3();
let elapsedTime = 0;
let matchRandom = Math.random;
let roundPausedAt = 0;

function updateMatchFeedback() {
  const remaining = Math.max(0, GAME_DURATION - state.elapsed / 1000);
  const remainingSeconds = Math.ceil(remaining);
  roundProgress.setAttribute("aria-valuenow", String(remainingSeconds));
  roundProgressFill.style.transform = `scaleX(${remaining / GAME_DURATION})`;

  const cooldown = Math.max(0, state.dashReadyAt - elapsedTime);
  const dashAvailable = state.running && !state.paused && state.countdownRemaining <= 0 && cooldown <= 0;
  dashButton.disabled = !dashAvailable;
  if (dashAvailable) {
    dashStatus.textContent = "DASH READY";
    dashStatus.classList.add("is-ready");
    dashButton.textContent = "DASH";
  } else if (state.running && state.countdownRemaining > 0) {
    dashStatus.textContent = "DASH LOCKED";
    dashStatus.classList.remove("is-ready");
    dashButton.textContent = "WAIT";
  } else if (state.running && !state.paused && cooldown > 0) {
    dashStatus.textContent = `DASH ${(cooldown / 1000).toFixed(1)}s`;
    dashStatus.classList.remove("is-ready");
    dashButton.textContent = `${(cooldown / 1000).toFixed(1)}s`;
  } else {
    dashStatus.textContent = state.paused ? "DASH PAUSED" : "DASH READY";
    dashStatus.classList.toggle("is-ready", !state.running);
    dashButton.textContent = "DASH";
  }
}

function setTileState(tile, nextState, now = elapsedTime) {
  tile.userData.state = nextState;
  const material = tile.material;
  if (nextState === "safe") {
    material.color.setHex([0x5c84c9, 0x72a3d8, 0x66b8b0][tile.userData.id % 3]);
    material.emissive.setHex(0x000000);
    material.emissiveIntensity = 0;
    material.transparent = false;
    material.opacity = 1;
    tile.scale.set(1, 1, 1);
    tile.visible = true;
    tile.userData.trim.visible = true;
  } else if (nextState === "warning") {
    material.color.setHex(0xffbd58);
    material.emissive.setHex(0xff7a24);
    material.emissiveIntensity = 0.8;
    tile.visible = true;
    tile.userData.trim.visible = true;
    tile.userData.warningAt = now + WARNING_DURATION;
  } else {
    tile.visible = false;
    tile.userData.trim.visible = false;
    tile.userData.recoverAt = now + TILE_RECOVERY;
  }
}

function applyCharacter() {
  const look = characterLooks[selectedLook];
  const color = suitColors[selectedColor];
  const nextCharacter = createToyCharacter(THREE, {
    ...look,
    bodyColor: color.value,
    accentColor: color.accent
  });
  nextCharacter.position.copy(character.position);
  nextCharacter.rotation.copy(character.rotation);
  scene.remove(character);
  character = nextCharacter;
  scene.add(character);
  characterName.textContent = look.name;
  characterDescription.textContent = look.description;
  colorName.textContent = color.label;
  characterButtons.forEach((button, index) => {
    const active = index === selectedLook;
    button.classList.toggle("is-selected", active);
    button.setAttribute("aria-pressed", String(active));
  });
  colorButtons.forEach((button) => {
    const active = button.dataset.color === selectedColor;
    button.classList.toggle("is-selected", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

function setMode(mode) {
  if (state.running) return;
  state.mode = mode;
  fallModeButton.classList.toggle("is-selected", mode === "fall");
  dodgeModeButton.classList.toggle("is-selected", mode === "dodge");
  speedModeButton.classList.toggle("is-selected", mode === "speed");
  freezeModeButton.classList.toggle("is-selected", mode === "freeze");
  memoryModeButton.classList.toggle("is-selected", mode === "memory");
  lootModeButton.classList.toggle("is-selected", mode === "loot");
  fallModeButton.setAttribute("aria-pressed", String(mode === "fall"));
  dodgeModeButton.setAttribute("aria-pressed", String(mode === "dodge"));
  speedModeButton.setAttribute("aria-pressed", String(mode === "speed"));
  freezeModeButton.setAttribute("aria-pressed", String(mode === "freeze"));
  memoryModeButton.setAttribute("aria-pressed", String(mode === "memory"));
  lootModeButton.setAttribute("aria-pressed", String(mode === "loot"));
  memoryPanel.hidden = true;
  gameShell.classList.remove("memory-mode");
  modeLabel.textContent = mode === "fall" ? "DON'T FALL" : mode === "dodge" ? "DODGE EVERYTHING" : mode === "speed" ? "SPEED MADNESS" : mode === "freeze" ? "FREEZE!" : mode === "memory" ? "MEMORY MAYHEM" : "GRAB THE LOOT";
  dialogTitle.innerHTML = mode === "fall" ? "DON'T<br /><span>FALL!</span>" : mode === "dodge" ? "DODGE<br /><span>EVERYTHING!</span>" : mode === "speed" ? "SPEED<br /><span>MADNESS!</span>" : mode === "freeze" ? "FREEZE<br /><span>DON'T MOVE!</span>" : mode === "memory" ? "MEMORY<br /><span>MAYHEM!</span>" : "GRAB<br /><span>THE LOOT!</span>";
  dialogCopy.textContent = mode === "fall"
    ? "The floor is your friend. Until it isn't. Keep moving, dodge the glowing tiles and stay in the arena for 45 seconds."
    : mode === "dodge" ? "Rolling hazards are coming from every side. Keep moving and jump over them. Survive for 45 seconds."
    : mode === "speed" ? "Collect 12 golden energy orbs before the timer runs out. Move fast and sweep the arena!" : mode === "freeze" ? "Move while the signal says MOVE. Stop completely when FREEZE appears. Any movement during a freeze ends your round." : mode === "memory" ? "Watch the four glowing pads, then repeat the sequence in the same order. Each correct pattern gets longer. Make it through 45 seconds!" : "Race around the arena to collect treasure. Coins are worth 1, loot bags 3 and treasure chests 5. Reach 18 points before the 45-second timer ends!";
  playButton.innerHTML = "LET'S PLAY <span aria-hidden=\"true\">→</span>";
}

function beginMemorySequence() {
  state.memorySequence = createMemorySequence(Math.min(8, state.memoryRound + 2), matchRandom);
  state.memoryIndex = 0;
  state.memoryRevealIndex = 0;
  state.memoryLitPad = -1;
  state.memoryPhase = "reveal";
  state.memoryNextAt = state.elapsed + 450;
  memoryRoundLabel.textContent = "PATTERN " + String(state.memoryRound).padStart(2, "0");
  memoryStatus.textContent = "WATCH THE PATTERN";
  memoryPads.forEach((pad) => { pad.disabled = true; pad.classList.remove("is-lit", "is-tapped"); });
}

function updateMemoryMode() {
  if (state.memoryPhase === "between" && state.elapsed >= state.memoryNextAt) {
    beginMemorySequence();
    return;
  }
  if (state.memoryPhase !== "reveal" || state.elapsed < state.memoryNextAt) return;
  if (state.memoryLitPad !== -1) {
    memoryPads[state.memoryLitPad].classList.remove("is-lit");
    state.memoryLitPad = -1;
    state.memoryNextAt = state.elapsed + 160;
    return;
  }
  if (state.memoryRevealIndex < state.memorySequence.length) {
    state.memoryLitPad = state.memorySequence[state.memoryRevealIndex];
    memoryPads[state.memoryLitPad].classList.add("is-lit");
    state.memoryRevealIndex += 1;
    state.memoryNextAt = state.elapsed + 500;
    audio.play("warning");
    return;
  }
  state.memoryPhase = "input";
  memoryStatus.textContent = "YOUR TURN!";
  memoryPads.forEach((pad) => { pad.disabled = false; });
}

function handleMemoryTap(padIndex) {
  if (!state.running || state.paused || state.mode !== "memory" || state.countdownRemaining > 0 || state.memoryPhase !== "input") return;
  const result = evaluateMemoryTap(state.memorySequence, state.memoryIndex, padIndex);
  memoryPads.forEach((pad) => pad.classList.remove("is-tapped"));
  memoryPads[padIndex]?.classList.add("is-tapped");
  if (!result.correct) {
    finishGame(false);
    return;
  }
  state.memoryIndex = result.nextIndex;
  audio.play("dodge");
  if (result.complete) {
    state.memoryRound += 1;
    waveValue.textContent = String(state.memoryRound).padStart(2, "0");
    state.memoryPhase = "between";
    state.memoryNextAt = state.elapsed + 700;
    memoryStatus.textContent = "NICE! NEXT PATTERN";
    memoryPads.forEach((pad) => { pad.disabled = true; });
  }
}

function clearLoot() {
  for (const item of lootItems) {
    scene.remove(item.group);
  }
  lootItems.length = 0;
}

function spawnLoot() {
  if (lootItems.length >= 4 || state.lootScore >= 18) return;
  const value = getLootValue(matchRandom);
  let x = 0, z = 0;
  for (let attempt = 0; attempt < 18; attempt += 1) {
    const column = Math.floor(matchRandom() * grid.columns);
    const row = Math.floor(matchRandom() * grid.rows);
    x = grid.minX + column * grid.stride + grid.tileSize / 2;
    z = grid.minZ + row * grid.stride + grid.tileSize / 2;
    if (Math.hypot(x - character.position.x, z - character.position.z) > 1.8 && !lootItems.some((item) => Math.hypot(item.group.position.x - x, item.group.position.z - z) < 1.05)) break;
  }
  const kind = value === 1 ? 0 : value === 3 ? 1 : 2;
  const group = new THREE.Group();
  const treasure = new THREE.Mesh(lootGeometries[kind], lootMaterials[kind]);
  treasure.position.y = 0.25;
  group.add(treasure);
  const ring = new THREE.Mesh(lootRingGeometry, lootRingMaterial);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.05;
  group.add(ring);
  if (kind === 2) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 0.45), lootMaterials[0]);
    band.position.y = 0.25;
    group.add(band);
  }
  group.position.set(x, 0.78, z);
  scene.add(group);
  lootItems.push({ group, value, phase: matchRandom() * Math.PI * 2 });
}

function updateLoot(dt) {
  if (state.elapsed >= state.nextLootAt && lootItems.length < 4 && state.lootScore < 18) {
    spawnLoot();
    state.nextLootAt = state.elapsed + 1250;
  }
  for (let i = lootItems.length - 1; i >= 0; i -= 1) {
    const item = lootItems[i];
    item.phase += dt * 2.5;
    item.group.rotation.y += dt * 1.15;
    item.group.position.y = 0.78 + Math.sin(item.phase) * 0.12;
    if (Math.hypot(character.position.x - item.group.position.x, character.position.z - item.group.position.z) < 0.92) {
      const result = addLootScore(state.lootScore, item.value);
      state.lootScore = result.score;
      spawnBurst(item.group.position.x, 0.85, item.group.position.z, item.value === 1 ? particleColors.gold : item.value === 3 ? particleColors.coral : particleColors.blue, 12 + item.value * 2, 1.8);
      scene.remove(item.group);
      lootItems.splice(i, 1);
      waveValue.textContent = String(state.lootScore).padStart(2, "0");
      audio.play("dodge");
      statusValue.textContent = result.complete ? "TREASURE TARGET REACHED!" : item.value === 5 ? "BIG TREASURE! +5" : item.value === 3 ? "LOOT BAG! +3" : "COIN COLLECTED! +1";
      if (result.complete) {
        finishGame(true);
        return;
      }
    }
  }
}

function clearPickups() {
  for (const pickup of pickups) scene.remove(pickup.group);
  pickups.length = 0;
}

function spawnPickup(sharedEvent = null) {
  if (pickups.length >= 5 || state.pickupsCollected >= 12) return;
  if (sharedEvent && pickups.some((item) => item.pickupId === sharedEvent.pickupId)) return;
  let x = 0, z = 0;
  if (sharedEvent && Number.isInteger(sharedEvent.column) && Number.isInteger(sharedEvent.row)) {
    x = grid.minX + sharedEvent.column * grid.stride + grid.tileSize / 2;
    z = grid.minZ + sharedEvent.row * grid.stride + grid.tileSize / 2;
  } else for (let attempt = 0; attempt < 16; attempt += 1) {
    const column = Math.floor(matchRandom() * grid.columns);
    const row = Math.floor(matchRandom() * grid.rows);
    x = grid.minX + column * grid.stride + grid.tileSize / 2;
    z = grid.minZ + row * grid.stride + grid.tileSize / 2;
    if (Math.hypot(x - character.position.x, z - character.position.z) > 2.4 && !pickups.some((item) => Math.hypot(item.group.position.x - x, item.group.position.z - z) < 1.2)) break;
  }
  const group = new THREE.Group();
  const gem = new THREE.Mesh(pickupGeometry, pickupMaterial);
  const ring = new THREE.Mesh(pickupRingGeometry, pickupRingMaterial);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.25;
  group.add(gem, ring);
  group.position.set(x, 0.85, z);
  scene.add(group);
  pickups.push({ group, phase: matchRandom() * Math.PI * 2, pickupId: sharedEvent?.pickupId ?? null, requested: false });
}

function applySharedPickupCollection(message) {
  const index = pickups.findIndex((pickup) => pickup.pickupId === message.pickupId);
  if (index >= 0) {
    const pickup = pickups[index];
    spawnBurst(pickup.group.position.x, 0.9, pickup.group.position.z, particleColors.gold, 15, 2.2);
    scene.remove(pickup.group);
    pickups.splice(index, 1);
  }
  state.pickupsCollected = Math.max(state.pickupsCollected, Number(message.collected) || 0);
  waveValue.textContent = String(state.pickupsCollected).padStart(2, "0");
  audio.play("dodge");
  statusValue.textContent = message.collectorId === partyClientId ? "NICE PICKUP!" : "A PLAYER GOT AN ORB!";
}
function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i -= 1) {
    const pickup = pickups[i];
    pickup.phase += dt * 2.8;
    pickup.group.rotation.y += dt * 1.7;
    pickup.group.position.y = 0.82 + Math.sin(pickup.phase) * 0.14;
    if (Math.hypot(character.position.x - pickup.group.position.x, character.position.z - pickup.group.position.z) < 0.88) {
      if (partyRoomCode && pickup.pickupId !== null) {
        if (!pickup.requested) {
          pickup.requested = partySend("COLLECT_PICKUP", { pickupId: pickup.pickupId });
        }
        continue;
      }
      spawnBurst(pickup.group.position.x, 0.9, pickup.group.position.z, particleColors.gold, 15, 2.2);
      scene.remove(pickup.group);
      pickups.splice(i, 1);
      state.pickupsCollected += 1;
      waveValue.textContent = String(state.pickupsCollected).padStart(2, "0");
      audio.play("dodge");
      statusValue.textContent = state.pickupsCollected >= 12 ? "ALL ORBS COLLECTED!" : "NICE PICKUP!";
      if (state.pickupsCollected >= 12) { finishGame(true); return; }
      if (pickups.length < 5) spawnPickup();
    }
  }
}

function spawnHazard(sharedEvent = null) {
  const axis = sharedEvent?.axis ?? (matchRandom() < 0.5 ? "x" : "z");
  const lane = Number.isInteger(sharedEvent?.laneIndex) ? sharedEvent.laneIndex * grid.stride : (Math.floor(matchRandom() * 7) - 3) * grid.stride;
  const fromNegative = typeof sharedEvent?.fromNegative === "boolean" ? sharedEvent.fromNegative : matchRandom() < 0.5;
  const start = fromNegative ? -grid.width / 2 - 1 : grid.width / 2 + 1;
  const speed = Number.isFinite(sharedEvent?.speed) ? sharedEvent.speed : (fromNegative ? 1 : -1) * (4.2 + Math.min(2.6, state.elapsed / 18000));
  const material = new THREE.MeshStandardMaterial({ color: 0xff6e64, roughness: 0.42, metalness: 0.04, emissive: 0x8f211b, emissiveIntensity: 0.38 });
  const mesh = new THREE.Mesh(hazardGeometry, material);
  const ring = new THREE.Mesh(hazardRingGeometry, hazardRingMaterial);
  const x = axis === "x" ? start : lane;
  const z = axis === "z" ? start : lane;
  mesh.position.set(x, 0.63, z);
  if (Number.isFinite(sharedEvent?.spawnAt)) {
    const age = Math.max(0, (Date.now() - sharedEvent.spawnAt) / 1000);
    if (axis === "x") mesh.position.x += speed * age;
    else mesh.position.z += speed * age;
  }
  ring.position.copy(mesh.position);
  ring.rotation.x = Math.PI / 2;
  mesh.castShadow = true;
  ring.castShadow = true;
  scene.add(mesh, ring);
  hazards.push({ mesh, ring, axis, speed });
  audio.play("hazard");
}

let partyCollisionPending = false;
function updateHazards(dt) {
  for (let i = hazards.length - 1; i >= 0; i -= 1) {
    const hazard = hazards[i];
    const distance = hazard.speed * dt;
    if (hazard.axis === "x") {
      hazard.mesh.position.x += distance;
      hazard.ring.position.x += distance;
    } else {
      hazard.mesh.position.z += distance;
      hazard.ring.position.z += distance;
    }
    hazard.mesh.rotation.x += dt * 2.4;
    hazard.mesh.rotation.z += dt * 1.7;
    hazard.ring.rotation.z += dt * 1.2;
    if (Math.abs(hazard.mesh.position.x) > grid.width / 2 + 2 || Math.abs(hazard.mesh.position.z) > grid.width / 2 + 2) {
      scene.remove(hazard.mesh);
      scene.remove(hazard.ring);
      hazard.mesh.material.dispose();
      hazards.splice(i, 1);
      state.hazardsDodged += 1;
      audio.play("dodge");
      waveValue.textContent = String(state.hazardsDodged).padStart(2, "0");
      continue;
    }
    if (isHazardCollision(character.position.x, character.position.z, state.jumpHeight, hazard.mesh.position.x, hazard.mesh.position.z)) {
      if (partyRoomCode) {
        if (!partyCollisionPending) {
          partyCollisionPending = true;
          spawnBurst(character.position.x, 0.7, character.position.z, particleColors.coral, 22, 3.1);
          statusValue.textContent = "HIT! CHECKING RESULT...";
        }
        return;
      }
      spawnBurst(character.position.x, 0.7, character.position.z, particleColors.coral, 22, 3.1);
      finishGame(false);
      return;
    }
  }
}

function applySharedTileWave(message) {
  if (!Array.isArray(message.tileIds)) return;
  const ids = [...new Set(message.tileIds)].filter((id) => Number.isInteger(id) && id >= 0 && id < tiles.length);
  if (!ids.length) return;
  state.wave = Number.isInteger(message.wave) ? message.wave : state.wave + 1;
  waveValue.textContent = String(state.wave).padStart(2, "0");
  const untilSpawn = Number.isFinite(message.spawnAt) ? message.spawnAt - Date.now() : 0;
  const dropAt = elapsedTime + untilSpawn + WARNING_DURATION;
  for (const id of ids) {
    if (dropAt <= elapsedTime) setTileState(tiles[id], "gone", dropAt);
    else setTileState(tiles[id], "warning", elapsedTime + untilSpawn);
  }
  audio.play("warning");
  statusValue.textContent = "GLOWING TILES ARE ABOUT TO DROP";
}

function startWave() {
  state.wave += 1;
  waveValue.textContent = String(state.wave).padStart(2, "0");
  const ids = chooseWaveTiles(tiles.map((tile) => ({ id: tile.userData.id, state: tile.userData.state })), 4 + Math.floor(matchRandom() * 2), matchRandom);
  for (const id of ids) setTileState(tiles[id], "warning");
  audio.play("warning");
  statusValue.textContent = "GLOWING TILES ARE ABOUT TO DROP";
}

function updateTiles(now) {
  for (const tile of tiles) {
    const tileState = tile.userData.state;
    if (tileState === "warning") {
      const pulse = 0.88 + Math.sin(now * 0.025 + tile.userData.id) * 0.13;
      tile.material.emissiveIntensity = pulse;
      const scale = 1 + Math.sin(now * 0.035) * 0.025;
      tile.scale.set(scale, 1, scale);
      if (now >= tile.userData.warningAt) {
        setTileState(tile, "gone", now);
        spawnBurst(tile.position.x, 0.04, tile.position.z, particleColors.gold, 7, 1.55);
        if (now - lastTileDropSoundAt > 120) {
          audio.play("drop");
          lastTileDropSoundAt = now;
        }
      }
    } else if (tileState === "gone" && now >= tile.userData.recoverAt) {
      setTileState(tile, "safe", now);
    }
  }
}

function clearHazards() {
  clearPickups();
  clearLoot();
  for (const hazard of hazards) {
    scene.remove(hazard.mesh);
    scene.remove(hazard.ring);
  }
  hazards.length = 0;
}

function resetArena() {
  clearHazards();
  for (const tile of tiles) setTileState(tile, "safe");
  state.elapsed = 0;
  state.countdownRemaining = 0;
  updateMatchFeedback();
  countdownOverlay.hidden = true;
  lastTileDropSoundAt = -Infinity;
  state.nextWaveAt = WAVE_INTERVAL;
  state.nextHazardAt = 950;
  state.hazardsDodged = 0;
  state.pickupsCollected = 0;
  clearLoot();
  state.lootScore = 0;
  state.nextLootAt = 900;
  state.freezeActive = false;
  state.freezeUntil = 0;
  state.nextFreezeAt = 2800;
  state.freezesSurvived = 0;
  state.memorySequence = [];
  state.memoryIndex = 0;
  state.memoryRevealIndex = 0;
  state.memoryLitPad = -1;
  state.memoryPhase = "idle";
  state.memoryNextAt = 0;
  state.memoryRound = 1;
  state.memoryStarted = false;
  memoryPads.forEach((pad) => { pad.disabled = true; pad.classList.remove("is-lit", "is-tapped"); });
  memoryPanel.hidden = true;
  gameShell.classList.remove("memory-mode");
  state.wave = 0;
  state.velocityX = 0;
  state.velocityZ = 0;
  state.verticalVelocity = 0;
  state.jumpHeight = 0;
  state.falling = false;
  state.landingTimer = 0;
  state.dashTrailAt = 0;
  state.dashUntil = 0;
  state.dashReadyAt = 0;
  state.cameraYaw = 0;
  state.move = { x: 0, y: 0 };
  character.position.set(0, 0, 0);
  character.rotation.set(0, 0, 0);
  character.visible = true;
  waveValue.textContent = state.mode === "loot" ? "00" : "01";
  const waveLabel = document.querySelector(".wave-card .hud-label");
  if (waveLabel) waveLabel.textContent = state.mode === "loot" ? "SCORE" : "ROUND";
  timeValue.textContent = String(GAME_DURATION);
  statusValue.textContent = state.mode === "fall" ? "GO FIND YOUR FEET" : state.mode === "dodge" ? "WATCH FOR ROLLING HAZARDS" : state.mode === "speed" ? "COLLECT 12 GOLDEN ORBS" : state.mode === "freeze" ? "MOVE WHEN THE SIGNAL SAYS GO" : state.mode === "memory" ? "WATCH THE PATTERN" : "COLLECT TREASURE";
  modeLabel.textContent = state.mode === "fall" ? "DON'T FALL" : state.mode === "dodge" ? "DODGE EVERYTHING" : state.mode === "speed" ? "SPEED MADNESS" : state.mode === "freeze" ? "FREEZE!" : "MEMORY MAYHEM";
  resetJoystick();
}


const remoteSuitPalette = [0x579fe0, 0x9b83df, 0x8ecb64, 0xe4b84f, 0x65cbb0, 0xff8b62, 0x7c9fce];
function removeRemotePlayer(id) {
  const remote = remotePlayers.get(id);
  if (!remote) return;
  scene.remove(remote.mesh);
  remotePlayers.delete(id);
}
function syncRemotePlayers(players) {
  const ids = new Set(players.map((player) => player.id));
  for (const id of remotePlayers.keys()) if (!ids.has(id)) removeRemotePlayer(id);
  players.forEach((player, index) => {
    if (player.id === partyClientId) return;
    let remote = remotePlayers.get(player.id);
    if (!remote) {
      const mesh = createToyCharacter(THREE, {
        bodyColor: remoteSuitPalette[index % remoteSuitPalette.length],
        headColor: 0xffd2a3,
        shoeColor: 0x394c78,
        accentColor: 0xffd166
      });
      mesh.scale.setScalar(0.78);
      mesh.visible = state.running;
      scene.add(mesh);
      remote = { mesh, target: new THREE.Vector3(), targetYaw: 0, name: player.name };
      remotePlayers.set(player.id, remote);
    }
    remote.name = player.name;
  });
}
function resetRemotePlayerPositions() {
  for (const remote of remotePlayers.values()) {
    remote.target.set(0, 0, 0);
    remote.mesh.position.set(0, 0, 0);
    remote.targetYaw = 0;
    remote.mesh.rotation.y = 0;
  }
}
function applyRemotePosition(message) {
  const remote = remotePlayers.get(message.playerId);
  if (!remote || !Number.isFinite(message.x) || !Number.isFinite(message.z)) return;
  remote.target.set(message.x, Number.isFinite(message.y) ? message.y : 0, message.z);
  remote.targetYaw = Number.isFinite(message.rotation) ? message.rotation : 0;
}
function updateRemotePlayers(dt) {
  for (const remote of remotePlayers.values()) {
    remote.mesh.visible = state.running;
    if (!state.running) continue;
    remote.mesh.position.lerp(remote.target, 1 - Math.exp(-18 * dt));
    const yawDelta = Math.atan2(Math.sin(remote.targetYaw - remote.mesh.rotation.y), Math.cos(remote.targetYaw - remote.mesh.rotation.y));
    remote.mesh.rotation.y += yawDelta * (1 - Math.exp(-16 * dt));
    animateToyCharacter(remote.mesh, { moveAmount: remote.mesh.position.distanceTo(remote.target) > 0.04 ? 0.65 : 0 }, elapsedTime / 1000);
  }
}
function broadcastLocalPosition() {
  if (!partyRoomCode || !state.running || state.paused || state.countdownRemaining > 0) return;
  if (elapsedTime - lastPartySyncAt < 50) return;
  lastPartySyncAt = elapsedTime;
  partySend("MOVE", {
    x: Number(character.position.x.toFixed(3)),
    y: Number(character.position.y.toFixed(3)),
    z: Number(character.position.z.toFixed(3)),
    rotation: Number(character.rotation.y.toFixed(3))
  });
}
let partyClientId = window.crypto?.randomUUID?.() ?? "p-" + Math.random().toString(36).slice(2);
let partySocket = null;
let partyServerReady = false;
let partyRoomCode = "";
let partyIsHost = false;
let partyIsReady = false;
let partyPlayers = [];
let partyJoinTimer = 0;
function partySend(type, data = {}) {
  if (!partySocket || partySocket.readyState !== WebSocket.OPEN) return false;
  partySocket.send(JSON.stringify({ type, ...data }));
  return true;
}
function renderPartyLobby() {
  partyRoomCodeLabel.textContent = partyRoomCode || "------";
  partyCopyButton.disabled = !partyRoomCode;
  partyReadyButton.disabled = !partyRoomCode;
  partyLeaveButton.disabled = !partyRoomCode;
  partyStartButton.hidden = !partyRoomCode || !partyIsHost;
  partyStartButton.disabled = !partyIsHost || partyPlayers.length < 1 || partyPlayers.some((player) => !player.ready);
  partyReadyButton.textContent = partyIsReady ? "NOT READY" : "READY UP";
  partyPlayerCount.textContent = partyPlayers.length + "/8";
  partyPlayerList.replaceChildren();
  if (!partyPlayers.length) {
    const empty = document.createElement("li"); empty.className = "party-empty"; empty.textContent = "No room joined yet."; partyPlayerList.append(empty);
  } else {
    for (const player of partyPlayers) {
      const item = document.createElement("li"); item.className = "party-player";
      const name = document.createElement("span"); name.textContent = player.name + (player.id === partyClientId ? " (YOU)" : "");
      const status = document.createElement("strong"); status.textContent = player.host ? "HOST" : player.ready ? "READY" : "NOT READY"; status.className = player.ready ? "is-ready" : "";
      item.append(name, status); partyPlayerList.append(item);
    }
  }
}
function setPartyStatus(message) { partyStatus.textContent = message; }
function clearPartyRoom(message = "You left the room.") {
  if (partyJoinTimer) window.clearTimeout(partyJoinTimer);
  partyJoinTimer = 0; partyRoomCode = ""; partyIsHost = false; partyIsReady = false; partyPlayers = []; partyNameInput.disabled = false;
  syncRemotePlayers([]);
  renderPartyLobby(); setPartyStatus(message);
}
function connectPartyServer() {
  if (partySocket?.readyState === WebSocket.OPEN && partyServerReady) return Promise.resolve(true);
  if (partySocket?.readyState === WebSocket.CONNECTING) return new Promise((resolve) => {
    const started = Date.now();
    const check = () => partyServerReady ? resolve(true) : Date.now() - started > 5000 ? resolve(false) : window.setTimeout(check, 100);
    check();
  });
  if (!partyServerUrl) { setPartyStatus("Online rooms are not connected in this build. Solo mini-games are ready."); return false; }
  partySocket = new WebSocket(partyServerUrl);
  const socket = partySocket;
  setPartyStatus("Connecting to the party server...");
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => { if (!settled) { settled = true; resolve(value); } };
    const timeout = window.setTimeout(() => {
      finish(false);
      if (socket.readyState === WebSocket.CONNECTING || socket.readyState === WebSocket.OPEN) socket.close();
      setPartyStatus("Party server timed out. Check the connection and try again.");
    }, 5000);
    socket.addEventListener("open", () => { setPartyStatus("Waiting for the party server handshake..."); }, { once: true });
    socket.addEventListener("error", () => { window.clearTimeout(timeout); finish(false); setPartyStatus("Party server unavailable. Start the lobby server on port 3001."); }, { once: true });
    socket.addEventListener("close", () => {
      window.clearTimeout(timeout);
      if (partySocket === socket) partyServerReady = false;
      if (partySocket === socket && partyRoomCode) clearPartyRoom("Connection lost. Reconnect to the party server.");
    });
    socket.addEventListener("message", (event) => {
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      if (message.type === "WELCOME") { window.clearTimeout(timeout); partyServerReady = true; partyClientId = message.playerId; finish(true); }
      else if (message.type === "ROOM_STATE") {
        if (partyJoinTimer) window.clearTimeout(partyJoinTimer);
        partyJoinTimer = 0; partyRoomCode = message.code; partyPlayers = Array.isArray(message.players) ? message.players.slice(0, 8) : [];
        partyIsHost = message.hostId === partyClientId;
        partyIsReady = Boolean(partyPlayers.find((player) => player.id === partyClientId)?.ready);
        syncRemotePlayers(partyPlayers);
        partyNameInput.disabled = true; renderPartyLobby();
        setPartyStatus(partyIsHost ? "Room created. Share the code with your friends." : "Joined! Waiting for your party.");
      } else if (message.type === "ROOM_CLOSED") { clearPartyRoom("The host closed this room."); for (const id of remotePlayers.keys()) removeRemotePlayer(id); }
      else if (message.type === "PLAYER_MOVE") applyRemotePosition(message);
      else if (message.type === "TILE_WAVE" && state.running && state.mode === "fall") applySharedTileWave(message);
      else if (message.type === "HAZARD_SPAWN" && state.running && state.mode === "dodge") spawnHazard(message);
      else if (message.type === "PICKUP_SPAWN" && state.running && state.mode === "speed") spawnPickup(message);
      else if (message.type === "PICKUP_COLLECTED" && state.running && state.mode === "speed") applySharedPickupCollection(message);
      else if (message.type === "FREEZE_SIGNAL" && state.running && state.mode === "freeze") {
        const wasFrozen = state.freezeActive;
        state.freezeActive = message.signal === "FREEZE";
        state.freezeUntil = message.startAt + message.durationMs - state.roundStartAt;
        if (state.freezeActive) {
          state.velocityX = 0;
          state.velocityZ = 0;
          state.dashUntil = 0;
          statusValue.textContent = "FREEZE! DON'T MOVE!";
          audio.play("warning");
        } else {
          if (wasFrozen) state.freezesSurvived += 1;
          statusValue.textContent = "MOVE! KEEP GOING!";
        }
      }
      else if (message.type === "MATCH_COMPLETED" && state.running && state.mode === "speed") {
        state.elapsed = Math.min(GAME_DURATION * 1000, Math.max(0, Date.now() - state.roundStartAt));
        finishGame(message.winnerId === partyClientId);
      }
      else if (message.type === "PLAYER_ELIMINATED" && state.running && (state.mode === "fall" || state.mode === "dodge" || state.mode === "freeze")) {
        if (message.playerId === partyClientId) {
          state.elapsed = Math.min(GAME_DURATION * 1000, Math.max(0, Date.now() - state.roundStartAt));
          finishGame(false);
        } else if (state.mode === "dodge") {
          statusValue.textContent = "A PLAYER WAS HIT! KEEP DODGING";
        } else if (state.mode === "freeze") {
          statusValue.textContent = "A PLAYER MOVED! KEEP STILL";
        }
      }
      else if (message.type === "MATCH_RESULTS" && state.running && (state.mode === "fall" || state.mode === "dodge" || state.mode === "freeze")) {
        state.elapsed = Math.min(GAME_DURATION * 1000, Math.max(0, Date.now() - state.roundStartAt));
        finishGame(Array.isArray(message.winnerIds) && message.winnerIds.includes(partyClientId));
      }
      else if (message.type === "MOVE_CORRECT") {
        if ([message.x, message.y, message.z, message.rotation].every(Number.isFinite)) {
          character.position.set(message.x, message.y, message.z);
          character.rotation.y = message.rotation;
          state.jumpHeight = message.y;
          state.verticalVelocity = 0;
          state.velocityX = 0; state.velocityZ = 0;
        }
      }
      else if (message.type === "MATCH_START") {
        resetRemotePlayerPositions();
        setMode(message.mode);
        closePartyLobby();
        startGame({ startAt: message.startAt, seed: message.seed });
        partyStatus.textContent = "Match started!";
      }
      else if (message.type === "MATCH_TIME_UP") {
        if (state.running && !state.finished) {
          state.elapsed = GAME_DURATION * 1000;
          const won = state.mode === "speed"
            ? state.pickupsCollected >= 12
            : state.mode === "loot" ? state.lootScore >= 18 : true;
          finishGame(won);
        }
      }
      else if (message.type === "ERROR") {
        if (partyJoinTimer) window.clearTimeout(partyJoinTimer);
        partyJoinTimer = 0; partyNameInput.disabled = false;
        setPartyStatus(message.message || "The party server returned an error.");
      }
    });
  });
}
let partyLobbyOpener = null;
async function openPartyLobby() {
  if (state.running) return;
  partyLobbyOpener = document.activeElement instanceof HTMLElement ? document.activeElement : openPartyButton;
  overlay.classList.add("is-hidden"); partyOverlay.hidden = false; renderPartyLobby();
  partyNameInput.focus({ preventScroll: true });
  if (!await connectPartyServer()) { setPartyStatus("Party server unavailable. Start it with npm run server, then refresh this page."); return; }
  if (partyRoomCode) setPartyStatus("Connected to your party room.");
}
function closePartyLobby() {
  partyOverlay.hidden = true;
  overlay.classList.remove("is-hidden");
  if (partyLobbyOpener?.isConnected) partyLobbyOpener.focus({ preventScroll: true });
  partyLobbyOpener = null;
}
document.addEventListener("keydown", (event) => {
  if (partyOverlay.hidden) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closePartyLobby();
    return;
  }
  if (event.key !== "Tab") return;
  const focusable = [...partyOverlay.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    .filter((element) => !element.hidden && element.getAttribute("aria-hidden") !== "true" && element.getClientRects().length > 0);
  if (!focusable.length) {
    event.preventDefault();
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && (document.activeElement === first || !partyOverlay.contains(document.activeElement))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (document.activeElement === last || !partyOverlay.contains(document.activeElement))) {
    event.preventDefault();
    first.focus();
  }
});
partyOverlay.addEventListener("focusin", (event) => {
  if (partyOverlay.hidden || partyOverlay.contains(event.target)) return;
  const firstFocusable = [...partyOverlay.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
    .find((element) => !element.hidden && element.getAttribute("aria-hidden") !== "true" && element.getClientRects().length > 0);
  (firstFocusable || partyNameInput).focus({ preventScroll: true });
});
async function createPartyRoom() {
  if (!await connectPartyServer()) { setPartyStatus("Party server unavailable. Start it with npm run server."); return; }
  if (partyRoomCode) partySend("LEAVE");
  clearPartyRoom("Creating your room...");
  partyNameInput.disabled = true;
  partySend("CREATE", { name: normalizePlayerName(partyNameInput.value) });
}
async function joinPartyRoom() {
  const code = partyCodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  if (code.length !== 6) { setPartyStatus("Enter a six-character room code."); return; }
  if (!await connectPartyServer()) { setPartyStatus("Party server unavailable. Start it with npm run server."); return; }
  if (partyRoomCode) partySend("LEAVE");
  clearPartyRoom("Joining room...");
  partyNameInput.disabled = true;
  partySend("JOIN", { code, name: normalizePlayerName(partyNameInput.value) });
  partyJoinTimer = window.setTimeout(() => {
    if (!partyRoomCode) { partyNameInput.disabled = false; setPartyStatus("No response from the server. Try again."); }
  }, 5000);
}
function leavePartyRoom() {
  if (!partyRoomCode) return;
  partySend("LEAVE");
  clearPartyRoom("You left the room.");
  for (const id of remotePlayers.keys()) removeRemotePlayer(id);
}
function startPartyMatch() {
  if (!partyRoomCode || !partyIsHost) return;
  if (!partyPlayers.every((player) => player.ready)) { setPartyStatus("Wait until everyone is ready."); return; }
  partySend("START_MATCH", { mode: state.mode });
}
partyCreateButton.addEventListener("click", createPartyRoom);
partyJoinButton.addEventListener("click", joinPartyRoom);
partyReadyButton.addEventListener("click", () => {
  if (!partyRoomCode) return;
  partyIsReady = !partyIsReady;
  partySend("READY", { ready: partyIsReady });
});
partyLeaveButton.addEventListener("click", leavePartyRoom);
partyStartButton.addEventListener("click", startPartyMatch);
partyCopyButton.addEventListener("click", async () => {
  if (!partyRoomCode) return;
  try { await navigator.clipboard.writeText(partyRoomCode); setPartyStatus("Room code copied."); }
  catch { setPartyStatus("Select the room code above to copy it."); }
});
openPartyButton.addEventListener("click", openPartyLobby);
partyCloseButton.addEventListener("click", closePartyLobby);
partyCodeInput.addEventListener("input", () => { partyCodeInput.value = partyCodeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6); });
partyCodeInput.addEventListener("keydown", (event) => { if (event.key === "Enter") joinPartyRoom(); });

function showOverlay(kicker, title, copy, buttonText) {
  pauseOverlay.hidden = true;
  pauseButton.hidden = true;
  showroom.visible = true;
  character.position.set(0, 0, 0);
  character.rotation.set(0, 0, 0);
  state.jumpHeight = 0;
  state.falling = false;
  dialogKicker.textContent = kicker;
  dialogTitle.innerHTML = title;
  dialogCopy.textContent = copy;
  playButton.innerHTML = buttonText + ' <span aria-hidden="true">→</span>';
  overlay.classList.remove("is-hidden");
}

function hideOverlay() {
  overlay.classList.add("is-hidden");
  showroom.visible = false;
}

function startGame({ startAt, seed } = {}) {
  if (state.running) return;
  matchRandom = Number.isInteger(seed) ? createSeededRandom(seed) : Math.random;
  roundPausedAt = 0;
  pauseOverlay.hidden = true;
  state.paused = false;
  resetArena();
  state.running = true;
  state.roundStartAt = Number.isFinite(startAt) ? startAt : Date.now() + 3450;
  state.countdownRemaining = Math.max(0, (state.roundStartAt - Date.now()) / 1000);
  countdownValue.textContent = "3";
  countdownOverlay.hidden = false;
  audio.unlock();
  audio.startMusic();
  pauseButton.textContent = "PAUSE";
  pauseButton.hidden = false;
  state.finished = false;
  partyCollisionPending = false;
  lastPartySyncAt = 0;
  hideOverlay();
  if (state.mode === "memory") {
    memoryPanel.hidden = false;
    gameShell.classList.add("memory-mode");
    memoryRoundLabel.textContent = "PATTERN 01";
    memoryStatus.textContent = "GET READY";
  }
}

function finishGame(won) {
  if (state.finished) return;
  stopCrazyGameplay();
  if (won) crazyGamesBridge?.happyTime();
  state.finished = true;
  state.running = false;
  state.countdownRemaining = 0;
  countdownOverlay.hidden = true;
  memoryPanel.hidden = true;
  gameShell.classList.remove("memory-mode");
  audio.play(won ? "win" : "lose");
  requestGamepadRumble(activeGamepad, won
    ? { duration: 240, strongMagnitude: 0.32, weakMagnitude: 0.18 }
    : { duration: 320, strongMagnitude: 0.48, weakMagnitude: 0.24 });
  audio.stopMusic();
  state.paused = false;
  pauseOverlay.hidden = true;
  pauseButton.hidden = true;
  state.velocityX = 0;
  state.velocityZ = 0;
  const survived = Math.min(GAME_DURATION, Math.floor(state.elapsed / 1000));
  const previousAchievements = new Set(getUnlockedAchievementIds(progression));
  const xpEarned = calculateRoundXp(survived, won);
  const dailyResult = applyDailyResult(dailyChallenge, dailyState, { survivedSeconds: survived, won });
  dailyState = dailyResult.state;
  saveDailyState();
  progression.xp += xpEarned + dailyResult.reward;
  progression.roundsPlayed += 1;
  if (won) progression.wins += 1;
  progression.bestSurvival = Math.max(progression.bestSurvival, survived);
  const newAchievements = getUnlockedAchievementIds(progression)
    .filter((id) => !previousAchievements.has(id));
  saveProgress();
  syncProgressUI();
  syncDailyUI();
  state.bestTime = Math.max(state.bestTime, survived);
  const waveLabel = document.querySelector(".wave-card .hud-label");
  if (waveLabel) waveLabel.textContent = "ROUND";
  const performanceLine = state.mode === "fall"
    ? `Wave reached: ${String(state.wave).padStart(2, "0")}`
    : state.mode === "dodge" ? `Hazards dodged: ${state.hazardsDodged}`
    : state.mode === "speed" ? `Golden orbs collected: ${state.pickupsCollected}/12` : state.mode === "freeze" ? `Freeze signals survived: ${state.freezesSurvived}` : state.mode === "memory" ? `Patterns completed: ${state.memoryRound - 1}` : `Treasure points: ${state.lootScore}/18`;
  const achievementNames = {
    "first-finish": "FIRST ROUND",
    "club-regular": "CLUB REGULAR",
    "triple-champ": "3 WINS",
    "full-run": "FULL RUN",
    "xp-collector": "100 XP"
  };
  const achievementLine = newAchievements.length
    ? ` Achievement unlocked: ${newAchievements.map((id) => achievementNames[id]).join(", ")}!`
    : "";
  const dailyLine = dailyResult.newlyCompleted ? ` Daily challenge complete! +${dailyResult.reward} bonus XP.` : "";
  const resultCopy = `${won ? "Round complete!" : `You survived ${survived} seconds.`} ${performanceLine}. +${xpEarned + dailyResult.reward} Club XP. Best survival: ${state.bestTime}s.${achievementLine}${dailyLine}`;
  statusValue.textContent = won ? "ARENA CHAMPION!" : state.mode === "loot" ? "NOT ENOUGH TREASURE!" : state.mode === "memory" ? "PATTERN MISSED!" : state.mode === "freeze" ? "YOU MOVED DURING FREEZE!" : (state.mode === "fall" ? "DOWN YOU GO!" : "HAZARD HIT!");
  showOverlay(
    won ? "YOU DID IT" : "BETTER LUCK NEXT TIME",
    won ? "YOU'RE THE<br /><span>CHAMP!</span>" : "OH<br /><span>NO!</span>",
    resultCopy,
    "PLAY AGAIN"
  );
}

function pauseGame() {
  if (!state.running || state.finished || state.paused) return;
  stopCrazyGameplay();
  state.paused = true;
  roundPausedAt = Date.now();
  audio.pause();
  state.velocityX = 0;
  state.velocityZ = 0;
  state.move = { x: 0, y: 0 };
  state.pointerDown = false;
  state.pointerId = null;
  state.pointerType = null;
  resetJoystick();
  clearMovementKeys(keyState);
  pauseOverlay.hidden = false;
  countdownOverlay.hidden = true;
  pauseButton.textContent = "RESUME";
  statusValue.textContent = "GAME PAUSED";
  if (!document.hidden) resumeButton.focus();
}

document.addEventListener("visibilitychange", () => {
  if (shouldPauseForHiddenPage(document.hidden, state)) pauseGame();
});

window.addEventListener("blur", () => {
  if (shouldPauseForFocusLoss(state)) pauseGame();
});

function resumeGame() {
  if (!state.running || !state.paused) return;
  state.paused = false;
  if (roundPausedAt) state.roundStartAt += Date.now() - roundPausedAt;
  roundPausedAt = 0;
  audio.resume();
  pauseOverlay.hidden = true;
  if (state.countdownRemaining <= 0) startCrazyGameplay();
  if (state.countdownRemaining > 0) {
    countdownOverlay.hidden = false;
    countdownValue.textContent = state.countdownRemaining > 0.45 ? String(Math.ceil(state.countdownRemaining - 0.45)) : "GO!";
    countdownLabel.textContent = state.countdownRemaining > 0.45 ? "GET READY" : "START!";
  }
  pauseButton.textContent = "PAUSE";
  if (!pauseButton.hidden) pauseButton.focus();
  statusValue.textContent = state.countdownRemaining > 0 ? "GET READY!" : state.mode === "memory" ? "REPEAT THE PATTERN!" : (state.mode === "fall" ? "KEEP MOVING!" : "WATCH THE HAZARDS!");
}

function togglePause() {
  if (!state.running || state.finished) return;
  if (state.paused) resumeGame();
  else pauseGame();
}

function restartGame() {
  state.running = false;
  state.paused = false;
  state.finished = false;
  pauseOverlay.hidden = true;
  startGame();
}

function quitToMenu() {
  stopCrazyGameplay();
  state.running = false;
  state.paused = false;
  state.finished = false;
  state.countdownRemaining = 0;
  countdownOverlay.hidden = true;
  audio.stopMusic();
  pauseOverlay.hidden = true;
  resetArena();
  showOverlay("BACK TO THE CLUB", "READY FOR<br /><span>ANOTHER?</span>", "Choose a mini-game and character, then jump back in.", "LET'S PLAY");
  playButton.focus();
}

function getKeyboardInput() {
  const keys = keyState;
  const keyboardX = (keys.right || keys.d ? 1 : 0) - (keys.left || keys.a ? 1 : 0);
  const keyboardY = (keys.down || keys.s ? 1 : 0) - (keys.up || keys.w ? 1 : 0);
  const gamepad = getConnectedGamepad(navigator.getGamepads?.());
  const gamepadMove = getGamepadMovement(gamepad?.axes);
  const x = keyboardX || gamepadMove.x || state.move.x;
  const y = keyboardY || gamepadMove.y || state.move.y;
  return normalizeVector(x, y);
}

const keyState = { w: false, a: false, s: false, d: false, up: false, down: false, left: false, right: false };
const keyMap = {
  KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d",
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right"
};

window.addEventListener("keydown", (event) => {
  const key = keyMap[event.code];
  if (key) {
    keyState[key] = true;
    event.preventDefault();
  }
  if (state.mode === "memory" && /^Digit[1-4]$/.test(event.code)) {
    event.preventDefault();
    handleMemoryTap(Number(event.code.slice(-1)) - 1);
  }
  if (event.code === "Space") {
    event.preventDefault();
    jump();
  }
  if (event.code === "ShiftLeft" || event.code === "ShiftRight") dash();
  if (event.code === "Escape" || event.code === "KeyP") {
    event.preventDefault();
    togglePause();
  }
  if (event.code === "Enter" && !state.running) startGame();
});

window.addEventListener("keyup", (event) => {
  const key = keyMap[event.code];
  if (key) keyState[key] = false;
});

function jump() {
  if (!state.running || state.countdownRemaining > 0 || state.mode === "memory") return;
  if (state.mode === "freeze" && state.freezeActive) { finishGame(false); return; }
  if (state.falling || state.jumpHeight > 0.04) return;
  state.verticalVelocity = 7.6;
  spawnBurst(character.position.x, 0.06, character.position.z, particleColors.white, 7, 1.0);
  audio.play("jump");
  requestGamepadRumble(activeGamepad, { duration: 85, strongMagnitude: 0.28, weakMagnitude: 0.12 });
  statusValue.textContent = "NICE HOP!";
}

function dash() {
  if (!state.running || state.countdownRemaining > 0) return;
  if (state.mode === "freeze" && state.freezeActive) { finishGame(false); return; }
  if (elapsedTime < state.dashReadyAt) return;
  const input = getKeyboardInput();
  if (!input.x && !input.y) return;
  const forwardX = Math.sin(state.cameraYaw);
  const forwardZ = -Math.cos(state.cameraYaw);
  const rightX = Math.cos(state.cameraYaw);
  const rightZ = Math.sin(state.cameraYaw);
  const dx = rightX * input.x + forwardX * -input.y;
  const dz = rightZ * input.x + forwardZ * -input.y;
  const direction = normalizeVector(dx, dz);
  state.velocityX = direction.x * 10;
  state.velocityZ = direction.y * 10;
  state.dashUntil = elapsedTime + 220;
  state.dashReadyAt = elapsedTime + 1250;
  updateMatchFeedback();
  audio.play("dash");
  requestGamepadRumble(activeGamepad, { duration: 140, strongMagnitude: 0.5, weakMagnitude: 0.22 });
  statusValue.textContent = "DASH!";
}

function updatePlayer(dt) {
  const previousJumpHeight = state.jumpHeight;
  state.landingTimer = Math.max(0, state.landingTimer - dt);
  const input = getKeyboardInput();
  const forwardX = Math.sin(state.cameraYaw);
  const forwardZ = -Math.cos(state.cameraYaw);
  const rightX = Math.cos(state.cameraYaw);
  const rightZ = Math.sin(state.cameraYaw);
  const moveX = rightX * input.x + forwardX * -input.y;
  const moveZ = rightZ * input.x + forwardZ * -input.y;
  const direction = state.mode === "freeze" && state.freezeActive ? { x: 0, y: 0 } : normalizeVector(moveX, moveZ);
  const speed = elapsedTime < state.dashUntil ? 10 : 5.2;
  const targetX = direction.x * speed;
  const targetZ = direction.y * speed;
  const smooth = 1 - Math.exp(-13 * dt);
  state.velocityX += (targetX - state.velocityX) * smooth;
  state.velocityZ += (targetZ - state.velocityZ) * smooth;

  character.position.x += state.velocityX * dt;
  character.position.z += state.velocityZ * dt;
  const limit = grid.width / 2 - 0.72;
  character.position.x = clamp(character.position.x, -limit, limit);
  character.position.z = clamp(character.position.z, -limit, limit);

  if (elapsedTime < state.dashUntil && elapsedTime >= state.dashTrailAt) {
    spawnBurst(character.position.x - direction.x * 0.28, character.position.y + 0.55, character.position.z - direction.y * 0.28, particleColors.blue, 3, 0.55);
    state.dashTrailAt = elapsedTime + 48;
  }

  if (direction.x || direction.y) {
    character.rotation.y = Math.atan2(direction.x, direction.y);
  }

  if (!state.falling) {
    state.verticalVelocity -= 19 * dt;
    state.jumpHeight += state.verticalVelocity * dt;
    if (state.jumpHeight < 0) {
      state.jumpHeight = 0;
      state.verticalVelocity = 0;
    }
  } else {
    state.verticalVelocity -= 18 * dt;
    state.jumpHeight += state.verticalVelocity * dt;
  }

  const supportTiles = tiles.map((tile) => ({ id: tile.userData.id, state: tile.userData.state }));
  const hasSupport = hasSafeSupport(character.position.x, character.position.z, grid, supportTiles);
  if (!state.falling && state.jumpHeight <= 0.02 && !hasSupport) {
    state.falling = true;
    state.verticalVelocity = -1.2;
    statusValue.textContent = "WHOOPS!";
  }
  character.position.y = state.jumpHeight;
  if (previousJumpHeight > 0.12 && state.jumpHeight === 0 && !state.falling) {
    state.landingTimer = 0.18;
    spawnBurst(character.position.x, 0.08, character.position.z, particleColors.mint, 10, 1.35);
    requestGamepadRumble(activeGamepad, { duration: 65, strongMagnitude: 0.2, weakMagnitude: 0.1 });
  }
  if (state.falling && character.position.y < -2.3) {
    if (partyRoomCode) partySend("PLAYER_FALLEN", {
      x: Number(character.position.x.toFixed(3)),
      y: Number(character.position.y.toFixed(3)),
      z: Number(character.position.z.toFixed(3))
    });
    finishGame(false);
  }

  animateToyCharacter(character, {
    moveAmount: Math.min(1, Math.hypot(direction.x, direction.y)),
    jumpHeight: state.jumpHeight,
    falling: state.falling,
    dashing: elapsedTime < state.dashUntil,
    landing: state.landingTimer / 0.18
  }, elapsedTime * 0.001);
}

function updateCamera(dt) {
  if (!state.running) {
    showroomCameraPosition.set(0, 4.15, 7.6);
    camera.position.lerp(showroomCameraPosition, 1 - Math.exp(-3.8 * dt));
    cameraTarget.set(0, 1.12, 0);
    camera.lookAt(cameraTarget);
    return;
  }
  const distance = window.matchMedia("(max-width: 700px)").matches ? 9.6 : 10.2;
  const height = window.matchMedia("(max-width: 700px)").matches ? 7.0 : 6.6;
  const horizontalDistance = Math.cos(state.cameraPitch) * distance;
  cameraDesired.set(
    character.position.x - Math.sin(state.cameraYaw) * horizontalDistance,
    character.position.y + height + Math.sin(state.cameraPitch) * distance,
    character.position.z - Math.cos(state.cameraYaw) * horizontalDistance
  );
  camera.position.lerp(cameraDesired, 1 - Math.exp(-5.5 * dt));
  cameraTarget.set(character.position.x, character.position.y + 1.05, character.position.z);
  camera.lookAt(cameraTarget);
}

function updateGame(dt) {
  if (state.paused) return;
  elapsedTime += dt * 1000;
  if (!state.running) {
    if (showroom.visible && !prefersReducedMotion) {
      character.rotation.y += dt * 0.42;
      animateToyCharacter(character, { moveAmount: 0, jumpHeight: 0, falling: false }, elapsedTime * 0.001);
      halo.rotation.z += dt * 0.28;
    }
    return;
  }
  if (state.countdownRemaining > 0) {
    state.countdownRemaining = Math.max(0, (state.roundStartAt - Date.now()) / 1000);
    if (state.countdownRemaining > 0.45) {
      countdownValue.textContent = String(Math.ceil(state.countdownRemaining - 0.45));
      countdownLabel.textContent = "GET READY";
      statusValue.textContent = "GET READY!";
    } else {
      countdownValue.textContent = "GO!";
      countdownLabel.textContent = "START!";
      statusValue.textContent = "GO!";
    }
    if (state.countdownRemaining === 0) countdownOverlay.hidden = true;
    else {
      updateMatchFeedback();
      return;
    }
  }
  startCrazyGameplay();
  state.elapsed = Math.max(0, Date.now() - state.roundStartAt);
  if (state.mode === "memory" && !state.memoryStarted) {
    state.memoryStarted = true;
    beginMemorySequence();
  }
  const remaining = Math.max(0, GAME_DURATION - state.elapsed / 1000);
  timeValue.textContent = String(Math.ceil(remaining));
  if (state.mode === "fall") {
    updateTiles(elapsedTime);
    if (!partyRoomCode && state.elapsed >= state.nextWaveAt) {
      startWave();
      state.nextWaveAt += WAVE_INTERVAL;
    }
  } else if (state.mode === "dodge") {
    if (!partyRoomCode && state.elapsed >= state.nextHazardAt) {
      spawnHazard();
      state.nextHazardAt += Math.max(620, 1180 - state.elapsed * 0.006);
    }
  }
  if (state.mode === "freeze") {
    if (!partyRoomCode) {
      if (state.freezeActive && state.elapsed >= state.freezeUntil) {
        state.freezeActive = false;
        state.freezesSurvived += 1;
        statusValue.textContent = "MOVE! KEEP GOING!";
        state.nextFreezeAt = state.elapsed + getNextFreezeDelay(matchRandom) * 1000;
      } else if (!state.freezeActive && state.elapsed >= state.nextFreezeAt) {
        state.freezeActive = true;
        state.freezeUntil = state.elapsed + getFreezeDuration(matchRandom) * 1000;
        state.velocityX = 0;
        state.velocityZ = 0;
        state.dashUntil = 0;
        statusValue.textContent = "FREEZE! DON'T MOVE!";
        audio.play("warning");
      }
      if (state.freezeActive) {
        const movement = getKeyboardInput();
        if (isFreezeInputViolation(movement.x, movement.y)) {
          finishGame(false);
          return;
        }
      }
    }
  }
  if (state.mode === "memory") updateMemoryMode();
  else updatePlayer(dt);
  if (state.mode === "dodge") updateHazards(dt);
  if (state.mode === "speed") {
    if (!partyRoomCode && pickups.length < 5) spawnPickup();
    updatePickups(dt);
  }
  if (remaining <= 0 && !state.falling && !(partyRoomCode && state.mode === "freeze")) finishGame(state.mode === "speed" ? state.pickupsCollected >= 12 : state.mode === "loot" ? state.lootScore >= 18 : true);
  updateMatchFeedback();
}

function resize() {
  const width = Math.max(1, container.clientWidth);
  const height = Math.max(1, container.clientHeight);
  const pixelRatio = getRenderPixelRatio();
  if (renderer.getPixelRatio() !== pixelRatio) renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.fov = width < 600 ? 54 : 48;
  camera.updateProjectionMatrix();
}
const resizeObserver = new ResizeObserver(resize);
resizeObserver.observe(container);
// Keep renderer dimensions and pixel ratio current as mobile browser chrome changes.
window.addEventListener("resize", resize, { passive: true });
window.visualViewport?.addEventListener("resize", resize, { passive: true });
resize();

function bindJoystick() {
  let pointerId = null;
  const update = (event) => {
    const rect = joystick.getBoundingClientRect();
    const radius = rect.width * 0.32;
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const length = Math.hypot(dx, dy) || 1;
    const scale = Math.min(1, radius / length);
    const x = dx * scale;
    const y = dy * scale;
    state.move = normalizeVector(x, y);
    joystickKnob.style.transform = "translate(" + x + "px, " + y + "px)";
  };
  const reset = () => {
    pointerId = null;
    state.move = { x: 0, y: 0 };
    joystickKnob.style.transform = "translate(0, 0)";
  };
  joystick.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0 || pointerId !== null) return;
    event.preventDefault();
    pointerId = event.pointerId;
    try {
      joystick.setPointerCapture(event.pointerId);
    } catch {
      // Window-level listeners below keep the stick usable if capture is unavailable.
    }
    update(event);
  });
  window.addEventListener("pointermove", (event) => {
    if (event.pointerId === pointerId) update(event);
  });
  const endJoystickPointer = (event) => {
    if (event.pointerId === pointerId) reset();
  };
  window.addEventListener("pointerup", endJoystickPointer);
  window.addEventListener("pointercancel", endJoystickPointer);
  joystick.addEventListener("lostpointercapture", endJoystickPointer);
  return reset;
}
const resetJoystick = bindJoystick();

jumpButton.addEventListener("pointerdown", (event) => { event.preventDefault(); jump(); });
dashButton.addEventListener("pointerdown", (event) => { event.preventDefault(); dash(); });
playButton.addEventListener("click", startGame);
pauseButton.addEventListener("click", togglePause);
resumeButton.addEventListener("click", resumeGame);

// Keep keyboard focus inside the pause dialog while it is open.
pauseOverlay.addEventListener("keydown", (event) => {
  if (event.key !== "Tab") return;
  const focusable = [...pauseOverlay.querySelectorAll(
    'button:not([disabled]):not([hidden]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
  )].filter((element) => element.getClientRects().length > 0);
  if (!focusable.length) {
    event.preventDefault();
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && (document.activeElement === first || !pauseOverlay.contains(document.activeElement))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (document.activeElement === last || !pauseOverlay.contains(document.activeElement))) {
    event.preventDefault();
    first.focus();
  }
});
restartButton.addEventListener("click", restartGame);
quitButton.addEventListener("click", quitToMenu);
soundButton.addEventListener("click", () => {
  if (platformMuted) return;
  userMuted = !userMuted;
  syncSoundSetting();
});
fallModeButton.addEventListener("click", () => setMode("fall"));
dodgeModeButton.addEventListener("click", () => setMode("dodge"));
speedModeButton.addEventListener("click", () => setMode("speed"));
freezeModeButton.addEventListener("click", () => setMode("freeze"));
memoryModeButton.addEventListener("click", () => setMode("memory"));
lootModeButton.addEventListener("click", () => setMode("loot"));
memoryPads.forEach((pad) => pad.addEventListener("click", () => handleMemoryTap(Number(pad.dataset.pad))));
characterButtons.forEach((button, index) => {
  button.addEventListener("click", () => {
    if (state.running) return;
    selectedLook = index;
    applyCharacter();
  });
});
colorButtons.forEach((button) => {
  button.addEventListener("click", () => {
    if (state.running || button.disabled) return;
    selectedColor = button.dataset.color;
    applyCharacter();
  });
});

renderer.domElement.addEventListener("pointerdown", (event) => {
  if (event.isPrimary === false || state.pointerDown) return;
  if (event.pointerType === "mouse" && event.button !== 0) return;
  if (event.pointerType !== "mouse" && event.pointerType !== "touch" && event.pointerType !== "pen") return;
  state.pointerDown = true;
  state.pointerId = event.pointerId;
  state.pointerType = event.pointerType;
  state.pointerStartX = event.clientX;
  state.pointerStartY = event.clientY;
  state.lastPointerX = event.clientX;
  state.lastPointerY = event.clientY;
  if (event.pointerType !== "mouse") event.preventDefault();
  try { renderer.domElement.setPointerCapture(event.pointerId); } catch { /* The pointer may already have been cancelled. */ }
});
window.addEventListener("pointermove", (event) => {
  if (!state.pointerDown || event.pointerId !== state.pointerId) return;
  const dx = event.clientX - state.lastPointerX;
  const dy = event.clientY - state.lastPointerY;
  state.lastPointerX = event.clientX;
  state.lastPointerY = event.clientY;
  if (state.pointerType === "mouse") {
    state.cameraYaw -= dx * 0.004;
  } else if (Math.hypot(event.clientX - state.pointerStartX, event.clientY - state.pointerStartY) > 5) {
    state.cameraYaw -= dx * 0.006;
    state.cameraPitch = THREE.MathUtils.clamp(state.cameraPitch + dy * 0.004, -0.2, 0.28);
  }
});
const endCameraPointer = (event) => {
  if (event && event.pointerId !== state.pointerId) return;
  state.pointerDown = false;
  state.pointerId = null;
  state.pointerType = null;
};
window.addEventListener("pointerup", endCameraPointer);
window.addEventListener("pointercancel", endCameraPointer);
renderer.domElement.addEventListener("lostpointercapture", endCameraPointer);

function resetTouchInput() {
  resetJoystick();
  endCameraPointer();
  state.move = { x: 0, y: 0 };
  clearMovementKeys(keyState);
}

// Mobile browsers can cancel active pointers while rotating or suspending a page.
window.addEventListener("orientationchange", resetTouchInput);
window.addEventListener("pagehide", resetTouchInput);
// Release movement when a mobile browser backgrounds the game or loses focus.
document.addEventListener("visibilitychange", () => {
  if (document.hidden) resetTouchInput();
});
window.addEventListener("blur", resetTouchInput);

let previousGamepadButtons = { jump: false, dash: false };
let previousMemoryPad = null;
let activeGamepad = null;
let lastGamepadStatus = "";

window.addEventListener("gamepadconnected", () => {
  previousGamepadButtons = { jump: false, dash: false };
});
window.addEventListener("gamepaddisconnected", () => {
  previousGamepadButtons = { jump: false, dash: false };
});

function render() {
  const gamepad = getConnectedGamepad(navigator.getGamepads?.());
  activeGamepad = gamepad;
  const nextGamepadStatus = getGamepadStatus(gamepad);
  if (nextGamepadStatus !== lastGamepadStatus) {
    gamepadStatus.textContent = nextGamepadStatus;
    gamepadStatus.hidden = !nextGamepadStatus;
    lastGamepadStatus = nextGamepadStatus;
  }
  const currentGamepadButtons = getGamepadButtons(gamepad?.buttons);
  if (currentGamepadButtons.jump && !previousGamepadButtons.jump) jump();
  if (currentGamepadButtons.dash && !previousGamepadButtons.dash) dash();
  const currentMemoryPad = getGamepadMemoryPad(gamepad?.buttons);
  if (currentMemoryPad !== null && currentMemoryPad !== previousMemoryPad && state.mode === "memory") {
    handleMemoryTap(currentMemoryPad);
  }
  previousMemoryPad = currentMemoryPad;
  previousGamepadButtons = currentGamepadButtons;

  const dt = Math.min(clock.getDelta(), 0.05);
  const now = clock.elapsedTime;
  if (state.running && !state.paused && gamepad) {
    state.cameraYaw -= getGamepadLook(gamepad.axes, 2) * dt * 2.4;
    state.cameraPitch = THREE.MathUtils.clamp(state.cameraPitch - getGamepadLook(gamepad.axes, 3) * dt * 1.4, -0.2, 0.28);
  }
  updateGame(dt);
  updateMatchFeedback();
  broadcastLocalPosition();
  updateRemotePlayers(dt);
  updateParticles(dt);
  updateCamera(dt);
  if (!prefersReducedMotion) {
    clouds.forEach((cloud, index) => {
      cloud.position.x += Math.sin(now * 0.18 + index) * dt * 0.16;
    });
    decorGroup.rotation.y = Math.sin(now * 0.18) * 0.08;
  }
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(render);

showOverlay(
  "WELCOME TO THE CLUB",
  "DON'T<br /><span>FALL!</span>",
  "Pick a mini-game, then jump into the chaos.",
  "LET'S PLAY"
);
setMode("fall");
syncProgressUI();
syncDailyUI();
applyCharacter();

window.addEventListener("beforeunload", () => {
  if (partyRoomCode) partySend("LEAVE");
  partySocket?.close();
  for (const id of remotePlayers.keys()) removeRemotePlayer(id);
  resizeObserver.disconnect();
  renderer.setAnimationLoop(null);
  audio.dispose();
  renderer.dispose();
});
