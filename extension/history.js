export function summarizeSession(session) {
  return {
    settings: session.settings,
    startedAt: session.startedAt,
    finishedAt: session.finishedAt,
    ...(session.attempts && { attempts: session.attempts }),
    solved: session.results.filter(result => result.acceptedAt !== null).length,
    wrong: session.results.reduce((total, result) => total + result.wrong, 0)
  };
}

export function recordSession(history, session) {
  if (!session?.finishedAt || history.some(item => item.startedAt === session.startedAt)) return history;
  return [summarizeSession(session), ...history];
}

export function previousMatch(history, session) {
  const { handle, minRating, maxRating, count, minutes } = session.settings;
  let previous;
  for (const item of history) {
    if (item.startedAt >= session.startedAt || item.startedAt <= (previous?.startedAt ?? -Infinity)) continue;
    const settings = item.settings;
    if (settings.handle.toLowerCase() === handle.toLowerCase() &&
        settings.minRating === minRating && settings.maxRating === maxRating &&
        settings.count === count && settings.minutes === minutes) {
      previous = item;
    }
  }
  return previous;
}

export function paceSeconds({ startedAt, finishedAt, solved }) {
  return solved ? Math.ceil((finishedAt - startedAt) / solved / 1000) : null;
}

export function finishReason({ settings, solved, startedAt, finishedAt }) {
  if (solved === settings.count) return "solved";
  if (finishedAt < startedAt + settings.minutes * 60000) return "early";
  return "expired";
}
