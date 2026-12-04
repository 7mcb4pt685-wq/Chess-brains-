function count(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

export function emptyStats() {
  return {
    totalGames: 0,
    selfPlayGames: 0,
    humanGames: 0,
    draws: 0,
    brains: [
      { wins: 0, draws: 0, losses: 0 },
      { wins: 0, draws: 0, losses: 0 },
    ],
  };
}

export function restoreStats(saved) {
  const stats = emptyStats();
  if (!saved || typeof saved !== "object") return stats;
  stats.totalGames = count(saved.totalGames);
  stats.selfPlayGames = count(saved.selfPlayGames);
  stats.humanGames = count(saved.humanGames);
  stats.draws = count(saved.draws);
  if (Array.isArray(saved.brains)) {
    stats.brains = stats.brains.map((empty, index) => {
      const record = saved.brains[index];
      return record && typeof record === "object"
        ? {
            wins: count(record.wins),
            draws: count(record.draws),
            losses: count(record.losses),
          }
        : empty;
    });
  }
  return stats;
}

export function recordGame(previous, { mode, winner, humanColor }) {
  const stats = restoreStats(previous);
  stats.totalGames++;
  if (mode === "selfplay") {
    stats.selfPlayGames++;
  } else {
    stats.humanGames++;
  }
  if (winner === null) stats.draws++;

  const participants =
    mode === "selfplay"
      ? [{ index: 0, color: "w" }, { index: 1, color: "b" }]
      : [{
          index: humanColor === "w" ? 1 : 0,
          color: humanColor === "w" ? "b" : "w",
        }];
  for (const { index, color } of participants) {
    const record = stats.brains[index];
    if (winner === null) record.draws++;
    else if (winner === color) record.wins++;
    else record.losses++;
  }
  return stats;
}
