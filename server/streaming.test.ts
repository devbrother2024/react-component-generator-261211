// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function requestGeneration(provider: 'google' | 'anthropic') {
  const serve = vi.fn(root => root);
  vi.stubGlobal('Bun', { serve });
  await import('./index');
  return await serve.mock.calls[0][0].fetch(new Request('http://localhost/api/generate', {
    method: 'POST',
    headers: { Accept: 'application/x-ndjson' },
    body: JSON.stringify({ prompt: '카드', provider, apiKey: 'test-key' }),
  }), { timeout: vi.fn() }) as Response;
}

it('Gemini의 코드 조각을 즉시 전달하고, 잘린 응답은 폐기한 뒤 다음 모델 결과를 완료한다', async () => {
  const encoder = new TextEncoder();
  let source!: ReadableStreamDefaultController<Uint8Array>;
  const readable = new ReadableStream<Uint8Array>({ start: (controller) => { source = controller; } });
  const sse = (text: string, finishReason?: string) => 'data: ' + JSON.stringify({
    candidates: [{ content: { parts: [{ text }] }, finishReason }],
  }) + '\n\n';
  const upstream = vi.fn()
    .mockResolvedValueOnce(new Response(readable))
    .mockResolvedValueOnce(new Response(sse('const Card = () => <div>카드</div>;', 'STOP')));
  vi.stubGlobal('fetch', upstream);
  const response = await requestGeneration('google');
  expect(response.headers.get('Content-Type')).toContain('application/x-ndjson');

  const reader = response.body!.getReader();
  const first = new TextDecoder();
  source.enqueue(encoder.encode(sse('잘린 코드')));
  expect(JSON.parse(first.decode((await reader.read()).value))).toEqual({
    type: 'delta', text: '잘린 코드',
  });
  expect(upstream).toHaveBeenCalledTimes(1);

  source.enqueue(encoder.encode(sse('', 'MAX_TOKENS')));
  source.close();
  let remaining = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    remaining += first.decode(value, { stream: true });
  }
  expect(remaining.trim().split('\n').map(line => JSON.parse(line))).toEqual([
    { type: 'reset' },
    { type: 'delta', text: 'const Card = () => <div>카드</div>;' },
    { type: 'done', code: 'const Card = () => <div>카드</div>;\n\nrender(<Card />);' },
  ]);
  expect(upstream.mock.calls.map(([url]) => url)).toEqual([
    expect.stringContaining('gemini-3.1-flash-lite:streamGenerateContent?alt=sse'),
    expect.stringContaining('gemini-3.5-flash:streamGenerateContent?alt=sse'),
  ]);
});

it.each([true, false])('Claude 종료 이벤트 수신 여부(%s)에 따라 결과를 확정한다', async (complete) => {
  const sse = (event: object) => 'data: ' + JSON.stringify(event) + '\r\n\r\n';
  const code = 'render(<div>카드</div>);';
  const events = sse({ type: 'ping' })
    + sse({ type: 'content_block_delta', delta: { type: 'text_delta', text: code } })
    + (complete ? sse({ type: 'message_stop' }) : '');
  const bytes = new TextEncoder().encode(events);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
  const upstream = vi.fn().mockResolvedValue(new Response(body));
  vi.stubGlobal('fetch', upstream);

  const response = await requestGeneration('anthropic');
  const records = (await response.text()).trim().split('\n').map(line => JSON.parse(line));
  expect(JSON.parse(upstream.mock.calls[0][1].body)).toMatchObject({ stream: true });
  expect(records).toEqual([
    { type: 'delta', text: code },
    complete
      ? { type: 'done', code }
      : { type: 'error', message: '코드 생성이 완료되기 전에 연결이 끊겼습니다.' },
  ]);
});
