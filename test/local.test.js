'use strict';
// Đọc PDF ngay trên máy (window.softeLocal): luật thuần (src/local/rules.js), cổng IPC với đối tượng Electron giả (src/local/index.js),
// tệp thư viện chép nguyên (mã băm) và cửa sổ đọc (CSP, không mạng). Phần chạy thật trên Electron: tools/smoke-local.js (`npm run smoke`).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const EventEmitter = require('node:events');
const rules = require('../src/local/rules');
const local = require('../src/local');

const SITE = 'https://softe.ai';
const LOCAL = path.join(__dirname, '..', 'src', 'local');
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const pdfBytes = (s = '%PDF-1.4\nx') => new Uint8Array(Buffer.from(s, 'latin1'));
const GOOD_MACHINE = { totalMem: 16 * 1024 ** 3, cpus: 8, thermal: 'nominal', lowPower: false };

test('hợp đồng với web: một phiên bản, chỉ "pdf", trần dung lượng, các lý do từ chối đúng danh sách của web', () => {
  assert.strictEqual(rules.VERSION, 1);
  assert.deepStrictEqual([...rules.KINDS], ['pdf']);
  assert.deepStrictEqual([...rules.REASONS].sort(), ['busy', 'failed', 'needs_ocr', 'off', 'timeout', 'too_large', 'unsupported', 'weak']);
  assert.strictEqual(rules.MAX_TEXT, 1_500_000, 'đúng softe-be client_text.MAX_TEXT');
  assert.deepStrictEqual(rules.refuse('lạ'), { ok: false, reason: 'failed' }, 'lý do lạ về failed');
});

test('người gọi: chỉ khung trên cùng của cửa sổ chính, đúng gốc https://softe.ai', () => {
  const ok = { frameUrl: `${SITE}/chat/x`, isMainFrame: true, isTrustedWindow: true };
  assert.strictEqual(rules.senderTrusted(ok, SITE), true);
  assert.strictEqual(rules.senderTrusted({ ...ok, frameUrl: 'https://www.softe.ai/' }, SITE), false, 'đúng gốc của app, không phải www');
  for (const bad of [
    { ...ok, isMainFrame: false }, { ...ok, isTrustedWindow: false }, { ...ok, isMainFrame: undefined }, { ...ok, frameUrl: 'https://evil.example/' },
    { ...ok, frameUrl: 'https://softe.ai.evil.example/' }, { ...ok, frameUrl: 'http://softe.ai/' }, { ...ok, frameUrl: 'file:///app/src/pages/offline.vi.html' },
    { ...ok, frameUrl: 'https://user@softe.ai/' }, { ...ok, frameUrl: '' }, { ...ok, frameUrl: undefined }, null, undefined,
  ]) assert.strictEqual(rules.senderTrusted(bad, SITE), false, JSON.stringify(bad));
});

test('máy yếu: dưới 8 GB, dưới 4 nhân, quá nóng thì "weak"', () => {
  assert.strictEqual(rules.machineGrade(GOOD_MACHINE), 'ok');
  assert.strictEqual(rules.machineGrade({ ...GOOD_MACHINE, totalMem: 4 * 1024 ** 3 }), 'weak');
  assert.strictEqual(rules.machineGrade({ ...GOOD_MACHINE, cpus: 2 }), 'weak');
  assert.strictEqual(rules.machineGrade({ ...GOOD_MACHINE, thermal: 'serious' }), 'weak');
  assert.strictEqual(rules.machineGrade({ ...GOOD_MACHINE, thermal: 'critical' }), 'weak');
  assert.strictEqual(rules.machineGrade(null), 'weak');
});

test('capabilities: chưa bật / người gọi lạ thì "off"; máy yếu thì "weak"; còn lại "ok"; luôn đúng dạng web đọc được', () => {
  const caps = (o) => rules.capabilities({ trusted: true, mode: 'auto', machine: GOOD_MACHINE, ...o });
  assert.deepStrictEqual({ ...caps({}) }, { extract: 'ok', kinds: ['pdf'], maxBytes: rules.MAX_BYTES });
  assert.strictEqual(caps({ mode: 'server' }).extract, 'off', 'mặc định "luôn dùng máy chủ"');
  assert.strictEqual(caps({ trusted: false }).extract, 'off');
  assert.strictEqual(caps({ machine: { ...GOOD_MACHINE, cpus: 2 } }).extract, 'weak');
  for (const c of [caps({}), caps({ mode: 'server' }), caps({ trusted: false })]) assert.ok(Array.isArray(c.kinds) && c.maxBytes > 0);
});

test('đầu vào: chỉ byte của một PDF thật, tên và loại đúng, không quá trần', () => {
  assert.strictEqual(rules.checkInput(pdfBytes(), { name: 'a.pdf', kind: 'pdf' }).ok, true);
  assert.strictEqual(rules.checkInput(pdfBytes().buffer, { name: 'a.pdf', kind: 'pdf' }).ok, true, 'ArrayBuffer cũng được');
  const no = (b, o) => rules.checkInput(b, o);
  assert.strictEqual(no(pdfBytes(), { name: 'a.pdf', kind: 'docx' }).reason, 'unsupported');
  assert.strictEqual(no(pdfBytes(), { name: 'a'.repeat(300), kind: 'pdf' }).reason, 'unsupported');
  assert.strictEqual(no(pdfBytes(), null).reason, 'unsupported');
  assert.strictEqual(no('%PDF-1.4', { name: 'a', kind: 'pdf' }).reason, 'unsupported', 'chuỗi, không phải byte');
  assert.strictEqual(no({ length: 9 }, { name: 'a', kind: 'pdf' }).reason, 'unsupported');
  assert.strictEqual(no(new Uint8Array(0), { name: 'a', kind: 'pdf' }).reason, 'unsupported');
  assert.strictEqual(no(pdfBytes('<html>không phải pdf</html>'), { name: 'a.pdf', kind: 'pdf' }).reason, 'unsupported', 'tên .pdf mà ruột không phải PDF');
  assert.strictEqual(no({ __proto__: null, byteLength: rules.MAX_BYTES + 1 }, { name: 'a', kind: 'pdf' }).reason, 'unsupported');
  const big = new Uint8Array(rules.MAX_BYTES + 1); big.set(pdfBytes());
  assert.strictEqual(no(big, { name: 'a.pdf', kind: 'pdf' }).reason, 'too_large');
});

test('bộ đếm: tối đa vài lượt mỗi phút, qua phút thì được lại', () => {
  let t = 0;
  const allow = rules.makeLimiter(() => t, 3);
  assert.deepStrictEqual([allow(), allow(), allow(), allow()], [true, true, true, false]);
  t = 59_000; assert.strictEqual(allow(), false);
  t = 61_000; assert.strictEqual(allow(), true);
});

test('kết quả: chữ được làm sạch, cắt, cờ "cắt bớt", PDF ảnh quét thì needs_ocr, phiên bản đúng dạng', () => {
  const line = 'Đây là một trang có đủ chữ để đọc, dài hơn bốn mươi ký tự mỗi trang.';
  const r = rules.buildResult([line, `${line}\u0000‮ ẩn`], 2, '1.4.0');
  assert.strictEqual(r.ok, true); assert.strictEqual(r.pages, 2); assert.strictEqual(r.truncated, false); assert.strictEqual(r.by, 'desktop/1.4.0');
  assert.ok(!/[\u0000‮]/.test(r.text), 'bỏ ký tự điều khiển và đổi chiều chữ');
  assert.strictEqual(rules.buildResult([line], 5, '1.4.0').truncated, true, 'đọc ít trang hơn tệp có');
  assert.strictEqual(rules.buildResult(['x'.repeat(rules.MAX_TEXT + 5000)], 1, '1.4.0').text.length, rules.MAX_TEXT);
  assert.strictEqual(rules.buildResult(['x'.repeat(rules.MAX_TEXT + 5000)], 1, '1.4.0').truncated, true);
  for (const scan of [[''], ['  \n '], ['a'], ['ab', 'cd', 'ef']]) assert.strictEqual(rules.buildResult(scan, scan.length, '1.4.0').reason, 'needs_ocr', JSON.stringify(scan));
  for (const bad of [[null, 1], ['x', 0], ['x', 1.5], [[line], 1, 'v1']]) assert.strictEqual(rules.buildResult(...[].concat(bad.length === 3 ? [bad[0], bad[1], bad[2]] : [bad[0], bad[1], '1.4.0'])).ok, false);
});

test('cài đặt "Xử lý trên máy này": chỉ hai giá trị, mặc định luôn dùng máy chủ', () => {
  assert.deepStrictEqual([...rules.MODES], ['server', 'auto']);
  for (const v of ['server', 'auto']) assert.strictEqual(rules.normalizeMode(v), v);
  for (const v of ['on', 'AUTO', '', null, undefined, 1, {}]) assert.strictEqual(rules.normalizeMode(v), 'server');
});

// ---------- cổng IPC với Electron giả ----------

function fakeBridge({ mode = 'auto', machine = GOOD_MACHINE } = {}) {
  const handlers = new Map();
  const ipcMain = { handle: (ch, fn) => handlers.set(ch, fn) };
  let created = 0;
  class Win extends EventEmitter { constructor() { super(); created++; } }
  const state = { mode };
  const bridge = local.install({ ipcMain, BrowserWindow: Win, session: { fromPartition() { throw new Error('không được tạo cửa sổ đọc trong bài này'); } }, app: {}, powerMonitor: null,
    cfg: { site: SITE }, getMode: () => state.mode, version: '1.4.0', machineOf: () => machine });
  const mainFrame = { url: `${SITE}/chat` };
  const wc = Object.assign(new EventEmitter(), { id: 7, mainFrame });
  const ev = (over = {}) => ({ sender: wc, senderFrame: mainFrame, ...over });
  return { handlers, bridge, state, wc, mainFrame, ev, created: () => created, call: (ch, event, ...args) => handlers.get(ch)(event, ...args) };
}

test('cổng IPC: đủ bốn kênh, chỉ cửa sổ chính đã được tin mới gọi được', async () => {
  const f = fakeBridge();
  assert.deepStrictEqual([...f.handlers.keys()].sort(), ['softe-local:capabilities', 'softe-local:extract', 'softe-local:worker-done', 'softe-local:worker-take']);
  assert.strictEqual((await f.call(local.CH.capabilities, f.ev())).extract, 'off', 'cửa sổ chưa được tin');
  f.bridge.trust(f.wc);
  assert.strictEqual((await f.call(local.CH.capabilities, f.ev())).extract, 'ok');
  // khung con (iframe) của cùng cửa sổ, địa chỉ lạ, trang mất mạng: off
  assert.strictEqual((await f.call(local.CH.capabilities, f.ev({ senderFrame: { url: `${SITE}/chat` } }))).extract, 'off', 'khung con');
  f.mainFrame.url = 'https://evil.example/';
  assert.strictEqual((await f.call(local.CH.capabilities, f.ev())).extract, 'off', 'địa chỉ lạ');
  f.mainFrame.url = 'file:///app/src/pages/offline.vi.html';
  assert.strictEqual((await f.call(local.CH.capabilities, f.ev())).extract, 'off', 'trang riêng của app');
  f.mainFrame.url = `${SITE}/chat`;
  f.wc.emit('destroyed');
  assert.strictEqual((await f.call(local.CH.capabilities, f.ev())).extract, 'off', 'cửa sổ đã đóng thì hết được tin');
});

test('extract: không đọc khi chưa bật / người gọi lạ / máy yếu / đầu vào xấu; mọi lỗi là { ok: false, reason }, không ném', async () => {
  const f = fakeBridge();
  f.bridge.trust(f.wc);
  const ex = (event, b, o) => f.call(local.CH.extract, event, b, o);
  assert.strictEqual((await ex({ sender: { id: 99, mainFrame: {} }, senderFrame: {} }, pdfBytes(), { name: 'a', kind: 'pdf' })).reason, 'off');
  assert.strictEqual((await ex(f.ev(), pdfBytes('không phải pdf'), { name: 'a', kind: 'pdf' })).reason, 'unsupported');
  assert.strictEqual((await ex(f.ev(), pdfBytes(), { name: 'a', kind: 'docx' })).reason, 'unsupported');
  assert.strictEqual((await ex(f.ev(), undefined, undefined)).reason, 'unsupported');
  assert.strictEqual((await ex(null, pdfBytes(), { name: 'a', kind: 'pdf' })).reason, 'off', 'lời gọi không có người gọi');
  f.state.mode = 'server';
  assert.strictEqual((await ex(f.ev(), pdfBytes(), { name: 'a', kind: 'pdf' })).reason, 'off', 'chưa bật ở Cài đặt');
  assert.strictEqual(f.created(), 0, 'không lần nào tạo cửa sổ đọc');
  const weak = fakeBridge({ machine: { ...GOOD_MACHINE, cpus: 2 } });
  weak.bridge.trust(weak.wc);
  assert.strictEqual((await weak.call(local.CH.extract, weak.ev(), pdfBytes(), { name: 'a', kind: 'pdf' })).reason, 'weak');
  assert.strictEqual(weak.created(), 0);
});

test('cửa sổ đọc: không có việc thì không đưa gì ra, và chỉ chính nó mới lấy việc / trả kết quả', () => {
  const f = fakeBridge();
  f.bridge.trust(f.wc);
  assert.strictEqual(f.call(local.CH.take, f.ev()), null, 'không có việc nào đang chạy');
  assert.strictEqual(f.call(local.CH.done, f.ev(), { parts: ['x'], pages: 1 }), false);
  assert.strictEqual(f.bridge.busy(), false);
});

test('cửa sổ đọc chỉ tải tệp của chính nó: mọi địa chỉ khác (mạng, tệp khác của máy) bị hủy', () => {
  const ok = require('node:url').pathToFileURL(path.join(LOCAL, 'worker.html')).href;
  assert.strictEqual(local.requestAllowed(ok), true);
  assert.strictEqual(local.requestAllowed(ok.replace('worker.html', 'vendor/pdf.min.mjs')), true);
  for (const bad of ['https://softe.ai/', 'http://127.0.0.1:11434/', 'file:///etc/passwd', 'file:///home/x/tai-lieu.pdf', 'ws://evil/', 'data:text/html,x', 'blob:null/x', 'ftp://x/y', '', 'không phải địa chỉ',
    ok.replace('worker.html', '../preload.js'), `${path.dirname(ok)}/../main.js`]) assert.strictEqual(local.requestAllowed(bad), false, bad);
});

// ---------- tệp của cửa sổ đọc ----------

test('thư viện đọc PDF: chép nguyên từ npm, khớp mã băm; không sửa tay', () => {
  const v = JSON.parse(fs.readFileSync(path.join(LOCAL, 'vendor', 'VENDOR.json'), 'utf8'));
  assert.strictEqual(v.package, 'pdfjs-dist'); assert.strictEqual(v.version, '4.10.38');
  for (const [name, hash] of Object.entries(v.files)) assert.strictEqual(sha(path.join(LOCAL, 'vendor', name)), hash, `${name} bị sửa hoặc chép sai`);
  assert.deepStrictEqual(fs.readdirSync(path.join(LOCAL, 'vendor')).sort(), ['LICENSE-pdfjs.txt', 'VENDOR.json', 'pdf.min.mjs', 'pdf.worker.min.mjs']);
});

test('trang của cửa sổ đọc: CSP không mạng, không phông / ảnh / kiểu, script chỉ là tệp cạnh trang', () => {
  const html = fs.readFileSync(path.join(LOCAL, 'worker.html'), 'utf8');
  const csp = /Content-Security-Policy" content="([^"]+)"/.exec(html)[1];
  const dirs = Object.fromEntries(csp.split(';').map((s) => s.trim()).filter(Boolean).map((s) => { const [k, ...r] = s.split(/\s+/); return [k, r]; }));
  assert.deepStrictEqual(dirs['default-src'], ["'none'"]);
  assert.deepStrictEqual(dirs['connect-src'], ["'none'"], 'không gửi gì ra ngoài');
  assert.deepStrictEqual(dirs['script-src'], ["'self'", "'wasm-unsafe-eval'"]);
  assert.deepStrictEqual(dirs['img-src'], ["'none'"]);
  assert.ok(!/unsafe-inline|(?<!wasm-)unsafe-eval|\*|https?:|data:|blob:/.test(csp));
  assert.deepStrictEqual([...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]), ['<script type="module" src="worker.js">']);
  assert.ok(!/<(iframe|object|embed|form|link|img|style)\b/i.test(html));
});

test('mã của cửa sổ đọc: không mạng, không tệp, không chạy chuỗi, không lưu gì', () => {
  const src = fs.readFileSync(path.join(LOCAL, 'worker.js'), 'utf8');
  assert.ok(!/\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|localStorage|sessionStorage|indexedDB|document\.cookie|window\.open|eval|new Function|require|process)\b/.test(src.replace(/isEvalSupported/g, '')));
  assert.match(src, /isEvalSupported: false/); assert.match(src, /enableXfa: false/); assert.match(src, /useSystemFonts: false/);
  const pre = fs.readFileSync(path.join(LOCAL, 'worker-preload.js'), 'utf8');
  assert.match(pre, /exposeInMainWorld\('softeWorker', Object\.freeze\(\{\s*take:[^}]*done:/);
  assert.ok(!/require\((?!'electron')/.test(pre) && !/\bfs\b|child_process|process\.env/.test(pre));
});

test('cửa sổ đọc được dựng nhốt: sandbox, không Node, không quyền, không cửa sổ khác, mỗi việc một cửa sổ, giới hạn giờ và bộ nhớ', () => {
  const src = fs.readFileSync(path.join(LOCAL, 'index.js'), 'utf8');
  assert.match(src, /sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, devTools: false/);
  assert.ok(!/persist:/.test(src), 'vùng lưu chỉ trong bộ nhớ');
  assert.match(src, /onBeforeRequest\(\(details, cb\) => cb\(\{ cancel: !requestAllowed\(details\.url\) \}\)\)/);
  assert.match(src, /setPermissionRequestHandler\(\(wc, permission, cb\) => cb\(false\)\)/);
  assert.match(src, /setPermissionCheckHandler\(\(\) => false\)/);
  assert.match(src, /setWindowOpenHandler\(\(\) => \(\{ action: 'deny' \}\)\)/);
  assert.match(src, /will-navigate', \(e\) => e\.preventDefault\(\)/);
  assert.match(src, /win\.destroy\(\)/);
  assert.match(src, /JOB_TIMEOUT_MS/); assert.match(src, /MAX_MEMORY_KB/);
  assert.ok(rules.JOB_TIMEOUT_MS <= 60_000 && rules.MAX_MEMORY_KB <= 1024 * 1024);
  assert.ok(!/\b(writeFile|createWriteStream|appendFile|readFile|spawn|exec)\b/.test(src), 'không đọc / ghi tệp, không chạy lệnh');
});
