import { useState, useEffect } from 'react';
import { PromptInput } from './components/PromptInput';
import { ComponentCard } from './components/ComponentCard';
import { useComponentGenerator } from './hooks/useComponentGenerator';
import { readLocalStorage, writeLocalStorage } from './utils/localStorage';
import type { Provider } from './types';
import './App.css';

const PROVIDER_CONFIG = {
  anthropic: { label: 'Anthropic', placeholder: 'sk-ant-...' },
  google: { label: 'Google', placeholder: 'AIza...' },
} as const;

function App() {
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [provider, setProvider] = useState<Provider>(() =>
    readLocalStorage('provider') === 'anthropic' ? 'anthropic' : 'google',
  );
  const [envKeys, setEnvKeys] = useState<Record<Provider, boolean>>({
    anthropic: false,
    google: false,
  });
  const { components, promptHistory, isLoading, error, generate, removeComponent, clearAll } =
    useComponentGenerator();

  useEffect(() => {
    fetch('/api/config')
      .then((res) => res.json())
      .then((data) => setEnvKeys(data.envKeys))
      .catch(() => {});
  }, []);

  const hasEnvKey = envKeys[provider];

  const handleGenerate = (prompt: string) => {
    if (!apiKey.trim() && !hasEnvKey) {
      alert(`${PROVIDER_CONFIG[provider].label} API 키를 입력하거나 .env에 설정해주세요.`);
      return;
    }
    generate(prompt, apiKey || undefined, provider);
  };

  const handleProviderChange = (newProvider: Provider) => {
    setProvider(newProvider);
    writeLocalStorage('provider', newProvider);
    setApiKey('');
  };

  return (
    <div className="app">
      <header className="app-header">
        <div className="brand"><span className="brand-mark" aria-hidden="true">{'{ }'}</span> React Component Generator</div>
        <a className="header-link" href="#results">작업 결과 <span>{components.length}</span></a>
      </header>

      <main>
        <div className="intro">
          <h1>Component Lab<span aria-hidden="true">.</span></h1>
          <p>프롬프트를 써서 React 컴포넌트를 만들고, 미리보기와 코드를 바로 확인하세요.</p>
        </div>

        <div className="workspace">
          <div className="workspace-controls">
            <section className="composer-panel" aria-label="컴포넌트 생성">
              <PromptInput onGenerate={handleGenerate} isLoading={isLoading} promptHistory={promptHistory} />
            </section>

            <aside className="settings-panel" aria-label="실행 설정">
              <div className="settings-header">
                <h2>실행 설정</h2>
              </div>
              <div className="provider-select">
                <label htmlFor="provider">모델 제공자</label>
                <select
                  id="provider"
                  value={provider}
                  onChange={(e) => handleProviderChange(e.target.value as Provider)}
                >
                  {Object.entries(PROVIDER_CONFIG).map(([key, { label }]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="api-key-input">
                <label htmlFor="api-key">
                  API Key
                </label>
                <div className="api-key-field">
                  <input
                    id="api-key"
                    type={showKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={
                      hasEnvKey
                        ? '서버 키 사용 중'
                        : PROVIDER_CONFIG[provider].placeholder
                    }
                  />
                  <button
                    className="btn-toggle-key"
                    onClick={() => setShowKey(!showKey)}
                    type="button"
                  >
                    {showKey ? '숨기기' : '보기'}
                  </button>
                </div>
              </div>
              <p className={`key-status ${hasEnvKey ? 'key-status--ready' : ''}`}>
                {hasEnvKey ? '직접 입력하면 서버 키 대신 사용합니다.' : '직접 입력하거나 서버 환경변수를 설정하세요.'}
              </p>
            </aside>
          </div>

          <section className="results-section" id="results" aria-labelledby="results-title">
            <div className="results-header">
              <h2 id="results-title"><span className="window-symbol" aria-hidden="true">▣</span> 작업 결과</h2>
              {components.length > 0 && (
                <button className="btn-clear" onClick={clearAll}>전체 삭제</button>
              )}
            </div>

            {error && <p className="error-banner" role="alert">{error}</p>}

            {components.length === 0 && !isLoading && (
              <div className="empty-state">
                <div className="empty-preview" aria-hidden="true">
                  <div className="empty-window"><i /><i /><i /></div>
                  <div className="empty-canvas">
                    <span className="empty-code">{'</>'}</span>
                    <span className="empty-lines"><i /><i /><i /></span>
                  </div>
                  <div className="empty-cells"><i /><i /><i /></div>
                </div>
                <div className="empty-copy">
                  <h3>첫 컴포넌트를 기다리는 중</h3>
                  <p>원하는 UI를 프롬프트로 적거나 예시에서 시작하세요.</p>
                </div>
              </div>
            )}

            {isLoading && (
              <div className="loading-card" role="status">
                <div className="loading-pulse" />
                <p>컴포넌트를 생성하고 있습니다...</p>
              </div>
            )}

            <div className="results-grid">
              {components.map((component) => (
                <ComponentCard
                  key={component.id}
                  component={component}
                  onRemove={removeComponent}
                  onRegenerate={handleGenerate}
                  isLoading={isLoading}
                />
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

export default App;
