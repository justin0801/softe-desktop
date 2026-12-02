'use strict';
// Cầu nối DUY NHẤT giữa trang softe.ai và app: `window.softeLocal` (hợp đồng CỐ ĐỊNH với web, softe-fe src/lib/local-extract.ts):
//   version: 1, capabilities(), extract(bytes, { name, kind: 'pdf' }).
// Không có hàm đọc đường dẫn, tệp, biến môi trường hay chạy lệnh; chỉ nhận byte của tệp người dùng vừa chọn trong trang. Main kiểm người gọi
// (khung trên cùng của cửa sổ chính, đúng gốc softe.ai) trước mỗi lời gọi (src/local/index.js). Đối tượng đóng băng.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('softeLocal', Object.freeze({
  version: 1,
  capabilities: () => ipcRenderer.invoke('softe-local:capabilities'),
  extract: (bytes, opts) => {
    // Chép byte ra một Uint8Array riêng (trang không giữ được tham chiếu tới bộ nhớ đang gửi), và chỉ lấy hai trường của `opts`.
    let copy;
    try { copy = bytes instanceof Uint8Array ? new Uint8Array(bytes) : bytes instanceof ArrayBuffer ? new Uint8Array(bytes.slice(0)) : null; } catch { copy = null; }
    const o = opts && typeof opts === 'object' ? { name: String(opts.name).slice(0, 300), kind: String(opts.kind) } : null;
    return ipcRenderer.invoke('softe-local:extract', copy, o);
  },
}));
