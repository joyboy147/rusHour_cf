import assert from "node:assert/strict";
import { test } from "node:test";
import { pickProblems, validateSettings } from "../extension/session.js";
import { parseHistoryExport, previousMatch } from "../extension/history.js";

const settings = { handle: "sample_racer", minRating: 800, maxRating: 900, count: 2, minutes: 60 };
const catalog = [
  { contestId: 1, index: "A", rating: 800, name: "Sample A", tags: ["math"] },
  { contestId: 1, index: "B", rating: 900, name: "Sample B", tags: ["graphs", "math"] },
  { contestId: 1, index: "C", rating: 900, name: "Sample C", tags: ["strings"] },
  { contestId: 1, index: "D", rating: 800, name: "Sample D", tags: ["*special"] }
];

test("excludes any matching topic and leaves tags out of picked problems", () => {
  const picked = pickProblems(catalog, [], { ...settings, excludedTopics: ["graphs"] });
  assert.deepEqual(picked.map(problem => problem.index).sort(), ["A", "C"]);
  assert.ok(picked.every(problem => !Object.hasOwn(problem, "tags")));
  assert.equal(pickProblems(catalog, [], { ...settings, count: 3 }).length, 3);
});

test("reports availability after applying topic, rating and solved filters", () => {
  const submissions = [{ verdict: "OK", problem: catalog[0] }];
  assert.throws(() => pickProblems(catalog, submissions, { ...settings, excludedTopics: ["graphs"] }), /1 eligible unsolved/);
  assert.throws(() => pickProblems(catalog, submissions, { ...settings, excludedTopics: ["graphs", "strings"] }), /0 eligible unsolved/);
});

test("preserves valid exclusions across history backups and matches legacy defaults", () => {
  const older = { settings, startedAt: 1000, finishedAt: 2000, solved: 1, wrong: 0 };
  const filtered = { ...older, startedAt: 3000, finishedAt: 4000,
    settings: validateSettings({ ...settings, excludedTopics: ["strings", "graphs", "graphs"] }) };
  assert.deepEqual(parseHistoryExport(JSON.stringify({ version: 1, sessions: [filtered] })), [filtered]);
  assert.equal(previousMatch([older], filtered), undefined);
  assert.equal(previousMatch([older], { ...filtered, settings: { ...settings, excludedTopics: [] } }), older);
});
