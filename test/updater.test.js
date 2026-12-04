'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');
const u = require('../src/updater');
const { allowedHost, resolve } = require('../src/config');

const SHA = crypto.createHash('sha256').update('hello').digest('hex');
// Link tải đúng nơi: trang Releases của repo này, thẻ vX.Y.Z trùng số phiên bản (updater.js: linkOk).
const rel = (v, file = `Softe-${v}-mac.dmg`) => `https://github.com/justin0801/softe-desktop/releases/download/v${v}/${file}`;
const good = { update: true, version: '1.2.0', url: rel('1.2.0'), sha256: SHA, size: 5 };

test('chỉ nhận câu trả lời đúng dạng', () => {
  assert.ok(u.parseAnswer(good));
  assert.strictEqual(u.parseAnswer({ ...good, update: false }), null);
  assert.strictEqual(u.parseAnswer({ ...good, url: 'http://x.com/a' }), null);
  assert.strictEqual(u.parseAnswer({ ...good, url: 'https://a:b@x.com/a' }), null);
  assert.strictEqual(u.parseAnswer({ ...good, url: 'javascript:alert(1)' }), null);
  assert.strictEqual(u.parseAnswer({ ...good, sha256: null }), null); // không mã kiểm tra thì không cài
  assert.strictEqual(u.parseAnswer({ ...good, sha256: 'zz' }), null);
  assert.strictEqual(u.parseAnswer(null), null);
});

test('số phiên bản của câu trả lời phải là x.y.z (nó nằm trong tên file tải về)', () => {
  for (const bad of ['../../x', '1.2', 'v1.2.0', '1.2.0-beta', '1.2.0\\..\\x', '', null, 12]) assert.strictEqual(u.parseAnswer({ ...good, version: bad }), null, String(bad));
  assert.strictEqual(u.compareVersions('1.10.0', '1.9.0') > 0, true);          // so từng số, không so chữ
  assert.strictEqual(u.compareVersions('1.4.0', '1.4.0'), 0);
  assert.strictEqual(u.compareVersions('1.4', '1.4.0'), null);
});

test('không cập nhật xuống bản cũ hơn hay bằng bản đang chạy, dù máy chủ nói có', async () => {
  const ask = (current, answer) => u.check('https://a/v1', 'mac', current, async () => ({ ok: true, json: async () => answer }));
  assert.ok(await ask('1.1.0', good));                                          // 1.2.0 mới hơn 1.1.0
  assert.strictEqual(await ask('1.2.0', good), null);                           // bằng
  assert.strictEqual(await ask('1.4.0', good), null);                           // cũ hơn (hạ cấp)
  assert.ok(await ask('1.9.0', { ...good, version: '1.10.0', url: rel('1.10.0') })); // so số, không so chữ
});

test('link tải: chỉ trang Releases của ĐÚNG repo (đúng thẻ phiên bản) hoặc vài máy của softe.ai; mọi nơi khác bị từ chối dù mã băm đúng', () => {
  const ans = (url, version = '1.2.0') => u.parseAnswer({ ...good, version, url });
  for (const ok of [rel('1.2.0'), rel('1.2.0', 'Softe-Setup-1.2.0.exe'), 'https://GITHUB.com/JustIn0801/Softe-Desktop/releases/download/v1.2.0/a.exe',
                    'https://softe.ai/a.dmg', 'https://www.softe.ai/a.dmg', 'https://api.softe.ai/v1/app/desktop/download/mac']) assert.ok(ans(ok), ok);
  assert.ok(ans(rel('01.2.0', 'a.dmg'), '1.2.0'), 'số 0 đứng đầu: so theo số');
  for (const bad of [
    'https://github.com/attacker/softe-desktop/releases/download/v1.2.0/a.dmg',            // repo của người khác, cùng tên repo
    'https://github.com/justin0801/other/releases/download/v1.2.0/a.dmg',                    // repo khác của cùng chủ
    'https://github.com/justin0801/softe-desktop/releases/download/v1.1.0/a.dmg',           // thẻ cũ hơn số phiên bản máy chủ báo (hạ cấp trá hình)
    'https://github.com/justin0801/softe-desktop/releases/download/v1.2.1/a.dmg',
    'https://github.com/justin0801/softe-desktop/releases/download/1.2.0/a.dmg',            // thiếu v
    'https://github.com/justin0801/softe-desktop/releases/download/v1.2.0-test1/a.dmg',     // bản thử
    'https://github.com/justin0801/softe-desktop/releases/download/v1.2.0/x/a.dmg',         // thêm tầng đường dẫn
    'https://github.com/justin0801/softe-desktop/releases/download/v1.2.0/',                // không có tên tệp
    'https://github.com/justin0801/softe-desktop/releases/download/v1.2.0/a.dmg?x=1', 'https://github.com/justin0801/softe-desktop/releases/download/v1.2.0/a.dmg#x',
    'https://github.com/justin0801/softe-desktop/raw/main/a.dmg', 'https://github.com/justin0801/softe-desktop/archive/refs/tags/v1.2.0.zip',
    'https://github.com/justin%30801/softe-desktop/releases/download/v1.2.0/a.dmg',         // viết mã hóa: không khớp thì từ chối
    'https://github.com:444/justin0801/softe-desktop/releases/download/v1.2.0/a.dmg', 'http://github.com/justin0801/softe-desktop/releases/download/v1.2.0/a.dmg',
    'https://x:y@github.com/justin0801/softe-desktop/releases/download/v1.2.0/a.dmg',
    'https://downloads.softe.ai/a.dmg', 'https://files.softe.ai/x/a.exe', 'https://shop.softe.ai/a.exe', 'https://softe.ai:8443/a.dmg', 'http://softe.ai/a.dmg',
    'https://softe.ai.evil.example/a.dmg', 'https://github.com.evil.example/justin0801/softe-desktop/releases/download/v1.2.0/a.dmg',
    'https://raw.githubusercontent.com/justin0801/softe-desktop/main/a.dmg', 'https://objects.githubusercontent.com/a.dmg', 'https://gist.github.com/a',
  ]) assert.strictEqual(ans(bad), null, bad);
});

test('địa chỉ hỏi cập nhật', () => {
  assert.strictEqual(u.updateUrl('https://api.softe.ai/v1/', 'mac', '1.0.0'),
    'https://api.softe.ai/v1/app/desktop/update?platform=mac&version=1.0.0');
  assert.strictEqual(u.platformKey('darwin'), 'mac');
  assert.strictEqual(u.platformKey('win32'), 'win');
  assert.strictEqual(u.platformKey('linux'), null);
});

const fakeFetch = (body) => async () => ({ ok: true, body: Readable.from([Buffer.from(body)]) });
const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sd-')), 'f.bin');

test('tải đúng file thì giữ lại', async () => {
  const dest = tmp();
  await u.download(good, dest, fakeFetch('hello'));
  assert.ok(fs.existsSync(dest));
});

test('sai mã kiểm tra thì xóa file và báo lỗi', async () => {
  const dest = tmp();
  await assert.rejects(u.download(good, dest, fakeFetch('hellX')), /bad_checksum/);
  assert.ok(!fs.existsSync(dest));
});

test('file lớn hơn khai báo thì dừng', async () => {
  const dest = tmp();
  await assert.rejects(u.download(good, dest, fakeFetch('hello world!!')), /too_big/);
  assert.ok(!fs.existsSync(dest));
});

test('check trả null khi máy chủ lỗi', async () => {
  assert.strictEqual(await u.check('https://a/v1', 'mac', '1.0.0', async () => ({ ok: false })), null);
  assert.ok(await u.check('https://a/v1', 'mac', '1.0.0', async () => ({ ok: true, json: async () => good })));
});

test('chỉ softe.ai mở trong cửa sổ app', () => {
  const s = 'https://softe.ai';
  assert.ok(allowedHost('https://softe.ai/chat', s));
  assert.ok(allowedHost('https://www.softe.ai/', s));
  for (const bad of ['http://softe.ai', 'https://softe.ai.evil.com', 'https://evilsofte.ai', 'https://a.softe.ai/',
                     'https://u:p@softe.ai/', 'javascript:1', 'file:///etc/passwd', 'not a url'])
    assert.ok(!allowedHost(bad, s), bad);
});

test('bản đóng gói luôn dùng địa chỉ thật', () => {
  assert.strictEqual(resolve(true, { SOFTE_URL: 'https://evil.com' }).site, 'https://softe.ai');
  assert.strictEqual(resolve(false, { SOFTE_URL: 'https://staging.softe.ai' }).site, 'https://staging.softe.ai');
});
