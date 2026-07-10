import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('portraitbase', {
  getPaths: () => ipcRenderer.invoke('app:get-paths'),
  listConfig: () => ipcRenderer.invoke('app:list-config'),
  saveProvider: (provider: unknown) => ipcRenderer.invoke('app:save-provider', provider),
  saveProviderWithModels: (payload: unknown) => ipcRenderer.invoke('app:save-provider-with-models', payload),
  listProviders: () => ipcRenderer.invoke('app:list-providers'),
  listProviderUsage: () => ipcRenderer.invoke('app:list-provider-usage'),
  deleteProvider: (providerId: string) => ipcRenderer.invoke('app:delete-provider', providerId),
  saveTemplate: (template: unknown) => ipcRenderer.invoke('app:save-template', template),
  importImage: (filePath: string) => ipcRenderer.invoke('app:import-image', filePath),
  uploadImage: (payload: { bytes: Uint8Array; fileName: string; mimeType: string; width?: number; height?: number }) =>
    ipcRenderer.invoke('app:upload-image', payload),
  deleteUpload: (filePath: string) => ipcRenderer.invoke('app:delete-upload', filePath),
  extractStyle: (payload: { imagePath: string; mode: 'reconstruct' | 'transfer' }) =>
    ipcRenderer.invoke('app:extract-style', payload),
  convertPrompt: (payload: { sourcePrompt: string; mode: 'general' | 'portrait' }) =>
    ipcRenderer.invoke('app:convert-prompt', payload),
  createTask: (payload: unknown) => ipcRenderer.invoke('app:create-task', payload),
  listTasks: () => ipcRenderer.invoke('app:list-tasks'),
  listHistory: () => ipcRenderer.invoke('app:list-history'),
  listAssets: () => ipcRenderer.invoke('app:list-assets'),
  deleteHistoryTask: (taskId: string) => ipcRenderer.invoke('app:delete-history-task', taskId),
  deleteAsset: (assetId: string) => ipcRenderer.invoke('app:delete-asset', assetId),
  deleteTemplate: (templateId: string) => ipcRenderer.invoke('app:delete-template', templateId),
  saveTemplateImage: (payload: { bytes: Uint8Array; fileName: string; mimeType: string }) =>
    ipcRenderer.invoke('app:save-template-image', payload),
  openDialog: (options: unknown) => ipcRenderer.invoke('app:open-dialog', options),
  readFileData: (filePath: string) => ipcRenderer.invoke('app:read-file-data', filePath),
  revealFile: (filePath: string) => ipcRenderer.invoke('app:reveal-file', filePath),
  openFolder: (folderPath: string) => ipcRenderer.invoke('app:open-folder', folderPath),
  listTestImages: () => ipcRenderer.invoke('app:list-test-images'),
  listTestGenerations: () => ipcRenderer.invoke('app:list-test-generations'),
  deleteTestImage: (filePath: string) => ipcRenderer.invoke('app:delete-test-image', filePath),
  listModels: () => ipcRenderer.invoke('app:list-models'),
  saveModel: (model: unknown) => ipcRenderer.invoke('app:save-model', model),
  setDefaultModel: (payload: { id: string; category: string }) =>
    ipcRenderer.invoke('app:set-default-model', payload),
  deleteModel: (modelId: string) => ipcRenderer.invoke('app:delete-model', modelId),
  testModel: (payload: {
    category: string;
    baseUrl: string;
    apiKey: string;
    modelId: string;
    modelConfigId?: string;
    prompt: string;
    imagePath?: string;
    imageGen?: { quality?: string; resolution?: string; aspectRatio?: string };
  }) => ipcRenderer.invoke('app:test-model', payload),
  log: (level: 'info' | 'warn' | 'error', source: string, message: string, meta?: unknown) =>
    ipcRenderer.invoke('app:log', { level, source, message, meta }),
  getLogs: (opts?: { since?: number; level?: string; limit?: number }) =>
    ipcRenderer.invoke('app:get-logs', opts),
  getLogFilePath: () => ipcRenderer.invoke('app:get-log-file-path'),
  getSetting: (key: string) => ipcRenderer.invoke('app:get-setting', key),
  setSetting: (payload: { key: string; value: string }) => ipcRenderer.invoke('app:set-setting', payload),
  getTemplatesDir: () => ipcRenderer.invoke('app:get-templates-dir'),
  setTemplatesDir: (dir: string) => ipcRenderer.invoke('app:set-templates-dir', dir),
  getOutputsDir: () => ipcRenderer.invoke('app:get-outputs-dir'),
  setOutputsDir: (dir: string) => ipcRenderer.invoke('app:set-outputs-dir', dir),
  getCacheStats: () => ipcRenderer.invoke('app:get-cache-stats'),
  getDashboardStats: () => ipcRenderer.invoke('app:get-dashboard-stats'),
  clearCache: (target: 'uploads' | 'outputs' | 'all') =>
    ipcRenderer.invoke('app:clear-cache', target),
  windowMinimize: () => ipcRenderer.invoke('window:minimize'),
  windowToggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
  windowIsMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  windowClose: () => ipcRenderer.invoke('window:close')
});
