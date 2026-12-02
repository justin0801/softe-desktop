'use strict';
// Nhớ cỡ và vị trí cửa sổ (như một ứng dụng thật): mở lại đúng chỗ cũ, nhưng không bao giờ ngoài màn hình (rút màn hình phụ thì về giữa màn chính).
// Phần thuần (không cần Electron; test/settings.test.js).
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

module.exports = { DEFAULT, MIN, boundsFor };
