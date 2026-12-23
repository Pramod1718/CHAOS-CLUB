import test from "node:test";
import assert from "node:assert/strict";
import { shouldPauseForHiddenPage } from "./lifecycle.js";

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
