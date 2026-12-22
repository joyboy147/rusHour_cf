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
  return Math.round(1000 + 200 * (accuracyPercentile - 0.5) + 100 * (pacePercentile - 0.5));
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
  if (allValues.length < 2) return 0.5;
  // Tied values share the middle of their positions.
  const below = allValues.filter(v => v < value).length;
  const equal = allValues.filter(v => v === value).length;
  const pct = (below + (equal - 1) / 2) / (allValues.length - 1);
  return invert ? 1 - pct : pct;
}

const clamp = value => Math.min(1, Math.max(0, value));
const mean = values => values.reduce((sum, value) => sum + value, 0) / values.length;

function quantile(values, fraction) {
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * fraction;
  const low = Math.floor(position);
  return sorted[low] + (sorted[Math.ceil(position)] - sorted[low]) * (position - low);
}

// Every score runs from 0 to 1, and higher is better.
function sessionScores(session) {
  const { settings, solved, wrong, attempts } = session;
  const totals = attempts ? attemptTotals(attempts) : { accepted: solved, sent: solved + wrong };
  const targetPace = settings.minutes * 60 / settings.count;
  return {
    // Using exactly the target time per problem scores 0.5; faster scores higher.
    speed: clamp(1 - paceSeconds(session) / (2 * targetPace)),
    accuracy: totals.sent > 0 ? totals.accepted / totals.sent : 0,
    endurance: finishReason(session) === "solved" ? 1 : 0,
    volume: solved / settings.count,
    recovery: clamp(1 - wrong / solved)
  };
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

  const perSession = valid.map(sessionScores);
  const paces = valid.map(paceSeconds);
  const meanPace = mean(paces);
  const stdPace = Math.sqrt(mean(paces.map(pace => (pace - meanPace) ** 2)));
  const consistency = paces.length >= 3 ? clamp(1 - stdPace / (meanPace || 1)) : 0.5;

  const summarize = pick => ({
    speed: pick(perSession.map(s => s.speed)),
    accuracy: pick(perSession.map(s => s.accuracy)),
    consistency,
    // Endurance is the share of sessions in which every problem was solved.
    endurance: mean(perSession.map(s => s.endurance)),
    volume: pick(perSession.map(s => s.volume)),
    recovery: pick(perSession.map(s => s.recovery))
  });

  const metrics = summarize(values => quantile(values, 0.5));
  const seriesData = [
    { name: "median", label: "Your median", data: { ...metrics }, color: "var(--ink)", dash: "none", visible: true },
    { name: "best", label: "Personal best", data: summarize(values => quantile(values, 0.9)), color: "var(--solved)", dash: "6 4", visible: true }
  ];

  if (currentSession && currentSession.solved > 0) {
    seriesData.unshift({
      name: "current",
      label: "This session",
      data: { ...sessionScores(currentSession), consistency },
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
