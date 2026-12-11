import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(url === '/api/config'
    ? { envKeys: { google: false, anthropic: false } }
    : { code: 'render(<div>생성된 미리보기</div>)' },
  )));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function generateComponent(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('API Key'), 'test-key');
  await user.type(screen.getByRole('textbox', { name: '프롬프트' }), '테스트 카드');
  await user.click(screen.getByRole('button', { name: '컴포넌트 생성' }));
  await screen.findByText('생성된 미리보기');
}

describe('새로고침 후 상태 복원', () => {
  it('선택한 제공자를 복원한다', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await user.selectOptions(screen.getByLabelText('모델 제공자'), 'anthropic');
    unmount();

    render(<App />);
    expect(screen.getByLabelText('모델 제공자')).toHaveValue('anthropic');
  });

  it('생성 결과를 복원하고 삭제를 저장한다', async () => {
    const user = userEvent.setup();
    const first = render(<App />);
    await generateComponent(user);
    first.unmount();

    const second = render(<App />);
    const results = within(screen.getByRole('region', { name: '작업 결과' }));
    expect(results.getByText('테스트 카드')).toBeVisible();
    await results.findByText('생성된 미리보기');
    expect(screen.getByLabelText('API Key')).toHaveValue('');
    expect(Object.values(localStorage).join('')).not.toContain('test-key');

    await user.click(results.getByRole('button', { name: '삭제' }));
    second.unmount();

    render(<App />);
    const restoredResults = within(screen.getByRole('region', { name: '작업 결과' }));
    expect(restoredResults.queryByText('테스트 카드')).not.toBeInTheDocument();
  });

  it('전체 결과 삭제 후에도 성공한 프롬프트를 복원해 다시 입력한다', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await generateComponent(user);
    await user.click(screen.getByRole('button', { name: '전체 삭제' }));
    unmount();

    render(<App />);
    const history = within(screen.getByRole('region', { name: '프롬프트 히스토리' }));
    await user.click(history.getByRole('button', { name: '테스트 카드' }));
    expect(screen.getByRole('textbox', { name: '프롬프트' })).toHaveValue('테스트 카드');
    expect(screen.queryByRole('button', { name: '전체 삭제' })).not.toBeInTheDocument();
  });
});

it('생성 중에는 코드를 누적해서 표시하고 완료 후 미리보기로 전환한다', async () => {
  const user = userEvent.setup();
  const { readable, writable } = new TransformStream<Uint8Array>();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  const send = (event: object) => writer.write(encoder.encode(JSON.stringify(event) + '\n'));
  vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/config'
    ? Response.json({ envKeys: { google: true, anthropic: false } })
    : new Response(readable, { headers: { 'Content-Type': 'application/x-ndjson' } }),
  ));
  render(<App />);
  await screen.findByPlaceholderText('서버 키 사용 중');
  await user.type(screen.getByRole('textbox', { name: '프롬프트' }), '스트리밍 카드');
  await user.click(screen.getByRole('button', { name: '컴포넌트 생성' }));

  const results = within(screen.getByRole('region', { name: '작업 결과' }));
  const transfer = send({ type: 'delta', text: 'render(<div>' });
  expect(results.getByRole('button', { name: '코드' })).toHaveAttribute('aria-pressed', 'true');
  await transfer;
  await results.findByText('render(<div>');
  await send({ type: 'delta', text: '완료된 카드' });
  await results.findByText('render(<div>완료된 카드');
  expect(Object.values(localStorage).join('')).not.toContain('스트리밍 카드');

  await send({ type: 'done', code: 'render(<div>완료된 카드</div>)' });
  await writer.close();
  expect(await results.findByText('완료된 카드')).toBeVisible();
  expect(results.getByRole('button', { name: '미리보기' })).toHaveAttribute('aria-pressed', 'true');
});
