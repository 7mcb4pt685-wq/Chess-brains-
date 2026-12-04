export function gameExamples(samples, winner, discount = 0.995) {
  const outcome = winner === "w" ? 1 : winner === "b" ? -1 : 0;
  const lastIndex = samples.length - 1;
  return samples.map((sample, index) => ({
    board: sample.board,
    target: outcome * discount ** (lastIndex - index),
  }));
}
