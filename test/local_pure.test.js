'use strict';
// Phần thuần của xử lý trên máy (src/local): làm sạch chữ, giới hạn, cổng, đọc PDF thật bằng pdf.js đã đưa vào repo, mã băm thư viện.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { cleanText, MAX_TEXT } = require('../src/local/sanitize');
const { LIMITS, deviceClass, estimateMs, tooSlow, textUsable, ocrScale } = require('../src/local/limits');
const { BLANK_BELOW, WS, usefulChars, needsOcr } = require('../src/local/pdf-pages');
const { createGate } = require('../src/local/gate');
const { extractPdfText } = require('../src/local/pdf-text');

const SITE = 'https://softe.ai';
const GB = 1024 ** 3;

const { makePdf } = require('./helpers/make-pdf');

test('cleanText: bỏ ký tự điều khiển và vô hình, cắt đúng trần', () => {
  const dirty = 'a\u0000b​c‮d﻿e\u{E0041}f\r\nxin chào  \n\n\n\n\n\nhết';
  const { text } = cleanText(dirty);
  assert.equal(text, 'abcdef\nxin chào\n\n\nhết');
  assert.deepEqual(cleanText(5), { text: '', truncated: false });
  const big = cleanText('x'.repeat(MAX_TEXT + 10));
  assert.equal(big.text.length, MAX_TEXT); assert.equal(big.truncated, true);
  const pair = cleanText('a😀', 2); // không cắt giữa cặp thay thế
  assert.equal(pair.text, 'a'); assert.equal(pair.truncated, true);
  assert.equal(cleanText('a\uD800b').text, 'ab'); // ký tự thay thế lẻ bị bỏ
});

test('deviceClass: chỉ ok khi đủ RAM, CPU, cắm điện, máy không nóng; không biết gì là yếu', () => {
  const good = { totalMem: 16 * GB, cpus: 8, onBattery: false, thermal: 'nominal' };
  assert.equal(deviceClass(good), 'ok');
  assert.equal(deviceClass({ ...good, totalMem: 4 * GB }), 'weak');
  assert.equal(deviceClass({ ...good, cpus: 2 }), 'weak');
  assert.equal(deviceClass({ ...good, onBattery: true }), 'weak');
  assert.equal(deviceClass({ ...good, onBattery: undefined }), 'weak');
  assert.equal(deviceClass({ ...good, thermal: 'serious' }), 'weak');
  assert.equal(deviceClass({ ...good, thermal: 'critical' }), 'weak');
  assert.equal(deviceClass(), 'weak');
  assert.equal(deviceClass({ ...good, totalMem: NaN }), 'weak');
});

test('ước lượng thời gian: quá 40 giây thì không bắt đầu', () => {
  assert.equal(tooSlow(estimateMs(100)), false);
  assert.equal(tooSlow(estimateMs(500)), true);
  assert.equal(tooSlow(estimateMs(-1)), true);
  assert.equal(tooSlow(estimateMs(NaN)), true);
});

test('textUsable: rỗng, toàn khoảng trắng, hay lặp vài ký tự thì không dùng được', () => {
  assert.equal(textUsable(''), false);
  assert.equal(textUsable('   \n\t '), false);
  assert.equal(textUsable(null), false);
  assert.equal(textUsable(42), false);
  assert.equal(textUsable('a'.repeat(500)), false);
  assert.equal(textUsable('□□□□ □□□□ □□□□'.repeat(50)), false);
  assert.equal(textUsable('Hóa đơn 12345'), true, 'chữ ngắn nhưng thật vẫn dùng được: máy chủ cũng không bỏ nó');
  assert.equal(textUsable('Đây là một đoạn văn bản tiếng Việt đủ dài và đa dạng.'), true);
});

// ---- luật "trang nào cần OCR" (pdf-pages.js = bản JavaScript của softe-be/app/services/pdf_pages.py) ----
const scannedFooter = (n, of = 30) => `Scanned with CamScanner - page ${n} of ${of}`;

test('trang cần OCR: dòng chân trang lặp ở mọi trang không làm PDF quét trông như có chữ (ca của máy chủ)', () => {
  assert.equal(BLANK_BELOW, 80);
  const scan = Array.from({ length: 30 }, (_, i) => `${scannedFooter(i + 1)}\n${i + 1}`);
  assert.deepEqual(needsOcr(scan), Array.from({ length: 30 }, (_, i) => i));
  assert.deepEqual(needsOcr(['a real page. '.repeat(20), scannedFooter(2, 3), scannedFooter(3, 3)]), [1, 2]);
  assert.deepEqual(needsOcr(['x'.repeat(200)]), []);
  assert.deepEqual(needsOcr(['tiny']), [0]);
  assert.deepEqual(needsOcr([]), []);
});

test('trang cần OCR: số trang, dòng lặp, ranh giới 80 ký tự, tệp hai trang', () => {
  // một trang chỉ có số trang (nhiều kiểu) không có chữ thật
  for (const n of ['3', 'Page 3', 'trang 3 / 30', 'p. 3 of 30', '- 3 -', '(3)', 'PAGE 12', 'Trang 7 trên 9']) assert.deepEqual(needsOcr([n]), [0], n);
  // đúng 80 ký tự thật là đủ, 79 thì chưa
  const real = (n) => Array.from({ length: n }, (_, i) => String.fromCharCode(97 + (i % 26))).join('');
  assert.deepEqual(needsOcr([real(80)]), []);
  assert.deepEqual(needsOcr([real(79)]), [0]);
  // dòng lặp ở ĐÚNG 3 trang là chân trang (không tính), ở 2 trong 4 trang thì vẫn tính; tệp 2 trang thì phải lặp ở cả hai
  const foot = 'Cong ty ABC - tai lieu noi bo (khong duoc sao chep)';
  const body = (k) => real(30 + k).slice(k); // 30 ký tự thật, mỗi trang một khác (khác chữ, không chỉ khác số: số bị che khi so dòng lặp)
  assert.deepEqual(needsOcr([`${foot}\n${body(1)}`, `${foot}\n${body(2)}`, `${foot}\n${body(3)}`]), [0, 1, 2], 'chân trang lặp ở 3 trang: chỉ còn 30 ký tự thật');
  assert.deepEqual(needsOcr([`${foot}\n${body(1)}`, `${foot}\n${body(2)}`, body(3), body(4)]), [2, 3], 'chỉ lặp ở 2 trong 4 trang: chân trang còn được tính');
  assert.deepEqual(needsOcr([`${foot}\n${body(1)}`, `${foot}\n${body(2)}`]), [0, 1], 'tệp hai trang: lặp ở cả hai thì bỏ');
  assert.deepEqual(needsOcr([`${foot}\n${body(1)}`, body(2)]), [1], 'tệp hai trang: chỉ ở một trang thì dòng đó vẫn được tính (50 + 31 ký tự), trang kia chỉ có 31');
});

test('trang cần OCR: chữ Việt, ký tự ngoài mặt phẳng cơ bản và dòng ngắt bằng ký tự lạ đếm như Python', () => {
  const vi = 'Hợp đồng thuê nhà số một, bên A giao nhà cho bên B vào ngày ký hợp đồng này.';
  assert.deepEqual(usefulChars([vi]), [[...vi].length]);
  assert.deepEqual(usefulChars(['😀'.repeat(79)]), [79], 'emoji đếm MỘT, không phải hai (len() của Python)');
  assert.deepEqual(needsOcr(['😀'.repeat(79)]), [0]);
  assert.deepEqual(needsOcr(['😀'.repeat(80)]), []);
  // các ký tự ngắt dòng kiểu Python (\x0b \x0c \x1c-\x1e \x85 U+2028 U+2029) tách dòng: "Page 3" ở giữa vẫn là số trang
  const sep = ['\n', '\r\n', '\r', '\x0b', '\x0c', '\x1c', '\x85', ' ', ' '];
  for (const b of sep) assert.deepEqual(usefulChars([`ab${b}Page 3${b}cd`]), [4], JSON.stringify(b));
  // một chữ cái thuộc \w của Python (như ệ) đứng cạnh số không phải số trang
  assert.deepEqual(usefulChars(['ệ 3']), [3]);
  assert.deepEqual(usefulChars(['٣']), [0], 'chữ số Ả Rập-Ấn Độ là số (\\d của Python)');
  assert.deepEqual(usefulChars(['Page 3　']), [0], 'khoảng trắng toàn chiều bị cắt');
});

test('trang cần OCR: dòng có hàng chục nghìn dấu cách hay dấu chấm liền nhau không làm đứng máy', () => {
  const t0 = Date.now();
  const spaces = (c) => `-${' '.repeat(60000)}${c}`; // mỗi trang một chữ cuối khác nhau (ba dòng giống hệt nhau là dòng lặp: không tính)
  assert.deepEqual(needsOcr([spaces('x'), spaces('y'), spaces('z')]), [], 'một dòng dài 60.002 ký tự không phải số trang: tính đủ');
  assert.deepEqual(needsOcr([spaces('x'), spaces('x'), spaces('x')]), [0, 1, 2], 'cùng một dòng ở ba trang là chân trang: không tính');
  const dots = `${'. '.repeat(30000)}x`;
  assert.deepEqual(needsOcr([dots]), []);
  assert.deepEqual(needsOcr([`${' '.repeat(50000)}3${' '.repeat(50000)}`]), [0], 'số trang giữa hàng nghìn dấu cách');
  assert.deepEqual(needsOcr([`${'\u3000'.repeat(40000)}`]), [0], 'toàn khoảng trắng: không có dòng nào');
  assert.ok(Date.now() - t0 < 1500, `chậm: ${Date.now() - t0} ms`);
});

// Đối chiếu từng kết quả với bản Python của máy chủ khi softe-be nằm cạnh và có python3 (không có thì bỏ qua, như các test đọc softe-be khác).
function pythonPages(inputs) {
  const fs = require('node:fs');
  const f = path.join(__dirname, '..', '..', 'softe-be', 'app', 'services', 'pdf_pages.py');
  if (!fs.existsSync(f)) return null;
  const cp = require('node:child_process');
  const code = [
    'import importlib.util, json, sys',
    `spec = importlib.util.spec_from_file_location("pdf_pages", ${JSON.stringify(f)})`,
    'm = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)',
    'data = json.load(sys.stdin)',
    'ws = [c for c in range(0x110000) if chr(c).isspace()]',
    'print(json.dumps({"blank": m.BLANK_BELOW, "ws": ws, "cases": [{"useful": m.useful_chars(p), "ocr": m.needs_ocr(p)} for p in data]}, ensure_ascii=False))',
  ].join('\n');
  const r = cp.spawnSync('python3', ['-I', '-c', code], { input: JSON.stringify(inputs), encoding: 'utf8', maxBuffer: 200 * 1024 * 1024 });
  if (r.error || r.status !== 0) return null;
  return JSON.parse(r.stdout);
}

test('trang cần OCR: cùng kết quả với pdf_pages.py của máy chủ trên 600 tệp ngẫu nhiên (đọc softe-be khi nằm cạnh)', () => {
  let seed = 20261204;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const num = (n) => Math.floor(rnd() * n);
  const ALPHA = ['a', 'b', 'Z', 'é', 'ệ', 'Ư', 'ß', 'İ', 'ı', 'ſ', 'K', 'Σ', 'ς', '٣', '５', '²', '½', 'Ⅷ', '_', '-', '/', '.', ',', ':', '—', '–', '•', '…', '日', '本', '😀', '́'];
  const SP = [' ', ' ', ' ', '\t', ' ', ' ', '　', ' ', '﻿', '\x1c', '\x85', '​'];
  const BRK = ['\n', '\n', '\n', '\r\n', '\r', '\x0b', '\x0c', '\x1c', '\x1d', '\x1e', '\x85', ' ', ' '];
  const WORDS = ['page', 'Page', 'PAGE', 'trang', 'Trang', 'TRANG', 'p', 'P', 'p.', 'of', 'OF', 'trên', 'TRÊN', 'scanned', 'with', 'Scanned with CamScanner', 'Cong ty ABC', 'Tai lieu noi bo'];
  const tok = () => { const r = rnd(); if (r < 0.18) return String(num(100000)); if (r < 0.3) return pick(WORDS); if (r < 0.5) return pick(ALPHA); if (r < 0.62) return pick(SP); if (r < 0.7) return pick(['/', '-', ' / ', ' - ', ' of ']); return Array.from({ length: 1 + num(9) }, () => pick(ALPHA)).join(''); };
  const line = () => {
    const k = rnd();
    if (k < 0.25) return pick(['', 'Page ', 'trang ', 'p. ', 'P', '- ', '— ', '(', '[']) + String(num(100000)) + pick(['', ' / ', ' of ', ' trên ', '-', '/', ' - ']) + (rnd() < 0.6 ? String(num(100000)) : '') + pick(['', ' ', ')', ']', ' -', '.']);
    if (k < 0.45) return scannedFooter(1 + num(30), 1 + num(30));
    if (k < 0.6) return pick(['Cong ty ABC', 'Tai lieu noi bo', 'Header line', 'BÁO CÁO NĂM 2026']) + (rnd() < 0.5 ? ` ${num(10)}` : '');
    return Array.from({ length: 1 + num(40) }, tok).join(' ');
  };
  const page = () => { let out = ''; for (let i = pick([0, 0, 1, 1, 2, 3, 5, 8, 20]); i > 0; i -= 1) out += pick(['', '  ', '\t', '  ']) + line() + pick(BRK); return out; };
  const inputs = Array.from({ length: 600 }, () => Array.from({ length: pick([0, 1, 1, 2, 2, 3, 3, 4, 6, 10, 30]) }, page));
  const py = pythonPages(inputs);
  if (!py) return;
  assert.equal(BLANK_BELOW, py.blank, 'BLANK_BELOW phải bằng máy chủ');
  // lớp khoảng trắng: đúng 29 ký tự mà str.isspace() của Python nhận
  const wsRe = new RegExp(`^${WS}$`, 'u');
  const js = []; for (let c = 0; c < 0x110000; c += 1) if (!(c >= 0xD800 && c <= 0xDFFF) && wsRe.test(String.fromCodePoint(c))) js.push(c);
  assert.deepEqual(js, py.ws, 'khoảng trắng giống Python');
  let nonEmpty = 0;
  inputs.forEach((pages, i) => {
    assert.deepEqual(usefulChars(pages), py.cases[i].useful, `ca ${i}: ${JSON.stringify(pages).slice(0, 200)}`);
    assert.deepEqual(needsOcr(pages), py.cases[i].ocr, `ca ${i} (OCR)`);
    if (py.cases[i].ocr.length) nonEmpty += 1;
  });
  assert.ok(nonEmpty > 100 && nonEmpty < 600, `bộ thử phải có cả ca cần và không cần OCR (${nonEmpty})`);
});

const top = (over = {}) => ({ key: 'f1', url: `${SITE}/chat`, isTop: true, ...over });

test('cổng: chỉ khung trên cùng của softe.ai, có mã đúng, một việc một lúc', () => {
  const gate = createGate({ site: SITE });
  assert.equal(gate.hello(top({ isTop: false })), null, 'khung con không được cấp mã');
  assert.equal(gate.hello(top({ url: 'https://evil.example/' })), null);
  assert.equal(gate.hello(top({ url: 'http://softe.ai/' })), null, 'khác giao thức');
  assert.equal(gate.hello(top({ url: 'https://softe.ai.evil.example/' })), null);
  assert.equal(gate.hello(top({ url: 'file:///x' })), null);
  assert.equal(gate.hello(top({ url: 'https://softe.ai:8443/' })), null, 'khác cổng');
  assert.equal(gate.hello(top({ url: 'https://softe.ai:443/chat' })) !== null, true, 'cổng mặc định viết rõ vẫn là cùng cổng');
  assert.equal(gate.hello({ ...top(), key: undefined }), null);
  const tok = gate.hello(top());
  assert.match(tok, /^[0-9a-f]{48}$/);
  assert.equal(gate.admit(top(), 'sai', { size: 10 }).reason, 'off');
  assert.equal(gate.admit(top({ isTop: false }), tok, { size: 10 }).reason, 'off');
  assert.equal(gate.admit(top({ url: 'https://evil.example/' }), tok, { size: 10 }).reason, 'off');
  assert.equal(gate.admit(top({ url: 'https://www.softe.ai/chat' }), tok, { size: 10 }).reason, 'off', 'đổi gốc (www) là mã hết hiệu lực');
  assert.equal(gate.admit(top({ key: 'f2' }), tok, { size: 10 }).reason, 'off', 'mã chỉ của khung được cấp');
  assert.equal(gate.admit(top(), tok, { size: 0 }).reason, 'unsupported');
  assert.equal(gate.admit(top(), tok, { size: LIMITS.maxBytes + 1 }).reason, 'too_large');
  const a = gate.admit(top(), tok, { size: 10 });
  assert.equal(a.ok, true);
  assert.equal(gate.admit(top(), tok, { size: 10 }).reason, 'busy', 'một việc một lúc');
  a.release(); a.release();
  assert.equal(gate.busy, false);
  assert.equal(gate.admit(top(), tok, { size: 10 }).ok, true);
});

test('cổng: web chuyển trang tại chỗ (pushState, không tải lại) thì mã còn dùng được; tải trang khác thì phải xin mã mới', () => {
  const gate = createGate({ site: SITE });
  const tok = gate.hello(top({ url: `${SITE}/files` }));
  const a = gate.admit(top({ url: `${SITE}/chat/6f1b2c3d` }), tok, { size: 10 });
  assert.equal(a.ok, true, 'Electron đổi frame.url theo pushState: đòi cùng đường dẫn thì mọi PDF sau lần chuyển trang đầu đều bị đẩy về máy chủ');
  a.release();
  gate.forget('f1');
  assert.equal(gate.admit(top(), tok, { size: 10 }).reason, 'off', 'khung bị quên (trang đã tải lại): mã cũ hết');
});

test('cổng: tối đa 6 việc mỗi phút, qua phút thì được lại', () => {
  let t = 1_000_000;
  const gate = createGate({ site: SITE, now: () => t });
  const tok = gate.hello(top());
  for (let i = 0; i < LIMITS.perMinute; i += 1) { const a = gate.admit(top(), tok, { size: 5 }); assert.equal(a.ok, true); a.release(); t += 1000; }
  assert.equal(gate.admit(top(), tok, { size: 5 }).reason, 'busy');
  t += 61_000;
  assert.equal(gate.admit(top(), tok, { size: 5 }).ok, true);
});

test('cổng: quên khung thì mã hết hiệu lực', () => {
  const gate = createGate({ site: SITE });
  const tok = gate.hello(top());
  gate.forget('f1');
  assert.equal(gate.admit(top(), tok, { size: 5 }).reason, 'off');
});

test('thư viện bên thứ ba đã đưa vào repo (pdf.js, tesseract.js) khớp mã băm đã khóa, và mọi tệp vendor đều có mã băm', () => {
  const vendor = path.join(__dirname, '..', 'src', 'local', 'vendor');
  for (const part of ['pdfjs', 'tesseract']) {
    const dir = path.join(vendor, part);
    const meta = JSON.parse(fs.readFileSync(path.join(dir, 'VENDOR.json'), 'utf8'));
    assert.ok(meta.package && meta.license === 'Apache-2.0', part);
    const listed = Object.keys(meta.files).sort();
    const onDisk = [];
    (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (e.name !== 'VENDOR.json') onDisk.push(path.relative(dir, f).split(path.sep).join('/')); } }(dir));
    assert.deepEqual(onDisk.sort(), listed, `${part}: tệp trên đĩa và sổ mã băm phải đúng bằng nhau`);
    for (const [file, sha] of Object.entries(meta.files)) {
      assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, file))).digest('hex'), sha, `${part}/${file} bị đổi: cập nhật VENDOR.json có chủ đích`);
    }
  }
});

test('tỉ lệ vẽ trang để OCR: tối đa 2 lần, trang khổng lồ thì nhỏ lại để không vượt 12 triệu điểm ảnh', () => {
  assert.equal(ocrScale(595, 842), 2);
  const huge = ocrScale(14400, 14400);
  assert.ok(huge < 0.3 && huge >= 0.05);
  assert.ok(14400 * huge * 14400 * huge <= 12_000_000 * 1.001, 'ảnh sau khi vẽ không vượt 12 triệu điểm');
  assert.equal(ocrScale(0, 0) <= 2, true);
});

async function loadPdfjs() {
  // Trong cửa sổ ẩn (Chromium) các lớp này có sẵn; ở Node chỉ cần bản giả tối thiểu để thư viện nạp được (không vẽ gì, chỉ lấy chữ).
  for (const n of ['DOMMatrix', 'Path2D', 'ImageData']) if (!globalThis[n]) globalThis[n] = class { constructor() { this.a = this.d = 1; } };
  const pdfjs = await import('../src/local/vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = require('node:url').pathToFileURL(path.join(__dirname, '..', 'src', 'local', 'vendor', 'pdfjs', 'pdf.worker.min.mjs')).href;
  return pdfjs;
}
const LONG = 'Hop dong thue nha so mot hai ba bon nam sau bay tam chin. Ben A giao nha cho ben B vao ngay ky hop dong, tien thue tra moi thang mot lan.';
// Một trang khác hẳn (hai trang giống nhau từng dòng là đầu / chân trang: đúng luật, nhưng không phải điều các test dưới đây muốn thử).
const OTHER = 'Phu luc hai: bang ke cac khoan phi dich vu. Phi quan ly moi thang mot trieu dong, phi gui xe hai tram nghin dong, dien nuoc tinh theo dong ho.';

test('đọc PDF thật bằng pdf.js: lấy chữ, trang, và từ chối tệp xấu', async () => {
  const pdfjs = await loadPdfjs();
  const long = LONG;
  const ok = await extractPdfText(pdfjs, makePdf([long, `${OTHER} trang hai`]));
  assert.equal(ok.ok, true, JSON.stringify(ok));
  assert.equal(ok.pages, 2);
  assert.match(ok.text, /Hop dong thue nha/);
  assert.match(ok.text, /trang hai/);
  assert.equal(ok.truncated, false);
  assert.equal((await extractPdfText(pdfjs, new Uint8Array(0))).reason, 'unsupported');
  assert.equal((await extractPdfText(pdfjs, new Uint8Array(Buffer.from('not a pdf at all')))).reason, 'unsupported');
  assert.equal((await extractPdfText(pdfjs, 'chuỗi')).reason, 'unsupported');
  const broken = makePdf([long]).slice(0, 120); // PDF bị cắt cụt
  assert.equal((await extractPdfText(pdfjs, broken)).ok, false);
  // gần như không có chữ, hay chỉ có chân trang: coi như ảnh quét, và không có OCR thì để máy chủ làm
  assert.deepEqual(await extractPdfText(pdfjs, makePdf(['.'])), { ok: false, reason: 'needs_ocr' });
  assert.deepEqual(await extractPdfText(pdfjs, makePdf(['Trang 1/1 Cong ty ABC Tai lieu noi bo'])), { ok: false, reason: 'needs_ocr' });
  const late = await extractPdfText(pdfjs, makePdf([long]), { deadline: 0, now: () => 5 });
  assert.equal(late.reason, 'timeout');
  const cut = await extractPdfText(pdfjs, makePdf([long, OTHER, `${long} ${OTHER}`]), { maxPages: 2 });
  assert.equal(cut.ok, true); assert.equal(cut.truncated, true); assert.equal(cut.pages, 3);
});

test('đọc PDF thật: chỉ các trang gần như không có chữ được OCR, theo đúng thứ tự, và lấy bản dài hơn của từng trang (như máy chủ)', async () => {
  const pdfjs = await loadPdfjs();
  const text1 = `${LONG} ${LONG}`; // trang 1 có chữ thật
  const pdf = makePdf([text1, scannedFooter(2, 3), scannedFooter(3, 3)]);
  const asked = [];
  const ocr = async (doc, pageNumbers) => { asked.push([...pageNumbers]); assert.equal(typeof doc.getPage, 'function'); return pageNumbers.map((n) => `OCR cua trang ${n} voi du chu de dai hon dong chan trang rat nhieu lan`); };
  const got = await extractPdfText(pdfjs, pdf, { ocr });
  assert.equal(got.ok, true, JSON.stringify(got));
  assert.deepEqual(asked, [[2, 3]], 'chỉ trang 2 và 3 (số trang từ 1): trang 1 đã có chữ');
  assert.equal(got.pages, 3);
  assert.ok(got.text.indexOf('Hop dong thue nha') < got.text.indexOf('OCR cua trang 2') && got.text.indexOf('OCR cua trang 2') < got.text.indexOf('OCR cua trang 3'), 'đúng thứ tự trang');
  assert.doesNotMatch(got.text, /CamScanner/, 'chữ OCR dài hơn chân trang nên thay hẳn (như máy chủ)');
  // OCR ngắn hơn lớp chữ thì giữ lớp chữ của trang đó
  const short = await extractPdfText(pdfjs, makePdf([text1, 'Ghi chu: Hóa đơn 12345', 'Ghi chu: Hóa đơn 67890']), { ocr: async (d, ns) => ns.map(() => 'x') });
  assert.equal(short.ok, true); assert.match(short.text, /12345/); assert.match(short.text, /67890/);
  // không cần OCR thì không gọi OCR
  let called = false;
  const plain = await extractPdfText(pdfjs, makePdf([text1, `${OTHER} ${OTHER}`]), { ocr: async () => { called = true; return []; } });
  assert.equal(plain.ok, true); assert.equal(called, false);
  // nhiều trang cần OCR hơn mức của máy này (OCR trên máy chậm): máy chủ làm, KHÔNG gọi OCR
  called = false;
  const many = await extractPdfText(pdfjs, makePdf(Array.from({ length: 4 }, (_, i) => scannedFooter(i + 1, 4))), { ocr: async () => { called = true; return []; }, ocrMaxPages: 3 });
  assert.deepEqual(many, { ok: false, reason: 'needs_ocr' }); assert.equal(called, false);
  const exact = await extractPdfText(pdfjs, makePdf(Array.from({ length: 3 }, (_, i) => scannedFooter(i + 1, 3))), { ocr: async (d, ns) => ns.map((n) => `OCR trang ${n} co chu that su rat dai de qua kiem tra `.repeat(2)), ocrMaxPages: 3 });
  assert.equal(exact.ok, true, JSON.stringify(exact));
  // OCR hết giờ / lỗi / trả sai số trang: không bao giờ trả nửa chừng
  const timeout = await extractPdfText(pdfjs, pdf, { ocr: async () => { throw Object.assign(new Error('x'), { reason: 'timeout' }); } });
  assert.deepEqual(timeout, { ok: false, reason: 'timeout' });
  assert.deepEqual(await extractPdfText(pdfjs, pdf, { ocr: async () => { throw new Error('boom'); } }), { ok: false, reason: 'failed' });
  assert.deepEqual(await extractPdfText(pdfjs, pdf, { ocr: async () => ['chỉ một trang'] }), { ok: false, reason: 'failed' });
  assert.deepEqual(await extractPdfText(pdfjs, pdf, { ocr: async () => null }), { ok: false, reason: 'failed' });
  // OCR ra toàn trống (trang trắng thật) thì không có gì để gửi: máy chủ làm
  assert.deepEqual(await extractPdfText(pdfjs, makePdf(['.']), { ocr: async (d, ns) => ns.map(() => '') }), { ok: false, reason: 'needs_ocr' });
});
