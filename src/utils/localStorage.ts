const prefix = 'react-component-generator:';

export function readLocalStorage(key: string): unknown {
  try {
    return JSON.parse(window.localStorage.getItem(prefix + key) ?? 'null');
  } catch {
    return null;
  }
}

export function writeLocalStorage(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(prefix + key, JSON.stringify(value));
  } catch {
    // Keep the current session usable when storage is unavailable or full.
  }
}
