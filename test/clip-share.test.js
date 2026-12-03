'use strict';
// Chia sẻ clip bằng LINK, cho tải về, bản tải về có logo softe.ai (chủ dự án yêu cầu 03/12/2026; softe-be docs/chia-se-clip.md; web: softe-fe src/lib/clip-share.ts, src/components/SocialPostBox.tsx):
// trên website, bấm Facebook / X / Threads / Zalo ở hộp Chia sẻ đưa LINK của trang clip (softe.ai/c/<mã>), không đưa tệp. App máy tính không có mã riêng cho việc này: hộp là của web.
// Tệp này giữ cho ba điều luôn đúng khi chạy trong app: (1) trang của clip là trang của softe.ai nên MỞ TRONG cửa sổ app; (2) trang chia sẻ của mạng (Facebook, X, Threads, Zalo) mở bằng trình
// duyệt của máy, đúng một lần, và đủ ngắn cho externalOk (2048); (3) link tải về có chữ ký của máy chủ (api.softe.ai) không bao giờ mở trong cửa sổ app: nó đi ra trình duyệt của máy và tải ở đó.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { externalOk, allowedHost } = require('../src/config');
const { bootMain, SITE_URL, PAGES_URL } = require('./main-harness');

const SPLASH = `${PAGES_URL}/splash.html`;
const ID = '123e4567-e89b-42d3-a456-426614174000';
const PAGE_VI = `https://softe.ai/c/${ID}`;
const PAGE_EN = `https://softe.ai/en/c/${ID}`;
const SIGNED = 'https://api.softe.ai/v1/f/AbCdEf0123456789-_token';
const enc = encodeURIComponent;
const words = 'Một chú mèo đi dạo trên phố Hà Nội. #softeai #AIvideo';

// Trang chia sẻ của từng mạng, đúng như softe-fe src/lib/clip-share.ts::shareAddress viết (Zalo không có trang: web chép link rồi mở Zalo Web).
const SHARE = [
  `https://www.facebook.com/sharer/sharer.php?u=${enc(PAGE_VI)}`,
  `https://www.facebook.com/sharer/sharer.php?u=${enc(PAGE_EN)}`,
  `https://www.threads.net/intent/post?text=${enc(`${words}\n${PAGE_VI}`)}`,
  `https://x.com/intent/post?text=${enc(words)}&url=${enc(PAGE_EN)}`,
  `https://x.com/intent/post?text=${'%E1%BB%99'.repeat(150)}&url=${enc(PAGE_VI)}`, // chú thích dài nhất X nhận (280 ký tự) vẫn dưới giới hạn của app
  'https://chat.zalo.me/',
];

test('trang của một clip là trang của softe.ai: mở TRONG cửa sổ app, cả bản tiếng Việt và tiếng Anh', () => {
  for (const url of [PAGE_VI, PAGE_EN]) {
    assert.strictEqual(allowedHost(url, 'https://softe.ai'), true, url);
    assert.strictEqual(externalOk(url), true, 'cũng là địa chỉ web hợp lệ nếu có chỗ phải mở ra ngoài');
  }
  const m = bootMain();
  m.finish(SPLASH); m.navigate(SITE_URL);
  for (const url of [PAGE_VI, PAGE_EN]) {
    assert.strictEqual(m.navigating(url), false, `${url}: chuyển trang bình thường, không bị đưa ra ngoài`);
    assert.strictEqual(m.open(url).action, 'allow', url);
  }
  assert.deepStrictEqual(m.externals, [], 'không có gì mở bằng trình duyệt của máy');
});

test('trang chia sẻ của Facebook, X, Threads, Zalo mở bằng trình duyệt của máy, đúng một lần, không trong cửa sổ app', () => {
  for (const url of SHARE) {
    assert.strictEqual(externalOk(url), true, url);
    assert.ok(url.length <= 2000, `${url.length} ký tự: web giữ địa chỉ dưới 2000 (MAX_PAGE_URL), app nhận tối đa 2048`);
    assert.strictEqual(allowedHost(url, 'https://softe.ai'), false, `${url}: không mở trong cửa sổ app`);
  }
  const m = bootMain();
  m.finish(SPLASH); m.navigate(SITE_URL);
  for (const url of SHARE) assert.strictEqual(m.open(url).action, 'deny', url);
  assert.deepStrictEqual(m.externals, SHARE, 'mỗi trang mở đúng một lần, đúng địa chỉ');
  assert.strictEqual(m.windows.length, 1, 'không mở thêm cửa sổ nào trong app');
});

test('link tải về có chữ ký (api.softe.ai) không mở trong cửa sổ app: đi ra trình duyệt của máy, một lần', () => {
  assert.strictEqual(allowedHost(SIGNED, 'https://softe.ai'), false);
  assert.strictEqual(externalOk(SIGNED), true);
  const m = bootMain();
  m.finish(SPLASH); m.navigate(SITE_URL);
  assert.strictEqual(m.navigating(SIGNED), true, 'chuyển trang tới link tải bị chặn trong cửa sổ app');
  assert.deepStrictEqual(m.externals, [SIGNED], 'và mở đúng một lần bằng trình duyệt của máy (tệp tải ở đó)');
  assert.strictEqual(m.windows.length, 1);
});

test('web giữ đúng các mạng và trang chia sẻ này (khi softe-fe nằm cạnh)', (t) => {
  const web = path.join(__dirname, '..', '..', 'softe-fe', 'src', 'lib', 'clip-share.ts');
  if (!fs.existsSync(web)) { t.skip('không có softe-fe bên cạnh'); return; }
  const src = fs.readFileSync(web, 'utf8');
  const nets = [...src.matchAll(/\{ id: '([a-z]+)', name: '[^']+', limit: \d+ \}/g)].map((x) => x[1]);
  assert.deepStrictEqual(nets, ['facebook', 'zalo', 'threads', 'x']);
  for (const host of ['https://www.facebook.com/sharer/sharer.php?u=', 'https://www.threads.net/intent/post?text=', 'https://x.com/intent/post?text=']) {
    assert.ok(src.includes(host), host);
  }
  assert.ok(src.includes("`${lang === 'en' ? '/en' : ''}/c/${id}`"), 'trang clip: /c/<mã> và /en/c/<mã>');
  assert.ok(src.includes('export function startDownload'), 'bản tải về là thẻ a có download (đi qua trình duyệt của máy trong app)');
});
