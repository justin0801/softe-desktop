'use strict';
// Nhớ cỡ và vị trí cửa sổ (như một ứng dụng thật): mở lại đúng chỗ cũ, nhưng không bao giờ ngoài màn hình (rút màn hình phụ thì về giữa màn chính).
// Mốc nằm trong thư mục dữ liệu của app (window-state.json, như update-nag.js), không phải bộ nhớ của trang web. Phần thuần nhận fs và đường dẫn
// (không cần Electron; test/app-features.test.js). Không bao giờ ném lỗi: tệp hỏng hay không ghi được thì lần sau dùng cỡ mặc định.
const NAME = 'window-state.json';
const MAX_BYTES = 4096;
const DEFAULT = Object.freeze({ width: 1280, height: 860 });
const MIN = Object.freeze({ width: 900, height: 600 });

const within = (b, d) => b.x >= d.x - 20 && b.y >= d.y - 20 && b.x + 100 <= d.x + d.width && b.y + 60 <= d.y + d.height;

// `saved`: { x, y, width, height, maximized } hoặc null; `displays`: [{ x, y, width, height }] (vùng làm việc của các màn hình).
// Trả tùy chọn BrowserWindow: có x, y chỉ khi cửa sổ còn thấy được trên một màn hình.
function boundsFor(saved, displays) {
  const primary = Array.isArray(displays) && displays[0];
  const maxW = primary ? primary.width : 100000;
  const maxH = primary ? primary.height : 100000;
  const fit = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
  if (!saved || !saved.width || !saved.height) return { width: Math.min(DEFAULT.width, maxW), height: Math.min(DEFAULT.height, maxH) };
  const out = { width: fit(saved.width, MIN.width, Math.max(MIN.width, maxW)), height: fit(saved.height, MIN.height, Math.max(MIN.height, maxH)) };
  if (Number.isInteger(saved.x) && Number.isInteger(saved.y) && Array.isArray(displays) && displays.some((d) => within({ x: saved.x, y: saved.y }, d))) {
    out.x = saved.x; out.y = saved.y;
  }
  return out;
}

const int = (v) => (Number.isInteger(v) && Math.abs(v) < 100000 ? v : null);

// Đọc mốc đã nhớ: { x, y, width, height, maximized } hoặc null.
function read(file, fs) {
  try {
    const text = fs.readFileSync(file, 'utf8');
    if (typeof text !== 'string' || text.length > MAX_BYTES) return null;
    const v = JSON.parse(text);
    const width = int(v && v.width); const height = int(v && v.height);
    if (!width || !height || width <= 0 || height <= 0) return null;
    return { x: int(v.x), y: int(v.y), width, height, maximized: v.maximized === true };
  } catch { return null; }
}

function write(file, fs, state) {
  try {
    const out = { x: int(state.x), y: int(state.y), width: int(state.width), height: int(state.height), maximized: state.maximized === true };
    if (!out.width || !out.height) return false;
    fs.writeFileSync(file, `${JSON.stringify(out)}\n`, { mode: 0o600 });
    return true;
  } catch { return false; }
}

module.exports = { NAME, DEFAULT, MIN, read, write, boundsFor };
