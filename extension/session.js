export const problemKey = ({ contestId, index }) => `${contestId}/${index}`;

export function validateSettings({ handle, minRating, maxRating, count, minutes }) {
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
  return { handle: handle.trim(), minRating, maxRating, count, minutes };
}

export function pickProblems(problemset, submissions, { minRating, maxRating, count }) {
  const solved = new Set(submissions.filter(({ verdict }) => verdict === "OK")
    .map(({ problem }) => problemKey(problem)));
  const eligible = problemset.filter(problem => (
    problem.contestId && !problem.problemsetName && !problem.tags?.includes("*special") &&
    problem.rating >= minRating && problem.rating <= maxRating && !solved.has(problemKey(problem))
  ));
  if (eligible.length < count) {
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

  let pending = false;
  let lastAcceptedAt = 0;
  const results = session.problems.map(problem => {
    let wrong = 0;
    let acceptedAt = null;
    for (const sub of eligible) {
      if (problemKey(sub.problem) !== problemKey(problem)) continue;
      if (sub.verdict === "OK") {
        acceptedAt = Math.max(session.startedAt, sub.creationTimeSeconds * 1000);
        lastAcceptedAt = Math.max(lastAcceptedAt, acceptedAt);
        break;
      }
      if (!sub.verdict || sub.verdict === "TESTING") pending = true;
      else if (sub.verdict !== "SKIPPED") wrong++;
    }
    return { wrong, acceptedAt };
  });

  const allSolved = results.every(result => result.acceptedAt !== null);
  const completed = allSolved || now >= deadline;
  return {
    ...session,
    results,
    finishedAt: completed && !pending ? (allSolved ? lastAcceptedAt : deadline) : null,
    pending,
    syncError: null
  };
}
