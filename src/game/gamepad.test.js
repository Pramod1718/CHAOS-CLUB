import test from "node:test";
import assert from "node:assert/strict";
import { getGamepadMovement } from "./gamepad.js";

test("returns neutral movement when the controller is missing", () => {
  assert.deepEqual(getGamepadMovement(undefined), { x: 0, y: 0 });
});

test("ignores stick drift inside the deadzone", () => {
  assert.deepEqual(getGamepadMovement([0.1, -0.12]), { x: 0, y: 0 });
});

test("maps left stick axes to movement", () => {
  const result = getGamepadMovement([-0.6, 0.8]);
  assert.ok(Math.abs(result.x + 0.6) < 0.000001);
  assert.ok(Math.abs(result.y - 0.8) < 0.000001);
});

test("clamps diagonal stick magnitude to one", () => {
  const result = getGamepadMovement([1, 1]);
  assert.ok(Math.abs(Math.hypot(result.x, result.y) - 1) < 0.000001);
});
