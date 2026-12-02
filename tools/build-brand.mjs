// Dựng bộ nhận diện của app máy tính từ MỘT nguồn (hình học và màu của logo hoa năm cánh của web: softe-fe coming-soon/index.html, tools/extra.css).
// Ra: build/icon.svg, icon.png (Windows / cửa sổ: tràn khung), icon-mac.png (Mac: có lề trong suốt như Big Sur), dmg-background.png (540x380),
// installer-sidebar.png (164x314; sau đó `python3 tools/png2bmp.py` đổi thành .bmp cho trình cài Windows). Cần Playwright (có sẵn Chromium): NODE_PATH=$(npm root -g) node tools/build-brand.mjs
// Không chạy khi `npm test` / CI (tệp đã dựng được commit). Phiên bản phông Be Vietnam Pro: src/pages/fonts (OFL).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

// Màu của bông hoa (tối) và nền: cùng số với web (tools/extra.css --g1..--g5, --hub-bg) và src/brand.js.
const { PETALS, DARK_BG } = require(path.join(ROOT, 'src', 'brand.js'));

const petals = (cx = 220, cy = 220) => PETALS.dark.map((c, i) =>
  `<ellipse cx="${cx}" cy="${cy - 67.5}" rx="41.25" ry="67.5" fill="${c}" fill-opacity="0.94" transform="rotate(${i * 72} ${cx} ${cy})"/>`).join('');

// Hoa nằm trong khung 440 (cánh cao 135, tâm 220,220) — đặt vào ô vuông `size` tại (x, y).
const flower = (x, y, size) => `<g transform="translate(${x} ${y}) scale(${size / 440})">
  <circle cx="220" cy="220" r="214" fill="url(#aura)"/>
  <g filter="url(#glow)">${petals()}</g>
  <circle cx="220" cy="220" r="6" fill="#fff" fill-opacity="0.9"/>
</g>`;

const defs = `<defs>
  <radialGradient id="aura" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#7CF2C8" stop-opacity="0.22"/><stop offset="0.6" stop-color="#8CC4FF" stop-opacity="0.07"/><stop offset="1" stop-color="#8CC4FF" stop-opacity="0"/></radialGradient>
  <filter id="glow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur in="SourceAlpha" stdDeviation="9" result="b"/><feFlood flood-color="#7CF2C8" flood-opacity="0.35"/><feComposite in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <radialGradient id="tl" cx="18%" cy="8%" r="75%"><stop offset="0" stop-color="#8CC4FF" stop-opacity="0.30"/><stop offset="1" stop-color="#8CC4FF" stop-opacity="0"/></radialGradient>
  <radialGradient id="br" cx="88%" cy="96%" r="70%"><stop offset="0" stop-color="#B3A6FF" stop-opacity="0.28"/><stop offset="1" stop-color="#B3A6FF" stop-opacity="0"/></radialGradient>
  <radialGradient id="bl" cx="6%" cy="92%" r="55%"><stop offset="0" stop-color="#7CF2C8" stop-opacity="0.16"/><stop offset="1" stop-color="#7CF2C8" stop-opacity="0"/></radialGradient>
  <linearGradient id="rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.34"/><stop offset="0.35" stop-color="#fff" stop-opacity="0.04"/><stop offset="1" stop-color="#fff" stop-opacity="0.10"/></linearGradient>
</defs>`;

// Ô nền: nền tối của web + ba vệt sáng (xanh dương, tím, bạc hà) + viền sáng mảnh như kính.
const tile = (x, y, s, r) => `<g>
  <rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${r}" fill="${DARK_BG}"/>
  <rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${r}" fill="url(#tl)"/>
  <rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${r}" fill="url(#br)"/>
  <rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${r}" fill="url(#bl)"/>
  <rect x="${x + 1.5}" y="${y + 1.5}" width="${s - 3}" height="${s - 3}" rx="${r - 1.5}" fill="none" stroke="url(#rim)" stroke-width="3"/>
</g>`;

const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs}${body}</svg>`;

// Biểu tượng Windows / cửa sổ: tràn khung, góc bo 22%. Biểu tượng Mac: ô 824 có lề 100 và bóng nhẹ (kiểu macOS Big Sur).
const iconWin = svg(1024, 1024, `${tile(0, 0, 1024, 226)}${flower(12, 12, 1000)}`);
const iconMac = svg(1024, 1024, `<filter id="sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#000" flood-opacity="0.38"/></filter>
  <g filter="url(#sh)">${tile(100, 100, 824, 186)}</g>${flower(109, 109, 806)}`);

// Phông nhúng thẳng vào trang dựng (Be Vietnam Pro, OFL: src/pages/fonts) để Chromium vẽ đúng chữ Việt.
const fontData = (f) => `data:font/ttf;base64,${fs.readFileSync(path.join(ROOT, 'src', 'pages', 'fonts', f)).toString('base64')}`;
const fontFaces = `@font-face { font-family: 'BVP'; src: url('${fontData('BeVietnamPro-SemiBold.ttf')}'); font-weight: 600; }
  @font-face { font-family: 'BVP'; src: url('${fontData('BeVietnamPro-Regular.ttf')}'); font-weight: 400; }`;

// Nền cửa sổ cài trên Mac (540x380): vệt sáng, hoa mờ ở giữa trên, mũi tên từ app sang Applications, một dòng chữ nhỏ.
const dmg = `<!doctype html><meta charset="utf-8"><style>
  ${fontFaces}
  html,body{margin:0;width:540px;height:380px;overflow:hidden;background:${DARK_BG};font-family:'BVP',sans-serif;color:#EEF4F3}
  body{background:radial-gradient(420px 300px at 8% -10%,rgba(140,196,255,.30),transparent 70%),radial-gradient(380px 280px at 96% 110%,rgba(179,166,255,.28),transparent 70%),radial-gradient(300px 220px at 0% 100%,rgba(124,242,200,.14),transparent 70%),${DARK_BG}}
  .brand{position:absolute;top:26px;left:0;right:0;text-align:center;font-weight:600;font-size:22px;letter-spacing:.2px;display:flex;align-items:center;justify-content:center;gap:10px}
  .brand svg{width:30px;height:30px}
  .hint{position:absolute;bottom:30px;left:0;right:0;text-align:center;font-size:13px;color:#A9BAB9}
  .arrow{position:absolute;left:215px;top:172px;width:110px;height:36px}
</style><body>
  <div class="brand"><svg viewBox="0 0 440 440">${petals()}</svg><span>softe.ai</span></div>
  <svg class="arrow" viewBox="0 0 110 36" fill="none" stroke="#7CF2C8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity=".85"><path d="M6 18h92M82 5l16 13-16 13"/></svg>
  <div class="hint">Kéo Softe vào Applications &nbsp;·&nbsp; Drag Softe to Applications</div>
</body>`;

const sidebar = `<!doctype html><meta charset="utf-8"><style>
  ${fontFaces}
  html,body{margin:0;width:164px;height:314px;overflow:hidden;font-family:'BVP',sans-serif;color:#EEF4F3}
  body{background:radial-gradient(240px 200px at 0% 0%,rgba(140,196,255,.34),transparent 70%),radial-gradient(220px 200px at 100% 100%,rgba(179,166,255,.30),transparent 70%),${DARK_BG};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px}
  svg{width:92px;height:92px} span{font-weight:600;font-size:19px}
</style><body><svg viewBox="0 0 440 440">${petals()}<circle cx="220" cy="220" r="6" fill="#fff" fill-opacity=".9"/></svg><span>softe.ai</span></body>`;

const out = (...p) => path.join(ROOT, ...p);
fs.writeFileSync(out('build', 'icon.svg'), iconWin);

const browser = await chromium.launch();
try {
  const shot = async (html, w, h, file, transparent = false, scale = 1) => {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
    await page.setContent(html);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: file, omitBackground: transparent, clip: { x: 0, y: 0, width: w, height: h } });
    await page.close();
  };
  const wrap = (s) => `<!doctype html><html><body style="margin:0;background:transparent">${s}</body></html>`;
  await shot(wrap(iconWin), 1024, 1024, out('build', 'icon.png'), true);
  await shot(wrap(iconMac), 1024, 1024, out('build', 'icon-mac.png'), true);
  await shot(dmg, 540, 380, out('build', 'dmg-background.png'));
  await shot(sidebar, 164, 314, out('build', 'installer-sidebar.png'));
} finally { await browser.close(); }
console.log('Đã dựng build/icon.png, icon-mac.png, dmg-background.png, installer-sidebar.png');
