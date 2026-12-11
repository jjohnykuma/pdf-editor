// file:// 로 열어도 동작하도록 js 폴더의 파일은 모듈이 아닌 일반 스크립트로 둔다.
// 화면과 무관한 페이지 목록 계산. 모든 함수는 원본 배열을 바꾸지 않는다.

/** 선택한 페이지들을 targetId 페이지의 앞이나 뒤로 옮긴다. */
function movePages(pages, ids, targetId, after) {
  if (ids.has(targetId)) return pages;
  const moving = pages.filter((p) => ids.has(p.id));
  const rest = pages.filter((p) => !ids.has(p.id));
  const at = rest.findIndex((p) => p.id === targetId) + (after ? 1 : 0);
  return [...rest.slice(0, at), ...moving, ...rest.slice(at)];
}

/** 선택한 페이지들을 한 칸씩 옮긴다. step은 -1(앞) 또는 1(뒤). */
function nudgePages(pages, ids, step) {
  const out = [...pages];
  const order = [...out.keys()];
  if (step > 0) order.reverse();
  for (const i of order) {
    const j = i + step;
    if (!ids.has(out[i].id) || j < 0 || j >= out.length || ids.has(out[j].id)) continue;
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function rotatePages(pages, ids, delta) {
  return pages.map((p) =>
    ids.has(p.id) ? { ...p, rotation: (p.rotation + delta + 360) % 360 } : p);
}

function chunkPages(pages, size) {
  const out = [];
  for (let i = 0; i < pages.length; i += size) out.push(pages.slice(i, i + size));
  return out;
}

/** "1-3, 5" 를 [[1, 3], [5, 5]] 로 바꾼다. 잘못된 입력이면 사용자에게 보여 줄 Error를 던진다. */
function parseRanges(text, total) {
  const parts = text.split(',').map((s) => s.trim()).filter(Boolean);
  if (!parts.length) throw new Error('페이지 범위를 입력하세요. 예: 1-3, 5');
  return parts.map((part) => {
    const m = /^(\d+)(?:\s*[-~]\s*(\d+))?$/.exec(part);
    if (!m) throw new Error(`"${part}"은(는) 올바른 범위가 아닙니다. 예: 1-3, 5`);
    const from = Number(m[1]);
    const to = Number(m[2] ?? m[1]);
    if (from < 1 || to > total) throw new Error(`"${part}": 1부터 ${total}까지만 입력할 수 있습니다.`);
    if (from > to) throw new Error(`"${part}": 시작 페이지가 끝 페이지보다 큽니다.`);
    return [from, to];
  });
}

function safeFileName(name) {
  return name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\.pdf$/i, '').trim() || '문서';
}
