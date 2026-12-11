import { useState, useCallback, useEffect } from 'react';
import { streamLines } from '../utils/streamLines';
import type { GeneratedComponent, Provider } from '../types';

import { readLocalStorage, writeLocalStorage } from '../utils/localStorage';

function readComponents(): GeneratedComponent[] {
  const saved = readLocalStorage('components');
  if (!Array.isArray(saved)) return [];

  return saved.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const { id, prompt, code, createdAt } = entry as Record<string, unknown>;
    if (typeof id !== 'string' || typeof prompt !== 'string' ||
        typeof code !== 'string' || typeof createdAt !== 'string') return [];

    const date = new Date(createdAt);
    if (Number.isNaN(date.getTime())) return [];
    return [{ id, prompt, code, createdAt: date }];
  });
}

interface UseComponentGeneratorReturn {
  components: GeneratedComponent[];
  draft: GeneratedComponent | null;
  promptHistory: string[];
  isLoading: boolean;
  error: string | null;
  generate: (prompt: string, apiKey: string | undefined, provider: Provider) => Promise<void>;
  removeComponent: (id: string) => void;
  clearAll: () => void;
}

export function useComponentGenerator(): UseComponentGeneratorReturn {
  const [components, setComponents] = useState(readComponents);
  const [promptHistory, setPromptHistory] = useState(() => {
    const saved = readLocalStorage('promptHistory');
    return Array.isArray(saved) ? saved.filter((prompt): prompt is string => typeof prompt === 'string') : [];
  });
  const [draft, setDraft] = useState<GeneratedComponent | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    writeLocalStorage('components', components);
  }, [components]);

  useEffect(() => {
    writeLocalStorage('promptHistory', promptHistory);
  }, [promptHistory]);

  const generate = useCallback(async (prompt: string, apiKey: string | undefined, provider: Provider) => {
    const component: GeneratedComponent = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      prompt,
      code: '',
      createdAt: new Date(),
    };
    setDraft(component);
    setError(null);

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
        body: JSON.stringify({ prompt, ...(apiKey && { apiKey }), provider }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to generate component');
      }

      const code = res.headers.get('Content-Type')?.includes('application/x-ndjson')
        ? await readGeneration(res.body, (code) => setDraft({ ...component, code }))
        : (await res.json()).code;
      setComponents((prev) => [{ ...component, code }, ...prev]);
      setPromptHistory((prev) => [prompt, ...prev.filter((entry) => entry !== prompt)]);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(message);
    } finally {
      setDraft(null);
    }
  }, []);

  const removeComponent = useCallback((id: string) => {
    setComponents((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const clearAll = useCallback(() => {
    setComponents([]);
  }, []);

  return { components, draft, promptHistory, isLoading: draft !== null, error, generate, removeComponent, clearAll };
}

async function readGeneration(
  body: ReadableStream<Uint8Array> | null,
  updateCode: (code: string) => void,
): Promise<string> {
  let code = '';
  for await (const line of streamLines(body)) {
    if (!line) continue;
    const event = JSON.parse(line);
    switch (event.type) {
      case 'delta':
        code += event.text;
        updateCode(code);
        break;
      case 'reset':
        code = '';
        updateCode(code);
        break;
      case 'done':
        return event.code;
      case 'error':
        throw new Error(event.message);
    }
  }
  throw new Error('코드 생성이 완료되기 전에 연결이 끊겼습니다.');
}
