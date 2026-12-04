'use strict';
// Thử THẬT, đầu-cuối, cho luồng đăng nhập Google / Apple trong app máy tính: chạy chính src/main.js trên Electron thật (màn hình ảo), với một máy chủ giả đóng vai softe.ai
// (app chạy từ mã nguồn cho đổi địa chỉ bằng SOFTE_URL / SOFTE_API: config.resolve). Không nằm trong `npm test` (cần Electron + màn hình ảo); chạy bằng `npm run smoke`.
//
// Luồng thật (softe-be docs/dang-nhap-google-apple.md, mục "App máy tính"): nút Google / Apple của web mở địa chỉ API ở TRÌNH DUYỆT CỦA MÁY (Google không cho cửa sổ nhúng);
// xong việc máy chủ đưa trình duyệt về trang /welcome/desktop?social=<mã> của web, trang đó mở softe://welcome/persona?social=<mã>; hệ điều hành đưa đường dẫn cho app:
//   - app đang chạy (Windows / Linux): lần mở thứ hai nhận dòng lệnh, đưa cho app đang chạy (`second-instance`) rồi thoát;
//   - app chưa chạy: dòng lệnh của lần mở đầu;
//   - macOS dùng sự kiện open-url: kiểm bằng test/desktop-links.test.js với Electron giả (Electron thật trên Mac chưa thử).
// Kiểm ở đây: trang mở trong cửa sổ là trang đổi mã, bí mật (verifier) trong bộ nhớ của trang còn nguyên, đường dẫn xấu không mở gì, link tới Google đi ra trình duyệt của máy.
const { spawn } = require('node:child_process');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const ELECTRON = require('electron');
const CODE_A = 'Aa1_-Bb2Cc3Dd4Ee5Ff6Gg7Hh8Ii9Jj0Kk'; // 36 ký tự, đúng dạng mã dùng một lần của máy chủ (20-100 chữ, số, - và _)
const CODE_B = 'Zz9_-Yy8Xx7Ww6Vv5Uu4Tt3Ss2Rr1Qq0Pp';
const GOOGLE = 'https://api.softe.ai/v1/auth/social/google/start?to=desktop&lang=vi&challenge=ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef0123456789_-';
const VERIFIER = 'verifier-of-this-window-only-0123456789abcdef';

const results = [];
const check = (name, ok, info = '') => { results.push([name, ok, info]); console.log(`${ok ? 'OK ' : 'LOI'} ${name}${info ? `: ${String(info).slice(0, 300)}` : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms, what) { const end = Date.now() + ms; for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) throw new Error(`quá giờ khi chờ: ${what}`); await sleep(100); } }

// ---- máy chủ giả đóng vai softe.ai ----
const seen = []; // mọi yêu cầu tới máy chủ giả: { path, ua, client }
const reports = []; // trang trong cửa sổ app tự báo khi tải xong: { url, ua, bridge, session, local }
function page(u) {
  const go = u.searchParams.has('go');
  return `<!doctype html><html lang="vi"><meta charset="utf-8"><title>softe mock</title><body>softe mock ${u.pathname}
<script>
  // Như trang /welcome thật khi người dùng bấm Google / Apple: đặt bí mật của CỬA SỔ NÀY (sessionStorage; bản dự phòng 10 phút trong localStorage).
  if (location.pathname === '/' && !location.search) { sessionStorage.setItem('verifier', ${JSON.stringify(VERIFIER)}); localStorage.setItem('verifier', ${JSON.stringify(VERIFIER)}); }
  fetch('/__log?' + new URLSearchParams({ url: location.href, ua: navigator.userAgent, bridge: typeof window.softeLocal, session: sessionStorage.getItem('verifier') || '', local: localStorage.getItem('verifier') || '' }));
  ${go ? `setTimeout(function () { location.href = ${JSON.stringify(GOOGLE)}; }, 300);` : ''}
</script></body></html>`;
}
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://127.0.0.1');
  if (u.pathname === '/__log') {
    reports.push({ url: u.searchParams.get('url'), ua: u.searchParams.get('ua'), bridge: u.searchParams.get('bridge'), session: u.searchParams.get('session'), local: u.searchParams.get('local') });
    res.writeHead(204).end(); return;
  }
  seen.push({ path: u.pathname + u.search, ua: req.headers['user-agent'] || '', client: req.headers['x-softe-client'] || '' });
  if (u.pathname === '/v1/app/desktop/update') { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ update: false })); return; }
  if (u.pathname === '/favicon.ico') { res.writeHead(204).end(); return; }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page(u));
});

// ---- trình duyệt giả của máy: shell.openExternal chạy xdg-open (Linux); ghi lại địa chỉ rồi thôi ----
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'softe-e2e-'));
const bin = path.join(work, 'bin'); const opened = path.join(work, 'opened.txt');
fs.mkdirSync(bin);
for (const name of ['xdg-open', 'gio', 'gnome-open', 'kde-open', 'kde-open5', 'xdg-email']) fs.writeFileSync(path.join(bin, name), `#!/bin/sh\necho "$@" >> ${JSON.stringify(opened)}\nexit 0\n`, { mode: 0o755 });
const openedUrls = () => (fs.existsSync(opened) ? fs.readFileSync(opened, 'utf8').split('\n').filter(Boolean) : []);

const children = [];
let profileN = 0;
// Một lần chạy Electron. Cùng `profile` (userData) thì là CÙNG ứng dụng: lần chạy sau là "lần mở thứ hai" (khóa một-bản-chạy nằm trong userData).
function app(port, { profile, args = [], site } = {}) {
  const child = spawn(ELECTRON, ['--no-sandbox', `--user-data-dir=${profile}`, path.join(ROOT, 'src', 'main.js'), ...args], {
    env: { ...process.env, SOFTE_URL: site || `http://127.0.0.1:${port}`, SOFTE_API: `http://127.0.0.1:${port}/v1`, PATH: `${bin}:${process.env.PATH}` },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const state = { out: '', exited: null };
  child.stdout.on('data', (d) => { state.out += d; }); child.stderr.on('data', (d) => { state.out += d; });
  child.on('exit', (code, signal) => { state.exited = signal || code; });
  children.push(child);
  return { child, state, stop: () => { try { child.kill('SIGTERM'); } catch { /* đã thoát */ } } };
}
const fresh = () => { profileN += 1; return path.join(work, `profile-${profileN}`); };
const pagesOf = () => seen.filter((s) => !s.path.startsWith('/v1/') && s.path !== '/favicon.ico');
const home = (port) => `http://127.0.0.1:${port}/`;

async function main() {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const P = `http://127.0.0.1:${port}`;

  // ===== A. App đang chạy (đã ở trang đăng nhập, có bí mật trong bộ nhớ của trang); trình duyệt đưa softe://welcome/... tới: lần mở thứ hai chuyển cho app đang chạy =====
  const profile = fresh();
  const one = app(port, { profile });
  const first = await until(() => reports.find((r) => r.url === home(port)), 40000, 'trang đầu của app');
  check('app mở trang softe.ai (máy chủ giả) trong cửa sổ: có đuôi User-Agent softe-desktop/<bản> và ô cửa softeLocal', /softe-desktop\/\d+\.\d+\.\d+$/.test(first.ua) && first.bridge === 'object', `${first.ua.slice(-34)} bridge=${first.bridge}`);
  check('mọi yêu cầu của trang tới máy chủ mang X-Softe-Client của app máy tính (desktop-mac / desktop-win)', pagesOf().length > 0 && pagesOf().every((s) => /^desktop-(mac|win)$/.test(s.client)), JSON.stringify([...new Set(pagesOf().map((s) => s.client))]));

  const second = app(port, { profile, args: [`softe://welcome/persona?social=${CODE_A}`] });
  const persona = await until(() => reports.find((r) => r.url === `${P}/welcome/persona?social=${CODE_A}`), 30000, 'trang đổi mã mở trong app đang chạy');
  check('softe://welcome/persona?social=<mã> do lần mở thứ hai đưa tới: trang đổi mã mở trong CỬA SỔ ĐANG CÓ, mã nguyên văn', !!persona, persona && persona.url);
  await until(() => second.state.exited !== null, 15000, 'lần mở thứ hai thoát');
  check('lần mở thứ hai thoát ngay (không mở cửa sổ thứ hai); app đang chạy vẫn sống', second.state.exited === 0 && one.state.exited === null, `lần hai thoát với ${second.state.exited}`);
  check('bí mật (verifier) của cửa sổ còn nguyên khi trang đổi mã mở: sessionStorage cùng cửa sổ', persona.session === VERIFIER, `session=${persona.session ? 'có' : 'không'}`);
  check('bí mật cũng còn trong localStorage (bản dự phòng 10 phút cho lúc app phải mở lại)', persona.local === VERIFIER);

  await sleep(1800); // qua nhịp LINK_GAP_MS (1,5 giây): hai đường dẫn liền nhau bị coi là một
  const n1 = reports.length;
  const err = app(port, { profile, args: ['softe://welcome?error=access_denied&error_description=access_denied'] });
  const errPage = await until(() => reports.slice(n1).find((r) => r.url === `${P}/welcome?error=access_denied&error_description=access_denied`), 30000, 'trang đăng nhập với lý do lỗi');
  check('softe://welcome?error=access_denied (người dùng bấm Hủy ở Google / Apple) mở trang /welcome kèm lý do', !!errPage, errPage && errPage.url);
  await until(() => err.state.exited !== null, 15000, 'lần mở thứ ba thoát');

  // Đường dẫn xấu: không mở gì. Một lần mở thứ hai mang TẤT CẢ (app đọc từ cuối và lấy cái đúng đầu tiên: có cái nào bị nhận nhầm thì trang sẽ đổi).
  await sleep(1800);
  const bad = [
    'softe://welcome/persona?social=short', `softe://welcome/persona?social=${CODE_A}&social=${CODE_B}`, `softe://welcome/persona?social=${'a'.repeat(101)}`,
    `softe://welcome/persona?social=${CODE_A}%00`, `softe://welcome/persona/x?social=${CODE_A}`, `softe://WELCOME/persona?social=${CODE_A}`, `softe://welcome@evil.example/persona?social=${CODE_A}`,
    `softe://welcome:80/persona?social=${CODE_A}`, 'softe://welcome?error=evil', 'softe://welcome?error=access_denied&error_description=Has%20Space',
    'softe://welcome/../code', `softe://evil/persona?social=${CODE_A}`, 'softe://code/github?code=x', 'softe://code/NOT-A-UUID', 'https://evil.example/', 'file:///etc/passwd', 'javascript:alert(1)',
  ];
  const before = pagesOf().length; const reportsBefore = reports.length;
  const badRun = app(port, { profile, args: bad });
  await until(() => badRun.state.exited !== null, 15000, 'lần mở có đường dẫn xấu thoát');
  await sleep(2500);
  check(`${bad.length} đường dẫn xấu (mã ngắn / hai mã / quá dài / ký tự lạ / tên máy khác / cổng / đường dẫn lạ / không phải softe://): không trang nào được mở`, pagesOf().length === before && reports.length === reportsBefore, `${pagesOf().length - before} trang mới`);
  check('app đang chạy vẫn sống sau đường dẫn xấu', one.state.exited === null);
  one.stop();

  // ===== B. Nút Google / Apple của web: địa chỉ API của softe.ai là nơi KHÁC trang web, nên đi ra TRÌNH DUYỆT CỦA MÁY, cửa sổ app giữ nguyên =====
  const ext = app(port, { profile: fresh(), site: `${P}/?go=1` });
  await until(() => openedUrls().some((u) => u.startsWith('https://api.softe.ai/')), 40000, 'trình duyệt của máy được mở với link Google');
  const url = openedUrls().find((u) => u.startsWith('https://api.softe.ai/'));
  check('link Google (to=desktop, challenge) mở bằng trình duyệt của máy NGUYÊN VẸN (không bị cắt, không đổi)', url === GOOGLE, url);
  await sleep(1500);
  check('cửa sổ app không đi tới api.softe.ai (ở lại trang softe.ai)', !reports.some((r) => /api\.softe\.ai/.test(r.url || '')) && ext.state.exited === null);
  ext.stop();

  // ===== C. Mở lạnh: app chưa chạy, nhận softe://welcome/persona ngay lúc mở (Windows: dòng lệnh); trang đổi mã là trang ĐẦU TIÊN, không qua trang chủ =====
  const mark = seen.length;
  const cold = app(port, { profile: fresh(), args: [`softe://welcome/persona?social=${CODE_B}`] });
  const cp = await until(() => reports.find((r) => r.url === `${P}/welcome/persona?social=${CODE_B}`), 40000, 'mở lạnh với softe://welcome/persona');
  const firstPage = seen.slice(mark).find((s) => !s.path.startsWith('/v1/') && s.path !== '/favicon.ico');
  check('mở lạnh bằng softe://welcome/persona: trang ĐẦU TIÊN app tải là trang đổi mã (không qua trang chủ trước)', !!cp && firstPage && firstPage.path === `/welcome/persona?social=${CODE_B}`, firstPage && firstPage.path);
  cold.stop();
}

(async () => {
  let failed = false;
  try { await main(); } catch (e) { console.log(`LOI chạy thử: ${e.message}`); failed = true; }
  for (const c of children) { try { c.kill('SIGKILL'); } catch { /* đã thoát */ } }
  server.close();
  try { fs.rmSync(work, { recursive: true, force: true }); } catch { /* bỏ qua */ }
  const bad = results.filter(([, ok]) => !ok).length;
  console.log(`${results.length - bad}/${results.length} đạt`);
  process.exit(failed || bad ? 1 : 0);
})();
setTimeout(() => { console.log('QUA GIO'); process.exit(2); }, 240000).unref();
