import test from "node:test";
import assert from "node:assert/strict";
import { getGamepadMovement, getGamepadButtons, getConnectedGamepad, getGamepadLook, getGamepadMemoryPad, getGamepadStatus, requestGamepadRumble } from "./gamepad.js";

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

test("maps standard gamepad A and B buttons to jump and dash", () => {
  assert.deepEqual(getGamepadButtons([{ pressed: true }, { pressed: false }]), { jump: true, dash: false });
  assert.deepEqual(getGamepadButtons([{ pressed: false }, { pressed: true }]), { jump: false, dash: true });
});

test("returns released actions when the controller is disconnected", () => {
  assert.deepEqual(getGamepadButtons(undefined), { jump: false, dash: false });
});

test("selects the first connected controller even when an earlier slot is empty", () => {
  const controller = { connected: true, axes: [0.4, 0.2] };
  assert.equal(getConnectedGamepad([null, controller]), controller);
});

test("returns null when no controller is connected", () => {
  assert.equal(getConnectedGamepad([null, { connected: false }]), null);
  assert.equal(getConnectedGamepad(undefined), null);
});

test("right stick camera look ignores drift and scales past the deadzone", () => {
  assert.equal(getGamepadLook([0, 0, 0.1, 0]), 0);
  assert.ok(Math.abs(getGamepadLook([0, 0, 0.6, 0]) - 0.5) < 0.000001);
  assert.ok(Math.abs(getGamepadLook([0, 0, 0, -0.6], 3) + 0.5) < 0.000001);
  assert.equal(getGamepadLook([0, 0, -1, 0]), -1);
});

test("right stick camera look handles missing or invalid axes", () => {
  assert.equal(getGamepadLook(undefined), 0);
  assert.equal(getGamepadLook([0, 0, Number.NaN, 0]), 0);
  assert.equal(getGamepadLook([0, 0, 0, 0.8], -1), 0);
});

test("requests bounded dual-rumble feedback when supported", () => {
  let received;
  const controller = { vibrationActuator: { playEffect: (type, options) => { received = { type, options }; return Promise.resolve("complete"); } } };
  assert.equal(requestGamepadRumble(controller, { duration: 900, strongMagnitude: 2, weakMagnitude: -1 }), true);
  assert.deepEqual(received, { type: "dual-rumble", options: { duration: 500, strongMagnitude: 1, weakMagnitude: 0, startDelay: 0 } });
});

test("supports the older pulse actuator and safely handles unsupported controllers", () => {
  let pulseArgs;
  assert.equal(requestGamepadRumble({ hapticActuators: [{ pulse: (...args) => { pulseArgs = args; } }] }, { duration: 80, strongMagnitude: 0.4 }), true);
  assert.deepEqual(pulseArgs, [0.4, 80]);
  assert.equal(requestGamepadRumble({ connected: true }), false);
  assert.equal(requestGamepadRumble(null), false);
});

test("returns false for empty rumble requests", () => {
  assert.equal(requestGamepadRumble({ vibrationActuator: { playEffect() {} } }, { duration: 0, strongMagnitude: 0 }), false);
});

test("shows a connected controller name and hides disconnected controllers", () => {
  assert.equal(getGamepadStatus({ connected: true, id: "Wireless Gamepad" }), "CONTROLLER: Wireless Gamepad");
  assert.equal(getGamepadStatus({ connected: true }), "CONTROLLER CONNECTED");
  assert.equal(getGamepadStatus({ connected: false, id: "Wireless Gamepad" }), "");
  assert.equal(getGamepadStatus(null), "");
});

test("maps controller D-pad buttons to Memory Mayhem pads", () => {
  assert.equal(getGamepadMemoryPad(Array.from({ length: 16 }, (_, index) => ({ pressed: index === 12 }))), 0);
  assert.equal(getGamepadMemoryPad(Array.from({ length: 16 }, (_, index) => ({ pressed: index === 13 }))), 1);
  assert.equal(getGamepadMemoryPad(Array.from({ length: 16 }, (_, index) => ({ pressed: index === 14 }))), 2);
  assert.equal(getGamepadMemoryPad(Array.from({ length: 16 }, (_, index) => ({ pressed: index === 15 }))), 3);
  assert.equal(getGamepadMemoryPad([]), null);
  assert.equal(getGamepadMemoryPad(undefined), null);
});
