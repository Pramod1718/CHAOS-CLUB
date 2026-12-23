import test from "node:test";
import assert from "node:assert/strict";
import { shouldPauseForFocusLoss, shouldPauseForHiddenPage } from "./lifecycle.js";

test("pauses an active match when the page becomes hidden", () => {
  assert.equal(shouldPauseForHiddenPage(true, { running: true, paused: false, finished: false }), true);
});

test("does not pause when the page is visible", () => {
  assert.equal(shouldPauseForHiddenPage(false, { running: true, paused: false, finished: false }), false);
});

test("does not pause an idle, already paused, or finished match", () => {
  assert.equal(shouldPauseForHiddenPage(true, { running: false, paused: false, finished: false }), false);
  assert.equal(shouldPauseForHiddenPage(true, { running: true, paused: true, finished: false }), false);
  assert.equal(shouldPauseForHiddenPage(true, { running: true, paused: false, finished: true }), false);
});

test("handles missing state safely", () => {
  assert.equal(shouldPauseForHiddenPage(true, null), false);
});

test("clears every held movement key when focus is lost", async () => {
  const { clearMovementKeys } = await import("./lifecycle.js");
  const keys = { w: true, a: false, s: true, d: true, up: false };
  clearMovementKeys(keys);
  assert.deepEqual(keys, { w: false, a: false, s: false, d: false, up: false });
});

test("safely ignores missing keyboard state", async () => {
  const { clearMovementKeys } = await import("./lifecycle.js");
  assert.doesNotThrow(() => clearMovementKeys(null));
});

test("pauses on window focus loss only during an active match", () => {
  assert.equal(shouldPauseForFocusLoss({ running: true, paused: false, finished: false }), true);
  assert.equal(shouldPauseForFocusLoss({ running: false, paused: false, finished: false }), false);
  assert.equal(shouldPauseForFocusLoss({ running: true, paused: true, finished: false }), false);
  assert.equal(shouldPauseForFocusLoss({ running: true, paused: false, finished: true }), false);
  assert.equal(shouldPauseForFocusLoss(null), false);
});
