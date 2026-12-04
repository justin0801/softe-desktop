'use strict';
// Tự cập nhật: hỏi máy chủ softe.ai, tải file, KIỂM SHA-256, rồi mở trình cài. Hàm thuần để test không cần Electron.
const crypto = require('node:crypto');
const fs = require('node:fs');

const MAX_BYTES = 2 * 1024 ** 3;
// Hạn giờ: hỏi máy chủ 20 giây; bắt đầu tải (có phản hồi) 30 giây; đang tải mà 60 giây không có dữ liệu mới là treo; cả lần tải không quá 3 giờ.
// Có hạn giờ thì một kết nối treo không giữ việc kiểm tra mãi (main.js chỉ chạy một lần kiểm tra một lúc).
const CHECK_TIMEOUT_MS = 20_000;
const START_TIMEOUT_MS = 30_000;
const STALL_TIMEOUT_MS = 60_000;
const TOTAL_TIMEOUT_MS = 3 * 60 * 60 * 1000;

// Nơi file cập nhật được tải. Máy chủ (api.softe.ai) đưa cả link LẪN mã SHA-256, nên mã chỉ chứng minh file không bị hỏng trên đường tải, không chứng minh file là thật:
// nếu app tin mọi link github.com (hay mọi tên con của softe.ai, đại lý có thể giữ một tên con) thì ai chiếm được máy chủ chỉ cần một repo của riêng họ.
// Nên chỉ nhận: (1) trang Releases của ĐÚNG repo này, đúng thẻ phiên bản máy chủ báo (không thể chỉ vào bản cũ có lỗ hổng rồi gọi là bản mới);
// (2) vài máy của chính softe.ai (liệt kê từng tên, không dùng dấu * cho mọi tên con). Đổi chủ / đổi tên repo, hay thêm nơi chứa file: thêm vào danh sách,
// phát hành MỘT bản từ nơi cũ trước (app đã cài chỉ theo được danh sách của chính nó).
const RELEASE_REPOS = Object.freeze(['justin0801/softe-desktop']);   // chủ/tên repo, viết thường
const FIRST_PARTY_HOSTS = Object.freeze(['softe.ai', 'www.softe.ai', 'api.softe.ai']);
const RELEASE_PATH = /^\/([^/]+)\/([^/]+)\/releases\/download\/v(\d{1,4})\.(\d{1,4})\.(\d{1,4})\/[^/]+$/i;

// `u`: địa chỉ đã đọc (URL); `want`: [x, y, z] của phiên bản máy chủ báo.
function linkOk(u, want) {
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
  const host = u.hostname.toLowerCase();
  if (FIRST_PARTY_HOSTS.includes(host)) return true;
  if (host !== 'github.com' || u.search || u.hash) return false;
  const m = RELEASE_PATH.exec(u.pathname);
  return !!m && RELEASE_REPOS.includes(`${m[1]}/${m[2]}`.toLowerCase()) && want.every((n, i) => Number(m[3 + i]) === n);
}
// Địa chỉ CUỐI sau chuyển hướng: link GitHub chuyển tiếp tới kho tệp *.githubusercontent.com (do GitHub chọn, không phải máy chủ của ta): chỉ ở bước tải; luôn https.
function finalOk(u) {
  if (u.protocol !== 'https:' || u.username || u.password) return false;
  const host = u.hostname.toLowerCase();
  return FIRST_PARTY_HOSTS.includes(host) || host === 'github.com' || host === 'githubusercontent.com' || host.endsWith('.githubusercontent.com');
}

function platformKey(p = process.platform) {
  return p === 'darwin' ? 'mac' : p === 'win32' ? 'win' : null;
}

function updateUrl(api, platform, version) {
  const q = new URLSearchParams({ platform, version });
  return `${api.replace(/\/$/, '')}/app/desktop/update?${q}`;
}

const VERSION = /^(\d{1,4})\.(\d{1,4})\.(\d{1,4})$/;
function versionParts(v) {
  const m = VERSION.exec(typeof v === 'string' ? v : '');
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
// > 0 nếu a mới hơn b; null nếu một trong hai không phải dạng x.y.z.
function compareVersions(a, b) {
  const x = versionParts(a), y = versionParts(b);
  if (!x || !y) return null;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

// Chỉ nhận câu trả lời đúng dạng; link tải phải đúng nơi cho phép (linkOk: https, không user:pass, không cổng lạ). Số phiên bản phải là x.y.z (nó nằm trong tên file tải về).
function parseAnswer(a) {
  if (!a || typeof a !== 'object' || a.update !== true) return null;
  const want = versionParts(a.version);
  if (!want) return null;
  let u;
  try { u = new URL(a.url); } catch { return null; }
  if (!linkOk(u, want)) return null;
  const sha = typeof a.sha256 === 'string' ? a.sha256.toLowerCase() : null;
  if (!sha || !/^[0-9a-f]{64}$/.test(sha)) return null; // không có mã kiểm tra thì không cài
  return { version: String(a.version), notes: String(a.notes || ''), url: a.url, sha256: sha,
           required: a.required === true, size: Number.isInteger(a.size) ? a.size : null };
}

// Chạy `run(signal)` với hạn giờ: quá hạn thì hủy lời gọi (signal) VÀ từ chối ngay (kể cả khi fetchFn không nghe signal), nên không bao giờ treo.
async function withTimeout(ms, run) {
  const ctl = new AbortController();
  let timer;
  const late = new Promise((_, rej) => { timer = setTimeout(() => { ctl.abort(); rej(new Error('timeout')); }, ms); });
  try { return await Promise.race([run(ctl.signal), late]); } finally { clearTimeout(timer); }
}

async function check(api, platform, version, fetchFn = fetch) {
  const info = await withTimeout(CHECK_TIMEOUT_MS, async (signal) => {
    const r = await fetchFn(updateUrl(api, platform, version), { headers: { accept: 'application/json' }, signal });
    if (!r.ok) return null;
    return parseAnswer(await r.json());
  });
  // Không bao giờ "cập nhật" xuống bản cũ hơn hay bằng bản đang chạy, dù máy chủ nói có (nhập nhầm bản, hoặc câu trả lời bị sửa).
  if (info && compareVersions(info.version, version) !== null && compareVersions(info.version, version) <= 0) return null;
  return info;
}

async function sha256File(path) {
  const h = crypto.createHash('sha256');
  await new Promise((res, rej) => fs.createReadStream(path).on('data', (d) => h.update(d)).on('end', res).on('error', rej));
  return h.digest('hex');
}

// `onProgress(đã_tải, tổng_hoặc_null)`: tùy chọn, chỉ để hiện tiến độ; không đổi gì ở việc kiểm tra SHA-256.
async function download(info, dest, fetchFn = fetch, onProgress = null, timeouts = {}) {
  const startMs = timeouts.start ?? START_TIMEOUT_MS;
  const stallMs = timeouts.stall ?? STALL_TIMEOUT_MS;
  const totalMs = timeouts.total ?? TOTAL_TIMEOUT_MS;
  const ctl = new AbortController();
  let stall = null; let total = null;
  let kill;
  const dead = new Promise((_, rej) => { kill = (why) => { ctl.abort(); rej(new Error(why)); }; });
  dead.catch(() => {}); // không để lỗi hủy thành "unhandled rejection" khi không còn ai chờ
  const arm = (ms) => { clearTimeout(stall); stall = setTimeout(() => kill('timeout'), ms); };
  total = setTimeout(() => kill('timeout'), totalMs);
  arm(startMs);
  let out = null;
  let it = null;
  try {
    const r = await Promise.race([fetchFn(info.url, { signal: ctl.signal }), dead]);
    if (!r.ok || !r.body) throw new Error('download_failed');
    // Link GitHub chuyển tiếp tới kho tệp của GitHub: địa chỉ cuối vẫn phải là nơi được phép (nếu cách tải cho biết).
    if (typeof r.url === 'string' && r.url) {
      let f = null;
      try { f = new URL(r.url); } catch { f = null; }
      if (!f || !finalOk(f)) throw new Error('bad_host');
    }
    const len = Number(r.headers && typeof r.headers.get === 'function' ? r.headers.get('content-length') : NaN);
    const expect = info.size || (Number.isFinite(len) && len > 0 ? len : null);
    out = fs.createWriteStream(dest);
    out.on('error', () => {});
    let n = 0;
    it = r.body[Symbol.asyncIterator]();
    for (;;) {
      arm(stallMs);
      const { done, value: chunk } = await Promise.race([it.next(), dead]);
      if (done) break;
      n += chunk.length;
      if (n > MAX_BYTES || (info.size && n > info.size)) throw new Error('too_big');
      if (!out.write(chunk)) await Promise.race([new Promise((res) => out.once('drain', res)), dead]);
      if (onProgress) { try { onProgress(n, expect); } catch { /* tiến độ chỉ để hiện */ } }
    }
    clearTimeout(stall);
    await Promise.race([new Promise((res, rej) => out.end((e) => (e ? rej(e) : res()))), dead]);
  } catch (e) {
    if (it && typeof it.return === 'function') { try { Promise.resolve(it.return()).catch(() => {}); } catch { /* bỏ */ } }
    if (out) out.destroy();
    fs.rmSync(dest, { force: true });
    throw e;
  } finally { clearTimeout(stall); clearTimeout(total); }
  if ((await sha256File(dest)) !== info.sha256) {
    fs.rmSync(dest, { force: true });
    throw new Error('bad_checksum');
  }
  return dest;
}

module.exports = { CHECK_TIMEOUT_MS, START_TIMEOUT_MS, STALL_TIMEOUT_MS, RELEASE_REPOS, FIRST_PARTY_HOSTS, platformKey, updateUrl, parseAnswer, compareVersions, check, download, sha256File };
