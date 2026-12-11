import { validateSettings } from "./session.js";

function historyKey({ settings, startedAt }) {
  return `${settings.handle.toLowerCase()}:${startedAt}`;
}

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
  if (!session?.finishedAt || history.some(item => historyKey(item) === historyKey(session))) return history;
  return [summarizeSession(session), ...history];
}

export function parseHistoryExport(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("Choose a valid rusHour JSON export.");
  }
  if (data?.version !== 1 || !Array.isArray(data.sessions)) {
    throw new Error("This file is not a supported rusHour history export.");
  }
  return data.sessions.map((item, index) => {
    try {
      const { startedAt, finishedAt, solved, wrong, attempts } = item;
      const settings = validateSettings(item.settings);
      const elapsed = finishedAt - startedAt;
      if (!Number.isSafeInteger(startedAt) || startedAt <= 0 || !Number.isSafeInteger(finishedAt) ||
          finishedAt > 8640000000000000 || elapsed < 0 || elapsed > settings.minutes * 60000 ||
          !Number.isInteger(solved) || solved < 0 || solved > settings.count ||
          !Number.isSafeInteger(wrong) || wrong < 0) {
        throw new Error();
      }
      const summary = { settings, startedAt, finishedAt, solved, wrong };
      if (attempts !== undefined) {
        if (!Array.isArray(attempts)) throw new Error();
        let previousTime = 0;
        let firstSolves = 0;
        let firstAttempts = 0;
        for (const entry of attempts) {
          if (!Array.isArray(entry) || entry.length !== 3) throw new Error();
          const [time, verdict, firstAttempt] = entry;
          if (!Number.isSafeInteger(time) || time < previousTime || time > elapsed ||
              ![0, 1, 2].includes(verdict) || typeof firstAttempt !== "boolean") throw new Error();
          previousTime = time;
          if (verdict === 2) firstSolves++;
          if (firstAttempt) firstAttempts++;
        }
        if (firstSolves !== solved || firstAttempts < solved || firstAttempts > settings.count) throw new Error();
        summary.attempts = attempts;
      }
      return summary;
    } catch {
      throw new Error(`Session ${index + 1} is invalid. No history was imported.`);
    }
  });
}

export function mergeHistory(history, imported) {
  const existing = new Set(history.map(historyKey));
  const added = [];
  for (const item of imported) {
    const key = historyKey(item);
    if (existing.has(key)) continue;
    existing.add(key);
    added.push(item);
  }
  return { history: [...history, ...added], added: added.length, skipped: imported.length - added.length };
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
