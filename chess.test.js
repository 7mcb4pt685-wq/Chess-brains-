import test from "node:test";
import assert from "node:assert/strict";
import {
  START_POSITION,
  applyMove,
  gameResult,
  legalMoves,
  newGame,
} from "./chess.js";

function play(state, from, to, promotion) {
  const file = (letter) => letter.charCodeAt(0) - 97;
  const index = (square) => (8 - Number(square[1])) * 8 + file(square[0]);
  const move = legalMoves(state).find(
    (candidate) =>
      candidate.from === index(from) &&
      candidate.to === index(to) &&
      (!promotion || candidate.promotion === promotion),
  );
  assert.ok(move, `Expected legal move ${from}${to}`);
  return applyMove(state, move);
}

test("the initial board has the standard white and black piece placement", () => {
  assert.equal(START_POSITION, "rnbqkbnrpppppppp................................PPPPPPPPRNBQKBNR");
  assert.equal(legalMoves(newGame()).length, 20);
});

test("castling is available only after the path is clear", () => {
  let state = newGame();
  assert.equal(legalMoves(state).some((move) => move.castle), false);
  for (const [from, to] of [
    ["e2", "e4"], ["a7", "a6"], ["g1", "f3"], ["a6", "a5"],
    ["f1", "e2"], ["b7", "b6"],
  ]) {
    state = play(state, from, to);
  }
  assert.ok(legalMoves(state).some((move) => move.from === 60 && move.to === 62 && move.castle));
  state = play(state, "e1", "g1");
  assert.equal(state.board[62], "K");
  assert.equal(state.board[61], "R");
});

test("a pinned piece cannot move and expose its king to check", () => {
  const board = Array(64).fill(".");
  board[4] = "r";
  board[52] = "R";
  board[60] = "K";
  board[0] = "k";
  const state = { ...newGame(), board, turn: "w", castling: "" };
  assert.equal(legalMoves(state).some((move) => move.from === 52 && move.to === 53), false);
});

test("castling through an attacked square is illegal", () => {
  const board = Array(64).fill(".");
  board[0] = "k";
  board[5] = "r";
  board[60] = "K";
  board[63] = "R";
  const state = { ...newGame(), board, castling: "K" };
  assert.equal(legalMoves(state).some((move) => move.castle), false);
});

test("en passant captures the just-advanced pawn", () => {
  let state = newGame();
  for (const [from, to] of [
    ["e2", "e4"], ["a7", "a6"], ["e4", "e5"], ["d7", "d5"],
  ]) {
    state = play(state, from, to);
  }
  const capture = legalMoves(state).find((move) => move.from === 28 && move.to === 19);
  assert.ok(capture?.enPassant);
  state = applyMove(state, capture);
  assert.equal(state.board[19], "P");
  assert.equal(state.board[27], ".");
});

test("a pawn can promote to any standard piece", () => {
  const board = Array(64).fill(".");
  board[63] = "K";
  board[7] = "k";
  board[8] = "P";
  const state = { ...newGame(), board, castling: "", enPassant: -1 };
  const promotions = legalMoves(state).filter((move) => move.from === 8 && move.to === 0);
  assert.deepEqual(promotions.map((move) => move.promotion), ["Q", "R", "B", "N"]);
});

test("checkmate is recognized as a win rather than a draw", () => {
  let state = newGame();
  for (const [from, to] of [
    ["f2", "f3"], ["e7", "e5"], ["g2", "g4"], ["d8", "h4"],
  ]) {
    state = play(state, from, to);
  }
  assert.deepEqual(gameResult(state), { winner: "b", reason: "checkmate" });
});
