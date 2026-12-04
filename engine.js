import { applyMove, gameResult, legalMoves } from "./chess.js";
import { evaluate } from "./network.js";

export function chooseMove(network, position, options = {}) {
  const nodeBudget = options.nodeBudget ?? 1900;
  const timeMs = options.timeMs ?? 1200;
  const exploration = options.exploration ?? 0;
  const rootMoves = legalMoves(position);
  if (rootMoves.length < 2) return { move: rootMoves[0] || null, nodes: 0, depth: 0 };

  const sign = position.turn === "w" ? 1 : -1;
  const deadline = Date.now() + timeMs;
  let bestMove = rootMoves[0];
  let nodes = 0;
  let interrupted = false;
  let completedDepth = 0;
  let rankedMoves = rootMoves.map((move) => ({
    move,
    score: sign * evaluate(network, applyMove(position, move)),
  }));
  rankedMoves.sort((a, b) => b.score - a.score);

  function search(current, depth, alpha, beta) {
    if (
      nodes >= nodeBudget ||
      ((nodes & 63) === 0 && Date.now() >= deadline)
    ) {
      interrupted = true;
      return (current.turn === "w" ? 1 : -1) * evaluate(network, current);
    }
    nodes++;
    const moves = legalMoves(current);
    const result = gameResult(current, moves);
    if (result) {
      return result.winner === null ? 0 : result.winner === current.turn ? 1 : -1;
    }
    if (depth === 0) {
      return (current.turn === "w" ? 1 : -1) * evaluate(network, current);
    }

    const turnSign = current.turn === "w" ? 1 : -1;
    const ordered = moves
      .map((move) => ({
        move,
        score: turnSign * evaluate(network, applyMove(current, move)),
      }))
      .sort((a, b) => b.score - a.score);
    let value = -Infinity;
    for (const { move } of ordered) {
      const score = -search(applyMove(current, move), depth - 1, -beta, -alpha);
      value = Math.max(value, score);
      alpha = Math.max(alpha, score);
      if (alpha >= beta || interrupted) break;
    }
    return value;
  }

  for (let depth = 1; depth <= 8; depth++) {
    let iterationBest = bestMove;
    let bestScore = -Infinity;
    let alpha = -Infinity;
    const iterationRanks = [];
    for (const { move } of rankedMoves) {
      const score = -search(applyMove(position, move), depth - 1, -Infinity, -alpha);
      iterationRanks.push({ move, score });
      if (score > bestScore) {
        bestScore = score;
        iterationBest = move;
      }
      alpha = Math.max(alpha, score);
      if (interrupted) break;
    }
    if (interrupted) break;
    bestMove = iterationBest;
    completedDepth = depth;
    rankedMoves = iterationRanks.sort((a, b) => b.score - a.score);
    if (Date.now() >= deadline || nodes >= nodeBudget) break;
  }

  if (exploration > 0 && Math.random() < exploration) {
    const choices = rankedMoves.slice(0, Math.min(3, rankedMoves.length));
    bestMove = choices[Math.floor(Math.random() * choices.length)].move;
  }
  return { move: bestMove, nodes, depth: completedDepth };
}
