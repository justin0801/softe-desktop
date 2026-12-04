'use strict';
// Nhận diện của app máy tính: MỘT nơi giữ màu của logo chữ S và nền, cùng số với web (softe-fe docs/bo-nhan-dien.md, tools/extra.css: --g1..--g5, --hub-bg, nút chính) và app điện thoại.
// Dùng bởi tools/build-brand.mjs (dựng biểu tượng, nền cài đặt) và test/brand.test.js (khóa cho khớp src/pages/page.css và shell.BACKGROUNDS). Không có logic.
// Hình của logo là tệp SVG chép NGUYÊN từ web (public/brand/softe-*.svg: src/pages/logo-*.svg, build/icon.svg, build/mark.svg); test so với web khi softe-fe nằm cạnh.
const COLORS = Object.freeze({ cyan: '#00E5FF', blue: '#0077FF', violet: '#7A00FF', black: '#0B0F14', white: '#F5F7FF' });
// Năm bước của dải màu logo (xanh ngọc sang tím) cho giao diện tối và sáng: --g1..--g5 của web.
const STEPS = Object.freeze({
  dark: Object.freeze(['#5CF0FF', '#2CC9FF', '#4D9DFF', '#8E8BFF', '#B57BFF']),
  light: Object.freeze(['#0A9CC4', '#0A84E6', '#0B63F0', '#5548E8', '#7A2BE8']),
});
const DARK_BG = '#060A10';
const LIGHT_BG = '#EDF2F8';
const INK = Object.freeze({ dark: '#EEF4F3', light: '#10202A' });
const MUTED = Object.freeze({ dark: '#A9BAB9', light: '#4A5D66' });
// Nút chính: nền xanh ngọc ở CẢ HAI giao diện, chữ đen xanh; chữ và viền nhấn (vòng tiêu điểm) khác nhau theo giao diện (xanh ngọc không đọc được trên nền sáng).
const BUTTON = Object.freeze({ bg: '#5CF0FF', ink: '#06121A' });
const ACCENT = Object.freeze({ dark: '#5CF0FF', light: '#0A56D6' });
const COMPANY = 'CÔNG TY TNHH NEXT VISION CAPITAL VIỆT NAM';
// Mã định danh của app (bằng "build.appId" của package.json: test giữ). Windows dùng nó làm AppUserModelID: thông báo (tải xong) hiện đúng tên và biểu tượng Softe,
// các cửa sổ gom vào một biểu tượng ở thanh tác vụ, danh sách nhảy gắn đúng với lối tắt do trình cài đặt tạo (trình cài đặt NSIS đặt cùng mã này cho lối tắt Start Menu).
const APP_ID = 'ai.softe.desktop';

module.exports = { COLORS, STEPS, DARK_BG, LIGHT_BG, INK, MUTED, BUTTON, ACCENT, COMPANY, APP_ID };
