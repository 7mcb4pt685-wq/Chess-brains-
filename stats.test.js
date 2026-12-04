import test from "node:test";
import assert from "node:assert/strict";
import { emptyStats, recordGame, restoreStats } from "./stats.js";

test("self-play records each brain's result from its color", () => {
  const stats = recordGame(emptyStats(), {
    mode: "selfplay",
    winner: "b",
    humanColor: "w",
  });
  assert.deepEqual(stats.brains, [
    { wins: 0, draws: 0, losses: 1 },
    { wins: 1, draws: 0, losses: 0 },
  ]);
  assert.equal(stats.selfPlayGames, 1);
  assert.equal(stats.totalGames, 1);
});

test("human games count only the network that played, regardless of color", () => {
  const stats = recordGame(emptyStats(), {
    mode: "human",
    winner: "b",
    humanColor: "w",
  });
  assert.deepEqual(stats.brains, [
    { wins: 0, draws: 0, losses: 0 },
    { wins: 1, draws: 0, losses: 0 },
  ]);
  assert.equal(stats.humanGames, 1);
});

test("draws count for both self-play brains and restore ignores invalid counts", () => {
  const stats = recordGame(emptyStats(), {
    mode: "selfplay",
    winner: null,
    humanColor: "b",
  });
  assert.deepEqual(stats.brains, [
    { wins: 0, draws: 1, losses: 0 },
    { wins: 0, draws: 1, losses: 0 },
  ]);
  const restored = restoreStats({ ...stats, totalGames: -4 });
  assert.equal(restored.totalGames, 0);
  assert.equal(restored.draws, 1);
});
