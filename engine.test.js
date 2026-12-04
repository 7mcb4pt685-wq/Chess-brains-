import test from "node:test";
import assert from "node:assert/strict";
import { legalMoves, newGame } from "./chess.js";
import { chooseMove } from "./engine.js";
import { createNetwork } from "./network.js";

test("the search returns a legal move within its configured node budget", () => {
  const position = newGame();
  const result = chooseMove(createNetwork(), position, {
    nodeBudget: 180,
    timeMs: 2000,
  });
  assert.ok(result.move);
  assert.ok(legalMoves(position).some(
    (move) =>
      move.from === result.move.from &&
      move.to === result.move.to &&
      move.promotion === result.move.promotion,
  ));
  assert.ok(result.nodes <= 180);
});
