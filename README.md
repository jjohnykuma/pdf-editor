# PDF 편집기

브라우저에서 PDF 페이지를 편집하는 웹앱입니다. 서버가 없으며, 파일은 사용자의 브라우저 안에서만 처리됩니다.

## 기능

- 병합: 여러 PDF를 추가하면 하나로 이어집니다.
- 분할: 일정한 페이지 수 또는 직접 지정한 범위로 나눕니다. 결과가 여러 개면 ZIP으로 저장합니다.
- 추출: 선택한 페이지만 새 PDF로 저장합니다.
- 삭제, 회전, 순서 변경(끌어서 옮기기), 실행 취소

| 조작 | 동작 |
| --- | --- |
| 클릭 / Shift+클릭 | 선택 / 범위 선택 |
| 더블클릭 또는 Enter | 크게 보기 |
| Delete | 선택한 페이지 삭제 |
| Ctrl+A / Ctrl+S | 전체 선택 / 저장 |
| Ctrl+Z / Ctrl+Y | 실행 취소 / 다시 실행 |

## GitHub Pages에 올리기

1. GitHub에서 새 저장소를 만듭니다. 무료 요금제에서는 Public이어야 Pages를 쓸 수 있습니다.
2. 저장소의 **Add file → Upload files**에서 이 폴더 **안의 내용물**(`index.html`, `css`, `js`, `README.md`)을 끌어다 놓고 **Commit changes**를 누릅니다.
3. **Settings → Pages**에서 Source를 **Deploy from a branch**, Branch를 **main**, 폴더를 **/(root)**로 고르고 저장합니다.
4. 잠시 뒤 `https://<사용자이름>.github.io/<저장소이름>/`에서 열립니다.

## 내 PC에서 실행하기

`index.html`을 더블클릭하면 브라우저에서 열립니다. 설치나 서버는 필요 없습니다.

## 제한 사항

- 암호가 걸린 PDF는 열 수 없습니다.
- 저장한 파일에는 원본의 책갈피(목차)가 남지 않고, 입력 양식은 더 이상 입력할 수 없게 될 수 있습니다. 전자서명은 무효가 됩니다.
- 라이브러리를 CDN(jsDelivr)에서 받으므로 인터넷 연결이 필요합니다.

사용한 라이브러리: [PDF.js](https://mozilla.github.io/pdf.js/), [pdf-lib](https://pdf-lib.js.org/), [fflate](https://github.com/101arrowz/fflate)
