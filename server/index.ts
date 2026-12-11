import { streamLines } from '../src/utils/streamLines';
import { stripCodeFences, ensureRenderCall } from './generator';
import { withModelFallback } from './fallback';

// 우선순위 순서. 앞 모델이 실패하면 다음 모델로 폴백한다.
const GOOGLE_MODELS = ['gemini-3.1-flash-lite', 'gemini-3.5-flash'];

const SYSTEM_PROMPT = `You are a React component generator. Generate a single React component based on the user's description.

Rules:
- Use inline styles only (no CSS imports, no CSS modules)
- Do NOT use import statements — React is already available in scope as a global
- Define the component as a function, then call render(<ComponentName />) at the end
- Make the component visually appealing with proper styling
- Use React hooks if needed (e.g., React.useState, React.useEffect)
- The component must be completely self-contained
- Respond with ONLY the code block — no explanations, no markdown fences
- Use descriptive variable names and clean formatting
- For colors, prefer modern palettes (gradients, shadows, etc.)
- Ensure the component is interactive where appropriate (hover states, click handlers, etc.)
- Do NOT use TypeScript syntax — no type annotations, no interfaces, no generics, no "as" casts. Write plain JavaScript only.

Example output format:
const GradientButton = () => {
  const [hovered, setHovered] = React.useState(false);

  return (
    <button
      style={{
        background: hovered
          ? 'linear-gradient(135deg, #667eea, #764ba2)'
          : 'linear-gradient(135deg, #764ba2, #667eea)',
        color: 'white',
        border: 'none',
        padding: '12px 24px',
        borderRadius: '8px',
        fontSize: '16px',
        cursor: 'pointer',
        transition: 'all 0.3s ease',
        transform: hovered ? 'scale(1.05)' : 'scale(1)',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      Click me
    </button>
  );
};

render(<GradientButton />);`;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

type Provider = 'anthropic' | 'google';

const ENV_KEYS: Record<Provider, string | undefined> = {
  anthropic: process.env.ANTHROPIC_API_KEY,
  google: process.env.GOOGLE_API_KEY,
};

function resolveApiKey(provider: Provider, clientKey?: string): string | null {
  return clientKey || ENV_KEYS[provider] || null;
}

type GenerationEvent =
  | { type: 'delta'; text: string }
  | { type: 'reset' }
  | { type: 'done'; code: string }
  | { type: 'error'; message: string };

type Emit = (event: GenerationEvent) => void;

const TRUNCATED = '생성된 코드가 너무 길어 잘렸습니다. 더 간단한 컴포넌트를 요청해주세요.';
const INTERRUPTED = '코드 생성이 완료되기 전에 연결이 끊겼습니다.';

async function* readSse<T>(body: ReadableStream<Uint8Array> | null) {
  let data: string[] = [];
  for await (const line of streamLines(body)) {
    if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
    if (!line && data.length) {
      yield JSON.parse(data.join('\n')) as T;
      data = [];
    }
  }
}

async function callAnthropic(
  prompt: string, apiKey: string, signal: AbortSignal, emit?: Emit,
): Promise<string> {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      ...(emit && { stream: true }),
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!response.ok) {
    throw new Error(`Claude API error: ${response.status}`);
  }

  if (emit) {
    let text = '';
    const events = readSse<{
      type: string;
      delta?: { type?: string; text?: string; stop_reason?: string };
      content_block?: { type: string; text?: string };
      error?: { type?: string };
    }>(response.body);
    for await (const event of events) {
      if (event.type === 'error') {
        const type = event.error?.type;
        if (type === 'overloaded_error') throw new Error('Claude API error: 503');
        if (type === 'rate_limit_error') throw new Error('Claude API error: 429');
        throw new Error('Claude API 스트리밍 요청에 실패했습니다.');
      }
      if (event.type === 'message_delta' && event.delta?.stop_reason === 'max_tokens') {
        throw new Error(TRUNCATED);
      }
      const chunk = event.type === 'content_block_delta' && event.delta?.type === 'text_delta'
        ? event.delta.text
        : event.type === 'content_block_start' && event.content_block?.type === 'text'
          ? event.content_block.text
          : undefined;
      if (chunk) {
        text += chunk;
        emit({ type: 'delta', text: chunk });
      }
      if (event.type === 'message_stop') return text;
    }
    throw new Error(INTERRUPTED);
  }

  const data = (await response.json()) as {
    content: Array<{ type: string; text?: string }>;
  };

  return data.content
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('');
}

interface GoogleResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    finishReason?: string;
  }>;
  error?: { code?: number };
}

async function callGoogleModel(
  prompt: string, apiKey: string, model: string, signal: AbortSignal, emit?: Emit,
): Promise<string> {
  const action = emit ? 'streamGenerateContent?alt=sse' : 'generateContent';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:${action}`;

  const response = await fetch(url, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 8192 },
    }),
  });

  if (!response.ok) {
    throw new Error(`Gemini API error: ${response.status}`);
  }

  if (emit) {
    let text = '';
    let stopped = false;
    for await (const data of readSse<GoogleResponse>(response.body)) {
      if (data.error) throw new Error(`Gemini API error: ${data.error.code ?? 500}`);
      const candidate = data.candidates?.[0];
      if (candidate?.finishReason === 'MAX_TOKENS') throw new Error(TRUNCATED);
      if (candidate?.finishReason && candidate.finishReason !== 'STOP') {
        throw new Error(`Gemini 코드 생성이 중단되었습니다 (${candidate.finishReason}).`);
      }
      const chunk = candidate?.content?.parts?.filter((part) => !part.thought)
        .map((part) => part.text).join('');
      if (chunk) {
        text += chunk;
        emit({ type: 'delta', text: chunk });
      }
      stopped ||= candidate?.finishReason === 'STOP';
    }
    if (!stopped) throw new Error(INTERRUPTED);
    if (!text.trim()) throw new Error('Gemini가 코드를 반환하지 않았습니다.');
    return text;
  }

  const data = (await response.json()) as GoogleResponse;
  const candidate = data.candidates?.[0];
  if (candidate?.finishReason === 'MAX_TOKENS') throw new Error(TRUNCATED);
  return candidate?.content?.parts?.map((part) => part.text).join('') ?? '';
}

async function generateCode(
  provider: Provider, prompt: string, apiKey: string, signal: AbortSignal, emit?: Emit,
) {
  let hasPartialCode = false;
  const forward: Emit | undefined = emit && ((event) => {
    hasPartialCode = true;
    emit(event);
  });
  const text = provider === 'google'
    ? await withModelFallback(GOOGLE_MODELS, (model) => {
      signal.throwIfAborted();
      if (hasPartialCode) {
        emit?.({ type: 'reset' });
        hasPartialCode = false;
      }
      return callGoogleModel(prompt, apiKey, model, signal, forward);
    })
    : await callAnthropic(prompt, apiKey, signal, emit);

  const code = stripCodeFences(text);
  if (emit && !code.trim()) throw new Error('모델이 코드를 반환하지 않았습니다.');
  return ensureRenderCall(code);
}

function generationError(err: unknown) {
  const message = err instanceof Error ? err.message : 'Unknown error';
  if (message.includes('503')) {
    return { message: 'API 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.', status: 503 };
  }
  if (message.includes('429')) {
    return { message: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.', status: 429 };
  }
  return { message, status: 500 };
}

function streamGeneration(req: Request, provider: Provider, prompt: string, apiKey: string) {
  const abort = new AbortController();
  const signal = AbortSignal.any([req.signal, abort.signal]);
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit: Emit = (event) => {
        if (!signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'));
      };
      try {
        const code = await generateCode(provider, prompt, apiKey, signal, emit);
        emit({ type: 'done', code });
      } catch (err) {
        emit({ type: 'error', message: generationError(err).message });
      } finally {
        if (!abort.signal.aborted) controller.close();
      }
    },
    cancel(reason) {
      abort.abort(reason);
    },
  });
  return new Response(body, {
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

const server = Bun.serve({
  port: 3002,
  async fetch(req, server) {
    if (req.method === 'OPTIONS') {
      return new Response(null, { headers: CORS_HEADERS });
    }

    const url = new URL(req.url);

    if (req.method === 'GET' && url.pathname === '/api/config') {
      return Response.json(
        {
          envKeys: {
            anthropic: !!ENV_KEYS.anthropic,
            google: !!ENV_KEYS.google,
          },
        },
        { headers: CORS_HEADERS }
      );
    }

    if (req.method === 'POST' && url.pathname === '/api/generate') {
      try {
        const { prompt, apiKey, provider = 'anthropic' } = (await req.json()) as {
          prompt: string;
          apiKey?: string;
          provider?: Provider;
        };

        const resolvedKey = resolveApiKey(provider, apiKey);

        if (!resolvedKey) {
          return Response.json(
            { error: `API key is required. Set ${provider === 'anthropic' ? 'ANTHROPIC_API_KEY' : 'GOOGLE_API_KEY'} in .env or enter it manually.` },
            { status: 400, headers: CORS_HEADERS }
          );
        }

        if (!prompt) {
          return Response.json(
            { error: 'Prompt is required' },
            { status: 400, headers: CORS_HEADERS }
          );
        }

        if (req.headers.get('Accept') === 'application/x-ndjson') {
          server.timeout(req, 0);
          return streamGeneration(req, provider, prompt, resolvedKey);
        }

        const code = await generateCode(provider, prompt, resolvedKey, req.signal);
        return Response.json({ code }, { headers: CORS_HEADERS });
      } catch (err) {
        const { message, status } = generationError(err);
        return Response.json({ error: message }, { status, headers: CORS_HEADERS });
      }
    }

    return Response.json(
      { error: 'Not found' },
      { status: 404, headers: CORS_HEADERS }
    );
  },
});

console.log(`API server running at http://localhost:${server.port}`);
