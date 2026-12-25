export const GAME_DURATION = 45;
export const WAVE_INTERVAL = 2600;
export const WARNING_DURATION = 900;
export const TILE_RECOVERY = 3200;

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function normalizeVector(x, y) {
  const length = Math.hypot(x, y);
  if (!length) return { x: 0, y: 0 };
  return { x: x / length, y: y / length };
}

// Returns -1 for gaps and positions outside the actual tile surfaces.
export function tileIndexAt(x, z, grid) {
  const column = Math.floor((x - grid.minX) / grid.stride);
  const row = Math.floor((z - grid.minZ) / grid.stride);
  if (column < 0 || column >= grid.columns || row < 0 || row >= grid.rows) return -1;

  const localX = x - (grid.minX + column * grid.stride);
  const localZ = z - (grid.minZ + row * grid.stride);
  if (localX < 0 || localX > grid.tileSize || localZ < 0 || localZ > grid.tileSize) return -1;
  return row * grid.columns + column;
}

// Treat the character's footprint as a small circle, not a single center point.
 // This keeps the player supported while crossing the narrow seams between tiles.
export function hasSafeSupport(x, z, grid, tiles, radius = 0.46) {
  const radiusSquared = radius * radius;
  for (const tile of tiles) {
    if (tile.state === "gone") continue;
    const column = tile.id % grid.columns;
    const row = Math.floor(tile.id / grid.columns);
    const left = grid.minX + column * grid.stride;
    const top = grid.minZ + row * grid.stride;
    const closestX = clamp(x, left, left + grid.tileSize);
    const closestZ = clamp(z, top, top + grid.tileSize);
    const dx = x - closestX;
    const dz = z - closestZ;
    if (dx * dx + dz * dz <= radiusSquared) return true;
  }
  return false;
}

export function chooseWaveTiles(tiles, count, random = Math.random) {
  const available = tiles.filter((tile) => tile.state === "safe");
  const shuffled = [...available];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, Math.min(count, shuffled.length)).map((tile) => tile.id);
}


export function isHazardCollision(playerX, playerZ, playerHeight, hazardX, hazardZ, hazardRadius = 0.58) {
  if (playerHeight > 0.95) return false;
  return Math.hypot(playerX - hazardX, playerZ - hazardZ) < 0.58 + hazardRadius;
}


export function calculateRoundXp(survivedSeconds, won) {
  const survivalXp = Math.max(5, Math.floor(Math.max(0, survivedSeconds) / 3) + 5);
  return survivalXp + (won ? 10 : 0);
}

export function getUnlockedColorIds(xp) {
  return [
    "coral", "blue", "purple", "lime",
    ...(xp >= 35 ? ["gold"] : []),
    ...(xp >= 75 ? ["mint"] : [])
  ];
}


export function getUnlockedAchievementIds(stats) {
  return [
    ...(stats.roundsPlayed >= 1 ? ["first-finish"] : []),
    ...(stats.roundsPlayed >= 5 ? ["club-regular"] : []),
    ...(stats.wins >= 3 ? ["triple-champ"] : []),
    ...(stats.bestSurvival >= 45 ? ["full-run"] : []),
    ...(stats.xp >= 100 ? ["xp-collector"] : [])
  ];
}


export function isFreezeInputViolation(moveX, moveY, threshold = 0.18) {
  return Math.hypot(moveX, moveY) > threshold;
}

export function getFreezeDuration(random = Math.random) {
  return 1.3 + random() * 0.9;
}

export function getNextFreezeDelay(random = Math.random) {
  return 2.8 + random() * 2.2;
}


export function createMemorySequence(length, random = Math.random) {
  return Array.from({ length: Math.max(1, length) }, () => Math.min(3, Math.floor(random() * 4)));
}

export function evaluateMemoryTap(sequence, index, tap) {
  const correct = sequence[index] === tap;
  return {
    correct,
    complete: correct && index === sequence.length - 1,
    nextIndex: correct ? index + 1 : index
  };
}


export function getLootValue(random = Math.random) {
  const roll = random();
  if (roll < 0.55) return 1;
  if (roll < 0.85) return 3;
  return 5;
}

export function addLootScore(score, value, target = 18) {
  const nextScore = Math.max(0, score) + Math.max(0, value);
  return { score: nextScore, complete: nextScore >= target };
}
