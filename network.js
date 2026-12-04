const INPUT_SIZE = 64 * 12;
const HIDDEN_SIZE = 24;
const PIECES = "PNBRQKpnbrqk";

function randomWeight(scale) {
  return (Math.random() * 2 - 1) * scale;
}

export function encodePosition(state) {
  const input = new Float32Array(INPUT_SIZE);
  for (let square = 0; square < 64; square++) {
    const piece = state.board[square];
    if (piece !== ".") {
      const pieceIndex = PIECES.indexOf(piece);
      if (pieceIndex >= 0) input[pieceIndex * 64 + square] = 1;
    }
  }
  return input;
}

export function createNetwork() {
  return {
    w1: Float32Array.from(
      { length: INPUT_SIZE * HIDDEN_SIZE },
      () => randomWeight(Math.sqrt(2 / INPUT_SIZE)),
    ),
    b1: new Float32Array(HIDDEN_SIZE),
    w2: Float32Array.from(
      { length: HIDDEN_SIZE },
      () => randomWeight(Math.sqrt(1 / HIDDEN_SIZE)),
    ),
    b2: 0,
    games: 0,
  };
}

export function evaluate(network, state) {
  const hidden = new Float32Array(HIDDEN_SIZE);
  for (let h = 0; h < HIDDEN_SIZE; h++) {
    let activation = network.b1[h];
    const offset = h * INPUT_SIZE;
    for (let square = 0; square < 64; square++) {
      const pieceIndex = PIECES.indexOf(state.board[square]);
      if (pieceIndex >= 0) activation += network.w1[offset + pieceIndex * 64 + square];
    }
    hidden[h] = Math.tanh(activation);
  }
  let value = 0;
  for (let h = 0; h < HIDDEN_SIZE; h++) {
    value += network.w2[h] * hidden[h];
  }
  return Math.tanh(value + network.b2);
}

export function train(network, examples, epochs = 2, learningRate = 0.008) {
  if (examples.length === 0) return;
  const hidden = new Float32Array(HIDDEN_SIZE);
  for (let epoch = 0; epoch < epochs; epoch++) {
    for (const { input, target } of examples) {
      const active = [];
      for (let i = 0; i < INPUT_SIZE; i++) {
        if (input[i] !== 0) active.push(i);
      }
      let output = network.b2;
      for (let h = 0; h < HIDDEN_SIZE; h++) {
        let activation = network.b1[h];
        const offset = h * INPUT_SIZE;
        for (const i of active) activation += network.w1[offset + i] * input[i];
        hidden[h] = Math.tanh(activation);
        output += network.w2[h] * hidden[h];
      }
      const prediction = Math.tanh(output);
      const outputDelta = (prediction - target) * (1 - prediction * prediction);
      for (let h = 0; h < HIDDEN_SIZE; h++) {
        const outputWeight = network.w2[h];
        const hiddenDelta =
          outputDelta *
          outputWeight *
          (1 - hidden[h] * hidden[h]);
        const offset = h * INPUT_SIZE;
        for (const i of active) network.w1[offset + i] -= learningRate * hiddenDelta * input[i];
        network.w2[h] -= learningRate * outputDelta * hidden[h];
        network.b1[h] -= learningRate * hiddenDelta;
      }
      network.b2 -= learningRate * outputDelta;
    }
  }
}

export function serializeNetwork(network) {
  return {
    w1: Array.from(network.w1),
    b1: Array.from(network.b1),
    w2: Array.from(network.w2),
    b2: network.b2,
    games: network.games,
  };
}

export function restoreNetwork(saved) {
  if (
    !saved ||
    saved.w1?.length !== INPUT_SIZE * HIDDEN_SIZE ||
    saved.b1?.length !== HIDDEN_SIZE ||
    saved.w2?.length !== HIDDEN_SIZE
  ) {
    return createNetwork();
  }
  return {
    w1: Float32Array.from(saved.w1),
    b1: Float32Array.from(saved.b1),
    w2: Float32Array.from(saved.w2),
    b2: Number(saved.b2) || 0,
    games: Number(saved.games) || 0,
  };
}
