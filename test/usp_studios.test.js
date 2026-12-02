'use strict';
// Các Studio Creator, Nấu ăn, Phim & Ảnh, Sức khỏe, Làm đẹp (softe-be docs/usp-studios-phan-1.md) là trang của web (softe-fe /studio/<khóa>): bảng công cụ nằm
// dưới danh sách dự án của từng Studio. App máy tính chỉ cần mở chúng TRONG cửa sổ, không có mã riêng (không logic nghiệp vụ, không bán gì trong app).
// Call sheet Word / Excel dùng tải tệp của chính cửa sổ web; dữ liệu Sức khỏe chỉ đi giữa cửa sổ và máy chủ, app không đọc, không ghi, không lưu.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { allowedHost, PROD_SITE } = require('../src/config');

const STUDIOS = ['creator', 'cooking', 'film', 'wellness', 'beauty'];
const PAGES = STUDIOS.flatMap((s) => [`/studio/${s}`, `/en/studio/${s}`]);

test('các Studio USP mở trong cửa sổ app (cùng địa chỉ softe.ai)', () => {
  for (const p of PAGES) assert.ok(allowedHost(`${PROD_SITE}${p}`, PROD_SITE), p);
});

test('địa chỉ giống softe.ai nhưng không phải softe.ai vẫn mở ngoài trình duyệt', () => {
  for (const url of ['https://softe.ai.evil.example/studio/wellness', 'https://evil.example/studio/cooking', 'http://softe.ai/studio/beauty',
                     'https://user:pw@softe.ai/studio/film']) {
    assert.strictEqual(allowedHost(url, PROD_SITE), false, url);
  }
});

test('app không có mã riêng cho các Studio này (chỉ cửa sổ mở web)', () => {
  for (const f of ['main.js', 'preload.js', 'config.js']) {
    const src = fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
    assert.ok(!/studio\/(creator|cooking|film|wellness|beauty)|\/usp\/|wellness|habit/i.test(src), f);
  }
});

test('app không chặn tải tệp (call sheet Word / Excel): lưu thẳng vào thư mục Tải xuống bằng tên an toàn, không có đường ghi tệp nào khác', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');
  assert.ok(!/downloadURL/.test(src), 'app không tự tải địa chỉ nào');
  assert.match(src, /session\.defaultSession\.on\('will-download', onDownload\)/);
  assert.match(src, /downloads\.uniquePath\(app\.getPath\('downloads'\), downloads\.safeName\(item\.getFilename\(\)\), fs\.existsSync\)/);
  assert.strictEqual((src.match(/setSavePath\(/g) || []).length, 1, 'chỉ một chỗ đặt nơi lưu');
  assert.ok(!/writeFile|createWriteStream/.test(src), 'main.js không ghi tệp riêng');
  assert.ok(!/item\.[a-z]*[oO]pen|shell\.openPath\(file\)\s*;\s*\n\s*\}\);/.test(src.split('function onDownload')[1].split('function create')[0]), 'không mở tệp tải về');
});

test('app chỉ cấp micro / sao chép / toàn màn hình: Studio Sức khỏe không xin thêm quyền nào', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');
  assert.ok(/allowedPermission\(permission/.test(src), 'mọi quyền đi qua một hàm kiểm');
  assert.ok(!/geolocation|notifications|camera|clipboard-read/.test(src));
});
