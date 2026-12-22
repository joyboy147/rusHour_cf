import { sameExcludedTopics, validateSettings } from "./session.js";
import { attemptTotals } from "./chart.js";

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
        sameExcludedTopics(settings, session.settings) &&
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

export function calculateScore(pacePercentile, accuracyPercentile) {
  // Composite score: centered at 1000, weighted toward accuracy
  // pacePercentile: 0=slowest, 1=fastest (already inverted)
  // accuracyPercentile: 0=worst, 1=best
  return Math.round(1000 + 200 * (accuracyPercentile - 0.5) - 100 * (pacePercentile - 0.5));
}

export async function getScoreTrend(history, rangeDays = "all") {
  const sessions = filterByTimeRange(history, rangeDays);
  const valid = sessions.filter(h => h.finishedAt && h.solved > 0).sort((a, b) => a.startedAt - b.startedAt);
  if (valid.length < 2) return [];

  const { attemptTotals } = await import("./chart.js");
  const perSession = valid.map(s => {
    const totals = s.attempts ? attemptTotals(s.attempts) : { accepted: s.solved, sent: s.solved + s.wrong };
    return {
      pace: paceSeconds(s),
      accuracy: totals.sent > 0 ? totals.accepted / totals.sent : 0,
      startedAt: s.startedAt
    };
  }).filter(s => s.pace !== null);

  const allPaces = perSession.map(s => s.pace).sort((a, b) => a - b);
  const allAccuracies = perSession.map(s => s.accuracy).sort((a, b) => a - b);

  return valid.map(s => {
    const totals = s.attempts ? attemptTotals(s.attempts) : { accepted: s.solved, sent: s.solved + s.wrong };
    const pace = paceSeconds(s);
    const accuracy = totals.sent > 0 ? totals.accepted / totals.sent : 0;
    const pacePct = percentileRank(pace, allPaces, true);
    const accPct = percentileRank(accuracy, allAccuracies);
    return {
      date: s.startedAt,
      score: calculateScore(pacePct, accPct),
      pace,
      accuracy
    };
  });
}

function percentileRank(value, allValues, invert = false) {
  if (allValues.length === 0) return 0.5;
  const sorted = [...allValues].sort((a, b) => a - b);
  const rank = sorted.findIndex(v => v >= value);
  const pct = rank === -1 ? 1 : rank / (sorted.length - 1 || 1);
  return invert ? 1 - pct : pct;
}

function filterByTimeRange(history, rangeDays) {
  if (rangeDays === "all" || rangeDays === 0) return history;
  const cutoff = Date.now() - rangeDays * 86400000;
  return history.filter(s => s.startedAt >= cutoff);
}

export function aggregateHistory(history, currentSession = null, rangeDays = "all") {
  const sessions = filterByTimeRange(history, rangeDays);
  const valid = sessions.filter(h => h.finishedAt && h.solved > 0);
  if (valid.length === 0) return { metrics: emptyMetrics(), seriesData: [] };

  const perSession = valid.map(s => {
    const totals = s.attempts ? attemptTotals(s.attempts) : { accepted: s.solved, sent: s.solved + s.wrong };
    return {
      pace: paceSeconds(s),
      accuracy: totals.sent > 0 ? totals.accepted / totals.sent : 0,
      endurance: finishReason(s) === "solved" ? 1 : 0,
      volume: s.solved / s.settings.count,
      recovery: s.solved > 0 ? 1 - s.wrong / s.solved : 0
    };
  }).filter(s => s.pace !== null);

  const paces = perSession.map(s => s.pace);
  const meanPace = paces.reduce((a, b) => a + b, 0) / paces.length;
  const stdPace = Math.sqrt(paces.reduce((a, b) => a + (b - meanPace) ** 2, 0) / paces.length);
  const consistencyRaw = paces.length >= 3 ? 1 - (stdPace / (meanPace || 1)) : null;

  const allSpeed = perSession.map(s => s.pace);
  const allAccuracy = perSession.map(s => s.accuracy);
  const allEndurance = perSession.map(s => s.endurance);
  const allVolume = perSession.map(s => s.volume);
  const allRecovery = perSession.map(s => s.recovery);

  const median = arr => arr[Math.floor(arr.length / 2)];
  const p90 = arr => arr[Math.floor(arr.length * 0.9)];

  const metrics = {
    speed: percentileRank(median(allSpeed), allSpeed, true),
    accuracy: percentileRank(median(allAccuracy), allAccuracy),
    consistency: consistencyRaw !== null ? percentileRank(consistencyRaw, [consistencyRaw]) : 0.5,
    endurance: percentileRank(median(allEndurance), allEndurance),
    volume: percentileRank(median(allVolume), allVolume),
    recovery: percentileRank(median(allRecovery), allRecovery)
  };

  const seriesData = [
    { name: "median", label: "Your median", data: { ...metrics }, color: "var(--ink)", dash: "none", visible: true },
    { name: "best", label: "Personal best", data: {
      speed: percentileRank(p90(allSpeed), allSpeed, true),
      accuracy: percentileRank(p90(allAccuracy), allAccuracy),
      consistency: metrics.consistency,
      endurance: percentileRank(p90(allEndurance), allEndurance),
      volume: percentileRank(p90(allVolume), allVolume),
      recovery: percentileRank(p90(allRecovery), allRecovery)
    }, color: "var(--solved)", dash: "6 4", visible: true }
  ];

  if (currentSession && currentSession.solved > 0) {
    const totals = currentSession.attempts ? attemptTotals(currentSession.attempts) : { accepted: currentSession.solved, sent: currentSession.solved + currentSession.wrong };
    const cur = {
      pace: paceSeconds(currentSession),
      accuracy: totals.sent > 0 ? totals.accepted / totals.sent : 0,
      endurance: finishReason(currentSession) === "solved" ? 1 : 0,
      volume: currentSession.solved / currentSession.settings.count,
      recovery: currentSession.solved > 0 ? 1 - currentSession.wrong / currentSession.solved : 0
    };
    seriesData.unshift({
      name: "current",
      label: "This session",
      data: {
        speed: percentileRank(cur.pace, allSpeed, true),
        accuracy: percentileRank(cur.accuracy, allAccuracy),
        consistency: metrics.consistency,
        endurance: percentileRank(cur.endurance, allEndurance),
        volume: percentileRank(cur.volume, allVolume),
        recovery: percentileRank(cur.recovery, allRecovery)
      },
      color: "var(--orange)",
      dash: "none",
      visible: true
    });
  }

  return { metrics, seriesData };
}

function emptyMetrics() {
  return { speed: 0.5, accuracy: 0.5, consistency: 0.5, endurance: 0.5, volume: 0.5, recovery: 0.5 };
}
