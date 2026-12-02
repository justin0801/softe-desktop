'use strict';
// Đọc PDF ngay trên máy người dùng (softe-be docs/ung-dung-may-tinh-chay-cuc-bo.md mục 3 và 10): nối `window.softeLocal` (src/preload.js) với một cửa sổ ẨN bị nhốt.
// Luật: không bao giờ chặn người dùng (lỗi gì cũng là { ok: false, reason } và web gửi tệp cho máy chủ đọc như cũ); không lưu gì (không tệp, không đĩa);
// máy chủ kiểm lại mọi chữ. Cửa sổ đọc: sandbox, không Node, không mạng (mọi yêu cầu bị hủy trừ tệp của chính nó), không quyền nào, không mở cửa sổ khác, mỗi việc một cửa sổ mới.
// Phần thuần: rules.js. Phần cần Electron (tệp này) nhận các đối tượng của Electron từ main.js nên thử được bằng đối tượng giả (test/local.test.js)
// và bằng Electron thật (tools/smoke-local.js).
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const rules = require('./rules');

const WORKER_DIR = __dirname;
const WORKER_FILE = 'worker.html';
const CH = Object.freeze({ capabilities: 'softe-local:capabilities', extract: 'softe-local:extract', take: 'softe-local:worker-take', done: 'softe-local:worker-done' });

// Chỉ tệp của chính cửa sổ đọc (cùng thư mục) được tải; mọi thứ khác (mạng, tệp khác của máy) bị hủy.
function requestAllowed(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'file:') return false;
    const base = pathToFileURL(WORKER_DIR + path.sep).href;
    return u.href.startsWith(base) && !u.pathname.includes('..');
  } catch { return false; }
}

function install({ ipcMain, BrowserWindow, session, app, powerMonitor, cfg, getMode, version, machineOf }) {
  const trusted = new Set();            // mã webContents của các cửa sổ CHÍNH của app (không phải cửa sổ con, không phải cửa sổ đọc)
  const allow = rules.makeLimiter();
  let job = null;                       // { win, bytes, done(result), finished }
  let counter = 0;

  // Điểm mạnh của máy (Electron không cho biết "chế độ tiết kiệm pin", nên chỉ RAM, số nhân và nhiệt độ).
  function machine() {
    let thermal = 'nominal';
    try { if (powerMonitor && typeof powerMonitor.getCurrentThermalState === 'function') thermal = powerMonitor.getCurrentThermalState(); } catch { /* không có */ }
    return { totalMem: os.totalmem(), cpus: os.cpus().length, thermal, lowPower: false };
  }

  const grade = () => (typeof machineOf === 'function' ? machineOf() : machine());   // machineOf: chỉ để thử (tools/smoke-local.js)

  const senderOk = (event) => {
    try {
      const frame = event.senderFrame;
      return rules.senderTrusted({
        frameUrl: frame && frame.url,
        isMainFrame: !!frame && !!event.sender && frame === event.sender.mainFrame,
        isTrustedWindow: !!event.sender && trusted.has(event.sender.id),
      }, cfg.site);
    } catch { return false; }
  };

  function capabilities(event) { return rules.capabilities({ trusted: senderOk(event), mode: getMode(), machine: grade() }); }

  async function extract(event, bytes, opts) {
    try {
      if (!senderOk(event) || getMode() !== 'auto') return rules.refuse('off');
      if (machineWeak()) return rules.refuse('weak');
      if (!allow()) return rules.refuse('busy');
      const input = rules.checkInput(bytes, opts);
      if (!input.ok) return input;
      if (job) return rules.refuse('busy');
      return await run(input.bytes);
    } catch { return rules.refuse('failed'); }
  }
  const machineWeak = () => rules.machineGrade(grade()) !== 'ok';

  // Một việc: cửa sổ mới, đọc, hủy. Quá giờ hoặc quá bộ nhớ thì giết cả cửa sổ.
  function run(bytes) {
    return new Promise((resolve) => {
      const part = `softe-local-${++counter}`;       // tên vùng lưu không có tiền tố lưu lâu dài nên chỉ nằm trong bộ nhớ
      const ses = session.fromPartition(part);
      ses.webRequest.onBeforeRequest((details, cb) => cb({ cancel: !requestAllowed(details.url) }));
      ses.setPermissionRequestHandler((wc, permission, cb) => cb(false));
      ses.setPermissionCheckHandler(() => false);
      const win = new BrowserWindow({
        show: false, width: 200, height: 200, paintWhenInitiallyHidden: false,
        webPreferences: {
          partition: part, sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, devTools: false, spellcheck: false,
          webviewTag: false, navigateOnDragDrop: false, allowRunningInsecureContent: false, preload: path.join(WORKER_DIR, 'worker-preload.js'),
        },
      });
      let settled = false;
      let timer = null;
      let poll = null;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer); clearInterval(poll);
        job = null;
        try { if (!win.isDestroyed()) win.destroy(); } catch { /* đã hủy */ }
        resolve(result);
      };
      job = { win, bytes, done: finish, finished: () => settled };
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      win.webContents.on('will-navigate', (e) => e.preventDefault());
      win.webContents.on('will-attach-webview', (e) => e.preventDefault());
      win.webContents.on('render-process-gone', () => finish(rules.refuse('failed')));
      win.on('unresponsive', () => finish(rules.refuse('timeout')));
      timer = setTimeout(() => finish(rules.refuse('timeout')), rules.JOB_TIMEOUT_MS);
      poll = setInterval(() => {
        try {
          const pid = win.webContents.getOSProcessId();
          const me = app.getAppMetrics().find((m) => m.pid === pid);
          if (me && me.memory && me.memory.workingSetSize > rules.MAX_MEMORY_KB) finish(rules.refuse('failed'));
        } catch { /* không đo được: chỉ còn giới hạn giờ */ }
      }, 1000);
      win.loadFile(path.join(WORKER_DIR, WORKER_FILE)).catch(() => finish(rules.refuse('failed')));
    });
  }

  // Cửa sổ đọc hỏi việc / trả kết quả: chỉ chính cửa sổ đang làm việc đó, và chỉ từ trang worker.html của nó.
  const fromWorker = (event) => {
    try {
      return !!job && !job.finished() && event.sender.id === job.win.webContents.id && event.senderFrame === event.sender.mainFrame
        && new URL(event.senderFrame.url).href.startsWith(pathToFileURL(path.join(WORKER_DIR, WORKER_FILE)).href);
    } catch { return false; }
  };
  function take(event) { return fromWorker(event) ? { bytes: job.bytes } : null; }
  function done(event, result) {
    if (!fromWorker(event)) return false;
    const r = result && typeof result === 'object' ? result : {};
    if (typeof r.reason === 'string') job.done(rules.refuse(r.reason));
    else if (Array.isArray(r.parts) && r.parts.length <= rules.MAX_TEXT_PAGES && r.parts.every((p) => typeof p === 'string' && p.length <= rules.MAX_TEXT)) {
      job.done(rules.buildResult(r.parts, r.pages, version));
    } else job.done(rules.refuse('failed'));
    return true;
  }

  ipcMain.handle(CH.capabilities, (event) => capabilities(event));
  ipcMain.handle(CH.extract, (event, bytes, opts) => extract(event, bytes, opts));
  ipcMain.handle(CH.take, (event) => take(event));
  ipcMain.handle(CH.done, (event, result) => done(event, result));

  return {
    // Cửa sổ chính của app (không bao giờ cửa sổ con) mới gọi được cầu nối.
    trust(webContents) { trusted.add(webContents.id); webContents.once('destroyed', () => trusted.delete(webContents.id)); },
    capabilities, extract, take, done, busy: () => !!job,
  };
}

module.exports = { install, requestAllowed, CH, WORKER_DIR, WORKER_FILE };
