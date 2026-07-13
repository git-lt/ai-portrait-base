import { app, BrowserWindow, dialog } from 'electron';
import path from 'node:path';
import { registerIpcHandlers } from './ipc.js';
import { getAppPaths, ensureAppDirs } from './paths.js';
import { DatabaseService } from './services/database.js';
import { FileService } from './services/files.js';
import { TaskService } from './services/tasks.js';
import { AiService } from './services/ai.js';
import { LoggerService } from './services/logger.js';
import { StatsService } from './services/stats.js';

let mainWindow: BrowserWindow | null = null;

// macOS 保留系统红绿灯按钮（hiddenInset），Windows/Linux 完全无边框由自定义按钮接管。
const isMac = process.platform === 'darwin';
const appName = '证影工坊';
const appIconPath = path.join(process.cwd(), 'resources/icons/icon-512.png');

app.setName(appName);

async function createWindow() {
  // preload 强制编译为 CommonJS（index.cjs），ESM preload 在 Electron 中会静默失败
  const preloadPath = path.join(__dirname, '../preload/index.cjs');
  const win = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 1280,
    minHeight: 840,
    title: appName,
    icon: appIconPath,
    ...(isMac
      ? { titleBarStyle: 'hiddenInset' as const }
      : { frame: false }),
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  const rendererUrl = process.env.ELECTRON_RENDERER_URL || process.env.VITE_DEV_SERVER_URL;

  if (rendererUrl) {
    await win.loadURL(rendererUrl);
  } else {
    await win.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  return win;
}

app.whenReady().then(async () => {
  if (isMac && app.dock) {
    app.dock.setIcon(appIconPath);
  }

  const paths = getAppPaths();
  ensureAppDirs(paths);

  const logger = new LoggerService();
  logger.info('main', '应用启动', { platform: process.platform, version: app.getVersion() });

  const db = new DatabaseService(paths.dbPath);
  const files = new FileService(paths);
  const ai = new AiService(db, files, logger);
  const tasks = new TaskService(db, files, ai, logger);
  const stats = new StatsService(db, logger);

  registerIpcHandlers({ db, files, tasks, ai, stats, dialog, logger });

  mainWindow = await createWindow();
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', async () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    mainWindow = await createWindow();
  }
});
