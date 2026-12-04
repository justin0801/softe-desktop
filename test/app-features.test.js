'use strict';
// Nhớ cỡ cửa sổ, tải tệp về, Quay lại / Tiến tới: hàm thuần và main.js chạy với Electron giả.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const windowstate = require('../src/windowstate');
const downloads = require('../src/downloads');
const { bootMain, SITE_URL } = require('./main-harness');

const fsWith = (files = {}, writes = []) => ({
  readFileSync: (f) => { if (!(f in files)) throw new Error('không có tệp'); return files[f]; },
  writeFileSync: (f, text, o) => { writes.push({ f, text, o }); },
});

test('nhớ cửa sổ: mở lại đúng chỗ cũ, nhưng không ngoài màn hình và không nhỏ hơn mức tối thiểu', () => {
  const one = [{ x: 0, y: 0, width: 1920, height: 1080 }];
  const two = [...one, { x: 1920, y: 0, width: 1280, height: 1024 }];
  assert.deepStrictEqual(windowstate.boundsFor(null, one), { width: 1280, height: 860 });
  assert.deepStrictEqual(windowstate.boundsFor({ x: 100, y: 80, width: 1400, height: 900 }, one), { x: 100, y: 80, width: 1400, height: 900 });
  assert.deepStrictEqual(windowstate.boundsFor({ x: 2100, y: 40, width: 1000, height: 700 }, two), { x: 2100, y: 40, width: 1000, height: 700 }, 'màn hình phụ còn cắm');
  const gone = windowstate.boundsFor({ x: 2100, y: 40, width: 1000, height: 700 }, one);
  assert.ok(!('x' in gone) && !('y' in gone), 'màn hình phụ đã rút: để hệ điều hành đặt ở giữa');
  assert.deepStrictEqual(windowstate.boundsFor({ x: 0, y: 0, width: 300, height: 200 }, one), { x: 0, y: 0, width: 900, height: 600 });
  assert.deepStrictEqual(windowstate.boundsFor({ x: 0, y: 0, width: 9000, height: 9000 }, one), { x: 0, y: 0, width: 1920, height: 1080 });
  assert.deepStrictEqual(windowstate.boundsFor({ width: 1000, height: 700 }, []), { width: 1000, height: 700 });
});

test('nhớ cửa sổ: đọc / ghi tệp trong thư mục dữ liệu của app, tệp hỏng hay lạ thì về mặc định, không ném lỗi', () => {
  assert.strictEqual(windowstate.read('/d/w.json', fsWith()), null, 'chưa có tệp');
  assert.strictEqual(windowstate.read('/d/w.json', fsWith({ '/d/w.json': '{hỏng' })), null);
  assert.strictEqual(windowstate.read('/d/w.json', fsWith({ '/d/w.json': 'x'.repeat(10000) })), null);
  assert.strictEqual(windowstate.read('/d/w.json', fsWith({ '/d/w.json': JSON.stringify({ width: 'rộng', height: 5 }) })), null);
  assert.deepStrictEqual(windowstate.read('/d/w.json', fsWith({ '/d/w.json': JSON.stringify({ x: 10, y: 20, width: 1000, height: 700, maximized: true, extra: 'x' }) })), { x: 10, y: 20, width: 1000, height: 700, maximized: true });
  const writes = [];
  assert.strictEqual(windowstate.write('/d/w.json', fsWith({}, writes), { x: 1, y: 2, width: 1000, height: 700, maximized: false, secret: 'x' }), true);
  assert.deepStrictEqual(Object.keys(JSON.parse(writes[0].text)).sort(), ['height', 'maximized', 'width', 'x', 'y']);
  assert.strictEqual(writes[0].o.mode, 0o600);
  assert.strictEqual(windowstate.write('/d/w.json', fsWith({}, writes), { width: 0, height: 0 }), false);
  assert.strictEqual(windowstate.write('/d/w.json', { writeFileSync() { throw new Error('đầy đĩa'); } }, { width: 1000, height: 700 }), false);
});

test('tải tệp: tên an toàn (đường dẫn, ký tự điều khiển, tên thiết bị Windows, quá dài), không ghi đè tệp cũ', () => {
  assert.strictEqual(downloads.safeName('bao-cao.pdf'), 'bao-cao.pdf');
  assert.strictEqual(downloads.safeName('Báo cáo doanh thu.xlsx'), 'Báo cáo doanh thu.xlsx', 'giữ chữ Việt');
  assert.strictEqual(downloads.safeName('../../etc/passwd'), 'passwd');
  assert.strictEqual(downloads.safeName('C:\\Windows\\System32\\x.dll'), 'x.dll');
  assert.strictEqual(downloads.safeName('a\u0000b\u202Ec.pdf'), 'abc.pdf');
  assert.strictEqual(downloads.safeName('...ẩn.txt'), 'ẩn.txt');
  assert.strictEqual(downloads.safeName('a<b>:c|d?.txt'), 'abcd.txt');
  assert.strictEqual(downloads.safeName('CON.txt'), '_CON.txt');
  assert.strictEqual(downloads.safeName('nul'), '_nul');
  for (const empty of ['', '   ', '...', undefined, null, 5]) assert.strictEqual(downloads.safeName(empty), 'softe-file');
  const long = downloads.safeName(`${'a'.repeat(300)}.docx`);
  assert.ok(long.length <= downloads.MAX_NAME && long.endsWith('.docx'));
  const taken = new Set([path.join('/d', 'x.pdf'), path.join('/d', 'x (1).pdf')]);
  assert.strictEqual(downloads.uniquePath('/d', 'x.pdf', (f) => taken.has(f)), path.join('/d', 'x (2).pdf'));
  assert.strictEqual(downloads.uniquePath('/d', 'y.pdf', (f) => taken.has(f)), path.join('/d', 'y.pdf'));
  assert.strictEqual(downloads.uniquePath('/d', 'khong-duoi', (f) => f === path.join('/d', 'khong-duoi')), path.join('/d', 'khong-duoi (1)'));
  assert.strictEqual(downloads.progress(50, 100), 0.5);
  assert.strictEqual(downloads.progress(5, 0), -1);
  assert.strictEqual(downloads.progress(500, 100), 1);
});

test('tải tệp: tên hiểm (đổi chiều chữ, tên thiết bị Windows biến thể, lối tắt / chương trình) bị vô hiệu; không bao giờ ghi đè tệp đã có', () => {
  const name = downloads.safeName;
  // đổi chiều chữ và ký tự định dạng vô hình: bỏ hết (U+2066-2069, 061C, 200B-200F, 202A-202E, 2060-206F, FEFF), nên "gpj.exe" không đọc ngược thành "exe.jpg"
  assert.strictEqual(name('report\u2067gpj.exe'), 'reportgpj.exe.download');
  assert.strictEqual(name('x\u2066.pdf\u2069.txt'), 'x.pdf.txt');
  for (const ch of ['\u061c', '\u2066', '\u2067', '\u2068', '\u2069', '\u200b', '\u200e', '\u202e', '\u2060', '\u206a', '\ufeff', '\u2028', '\u2029']) assert.strictEqual(name(`a${ch}b.pdf`), 'ab.pdf', JSON.stringify(ch));
  // tên thiết bị: theo phần trước dấu chấm ĐẦU TIÊN, bỏ dấu cách cuối, cả số mũ và CONIN$ / CLOCK$
  for (const dev of ['CON.tar.gz', 'con .txt', 'Nul.a.b', 'aux', 'PRN.', 'COM1.txt', 'com0', 'LPT9.x.y', 'COM\u00b9.txt', 'lpt\u00b2', 'COM\u00b3.a', 'CONIN$.txt', 'conout$', 'CLOCK$'])
    assert.ok(name(dev).startsWith('_'), `${dev} -> ${name(dev)}`);
  for (const fine of ['console.txt', 'communication.txt', 'com10.txt', 'auxiliary.pdf', 'nullable.csv', 'my.con.txt', 'lpt.txt']) assert.strictEqual(name(fine), fine, fine);
  // chạy được / lối tắt / mở được bằng một cú bấm đúp: thêm ".download" (dữ liệu còn nguyên, không chạy bằng bấm đúp); chỉ xét phần mở rộng CUỐI, không phân biệt chữ hoa
  for (const bad of ['setup.exe', 'SETUP.EXE', 'a.msi', 'x.bat', 'x.cmd', 'x.scr', 'x.pif', 'x.lnk', 'x.url', 'x.scf', 'x.library-ms', 'x.search-ms', 'x.vbs', 'x.ps1', 'x.hta', 'x.reg', 'x.jar', 'x.app', 'x.command', 'x.pkg', 'x.iso', 'x.msix', 'hoa-don.pdf.exe', 'a.txt:evil.exe'])
    assert.ok(name(bad).endsWith('.download'), `${bad} -> ${name(bad)}`);
  assert.strictEqual(name('a.exe.download'), 'a.exe.download', 'đã vô hiệu rồi thì giữ nguyên');
  assert.strictEqual(name('.url'), 'url', 'không có tên thì dấu chấm đầu bị bỏ, không còn phần mở rộng');
  for (const fine of ['bao-cao.pdf', 'a.docx', 'b.xlsx', 'c.pptx', 'd.csv', 'e.md', 'f.txt', 'g.zip', 'h.mp4', 'i.png', 'j.jpg', 'k.wav', 'l.json', 'm.html', 'n.py', 'o.js', 'p.dll', 'q.exe.txt']) assert.strictEqual(name(fine), fine, fine);
  const long = name(`${'b'.repeat(300)}.exe`);
  assert.ok(long.length <= downloads.MAX_NAME + '.download'.length && long.endsWith('.exe.download'), 'tên dài: phần mở rộng nguy hiểm không bị cắt mất để lọt');
  assert.ok([...downloads.RISKY].every((x) => /^[a-z0-9-]+$/.test(x)), 'danh sách chỉ gồm chữ thường');
  // ghi đè: không bao giờ trả đường dẫn đang có tệp
  const taken = new Set([path.join('/d', 'a.pdf')]); for (let i = 1; i < 1000; i += 1) taken.add(path.join('/d', `a (${i}).pdf`));
  const got = downloads.uniquePath('/d', 'a.pdf', (f) => taken.has(f), () => 'zz');
  assert.ok(got && !taken.has(got), `hết 999 số vẫn ra tên mới: ${got}`);
  assert.strictEqual(downloads.uniquePath('/d', 'a.pdf', () => true), null, 'đâu cũng trùng: trả null (Electron hỏi người dùng), không trả tệp đang có');
});

function fakeItem(name, total = 100) {
  const handlers = {};
  return { saved: null, getFilename: () => name, setSavePath(p) { this.saved = p; }, getReceivedBytes: () => 40, getTotalBytes: () => total, isPaused: () => false,
           on(ev, fn) { handlers[ev] = fn; }, once(ev, fn) { handlers[ev] = fn; }, handlers };
}

test('main.js: tải tệp lưu thẳng vào Tải xuống bằng tên an toàn, hiện tiến độ, báo khi xong (không mở tệp)', () => {
  const m = bootMain({ platform: 'win32' });
  const item = fakeItem('../bao-cao?.pdf');
  m.session.defaultSession.emit('will-download', {}, item);
  assert.strictEqual(item.saved, path.join('/home/test/downloads', 'bao-cao.pdf'));
  item.handlers.updated({}, 'progressing');
  assert.deepStrictEqual(m.progress.at(-1), 0.4);
  item.handlers.done({}, 'completed');
  assert.strictEqual(m.progress.at(-1), -1, 'hết tiến độ');
  const note = m.events.find((e) => e[0] === 'notification')[1];
  assert.strictEqual(note.title, 'Đã tải xong');
  assert.ok(note.body.startsWith('bao-cao.pdf'));
  assert.deepStrictEqual(m.opened, [], 'app không mở tệp tải về');
  assert.deepStrictEqual(m.externals, []);
  const before = m.events.length;
  const c = fakeItem('a.pdf'); m.session.defaultSession.emit('will-download', {}, c); c.handlers.done({}, 'cancelled');
  assert.ok(!m.events.slice(before).some((e) => e[0] === 'notification'), 'hủy: im lặng');
  const bad = fakeItem('b.pdf'); m.session.defaultSession.emit('will-download', {}, bad); bad.handlers.done({}, 'interrupted');
  assert.strictEqual(m.events.filter((e) => e[0] === 'notification').at(-1)[1].title, 'Không tải được tệp');
});

test('main.js: cửa sổ mở ở cỡ mặc định, nhớ cỡ khi đóng và mở lại đúng cỡ đó', () => {
  const m = bootMain({ platform: 'win32' });
  assert.strictEqual(m.w.options.width, 1280); assert.strictEqual(m.w.options.height, 860);
  assert.strictEqual(m.w.options.minWidth, 900); assert.strictEqual(m.w.options.minHeight, 600);
  m.w.getNormalBounds = () => ({ x: 50, y: 60, width: 1400, height: 900 });
  m.w.isMaximized = () => false;
  m.w.emit('close');
  const saved = windowstate.read(path.join(m.userData, windowstate.NAME), require('node:fs'));
  assert.deepStrictEqual(saved, { x: 50, y: 60, width: 1400, height: 900, maximized: false });
  m.w.gone = true; m.w.emit('closed');
  m.app.emit('activate');
  assert.deepStrictEqual([m.w.options.x, m.w.options.y, m.w.options.width, m.w.options.height], [50, 60, 1400, 900]);
});

test('main.js: Quay lại / Tiến tới chỉ tới trang softe.ai, không bao giờ về màn chờ hay trang mất mạng của app', () => {
  const m = bootMain({ platform: 'win32' });
  m.finish('file:///app/src/pages/splash.html#vi'); m.navigate(`${SITE_URL}/chat`);
  const entries = [{ url: 'file:///app/src/pages/splash.html#vi' }, { url: `${SITE_URL}/chat` }, { url: `${SITE_URL}/files` }, { url: 'file:///app/src/pages/offline.vi.html' }];
  let active = 2; const moves = [];
  m.wc.navigationHistory = { getActiveIndex: () => active, getEntryAtIndex: (i) => entries[i], goToOffset: (d) => { moves.push(d); active += d; } };
  const go = m.menu.find((x) => x.label === 'Đi tới').submenu;
  const back = go.find((i) => i.label === 'Quay lại'); const fwd = go.find((i) => i.label === 'Tiến tới');
  back.click(); assert.deepStrictEqual(moves, [-1], '/files → /chat');
  back.click(); assert.deepStrictEqual(moves, [-1], '/chat → màn chờ: không đi');
  fwd.click(); assert.deepStrictEqual(moves, [-1, 1]);
  active = 2; fwd.click(); assert.deepStrictEqual(moves, [-1, 1], '/files → trang mất mạng: không đi');
  m.wc.navigationHistory = undefined; back.click();                       // Electron cũ không có lịch sử: không lỗi
});
