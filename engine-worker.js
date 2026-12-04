import { chooseMove } from "./engine.js";
import { restoreNetwork } from "./network.js";

const networks = [];

self.addEventListener("message", (event) => {
  const message = event.data;
  if (message?.type === "set-network") {
    networks[message.index] = restoreNetwork(message.network);
    return;
  }
  if (message?.type !== "search") return;

  try {
    const network = networks[message.networkIndex];
    if (!network) throw new Error("The requested brain is not ready.");
    const result = chooseMove(network, message.position, message.options);
    self.postMessage({ type: "move", id: message.id, ...result });
  } catch (error) {
    self.postMessage({
      type: "error",
      id: message.id,
      message: error instanceof Error ? error.message : "The brain could not choose a move.",
    });
  }
});
