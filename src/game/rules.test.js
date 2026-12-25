import test from "node:test";
import assert from "node:assert/strict";
import { clamp, normalizeVector, tileIndexAt, hasSafeSupport, chooseWaveTiles, isHazardCollision, getUnlockedAchievementIds, isFreezeInputViolation, getFreezeDuration, getNextFreezeDelay, createMemorySequence, evaluateMemoryTap, getLootValue, addLootScore } from "./rules.js";
import { createRoomCode, normalizePlayerName, upsertLobbyPlayer, removeLobbyPlayer } from "./lobby.js";

test("clamp keeps a value inside its bounds", () => {
  assert.equal(clamp(12, 0, 10), 10);
  assert.equal(clamp(-2, 0, 10), 0);
  assert.equal(clamp(5, 0, 10), 5);
});

test("normalizeVector returns a unit vector", () => {
  const vector = normalizeVector(3, 4);
  assert.equal(vector.x, 0.6);
  assert.equal(vector.y, 0.8);
  assert.deepEqual(normalizeVector(0, 0), { x: 0, y: 0 });
});

test("tileIndexAt maps real tile surfaces and rejects gaps", () => {
  const grid = { minX: -2, minZ: -2, columns: 2, rows: 2, tileSize: 1.8, gap: 0.2, stride: 2 };
  assert.equal(tileIndexAt(-1.5, -1.5, grid), 0);
  assert.equal(tileIndexAt(0.5, -1.5, grid), 1);
  assert.equal(tileIndexAt(-0.1, -1.5, grid), -1);
  assert.equal(tileIndexAt(2.1, -1.5, grid), -1);
});

test("chooseWaveTiles only selects safe tiles", () => {
  const tiles = [{ id: 0, state: "safe" }, { id: 1, state: "gone" }, { id: 2, state: "safe" }];
  const selected = chooseWaveTiles(tiles, 2, () => 0);
  assert.equal(selected.length, 2);
  assert.ok(selected.every((id) => id !== 1));
});

test("hasSafeSupport keeps the player supported across narrow tile seams", () => {
  const grid = { minX: -1, minZ: -1, columns: 2, rows: 2, tileSize: 0.9, gap: 0.1, stride: 1 };
  const tiles = [
    { id: 0, state: "safe" },
    { id: 1, state: "safe" },
    { id: 2, state: "safe" },
    { id: 3, state: "safe" }
  ];
  assert.equal(hasSafeSupport(-0.05, -0.05, grid, tiles, 0.46), true);
  tiles.forEach((tile) => { tile.state = "gone"; });
  assert.equal(hasSafeSupport(-0.05, -0.05, grid, tiles, 0.46), false);
  tiles[0].state = "safe";
  assert.equal(hasSafeSupport(-0.5, -0.5, grid, tiles, 0.46), true);
  tiles[0].state = "warning";
  assert.equal(hasSafeSupport(-0.5, -0.5, grid, tiles, 0.46), true);
});


test("isHazardCollision detects nearby hazards and lets a high jump clear them", () => {
  assert.equal(isHazardCollision(0, 0, 0, 0.5, 0), true);
  assert.equal(isHazardCollision(0, 0, 0, 3, 0), false);
  assert.equal(isHazardCollision(0, 0, 1.2, 0, 0), false);
});


test("round XP rewards survival and a completion bonus", async () => {
  const { calculateRoundXp } = await import("./rules.js");
  assert.equal(calculateRoundXp(0, false), 5);
  assert.equal(calculateRoundXp(30, false), 15);
  assert.equal(calculateRoundXp(45, true), 30);
});

test("extra suit colours unlock at their XP milestones", async () => {
  const { getUnlockedColorIds } = await import("./rules.js");
  assert.deepEqual(getUnlockedColorIds(0), ["coral", "blue", "purple", "lime"]);
  assert.ok(getUnlockedColorIds(35).includes("gold"));
  assert.ok(!getUnlockedColorIds(34).includes("gold"));
  assert.ok(getUnlockedColorIds(75).includes("mint"));
});


test("achievements unlock from persistent career milestones", () => {
  assert.deepEqual(getUnlockedAchievementIds({ roundsPlayed: 0, wins: 0, bestSurvival: 0, xp: 0 }), []);
  assert.deepEqual(getUnlockedAchievementIds({ roundsPlayed: 5, wins: 3, bestSurvival: 45, xp: 100 }), [
    "first-finish", "club-regular", "triple-champ", "full-run", "xp-collector"
  ]);
});


test("freeze input detection ignores tiny drift but catches deliberate movement", () => {
  assert.equal(isFreezeInputViolation(0.05, 0.04), false);
  assert.equal(isFreezeInputViolation(0.8, 0), true);
  assert.equal(isFreezeInputViolation(0, -1), true);
});

test("freeze intervals stay within their intended ranges", () => {
  assert.equal(getFreezeDuration(() => 0), 1.3);
  assert.equal(getFreezeDuration(() => 1), 2.2);
  assert.equal(getNextFreezeDelay(() => 0), 2.8);
  assert.equal(getNextFreezeDelay(() => 1), 5);
});


test("memory sequences contain the requested number of four-pad values", () => {
  assert.deepEqual(createMemorySequence(4, () => 0), [0, 0, 0, 0]);
  assert.deepEqual(createMemorySequence(3, () => 0.99), [3, 3, 3]);
  assert.equal(createMemorySequence(6, () => 0.5).length, 6);
});

test("memory input advances only when the selected pad matches", () => {
  const sequence = [2, 0, 3];
  assert.deepEqual(evaluateMemoryTap(sequence, 0, 2), { correct: true, complete: false, nextIndex: 1 });
  assert.deepEqual(evaluateMemoryTap(sequence, 1, 1), { correct: false, complete: false, nextIndex: 1 });
  assert.deepEqual(evaluateMemoryTap(sequence, 2, 3), { correct: true, complete: true, nextIndex: 3 });
});


test("loot drops use three clear point values", () => {
  assert.equal(getLootValue(() => 0.2), 1);
  assert.equal(getLootValue(() => 0.7), 3);
  assert.equal(getLootValue(() => 0.95), 5);
});

test("loot score detects the target and supports collecting past it", () => {
  assert.deepEqual(addLootScore(14, 3), { score: 17, complete: false });
  assert.deepEqual(addLootScore(17, 5), { score: 22, complete: true });
});

test("party room codes are six characters and avoid ambiguous symbols", () => {
  assert.equal(createRoomCode(() => 0).length, 6);
  assert.equal(createRoomCode(() => 0), "AAAAAA");
  assert.match(createRoomCode(() => 0.99), /^[A-HJ-NP-Z2-9]{6}$/);
});
test("player names are trimmed, bounded and given a fallback", () => {
  assert.equal(normalizePlayerName("  Sky   Fox  "), "Sky Fox");
  assert.equal(normalizePlayerName(""), "Player");
  assert.equal(normalizePlayerName("<b>hi</b>"), "bhi/b");
  assert.equal(normalizePlayerName("12345678901234567890"), "1234567890123456");
});
test("lobby player updates replace existing players and enforce the room limit", () => {
  const players = [{ id: "host", name: "Host", ready: true }];
  assert.deepEqual(upsertLobbyPlayer(players, { id: "host", ready: false }), [{ id: "host", name: "Host", ready: false }]);
  const full = Array.from({ length: 8 }, (_, i) => ({ id: String(i) }));
  assert.equal(upsertLobbyPlayer(full, { id: "extra" }).length, 8);
});
test("leaving a lobby removes only the selected player", () => {
  assert.deepEqual(removeLobbyPlayer([{ id: "a" }, { id: "b" }], "a"), [{ id: "b" }]);
});
