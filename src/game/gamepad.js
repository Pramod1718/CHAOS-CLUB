export function getGamepadMovement(axes, deadzone = 0.18) {
  if (!Array.isArray(axes) && !ArrayBuffer.isView(axes)) return { x: 0, y: 0 };
  const rawX = Number(axes[0]) || 0;
  const rawY = Number(axes[1]) || 0;
  const magnitude = Math.hypot(rawX, rawY);
  if (!Number.isFinite(magnitude) || magnitude < deadzone) return { x: 0, y: 0 };
  const scale = Math.min(1, magnitude);
  return {
    x: (rawX / magnitude) * scale,
    y: (rawY / magnitude) * scale
  };
}

export function getGamepadButtons(buttons) {
  if (!buttons || typeof buttons.length !== "number") {
    return { jump: false, dash: false };
  }
  return {
    jump: Boolean(buttons[0]?.pressed),
    dash: Boolean(buttons[1]?.pressed)
  };
}

export function getConnectedGamepad(gamepads) {
  if (!gamepads || typeof gamepads.length !== "number") return null;
  for (let i = 0; i < gamepads.length; i += 1) {
    const gamepad = gamepads[i];
    if (gamepad?.connected) return gamepad;
  }
  return null;
}

export function getGamepadLook(axes, axisIndex = 2, deadzone = 0.2) {
  if ((!Array.isArray(axes) && !ArrayBuffer.isView(axes)) || !Number.isInteger(axisIndex) || axisIndex < 0) return 0;
  const rawValue = Number(axes[axisIndex]);
  if (!Number.isFinite(rawValue) || Math.abs(rawValue) < deadzone) return 0;
  const magnitude = Math.min(1, (Math.abs(rawValue) - deadzone) / (1 - deadzone));
  return Math.sign(rawValue) * magnitude;
}

export function getGamepadMemoryPad(buttons) {
  if (!buttons || typeof buttons.length !== "number") return null;
  for (let index = 0; index < 4; index += 1) {
    if (buttons[index + 12]?.pressed) return index;
  }
  return null;
}

export function getGamepadStatus(gamepad) {
  if (!gamepad?.connected) return "";
  const name = typeof gamepad.id === "string" ? gamepad.id.trim() : "";
  return name ? `CONTROLLER: ${name}` : "CONTROLLER CONNECTED";
}

export function requestGamepadRumble(gamepad, effect = {}) {
  if (!gamepad || typeof effect !== "object") return false;
  const duration = Math.max(0, Math.min(500, Number(effect.duration) || 0));
  const strongMagnitude = Math.max(0, Math.min(1, Number(effect.strongMagnitude) || 0));
  const weakMagnitude = Math.max(0, Math.min(1, Number(effect.weakMagnitude) || 0));
  if (!duration || (!strongMagnitude && !weakMagnitude)) return false;

  try {
    let result;
    if (typeof gamepad.vibrationActuator?.playEffect === "function") {
      result = gamepad.vibrationActuator.playEffect("dual-rumble", {
        duration,
        strongMagnitude,
        weakMagnitude,
        startDelay: 0
      });
    } else if (typeof gamepad.hapticActuators?.[0]?.pulse === "function") {
      result = gamepad.hapticActuators[0].pulse(Math.max(strongMagnitude, weakMagnitude), duration);
    } else {
      return false;
    }
    Promise.resolve(result).catch(() => {});
    return true;
  } catch {
    return false;
  }
}
