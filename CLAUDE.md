# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 목적

"랜덤뽑기": 고민되는 항목(예: 치킨 / 피자)을 적고 → 화면에 깔린 선택지(컵 등) 중 하나를 골라 → 숨은 항목을 결과로 보는 결정 도우미. 아이폰 사파리 "홈 화면에 추가"로 설치해 쓰는 PWA. 서버·로그인 없음, 데이터는 폰 localStorage에만.

- 커밋 서명: 넣음
- 공개 저장소다 (DEC-001). 문서·코드·커밋 어디에도 실명, 기획 원본 그림, 개인적인 예시 항목, 로컬 절대 경로를 넣지 않는다. 사람은 "사용자"로 쓴다. `specs/`(기획 스펙·원본 그림)는 `.gitignore` 대상이라 커밋하지 않는다.
- 개발 범위는 두 차례로 나뉜다 (DEC-002). 2차는 사용자가 시작을 말할 때만 진행한다.

## 실행·검증

```sh
npm run serve                      # python3 -m http.server 8080 → http://localhost:8080/
npm test                           # node --test (test/*.test.mjs)
node --test test/pick.test.mjs     # 테스트 파일 하나만
```

빌드 단계 없음 (ADR-001). 파일을 그대로 GitHub Pages에 올린다.

브라우저 확인은 Playwright 개인 도구 폴더 `~/.claude/tools/browser-shot/`의 스크립트로 한다:
- `random-pick-check.mjs <url> <outdir>`: 375×667 화면 흐름, 선택지 20개 크기·화면 안 여부, 첫 방문 직후 오프라인 뽑기
- `random-pick-update.mjs <url> <version.js 경로>`: 버전 두 번 올렸을 때 다시 열기만으로 반영되는지 (version.js를 잠시 고쳤다가 되돌림)
- 설치 안내 배너는 `navigator.standalone === false`(iOS 사파리 탭)에서만 뜬다. Playwright에서는 `addInitScript`로 이 값을 꾸며야 보인다.

## 구조

- `index.html`: 화면 세 개(`#screen-write` 적기 / `#screen-pick` 고르기 / `#screen-result` 결과)를 모두 담고 `hidden`으로 바꿔 가며 보여준다. 손그림 느낌의 SVG 필터 `#wobble`을 여기서 한 번 정의하고 모든 인라인 SVG가 참조한다.
- `app.js`: 화면 전환·상태·이벤트. 고르기 화면에 들어갈 때마다 항목을 섞어 선택지마다 하나씩 숨긴다. 선택지 배치는 `layoutBoard()`가 남은 공간에 맞춰 열 수를 계산한다.
- `pick.js`: `crypto.getRandomValues` 기반 섞기·뽑기. DOM에 의존하지 않아 Node 테스트 대상이다. 확률 공평성 테스트(30,000회, 각 33.3%±1.5%)가 있다.
- `list.js`: 입력 정리(공백 자르기, 빈 칸 무시, 대소문자 무시 중복 검사, 2~20개·20자 제한).
- `store.js`: localStorage에 마지막 목록과 모양을 저장한다. 저장된 목록이 유효하면 앱을 열자마자 고르기 화면으로 간다.
- `sw.js`: 모든 같은 출처 요청을 네트워크 우선으로 받고, 캐시는 오프라인 대비용으로만 쓴다 (ADR-002).

## 배포 규칙

- 배포할 때마다 `version.js`의 `VERSION`을 올린다. 화면 하단 버전 표시가 이 값이다. 서비스 워커는 고치지 않아도 된다.
- 앱 파일을 추가·삭제·이름 변경하면 `sw.js`의 `FILES` 목록도 같이 고친다. 빠지면 그 파일은 첫 방문 직후 오프라인에서 안 된다.
- 경로는 모두 상대 경로로 쓴다. Pages 주소가 `/<저장소이름>/` 하위다.
- 아이콘 PNG는 `icons/icon.svg`에서 만든다: `cd ~/.claude/tools/browser-shot && node svg-to-png.mjs <repo>/icons/icon.svg <repo>/icons icon 180 192 512` (경로는 절대 경로로).

## 문서

- 결정: `docs/decision-log.md` (상세는 `docs/decisions/`)
