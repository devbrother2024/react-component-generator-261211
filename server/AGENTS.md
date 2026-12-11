# 생성 API 작업 지침

## Module Context

모델 제공자에 생성 요청을 보내고 응답을 정규화해 프런트엔드에 전달한다.

## Tech Stack & Constraints

서버 진입점은 `Bun.serve`를 사용하고 모델 호출은 제공자별 HTTP 요청으로 구현한다. ([index.ts:68](index.ts#L68), [index.ts:98](index.ts#L98), [index.ts:138](index.ts#L138))

## Implementation Patterns

- 직접 입력한 키가 있으면 해당 키를 사용하고, 없으면 선택한 제공자의 환경 변수로 대체한다. 키가 없다는 응답은 모델 호출 전에 반환한다. ([index.ts:64](index.ts#L64), [index.ts:167](index.ts#L167))

## Testing Strategy

- `bun run test server/generator.test.ts server/fallback.test.ts`를 실행한다. 코드 정규화는 순수 함수로, 폴백은 주입한 시도 함수로 검증한다. 두 테스트는 Bun 서버를 기동하거나 실제 모델을 호출하지 않는다. ([generator.test.ts:1](generator.test.ts#L1), [fallback.test.ts:1](fallback.test.ts#L1))

## Local Golden Rules

- Gemini는 우선순위대로 모델을 시도한다. `MAX_TOKENS`로 잘린 응답은 실패로 처리해 다음 모델을 시도한다. 첫 성공에서 멈추고 전부 실패하면 마지막 오류를 전달한다. Anthropic은 단일 모델 호출 경로를 사용한다. ([index.ts:4](index.ts#L4), [index.ts:76](index.ts#L76), [index.ts:122](index.ts#L122), [index.ts:134](index.ts#L134), [fallback.ts:11](fallback.ts#L11))
- 모델에 코드펜스 없는 출력과 `render(...)`를 요청하더라도, 응답 경계에서 코드펜스를 제거하고 빠진 렌더 호출을 보완한다. 두 제공자 모두 동일한 정규화 경로를 거친다. ([index.ts:9](index.ts#L9), [index.ts:183](index.ts#L183), [generator.ts:4](generator.ts#L4), [generator.ts:16](generator.ts#L16))
