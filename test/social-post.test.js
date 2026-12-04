'use strict';
// "Đăng lên mạng xã hội" (chủ dự án yêu cầu 02/12/2026, như CapCut): trên website, hộp đăng bài (softe-fe src/components/SocialPostBox.tsx) tải tệp về máy, chép chú thích
// và mở trang đăng bài của TikTok, Facebook, YouTube, Instagram, Threads, X, Zalo. App máy tính không có mã riêng cho việc này: tệp tải về đi qua will-download (thư mục
// Tải xuống), trang của mạng xã hội mở bằng trình duyệt của máy (setWindowOpenHandler → external). Tệp này giữ cho các địa chỉ đó luôn mở được: đúng https, đủ ngắn
// (externalOk nhận tối đa 2048 ký tự; web giữ địa chỉ dưới 2000: MAX_PAGE_URL), và mở bằng trình duyệt chứ không trong cửa sổ app.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { externalOk, allowedHost } = require('../src/config');
const { bootMain, SITE_URL, PAGES_URL } = require('./main-harness');

const SPLASH = `${PAGES_URL}/splash.html`;

// Các trang web mở (giống softe-fe src/lib/social-post.ts NETWORKS; so lại với tệp đó khi hai repo nằm cạnh nhau).
const PAGES = [
  'https://www.tiktok.com/tiktokstudio/upload',
  'https://www.facebook.com/',
  'https://www.youtube.com/upload',
  'https://www.instagram.com/',
  'https://www.threads.net/',
  'https://x.com/compose/post',
  'https://chat.zalo.me/',
];

// Trang đăng bài có sẵn chữ (X, Threads), với chú thích tiếng Việt đã được web viết vào địa chỉ: dài nhất web cho phép là 2000 ký tự.
const viet = encodeURIComponent('Một chú mèo đi dạo trên phố Hà Nội. #softeai #AIvideo');
const COMPOSE = [
  `https://x.com/intent/post?text=${viet}`,
  `https://www.threads.net/intent/post?text=${viet}`,
  `https://x.com/intent/post?text=${'%E1%BB%99'.repeat(218)}`, // 1993 ký tự: sát giới hạn 2000 của web
];

test('mọi trang của mạng xã hội được mở bằng trình duyệt của máy (externalOk), không phải trong cửa sổ app', () => {
  for (const url of [...PAGES, ...COMPOSE]) {
    assert.strictEqual(externalOk(url), true, url);
    assert.strictEqual(allowedHost(url, 'https://softe.ai'), false, `${url}: không mở trong cửa sổ app`);
  }
});

test('địa chỉ dài hơn giới hạn của app (2048) thì app không mở: web phải giữ dưới 2000 (MAX_PAGE_URL)', () => {
  const tooLong = `https://x.com/intent/post?text=${'%E1%BB%99'.repeat(300)}`;
  assert.ok(tooLong.length > 2048);
  assert.strictEqual(externalOk(tooLong), false);
});

test('main.js thật: window.open tới trang mạng xã hội bị từ chối trong app và mở đúng một lần bằng trình duyệt của máy', () => {
  // Mỗi lần bấm của người dùng thật cách nhau; trần nhịp của app (8 lần / 10 giây, chỉ để chặn vòng lặp trong trang) không bao giờ chạm họ. Mỗi trang ở một lần mở app riêng.
  const opened = [];
  for (const url of [...PAGES, ...COMPOSE]) {
    const m = bootMain();
    m.finish(SPLASH); m.navigate(SITE_URL);
    assert.strictEqual(m.open(url).action, 'deny', url);
    assert.strictEqual(m.windows.length, 1, 'không mở thêm cửa sổ nào trong app');
    opened.push(...m.externals);
  }
  assert.deepStrictEqual(opened, [...PAGES, ...COMPOSE], 'mỗi trang mở đúng một lần, đúng địa chỉ');
});

test('các trang này bằng đúng danh sách của web (khi softe-fe nằm cạnh)', (t) => {
  const web = path.join(__dirname, '..', '..', 'softe-fe', 'src', 'lib', 'social-post.ts');
  if (!fs.existsSync(web)) { t.skip('không có softe-fe bên cạnh'); return; }
  const src = fs.readFileSync(web, 'utf8');
  const pages = [...src.matchAll(/page: '([^']+)'/g)].map((x) => x[1]);
  assert.deepStrictEqual(pages, PAGES);
  for (const host of ['https://x.com/intent/post?text=', 'https://www.threads.net/intent/post?text=']) assert.ok(src.includes(host), host);
  const most = /export const MAX_PAGE_URL = (\d+);/.exec(src);
  assert.ok(most, 'web có MAX_PAGE_URL');
  assert.ok(Number(most[1]) <= 2048, 'web giữ địa chỉ trong giới hạn của app');
});
