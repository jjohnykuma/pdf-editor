const $ = (id) => document.getElementById(id);
const grid = $('grid');

// 페이지 하나는 { id, sourceId, index, rotation }. 배열과 객체를 고치지 않고 새로 만들어
// 실행 취소 기록에 그대로 쌓는다.
let pages = [];
let selected = new Set();
let undoStack = [];
let redoStack = [];
let savedPages = pages;
let lastClicked = null;
let busy = false;
let nextId = 1;
const sources = new Map();
const cards = new Map();

/* ---------- 상태 변경 ---------- */

function commit(next) {
  if (next === pages || (next.length === pages.length && next.every((p, i) => p === pages[i]))) return;
  undoStack.push(pages);
  redoStack = [];
  pages = next;
  refresh();
}

function undo() {
  if (!undoStack.length) return;
  redoStack.push(pages);
  pages = undoStack.pop();
  refresh();
}

function redo() {
  if (!redoStack.length) return;
  undoStack.push(pages);
  pages = redoStack.pop();
  refresh();
}

function removeSelected() {
  if (!selected.size) return;
  const n = selected.size;
  commit(pages.filter((p) => !selected.has(p.id)));
  notify(`${n}페이지를 삭제했습니다. 실행 취소로 되돌릴 수 있습니다.`);
}

/* ---------- 화면 ---------- */

const thumbObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    thumbObserver.unobserve(entry.target);
    drawThumb(entry.target);
  }
}, { rootMargin: '300px' });

async function drawThumb(card) {
  const { sourceId, index } = card.page;
  const canvas = card.querySelector('canvas');
  try {
    await renderPage(sources.get(sourceId), index, canvas, { maxWidth: 220, maxHeight: 220 });
    canvas.style.width = '';
  } catch (err) {
    console.error(err);
    const note = document.createElement('span');
    note.className = 'thumb-error';
    note.textContent = '미리보기를 만들 수 없음';
    canvas.replaceWith(note);
  }
}

function createCard(page) {
  const card = document.createElement('li');
  card.className = 'card';
  card.draggable = true;
  card.page = page;
  card.innerHTML = `
    <div class="card-main" role="checkbox" tabindex="0">
      <div class="thumb"><canvas width="1" height="1"></canvas></div>
      <div class="caption"><b></b><span></span></div>
    </div>
    <button type="button" class="zoom">크게</button>`;
  const source = sources.get(page.sourceId);
  const origin = card.querySelector('.caption span');
  origin.textContent = `${page.index + 1}쪽 · ${source.name}`;
  origin.title = source.name;
  thumbObserver.observe(card);
  return card;
}

function refresh() {
  const ids = new Set(pages.map((p) => p.id));
  selected = new Set([...selected].filter((id) => ids.has(id)));
  const focused = document.activeElement;

  const ordered = pages.map((page, i) => {
    let card = cards.get(page.id);
    if (!card) cards.set(page.id, card = createCard(page));
    card.page = page;
    card.querySelector('.caption b').textContent = i + 1;
    card.querySelector('.thumb').style.transform = page.rotation ? `rotate(${page.rotation}deg)` : '';
    card.querySelector('.zoom').setAttribute('aria-label', `${i + 1}페이지 크게 보기`);
    const main = card.querySelector('.card-main');
    main.setAttribute('aria-checked', selected.has(page.id));
    main.setAttribute('aria-label', `${i + 1}페이지`);
    return card;
  });
  const current = [...grid.children];
  if (current.length !== ordered.length || ordered.some((c, i) => c !== current[i])) {
    grid.replaceChildren(...ordered);
    if (grid.contains(focused)) focused.focus({ preventScroll: true });
  }

  const started = sources.size > 0;
  $('toolbar').hidden = !started;
  $('nameWrap').hidden = !started;
  $('empty').hidden = pages.length > 0;
  grid.hidden = pages.length === 0;
  refreshButtons();
}

function refreshButtons() {
  const any = pages.length > 0;
  const all = any && selected.size === pages.length;
  $('count').textContent = selected.size ? `${pages.length}페이지 중 ${selected.size}개 선택` : `${pages.length}페이지`;
  $('selectAllBtn').textContent = all ? '선택 해제' : '전체 선택';
  $('selectAllBtn').disabled = busy || !any;
  $('openBtn').disabled = $('openBtn2').disabled = busy;
  $('saveBtn').disabled = $('splitBtn').disabled = busy || !any;
  $('undoBtn').disabled = busy || !undoStack.length;
  $('redoBtn').disabled = busy || !redoStack.length;
  for (const b of document.querySelectorAll('[data-needs-selection]')) b.disabled = busy || !selected.size;
}

let statusTimer;
function notify(text, sticky = false) {
  clearTimeout(statusTimer);
  $('status').textContent = text;
  if (!sticky) statusTimer = setTimeout(() => { $('status').textContent = ''; }, 3000 + text.length * 60);
}

/** 오래 걸리는 작업 동안 버튼을 막고, 실패하면 알린다. 성공 여부를 돌려준다. */
async function run(message, task) {
  if (busy) return false;
  busy = true;
  refreshButtons();
  notify(message, true);
  try {
    notify(await task());
    return true;
  } catch (err) {
    console.error(err);
    notify(`작업하지 못했습니다: ${err.message}`);
    return false;
  } finally {
    busy = false;
    refreshButtons();
  }
}

/* ---------- 열기와 저장 ---------- */

function addFiles(fileList) {
  const files = [...fileList];
  if (!files.length) return;
  return run('PDF를 여는 중입니다…', async () => {
    const added = [];
    const failed = [];
    for (const file of files) {
      try {
        const source = await openPdf(file);
        const sourceId = nextId++;
        if (!sources.size) $('fileName').value = safeFileName(file.name) + '_편집';
        sources.set(sourceId, source);
        for (let index = 0; index < source.view.numPages; index++) {
          added.push({ id: nextId++, sourceId, index, rotation: 0 });
        }
      } catch (err) {
        console.error(err);
        failed.push(`${file.name}: ${err.message}`);
      }
    }
    if (added.length) commit([...pages, ...added]);
    return [added.length && `${added.length}페이지를 추가했습니다.`, ...failed].filter(Boolean).join('\n');
  });
}

function download(bytes, name, type) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const baseName = () => safeFileName($('fileName').value);

function save() {
  const target = pages;
  return run('PDF를 만드는 중입니다…', async () => {
    download(await buildPdf(target, sources), `${baseName()}.pdf`, 'application/pdf');
    savedPages = target;
    return `${baseName()}.pdf 파일을 저장했습니다.`;
  });
}

function extractSelected() {
  const target = pages.filter((p) => selected.has(p.id));
  return run('선택한 페이지를 추출하는 중입니다…', async () => {
    download(await buildPdf(target, sources), `${baseName()}_추출.pdf`, 'application/pdf');
    return `${target.length}페이지를 새 PDF로 저장했습니다.`;
  });
}

function split(groups) {
  return run('PDF를 나누는 중입니다…', async () => {
    const files = [];
    const width = String(groups.length).length;
    for (const [i, group] of groups.entries()) {
      const from = pages.indexOf(group[0]) + 1;
      const to = from + group.length - 1;
      const label = from === to ? `${from}쪽` : `${from}-${to}쪽`;
      const number = String(i + 1).padStart(width, '0');
      files.push({ name: `${baseName()}_${number}_${label}.pdf`, bytes: await buildPdf(group, sources) });
    }
    if (files.length === 1) {
      download(files[0].bytes, files[0].name, 'application/pdf');
      return 'PDF 1개를 저장했습니다.';
    }
    download(await buildZip(files), `${baseName()}_분할.zip`, 'application/zip');
    return `PDF ${files.length}개를 ZIP 파일로 저장했습니다.`;
  });
}

/* ---------- 미리보기 ---------- */

let previewIndex = 0;
let previewJob = 0;

async function showPreview(index) {
  previewIndex = index;
  const job = ++previewJob;
  const page = pages[index];
  if (!$('previewDialog').open) $('previewDialog').showModal();
  $('previewLabel').textContent = `${index + 1} / ${pages.length}`;
  $('prevBtn').disabled = index === 0;
  $('nextBtn').disabled = index === pages.length - 1;
  const body = document.querySelector('.preview-body');
  // 빠르게 넘길 때 그림이 섞이지 않도록 매번 새 캔버스에 그리고, 마지막 요청만 보여 준다.
  const canvas = document.createElement('canvas');
  try {
    await renderPage(sources.get(page.sourceId), page.index, canvas, {
      maxWidth: body.clientWidth - 32,
      maxHeight: body.clientHeight - 32,
      rotation: page.rotation,
    });
    if (job === previewJob) body.replaceChildren(canvas);
  } catch (err) {
    console.error(err);
    if (job === previewJob) body.replaceChildren('이 페이지를 표시할 수 없습니다.');
  }
}

function stepPreview(step) {
  const next = previewIndex + step;
  if (next >= 0 && next < pages.length) showPreview(next);
}

/* ---------- 선택 ---------- */

function toggle(id, range) {
  const a = pages.findIndex((p) => p.id === lastClicked);
  const b = pages.findIndex((p) => p.id === id);
  if (range && a >= 0) {
    for (const p of pages.slice(Math.min(a, b), Math.max(a, b) + 1)) selected.add(p.id);
  } else if (!selected.delete(id)) {
    selected.add(id);
  }
  lastClicked = id;
  refresh();
}

function toggleAll() {
  selected = selected.size === pages.length ? new Set() : new Set(pages.map((p) => p.id));
  refresh();
}

grid.addEventListener('click', (e) => {
  const card = e.target.closest('.card');
  if (!card) return;
  if (e.target.closest('.zoom')) showPreview(pages.indexOf(card.page));
  else toggle(card.page.id, e.shiftKey);
});
grid.addEventListener('dblclick', (e) => {
  const card = e.target.closest('.card');
  if (card && !e.target.closest('.zoom')) showPreview(pages.indexOf(card.page));
});
grid.addEventListener('keydown', (e) => {
  if (!e.target.matches('.card-main')) return;
  const card = e.target.closest('.card');
  if (e.key === ' ') toggle(card.page.id, e.shiftKey);
  else if (e.key === 'Enter') showPreview(pages.indexOf(card.page));
  else if (e.key === 'ArrowRight') card.nextElementSibling?.querySelector('.card-main').focus();
  else if (e.key === 'ArrowLeft') card.previousElementSibling?.querySelector('.card-main').focus();
  else return;
  e.preventDefault();
});

/* ---------- 끌어서 순서 바꾸기 ---------- */

let dragIds = null;

function clearDropMark() {
  for (const c of grid.querySelectorAll('.drop-before, .drop-after')) c.classList.remove('drop-before', 'drop-after');
}
function dropSide(card, x) {
  const box = card.getBoundingClientRect();
  return x > box.left + box.width / 2;
}

grid.addEventListener('dragstart', (e) => {
  const card = e.target.closest?.('.card');
  if (!card || busy) return e.preventDefault();
  dragIds = selected.has(card.page.id) ? new Set(selected) : new Set([card.page.id]);
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', '');
  for (const id of dragIds) cards.get(id).classList.add('dragging');
});
grid.addEventListener('dragover', (e) => {
  if (!dragIds) return;
  e.preventDefault();
  clearDropMark();
  const card = e.target.closest('.card');
  if (card && !dragIds.has(card.page.id)) {
    card.classList.add(dropSide(card, e.clientX) ? 'drop-after' : 'drop-before');
  }
});
grid.addEventListener('drop', (e) => {
  if (!dragIds) return;
  e.preventDefault();
  const card = e.target.closest('.card');
  if (card) commit(movePages(pages, dragIds, card.page.id, dropSide(card, e.clientX)));
});
grid.addEventListener('dragend', () => {
  clearDropMark();
  for (const c of grid.querySelectorAll('.dragging')) c.classList.remove('dragging');
  dragIds = null;
});

/* ---------- 파일 끌어다 놓기 ---------- */

const hasFiles = (e) => e.dataTransfer?.types.includes('Files');
window.addEventListener('dragover', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  document.body.classList.add('file-over');
});
window.addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) document.body.classList.remove('file-over');
});
window.addEventListener('drop', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  document.body.classList.remove('file-over');
  addFiles(e.dataTransfer.files);
});

/* ---------- 버튼과 단축키 ---------- */

$('openBtn').onclick = $('openBtn2').onclick = () => $('fileInput').click();
$('fileInput').onchange = async (e) => {
  await addFiles(e.target.files);
  e.target.value = '';
};
$('saveBtn').onclick = save;
$('selectAllBtn').onclick = toggleAll;
$('moveBackBtn').onclick = () => commit(nudgePages(pages, selected, -1));
$('moveFwdBtn').onclick = () => commit(nudgePages(pages, selected, 1));
$('rotateLeftBtn').onclick = () => commit(rotatePages(pages, selected, -90));
$('rotateRightBtn').onclick = () => commit(rotatePages(pages, selected, 90));
$('deleteBtn').onclick = removeSelected;
$('extractBtn').onclick = extractSelected;
$('undoBtn').onclick = undo;
$('redoBtn').onclick = redo;

$('prevBtn').onclick = () => stepPreview(-1);
$('nextBtn').onclick = () => stepPreview(1);
$('closePreviewBtn').onclick = () => $('previewDialog').close();
$('previewDialog').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') stepPreview(-1);
  if (e.key === 'ArrowRight') stepPreview(1);
});

$('splitBtn').onclick = () => {
  $('splitError').textContent = '';
  $('splitDialog').showModal();
};
$('splitCancel').onclick = () => $('splitDialog').close();
// 입력란을 건드리면 해당 방식이 자동으로 선택된다.
$('splitEvery').onfocus = () => { $('splitForm').elements.mode.value = 'every'; };
$('splitRanges').onfocus = () => { $('splitForm').elements.mode.value = 'ranges'; };
$('splitForm').onsubmit = (e) => {
  e.preventDefault();
  let groups;
  try {
    if ($('splitForm').elements.mode.value === 'every') {
      const size = Number($('splitEvery').value);
      if (!Number.isInteger(size) || size < 1) throw new Error('페이지 수는 1 이상의 정수로 입력하세요.');
      groups = chunkPages(pages, size);
    } else {
      groups = parseRanges($('splitRanges').value, pages.length).map(([from, to]) => pages.slice(from - 1, to));
    }
  } catch (err) {
    $('splitError').textContent = err.message;
    return;
  }
  $('splitDialog').close();
  split(groups);
};

window.addEventListener('keydown', (e) => {
  if (busy || document.querySelector('dialog[open]') || e.target.matches('input')) return;
  const key = e.key.toLowerCase();
  const mod = e.ctrlKey || e.metaKey;
  if (key === 'delete') removeSelected();
  else if (mod && key === 'a' && pages.length) toggleAll();
  else if (mod && key === 's' && pages.length) save();
  else if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) redo();
  else if (mod && key === 'z') undo();
  else return;
  e.preventDefault();
});

window.addEventListener('beforeunload', (e) => {
  if (pages.length && pages !== savedPages) e.preventDefault();
});

refresh();
libsReady.catch((err) => notify(err.message, true));
