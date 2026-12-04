'use strict';
// Trần nhịp (src/throttle.js): phần thuần.
const test = require('node:test');
const assert = require('node:assert');
const { limiter } = require('../src/throttle');

test('tối đa `max` lần trong `perMs`; hết cửa sổ thì cho lại; bị từ chối không tốn lượt', () => {
  let t = 1000;
  const allow = limiter({ max: 3, perMs: 10_000, now: () => t });
  const at = (ms) => { t = ms; return allow(); };
  assert.deepStrictEqual([at(1000), at(2000), at(3000), at(3500), at(4000)], [true, true, true, false, false]);
  assert.strictEqual(at(10_999), false, 'chưa đủ 10 giây kể từ lần đầu (1000)');
  assert.strictEqual(at(11_000), true, 'lượt đầu hết hạn: còn một chỗ');
  assert.strictEqual(at(11_500), false, 'trong cửa sổ có lúc 2000, 3000, 11000');
  assert.strictEqual(at(12_000), true, 'lượt lúc 2000 hết hạn');
  assert.strictEqual(at(12_001), false);
  assert.deepStrictEqual([at(40_000), at(40_001), at(40_002), at(40_003)], [true, true, true, false], 'cách quãng dài: đầy lại');
});

test('đồng hồ mặc định là đồng hồ đơn điệu (không đổi theo giờ hệ thống) và chạy được', () => {
  const allow = limiter({ max: 2, perMs: 60_000 });
  assert.deepStrictEqual([allow(), allow(), allow()], [true, true, false]);
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'src', 'throttle.js'), 'utf8');
  assert.ok(/performance\.now\(\)/.test(src) && !/Date\.now\(\)/.test(src.replace(/\/\/.*$/gm, '')), 'không dùng Date.now (chỉnh giờ hệ thống làm sai trần)');
});
