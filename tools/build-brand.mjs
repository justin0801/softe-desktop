// Dựng bộ nhận diện của app máy tính từ các tệp SVG của logo chữ S (chép NGUYÊN từ web: softe-fe public/brand/softe-*.svg; cách chép ở cuối tệp này).
// Ra: build/icon.png (Windows / cửa sổ: tràn khung), icon-mac.png (Mac: có lề trong suốt như Big Sur), dmg-background.png (540x380),
// installer-sidebar.png (164x314; sau đó `python3 tools/png2bmp.py` đổi thành .bmp cho trình cài Windows). Cần Playwright (có sẵn Chromium): NODE_PATH=$(npm root -g) node tools/build-brand.mjs
// Không chạy khi `npm test` / CI (tệp đã dựng được commit). Phông Be Vietnam Pro: src/pages/fonts (OFL). Màu: src/brand.js (cùng số với web).
//
// Nguồn (đều là tệp của web, không sửa tay; test/brand.test.js so với web khi softe-fe nằm cạnh):
//   build/icon.svg            = softe-app-dark.svg   (ô vuông bo góc có chữ S: biểu tượng của app)
//   build/mark.svg            = softe-mark.svg       (chữ S riêng)
//   src/pages/logo-dark.svg   = softe-logo-dark.svg  (chữ S + softe.ai, cho nền tối)
//   src/pages/logo-light.svg  = softe-logo-light.svg (cho nền sáng)
// Cập nhật khi web đổi logo:  for f in "softe-app-dark:build/icon" "softe-mark:build/mark" "softe-logo-dark:src/pages/logo-dark" "softe-logo-light:src/pages/logo-light"; do cp ../softe-fe/public/brand/${f%%:*}.svg ${f##*:}.svg; done
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { DARK_BG, COLORS, INK, MUTED, BUTTON } = require(path.join(ROOT, 'src', 'brand.js'));

const uri = (...p) => `data:image/svg+xml;base64,${fs.readFileSync(path.join(ROOT, ...p)).toString('base64')}`;
const ICON = uri('build', 'icon.svg');
const MARK = uri('build', 'mark.svg');
const LOGO = uri('src', 'pages', 'logo-dark.svg');

// Biểu tượng Windows / cửa sổ: tràn khung (ô của web đã bo góc sẵn). Biểu tượng Mac: ô 824 có lề 100 và bóng nhẹ (kiểu macOS Big Sur).
const iconWin = `<img src="${ICON}" width="1024" height="1024" style="display:block">`;
const iconMac = `<div style="position:relative;width:1024px;height:1024px"><img src="${ICON}" width="824" height="824" style="position:absolute;left:100px;top:100px;filter:drop-shadow(0 14px 16px rgba(0,0,0,.38))"></div>`;

// Phông nhúng thẳng vào trang dựng (Be Vietnam Pro, OFL: src/pages/fonts) để Chromium vẽ đúng chữ Việt.
const fontData = (f) => `data:font/ttf;base64,${fs.readFileSync(path.join(ROOT, 'src', 'pages', 'fonts', f)).toString('base64')}`;
const fontFaces = `@font-face { font-family: 'BVP'; src: url('${fontData('BeVietnamPro-SemiBold.ttf')}'); font-weight: 600; }
  @font-face { font-family: 'BVP'; src: url('${fontData('BeVietnamPro-Regular.ttf')}'); font-weight: 400; }`;

// Nền tối của web với hai vệt sáng của logo: xanh ngọc ở góc trên trái, tím ở góc dưới phải, một chút xanh dương.
const glows = (w, h) => `radial-gradient(${Math.round(w * 0.9)}px ${Math.round(h * 0.8)}px at 6% -8%, rgba(0,229,255,.24), transparent 70%), radial-gradient(${Math.round(w * 0.8)}px ${Math.round(h * 0.75)}px at 98% 112%, rgba(122,0,255,.34), transparent 70%), radial-gradient(${Math.round(w * 0.6)}px ${Math.round(h * 0.6)}px at 0% 104%, rgba(0,119,255,.16), transparent 70%), ${DARK_BG}`;

// Nền cửa sổ cài trên Mac (540x380): vệt sáng, logo ở giữa trên, mũi tên từ app sang Applications, một dòng chữ nhỏ.
const dmg = `<!doctype html><meta charset="utf-8"><style>
  ${fontFaces}
  html,body{margin:0;width:540px;height:380px;overflow:hidden;background:${DARK_BG};font-family:'BVP',sans-serif;color:${INK.dark}}
  body{background:${glows(540, 380)}}
  .brand{position:absolute;top:30px;left:0;right:0;display:flex;justify-content:center}
  .brand img{width:150px;height:auto;display:block}
  .hint{position:absolute;bottom:30px;left:0;right:0;text-align:center;font-size:13px;color:${MUTED.dark}}
  .arrow{position:absolute;left:215px;top:172px;width:110px;height:36px}
</style><body>
  <div class="brand"><img src="${LOGO}" alt=""></div>
  <svg class="arrow" viewBox="0 0 110 36" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity=".9"><defs><linearGradient id="ar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${COLORS.cyan}"/><stop offset="1" stop-color="#8E8BFF"/></linearGradient></defs><path d="M6 18h92M82 5l16 13-16 13" stroke="url(#ar)"/></svg>
  <div class="hint">Kéo Softe vào Applications &nbsp;·&nbsp; Drag Softe to Applications</div>
</body>`;

// Ảnh bên của trình cài đặt Windows (164x314): chữ S lớn và chữ softe.ai bên dưới. Tệp logo của web là chữ S + chữ liền nhau, nên chữ được lấy bằng cách cắt phần
// bên phải của logo (chữ bắt đầu ở x = 743,75 trên bề rộng 3963,59 của khung vẽ): không vẽ lại và không có chữ S thứ hai.
const WORD_FROM = 743.75; const LOGO_W = 3963.59; const LOGO_H = 940;
const wordW = 124; const k = wordW / (LOGO_W - WORD_FROM);
const sidebar = `<!doctype html><meta charset="utf-8"><style>
  ${fontFaces}
  html,body{margin:0;width:164px;height:314px;overflow:hidden;font-family:'BVP',sans-serif;color:${INK.dark}}
  body{background:${glows(164, 314)};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px}
  .mark{width:104px;height:104px;display:block}
  .word{width:${wordW}px;height:${(LOGO_H * k).toFixed(2)}px;background:url('${LOGO}') ${(100).toFixed(0)}% 50% / ${(LOGO_W * k).toFixed(2)}px ${(LOGO_H * k).toFixed(2)}px no-repeat}
</style><body><img class="mark" src="${MARK}" alt=""><div class="word"></div></body>`;

const out = (...p) => path.join(ROOT, ...p);
const browser = await chromium.launch();
try {
  const shot = async (html, w, h, file, transparent = false, scale = 1) => {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
    await page.setContent(html);
    await page.evaluate(() => Promise.all([document.fonts.ready, ...Array.from(document.images, (i) => (i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r; })))]));
    await page.screenshot({ path: file, omitBackground: transparent, clip: { x: 0, y: 0, width: w, height: h } });
    await page.close();
  };
  const wrap = (s) => `<!doctype html><html><body style="margin:0;background:transparent">${s}</body></html>`;
  await shot(wrap(iconWin), 1024, 1024, out('build', 'icon.png'), true);
  await shot(wrap(iconMac), 1024, 1024, out('build', 'icon-mac.png'), true);
  await shot(dmg, 540, 380, out('build', 'dmg-background.png'));
  await shot(sidebar, 164, 314, out('build', 'installer-sidebar.png'));
} finally { await browser.close(); }
console.log(`Đã dựng build/icon.png, icon-mac.png, dmg-background.png, installer-sidebar.png (nút chính ${BUTTON.bg})`);
