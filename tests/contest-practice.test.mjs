import assert from "node:assert/strict";
import { test } from "node:test";
import { contestPractice, contestSubmissionLimit } from "../extension/contest-practice.js";

const contest = { id: 123, startTimeSeconds: 100000 };
const problems = ["A", "B1", "B2", "C", "D", "E"].map((index, i) => ({
  index,
  rating: 800 + i * 100
}));
const round = { contest, problems };

function submission(index, seconds, overrides = {}) {
  return {
    contestId: contest.id,
    problem: { index },
    verdict: "OK",
    relativeTimeSeconds: seconds,
    creationTimeSeconds: contest.startTimeSeconds + seconds,
    author: { participantType: "CONTESTANT" },
    ...overrides
  };
}

test("uses every official problem and counts both split problem variants", () => {
  const [stats] = contestPractice([round], [
    submission("A", 600),
    submission("B1", 1200),
    submission("B1", 1300),
    submission("B2", 1800),
    submission("C", 2700),
    submission("E", 3800),
    submission("D", 2000, { author: { participantType: "PRACTICE" } })
  ]);
  assert.deepEqual(stats, {
    total: 6,
    solved: 5,
    firstHour: 4,
    firstOpeningTime: 600,
    openingTime: 2700,
    fastOpeningRatings: [800, 900, 1000]
  });
});

test("includes a zero-solve round when the submission window covers its start", () => {
  const newer = Array.from({ length: contestSubmissionLimit - 1 }, (_, i) =>
    submission("A", i + 1, { author: { participantType: "VIRTUAL" } }));
  const [covered] = contestPractice([round], [
    ...newer, submission("A", -10, { author: { participantType: "PRACTICE" } })
  ]);
  assert.equal(covered.solved, 0);
  assert.equal(covered.total, 6);
  assert.deepEqual(contestPractice([round], [...newer, submission("A", 1000)]), []);
});
