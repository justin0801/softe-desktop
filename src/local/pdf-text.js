'use strict';
// (Tệp dùng được ở main (CommonJS) và trong cửa sổ ẩn (script thường): bọc trong hàm để không đụng tên toàn cục.)
(function () {
const need = (id) => (typeof require === 'function' ? require(`./${id}`) : globalThis.softeLocalLib[id]);
// Lấy chữ của PDF bằng pdf.js (JavaScript, chạy trong cửa sổ ẩn bị nhốt, không phải ở main), CÙNG CÁCH máy chủ đọc (softe-be tasks_heavy.read_pdf_text):
//   1. lấy lớp chữ của từng trang;
//   2. trang nào gần như không có chữ thật (luật từng trang của pdf-pages.js: bỏ dòng lặp ở các trang và số trang) thì cần OCR;
//   3. OCR chỉ các trang đó (hàm `ocr` được đưa vào: tesseract chỉ có trong cửa sổ ẩn, nên test thay bằng bản giả) và lấy bản DÀI HƠN giữa chữ OCR và lớp chữ của trang.
// Cần OCR mà không có hàm `ocr`, hay nhiều trang hơn `ocrMaxPages` (OCR trên máy chậm hơn máy chủ nhiều), thì trả needs_ocr: máy chủ làm. Một trang OCR không được (hết giờ, lỗi) cũng
// không bao giờ trả nửa chừng: máy chủ làm cả tệp, vì chỉ máy chủ ghi được câu "những trang chưa đọc" mà AI cần biết.
// `pdfjs` được đưa vào để test được ở Node.
const { LIMITS, textUsable } = need('limits');
const { cleanText, MAX_TEXT } = need('sanitize');
const { needsOcr } = need('pdf-pages');

async function extractPdfText(pdfjs, bytes, { maxPages = LIMITS.maxPages, maxChars = MAX_TEXT, deadline = Infinity, now = Date.now, ocr = null, ocrMaxPages = LIMITS.ocrPages } = {}) {
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) return { ok: false, reason: 'unsupported' };
  if (bytes.length < 5 || String.fromCharCode(...bytes.subarray(0, 5)) !== '%PDF-') return { ok: false, reason: 'unsupported' };
  let doc;
  try {
    doc = await pdfjs.getDocument({
      data: bytes.slice(), // pdf.js lấy quyền sở hữu vùng nhớ
      isEvalSupported: false, enableXfa: false, disableFontFace: true, useSystemFonts: false, stopAtErrors: false,
      disableAutoFetch: true, disableStream: true, maxImageSize: LIMITS.ocrMaxPixels, verbosity: 0,
    }).promise;
  } catch (e) {
    return { ok: false, reason: e && e.name === 'PasswordException' ? 'unsupported' : 'failed' };
  }
  try {
    const pages = doc.numPages;
    if (!Number.isInteger(pages) || pages < 1) return { ok: false, reason: 'failed' };
    const take = Math.min(pages, maxPages);
    const texts = []; let chars = 0;
    for (let i = 1; i <= take; i += 1) {
      if (now() > deadline) return { ok: false, reason: 'timeout' };
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      let line = '';
      for (const it of content.items) {
        if (typeof it.str === 'string') line += it.str;
        if (it.hasEOL) line += '\n';
      }
      page.cleanup();
      texts.push(line); chars += line.length;
      if (chars > maxChars * 2) break; // đã quá trần: không đọc thêm
    }
    const wanted = needsOcr(texts); // vị trí (từ 0) của các trang cần OCR
    if (wanted.length) {
      if (typeof ocr !== 'function' || wanted.length > ocrMaxPages) return { ok: false, reason: 'needs_ocr' };
      let got;
      try {
        got = await ocr(doc, wanted.map((i) => i + 1), { deadline, now });
      } catch (e) {
        return { ok: false, reason: e && e.reason === 'timeout' ? 'timeout' : 'failed' };
      }
      if (!Array.isArray(got) || got.length !== wanted.length) return { ok: false, reason: 'failed' };
      wanted.forEach((at, k) => { const t = got[k]; if (typeof t === 'string' && t.trim().length > texts[at].trim().length) texts[at] = t; }); // như máy chủ: bản dài hơn
    }
    const { text, truncated } = cleanText(texts.join('\n\n'), maxChars);
    if (!textUsable(text)) return { ok: false, reason: 'needs_ocr' };
    return { ok: true, text, pages, truncated: truncated || pages > texts.length };
  } catch {
    return { ok: false, reason: 'failed' };
  } finally {
    try { await doc.destroy(); } catch { /* bỏ qua */ }
  }
}

const api = { extractPdfText };
if (typeof module === 'object' && module.exports) module.exports = api; else (globalThis.softeLocalLib = globalThis.softeLocalLib || {})['pdf-text'] = api;
}());
