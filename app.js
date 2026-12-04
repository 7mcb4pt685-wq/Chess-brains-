import {
  applyMove,
  colorOf,
  gameResult,
  isInCheck,
  legalMoves,
  moveLabel,
  newGame,
  positionKey,
} from "./chess.js";
import {
  createNetwork,
  encodePosition,
  restoreNetwork,
  serializeNetwork,
  train,
} from "./network.js";
import { gameExamples } from "./learning.js";
import { emptyStats, recordGame, restoreStats } from "./stats.js";

const icons = {
  K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘", P: "♙",
  k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟",
};
const speedSettings = [
  { label: "Careful", delay: 1200, nodes: 450, timeMs: 350 },
  { label: "Steady", delay: 800, nodes: 1200, timeMs: 650 },
  { label: "Balanced", delay: 500, nodes: 3000, timeMs: 1100 },
  { label: "Quick", delay: 180, nodes: 6500, timeMs: 1800 },
  { label: "Full max", delay: 0, nodes: 14000, timeMs: 3000 },
];
const speedNames = ["1 · Careful", "2 · Steady", "3 · Balanced", "4 · Quick", "5 · Full max"];
const savedStateKey = "chess-brains-local-v1";
const replayLimit = 2048;
const replayBatchSize = 96;

let networks = [createNetwork(), createNetwork()];
let completedGames = 0;
let replayBuffer = [];
let stats = emptyStats();
let storageNotice = "";
let engineNotice = "";
try {
  const saved = JSON.parse(localStorage.getItem(savedStateKey) || "null");
  if (saved) {
    networks = (saved.brains || []).slice(0, 2).map(restoreNetwork);
    while (networks.length < 2) networks.push(createNetwork());
    completedGames = Number(saved.completedGames) || 0;
    stats = restoreStats(saved.stats);
    replayBuffer = Array.isArray(saved.replay)
      ? saved.replay
          .filter(
            (sample) =>
              typeof sample.board === "string" &&
              sample.board.length === 64 &&
              /^[.PNBRQKpnbrqk]{64}$/.test(sample.board) &&
              Number.isFinite(sample.target) &&
              Math.abs(sample.target) <= 1,
          )
          .slice(-replayLimit)
      : [];
  }
} catch {
  storageNotice = "Saved data could not be read. New brains are ready.";
}

let state = newGame();
let mode = "human";
let humanColor = "w";
let speed = 4;
let selectedSquare = -1;
let selectedMoves = [];
let lastMove = null;
let history = [];
let trainingSamples = [];
let positionCounts = new Map();
let matchRunning = false;
let turnToken = 0;
let thinking = false;
let engineWorker = null;
let activeRequest = null;
let requestId = 0;

const boardElement = document.querySelector("#board");
const gameStatus = document.querySelector("#game-status");
const statusIndicator = document.querySelector("#status-indicator");
const turnBadge = document.querySelector("#turn-badge");
const moveList = document.querySelector("#move-list");
const startButton = document.querySelector("#start-button");
const startLabel = document.querySelector("#start-label");
const humanOptions = document.querySelector("#human-options");

function saveBrains() {
  try {
    localStorage.setItem(
      savedStateKey,
      JSON.stringify({
        brains: networks.map(serializeNetwork),
        completedGames,
        replay: replayBuffer,
        stats,
      }),
    );
    storageNotice = "";
  } catch {
    storageNotice = "Could not save learning data in this browser.";
  }
  updateBrainCards();
}

function updateBrainCards() {
  document.querySelector("#games-played").textContent = String(completedGames);
  document.querySelector("#brain-one-games").textContent = `${networks[0].games} games`;
  document.querySelector("#brain-two-games").textContent = `${networks[1].games} games`;
  document.querySelector("#storage-status").textContent = engineNotice || storageNotice;
  renderStats();
}

function renderStats() {
  document.querySelector("#stats-games").textContent = String(stats.totalGames);
  document.querySelector("#stats-selfplay").textContent = String(stats.selfPlayGames);
  document.querySelector("#stats-human").textContent = String(stats.humanGames);
  document.querySelector("#stats-draws").textContent = String(stats.draws);
  for (let index = 0; index < stats.brains.length; index++) {
    const record = stats.brains[index];
    const games = record.wins + record.draws + record.losses;
    const label = index === 0 ? "one" : "two";
    document.querySelector(`#brain-${label}-record`).textContent =
      `W ${record.wins} · D ${record.draws} · L ${record.losses}`;
    document.querySelector(`#brain-${label}-rate`).textContent =
      `${games === 0 ? 0 : Math.round((record.wins / games) * 100)}% wins`;
  }
}

function syncNetworkToWorker(index) {
  if (!engineWorker) return;
  const network = networks[index];
  engineWorker.postMessage({
    type: "set-network",
    index,
    network: {
      w1: network.w1.slice(),
      b1: network.b1.slice(),
      w2: network.w2.slice(),
      b2: network.b2,
      games: network.games,
    },
  });
}

function createEngineWorker() {
  if (typeof Worker === "undefined") {
    engineNotice = "This browser does not support background chess thinking.";
    return;
  }
  try {
    const worker = new Worker(new URL("./engine-worker.js", import.meta.url), { type: "module" });
    engineWorker = worker;
    worker.addEventListener("message", handleEngineMessage);
    worker.addEventListener("error", () => handleEngineError(worker));
    syncNetworkToWorker(0);
    syncNetworkToWorker(1);
    engineNotice = "";
  } catch {
    engineWorker = null;
    engineNotice = "Could not start the chess worker. Try serving the app from localhost.";
  }
}

function handleEngineMessage(event) {
  const message = event.data;
  if (!activeRequest || message.id !== activeRequest.id) return;
  const request = activeRequest;
  activeRequest = null;
  if (message.type === "error") {
    thinking = false;
    engineNotice = message.message || "The brain could not choose a move.";
    renderBoard();
    return;
  }
  if (message.type !== "move" || request.token !== turnToken || !thinking) return;
  engineNotice = "";
  thinking = false;
  const move = legalMoves(state).find(
    (candidate) =>
      candidate.from === message.move?.from &&
      candidate.to === message.move?.to &&
      candidate.promotion === message.move?.promotion,
  );
  if (!move) {
    engineNotice = "The chess worker returned an illegal move.";
    renderBoard();
    return;
  }
  makeMove(move);
}

function handleEngineError(worker) {
  if (worker !== engineWorker) return;
  worker.terminate();
  engineWorker = null;
  activeRequest = null;
  thinking = false;
  engineNotice = "Chess thinking stopped unexpectedly. Start a new game to retry.";
  renderBoard();
}

function cancelEngineSearch() {
  if (!activeRequest) return;
  activeRequest = null;
  engineWorker?.terminate();
  engineWorker = null;
  createEngineWorker();
}

function addTrainingSamples(winner) {
  replayBuffer.push(...gameExamples(trainingSamples, winner));
  if (replayBuffer.length > replayLimit) {
    replayBuffer.splice(0, replayBuffer.length - replayLimit);
  }
}

function trainFromReplay(network) {
  const count = Math.min(replayBatchSize, replayBuffer.length);
  const indices = new Set();
  while (indices.size < count) indices.add(Math.floor(Math.random() * replayBuffer.length));
  const examples = [...indices].map((index) => {
    const sample = replayBuffer[index];
    return {
      input: encodePosition({ board: [...sample.board] }),
      target: sample.target,
    };
  });
  train(network, examples, 4, 0.004);
}

function currentResult(moves = legalMoves(state)) {
  const result = gameResult(state, moves);
  if (result) return result;
  if ((positionCounts.get(positionKey(state)) || 0) >= 3) {
    return { winner: null, reason: "threefold repetition" };
  }
  return null;
}

function renderBoard() {
  const moves = legalMoves(state);
  const result = currentResult(moves);
  const checkedKing = isInCheck(state, state.turn)
    ? state.board.indexOf(state.turn === "w" ? "K" : "k")
    : -1;
  const humanCanMove =
    !result &&
    !thinking &&
    mode === "human" &&
    state.turn === humanColor;
  boardElement.replaceChildren();

  for (let index = 0; index < 64; index++) {
    const row = Math.floor(index / 8);
    const col = index % 8;
    const piece = state.board[index];
    const button = document.createElement("button");
    button.type = "button";
    button.className = `square ${(row + col) % 2 === 0 ? "light" : "dark"}`;
    button.setAttribute("role", "gridcell");
    button.setAttribute(
      "aria-label",
      `${String.fromCharCode(97 + col)}${8 - row}${piece === "." ? " empty" : ` ${colorOf(piece) === "w" ? "white" : "black"} ${piece.toLowerCase()}`}`,
    );
    button.disabled = !humanCanMove;
    if (index === selectedSquare) button.classList.add("selected");
    if (index === checkedKing) button.classList.add("in-check");
    if (lastMove && (index === lastMove.from || index === lastMove.to)) {
      button.classList.add("last-move");
    }

    const coordinate = document.createElement("span");
    coordinate.className = "coordinate";
    if (col === 0) {
      coordinate.textContent = String(8 - row);
      button.append(coordinate);
    }
    if (row === 7) {
      const file = document.createElement("span");
      file.className = "coordinate file-coordinate";
      file.textContent = String.fromCharCode(97 + col);
      button.append(file);
    }

    if (piece !== ".") {
      const glyph = document.createElement("span");
      glyph.className = `piece ${colorOf(piece) === "w" ? "white-piece" : "black-piece"}`;
      glyph.textContent = icons[piece];
      button.append(glyph);
    }
    if (selectedMoves.some((move) => move.to === index)) {
      const dot = document.createElement("span");
      dot.className = "legal-dot";
      button.append(dot);
    }
    button.addEventListener("click", () => handleSquareClick(index));
    boardElement.append(button);
  }

  if (result) {
    const winner = result.winner === "w" ? "White wins" : result.winner === "b" ? "Black wins" : "Draw";
    gameStatus.textContent = `${winner} · ${result.reason}`;
    statusIndicator.className = "status-indicator finished";
    turnBadge.textContent = "FINISHED";
  } else if (thinking) {
    gameStatus.textContent = `${state.turn === "w" ? "White" : "Black"} brain is thinking…`;
    statusIndicator.className = "status-indicator thinking";
    turnBadge.textContent = state.turn === "w" ? "WHITE" : "BLACK";
  } else {
    const check = isInCheck(state, state.turn) ? " · check" : "";
    gameStatus.textContent = `${state.turn === "w" ? "White" : "Black"} to move${check}`;
    statusIndicator.className = "status-indicator";
    turnBadge.textContent = state.turn === "w" ? "WHITE" : "BLACK";
  }
  renderHistory();
  updateBrainCards();
  updateStartButton();
}

function renderHistory() {
  moveList.replaceChildren();
  if (history.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-history";
    empty.textContent = "Your first move is waiting.";
    moveList.append(empty);
    return;
  }
  for (let index = 0; index < history.length; index += 2) {
    const item = document.createElement("li");
    const number = document.createElement("span");
    number.className = "move-number";
    number.textContent = `${Math.floor(index / 2) + 1}.`;
    item.append(number, document.createTextNode(history[index]));
    if (history[index + 1]) item.append(document.createTextNode(`    ${history[index + 1]}`));
    moveList.append(item);
  }
  moveList.scrollTop = moveList.scrollHeight;
}

function updateStartButton() {
  startLabel.textContent = mode === "selfplay"
    ? matchRunning ? "Pause self-play" : "Start self-play"
    : "New game";
}

function resetBoard() {
  cancelEngineSearch();
  turnToken++;
  thinking = false;
  state = newGame();
  selectedSquare = -1;
  selectedMoves = [];
  lastMove = null;
  history = [];
  positionCounts = new Map([[positionKey(state), 1]]);
  trainingSamples = [{ board: state.board.join("") }];
  renderBoard();
}

function handleSquareClick(index) {
  if (thinking || (mode === "human" && state.turn !== humanColor)) return;
  const chosenMove = selectedMoves.find((move) => move.to === index);
  if (chosenMove) {
    makeMove(chosenMove);
    return;
  }
  if (colorOf(state.board[index]) === state.turn) {
    selectedSquare = index;
    selectedMoves = legalMoves(state).filter((move) => move.from === index);
  } else {
    selectedSquare = -1;
    selectedMoves = [];
  }
  renderBoard();
}

function makeMove(move) {
  history.push(moveLabel(move));
  state = applyMove(state, move);
  lastMove = move;
  selectedSquare = -1;
  selectedMoves = [];
  trainingSamples.push({ board: state.board.join("") });
  const key = positionKey(state);
  positionCounts.set(key, (positionCounts.get(key) || 0) + 1);
  renderBoard();
  const result = currentResult();
  if (result) {
    finishGame(result);
  } else {
    scheduleBrainMove();
  }
}

function finishGame(result) {
  const selfPlay = mode === "selfplay";
  if (selfPlay || mode === "human") {
    stats = recordGame(stats, { mode, winner: result.winner, humanColor });
    addTrainingSamples(result.winner);
    if (selfPlay) {
      trainFromReplay(networks[0]);
      trainFromReplay(networks[1]);
      networks[0].games++;
      networks[1].games++;
    } else {
      const learner = humanColor === "w" ? 1 : 0;
      trainFromReplay(networks[learner]);
      networks[learner].games++;
    }
    completedGames++;
    saveBrains();
    syncNetworkToWorker(0);
    syncNetworkToWorker(1);
    renderBoard();
    if (selfPlay && matchRunning) {
      const token = turnToken;
      window.setTimeout(() => {
        if (matchRunning && turnToken === token) {
          resetBoard();
          scheduleBrainMove();
        }
      }, 450);
    }
  }
}

function scheduleBrainMove() {
  const result = currentResult();
  if (result) return;
  const isBrainTurn =
    (mode === "human" && state.turn !== humanColor) ||
    (mode === "selfplay" && matchRunning);
  if (!isBrainTurn || thinking) return;
  thinking = true;
  const token = turnToken;
  renderBoard();
  window.setTimeout(() => {
    if (token !== turnToken) return;
    const networkIndex =
      mode === "selfplay"
        ? state.turn === "w" ? 0 : 1
        : humanColor === "w" ? 1 : 0;
    if (!engineWorker) createEngineWorker();
    if (!engineWorker) {
      thinking = false;
      renderBoard();
      return;
    }
    const id = ++requestId;
    activeRequest = { id, token };
    const settings = speedSettings[speed];
    const exploration =
      mode === "selfplay"
        ? Math.max(0.02, 0.12 / Math.sqrt(1 + completedGames / 30))
        : 0;
    engineWorker.postMessage({
      type: "search",
      id,
      networkIndex,
      position: state,
      options: {
        nodeBudget: settings.nodes,
        timeMs: settings.timeMs,
        exploration,
      },
    });
  }, speedSettings[speed].delay);
}

function setMode(nextMode) {
  if (mode === nextMode) return;
  matchRunning = false;
  mode = nextMode;
  document.querySelector("#human-mode").classList.toggle("active", mode === "human");
  document.querySelector("#selfplay-mode").classList.toggle("active", mode === "selfplay");
  humanOptions.hidden = mode === "selfplay";
  resetBoard();
}

document.querySelector("#human-mode").addEventListener("click", () => setMode("human"));
document.querySelector("#selfplay-mode").addEventListener("click", () => setMode("selfplay"));
document.querySelectorAll(".color-button").forEach((button) => {
  button.addEventListener("click", () => {
    humanColor = button.dataset.color;
    document.querySelectorAll(".color-button").forEach((option) => {
      option.classList.toggle("active", option === button);
    });
    resetBoard();
    scheduleBrainMove();
  });
});
document.querySelectorAll(".speed-button").forEach((button) => {
  button.addEventListener("click", () => {
    speed = Number(button.dataset.speed);
    document.querySelectorAll(".speed-button").forEach((option) => {
      option.classList.toggle("active", option === button);
    });
    document.querySelector("#speed-description").textContent = speedNames[speed];
  });
});
startButton.addEventListener("click", () => {
  if (mode === "selfplay") {
    matchRunning = !matchRunning;
    if (matchRunning) {
      resetBoard();
      matchRunning = true;
      scheduleBrainMove();
    } else {
      cancelEngineSearch();
      turnToken++;
      thinking = false;
      renderBoard();
    }
    updateStartButton();
  } else {
    matchRunning = false;
    resetBoard();
    scheduleBrainMove();
  }
});
document.querySelector("#clear-button").addEventListener("click", () => {
  matchRunning = false;
  resetBoard();
});
document.querySelector("#reset-brains").addEventListener("click", () => {
  if (!window.confirm("Reset both brains? Learned weights, replay data, and stats will be erased.")) return;
  matchRunning = false;
  networks = [createNetwork(), createNetwork()];
  completedGames = 0;
  replayBuffer = [];
  stats = emptyStats();
  syncNetworkToWorker(0);
  syncNetworkToWorker(1);
  saveBrains();
  resetBoard();
});

document.querySelector("#speed-description").textContent = speedNames[speed];
createEngineWorker();
updateBrainCards();
resetBoard();
