'use strict';
// Giới hạn nhịp một việc (ví dụ: mở link ra ngoài app): tối đa `max` lần trong `perMs` mili giây; quá thì từ chối ngay (không xếp hàng, không nhớ nợ).
// Thuần; đồng hồ đưa vào được để test. Mặc định dùng đồng hồ ĐƠN ĐIỆU (performance.now): chỉnh đồng hồ hệ thống không làm bộ đếm kẹt hay bị bỏ qua.
const { performance } = require('node:perf_hooks');

function limiter({ max, perMs, now = () => performance.now() }) {
  const hits = [];
  return function allow() {
    const t = now();
    while (hits.length && t - hits[0] >= perMs) hits.shift();
    if (hits.length >= max) return false;
    hits.push(t);
    return true;
  };
}

module.exports = { limiter };
