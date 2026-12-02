// Chạy TRONG cửa sổ ẩn (không có Node, không có mạng). Đọc chữ của một PDF bằng pdfjs (vendor/, chép nguyên từ npm).
// Không chạy mã trong PDF (không JavaScript, không chạy chuỗi thành mã), không tải phông / CMap từ đâu, PDF có mật khẩu thì từ chối.
// Kết quả chỉ là chữ từng trang + số trang; rules.buildResult (ở main) làm sạch và kiểm lại.
import * as pdfjs from './vendor/pdf.min.mjs';
import * as pdfWorker from './vendor/pdf.worker.min.mjs';

const MAX_TEXT_PAGES = 500;

async function run() {
  const job = await window.softeWorker.take();
  if (!job || !(job.bytes instanceof Uint8Array)) return { reason: 'failed' };
  // "Worker" giả trong chính trang này (cửa sổ đã là một tiến trình bị nhốt); không mở Web Worker nào.
  globalThis.pdfjsWorker = { WorkerMessageHandler: pdfWorker.WorkerMessageHandler };
  let doc;
  try {
    doc = await pdfjs.getDocument({
      data: job.bytes, isEvalSupported: false, enableXfa: false, useSystemFonts: false, disableFontFace: true,
      useWorkerFetch: false, isOffscreenCanvasSupported: false, verbosity: 0, stopAtErrors: false, maxImageSize: 16 * 1024 * 1024,
    }).promise;
  } catch (e) {
    return { reason: e && e.name === 'PasswordException' ? 'unsupported' : 'failed' };
  }
  const pages = doc.numPages;
  const parts = [];
  const last = Math.min(pages, MAX_TEXT_PAGES);
  for (let n = 1; n <= last; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    let text = '';
    for (const item of content.items) {
      if (typeof item.str !== 'string') continue;
      text += item.str;                       // pdfjs đã đưa khoảng trắng thành mục riêng: không tự thêm
      if (item.hasEOL) text += '\n';
    }
    parts.push(text);
    page.cleanup();
  }
  await doc.destroy();
  return { parts, pages };
}

run().catch(() => ({ reason: 'failed' })).then((r) => window.softeWorker.done(r));
