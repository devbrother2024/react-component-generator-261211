import { useState } from 'react';
import { isPromptLengthValid, MAX_PROMPT_LENGTH } from '../utils/promptLength';

interface PromptInputProps {
  onGenerate: (prompt: string) => void;
  isLoading: boolean;
  promptHistory?: readonly string[];
}

const EXAMPLES = [
  { label: 'KPI 카드', prompt: 'SaaS 관리자용 KPI 카드 3개. 매출, 활성 사용자, 전환율을 비교 가능한 형태로 표시' },
  { label: '알림 설정', prompt: '설정 페이지의 알림 토글 패널. 이메일, 슬랙, 주간 리포트 옵션 포함' },
  { label: '검색 필터', prompt: '검색 필터 바. 상태, 담당자, 날짜 범위를 선택하고 결과 수를 보여주는 UI' },
  { label: '온보딩', prompt: '온보딩 체크리스트. 5단계 진행률과 완료/대기 상태를 보여주는 카드' },
  { label: '요금제 비교', prompt: '요금제 비교 카드 3개. 추천 플랜을 강조하고 CTA 버튼 포함' },
  { label: '고객 상세', prompt: '테이블 행 상세보기 패널. 선택한 고객의 기본 정보와 최근 활동 표시' },
];

export function PromptInput({ onGenerate, isLoading, promptHistory = [] }: PromptInputProps) {
  const [prompt, setPrompt] = useState('');
  const trimmedPrompt = prompt.trim();
  const isTooLong = !isPromptLengthValid(prompt);
  const canGenerate = Boolean(trimmedPrompt) && !isTooLong && !isLoading;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (canGenerate) {
      onGenerate(trimmedPrompt);
    }
  };

  const handleExampleClick = (example: string) => {
    setPrompt(example);
  };

  return (
    <div className="prompt-section">
      <div className="prompt-heading">
        <span className="window-symbol" aria-hidden="true">›_</span>
        <h2 id="prompt-title">프롬프트</h2>
      </div>
      <form onSubmit={handleSubmit} className="prompt-form">
        <textarea
          aria-labelledby="prompt-title"
          aria-describedby="prompt-length-message"
          aria-invalid={isTooLong}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="예: 상태와 날짜 범위를 선택할 수 있는 검색 필터 바를 만들어줘."
          className="prompt-textarea"
          rows={3}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              handleSubmit(e);
            }
          }}
        />
        <p id="prompt-length-message" className="prompt-length-message" aria-live="polite">
          {isTooLong ? `프롬프트는 ${MAX_PROMPT_LENGTH}자 이하여야 합니다.` : `최대 ${MAX_PROMPT_LENGTH}자`}
        </p>
        <div className="prompt-submit">
          <span className="keyboard-hint"><kbd>Ctrl</kbd> / <kbd>⌘</kbd> + <kbd>Enter</kbd></span>
          <button
            type="submit"
            className="btn-generate"
            disabled={!canGenerate}
          >
            {isLoading ? (
              <span className="loading-spinner">생성 중...</span>
            ) : (
              '컴포넌트 생성'
            )}
          </button>
        </div>
      </form>
      {promptHistory.length > 0 && (
        <section className="prompt-examples" aria-labelledby="prompt-history-title">
          <span id="prompt-history-title" className="examples-label">프롬프트 히스토리</span>
          {promptHistory.map((entry) => (
            <button
              key={entry}
              className="example-chip prompt-history-entry"
              title={entry}
              onClick={() => setPrompt(entry)}
              type="button"
            >
              {entry}
            </button>
          ))}
        </section>
      )}
      <div className="prompt-examples">
        <span className="examples-label">예시 프롬프트</span>
        {EXAMPLES.map(({ label, prompt: example }) => (
          <button
            key={label}
            title={example}
            className="example-chip"
            onClick={() => handleExampleClick(example)}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
