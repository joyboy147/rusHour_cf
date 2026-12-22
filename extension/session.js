export const problemKey = ({ contestId, index }) => `${contestId}/${index}`;

export function sameExcludedTopics(a, b) {
  const left = a.excludedTopics ?? [];
  const right = b.excludedTopics ?? [];
  return left.length === right.length && left.every(topic => right.includes(topic));
}

export function validateSettings({ handle, minRating, maxRating, count, minutes, excludedTopics = [] }) {
  const validInteger = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
  if (typeof handle !== "string" || !/^[a-z0-9_.-]{1,24}$/i.test(handle.trim())) {
    throw new Error("Sign in on Codeforces, then reopen rusHour.");
  }
  if (!validInteger(minRating, 800, 3500) || !validInteger(maxRating, minRating, 3500)) {
    throw new Error("Choose a rating range between 800 and 3500.");
  }
  if (!validInteger(count, 1, 30) || !validInteger(minutes, 1, 240)) {
    throw new Error("Choose 1–30 problems and 1–240 minutes.");
  }
  if (!Array.isArray(excludedTopics) || excludedTopics.length > 100 ||
      excludedTopics.some(topic => typeof topic !== "string" || !topic.trim() || topic.length > 80)) {
    throw new Error("Choose valid topics to exclude.");
  }
  const topics = [...new Set(excludedTopics.map(topic => topic.trim()))].sort();
  return { handle: handle.trim(), minRating, maxRating, count, minutes,
    ...(topics.length ? { excludedTopics: topics } : {}) };
}

export function pickProblems(problemset, submissions, { minRating, maxRating, count, excludedTopics = [] }) {
  const excluded = new Set(excludedTopics);
  const solved = new Set(submissions.filter(({ verdict }) => verdict === "OK")
    .map(({ problem }) => problemKey(problem)));
  const eligible = problemset.filter(problem => (
    problem.contestId && !problem.problemsetName && !problem.tags?.includes("*special") &&
    !problem.tags?.some(tag => excluded.has(tag)) &&
    problem.rating >= minRating && problem.rating <= maxRating && !solved.has(problemKey(problem))
  ));
  if (eligible.length < count) {
    if (excluded.size) {
      throw new Error(`${eligible.length} eligible unsolved problems available with these settings. Change the rating range, problem count, or excluded topics.`);
    }
    throw new Error(`Only ${eligible.length} unsolved problems in that range. Change the range or problem count.`);
  }
  return Array.from({ length: count }, () => {
    const index = Math.floor(Math.random() * eligible.length);
    const { contestId, index: letter, name, rating } = eligible[index];
    eligible[index] = eligible[eligible.length - 1];
    eligible.pop();
    return { contestId, index: letter, name, rating };
  });
}

export function scoreSession(session, submissions, now) {
  const deadline = session.cutoffAt ?? session.endsAt;
  const eligible = submissions.filter(sub =>
    sub.id > session.baselineId &&
    sub.creationTimeSeconds >= Math.floor(session.startedAt / 1000) &&
    sub.creationTimeSeconds * 1000 < deadline &&
    sub.author?.participantType === "PRACTICE"
  ).sort((a, b) => a.creationTimeSeconds - b.creationTimeSeconds || a.id - b.id);

  const results = session.problems.map(() => ({ wrong: 0, acceptedAt: null }));
  const positions = new Map(session.problems.map((problem, index) => [problemKey(problem), index]));
  const seen = new Set();
  const attempted = new Set();
  const attempts = [];
  let solved = 0;
  let pending = false;
  let lastAcceptedAt = null;
  for (const sub of eligible) {
    const index = positions.get(problemKey(sub.problem));
    if (index === undefined || seen.has(sub.id)) continue;
    seen.add(sub.id);
    const result = results[index];
    const timestamp = Math.max(session.startedAt, sub.creationTimeSeconds * 1000);
    const accepted = sub.verdict === "OK";
    const firstSolve = accepted && result.acceptedAt === null;
    // Each entry records elapsed time, acceptance (2 for a first solve), and whether the problem is new.
    attempts.push([timestamp - session.startedAt, firstSolve ? 2 : accepted ? 1 : 0, !attempted.has(index)]);
    attempted.add(index);
    if (firstSolve) {
      result.acceptedAt = timestamp;
      solved++;
      lastAcceptedAt = timestamp;
    } else if (!sub.verdict || sub.verdict === "TESTING") {
      pending = true;
    } else if (!accepted && sub.verdict !== "SKIPPED" && result.acceptedAt === null) {
      result.wrong++;
    }
    // The first AC on the final unsolved problem ends the session, even if a later poll sees more submissions.
    if (solved === results.length) break;
  }

  const completed = solved === results.length || now >= deadline;
  return {
    ...session,
    results,
    attempts,
    finishedAt: completed && !pending ? (lastAcceptedAt !== null && solved === results.length ? lastAcceptedAt : deadline) : null,
    pending,
    syncError: null
  };
}
