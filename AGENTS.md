# AGENTS.md

## Operational Commands

- 개발 서버와 API 동시 실행은 [README의 실행 방법](README.md#실행-방법)에 따라 `bun run dev`를 사용한다.
- 프로덕션 빌드는 `bun run build`, 정적 검사는 `bun run lint`, 전체 테스트는 `bun run test`로 실행한다.
- 테스트는 Vite의 Vitest 설정을 사용한다. Bun 내장 테스트 러너 대신 프로젝트의 테스트 스크립트를 호출한다. ([package.json:12](package.json#L12), [vite.config.ts:16](vite.config.ts#L16))

## Golden Rules

- **Immutable · 키 경계.** 서버 환경 변수의 API 키는 서버에서만 사용하고, `GET /api/config`에는 제공자별 설정 여부만 반환한다. 직접 입력한 키는 화면 상태에서 생성 요청으로만 전달하고 브라우저 저장소에 기록하지 않는다. `.env`는 Git에서 제외한다. ([server/index.ts:59](server/index.ts#L59), [server/index.ts:147](server/index.ts#L147), [src/App.tsx:14](src/App.tsx#L14), [src/hooks/useComponentGenerator.ts:23](src/hooks/useComponentGenerator.ts#L23), [.gitignore:32](.gitignore#L32))
- **Immutable · 생성 코드 계약.** 모델 출력은 import와 TypeScript 구문이 없는 자체 완결형 JSX이며 `render(<Component />)`를 호출한다. 출력 형식을 바꿀 때는 시스템 프롬프트, 서버 정규화, `noInline` 미리보기를 함께 확인한다. ([server/index.ts:7](server/index.ts#L7), [server/index.ts:188](server/index.ts#L188), [src/components/LivePreview.tsx:14](src/components/LivePreview.tsx#L14))
- **API 변경.** UI는 같은 출처의 `/api` 경로를 호출한다. 개발용 포트를 바꿀 때는 Vite 프록시 대상과 Bun 서버 포트를 맞춘다. ([src/App.tsx:25](src/App.tsx#L25), [src/hooks/useComponentGenerator.ts:23](src/hooks/useComponentGenerator.ts#L23), [vite.config.ts:8](vite.config.ts#L8), [server/index.ts:138](server/index.ts#L138))

## TDD Rule

> **이 규칙은 Rigid — 상황에 맞게 변형하지 마라**

이 섹션은 **전역 기본값(fallback)** 이다. 하위 디렉터리의 `AGENTS.md`에 별도 TDD 규칙이 있으면 해당 범위에서는 **하위 규칙이 우선**한다.

### 적용 기준

- **필수** · 비즈니스 로직, API, 유틸리티 함수, 버그 수정.
- **불필요** · 타입 정의, 설정 파일, 순수 UI(레이아웃·스타일·정적 마크업), SQL 자체. 이 변경에 비즈니스 로직이나 버그 수정이 함께 있다면 해당 동작에 TDD를 적용한다.

### RED–GREEN–REFACTOR

1. **RED** · 하나의 동작을 검증하는 테스트 하나를 먼저 작성한다. **반드시 실행해 실패를 확인**한다. 실패 원인은 기능 미구현 또는 수정 전 버그의 재현이어야 한다. 설정·문법·테스트 자체의 오류는 먼저 고친다.
2. **GREEN** · 테스트를 통과시키는 최소한의 프로덕션 코드만 작성한다. **YAGNI**를 적용해 현재 동작에 필요한 구현만 추가한다. `bun run test`로 신규 테스트와 기존 테스트가 모두 통과하는지 확인한다.
3. **REFACTOR** · 중복을 제거하고 이름을 개선하거나 헬퍼를 추출한다. 새 동작을 추가하지 않는다. 정리 후 전체 테스트를 다시 실행해 **GREEN을 유지**한다.
4. **반복** · 다음 동작에 대한 **RED**로 돌아간다.

### 테스트보다 먼저 작성한 코드

TDD 필수 대상에서 테스트보다 프로덕션 코드를 먼저 작성했다면 **이번 작업에서 먼저 작성한 구현을 삭제하고 RED부터 재시작**한다. 삭제 대상 구현을 주석, 별도 파일, 임시 브랜치 등에 **참고용으로도 남기지 않는다**.

### 변명 차단표

| 변명 | 적용 원칙 |
| --- | --- |
| 너무 단순해서 테스트 불필요 | 필수 대상이면 단순한 동작도 테스트 하나로 검증한다. |
| 나중에 추가하겠다 | 구현 전에 실행해야 기존 코드에서 해당 테스트가 실패하는지 확인할 수 있다. |
| 시간이 없다 | 첫 동작의 범위를 줄여 작은 RED부터 시작한다. |
| 삭제하면 낭비 | 삭제 후 재시작해야 테스트가 구현 누락을 실제로 잡는지 확인할 수 있다. |
| 프로토타입이다 | 프로토타입에서도 필수 대상의 동작에는 같은 절차를 적용한다. |

## Project Context

제품 목표와 기술 스택은 [README](README.md)를 참고한다. 생성 결과의 계약을 변경할 때는 API 응답부터 브라우저 미리보기까지 확인한다.

## Standards & References

- 커밋을 요청받으면 [commit 스킬](.agents/skills/commit/SKILL.md)을 따른다. 논리적 단위별로 `feat/fix/refactor/chore: 한국어 요약` 형식의 메시지를 작성한다.
- 규칙과 코드가 어긋나면 실제 동작을 확인하고, 근거와 함께 문서 업데이트를 제안한다.

## Context Map

- **[프롬프트·설정·결과 UI 변경](src/AGENTS.md)**. 입력 경로, 제공자 전달, 미리보기를 수정할 때 참고한다.
- **[생성 API·모델 연동 변경](server/AGENTS.md)**. 키 선택, 모델 폴백, 응답 정규화를 수정할 때 참고한다.
