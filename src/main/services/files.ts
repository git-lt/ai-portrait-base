import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export type AppPaths = {
  baseDir: string;
  dbPath: string;
  configDir: string;
  dataDir: string;
  uploadsDir: string;
  outputsDir: string;
  templatesDir: string;
  testOutputsDir: string;
};

export class FileService {
  constructor(private paths: AppPaths) {}

  getPaths() {
    return this.paths;
  }

  saveBuffer(targetDir: string, fileName: string, buffer: Buffer) {
    fs.mkdirSync(targetDir, { recursive: true });
    const finalName = `${Date.now()}_${randomUUID()}_${fileName}`;
    const filePath = path.join(targetDir, finalName);
    fs.writeFileSync(filePath, buffer);
    return filePath;
  }

  ensureDir(dir: string) {
    fs.mkdirSync(dir, { recursive: true });
  }
}
