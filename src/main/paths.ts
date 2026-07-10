import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

export function getAppPaths() {
  const home = os.homedir();
  const baseDir = path.join(home, '.portraitbase');
  return {
    baseDir,
    dbPath: path.join(baseDir, 'portraitbase.sqlite'),
    configDir: path.join(baseDir, 'config'),
    dataDir: path.join(baseDir, 'data'),
    uploadsDir: path.join(baseDir, 'data', 'uploads'),
    outputsDir: path.join(baseDir, 'data', 'outputs'),
    templatesDir: path.join(baseDir, 'data', 'templates'),
    // 模型测试生成图专用目录，与任务/证书照产物隔离
    testOutputsDir: path.join(baseDir, 'data', 'test_outputs')
  };
}

export function ensureAppDirs(paths: ReturnType<typeof getAppPaths>) {
  for (const dir of [paths.baseDir, paths.configDir, paths.dataDir, paths.uploadsDir, paths.outputsDir, paths.templatesDir, paths.testOutputsDir]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}
