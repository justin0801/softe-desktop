'use strict';
// Thử THẬT trên Electron (không phải bản giả): trang https://softe.ai (do chính script này phục vụ, không cần mạng) gọi window.softeLocal qua preload
// thật, IPC thật, cửa sổ đọc ẩn thật, pdfjs thật. Chạy: xvfb-run -a npx electron --no-sandbox tools/smoke-local.js   (cần Linux có Xvfb; `npm run smoke`).
// Mã thoát 0 nếu mọi kiểm tra đạt. Không nằm trong `npm test` (cần tệp chạy Electron).
const { app, BrowserWindow, session, ipcMain, protocol, powerMonitor } = require('electron');
const path = require('node:path');
const local = require('../src/local');

function pdf(pages) {            // PDF tối giản, mỗi trang một dòng chữ Helvetica
  const objs = [];
  const add = (s) => { objs.push(s); return objs.length; };
  const catalog = add('<< /Type /Catalog /Pages 2 0 R >>');
  const kids = pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ');
  add(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  pages.forEach((text, i) => {
    const stream = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${5 + i * 2} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`);
    add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  let out = '%PDF-1.4\n';
  const off = [];
  objs.forEach((o, i) => { off.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${off.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

const results = [];
const check = (name, ok, extra) => { results.push(ok); console.log(`${ok ? 'OK ' : 'LỖI'} ${name}${extra ? ` ${extra}` : ''}`); };

protocol.registerSchemesAsPrivileged([{ scheme: 'https', privileges: { standard: true, secure: true } }]);
app.whenReady().then(async () => {
  let mode = 'auto';
  const bridge = local.install({ ipcMain, BrowserWindow, session, app, powerMonitor, cfg: { site: 'https://softe.ai' }, getMode: () => mode, version: '1.4.0',
                                 machineOf: () => ({ totalMem: 16 * 1024 ** 3, cpus: 8, thermal: 'nominal', lowPower: false }) });
  session.defaultSession.protocol.handle('https', (req) => {
    const u = new URL(req.url);
    if (u.hostname === 'softe.ai') return new Response('<!doctype html><title>t</title><body>ok', { headers: { 'content-type': 'text/html' } });
    return new Response('chặn', { status: 403 });
  });
  const win = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(__dirname, '..', 'src', 'preload.js') } });
  bridge.trust(win.webContents);
  await win.loadURL('https://softe.ai/');
  const js = (code) => win.webContents.executeJavaScript(code);
  const call = (b64, name = 'a.pdf', kind = 'pdf') => js(`(async()=>{const b=Uint8Array.from(atob('${b64}'),c=>c.charCodeAt(0));return await window.softeLocal.extract(b,{name:'${name}',kind:'${kind}'});})()`);

  check('có window.softeLocal, đóng băng, version 1', await js('Object.isFrozen(window.softeLocal) && window.softeLocal.version === 1 && Object.keys(window.softeLocal).sort().join()==="capabilities,extract,version"'));
  const caps = await js('window.softeLocal.capabilities()');
  check('capabilities: ok / pdf', caps.extract === 'ok' && caps.kinds.join() === 'pdf' && caps.maxBytes > 0, JSON.stringify(caps));

  const text = 'Xin chao softe.ai day la mot trang thu nghiem co du chu de doc duoc';
  const r = await call(pdf([text, `${text} trang hai`]).toString('base64'));
  check('đọc PDF có chữ', r.ok === true && r.pages === 2 && r.by === 'desktop/1.4.0' && r.text.includes('trang hai') && r.truncated === false, JSON.stringify(r).slice(0, 160));

  const scan = await call(pdf(['x']).toString('base64'));
  check('PDF gần như không có chữ: needs_ocr', scan.ok === false && scan.reason === 'needs_ocr', JSON.stringify(scan));

  const notPdf = await call(Buffer.from('xin chao, khong phai pdf').toString('base64'));
  check('không phải PDF: unsupported', notPdf.ok === false && notPdf.reason === 'unsupported', JSON.stringify(notPdf));

  const broken = await call(Buffer.from('%PDF-1.4\nrac ro roi').toString('base64'));
  check('PDF hỏng: từ chối sạch', broken.ok === false && ['failed', 'unsupported'].includes(broken.reason), JSON.stringify(broken));

  const badKind = await call(pdf([text]).toString('base64'), 'a.pdf', 'docx');
  check('loại khác pdf: unsupported', badKind.ok === false && badKind.reason === 'unsupported');

  mode = 'server';
  const off = await js('window.softeLocal.capabilities()');
  const offX = await call(pdf([text]).toString('base64'));
  check('"Luôn dùng máy chủ": off, không đọc', off.extract === 'off' && offX.ok === false && offX.reason === 'off');

  mode = 'auto';
  const [a, b] = await Promise.all([call(pdf([text, text]).toString('base64')), call(pdf([text]).toString('base64'))]);
  check('hai việc cùng lúc: một việc một lúc (busy) hoặc cả hai xong', [a, b].every((x) => x.ok === true || x.reason === 'busy') && (a.ok || b.ok), JSON.stringify([a.reason, b.reason]));
  check('không còn cửa sổ đọc sau khi xong', BrowserWindow.getAllWindows().length === 1 && !bridge.busy());

  // Cửa sổ con của softe.ai (khung không tin cậy): không gọi được
  const child = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(__dirname, '..', 'src', 'preload.js') } });
  await child.loadURL('https://softe.ai/child');
  const cr = await child.webContents.executeJavaScript('window.softeLocal.capabilities()');
  check('cửa sổ không được tin: off', cr.extract === 'off');
  child.destroy();

  console.log(results.every(Boolean) ? 'ĐẠT' : 'CÓ LỖI');
  app.exit(results.every(Boolean) ? 0 : 1);
});
