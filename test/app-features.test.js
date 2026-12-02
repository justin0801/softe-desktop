'use strict';
// Cài đặt của app, nhớ cửa sổ, tải tệp về, Quay lại / Tiến tới, menu "Xử lý trên máy này": hàm thuần và main.js chạy với Electron giả.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const settings = require('../src/settings');
const windowstate = require('../src/windowstate');
const downloads = require('../src/downloads');
const { bootMain, SITE_URL } = require('./main-harness');

test('cài đặt: mặc định luôn dùng máy chủ; giá trị lạ, tệp hỏng, quá lớn đều về mặc định, không ném lỗi', () => {
  assert.deepStrictEqual(settings.normalize(null), { local: 'server', window: null });
  assert.deepStrictEqual(settings.normalize({ local: 'auto' }).local, 'auto');
  for (const bad of ['', 'x', 5, [], { local: 'ON' }]) assert.strictEqual(settings.normalize(bad).local, 'server');
  assert.strictEqual(settings.normalize({ window: { width: 1000, height: 700, x: 'a', y: 3.5 } }).window.x, null);
  assert.strictEqual(settings.normalize({ window: { width: 'rộng', height: 700 } }).window, null);
  assert.deepStrictEqual(settings.load('/x', () => { throw new Error('không có tệp'); }), settings.normalize(null));
  assert.deepStrictEqual(settings.load('/x', () => '{hỏng'), settings.normalize(null));
  assert.deepStrictEqual(settings.load('/x', () => 'x'.repeat(100000)), settings.normalize(null));
  assert.strictEqual(settings.load('/x', () => JSON.stringify({ local: 'auto' })).local, 'auto');
});

test('cài đặt: ghi vào đúng tệp, chỉ hai trường, lỗi ghi không làm gì', () => {
  let wrote = null;
  assert.strictEqual(settings.save('/data', { local: 'auto', secret: 'x', window: null }, (f, text, o) => { wrote = { f, body: JSON.parse(text), o }; }), true);
  assert.strictEqual(wrote.f, path.join('/data', 'settings.json'));
  assert.deepStrictEqual(Object.keys(wrote.body).sort(), ['local', 'window']);
  assert.strictEqual(wrote.o.mode, 0o600);
  assert.strictEqual(settings.save('/data', {}, () => { throw new Error('đầy đĩa'); }), false);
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

function fakeItem(name, total = 100) {
  const handlers = {};
  return Object.assign({ saved: null, getFilename: () => name, setSavePath(p) { this.saved = p; }, getReceivedBytes: () => 40, getTotalBytes: () => total, isPaused: () => false,
    on(ev, fn) { handlers[ev] = fn; }, once(ev, fn) { handlers[ev] = fn; } }, { handlers });
}

test('main.js: tải tệp lưu thẳng vào Tải xuống bằng tên an toàn, hiện tiến độ, báo khi xong (không mở tệp)', () => {
  const m = bootMain({ platform: 'win32' });
  const item = fakeItem('../bao-cao?.pdf');
  m.session.defaultSession.emit('will-download', {}, item);
  assert.strictEqual(item.saved, path.join('/home/test/downloads', 'bao-cao.pdf'));
  item.handlers.updated({}, 'progressing');
  assert.deepStrictEqual(m.events.filter((e) => e[0] === 'progress').at(-1), ['progress', 0.4]);
  item.handlers.done({}, 'completed');
  assert.deepStrictEqual(m.events.filter((e) => e[0] === 'progress').at(-1), ['progress', -1], 'hết tiến độ');
  const note = m.events.find((e) => e[0] === 'notification')[1];
  assert.strictEqual(note.title, 'Đã tải xong');
  assert.ok(note.body.startsWith('bao-cao.pdf'));
  assert.ok(m.externals.length === 0, 'không mở gì');
  // hủy: im lặng; lỗi: báo không tải được
  const before = m.events.length;
  const c = fakeItem('a.pdf'); m.session.defaultSession.emit('will-download', {}, c); c.handlers.done({}, 'cancelled');
  assert.ok(!m.events.slice(before).some((e) => e[0] === 'notification'));
  const bad = fakeItem('b.pdf'); m.session.defaultSession.emit('will-download', {}, bad); bad.handlers.done({}, 'interrupted');
  assert.strictEqual(m.events.filter((e) => e[0] === 'notification').at(-1)[1].title, 'Không tải được tệp');
});

test('main.js: "Xử lý trên máy này" là hai lựa chọn trong menu Trợ giúp, mặc định luôn dùng máy chủ, chọn thì dựng lại menu', () => {
  const m = bootMain({ platform: 'win32' });
  const sub = () => m.menu.find((x) => x.label === 'Trợ giúp').submenu[0].submenu;
  assert.deepStrictEqual(sub().map((i) => [i.label, i.type, i.checked]), [['Luôn dùng máy chủ', 'radio', true], ['Tự động (đọc PDF ngay trên máy này)', 'radio', false]]);
  const builds = () => m.events.filter((e) => e === 'menu').length;
  const n = builds();
  sub()[1].click();
  assert.strictEqual(builds(), n + 1);
  assert.deepStrictEqual(sub().map((i) => i.checked), [false, true]);
  sub()[0].click();
  assert.deepStrictEqual(sub().map((i) => i.checked), [true, false]);
});

test('main.js: cửa sổ chính được tin cho window.softeLocal, kênh IPC đã đăng ký, cửa sổ nhớ cỡ đã lưu', () => {
  const m = bootMain({ platform: 'win32' });
  assert.deepStrictEqual([...m.ipc.keys()].sort(), ['softe-local:capabilities', 'softe-local:extract', 'softe-local:worker-done', 'softe-local:worker-take']);
  assert.strictEqual(m.w.options.width, 1280); assert.strictEqual(m.w.options.height, 860);
  assert.strictEqual(m.w.options.minWidth, 900);
  const ev = { sender: m.wc, senderFrame: undefined };
  m.wc.mainFrame = { url: `${SITE_URL}/chat` };
  ev.senderFrame = m.wc.mainFrame;
  assert.strictEqual(m.ipc.get('softe-local:capabilities')(ev).extract, 'off', 'mặc định luôn dùng máy chủ');
});
