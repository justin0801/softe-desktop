'use strict';
// Tải tệp về như một trình duyệt: lưu thẳng vào thư mục Tải xuống (không hộp hỏi chỗ lưu), tên an toàn, không ghi đè tệp cũ, báo khi xong.
// Phần thuần (không cần Electron; test/downloads.test.js); main.js chỉ nối dây. App không bao giờ MỞ tệp tải về (chỉ người dùng mở).
const path = require('node:path');

const MAX_NAME = 120;
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;   // tên thiết bị của Windows

// Tên tệp do trang đưa ra là dữ liệu không đáng tin: bỏ đường dẫn, ký tự điều khiển / vô hình / cấm của Windows, dấu chấm đầu, tên thiết bị; không rỗng.
function safeName(raw, fallback = 'softe-file') {
  let name = typeof raw === 'string' ? raw : '';
  name = name.normalize('NFC').split(/[\\/]/).pop();
  // eslint-disable-next-line no-control-regex
  name = name.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤﻿<>:"|?*]/g, '').replace(/\s+/g, ' ').trim();
  name = name.replace(/^\.+/, '').replace(/[. ]+$/, '');
  if (!name) return fallback;
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  if (RESERVED.test(stem)) return `_${name}`.slice(0, MAX_NAME);
  if (name.length <= MAX_NAME) return name;
  return stem.slice(0, Math.max(1, MAX_NAME - ext.length)) + ext;
}

// Chỗ lưu không trùng tệp đã có: "bao-cao.pdf", "bao-cao (1).pdf", "bao-cao (2).pdf"... `exists(file)` hỏi tệp có sẵn chưa.
function uniquePath(dir, name, exists) {
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  let file = path.join(dir, name);
  for (let n = 1; exists(file) && n < 1000; n++) file = path.join(dir, `${stem} (${n})${ext}`);
  return file;
}

// Tiến độ cho thanh tác vụ / Dock: 0 đến 1; chưa biết tổng thì -1 (đang chạy, không rõ bao nhiêu); lỗi dữ liệu thì -1.
function progress(received, total) {
  if (!Number.isFinite(received) || !Number.isFinite(total) || total <= 0) return -1;
  return Math.max(0, Math.min(1, received / total));
}

module.exports = { MAX_NAME, safeName, uniquePath, progress };
