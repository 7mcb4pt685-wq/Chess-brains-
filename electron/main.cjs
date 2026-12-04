const { app, BrowserWindow, protocol } = require("electron");
const { readFile } = require("node:fs/promises");
const path = require("node:path");

protocol.registerSchemesAsPrivileged([
  {
    scheme: "chessbrains",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

const assets = new Map([
  ["/index.html", "text/html; charset=utf-8"],
  ["/styles.css", "text/css; charset=utf-8"],
  ["/app.js", "text/javascript; charset=utf-8"],
  ["/chess.js", "text/javascript; charset=utf-8"],
  ["/network.js", "text/javascript; charset=utf-8"],
  ["/engine.js", "text/javascript; charset=utf-8"],
  ["/engine-worker.js", "text/javascript; charset=utf-8"],
  ["/learning.js", "text/javascript; charset=utf-8"],
  ["/stats.js", "text/javascript; charset=utf-8"],
]);

async function serveAppAsset(request) {
  const url = new URL(request.url);
  const contentType = assets.get(url.pathname);
  if (request.method !== "GET" || url.host !== "app" || !contentType) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const filePath = path.join(app.getAppPath(), url.pathname.slice(1));
    const body = await readFile(filePath);
    return new Response(body, {
      headers: {
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error(`Could not load application asset ${url.pathname}:`, error);
    return new Response("Application asset could not be loaded", { status: 500 });
  }
}

async function createWindow() {
  protocol.handle("chessbrains", serveAppAsset);
  const window = new BrowserWindow({
    width: 1180,
    height: 900,
    minWidth: 360,
    minHeight: 620,
    backgroundColor: "#101714",
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith("chessbrains://app/")) event.preventDefault();
  });

  await window.loadURL("chessbrains://app/index.html");
}

app.whenReady().then(createWindow).catch((error) => {
  console.error("Could not start Chess Brains:", error);
  app.quit();
});

app.on("window-all-closed", () => {
  app.quit();
});
