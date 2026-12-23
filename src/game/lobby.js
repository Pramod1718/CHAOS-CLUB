const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function createRoomCode(random = Math.random) {
  return Array.from({ length: 6 }, () => ROOM_ALPHABET[Math.floor(random() * ROOM_ALPHABET.length)]).join("");
}
export function normalizePlayerName(value) {
  const clean = String(value ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 16);
  return clean || "Player";
}
export function upsertLobbyPlayer(players, player, limit = 8) {
  const existing = players.findIndex((entry) => entry.id === player.id);
  if (existing >= 0) { const next = [...players]; next[existing] = { ...next[existing], ...player }; return next; }
  if (players.length >= limit) return players;
  return [...players, player];
}
export function removeLobbyPlayer(players, playerId) {
  return players.filter((player) => player.id !== playerId);
}
