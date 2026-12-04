export const START_POSITION = [
  "rnbqkbnr",
  "pppppppp",
  "........",
  "........",
  "........",
  "........",
  "PPPPPPPP",
  "RNBQKBNR",
].join("");

export function newGame() {
  return {
    board: [...START_POSITION],
    turn: "w",
    castling: "KQkq",
    enPassant: -1,
    halfmove: 0,
    fullmove: 1,
  };
}

export const opposite = (side) => (side === "w" ? "b" : "w");
export const colorOf = (piece) =>
  piece === "." ? null : piece === piece.toUpperCase() ? "w" : "b";

function inside(row, col) {
  return row >= 0 && row < 8 && col >= 0 && col < 8;
}

function square(row, col) {
  return row * 8 + col;
}

function findKing(state, side) {
  return state.board.indexOf(side === "w" ? "K" : "k");
}

export function isSquareAttacked(state, target, bySide) {
  const row = Math.floor(target / 8);
  const col = target % 8;
  const pawnRow = row + (bySide === "w" ? 1 : -1);
  const pawn = bySide === "w" ? "P" : "p";
  for (const pawnCol of [col - 1, col + 1]) {
    if (inside(pawnRow, pawnCol) && state.board[square(pawnRow, pawnCol)] === pawn) {
      return true;
    }
  }

  const knight = bySide === "w" ? "N" : "n";
  for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
    const r = row + dr;
    const c = col + dc;
    if (inside(r, c) && state.board[square(r, c)] === knight) return true;
  }

  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    let r = row + dr;
    let c = col + dc;
    let distance = 1;
    while (inside(r, c)) {
      const piece = state.board[square(r, c)];
      if (piece !== ".") {
        if (colorOf(piece) === bySide) {
          const type = piece.toLowerCase();
          if (
            type === "q" ||
            (distance === 1 && type === "k") ||
            (distance >= 1 && (dr === 0 || dc === 0) && type === "r") ||
            (distance >= 1 && dr !== 0 && dc !== 0 && type === "b")
          ) {
            return true;
          }
        }
        break;
      }
      r += dr;
      c += dc;
      distance++;
    }
  }
  return false;
}

export function isInCheck(state, side = state.turn) {
  const king = findKing(state, side);
  return king < 0 || isSquareAttacked(state, king, opposite(side));
}

function pushMove(moves, from, to, promotion = null, enPassant = false, castle = false) {
  moves.push({ from, to, promotion, enPassant, castle });
}

function pseudoMoves(state) {
  const moves = [];
  const { board, turn } = state;
  const forward = turn === "w" ? -1 : 1;
  const homeRow = turn === "w" ? 7 : 0;
  const pawnRow = turn === "w" ? 6 : 1;
  const enemy = opposite(turn);
  const ownPieces = turn === "w" ? /[A-Z]/ : /[a-z]/;
  const promotions = turn === "w" ? ["Q", "R", "B", "N"] : ["q", "r", "b", "n"];

  for (let from = 0; from < 64; from++) {
    const piece = board[from];
    if (piece === "." || colorOf(piece) !== turn) continue;
    const row = Math.floor(from / 8);
    const col = from % 8;
    const type = piece.toLowerCase();

    if (type === "p") {
      const nextRow = row + forward;
      if (inside(nextRow, col) && board[square(nextRow, col)] === ".") {
        const to = square(nextRow, col);
        if (nextRow === 0 || nextRow === 7) {
          for (const promotion of promotions) pushMove(moves, from, to, promotion);
        } else {
          pushMove(moves, from, to);
          const doubleRow = row + 2 * forward;
          if (row === pawnRow && board[square(doubleRow, col)] === ".") {
            pushMove(moves, from, square(doubleRow, col));
          }
        }
      }
      for (const dc of [-1, 1]) {
        const captureCol = col + dc;
        if (!inside(nextRow, captureCol)) continue;
        const to = square(nextRow, captureCol);
        if (board[to] !== "." && colorOf(board[to]) === enemy) {
          if (nextRow === 0 || nextRow === 7) {
            for (const promotion of promotions) pushMove(moves, from, to, promotion);
          } else {
            pushMove(moves, from, to);
          }
        } else if (to === state.enPassant) {
          pushMove(moves, from, to, null, true);
        }
      }
      continue;
    }

    if (type === "n" || type === "k") {
      const offsets =
        type === "n"
          ? [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]
          : [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
      for (const [dr, dc] of offsets) {
        const r = row + dr;
        const c = col + dc;
        if (inside(r, c) && !ownPieces.test(board[square(r, c)])) {
          pushMove(moves, from, square(r, c));
        }
      }
      if (type === "k" && row === homeRow && col === 4 && !isInCheck(state, turn)) {
        const kingSide = turn === "w" ? "K" : "k";
        const queenSide = turn === "w" ? "Q" : "q";
        if (
          state.castling.includes(kingSide) &&
          board[square(homeRow, 5)] === "." &&
          board[square(homeRow, 6)] === "." &&
          board[square(homeRow, 7)] === (turn === "w" ? "R" : "r") &&
          !isSquareAttacked(state, square(homeRow, 5), enemy) &&
          !isSquareAttacked(state, square(homeRow, 6), enemy)
        ) {
          pushMove(moves, from, square(homeRow, 6), null, false, true);
        }
        if (
          state.castling.includes(queenSide) &&
          board[square(homeRow, 1)] === "." &&
          board[square(homeRow, 2)] === "." &&
          board[square(homeRow, 3)] === "." &&
          board[square(homeRow, 0)] === (turn === "w" ? "R" : "r") &&
          !isSquareAttacked(state, square(homeRow, 3), enemy) &&
          !isSquareAttacked(state, square(homeRow, 2), enemy)
        ) {
          pushMove(moves, from, square(homeRow, 2), null, false, true);
        }
      }
      continue;
    }

    const directions =
      type === "b"
        ? [[-1, -1], [-1, 1], [1, -1], [1, 1]]
        : type === "r"
          ? [[-1, 0], [1, 0], [0, -1], [0, 1]]
          : [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
    for (const [dr, dc] of directions) {
      let r = row + dr;
      let c = col + dc;
      while (inside(r, c)) {
        const to = square(r, c);
        if (ownPieces.test(board[to])) break;
        pushMove(moves, from, to);
        if (board[to] !== ".") break;
        r += dr;
        c += dc;
      }
    }
  }
  return moves;
}

export function applyMove(state, move) {
  const next = {
    ...state,
    board: [...state.board],
    turn: opposite(state.turn),
    halfmove: state.halfmove + 1,
    fullmove: state.fullmove + (state.turn === "b" ? 1 : 0),
    enPassant: -1,
  };
  const piece = state.board[move.from];
  const captured = move.enPassant
    ? state.board[move.to + (state.turn === "w" ? 8 : -8)]
    : state.board[move.to];
  next.board[move.from] = ".";
  if (move.enPassant) next.board[move.to + (state.turn === "w" ? 8 : -8)] = ".";
  next.board[move.to] = move.promotion || piece;
  if (move.castle) {
    const row = Math.floor(move.from / 8);
    if (move.to % 8 === 6) {
      next.board[square(row, 5)] = next.board[square(row, 7)];
      next.board[square(row, 7)] = ".";
    } else {
      next.board[square(row, 3)] = next.board[square(row, 0)];
      next.board[square(row, 0)] = ".";
    }
  }

  let rights = state.castling;
  if (piece === "K") rights = rights.replace(/[KQ]/g, "");
  if (piece === "k") rights = rights.replace(/[kq]/g, "");
  const rookRights = new Map([
    [0, "q"], [7, "k"], [56, "Q"], [63, "K"],
  ]);
  if (piece.toLowerCase() === "r") rights = rights.replace(rookRights.get(move.from) || /$^/, "");
  if (captured?.toLowerCase() === "r") rights = rights.replace(rookRights.get(move.to) || /$^/, "");
  next.castling = rights;

  if (piece.toLowerCase() === "p" || captured !== ".") next.halfmove = 0;
  if (piece.toLowerCase() === "p" && Math.abs(move.to - move.from) === 16) {
    next.enPassant = (move.from + move.to) / 2;
  }
  return next;
}

export function legalMoves(state) {
  return pseudoMoves(state).filter((move) => {
    const next = applyMove(state, move);
    return !isInCheck(next, state.turn);
  });
}

export function gameResult(state, moves = legalMoves(state)) {
  if (moves.length === 0) {
    if (isInCheck(state, state.turn)) {
      return { winner: opposite(state.turn), reason: "checkmate" };
    }
    return { winner: null, reason: "stalemate" };
  }
  if (state.halfmove >= 100) return { winner: null, reason: "50-move rule" };
  const nonKings = state.board.filter((piece) => piece !== "." && piece.toLowerCase() !== "k");
  if (nonKings.length === 0) return { winner: null, reason: "insufficient material" };
  if (
    nonKings.length === 1 &&
    ["b", "n"].includes(nonKings[0].toLowerCase())
  ) {
    return { winner: null, reason: "insufficient material" };
  }
  return null;
}

export function moveLabel(move) {
  const file = (index) => String.fromCharCode(97 + (index % 8));
  const rank = (index) => String(8 - Math.floor(index / 8));
  return `${file(move.from)}${rank(move.from)}${file(move.to)}${rank(move.to)}${move.promotion ? `=${move.promotion.toUpperCase()}` : ""}`;
}

export function positionKey(state) {
  return `${state.board.join("")} ${state.turn} ${state.castling || "-"} ${state.enPassant}`;
}
