'use strict';
// Nhận diện của app máy tính: MỘT nơi giữ màu của logo hoa năm cánh và nền, cùng số với web (softe-fe tools/extra.css: --g1..--g5, --hub-bg) và app điện thoại.
// Dùng bởi tools/build-brand.mjs (dựng biểu tượng, nền cài đặt) và test/brand.test.js (khóa cho khớp src/pages/page.css và shell.BACKGROUNDS). Không có logic.
const PETALS = Object.freeze({
  dark: Object.freeze(['#8CC4FF', '#7CF2C8', '#FF9DB0', '#B3A6FF', '#FFC27A']),
  light: Object.freeze(['#3F86E8', '#13B98B', '#EE5B88', '#7B61E8', '#E69A1F']),
});
const DARK_BG = '#060A10';
const LIGHT_BG = '#EDF2F8';
const INK = Object.freeze({ dark: '#EEF4F3', light: '#10202A' });
const MUTED = Object.freeze({ dark: '#A9BAB9', light: '#4A5D66' });
const COMPANY = 'CÔNG TY TNHH NEXT VISION CAPITAL VIỆT NAM';

module.exports = { PETALS, DARK_BG, LIGHT_BG, INK, MUTED, COMPANY };
