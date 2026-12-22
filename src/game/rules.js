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

export function tileIndexAt(x, y, bounds, columns, rows) {
  if (
    x < bounds.x || y < bounds.y ||
    x >= bounds.x + bounds.width || y >= bounds.y + bounds.height
  ) return -1;

  const column = Math.floor(((x - bounds.x) / bounds.width) * columns);
  const row = Math.floor(((y - bounds.y) / bounds.height) * rows);
  return row * columns + column;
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
