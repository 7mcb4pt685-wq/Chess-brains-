import test from "node:test";
import assert from "node:assert/strict";
import { newGame } from "./chess.js";
import { createNetwork, encodePosition, evaluate, train } from "./network.js";

test("a new network starts with finite, bounded outputs and no loaded evaluation", () => {
  const network = createNetwork();
  const prediction = evaluate(network, newGame());
  assert.ok(Number.isFinite(prediction));
  assert.ok(prediction >= -1 && prediction <= 1);
  assert.equal(network.games, 0);
});

test("training on a game result updates neural weights", () => {
  const network = createNetwork();
  const before = network.w2[0];
  train(network, [{ input: encodePosition(newGame()), target: 1 }], 1);
  assert.notEqual(network.w2[0], before);
});
