// Animation Studio desktop window. Starts the local server, shows the app, and stops the server on quit.
const {app, BrowserWindow, dialog, shell} = require('electron');
const {spawn, execFile} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const ICON = path.join(__dirname, 'icon.ico');
let server = null;
let win = null;
let url = null;
let quitting = false;
/** True when another copy of the server was already running and is reused. */
let external = false;

app.setAppUserModelId('AnimationStudio');
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});

/** Node to run the server with: the one recorded by setup, else the one on PATH. */
const nodePath = () => {
  try {
    const saved = fs.readFileSync(path.join(__dirname, 'node-path.txt'), 'utf8').replace(/^﻿/, '').trim();
    if (saved && fs.existsSync(saved)) return saved;
  } catch {}
  return 'node';
};

const splash = `data:text/html;charset=utf-8,${encodeURIComponent(`<!doctype html><html><body style="margin:0;height:100vh;display:grid;place-items:center;background:#0c0e1c;color:#eceeff;font:600 15px Segoe UI,sans-serif">
<div style="text-align:center"><svg width="72" height="72" viewBox="0 0 40 40"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8b6cff"/><stop offset="1" stop-color="#4cc9f0"/></linearGradient></defs><rect width="40" height="40" rx="12" fill="url(#g)"/><path d="M15 12 L29 20 L15 28 Z" fill="#fff"/></svg>
<p style="font:900 22px Segoe UI;margin:18px 0 6px">Animation Studio</p><p id="m" style="color:#9198c4;margin:0">Starting…</p></div></body></html>`)}`;

const startServer = () =>
  new Promise((resolve, reject) => {
    server = spawn(nodePath(), [path.join(ROOT, 'server', 'index.ts')], {
      cwd: ROOT,
      env: {...process.env, STUDIO_PARENT: '1'},
      stdio: ['pipe', 'pipe', 'pipe', 'ipc'],
      windowsHide: true,
    });
    const log = fs.createWriteStream(path.join(ROOT, '.studio', 'app.log'), {flags: 'w'});
    let buffer = '';
    const onData = (chunk) => {
      const text = chunk.toString();
      log.write(text);
      buffer += text;
      const match = buffer.match(/STUDIO_READY (http:\/\/[\d.:]+)/);
      if (match) {
        external = /already running/.test(buffer);
        resolve(match[1]);
      }
    };
    server.stdout.on('data', onData);
    server.stderr.on('data', (c) => log.write(c));
    server.on('error', reject);
    server.on('exit', (code) => {
      if (!url) reject(new Error(`The server stopped (code ${code}). See .studio/app.log`));
      else if (!quitting && !external) {
        dialog.showErrorBox('Animation Studio', 'The background service stopped unexpectedly. See .studio/app.log. The app will close.');
        app.quit();
      }
    });
  });

const stopServer = () => {
  if (!server || server.exitCode !== null) return;
  try {
    server.disconnect();
  } catch {}
  const pid = server.pid;
  setTimeout(() => {
    if (server && server.exitCode === null && process.platform === 'win32') execFile('taskkill', ['/pid', String(pid), '/T', '/F']);
  }, 4000);
};

const createWindow = async () => {
  fs.mkdirSync(path.join(ROOT, '.studio'), {recursive: true});
  win = new BrowserWindow({
    width: 1600, height: 960, minWidth: 1180, minHeight: 720, show: false, backgroundColor: '#0c0e1c',
    title: 'Animation Studio', icon: ICON, autoHideMenuBar: true,
    webPreferences: {contextIsolation: true, sandbox: true},
  });
  win.setMenuBarVisibility(false);
  win.once('ready-to-show', () => win.show());
  await win.loadURL(splash);
  try {
    url = await startServer();
  } catch (error) {
    dialog.showErrorBox('Animation Studio could not start', String(error.message ?? error));
    app.quit();
    return;
  }
  // Links to other websites open in the normal browser.
  win.webContents.setWindowOpenHandler(({url: target}) => {
    if (!target.startsWith(url)) void shell.openExternal(target);
    return {action: 'deny'};
  });
  win.webContents.on('will-navigate', (event, target) => {
    if (!target.startsWith(url)) {
      event.preventDefault();
      void shell.openExternal(target);
    }
  });
  await win.loadURL(url);

  win.on('close', async (event) => {
    if (quitting) return;
    event.preventDefault();
    let busy = 0;
    try {
      busy = (await (await fetch(`${url}/api/health`)).json()).jobs;
    } catch {}
    if (busy) {
      const {response} = await dialog.showMessageBox(win, {
        type: 'warning', buttons: ['Keep working', 'Quit anyway'], defaultId: 0, cancelId: 0,
        title: 'Animation Studio', message: 'A render or another task is still running.', detail: 'Quitting stops it.',
      });
      if (response === 0) return;
    }
    quitting = true;
    stopServer();
    win.destroy();
  });
};

app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
  quitting = true;
  stopServer();
  app.quit();
});
app.on('before-quit', () => {
  quitting = true;
  stopServer();
});
