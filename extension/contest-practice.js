const openingIndex = /^[ABC]\d*$/;
const hour = 3600;
const openingPace = 40 * 60;
export const contestSubmissionLimit = 500;

export function catalogRounds(problems) {
  const rounds = {};
  for (const { contestId, index, rating, problemsetName, type } of problems) {
    if (!Number.isInteger(contestId) || !index || problemsetName || type === "QUESTION") continue;
    const round = rounds[contestId] ??= {};
    round[index] = rating ?? null;
  }
  return rounds;
}

export function contestPractice(ratings, submissions, catalog) {
  const acceptedByRound = new Map();
  const starts = new Map();
  const hasFullHistory = submissions.length < contestSubmissionLimit;
  const oldestSubmission = submissions.reduce((oldest, sub) => Math.min(oldest, sub.creationTimeSeconds), Infinity);
  for (const sub of submissions) {
    if (sub.author?.participantType !== "CONTESTANT" || !Number.isInteger(sub.relativeTimeSeconds) ||
        sub.relativeTimeSeconds < 0 || !Number.isInteger(sub.creationTimeSeconds)) continue;
    const id = sub.contestId ?? sub.author.contestId;
    const index = sub.problem?.index;
    if (!Number.isInteger(id) || !index) continue;
    const elapsed = sub.relativeTimeSeconds;
    const startedAt = sub.creationTimeSeconds - elapsed;
    starts.set(id, Math.min(starts.get(id) ?? Infinity, startedAt));
    if (sub.verdict !== "OK") continue;
    if (!acceptedByRound.has(id)) acceptedByRound.set(id, new Map());
    const accepted = acceptedByRound.get(id);
    accepted.set(index, Math.min(accepted.get(index) ?? Infinity, elapsed));
  }

  return [...ratings].sort((a, b) => b.ratingUpdateTimeSeconds - a.ratingUpdateTimeSeconds).slice(0, 3).flatMap(({ contestId }) => {
    if (!hasFullHistory && !(starts.get(contestId) >= oldestSubmission)) return [];
    const problems = Object.entries(catalog[contestId] ?? {});
    if (!problems.length) return [];
    const accepted = acceptedByRound.get(contestId) ?? new Map();
    const solved = problems.filter(([index]) => accepted.has(index));
    const opening = problems.filter(([index]) => openingIndex.test(index));
    const hasABC = ["A", "B", "C"].every(letter => opening.some(([index]) => index.startsWith(letter)));
    const firstOpeningTime = Math.min(...opening.map(([index]) => accepted.get(index) ?? Infinity));
    const openingTime = hasABC && opening.every(([index]) => accepted.has(index))
      ? Math.max(...opening.map(([index]) => accepted.get(index))) : null;
    return [{
      total: problems.length,
      solved: solved.length,
      firstHour: solved.filter(([index]) => accepted.get(index) <= hour).length,
      firstOpeningTime: Number.isFinite(firstOpeningTime) ? firstOpeningTime : null,
      openingTime,
      fastOpeningRatings: opening.filter(([index, rating]) =>
        Number.isInteger(rating) && accepted.get(index) <= openingPace).map(([, rating]) => rating)
    }];
  });
}

function median(values) {
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
}

export function calibrateFromContests(baseline, rounds) {
  if (!rounds.length) return baseline;
  const { settings } = baseline;
  const solved = rounds.reduce((sum, round) => sum + round.solved, 0);
  const total = rounds.reduce((sum, round) => sum + round.total, 0);
  const completedOpenings = rounds.map(round => round.openingTime).filter(time => time !== null);
  const firstOpenings = rounds.map(round => round.firstOpeningTime).filter(time => time !== null);
  const firstHour = median(rounds.map(round => round.firstHour));
  const scope = rounds.length === 1 ? "1 rated round" : `${rounds.length} rated rounds`;
  const opening = completedOpenings.length
    ? ` A–C complete in ${completedOpenings.length}/${rounds.length} (median ${Math.ceil(median(completedOpenings) / 60)} min).`
    : firstOpenings.length
      ? ` First A–C solve typically took ${Math.ceil(median(firstOpenings) / 60)} min. No complete A–C set.`
      : " No accepted A–C problems in this sample.";
  const contestSummary = `Recent contests: ${solved}/${total} solved across ${scope}, typically ${firstHour} in the first hour.${opening}`;
  const result = { ...baseline, contestSummary };
  if (rounds.length < 2) return result;

  const fastRounds = rounds.filter(round => round.fastOpeningRatings.length >= 2);
  const fastRatings = fastRounds.flatMap(round => round.fastOpeningRatings);
  if (fastRounds.length >= 2 && median(fastRatings) >= settings.maxRating + 100 && settings.maxRating < 3500) {
    return {
      ...result,
      settings: { ...settings, minRating: settings.minRating + 100, maxRating: settings.maxRating + 100 },
      reason: "You solved higher-rated opening problems within 40 minutes in multiple rounds. Raise the starting rating range by 100 and keep the count."
    };
  }
  if (firstHour >= 4 || rounds.filter(round => round.openingTime !== null && round.openingTime <= openingPace).length >= 2) {
    return {
      ...result,
      settings: { ...settings, count: settings.count + 1 },
      reason: "Your first-hour contest pace supports one more problem at the same starting ratings."
    };
  }
  if (firstHour <= 1 && solved / total < 1 / 3) {
    return {
      ...result,
      settings: { ...settings, count: settings.count - 1 },
      reason: "Recent contests suggest a smaller set. Start with one fewer problem at the same ratings."
    };
  }
  return result;
}
