import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PromptInput } from './PromptInput';

describe('PromptInput', () => {
  it('프롬프트가 비어 있으면 생성 버튼이 비활성이다', () => {
    render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
    expect(screen.getByRole('button', { name: '컴포넌트 생성' })).toBeDisabled();
  });

  it('입력하면 버튼이 활성화되고 클릭 시 입력값으로 onGenerate가 호출된다', async () => {
    const onGenerate = vi.fn();
    const user = userEvent.setup();
    render(<PromptInput onGenerate={onGenerate} isLoading={false} />);

    await user.type(screen.getByRole('textbox'), '프로필 카드');
    const submit = screen.getByRole('button', { name: '컴포넌트 생성' });
    expect(submit).toBeEnabled();

    await user.click(submit);
    expect(onGenerate).toHaveBeenCalledWith('프로필 카드');
  });

  it('로딩 중에는 생성 버튼이 비활성이고 "생성 중..." 을 보여준다', () => {
    render(<PromptInput onGenerate={vi.fn()} isLoading={true} />);
    expect(screen.getByRole('button', { name: '생성 중...' })).toBeDisabled();
  });

  it('500자 입력은 제출할 수 있다', () => {
    const onGenerate = vi.fn();
    const prompt = '😀'.repeat(500);
    render(<PromptInput onGenerate={onGenerate} isLoading={false} />);

    fireEvent.change(screen.getByRole('textbox'), { target: { value: prompt } });
    fireEvent.click(screen.getByRole('button', { name: '컴포넌트 생성' }));

    expect(onGenerate).toHaveBeenCalledWith(prompt);
  });

  it('500자를 초과하면 길이 안내를 표시한다', () => {
    render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '가'.repeat(501) } });

    expect(screen.getByText('프롬프트는 500자 이하여야 합니다.')).toBeVisible();
  });

  it('500자를 초과하면 생성 버튼을 비활성화한다', () => {
    render(<PromptInput onGenerate={vi.fn()} isLoading={false} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '가'.repeat(501) } });

    expect(screen.getByRole('button', { name: '컴포넌트 생성' })).toBeDisabled();
  });

  it.each([{ ctrlKey: true }, { metaKey: true }])('500자 초과 입력의 단축키 제출을 막는다 (%o)', (modifiers) => {
    const onGenerate = vi.fn();
    render(<PromptInput onGenerate={onGenerate} isLoading={false} />);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: '가'.repeat(500) + ' ' } });

    fireEvent.keyDown(input, { key: 'Enter', ...modifiers });

    expect(onGenerate).not.toHaveBeenCalled();
  });
});
