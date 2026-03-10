import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { LanguageProvider } from './i18n/LanguageContext';
import { AgentProvider } from './context/AgentContext';

// Error Boundary to catch and display React render errors
// instead of showing a blank white page
interface EBProps { children: React.ReactNode; }
interface EBState { hasError: boolean; error: Error | null; }

class ErrorBoundary extends React.Component<EBProps, EBState> {
  state: EBState = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): EBState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('React Error Boundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '40px', fontFamily: 'monospace', maxWidth: '800px', margin: '0 auto' }}>
          <h1 style={{ color: '#dc2626', fontSize: '24px' }}>Application Error</h1>
          <p style={{ color: '#666', marginTop: '8px' }}>Something went wrong during rendering.</p>
          <pre style={{
            background: '#1e1e1e', color: '#f87171', padding: '16px',
            borderRadius: '8px', marginTop: '16px', whiteSpace: 'pre-wrap',
            overflow: 'auto', maxHeight: '400px', fontSize: '13px'
          }}>
            {this.state.error?.message}
            {'\n\n'}
            {this.state.error?.stack}
          </pre>
          <button
            onClick={() => {
              sessionStorage.clear();
              window.location.reload();
            }}
            style={{
              marginTop: '16px', padding: '10px 20px',
              background: '#003F2D', color: 'white', border: 'none',
              borderRadius: '6px', cursor: 'pointer', fontSize: '14px'
            }}
          >
            Clear Session &amp; Reload
          </button>
        </div>
      );
    }
    return (this.props as EBProps).children;
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ErrorBoundary>
      <AgentProvider>
        <LanguageProvider>
          <App />
        </LanguageProvider>
      </AgentProvider>
    </ErrorBoundary>
  </React.StrictMode>
);