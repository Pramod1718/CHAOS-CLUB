import test from "node:test";
import assert from "node:assert/strict";
import { clamp, normalizeVector, tileIndexAt, chooseWaveTiles } from "./rules.js";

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

test("tileIndexAt maps points to grid cells and rejects outside points", () => {
  const bounds = { x: 10, y: 20, width: 400, height: 300 };
  assert.equal(tileIndexAt(20, 30, bounds, 4, 3), 0);
  assert.equal(tileIndexAt(410, 310, bounds, 4, 3), 11);
  assert.equal(tileIndexAt(9, 30, bounds, 4, 3), -1);
});

test("chooseWaveTiles only selects safe tiles", () => {
  const tiles = [
    { id: 0, state: "safe" },
    { id: 1, state: "gone" },
    { id: 2, state: "safe" }
  ];
  const selected = chooseWaveTiles(tiles, 2, () => 0);
  assert.equal(selected.length, 2);
  assert.ok(selected.every((id) => id !== 1));
});
