const DAILY_CHALLENGES = [
  { id: "finish-round", title: "ONE MORE ROUND", description: "Finish a round today.", target: 1, unit: "round", metric: "rounds" },
  { id: "survive-30", title: "STAY IN THE GAME", description: "Survive for at least 30 seconds in one round.", target: 30, unit: "seconds", metric: "survival" },
  { id: "claim-win", title: "TAKE THE CROWN", description: "Win a full 45-second round.", target: 1, unit: "win", metric: "wins" }
];

export function getDailyChallenge(date = new Date()) {
  const dateKey = date.toISOString().slice(0, 10);
  const dayNumber = Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86400000);
  const challenge = DAILY_CHALLENGES[((dayNumber % DAILY_CHALLENGES.length) + DAILY_CHALLENGES.length) % DAILY_CHALLENGES.length];
  return { ...challenge, dateKey, reward: 20 };
}

export function createDailyState(challenge, saved = null) {
  if (saved?.dateKey === challenge.dateKey && saved.challengeId === challenge.id) {
    return {
      dateKey: challenge.dateKey,
      challengeId: challenge.id,
      progress: Math.max(0, Math.min(challenge.target, Number(saved.progress) || 0)),
      completed: saved.completed === true
    };
  }
  return { dateKey: challenge.dateKey, challengeId: challenge.id, progress: 0, completed: false };
}

export function applyDailyResult(challenge, state, result) {
  if (state.completed) return { state, newlyCompleted: false, reward: 0 };
  let progress = state.progress;
  if (challenge.metric === "rounds") progress += 1;
  if (challenge.metric === "survival") progress = Math.max(progress, Math.max(0, Math.floor(result.survivedSeconds || 0)));
  if (challenge.metric === "wins" && result.won) progress += 1;
  progress = Math.min(challenge.target, progress);
  const completed = progress >= challenge.target;
  return {
    state: { ...state, progress, completed },
    newlyCompleted: completed,
    reward: completed ? challenge.reward : 0
  };
}
