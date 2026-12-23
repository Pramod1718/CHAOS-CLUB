export function shouldPauseForHiddenPage(hidden, state) {
  return Boolean(hidden && state?.running && !state?.paused && !state?.finished);
}

export function clearMovementKeys(keys) {
  if (!keys || typeof keys !== "object") return;
  for (const key of Object.keys(keys)) keys[key] = false;
}
