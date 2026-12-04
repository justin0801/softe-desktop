'use strict';
// Nhận diện của app máy tính: màu cùng số với web, biểu tượng và ảnh của trình cài đặt đúng cỡ, tên công ty đúng, và khớp page.css / shell.BACKGROUNDS.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const brand = require('../src/brand');
const shell = require('../src/shell');

const ROOT = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(ROOT, 'src', 'pages', 'page.css'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const WEB = path.join(ROOT, '..', 'softe-fe', 'tools', 'extra.css');

// Kích thước PNG / BMP đọc từ tiêu đề tệp (không cần thư viện).
const png = (f) => { const b = fs.readFileSync(path.join(ROOT, 'build', f)); assert.strictEqual(b.toString('latin1', 1, 4), 'PNG', f); return [b.readUInt32BE(16), b.readUInt32BE(20), b[25]]; };
const bmp = (f) => { const b = fs.readFileSync(path.join(ROOT, 'build', f)); assert.strictEqual(b.toString('latin1', 0, 2), 'BM'); return [b.readInt32LE(18), b.readInt32LE(22), b.readUInt16LE(28)]; };

test('màu: dải logo xanh ngọc sang tím, nền, nút chính; đúng định dạng; nền khớp màn chờ', () => {
  for (const set of Object.values(brand.STEPS)) { assert.strictEqual(set.length, 5); for (const c of set) assert.match(c, /^#[0-9A-F]{6}$/); }
  for (const c of Object.values(brand.COLORS)) assert.match(c, /^#[0-9A-F]{6}$/);
  assert.deepStrictEqual(Object.keys(brand.COLORS), ['cyan', 'blue', 'violet', 'black', 'white']);
  assert.strictEqual(shell.BACKGROUNDS.dark, brand.DARK_BG);
  assert.strictEqual(shell.BACKGROUNDS.light, brand.LIGHT_BG);
});

test('page.css dùng đúng màu của nhận diện (nền, chữ, nút chính, vòng tiêu điểm) ở cả hai giao diện', () => {
  const darkAt = css.indexOf('prefers-color-scheme: dark');
  const lightPart = css.slice(0, darkAt); const darkPart = css.slice(darkAt);
  const v = (part, name) => new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(part)[1].toUpperCase();
  assert.strictEqual(v(lightPart, '--bg'), brand.LIGHT_BG); assert.strictEqual(v(darkPart, '--bg'), brand.DARK_BG);
  assert.strictEqual(v(lightPart, '--text'), brand.INK.light); assert.strictEqual(v(darkPart, '--text'), brand.INK.dark);
  assert.strictEqual(v(lightPart, '--muted'), brand.MUTED.light); assert.strictEqual(v(darkPart, '--muted'), brand.MUTED.dark);
  // nút chính: MỘT màu ở cả hai giao diện (như web), chữ trên nút đen xanh; chữ / vòng nhấn khác nhau theo giao diện
  for (const part of [lightPart, darkPart]) { assert.strictEqual(v(part, '--btn'), brand.BUTTON.bg); assert.strictEqual(v(part, '--btn-ink'), brand.BUTTON.ink); }
  assert.strictEqual(v(lightPart, '--focus'), brand.ACCENT.light); assert.strictEqual(v(darkPart, '--focus'), brand.ACCENT.dark);
  assert.ok(!/--g[1-5]\s*:/.test(css), 'không còn bảng màu bông hoa cũ');
  assert.ok(!/\.p[1-5]\s*\{|\.core\s*\{/.test(css), 'không còn kiểu của bông hoa cũ');
});

test('cùng màu với web (khi repo softe-fe nằm cạnh)', { skip: !fs.existsSync(WEB) }, () => {
  const web = fs.readFileSync(WEB, 'utf8');
  const lower = web.toLowerCase();
  for (const c of [...brand.STEPS.dark, ...brand.STEPS.light, brand.DARK_BG, brand.LIGHT_BG, brand.BUTTON.bg, brand.ACCENT.light, ...Object.values(brand.COLORS)]) assert.ok(lower.includes(c.toLowerCase()), `${c} có trong web`);
  // năm bước của dải màu: đúng --g1..--g5 của giao diện tối và sáng
  const steps = [...web.matchAll(/--g1:\s*(#[0-9a-fA-F]{6});\s*--g2:\s*(#[0-9a-fA-F]{6});\s*--g3:\s*(#[0-9a-fA-F]{6});\s*--g4:\s*(#[0-9a-fA-F]{6});\s*--g5:\s*(#[0-9a-fA-F]{6})/g)].map((m) => m.slice(1).map((c) => c.toUpperCase()));
  assert.ok(steps.some((a) => JSON.stringify(a) === JSON.stringify([...brand.STEPS.dark])), 'dải màu tối đúng như web');
  assert.ok(steps.some((a) => JSON.stringify(a) === JSON.stringify([...brand.STEPS.light])), 'dải màu sáng đúng như web');
});

const WEB_BRAND = path.join(ROOT, '..', 'softe-fe', 'public', 'brand');
test('tệp logo chép NGUYÊN từ web (khi repo softe-fe nằm cạnh): biểu tượng, chữ S, logo tối và sáng', { skip: !fs.existsSync(WEB_BRAND) }, () => {
  for (const [from, to] of [['softe-app-dark.svg', 'build/icon.svg'], ['softe-mark.svg', 'build/mark.svg'], ['softe-logo-dark.svg', 'src/pages/logo-dark.svg'], ['softe-logo-light.svg', 'src/pages/logo-light.svg']]) {
    assert.strictEqual(fs.readFileSync(path.join(ROOT, to), 'utf8'), fs.readFileSync(path.join(WEB_BRAND, from), 'utf8'), `${to} phải giống ${from} của web (cách chép ở đầu tools/build-brand.mjs)`);
  }
});

test('ba trang riêng của app dùng logo mới (chọn theo giao diện), không còn bông hoa cũ', () => {
  for (const f of ['splash.html', 'offline.vi.html', 'offline.en.html']) {
    const html = fs.readFileSync(path.join(ROOT, 'src', 'pages', f), 'utf8');
    assert.match(html, /<source srcset="logo-dark\.svg" media="\(prefers-color-scheme: dark\)">/, f);
    assert.match(html, /<img class="logo" src="logo-light\.svg"[^>]* alt="softe\.ai">/, f);
    assert.ok(!/<ellipse|class="mark"|class="word"/.test(html), `${f} không còn bông hoa cũ`);
  }
  for (const f of ['logo-dark.svg', 'logo-light.svg']) {
    const svg = fs.readFileSync(path.join(ROOT, 'src', 'pages', f), 'utf8');
    assert.ok(svg.startsWith('<svg') && !/<script|href=|https?:\/\/(?!www\.w3\.org)/i.test(svg), `${f}: SVG thuần, không script, không liên kết`);
  }
});

test('biểu tượng và ảnh của trình cài đặt đúng cỡ', () => {
  assert.deepStrictEqual(png('icon.png').slice(0, 2), [1024, 1024]);
  assert.deepStrictEqual(png('icon-mac.png').slice(0, 2), [1024, 1024]);
  assert.deepStrictEqual(png('dmg-background.png').slice(0, 2), [540, 380], 'bằng cỡ cửa sổ cài trên Mac (package.json build.dmg.window)');
  assert.deepStrictEqual(bmp('installer-sidebar.bmp'), [164, 314, 24], 'NSIS chỉ nhận BMP 24 bit 164x314');
  assert.deepStrictEqual(pkg.build.dmg.window, { width: 540, height: 380 });
  assert.strictEqual(pkg.build.nsis.installerSidebar, 'build/installer-sidebar.bmp');
  assert.ok(fs.existsSync(path.join(ROOT, 'build', 'icon.svg')), 'nguồn vẽ của biểu tượng');
});

test('tên công ty trong gói: CÔNG TY TNHH NEXT VISION CAPITAL VIỆT NAM (không còn tên cũ)', () => {
  assert.strictEqual(pkg.author, brand.COMPANY);
  assert.ok(pkg.build.copyright.includes(brand.COMPANY));
  for (const f of ['package.json', 'README.md', 'CLAUDE.md']) assert.ok(!/QATA/i.test(fs.readFileSync(path.join(ROOT, f), 'utf8')), `${f} không còn tên công ty cũ`);
});

test('số phiên bản trong package.json và package-lock.json khớp nhau', () => {
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8')).version, pkg.version);
});
