import test from "node:test";
import assert from "node:assert/strict";
import { getDailyChallenge, createDailyState, applyDailyResult } from "./daily-challenge.js";

test("daily challenge is stable for a calendar day and rotates by date", () => {
  const first = getDailyChallenge(new Date("2026-12-23T08:00:00Z"));
  const sameDay = getDailyChallenge(new Date("2026-12-23T22:00:00Z"));
  const nextDay = getDailyChallenge(new Date("2026-12-24T08:00:00Z"));
  assert.equal(first.id, sameDay.id);
  assert.notEqual(first.id, nextDay.id);
});

test("daily state resets for a new challenge date", () => {
  const challenge = getDailyChallenge(new Date("2026-12-23T00:00:00Z"));
  const state = createDailyState(challenge, { dateKey: "2026-12-22", challengeId: challenge.id, progress: 1, completed: true });
  assert.deepEqual(state, { dateKey: challenge.dateKey, challengeId: challenge.id, progress: 0, completed: false });
});

test("daily completion awards its reward only once", () => {
  const challenge = getDailyChallenge(new Date("2026-12-23T00:00:00Z"));
  const state = createDailyState(challenge);
  const first = applyDailyResult(challenge, state, { survivedSeconds: 45, won: true });
  assert.equal(first.state.completed, true);
  assert.equal(first.reward, 20);
  const second = applyDailyResult(challenge, first.state, { survivedSeconds: 45, won: true });
  assert.equal(second.reward, 0);
  assert.equal(second.newlyCompleted, false);
});
