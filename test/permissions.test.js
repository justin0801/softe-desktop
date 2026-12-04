'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { allowedPermission, onEkycPage, EKYC_PAGES } = require('../src/config');

const SITE = 'https://softe.ai';
const EKYC = 'https://softe.ai/account/ekyc';
const ROOT = path.join(__dirname, '..');

// Lời xin quyền của Electron: `mediaTypes`, `requestingUrl` (trang đang hỏi), `isMainFrame`.
const asked = (mediaTypes, over = {}) => allowedPermission('media', over.requestingUrl || 'https://softe.ai/chat', SITE, { mediaTypes, requestingUrl: 'https://softe.ai/chat', isMainFrame: true, ...over });
// Lần kiểm quyền của Electron: `mediaType` (một chuỗi), cũng có `requestingUrl` và `isMainFrame`; tham số thứ hai là gốc (origin), không có đường dẫn.
const checked = (mediaType, over = {}) => allowedPermission('media', 'https://softe.ai', SITE, { mediaType, requestingUrl: 'https://softe.ai/chat', isMainFrame: true, ...over });

test('cấp micro, sao chép, toàn màn hình cho softe.ai', () => {
  assert.equal(allowedPermission('media', 'https://softe.ai/chat', SITE, { mediaTypes: ['audio'] }), true);
  for (const p of ['clipboard-sanitized-write', 'fullscreen']) assert.equal(allowedPermission(p, 'https://softe.ai/chat', SITE), true, p);
});

test('micro: mọi trang của softe.ai; thiếu loại, rỗng hay không phải mảng thì từ chối', () => {
  for (const page of ['https://softe.ai/chat', 'https://softe.ai/studio/film/editor/abc', 'https://www.softe.ai/', EKYC]) {
    assert.equal(asked(['audio'], { requestingUrl: page }), true, page);
  }
  assert.equal(asked([]), false);
  assert.equal(asked(['audio', 'screen']), false);
  assert.equal(asked(['audio', 'x']), false);
  assert.equal(asked('audio'), false);
  assert.equal(allowedPermission('media', 'https://softe.ai/chat', SITE, {}), false);
  assert.equal(allowedPermission('media', 'https://softe.ai/chat', SITE, undefined), false);
  assert.equal(allowedPermission('media', 'https://softe.ai/chat', SITE), false);
});

test('hình (camera): CHỈ ở trang xác minh danh tính, cả bản tiếng Việt và tiếng Anh', () => {
  assert.deepEqual([...EKYC_PAGES], ['/account/ekyc', '/en/account/ekyc']);
  for (const page of ['https://softe.ai/account/ekyc', 'https://softe.ai/en/account/ekyc', 'https://www.softe.ai/account/ekyc', 'https://softe.ai/account/ekyc?lang=en', 'https://softe.ai/account/ekyc#top', 'https://softe.ai:443/account/ekyc']) {
    assert.equal(asked(['video'], { requestingUrl: page }), true, page);
    assert.equal(checked('video', { requestingUrl: page }), true, `kiểm: ${page}`);
  }
});

test('hình bị từ chối ở MỌI trang khác của softe.ai (kể cả trang gần giống)', () => {
  for (const page of [
    'https://softe.ai/', 'https://softe.ai/chat', 'https://softe.ai/account', 'https://softe.ai/account/', 'https://softe.ai/account/profile', 'https://softe.ai/studio/film/pro',
    'https://softe.ai/studio/film/editor/abc', 'https://softe.ai/create', 'https://softe.ai/ekyc', 'https://softe.ai/account/ekyc/', 'https://softe.ai/account/ekyc/extra',
    'https://softe.ai/account/ekycx', 'https://softe.ai/account/ekyc.html', 'https://softe.ai/account//ekyc', 'https://softe.ai/Account/ekyc', 'https://softe.ai/account/EKYC',
    'https://softe.ai/account/%65kyc', 'https://softe.ai/account/ekyc%2F', 'https://softe.ai/vi/account/ekyc', 'https://softe.ai/en/account', 'https://softe.ai/en/account/ekyc/x',
    'https://softe.ai/md-adminsoft/ekyc', 'https://softe.ai/share/abc?next=/account/ekyc',
  ]) {
    assert.equal(asked(['video'], { requestingUrl: page }), false, page);
    assert.equal(checked('video', { requestingUrl: page }), false, `kiểm: ${page}`);
  }
});

test('hình: không bao giờ kèm tiếng, không từ khung con, không khi không biết trang nào đang hỏi', () => {
  assert.equal(asked(['audio', 'video'], { requestingUrl: EKYC }), false, 'micro + hình cùng lúc');
  assert.equal(asked(['video', 'audio'], { requestingUrl: EKYC }), false);
  assert.equal(asked(['video'], { requestingUrl: EKYC, isMainFrame: false }), false, 'khung con');
  assert.equal(checked('video', { requestingUrl: EKYC, isMainFrame: false }), false, 'khung con (kiểm)');
  assert.equal(allowedPermission('media', EKYC, SITE, { mediaTypes: ['video'] }), false, 'thiếu requestingUrl');
  assert.equal(allowedPermission('media', EKYC, SITE, { mediaTypes: ['video'], requestingUrl: '' }), false);
  assert.equal(allowedPermission('media', EKYC, SITE, { mediaTypes: ['video'], requestingUrl: 123 }), false);
  assert.equal(allowedPermission('media', EKYC, SITE, { mediaTypes: ['video'], requestingUrl: 'không phải địa chỉ' }), false);
  assert.equal(allowedPermission('media', 'https://softe.ai', SITE, { mediaType: 'video' }), false, 'kiểm quyền thiếu requestingUrl');
  assert.equal(asked([], { requestingUrl: EKYC }), false);
  assert.equal(asked(['screen'], { requestingUrl: EKYC }), false);
  assert.equal(asked(['video', 'screen'], { requestingUrl: EKYC }), false);
  assert.equal(asked('video', { requestingUrl: EKYC }), false, 'không phải mảng');
  assert.equal(allowedPermission('media', EKYC, SITE, { mediaTypes: ['video'], requestingUrl: EKYC }), true, 'thiếu isMainFrame thì vẫn là khung chính (Electron luôn gửi trường này)');
});

test('hình: trang giả mạo (tên miền khác, http, cổng khác, tên người dùng) bị từ chối dù đường dẫn đúng', () => {
  for (const page of ['https://evil.com/account/ekyc', 'https://softe.ai.evil.com/account/ekyc', 'http://softe.ai/account/ekyc', 'https://softe.ai:8443/account/ekyc', 'https://softe.ai@evil.com/account/ekyc',
    'https://user:pw@softe.ai/account/ekyc', 'https://evilsofte.ai/account/ekyc', 'file:///account/ekyc', 'javascript:alert(1)//account/ekyc']) {
    assert.equal(asked(['video'], { requestingUrl: page }), false, `lời xin: ${page}`);
    assert.equal(checked('video', { requestingUrl: page }), false, `kiểm: ${page}`);
  }
  // địa chỉ ở tham số thứ hai (nơi xin) cũng phải là softe.ai: trang lạ không mượn đường dẫn của trang eKYC
  assert.equal(allowedPermission('media', 'https://evil.com/', SITE, { mediaTypes: ['video'], requestingUrl: EKYC, isMainFrame: true }), false);
  assert.equal(allowedPermission('media', 'https://softe.ai/', SITE, { mediaTypes: ['video'], requestingUrl: 'https://evil.com/account/ekyc', isMainFrame: true }), false);
  assert.equal(onEkycPage(undefined, SITE), false);
  assert.equal(onEkycPage(null, SITE), false);
  assert.equal(onEkycPage(EKYC, 'không phải địa chỉ'), false);
  assert.equal(onEkycPage(EKYC, 'https://staging.softe.ai'), false, 'chỉ cho đúng địa chỉ của app đang chạy');
  assert.equal(onEkycPage('https://staging.softe.ai/account/ekyc', 'https://staging.softe.ai'), true, 'bản thử nghiệm: theo địa chỉ cấu hình của chính nó');
});

test('kiểm quyền media (mediaType): audio và unknown được trả lời như micro; hình chỉ ở trang eKYC; giá trị lạ thì không', () => {
  assert.equal(checked('audio'), true);
  assert.equal(checked('unknown'), true);
  assert.equal(checked('video', { requestingUrl: EKYC }), true);
  assert.equal(checked('video'), false);
  assert.equal(checked('screen'), false);
  assert.equal(allowedPermission('media', 'https://softe.ai/', SITE, {}), false);
});

test('từ chối quyền khác, kể cả ở trang eKYC, và mọi quyền với trang khác', () => {
  for (const p of ['geolocation', 'notifications', 'clipboard-read', 'midi', 'openExternal', 'display-capture', 'speaker-selection', 'usb', 'hid', 'serial', 'bluetooth']) {
    assert.equal(allowedPermission(p, 'https://softe.ai/', SITE), false, p);
    assert.equal(allowedPermission(p, EKYC, SITE, { mediaTypes: ['video'], requestingUrl: EKYC, isMainFrame: true }), false, `${p} ở trang eKYC`);
  }
  for (const u of ['https://evil.com/', 'https://softe.ai.evil.com/', 'http://softe.ai/', '', undefined]) assert.equal(allowedPermission('media', u, SITE, { mediaTypes: ['audio'] }), false, String(u));
});

test('main.js nối đúng: bộ nghe quyền thật (chạy qua Electron giả) trả lời theo chính sách, kể cả hình ở trang eKYC', () => {
  const { bootMain } = require('./main-harness');
  const m = bootMain();
  assert.equal(typeof m.permissions.request, 'function', 'main.js đăng ký bộ nghe xin quyền');
  assert.equal(typeof m.permissions.check, 'function', 'main.js đăng ký bộ nghe kiểm quyền');
  const ask = (permission, details) => { let got; m.permissions.request(null, permission, (ok) => { got = ok; }, details); return got; };
  const web = (page, extra = {}) => ({ requestingUrl: page, isMainFrame: true, ...extra });
  assert.equal(ask('media', web(EKYC, { mediaTypes: ['video'] })), true, 'camera ở trang eKYC');
  assert.equal(ask('media', web('https://softe.ai/en/account/ekyc', { mediaTypes: ['video'] })), true, 'camera ở trang eKYC tiếng Anh');
  assert.equal(ask('media', web('https://softe.ai/chat', { mediaTypes: ['video'] })), false, 'camera ở trang khác');
  assert.equal(ask('media', web(EKYC, { mediaTypes: ['video'], isMainFrame: false })), false, 'camera từ khung con');
  assert.equal(ask('media', web(EKYC, { mediaTypes: ['audio', 'video'] })), false, 'camera kèm micro');
  assert.equal(ask('media', web('https://softe.ai/chat', { mediaTypes: ['audio'] })), true, 'micro');
  assert.equal(ask('media', web('https://evil.example/account/ekyc', { mediaTypes: ['video'] })), false, 'trang lạ');
  assert.equal(ask('display-capture', web(EKYC, { mediaTypes: ['video'] })), false, 'không chia sẻ màn hình');
  assert.equal(ask('geolocation', web(EKYC)), false);
  assert.equal(ask('fullscreen', web('https://softe.ai/studio/film/editor/abc')), true);
  const check = (permission, origin, details) => m.permissions.check(null, permission, origin, details);
  assert.equal(check('media', 'https://softe.ai', web(EKYC, { mediaType: 'video' })), true);
  assert.equal(check('media', 'https://softe.ai', web('https://softe.ai/chat', { mediaType: 'video' })), false);
  assert.equal(check('media', 'https://softe.ai', web('https://softe.ai/chat', { mediaType: 'audio' })), true);
  assert.equal(check('media', 'https://evil.example', web(EKYC, { mediaType: 'video' })), false);
  assert.equal(check('media', 'https://softe.ai', { mediaType: 'video' }), false, 'không biết trang nào hỏi');
});

test('trang eKYC có thật ở web (khi repo softe-fe nằm cạnh): đường dẫn của app khớp hai trang', () => {
  const web = path.join(ROOT, '..', 'softe-fe', 'src', 'app');
  if (!fs.existsSync(web)) return;
  assert.ok(fs.existsSync(path.join(web, '(vi)', 'account', 'ekyc', 'page.tsx')), '/account/ekyc');
  assert.ok(fs.existsSync(path.join(web, '(en)', 'en', 'account', 'ekyc', 'page.tsx')), '/en/account/ekyc');
});

// ------------------------------------------------------------------------------------------------------------------------------ Mac: hộp xin quyền và đặc quyền của hệ điều hành
// Mac (hardened runtime) chỉ cho app mở camera khi (1) Info.plist có lời giải thích và (2) đặc quyền camera có trong tệp ký. Thiếu một trong hai: hệ điều hành từ chối im lặng hoặc đóng app.
const plist = fs.readFileSync(path.join(ROOT, 'build', 'entitlements.mac.plist'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const entitled = [...plist.matchAll(/<key>([^<]+)<\/key>\s*<(true|false)\s*\/>/g)].filter((m) => m[2] === 'true').map((m) => m[1]).sort();

test('Mac: đặc quyền chỉ gồm những thứ app cần (micro và camera có, không có gì thêm)', () => {
  assert.deepEqual(entitled, [
    'com.apple.security.cs.allow-jit',
    'com.apple.security.cs.allow-unsigned-executable-memory',
    'com.apple.security.device.audio-input',
    'com.apple.security.device.camera',
  ]);
});

test('Mac: lời giải thích cho micro và camera có cả tiếng Việt và tiếng Anh, nói rõ khi nào dùng', () => {
  const info = pkg.build.mac.extendInfo;
  for (const key of ['NSMicrophoneUsageDescription', 'NSCameraUsageDescription']) {
    const parts = String(info[key] || '').split(' / ');
    assert.equal(parts.length, 2, `${key}: một nửa tiếng Việt, một nửa tiếng Anh`);
    assert.match(parts[0], /[ăâđêôơưáàảãạéèẻẽẹíìỉĩịóòỏõọúùủũụýỳỷỹỵ]/i, `${key}: có tiếng Việt có dấu`);
    assert.match(parts[1], /^Softe uses the (microphone|camera)/, `${key}: tiếng Anh`);
  }
  assert.match(info.NSCameraUsageDescription, /xác minh danh tính/);
  assert.match(info.NSCameraUsageDescription, /identity verification/);
  assert.doesNotMatch(JSON.stringify(info), /mua|giá|credit|gói|khuyến mãi|\bbuy\b|\bprice\b|\bplan\b/i, 'không nói chuyện mua bán');
});
