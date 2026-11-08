/**
 * Runs the AirPlay bridge (desktop/airplay/airplay_bridge.py) and connects it
 * to the renderer over IPC. The bridge finds AirPlay speakers (HomePod,
 * Apple TV) and streams the current station to the chosen one.
 *
 * One-time setup on this Mac: `npm run airplay:setup`.
 */
const { app, ipcMain, BrowserWindow } = require("electron");
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const readline = require("readline");

/** @type {import('child_process').ChildProcessWithoutNullStreams | null} */
let child = null;
/** Last speaker list, so a reloaded page gets it straight away. */
let lastDevices = [];

function pythonPath() {
  if (process.platform !== "darwin") return null;
  const p = path.join(
    app.getPath("appData"),
    "Radio Project",
    "airplay-venv",
    "bin",
    "python"
  );
  return fs.existsSync(p) ? p : null;
}

function bridgeScript() {
  // Packaged builds unpack desktop/airplay/ next to app.asar (see asarUnpack).
  return path
    .join(__dirname, "airplay", "airplay_bridge.py")
    .replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);
}

function broadcast(msg) {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send("airplay:event", msg);
  }
}

function ensureChild() {
  if (child && child.exitCode === null) return child;
  const python = pythonPath();
  if (!python) return null;
  child = spawn(python, ["-u", bridgeScript()], {
    stdio: ["pipe", "pipe", "pipe"],
    env: {
      ...process.env,
      // Finder-launched apps don't get Homebrew on PATH.
      PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH || ""}`,
    },
  });
  readline.createInterface({ input: child.stdout }).on("line", (line) => {
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    if (msg.event === "devices" && Array.isArray(msg.devices)) {
      lastDevices = msg.devices;
    }
    broadcast(msg);
  });
  child.stderr.on("data", (d) => console.warn(String(d).trim()));
  child.on("exit", () => {
    child = null;
    broadcast({ event: "exited" });
  });
  return child;
}

function send(cmd) {
  const c = ensureChild();
  if (!c) return false;
  c.stdin.write(JSON.stringify(cmd) + "\n");
  return true;
}

function registerAirPlayIpc() {
  ipcMain.handle("airplay:available", () => pythonPath() !== null);
  ipcMain.handle("airplay:devices", () => {
    // Starting the bridge kicks off discovery; devices arrive as events.
    if (!child) ensureChild();
    return lastDevices;
  });
  ipcMain.handle("airplay:scan", () => send({ cmd: "scan" }));
  ipcMain.handle("airplay:play", (_e, opts) =>
    send({
      cmd: "play",
      id: String(opts?.id ?? ""),
      url: String(opts?.url ?? ""),
      title: String(opts?.title ?? ""),
      volume: Number(opts?.volume) || 0,
    })
  );
  ipcMain.handle("airplay:stop", () => (child ? send({ cmd: "stop" }) : true));
  ipcMain.handle("airplay:volume", (_e, value) =>
    child ? send({ cmd: "volume", value: Number(value) || 0 }) : true
  );
}

function stopAirPlayBridge() {
  if (child && child.exitCode === null) {
    try {
      child.stdin.end();
    } catch {
      /* ignore */
    }
    child.kill();
  }
  child = null;
}

module.exports = { registerAirPlayIpc, stopAirPlayBridge };
