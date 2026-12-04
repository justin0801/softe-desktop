'use strict';
// Địa chỉ cố định. Chỉ khi chạy từ mã nguồn (chưa đóng gói) mới cho đổi bằng biến môi trường, để thử trên máy chủ staging.
const PROD_SITE = 'https://softe.ai';
const PROD_API = 'https://api.softe.ai/v1';

function resolve(packaged, env = process.env) {
  if (packaged) return { site: PROD_SITE, api: PROD_API };
  return { site: env.SOFTE_URL || PROD_SITE, api: env.SOFTE_API || PROD_API };
}

// Chỉ những trang này được mở TRONG cửa sổ app (cùng giao thức, tên máy VÀ cổng: softe.ai:444 không phải trang của app). Mọi địa chỉ khác mở bằng trình duyệt của máy.
function allowedHost(url, site) {
  let u, base;
  try { u = new URL(url); base = new URL(site); } catch { return false; }
  if (u.protocol !== base.protocol || u.username || u.password || u.port !== base.port) return false;
  const root = base.hostname.replace(/^www\./, '');
  return u.hostname === root || u.hostname === `www.${root}`;
}

// Link ra ngoài mở bằng ứng dụng của máy: chỉ web (http, https), email (mailto) và điện thoại (tel). Kiểu khác (file:, javascript:, ms-msdt:, một
// ứng dụng cài sẵn trên máy...) không bao giờ được mở từ một trang web. mailto chỉ nhận người nhận và bốn tham số thường dùng: không đính kèm tệp.
const EXTERNAL_PROTOCOLS = Object.freeze(['http:', 'https:', 'mailto:', 'tel:']);
const MAILTO_PARAMS = Object.freeze(['subject', 'body', 'cc', 'bcc']);
// Số điện thoại (tel:): chỉ chữ số, + ( ) . ; = , # * % _ - và chữ (tham số ext=, phone-context=): không dấu nháy, gạch chéo, dấu cách... Chuỗi này đi nguyên văn tới ứng dụng gọi điện của máy.
const TEL_URL = /^tel:[0-9A-Za-z+().;=,#*%_-]{1,64}$/i;
function externalOk(url) {
  if (typeof url !== 'string' || url.length === 0 || url.length > 2048 || /[\u0000-\u0020\u007f]/.test(url)) return false;
  let u;
  try { u = new URL(url); } catch { return false; }
  if (!EXTERNAL_PROTOCOLS.includes(u.protocol)) return false;
  if (u.protocol === 'tel:' && !TEL_URL.test(url)) return false;
  if (u.protocol === 'mailto:') {
    if (u.username || u.password || u.hash) return false;
    for (const key of u.searchParams.keys()) if (!MAILTO_PARAMS.includes(key.toLowerCase())) return false;
    // Người nhận: địa chỉ email thật, không phải đường dẫn tệp hay tên có khung (`C:\x`, `a:b@c`, `<x>`, `"x"`): dấu : \ < > " không nằm trong địa chỉ chưa đóng khung.
    let to;
    try { to = decodeURIComponent(u.pathname); } catch { return false; }
    if (/[:\\<>"\u0000-\u001f\u007f]/.test(to)) return false;
  }
  return true;
}

// Địa chỉ đã kiểm VÀ đã chuẩn hóa (đúng bản mà trình duyệt đọc ra: tên máy viết thường, ký tự lạ mã hóa %, dấu nháy trong tham số mailto thành %22), hoặc null.
// Mở ĐÚNG bản này, không phải chuỗi gốc: cái đã kiểm là cái được mở.
function externalHref(url) {
  if (!externalOk(url)) return null;
  try { return new URL(url).href; } catch { return null; }
}

// Quyền web được cấp, chỉ cho softe.ai: micro (nói chuyện, thu giọng), HÌNH CHỈ Ở TRANG XÁC MINH DANH TÍNH (chụp giấy tờ và khuôn mặt), sao chép (nút "Sao chép" của web),
// toàn màn hình (xem trước của trình dựng phim). Quyền 'media' của Electron gồm cả micro và hình, nên đi qua `allowedMedia`:
//   - chỉ âm thanh: mọi trang của softe.ai;
//   - chỉ hình: DUY NHẤT trang xác minh danh tính (EKYC_PAGES), khung trên cùng, không kèm tiếng;
//   - cả hai cùng lúc, thiếu loại, rỗng, loại lạ: từ chối.
// Mọi quyền khác từ chối (không vị trí, không thông báo, không đọc clipboard, không chia sẻ màn hình).
const GRANTED = new Set(['media', 'clipboard-sanitized-write', 'fullscreen']);

// Trang xác minh danh tính của web (softe-fe: `/account/ekyc`, bản tiếng Anh `/en/account/ekyc`). Đường dẫn phải KHỚP CHÍNH XÁC (không đuôi, không đường con, không đổi hoa thường):
// địa chỉ "lần cuối khung đó tải" đã qua chuyển hướng, nên đây là trang người dùng đang nhìn. Trang khác của softe.ai không bao giờ mở được hình.
const EKYC_PAGES = Object.freeze(['/account/ekyc', '/en/account/ekyc']);
function onEkycPage(url, site) {
  if (typeof url !== 'string' || !allowedHost(url, site)) return false;
  let u, base;
  try { u = new URL(url); base = new URL(site); } catch { return false; }
  if (u.port !== base.port) return false;   // allowedHost không xét cổng; hình thì phải đúng cả gốc (giao thức, tên miền, cổng)
  return EKYC_PAGES.includes(u.pathname);
}

// Lời xin quyền có `mediaTypes` (mảng); lần kiểm quyền có `mediaType` ('audio' | 'video' | 'unknown'). Cả hai đều mang `requestingUrl` (trang đang hỏi) và `isMainFrame`.
// Hình chỉ khi biết chắc trang đang hỏi: thiếu `requestingUrl`, hay khung con (`isMainFrame === false`) thì từ chối.
// Lần kiểm chỉ báo trạng thái, không cấp quyền thật (cấp thật đi qua lời xin), nên 'unknown' (như liệt kê thiết bị) được trả lời như micro; mọi giá trị lạ thì từ chối.
function cameraPage(d, site) {
  return d.isMainFrame !== false && onEkycPage(d.requestingUrl, site);
}
function allowedMedia(details, site) {
  const d = details || {};
  if (Array.isArray(d.mediaTypes)) {
    const t = d.mediaTypes;
    if (t.length === 0) return false;
    if (t.every((x) => x === 'audio')) return true;
    return t.every((x) => x === 'video') && cameraPage(d, site);
  }
  if (typeof d.mediaType === 'string') {
    if (d.mediaType === 'audio' || d.mediaType === 'unknown') return true;
    return d.mediaType === 'video' && cameraPage(d, site);
  }
  return false;
}

function allowedPermission(permission, url, site, details) {
  if (!GRANTED.has(permission) || !allowedHost(url || '', site)) return false;
  return permission === 'media' ? allowedMedia(details, site) : true;
}

module.exports = { resolve, allowedHost, allowedPermission, allowedMedia, onEkycPage, EKYC_PAGES, externalOk, externalHref, PROD_SITE, PROD_API };
