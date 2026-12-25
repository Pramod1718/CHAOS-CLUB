import test from "node:test";
import assert from "node:assert/strict";
import { createSeededRandom } from "./random.js";

test("same seed produces the same sequence", () => {
  const first = createSeededRandom(12345);
  const second = createSeededRandom(12345);
  assert.deepEqual(Array.from({ length: 12 }, first), Array.from({ length: 12 }, second));
});

test("different seeds produce different sequences", () => {
  const first = createSeededRandom(12345);
  const second = createSeededRandom(54321);
  assert.notDeepEqual(Array.from({ length: 8 }, first), Array.from({ length: 8 }, second));
});

test("seeded random values stay in the zero-to-one range", () => {
  const random = createSeededRandom(99);
  for (let i = 0; i < 100; i += 1) {
    const value = random();
    assert.ok(value >= 0 && value < 1);
  }
});
