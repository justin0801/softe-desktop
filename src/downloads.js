'use strict';
// Tải tệp về như một trình duyệt: lưu thẳng vào thư mục Tải xuống (không hộp hỏi chỗ lưu), tên an toàn, không ghi đè tệp cũ, báo khi xong.
// Phần thuần (không cần Electron; test/downloads.test.js); main.js chỉ nối dây. App không bao giờ MỞ tệp tải về (chỉ người dùng mở).
const path = require('node:path');

const MAX_NAME = 120;
// Tên thiết bị của Windows (CON, NUL, COM1, COM¹, LPT², CONIN$...): tên là thiết bị dù có phần mở rộng ("CON.tar.gz", "con .txt"), nên so với phần trước dấu chấm ĐẦU TIÊN.
const RESERVED = /^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$|clock\$)$/i;
// Ký tự bỏ khỏi tên: điều khiển, ĐỊNH DẠNG (vô hình và đổi chiều chữ: U+200B-200F, 202A-202E, 2060-206F kể cả 2066-2069, 061C, FEFF...), ngắt dòng / đoạn; và những ký tự Windows cấm.
const HIDDEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;
const FORBIDDEN = /[<>:"|?*]/g;
// Phần mở rộng mà một cú bấm đúp chạy chương trình, cài đặt, hay mở lối tắt (cả loại làm lộ mật khẩu đăng nhập Windows qua mạng: .scf, .url, .library-ms...). softe.ai không tạo tệp loại này
// cho người dùng, nên tệp mang tên đó bị đổi thành "<tên>.download": giữ nguyên dữ liệu, không chạy được bằng một cú bấm đúp. Chỉ xét phần mở rộng CUỐI.
const RISKY = new Set(['exe', 'msi', 'msp', 'mst', 'com', 'scr', 'pif', 'bat', 'cmd', 'vbs', 'vbe', 'jse', 'wsf', 'wsh', 'ps1', 'ps1xml', 'ps2', 'ps2xml', 'psc1', 'psc2',
  'hta', 'cpl', 'msc', 'reg', 'inf', 'lnk', 'url', 'scf', 'library-ms', 'search-ms', 'searchconnector-ms', 'settingcontent-ms', 'website', 'application', 'gadget', 'chm',
  'appx', 'appxbundle', 'msix', 'msixbundle', 'appinstaller', 'jar', 'iso', 'vhd', 'vhdx',
  'app', 'command', 'terminal', 'workflow', 'action', 'scpt', 'scptd', 'pkg', 'mpkg']);
const extOf = (name) => { const dot = name.lastIndexOf('.'); return dot > 0 ? name.slice(dot + 1).toLowerCase() : ''; };

// Tên tệp do trang đưa ra là dữ liệu không đáng tin: bỏ đường dẫn, ký tự điều khiển / vô hình / đổi chiều / cấm của Windows, dấu chấm đầu, tên thiết bị; không rỗng.
function safeName(raw, fallback = 'softe-file') {
  let name = typeof raw === 'string' ? raw : '';
  name = name.normalize('NFC').split(/[\\/]/).pop();
  name = name.replace(HIDDEN, '').replace(FORBIDDEN, '').replace(/\s+/g, ' ').trim();
  name = name.replace(/^\.+/, '').replace(/[. ]+$/, '');
  if (!name) return fallback;
  if (RESERVED.test(name.split('.')[0].replace(/ +$/, ''))) name = `_${name}`;
  if (name.length > MAX_NAME) {   // cắt phần tên, giữ phần mở rộng cuối
    const dot = name.lastIndexOf('.');
    const ext = dot > 0 ? name.slice(dot) : '';
    name = name.slice(0, dot > 0 ? Math.max(1, MAX_NAME - ext.length) : MAX_NAME) + ext;
  }
  return RISKY.has(extOf(name)) ? `${name}.download` : name;
}

// Chỗ lưu KHÔNG trùng tệp đã có: "bao-cao.pdf", "bao-cao (1).pdf", "bao-cao (2).pdf"... `exists(file)` hỏi tệp có sẵn chưa. Không bao giờ trả về đường dẫn đang có tệp
// (lưu vào đó là ghi đè): hết 999 số thì thử vài tên có dấu thời gian, vẫn trùng thì trả null (Electron hỏi người dùng chọn chỗ lưu).
function uniquePath(dir, name, exists, stamp = () => Date.now().toString(36)) {
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  let file = path.join(dir, name);
  for (let n = 1; exists(file); n++) {
    if (n < 1000) { file = path.join(dir, `${stem} (${n})${ext}`); continue; }
    if (n >= 1005) return null;
    file = path.join(dir, `${stem} (${stamp()}${n - 1000})${ext}`);
  }
  return file;
}

// Tiến độ cho thanh tác vụ / Dock: 0 đến 1; chưa biết tổng thì -1 (đang chạy, không rõ bao nhiêu); lỗi dữ liệu thì -1.
function progress(received, total) {
  if (!Number.isFinite(received) || !Number.isFinite(total) || total <= 0) return -1;
  return Math.max(0, Math.min(1, received / total));
}

module.exports = { MAX_NAME, RISKY, safeName, uniquePath, progress };
