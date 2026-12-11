// PDF 읽기, 그리기, 쓰기. 화면 표시는 pdf.js, 파일 생성은 pdf-lib이 맡는다.

const CDN = 'https://cdn.jsdelivr.net/npm/';
const PDFJS_BASE = `${CDN}pdfjs-dist@4.10.38/`;

const libsReady = Promise.all([
  import(`${PDFJS_BASE}build/pdf.min.mjs`),
  import(`${CDN}pdf-lib@1.17.1/dist/pdf-lib.esm.min.js`),
  import(`${CDN}fflate@0.8.2/esm/browser.js`),
]).then(([pdfjs, pdfLib, fflate]) => {
  pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS_BASE}build/pdf.worker.min.mjs`;
  return { pdfjs, pdfLib, fflate };
}, (err) => {
  console.error(err);
  throw new Error('필요한 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침하세요.');
});

/** 파일을 열어 { name, view, doc } 을 돌려준다. view는 표시용, doc은 저장용. */
async function openPdf(file) {
  const { pdfjs, pdfLib } = await libsReady;
  const bytes = new Uint8Array(await file.arrayBuffer());
  let doc;
  try {
    doc = await pdfLib.PDFDocument.load(bytes, { updateMetadata: false });
  } catch (err) {
    if (/encrypted/i.test(err.message)) {
      throw new Error('암호가 걸리거나 편집이 제한된 PDF는 열 수 없습니다.');
    }
    throw new Error('손상되었거나 PDF 형식이 아닙니다.');
  }
  // pdf.js는 넘겨받은 버퍼를 워커로 이전하므로 복사본을 준다.
  const view = await pdfjs.getDocument({
    data: bytes.slice(),
    cMapUrl: `${PDFJS_BASE}cmaps/`, // 한글 등 CJK 글꼴 표시에 필요
    cMapPacked: true,
    standardFontDataUrl: `${PDFJS_BASE}standard_fonts/`,
    isEvalSupported: false,
  }).promise;
  return { name: file.name, view, doc };
}

/** 지정한 크기(CSS px) 안에 맞춰 캔버스에 그린다. */
async function renderPage(source, index, canvas, { maxWidth, maxHeight, rotation = 0 }) {
  const page = await source.view.getPage(index + 1);
  const angle = (page.rotate + rotation) % 360;
  const base = page.getViewport({ scale: 1, rotation: angle });
  const fit = Math.min(maxWidth / base.width, maxHeight / base.height);
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const viewport = page.getViewport({ scale: fit * ratio, rotation: angle });
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  canvas.style.width = `${canvas.width / ratio}px`;
  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
}

/** 페이지 목록으로 새 PDF를 만든다. */
async function buildPdf(pages, sources) {
  const { pdfLib } = await libsReady;
  const out = await pdfLib.PDFDocument.create();
  // 원본별로 한 번에 복사해야 글꼴과 이미지가 중복 저장되지 않는다.
  const copied = new Map();
  for (const sourceId of new Set(pages.map((p) => p.sourceId))) {
    const own = pages.filter((p) => p.sourceId === sourceId);
    const result = await out.copyPages(sources.get(sourceId).doc, own.map((p) => p.index));
    own.forEach((p, i) => copied.set(p.id, result[i]));
  }
  for (const p of pages) {
    const page = copied.get(p.id);
    page.setRotation(pdfLib.degrees((page.getRotation().angle + p.rotation + 360) % 360));
    out.addPage(page);
  }
  return out.save();
}

/** [{ name, bytes }] 를 ZIP 하나로 묶는다. */
async function buildZip(files) {
  const { fflate } = await libsReady;
  // PDF는 이미 압축되어 있어 다시 압축하지 않는다.
  const entries = Object.fromEntries(files.map((f) => [f.name, [f.bytes, { level: 0 }]]));
  return new Promise((resolve, reject) => {
    fflate.zip(entries, (err, data) => (err ? reject(err) : resolve(data)));
  });
}
