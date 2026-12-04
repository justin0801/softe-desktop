'use strict';
// Menu chuột phải (src/context.js): phần thuần, không cần Electron.
const test = require('node:test');
const assert = require('node:assert');
const { contextTemplate, mailAddress, MAX_SUGGESTIONS } = require('../src/context');
const { TEXTS } = require('../src/texts');

const kinds = (items) => items.map((i) => i.role || i.type || i.label);
const make = (params, t = TEXTS.vi) => {
  const log = [];
  const items = contextTemplate(params, t, { open: (u) => log.push(['open', u]), copy: (s) => log.push(['copy', s]) });
  return { items, log };
};

test('ô nhập: Hoàn tác, Làm lại, rồi Cắt, Sao chép, Dán, Chọn tất cả (chữ do Electron dịch theo máy)', () => {
  assert.deepStrictEqual(kinds(make({ isEditable: true, selectionText: '' }).items), ['undo', 'redo', 'separator', 'cut', 'copy', 'paste', 'selectAll']);
  assert.deepStrictEqual(kinds(make({ isEditable: true, selectionText: 'đã chọn' }).items), ['undo', 'redo', 'separator', 'cut', 'copy', 'paste', 'selectAll'], 'ô nhập thì luôn đủ bộ');
});

test('chữ đã chọn ngoài ô nhập: chỉ Sao chép; chỗ trống hay chỉ dấu cách: không có menu', () => {
  assert.deepStrictEqual(kinds(make({ isEditable: false, selectionText: 'xin chào' }).items), ['copy']);
  assert.deepStrictEqual(make({ isEditable: false, selectionText: '' }).items, []);
  assert.deepStrictEqual(make({ isEditable: false, selectionText: ' \n\t ' }).items, []);
  assert.deepStrictEqual(make({}).items, []);
});

test('link web: mở bằng trình duyệt của máy và sao chép địa chỉ, đúng chữ của ngôn ngữ', () => {
  const vi = make({ linkURL: 'https://example.com/a?x=1' });
  assert.deepStrictEqual(kinds(vi.items), ['Mở liên kết trong trình duyệt', 'Sao chép địa chỉ liên kết']);
  vi.items[0].click(); vi.items[1].click();
  assert.deepStrictEqual(vi.log, [['open', 'https://example.com/a?x=1'], ['copy', 'https://example.com/a?x=1']]);
  assert.deepStrictEqual(kinds(make({ linkURL: 'https://example.com/b' }, TEXTS.en).items), ['Open link in browser', 'Copy link address']);
});

test('link email: soạn thư và sao chép đúng địa chỉ email (bỏ tham số, giải mã %40)', () => {
  const r = make({ linkURL: 'mailto:support%40softe.ai?subject=Hi' });
  assert.deepStrictEqual(kinds(r.items), ['Soạn email', 'Sao chép địa chỉ email']);
  r.items[0].click(); r.items[1].click();
  assert.deepStrictEqual(r.log, [['open', 'mailto:support%40softe.ai?subject=Hi'], ['copy', 'support@softe.ai']]);
  assert.strictEqual(mailAddress('mailto:a@b.c'), 'a@b.c');
  assert.strictEqual(mailAddress('mailto:%E0%A4%A'), '%E0%A4%A', 'mã hỏng: giữ nguyên, không ném lỗi');
});

test('link kiểu lạ không có mục nào; link cộng chữ đã chọn: nhóm link rồi nhóm Sao chép, có đường kẻ giữa', () => {
  for (const bad of ['javascript:alert(1)', 'blob:https://softe.ai/x', 'file:///etc/passwd', 'ms-msdt:/id x', 'mailto:a@b.c?attachment=x', '']) assert.deepStrictEqual(make({ linkURL: bad }).items, [], bad);
  assert.deepStrictEqual(kinds(make({ linkURL: 'https://example.com', selectionText: 'a' }).items), ['Mở liên kết trong trình duyệt', 'Sao chép địa chỉ liên kết', 'separator', 'copy']);
  assert.deepStrictEqual(kinds(make({ linkURL: 'https://example.com', isEditable: true }).items), ['Mở liên kết trong trình duyệt', 'Sao chép địa chỉ liên kết', 'separator', 'undo', 'redo', 'separator', 'cut', 'copy', 'paste', 'selectAll']);
});

test('tham số lạ không làm hỏng: không phải đối tượng, kiểu sai', () => {
  for (const p of [undefined, null, 5, 'x', [], { linkURL: 5, selectionText: 5, isEditable: 'yes' }]) assert.deepStrictEqual(make(p).items, [], JSON.stringify(p));
});

// Chính tả (như trình duyệt): từ gạch đỏ trong ô nhập có gợi ý và "Thêm vào từ điển", đứng đầu menu.
const spell = (params, t = TEXTS.vi) => {
  const log = [];
  const items = contextTemplate(params, t, { open: (u) => log.push(['open', u]), copy: (x) => log.push(['copy', x]), replace: (x) => log.push(['replace', x]), learn: (x) => log.push(['learn', x]) });
  return { items, log };
};
const EDIT = ['undo', 'redo', 'separator', 'cut', 'copy', 'paste', 'selectAll'];

test('từ gạch đỏ trong ô nhập: gợi ý (tối đa 5), rồi Thêm vào từ điển, rồi các mục sửa; bấm gợi ý thì thay từ, bấm Thêm thì nhớ từ', () => {
  const r = spell({ isEditable: true, misspelledWord: 'chao', dictionarySuggestions: ['chào', 'chạo', 'cháo', 'chảo', 'chão', 'chạo2', 'thứ bảy'] });
  assert.strictEqual(MAX_SUGGESTIONS, 5);
  assert.deepStrictEqual(kinds(r.items), ['chào', 'chạo', 'cháo', 'chảo', 'chão', 'separator', 'Thêm vào từ điển', 'separator', ...EDIT]);
  r.items[1].click(); r.items[6].click();
  assert.deepStrictEqual(r.log, [['replace', 'chạo'], ['learn', 'chao']]);
  assert.deepStrictEqual(kinds(spell({ isEditable: true, misspelledWord: 'chao', dictionarySuggestions: ['chào'] }, TEXTS.en).items), ['chào', 'separator', 'Add to dictionary', 'separator', ...EDIT]);
});

test('từ gạch đỏ không có gợi ý: một dòng mờ "Không có gợi ý" (không bấm được), vẫn có Thêm vào từ điển', () => {
  for (const sug of [undefined, [], ['', '   ', 5, null, {}]]) {
    const r = spell({ isEditable: true, misspelledWord: 'zzzq', dictionarySuggestions: sug });
    assert.deepStrictEqual(kinds(r.items).slice(0, 4), ['Không có gợi ý', 'separator', 'Thêm vào từ điển', 'separator'], JSON.stringify(sug));
    assert.strictEqual(r.items[0].enabled, false);
    assert.strictEqual(r.items[0].click, undefined, 'dòng mờ không có hành động');
  }
  assert.strictEqual(kinds(spell({ isEditable: true, misspelledWord: 'zzzq' }, TEXTS.en).items)[0], 'No suggestions');
});

test('chính tả chỉ trong ô nhập và chỉ khi có đủ hai hành động; từ hay gợi ý có ký tự điều khiển / vô hình / quá dài bị bỏ', () => {
  const sug = ['chào'];
  assert.deepStrictEqual(kinds(spell({ isEditable: false, misspelledWord: 'chao', dictionarySuggestions: sug }).items), [], 'ngoài ô nhập: không có mục chính tả (cũng không có menu nếu không chọn gì)');
  assert.deepStrictEqual(kinds(spell({ isEditable: false, misspelledWord: 'chao', selectionText: 'x', dictionarySuggestions: sug }).items), ['copy']);
  for (const bad of [undefined, '', '   ', 'a\nb', 'a\u202eb', 'a\u200bb', 'a\u2028b', 'x'.repeat(101), 5, null, ['chao']]) {
    assert.deepStrictEqual(kinds(spell({ isEditable: true, misspelledWord: bad, dictionarySuggestions: sug }).items), EDIT, `từ: ${JSON.stringify(bad)}`);
  }
  const mixed = spell({ isEditable: true, misspelledWord: 'chao', dictionarySuggestions: ['ok', 'a\u0007b', 'c\u202ed', 'e'.repeat(101), 'tốt'] });
  assert.deepStrictEqual(kinds(mixed.items).slice(0, 3), ['ok', 'tốt', 'separator'], 'gợi ý xấu bị bỏ, gợi ý tốt giữ thứ tự');
  // thiếu hành động (bản gọi cũ chỉ có open và copy): không có mục chính tả, không lỗi
  const bare = contextTemplate({ isEditable: true, misspelledWord: 'chao', dictionarySuggestions: sug }, TEXTS.vi, { open() {}, copy() {} });
  assert.deepStrictEqual(kinds(bare), EDIT);
  assert.deepStrictEqual(kinds(contextTemplate({ isEditable: true, misspelledWord: 'chao', dictionarySuggestions: sug }, TEXTS.vi, undefined)), EDIT);
});

test('chính tả cùng link: mục chính tả đứng trước mục link', () => {
  const r = spell({ isEditable: true, misspelledWord: 'chao', dictionarySuggestions: ['chào'], linkURL: 'https://example.com/' });
  assert.deepStrictEqual(kinds(r.items), ['chào', 'separator', 'Thêm vào từ điển', 'separator', 'Mở liên kết trong trình duyệt', 'Sao chép địa chỉ liên kết', 'separator', ...EDIT]);
});

