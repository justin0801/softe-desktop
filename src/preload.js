'use strict';
// Trang riêng của app (màn chờ, mất mạng) không có gì từ máy. Trang softe.ai (http / https) chỉ có MỘT đối tượng đóng băng, `window.softeLocal`,
// với ba lời gọi (softe-be/docs/ung-dung-may-tinh-chay-cuc-bo.md, mục 10.2). Không đưa ipcRenderer, đường dẫn, tệp hay biến môi trường ra trang;
// main kiểm lại mọi thứ (khung trên cùng, địa chỉ, mã dùng cho cả lần tải trang này, kích thước, nhịp).
const { contextBridge, ipcRenderer } = require('electron');

const MAX_BYTES = 20 * 1024 * 1024; // = LIMITS.maxBytes của src/local/limits.js (preload có sandbox chỉ nạp được electron: test giữ cho hai số bằng nhau)

if (location.protocol === 'https:' || location.protocol === 'http:') {
  let token = null; // mã của lần tải trang này: preload chạy lại mỗi lần tải nên mã cũ không dùng lại được
  const hello = () => { if (!token) token = ipcRenderer.invoke('softe-local:hello'); return token; };
  contextBridge.exposeInMainWorld('softeLocal', Object.freeze({
    version: 1,
    capabilities: () => ipcRenderer.invoke('softe-local:capabilities'),
    extract: async (bytes, opts) => {
      // Tệp quá lớn (hay không phải byte) không bao giờ đi qua IPC sang tiến trình chính: main phải nhận trọn vùng nhớ rồi mới kiểm được.
      const size = bytes instanceof ArrayBuffer || ArrayBuffer.isView(bytes) ? bytes.byteLength : -1;
      if (!(size > 0)) return { ok: false, reason: 'unsupported' };
      if (size > MAX_BYTES) return { ok: false, reason: 'too_large' };
      return ipcRenderer.invoke('softe-local:extract', await hello(), { bytes, name: opts && opts.name, kind: opts && opts.kind });
    },
  }));
}
