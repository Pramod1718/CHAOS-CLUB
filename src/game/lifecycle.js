export function shouldPauseForHiddenPage(hidden, state) {
  return Boolean(hidden && state?.running && !state?.paused && !state?.finished);
}
