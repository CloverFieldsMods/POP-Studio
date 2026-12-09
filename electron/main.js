const { app, BrowserWindow, shell, dialog } = require("electron");
const path = require("path"), fs = require("fs"), http = require("http");

async function start() {
  const cfg = path.join(app.getPath("userData"), "keys.json");
  if (!fs.existsSync(cfg)) {
    fs.writeFileSync(cfg, JSON.stringify({ ANTHROPIC_API_KEY: "", ELEVENLABS_API_KEY: "", VOICE_ALEX: "", VOICE_SAM: "" }, null, 2));
    await dialog.showMessageBox({ message: "First run: paste your keys into the file that opens next, save it, then start POP Studio again." });
    await shell.openPath(cfg);
    return app.quit();
  }
  Object.assign(process.env, JSON.parse(fs.readFileSync(cfg, "utf8")), { NODE_ENV: "production" });
  const next = require("next");
  const nx = next({ dev: false, dir: app.getAppPath() });
  await nx.prepare();
  const handle = nx.getRequestHandler();
  const server = http.createServer((q, s) => handle(q, s));
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const win = new BrowserWindow({ width: 1200, height: 820, backgroundColor: "#130F18", autoHideMenuBar: true });
  win.loadURL(`http://127.0.0.1:${server.address().port}`);
}
app.whenReady().then(start);
app.on("window-all-closed", () => app.quit());
