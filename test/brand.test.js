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

test('màu: bông hoa năm cánh và nền, đúng định dạng, nền khớp màn chờ', () => {
  for (const set of Object.values(brand.PETALS)) { assert.strictEqual(set.length, 5); for (const c of set) assert.match(c, /^#[0-9A-F]{6}$/); }
  assert.strictEqual(shell.BACKGROUNDS.dark, brand.DARK_BG);
  assert.strictEqual(shell.BACKGROUNDS.light, brand.LIGHT_BG);
});

test('page.css dùng đúng màu của nhận diện (cánh hoa sáng / tối, chữ, nền)', () => {
  const darkAt = css.indexOf('prefers-color-scheme: dark');
  const lightPart = css.slice(0, darkAt); const darkPart = css.slice(darkAt);
  const g = (part) => [1, 2, 3, 4, 5].map((i) => new RegExp(`--g${i}:\\s*(#[0-9a-f]{6})`, 'i').exec(part)[1].toUpperCase());
  assert.deepStrictEqual(g(lightPart), [...brand.PETALS.light]);
  assert.deepStrictEqual(g(darkPart), [...brand.PETALS.dark]);
  assert.match(lightPart, new RegExp(`--text:\\s*${brand.INK.light}`, 'i')); assert.match(darkPart, new RegExp(`--text:\\s*${brand.INK.dark}`, 'i'));
  assert.match(lightPart, new RegExp(`--muted:\\s*${brand.MUTED.light}`, 'i')); assert.match(darkPart, new RegExp(`--muted:\\s*${brand.MUTED.dark}`, 'i'));
});

test('cùng màu với web (khi repo softe-fe nằm cạnh)', { skip: !fs.existsSync(WEB) }, () => {
  const web = fs.readFileSync(WEB, 'utf8');
  for (const c of [...brand.PETALS.dark, ...brand.PETALS.light, brand.DARK_BG, brand.LIGHT_BG]) assert.ok(web.toLowerCase().includes(c.toLowerCase()), `${c} có trong web`);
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

test('phiên bản 1.4.0 (web đọc `by: desktop/1.4.0` của cầu nối đọc PDF)', () => {
  assert.strictEqual(pkg.version, '1.4.0');
  assert.strictEqual(JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8')).version, '1.4.0');
});
