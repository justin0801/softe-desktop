'use strict';
// Cài đặt của app, nhớ trong thư mục dữ liệu của app (userData/settings.json): không phải trình duyệt, nên không thêm khóa lưu nào cho trang web.
// Chỉ hai thứ: "Xử lý trên máy này" (local) và vị trí cửa sổ (window). Phần thuần (không cần Electron; test/settings.test.js); main.js chỉ nối dây.
// Tệp hỏng hay thiếu thì dùng mặc định, không bao giờ làm app lỗi.
const fs = require('node:fs');
const path = require('node:path');
const { normalizeMode } = require('./local/rules');

const FILE = 'settings.json';
const MAX_BYTES = 16 * 1024;

const int = (v) => (Number.isInteger(v) && Math.abs(v) < 100000 ? v : null);

// Chuẩn hóa nội dung đọc được: mặc định cho thứ thiếu / lạ.
function normalize(raw) {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const w = o.window && typeof o.window === 'object' ? o.window : {};
  const win = { x: int(w.x), y: int(w.y), width: int(w.width), height: int(w.height), maximized: w.maximized === true };
  return { local: normalizeMode(o.local), window: win.width && win.height ? win : null };
}

function load(dir, readFile = fs.readFileSync) {
  try {
    const text = readFile(path.join(dir, FILE), 'utf8');
    if (typeof text !== 'string' || text.length > MAX_BYTES) return normalize(null);
    return normalize(JSON.parse(text));
  } catch { return normalize(null); }
}

// Ghi (lỗi ghi không làm gì cả: lần sau dùng mặc định).
function save(dir, settings, writeFile = fs.writeFileSync) {
  try { writeFile(path.join(dir, FILE), JSON.stringify(normalize(settings), null, 2), { mode: 0o600 }); return true; } catch { return false; }
}

module.exports = { FILE, normalize, load, save };
