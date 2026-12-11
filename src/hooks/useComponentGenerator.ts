import { useState, useCallback, useEffect } from 'react';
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
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    writeLocalStorage('components', components);
  }, [components]);

  useEffect(() => {
    writeLocalStorage('promptHistory', promptHistory);
  }, [promptHistory]);

  const generate = useCallback(async (prompt: string, apiKey: string | undefined, provider: Provider) => {
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, ...(apiKey && { apiKey }), provider }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate component');
      }

      const newComponent: GeneratedComponent = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        prompt,
        code: data.code,
        createdAt: new Date(),
      };

      setComponents((prev) => [newComponent, ...prev]);
      setPromptHistory((prev) => [prompt, ...prev.filter((entry) => entry !== prompt)]);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const removeComponent = useCallback((id: string) => {
    setComponents((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const clearAll = useCallback(() => {
    setComponents([]);
  }, []);

  return { components, promptHistory, isLoading, error, generate, removeComponent, clearAll };
}
