# 프런트엔드 작업 지침

## Module Context

프롬프트와 모델 설정을 생성 API로 보내고 응답을 미리보기와 코드에 표시한다.

## Tech Stack & Constraints

미리보기는 `react-live` 4.x를 사용한다. `LiveProvider`의 `noInline` 모드에 필요한 출력 계약은 [루트 규칙](../AGENTS.md#golden-rules)을 따른다. ([package.json:18](../package.json#L18), [components/LivePreview.tsx:14](components/LivePreview.tsx#L14))

## Implementation Patterns

- 생성과 재생성은 `App`의 `handleGenerate`를 거쳐 `useComponentGenerator`로 연결한다. 미리보기 새로고침은 카드의 React 키를 변경해 다시 마운트한다. ([App.tsx:33](App.tsx#L33), [App.tsx:154](App.tsx#L154), [components/ComponentCard.tsx:33](components/ComponentCard.tsx#L33))

## Testing Strategy

- 입력 동작은 `bun run test src/components/PromptInput.test.tsx`로 확인한다. 기존 테스트와 같이 Testing Library의 역할 기반 조회 및 `userEvent`로 빈 입력, 정상 제출, 로딩 상태를 확인한다. ([components/PromptInput.test.tsx:1](components/PromptInput.test.tsx#L1))
- 이 테스트는 `onGenerate`를 대체하므로 API 호출과 생성 코드의 실제 렌더링은 변경 시 별도로 확인한다. ([components/PromptInput.test.tsx:12](components/PromptInput.test.tsx#L12))

## Local Golden Rules

- 생성 버튼의 비활성 상태와 제출 핸들러의 빈 입력·로딩 검사를 함께 유지한다. 단축키도 같은 핸들러를 호출한다. ([components/PromptInput.tsx:20](components/PromptInput.tsx#L20), [components/PromptInput.tsx:45](components/PromptInput.tsx#L45), [components/PromptInput.tsx:55](components/PromptInput.tsx#L55))
- 제공자를 변경하면 직접 입력한 키를 지우고, 생성 요청에는 현재 제공자를 명시한다. UI 기본값은 Google이고 API에서 제공자를 생략했을 때의 기본값은 Anthropic이다. ([App.tsx:14](App.tsx#L14), [App.tsx:41](App.tsx#L41), [hooks/useComponentGenerator.ts:23](hooks/useComponentGenerator.ts#L23), [server/index.ts:161](../server/index.ts#L161))
