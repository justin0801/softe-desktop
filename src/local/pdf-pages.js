'use strict';
// (Tệp dùng được ở main (CommonJS) và trong cửa sổ ẩn (script thường): bọc trong hàm để không đụng tên toàn cục.)
(function () {
// Trang nào của PDF thật sự có chữ. Bản JavaScript của softe-be/app/services/pdf_pages.py: CÙNG luật, CÙNG con số, để chữ đọc trên máy giống chữ máy chủ đọc.
// Một PDF quét từ ứng dụng điện thoại có dòng "Scanned with CamScanner - page 3 of 30" hay số trang ở MỌI trang, nên đếm chữ của cả tệp sẽ nói "PDF này có chữ" và ảnh của các trang
// không bao giờ được đọc. Ở đây một trang chỉ được tính phần các dòng KHÔNG giống nhau ở hầu hết các trang và không chỉ là số trang.
// Hàm thuần (không đọc máy, không Electron): test được ở Node. Test đối chiếu từng kết quả với bản Python khi softe-be nằm cạnh (test/local_pure.test.js).
//
// Python và JavaScript hiểu `\s`, `\w`, `\d`, `strip()`, `splitlines()` hơi khác nhau, nên mọi lớp ký tự ở đây viết RÕ đúng như Python (str, Unicode):
//  - khoảng trắng: 29 ký tự mà str.isspace() của Python nhận (có \x1c-\x1f và \x85, không có ﻿ như JavaScript);
//  - ký tự chữ: \p{L}, \p{N} và dấu gạch dưới (đối chiếu từng ký tự với Python 3.13 / Unicode 15.1: giống hệt);
//  - chữ số: \p{Nd};
//  - ngắt dòng: \n \r \r\n \v \f \x1c \x1d \x1e \x85 U+2028 U+2029 (đúng str.splitlines()).
const BLANK_BELOW = 80; // một trang có ít ký tự thật hơn thế thì bị đọc bằng OCR (máy chủ: pdf_pages.BLANK_BELOW)

const WS = '[\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]';
const NONWORD = '[^\\p{L}\\p{N}_]';
const SPACES = new RegExp(`${WS}+`, 'gu');
const DIGITS = /\p{Nd}+/gu;
const LINE_BREAK = new RegExp('\\r\\n|[\\n\\r\\v\\f\\x1c\\x1d\\x1e\\x85\\u2028\\u2029]', 'u');
// "page 3", "trang 3 / 30", "p. 3 of 30", "- 3 -", "3": chỉ là số trang. (Chạy trên dòng đã gom khoảng trắng về một dấu cách: không đổi kết quả
// vì khoảng trắng nào cũng thuộc cả \s lẫn \W, và tránh khớp lùi chậm khi một dòng có hàng nghìn dấu cách liền nhau.)
const PAGE_NUMBER = new RegExp(`^${NONWORD}*(?:page|trang|p\\.?)?${WS}*\\p{Nd}{1,5}(?:${WS}*(?:/|of|trên|-)${WS}*\\p{Nd}{1,5})?${NONWORD}*$`, 'iu');

// Khoảng trắng theo Python (str.isspace) của một đơn vị UTF-16: cùng danh sách với WS ở trên (đều trong mặt phẳng cơ bản).
function isSpace(c) {
  return (c >= 0x09 && c <= 0x0d) || (c >= 0x1c && c <= 0x20) || c === 0x85 || c === 0xa0 || c === 0x1680 || (c >= 0x2000 && c <= 0x200a)
    || c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f || c === 0x3000;
}
// Cắt khoảng trắng hai đầu bằng vòng lặp (không dùng /^\s+|\s+$/: biểu thức đó chạy bậc hai khi giữa dòng có hàng chục nghìn dấu cách liền nhau).
function strip(s) {
  let a = 0; let b = s.length;
  while (a < b && isSpace(s.charCodeAt(a))) a += 1;
  while (b > a && isSpace(s.charCodeAt(b - 1))) b -= 1;
  return a === 0 && b === s.length ? s : s.slice(a, b);
}
const collapse = (s) => s.replace(SPACES, ' ');
// Đếm điểm mã như len() của Python (không phải đơn vị UTF-16: một chữ ngoài mặt phẳng cơ bản, như emoji, là MỘT).
function length(s) {
  let n = 0;
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    if (c >= 0xD800 && c <= 0xDBFF && i + 1 < s.length) { const d = s.charCodeAt(i + 1); if (d >= 0xDC00 && d <= 0xDFFF) i += 1; }
    n += 1;
  }
  return n;
}

// Dòng với các con số bị che: "page 3 of 30" và "page 4 of 30" là cùng một dòng.
function shapeOf(line) { return strip(collapse(line.toLowerCase().replace(DIGITS, '#'))); }

function linesOf(page) {
  const out = [];
  for (const raw of String(page).split(LINE_BREAK)) { const line = strip(raw); if (line) out.push(line); }
  return out;
}

// Mỗi trang: các dòng đã cắt khoảng trắng kèm dạng (shape) và cờ "chỉ là số trang".
function analyse(pages) {
  return pages.map((page) => linesOf(page).map((line) => ({ line, shape: shapeOf(line), number: PAGE_NUMBER.test(collapse(line)) })));
}

// Các dòng (đã che số) có mặt ở ít nhất ba trang, hoặc ở cả hai trang của tệp hai trang: watermark, đầu trang, chân trang.
function boilerplate(analysed) {
  if (analysed.length < 2) return new Set();
  const need = Math.min(3, analysed.length);
  const seen = new Map();
  for (const page of analysed) for (const shape of new Set(page.map((l) => l.shape))) seen.set(shape, (seen.get(shape) || 0) + 1);
  const out = new Set();
  for (const [shape, count] of seen) if (count >= need) out.add(shape);
  return out;
}

// Với mỗi trang: số ký tự còn lại sau khi bỏ các dòng lặp ở các trang và các dòng chỉ là số trang.
function usefulChars(pages) {
  const analysed = analyse(pages);
  const boiler = boilerplate(analysed);
  return analysed.map((page) => {
    let sum = 0;
    for (const l of page) if (!l.number && !boiler.has(l.shape)) sum += length(l.line);
    return sum;
  });
}

// Vị trí (từ 0) của các trang gần như không có chữ thật, theo thứ tự trang.
function needsOcr(pages) {
  const out = [];
  usefulChars(pages).forEach((count, i) => { if (count < BLANK_BELOW) out.push(i); });
  return out;
}

const api = { BLANK_BELOW, WS, usefulChars, needsOcr, shapeOf, linesOf };
if (typeof module === 'object' && module.exports) module.exports = api; else (globalThis.softeLocalLib = globalThis.softeLocalLib || {})['pdf-pages'] = api;
}());
