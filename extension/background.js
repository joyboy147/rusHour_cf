import { pickProblems, scoreSession, validateSettings } from "./session.js";
import { mergeHistory, parseHistoryExport, recordSession } from "./history.js";
import { practiceHistory, recommendSession } from "./recommendation.js";
import { calibrateFromContests, contestPractice, contestSubmissionLimit } from "./contest-practice.js";

const extensionApi = globalThis.browser ?? globalThis.chrome;

const storage = extensionApi.storage.local;
const pollAlarm = "check-submissions";
const cacheAge = 24 * 60 * 60 * 1000;
let queue = Promise.resolve();

function enqueue(work) {
  const result = queue.then(work);
  queue = result.catch(() => {});
  return result;
}

async function api(method, params = {}) {
  const { lastApiRequest = 0 } = await storage.get("lastApiRequest");
  const wait = lastApiRequest + 2500 - Date.now();
  if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
  await storage.set({ lastApiRequest: Date.now() });

  const url = new URL(`https://codeforces.com/api/${method}`);
  url.search = new URLSearchParams(params);
  let response;
  let data;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(12000) });
    data = await response.json();
  } catch {
    throw new Error("Couldn’t reach the Codeforces API. Try again shortly.");
  }
  if (!response.ok || data.status !== "OK") {
    throw new Error(data.comment || `Codeforces API returned HTTP ${response.status}.`);
  }
  return data.result;
}

async function getProblemCache() {
  const { problemCache } = await storage.get("problemCache");
  if (problemCache?.includesTopics && Date.now() - problemCache.fetchedAt < cacheAge) return problemCache;
  const { problems } = await api("problemset.problems");
  const ratedProblems = problems.filter(problem => Number.isInteger(problem.rating))
    .map(({ contestId, index, name, rating, tags, problemsetName }) => ({
      contestId, index, name, rating, tags, problemsetName
    }));
  const cache = { fetchedAt: Date.now(), problems: ratedProblems, includesTopics: true };
  await storage.set({ problemCache: cache });
  return cache;
}

async function getRecommendation(handle) {
  if (typeof handle !== "string" || !/^[a-z0-9_.-]{1,24}$/i.test(handle)) {
    throw new Error("A signed-in Codeforces account is required.");
  }
  const { ratingCache, history = [] } = await storage.get(["ratingCache", "history"]);
  const account = handle.toLowerCase();
  let rating = null;
  if (ratingCache?.account === account && Date.now() - ratingCache.fetchedAt < 15 * 60000) {
    rating = ratingCache.rating;
  } else {
    try {
      const [user] = await api("user.info", { handles: handle, checkHistoricHandles: false });
      rating = Number.isInteger(user?.rating) ? user.rating : null;
      await storage.set({ ratingCache: { account, rating, fetchedAt: Date.now() } });
    } catch {
      // Reuse the last known rating for this account or recommend from local history.
      rating = ratingCache?.account === account ? ratingCache.rating : null;
    }
  }
  return { recommendation: recommendSession(handle, rating, history), checkContests: !practiceHistory(handle, history).length };
}

async function getContestRecommendation(handle) {
  if (typeof handle !== "string" || !/^[a-z0-9_.-]{1,24}$/i.test(handle)) {
    throw new Error("A signed-in Codeforces account is required.");
  }
  const account = handle.toLowerCase();
  const { ratingCache, contestPracticeCache, history = [] } = await storage.get(["ratingCache", "contestPracticeCache", "history"]);
  const rating = ratingCache?.account === account ? ratingCache.rating : null;
  const baseline = recommendSession(handle, rating, history);
  if (practiceHistory(handle, history).length) return baseline;
  if (contestPracticeCache?.account === account && Date.now() < contestPracticeCache.expiresAt) {
    return calibrateFromContests(baseline, contestPracticeCache.rounds);
  }

  // Schedule each request separately so a user can start practice between lookups.
  const ratings = await enqueue(() => api("user.rating", { handle }));
  const recentCutoff = Date.now() / 1000 - 180 * 86400;
  const recent = ratings.filter(round => round.ratingUpdateTimeSeconds >= recentCutoff)
    .sort((a, b) => b.ratingUpdateTimeSeconds - a.ratingUpdateTimeSeconds).slice(0, 3);
  const officialRounds = [];
  let rounds = [];
  if (recent.length) {
    const submissions = await enqueue(() => api("user.status", { handle, from: 1, count: contestSubmissionLimit }));
    for (const { contestId } of recent) {
      try {
        // The archive can omit shared problems from one division of a round.
        const { contest, problems } = await enqueue(() => api("contest.standings", { contestId }));
        if (contest?.id === contestId && contest.phase === "FINISHED" && Array.isArray(problems) && problems.length) {
          officialRounds.push({ contest, problems });
        }
      } catch {
        // Keep the other official rounds if a contest is unavailable.
      }
    }
    rounds = contestPractice(officialRounds, submissions);
  }
  const expiresAt = Date.now() + (officialRounds.length === recent.length ? cacheAge : 15 * 60000);
  await storage.set({ contestPracticeCache: { account, expiresAt, rounds } });
  const saved = await storage.get("history");
  const latestHistory = saved.history ?? [];
  if (practiceHistory(handle, latestHistory).length) return recommendSession(handle, rating, latestHistory);
  return calibrateFromContests(baseline, rounds);
}

async function ensureAlarm() {
  if (!await extensionApi.alarms.get(pollAlarm)) {
    await extensionApi.alarms.create(pollAlarm, { periodInMinutes: 0.5 });
  }
}

async function startSession(input) {
  const { session, history = [] } = await storage.get(["session", "history"]);
  if (session && !session.finishedAt) throw new Error("Finish the current session first.");
  const settings = validateSettings(input);
  const { problems: problemset } = await getProblemCache();
  const submissions = await api("user.status", { handle: settings.handle });
  const problems = pickProblems(problemset, submissions, settings);
  const startedAt = Date.now();
  const baselineId = submissions.reduce((max, sub) => Math.max(max, sub.id), 0);
  await storage.set({
    settings,
    history: recordSession(history, session),
    session: {
      settings, problems, startedAt, baselineId,
      endsAt: startedAt + settings.minutes * 60000,
      results: problems.map(() => ({ wrong: 0, acceptedAt: null }))
    }
  });
  await ensureAlarm();
}

async function pollSession({ stop = false, automatic = false, sessionStart } = {}) {
  const { session, lastApiRequest, history = [] } = await storage.get(["session", "lastApiRequest", "history"]);
  if (!session || session.finishedAt || (sessionStart && sessionStart !== session.startedAt)) return;
  await ensureAlarm();
  if (stop && !session.cutoffAt) {
    session.cutoffAt = Math.min(Date.now(), session.endsAt);
    await storage.set({ session });
  }
  if (automatic && Date.now() - lastApiRequest < 10000) return;
  try {
    const submissions = [];
    const count = 100;
    for (let from = 1; ; from += count) {
      const page = await api("user.status", { handle: session.settings.handle, from, count });
      submissions.push(...page.filter(sub => sub.id > session.baselineId));
      if (page.length < count || page.some(sub => sub.id <= session.baselineId)) break;
    }
    const updated = scoreSession(session, submissions, Date.now());
    await storage.set(updated.finishedAt ?
      { session: updated, history: recordSession(history, updated) } : { session: updated });
    if (!updated.finishedAt) return;
  } catch (error) {
    await storage.set({ session: { ...session, syncError: error.message } });
    return;
  }
  await extensionApi.alarms.clear(pollAlarm);
}

async function preserveFinishedSession(session, history) {
  const next = recordSession(history, session);
  if (next !== history) await storage.set({ history: next });
}

extensionApi.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.url !== extensionApi.runtime.getURL("popup.html")) return false;
  const { type, settings, sessionStart, handle, text } = message;
  if (type === "recommend-contests") {
    getContestRecommendation(handle).then(
      recommendation => respond({ ok: true, recommendation }),
      () => respond({ ok: false })
    );
    return true;
  }
  if (!["start", "sync", "stop", "reset", "recommend", "import-history", "topics"].includes(type)) return false;
  enqueue(async () => {
    if (type === "topics") {
      const { problems } = await getProblemCache();
      const topics = new Set(problems.filter(problem => problem.contestId && !problem.problemsetName &&
        !problem.tags.includes("*special")).flatMap(problem => problem.tags));
      return { topics: [...topics].sort() };
    }
    if (type === "recommend") return getRecommendation(handle);
    if (type === "import-history") {
      const imported = parseHistoryExport(text);
      const { session, history = [] } = await storage.get(["session", "history"]);
      const merged = mergeHistory(recordSession(history, session), imported);
      if (merged.added) await storage.set({ history: merged.history });
      return { added: merged.added, skipped: merged.skipped };
    }
    if (type === "start") return startSession(settings);
    if (type === "reset") {
      const { session, history = [] } = await storage.get(["session", "history"]);
      if (session?.finishedAt && session.startedAt === sessionStart) {
        await preserveFinishedSession(session, history);
        await storage.remove("session");
      }
      return;
    }
    return pollSession({ stop: type === "stop", sessionStart });
  }).then(payload => respond({ ok: true, ...payload }), error => respond({ ok: false, error: error.message }));
  return true;
});

extensionApi.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === pollAlarm) enqueue(() => pollSession({ automatic: true })).catch(console.error);
});

async function resumeSession() {
  const { session, history = [] } = await storage.get(["session", "history"]);
  if (!session) return;
  if (session.finishedAt) await preserveFinishedSession(session, history);
  else await pollSession({ automatic: true });
}

extensionApi.runtime.onStartup.addListener(() => enqueue(resumeSession).catch(console.error));
extensionApi.runtime.onInstalled.addListener(() => enqueue(resumeSession).catch(console.error));
