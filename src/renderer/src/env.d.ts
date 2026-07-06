export {};

declare global {
  interface Window {
    portraitbase: {
      getPaths: () => Promise<any>;
      listConfig: () => Promise<any>;
      saveProvider: (provider: unknown) => Promise<any>;
      saveTemplate: (template: unknown) => Promise<any>;
      importImage: (filePath: string) => Promise<any>;
      createTask: (payload: unknown) => Promise<any>;
      listTasks: () => Promise<any>;
      listHistory: () => Promise<any>;
      listAssets: () => Promise<any>;
      deleteHistoryTask: (taskId: string) => Promise<any>;
      deleteAsset: (assetId: string) => Promise<any>;
      deleteTemplate: (templateId: string) => Promise<any>;
      openDialog: (options: unknown) => Promise<any>;
    };
  }
}
