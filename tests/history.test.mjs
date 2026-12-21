import assert from "node:assert/strict";
import { test } from "node:test";
import { aggregateHistory, getScoreTrend } from "../extension/history.js";

const settings = { handle: "tester", minRating: 800, maxRating: 900, count: 4, minutes: 60 };
const session = (id, minutes) => ({
  settings, startedAt: id * 10_000_000, finishedAt: id * 10_000_000 + minutes * 60_000, solved: 4, wrong: 0
});

test("scores identical perfect sessions highly", () => {
  const { metrics } = aggregateHistory([session(1, 30), session(2, 30), session(3, 30)]);
  assert.deepEqual(metrics, {
    speed: 0.75, accuracy: 1, consistency: 1, endurance: 1, volume: 1, recovery: 1
  });
});

test("does not depend on history order", () => {
  const history = [session(1, 10), session(2, 50), session(3, 30)];
  assert.deepEqual(aggregateHistory(history).metrics, aggregateHistory([...history].reverse()).metrics);
});

test("gives a faster session a higher trend score", async () => {
  const [slow, fast] = await getScoreTrend([session(1, 40), session(2, 20)]);
  assert.ok(fast.score > slow.score);
});