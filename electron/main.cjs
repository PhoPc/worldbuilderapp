const path = require('node:path');
const fs = require('node:fs');
const { app, BrowserWindow, dialog, ipcMain } = require('electron');

const isDev = !app.isPackaged;
const DEV_URL = process.env.VITE_DEV_SERVER_URL || 'http://127.0.0.1:5173';
const ALLOWED_EXTENSIONS = new Set(['wb2d', 'wb3d']);
const MAX_FILE_BYTES = 250 * 1024 * 1024;
const forceCloseIds = new Set();

function isAllowedNavigation(urlString) {
  try {
    const parsed = new URL(urlString);
    if (isDev && urlString.startsWith(DEV_URL)) return true;
    return parsed.protocol === 'file:';
  } catch {
    return false;
  }
}

function sanitizeExtensions(list) {
  if (!Array.isArray(list)) return ['wb2d', 'wb3d'];
  const filtered = list
    .filter((item) => typeof item === 'string')
    .map((item) => item.toLowerCase().replace(/^\./, ''))
    .filter((item) => ALLOWED_EXTENSIONS.has(item));
  return filtered.length > 0 ? filtered : ['wb2d', 'wb3d'];
}

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    frame: false,
    titleBarStyle: 'hidden',
    autoHideMenuBar: true,
    backgroundColor: '#11151d',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.setMenu(null);

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (!isAllowedNavigation(targetUrl)) {
      event.preventDefault();
    }
  });

  if (isDev) {
    win.loadURL(DEV_URL);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  win.webContents.on('will-prevent-unload', (event) => {
    if (forceCloseIds.has(win.id)) {
      event.preventDefault();
    }
  });

  win.on('close', (event) => {
    if (!forceCloseIds.has(win.id)) {
      event.preventDefault();
      win.webContents.send('window:close-requested');
    }
  });

  win.on('closed', () => {
    forceCloseIds.delete(win.id);
  });

  win.on('maximize', () => win.webContents.send('window:maximized', true));
  win.on('unmaximize', () => win.webContents.send('window:maximized', false));
  return win;
}

ipcMain.handle('window:minimize', (event) => {
  BrowserWindow.fromWebContents(event.sender)?.minimize();
});

ipcMain.handle('window:maximize', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return false;
  if (win.isMaximized()) {
    win.unmaximize();
    return false;
  }
  win.maximize();
  return true;
});

ipcMain.handle('window:close', (event) => {
  BrowserWindow.fromWebContents(event.sender)?.close();
});

ipcMain.handle('window:forceClose', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win) return;
  forceCloseIds.add(win.id);
  win.close();
});

ipcMain.handle('window:isMaximized', (event) => {
  return BrowserWindow.fromWebContents(event.sender)?.isMaximized() ?? false;
});

ipcMain.handle('dialog:pickDirectory', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const res = await dialog.showOpenDialog(win ?? undefined, { properties: ['openDirectory'] });
  if (res.canceled || res.filePaths.length === 0) return null;
  return path.normalize(res.filePaths[0]);
});

ipcMain.handle('dialog:openFile', async (event, options) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const extensions = sanitizeExtensions(options?.extensions);
  const res = await dialog.showOpenDialog(win ?? undefined, {
    properties: ['openFile'],
    filters: [{ name: typeof options?.description === 'string' ? options.description : 'WorldBuilder Project', extensions }],
  });
  if (res.canceled || res.filePaths.length === 0) return null;
  const filePath = path.normalize(res.filePaths[0]);
  const stat = await fs.promises.stat(filePath);
  if (!stat.isFile() || stat.size > MAX_FILE_BYTES) {
    throw new Error('Invalid file or exceeds size limit');
  }
  const data = await fs.promises.readFile(filePath);
  return {
    filePath,
    fileName: path.basename(filePath),
    data: data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  };
});

ipcMain.handle('dialog:saveFile', async (event, options) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const buffer = options?.data ? Buffer.from(options.data) : null;
  if (!buffer || buffer.byteLength > MAX_FILE_BYTES) {
    throw new Error('Invalid save payload or exceeds size limit');
  }
  const ext = sanitizeExtensions([options?.extension])[0];
  let targetPath = typeof options?.existingPath === 'string' && path.isAbsolute(options.existingPath)
    ? path.normalize(options.existingPath)
    : null;
  if (!targetPath || options?.forceSaveAs) {
    const res = await dialog.showSaveDialog(win ?? undefined, {
      defaultPath: typeof options?.suggestedName === 'string' ? path.basename(options.suggestedName) : `project.${ext}`,
      filters: [{ name: typeof options?.description === 'string' ? options.description : 'WorldBuilder Project', extensions: [ext] }],
    });
    if (res.canceled || !res.filePath) return null;
    targetPath = path.normalize(res.filePath);
  }
  await fs.promises.writeFile(targetPath, buffer);
  return { filePath: targetPath, fileName: path.basename(targetPath) };
});

app.whenReady().then(() => {
  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
