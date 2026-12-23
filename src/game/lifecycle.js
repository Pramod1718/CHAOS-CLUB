export function shouldPauseForFocusLoss(state) {
  return Boolean(state?.running && !state?.paused && !state?.finished);
}

export function shouldPauseForHiddenPage(hidden, state) {
  return Boolean(hidden && shouldPauseForFocusLoss(state));
}

export function clearMovementKeys(keys) {
  if (!keys || typeof keys !== "object") return;
  for (const key of Object.keys(keys)) keys[key] = false;
}
