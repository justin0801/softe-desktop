'use strict';
// Cầu nối DUY NHẤT của cửa sổ đọc PDF ẩn: lấy byte của việc đang làm và trả chữ. Không đường dẫn, không tệp, không mạng, không gì khác.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('softeWorker', Object.freeze({
  take: () => ipcRenderer.invoke('softe-local:worker-take'),
  done: (result) => ipcRenderer.invoke('softe-local:worker-done', result),
}));
