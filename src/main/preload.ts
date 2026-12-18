import { contextBridge, ipcRenderer } from 'electron';

const api = {
  dashboard: {
    stats: () => ipcRenderer.invoke('dashboard:stats'),
  },
  quotes: {
    list: () => ipcRenderer.invoke('quotes:list'),
    add: (q: any) => ipcRenderer.invoke('quotes:add', q),
    addBulk: (items: any[]) => ipcRenderer.invoke('quotes:addBulk', items),
    update: (q: any) => ipcRenderer.invoke('quotes:update', q),
    delete: (ids: string[]) => ipcRenderer.invoke('quotes:delete', ids),
    markUsed: (ids: string[], status?: 'used' | 'unused') => ipcRenderer.invoke('quotes:markUsed', ids, status),
    importFile: () => ipcRenderer.invoke('quotes:importFile'),
    exportFile: (format: 'csv' | 'json') => ipcRenderer.invoke('quotes:exportFile', format),
  },
  brands: {
    list: () => ipcRenderer.invoke('brands:list'),
    upsert: (b: any) => ipcRenderer.invoke('brands:upsert', b),
    delete: (id: string) => ipcRenderer.invoke('brands:delete', id),
    uploadIcon: () => ipcRenderer.invoke('brands:uploadIcon'),
  },
  backgrounds: {
    list: () => ipcRenderer.invoke('backgrounds:list'),
    uploadFiles: (filePaths?: string[], folder?: string) => ipcRenderer.invoke('backgrounds:uploadFiles', filePaths, folder),
    importFolder: () => ipcRenderer.invoke('backgrounds:importFolder'),
    update: (bg: any) => ipcRenderer.invoke('backgrounds:update', bg),
    delete: (id: string) => ipcRenderer.invoke('backgrounds:delete', id),
  },
  templates: {
    list: () => ipcRenderer.invoke('templates:list'),
    upsert: (t: any) => ipcRenderer.invoke('templates:upsert', t),
    delete: (id: string) => ipcRenderer.invoke('templates:delete', id),
    exportTemplate: (t: any) => ipcRenderer.invoke('templates:exportTemplate', t),
    importTemplate: () => ipcRenderer.invoke('templates:importTemplate'),
  },
  gallery: {
    list: () => ipcRenderer.invoke('gallery:list'),
    saveCardExport: (payload: any) => ipcRenderer.invoke('gallery:saveCardExport', payload),
    toggleFavorite: (id: string, fav: boolean) => ipcRenderer.invoke('gallery:toggleFavorite', id, fav),
    delete: (ids: string[], deleteFromDisk = false) => ipcRenderer.invoke('gallery:delete', ids, deleteFromDisk),
    copyToClipboard: (filePath: string) => ipcRenderer.invoke('gallery:copyToClipboard', filePath),
    startDrag: (filePath: string) => ipcRenderer.send('gallery:startDrag', filePath),
    openFileLocation: (filePath: string) => ipcRenderer.invoke('gallery:openFileLocation', filePath),
  },
  planner: {
    list: () => ipcRenderer.invoke('planner:list'),
    upsert: (p: any) => ipcRenderer.invoke('planner:upsert', p),
    delete: (id: string) => ipcRenderer.invoke('planner:delete', id),
    exportCsv: () => ipcRenderer.invoke('planner:exportCsv'),
  },
  fonts: {
    list: () => ipcRenderer.invoke('fonts:list'),
    upload: () => ipcRenderer.invoke('fonts:upload'),
    delete: (id: string) => ipcRenderer.invoke('fonts:delete', id),
  },
  ai: {
    testConnection: (apiKey?: string) => ipcRenderer.invoke('ai:testConnection', apiKey),
    generateQuotes: (params: any) => ipcRenderer.invoke('ai:generateQuotes', params),
    transformQuote: (params: any) => ipcRenderer.invoke('ai:transformQuote', params),
    autoHighlight: (text: string) => ipcRenderer.invoke('ai:autoHighlight', text),
    generateCaption: (params: any) => ipcRenderer.invoke('ai:generateCaption', params),
    generateBackground: (params: any) => ipcRenderer.invoke('ai:generateBackground', params),
  },
  reel: {
    render: (opts: any) => ipcRenderer.invoke('reel:render', opts),
    pickAudio: () => ipcRenderer.invoke('reel:pickAudio'),
    listMusic: () => ipcRenderer.invoke('reel:listMusic'),
    onProgress: (cb: (data: { percent: number; message: string }) => void) => {
      const listener = (_: any, data: any) => cb(data);
      ipcRenderer.on('reel:progress', listener);
      return () => {
        ipcRenderer.removeListener('reel:progress', listener);
      };
    },
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    save: (partial: any) => ipcRenderer.invoke('settings:save', partial),
    clearCache: () => ipcRenderer.invoke('settings:clearCache'),
    backupZip: () => ipcRenderer.invoke('settings:backupZip'),
    restoreZip: () => ipcRenderer.invoke('settings:restoreZip'),
    pickFolder: () => ipcRenderer.invoke('settings:pickFolder'),
  },
  system: {
    getAppInfo: () => ipcRenderer.invoke('system:getAppInfo'),
    openPath: (targetPath: string) => ipcRenderer.invoke('system:openPath', targetPath),
    writeTextFile: (filePath: string, content: string) => ipcRenderer.invoke('system:writeTextFile', filePath, content),
    showNotification: (title: string, body: string) => ipcRenderer.invoke('system:showNotification', title, body),
  },
  updater: {
    check: () => ipcRenderer.invoke('updater:check'),
    installNow: () => ipcRenderer.invoke('updater:installNow'),
    getStatus: () => ipcRenderer.invoke('updater:getStatus'),
    onStatus: (cb: (data: { status: string; message?: string; version?: string; percent?: number }) => void) => {
      const listener = (_: any, data: any) => cb(data);
      ipcRenderer.on('updater:status', listener);
      return () => {
        ipcRenderer.removeListener('updater:status', listener);
      };
    },
  },
  facebook: {
    fetchPages: (token?: string) => ipcRenderer.invoke('facebook:fetchPages', token),
    testConnection: (pageId?: string, token?: string) => ipcRenderer.invoke('facebook:testConnection', pageId, token),
    scheduleBatch: (params: any) => ipcRenderer.invoke('facebook:scheduleBatch', params),
    onProgress: (cb: (data: { current: number; total: number; percent: number; message: string }) => void) => {
      const listener = (_: any, data: any) => cb(data);
      ipcRenderer.on('facebook:progress', listener);
      return () => {
        ipcRenderer.removeListener('facebook:progress', listener);
      };
    },
  },
};

contextBridge.exposeInMainWorld('quoteforge', api);

export type QuoteForgeAPI = typeof api;
