// Desktop shell: serves the packaged local diary files over a loopback address.
// Never load a website here: the app must open without internet.
const { app, BrowserWindow, dialog, net, session, shell } = require("electron");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { Readable, pipeline } = require("node:stream");
const { pathToFileURL } = require("node:url");

// Saved diaries and sessions belong to this address: keep the name stable across versions.
const PORT = 20000 + ([...app.getName()].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 0) % 12000);
const HOST = `127.0.0.1:${PORT}`;
const ROOT = path.join(__dirname, "app");

async function fileResponse(file, range) {
  const { size } = fs.statSync(file);
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(range ?? "") ?? [];
  const start = from ? Number(from) : Math.max(size - Number(to || size), 0);
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
  const partial = Boolean(from || to) && start <= end;
  const response = await net.fetch(pathToFileURL(file).href, partial ? { headers: { range: `bytes=${start}-${end}` } } : undefined);
  const type = response.headers.get("content-type") ?? "application/octet-stream";
  const headers = { "content-type": type, "accept-ranges": "bytes", "content-length": String(partial ? end - start + 1 : size) };
  if (partial) headers["content-range"] = `bytes ${start}-${end}/${size}`;
  return new Response(response.body, { status: partial ? 206 : 200, headers });
}

function resolveFile(pathname) {
  const file = path.join(ROOT, decodeURIComponent(pathname));
  if (file.startsWith(ROOT + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) return file;
  return pathname === "/" ? path.join(ROOT, "index.html") : null;
}

const server = http.createServer(async (req, res) => {
  const site = req.headers["sec-fetch-site"];
  const navigation = req.method === "GET" && req.headers["sec-fetch-mode"] === "navigate" && req.headers["sec-fetch-dest"] === "document";
  if (req.headers.host !== HOST || (site && site !== "same-origin" && site !== "none" && !navigation)) return res.writeHead(403).end();
  try {
    const file = resolveFile(new URL(req.url, `http://${HOST}`).pathname);
    if (!file) return res.writeHead(404).end();
    const response = await fileResponse(file, req.headers.range);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) pipeline(Readable.fromWeb(response.body), res, () => {});
    else res.end();
  } catch (error) {
    console.error(error);
    res.writeHead(500).end();
  }
});

function createWindow() {
  // Only the diary itself may use the microphone; everything else is refused.
  const own = `http://${HOST}`;
  const allowed = (origin, permission) => origin === own && ["media", "clipboard-sanitized-write"].includes(permission);
  const originOf = (url) => URL.parse(url ?? "")?.origin;
  session.defaultSession.setPermissionRequestHandler((contents, permission, done) => done(allowed(originOf(contents.getURL()), permission)));
  session.defaultSession.setPermissionCheckHandler((_contents, permission, origin) => allowed(originOf(origin), permission));
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    autoHideMenuBar: true,
    backgroundColor: "#5a0f1c",
    icon: path.join(ROOT, "legacy", "icon.png"),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.loadURL(`${own}/`);
}

app.on("web-contents-created", (_event, contents) => {
  const own = `http://${HOST}/`;
  contents.setWindowOpenHandler(({ url }) => {
    if (url === "about:blank" || url.startsWith(own) || url.startsWith(`blob:${own}`)) return { action: "allow" };
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  contents.on("will-navigate", (event, url) => {
    if (url.startsWith(own)) return;
    event.preventDefault();
    if (/^https?:/.test(url)) shell.openExternal(url);
  });
});

if (!app.requestSingleInstanceLock()) app.exit(0);
app.on("second-instance", () => {
  const [win] = BrowserWindow.getAllWindows();
  if (win?.isMinimized()) win.restore();
  win?.focus();
});
app.on("window-all-closed", () => app.quit());
app.whenReady().then(() => {
  server.once("error", (error) => {
    dialog.showErrorBox(app.getName(), `Não foi possível iniciar: a porta ${PORT} está ocupada (${error.code}).`);
    app.quit();
  });
  server.listen(PORT, "127.0.0.1", createWindow);
});
