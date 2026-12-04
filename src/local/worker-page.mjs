// Chạy TRONG cửa sổ ẩn bị nhốt (không mạng, không tệp, không Node). Nhận byte của một tệp PDF từ app, trả về chữ hoặc lý do lỗi, rồi app hủy cả cửa sổ.
// Giống cách máy chủ đọc PDF: lớp chữ của từng trang trước (nhanh); trang nào gần như không có chữ thật thì OCR RIÊNG trang đó ngay trên máy (tối đa `ocrPages` trang), nhiều hơn thì máy chủ làm.
import * as pdfjs from './vendor/pdfjs/pdf.min.mjs';
import Tesseract from './vendor/tesseract/tesseract.esm.min.js';

const { createWorker } = Tesseract;

pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
const lib = globalThis.softeLocalLib;
const { ocrScale } = lib.limits;

// OCR các trang `pageNumbers` (số trang từ 1) của `doc` đang mở; trả mảng chữ cùng độ dài, theo đúng thứ tự. Hết giờ thì ném lỗi có `reason: 'timeout'`.
async function ocrPages(doc, pageNumbers, { deadline, now }) {
  let worker = null;
  try {
    worker = await createWorker(['vie', 'eng'], 1, {
      workerPath: new URL('./vendor/tesseract/worker.min.js', import.meta.url).href,
      corePath: new URL('./vendor/tesseract/tesseract-core-simd-lstm.wasm.js', import.meta.url).href,
      langPath: new URL('./vendor/tesseract/lang', import.meta.url).href,
      workerBlobURL: false, gzip: true, cacheMethod: 'none', logger: () => {},
    });
    console.debug('ocr: bo doc san sang'); // chỉ mốc tiến trình, không bao giờ nội dung
    const out = [];
    for (const n of pageNumbers) {
      if (now() > deadline) throw Object.assign(new Error('timeout'), { reason: 'timeout' });
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: ocrScale(base.width, base.height) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.ceil(viewport.width));
      canvas.height = Math.max(1, Math.ceil(viewport.height));
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      console.debug(`ocr: ve xong trang ${n} (${canvas.width}x${canvas.height})`);
      const { data } = await worker.recognize(canvas);
      console.debug(`ocr: doc xong trang ${n}`);
      out.push(typeof data.text === 'string' ? data.text : '');
      canvas.width = 0; canvas.height = 0; page.cleanup();
    }
    return out;
  } finally {
    try { if (worker) await worker.terminate(); } catch { /* bỏ qua */ }
  }
}

globalThis.softeWorker.onJob(async (job) => {
  let result;
  try {
    const bytes = new Uint8Array(job.bytes);
    const deadline = Date.now() + job.budgetMs;
    result = await lib['pdf-text'].extractPdfText(pdfjs, bytes, { deadline, ocr: ocrPages });
  } catch {
    result = { ok: false, reason: 'failed' };
  }
  globalThis.softeWorker.done(job.id, result);
});
globalThis.softeWorker.ready();
