'use strict';
// Luật của cầu nối `window.softeLocal` (đọc PDF ngay trên máy): phần thuần, không cần Electron (test/local.test.js).
// Hợp đồng với web là CỐ ĐỊNH (softe-fe src/lib/local-extract.ts; softe-be docs/ung-dung-may-tinh-chay-cuc-bo.md mục 3 và 10):
//   capabilities() -> { extract: 'ok' | 'weak' | 'off', kinds: string[], maxBytes: number }
//   extract(bytes, { name, kind: 'pdf' }) -> { ok: true, text, pages, truncated, by: 'desktop/x.y.z' } | { ok: false, reason }
// Máy chủ không tin gì từ đây: nó kiểm lại chữ như chữ người dùng gõ. Mọi lỗi ở đây chỉ làm web gửi tệp cho máy chủ đọc như cũ.
const { allowedHost } = require('../config');

const VERSION = 1;
const KINDS = Object.freeze(['pdf']);
const MAX_BYTES = 40 * 1024 * 1024;          // tệp lớn hơn: máy chủ đọc (web không hỏi quá cỡ này)
const MAX_TEXT = 1_500_000;                  // đúng softe-be client_text.MAX_TEXT
const MAX_TEXT_PAGES = 500;                  // đọc tối đa ngần này trang chữ (như máy chủ)
const JOB_TIMEOUT_MS = 60 * 1000;            // quá giờ thì giết cả cửa sổ đọc
const MAX_MEMORY_KB = 1024 * 1024;           // cửa sổ đọc quá 1 GB thì giết
const MIN_RAM_BYTES = 8 * 1024 ** 3;         // dưới 8 GB: máy yếu, để máy chủ đọc
const MIN_CPUS = 4;
const MIN_CHARS_PER_PAGE = 40;               // ít chữ hơn mức này mỗi trang: coi là PDF ảnh quét, máy chủ có OCR
const CALLS_PER_MINUTE = 8;
const REASONS = Object.freeze(['weak', 'off', 'timeout', 'too_large', 'unsupported', 'needs_ocr', 'busy', 'failed']);
const MODES = Object.freeze(['server', 'auto']);   // "Luôn dùng máy chủ" (mặc định) | "Tự động"

function refuse(reason) { return Object.freeze({ ok: false, reason: REASONS.includes(reason) ? reason : 'failed' }); }

// Lời gọi chỉ được nhận khi người gọi là KHUNG TRÊN CÙNG của cửa sổ chính của app, ở đúng gốc `https://softe.ai` (hoặc địa chỉ thử khi chạy từ mã nguồn).
// Cửa sổ con, iframe, trang riêng của app (màn chờ, mất mạng) và mọi địa chỉ khác bị từ chối.
function senderTrusted(info, site) {
  const { frameUrl, isMainFrame, isTrustedWindow } = info || {};
  if (isMainFrame !== true || isTrustedWindow !== true || typeof frameUrl !== 'string') return false;
  let u, base;
  try { u = new URL(frameUrl); base = new URL(site); } catch { return false; }
  return allowedHost(frameUrl, site) && u.origin === base.origin;
}

// Máy này đọc được PDF nhanh không? 'weak' = để máy chủ đọc. `m`: { totalMem, cpus, thermal, lowPower }.
function machineGrade(m) {
  const { totalMem, cpus, thermal, lowPower } = m || {};
  if (!(typeof totalMem === 'number') || totalMem < MIN_RAM_BYTES) return 'weak';
  if (!(typeof cpus === 'number') || cpus < MIN_CPUS) return 'weak';
  if (thermal === 'serious' || thermal === 'critical') return 'weak';
  if (lowPower === true) return 'weak';
  return 'ok';
}

// capabilities() cho một người gọi. Chưa bật ở Cài đặt, hay người gọi không đáng tin: 'off'; máy yếu: 'weak'; còn lại 'ok'.
function capabilities({ trusted, mode, machine }) {
  if (trusted !== true || mode !== 'auto') return Object.freeze({ extract: 'off', kinds: [], maxBytes: MAX_BYTES });
  return Object.freeze({ extract: machineGrade(machine), kinds: [...KINDS], maxBytes: MAX_BYTES });
}

// Kiểm đầu vào của extract(): byte của tệp người dùng vừa chọn (không phải đường dẫn), tên, loại. Trả { ok: true, bytes } hoặc { ok: false, reason }.
function checkInput(bytes, opts) {
  if (!opts || typeof opts !== 'object' || opts.kind !== 'pdf') return refuse('unsupported');
  if (typeof opts.name !== 'string' || opts.name.length > 255) return refuse('unsupported');
  let view;
  if (bytes instanceof Uint8Array) view = bytes;
  else if (bytes instanceof ArrayBuffer) view = new Uint8Array(bytes);
  else return refuse('unsupported');
  if (view.byteLength === 0) return refuse('unsupported');
  if (view.byteLength > MAX_BYTES) return refuse('too_large');
  const head = Buffer.from(view.subarray(0, 1024)).toString('latin1');
  if (!head.includes('%PDF-')) return refuse('unsupported');   // không phải PDF thật dù tên thế nào
  return { ok: true, bytes: view };
}

// Bộ đếm lượt gọi: tối đa CALLS_PER_MINUTE mỗi phút, và một việc một lúc (phần "một lúc" do runner giữ).
function makeLimiter(now = Date.now, limit = CALLS_PER_MINUTE) {
  const stamps = [];
  return function allow() {
    const t = now();
    while (stamps.length && t - stamps[0] >= 60_000) stamps.shift();
    if (stamps.length >= limit) return false;
    stamps.push(t);
    return true;
  };
}

// Ký tự điều khiển (trừ tab, xuống dòng) và ký tự vô hình / đổi chiều chữ: bỏ trước khi chữ qua cổng (NUL làm máy chủ từ chối cả lời gọi). Giống web (local-extract.ts).
// eslint-disable-next-line no-control-regex
const NOT_TEXT = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F​-‏‪-‮⁠-⁤﻿]/g;
function cleanText(text) {
  return String(text).replace(NOT_TEXT, '').replace(/[ \t]+\n/g, '\n').replace(/\n{4,}/g, '\n\n\n');
}

// Kết quả cuối cùng của một lần đọc: `parts` = chữ từng trang (đã đọc), `pages` = số trang của tệp. Chỉ trả chuỗi chữ + số trang + cờ cắt bớt + phiên bản.
function buildResult(parts, pages, version) {
  if (!Array.isArray(parts) || !Number.isInteger(pages) || pages < 1) return refuse('failed');
  let text = cleanText(parts.join('\n\n')).trim();
  let truncated = parts.length < pages;
  if (text.length > MAX_TEXT) { text = text.slice(0, MAX_TEXT); truncated = true; }
  const chars = text.replace(/\s+/g, '').length;
  if (chars === 0 || chars / Math.max(1, parts.length) < MIN_CHARS_PER_PAGE) return refuse('needs_ocr');
  if (!/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(String(version))) return refuse('failed');
  return Object.freeze({ ok: true, text, pages, truncated, by: `desktop/${version}` });
}

// Cài đặt "Xử lý trên máy này": chỉ hai giá trị, mặc định "server" (luôn dùng máy chủ). Giá trị lạ về mặc định.
function normalizeMode(v) { return MODES.includes(v) ? v : 'server'; }

module.exports = {
  VERSION, KINDS, MAX_BYTES, MAX_TEXT, MAX_TEXT_PAGES, JOB_TIMEOUT_MS, MAX_MEMORY_KB, MIN_RAM_BYTES, MIN_CPUS, MIN_CHARS_PER_PAGE, CALLS_PER_MINUTE, REASONS, MODES,
  refuse, senderTrusted, machineGrade, capabilities, checkInput, makeLimiter, cleanText, buildResult, normalizeMode,
};
