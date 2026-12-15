import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { safeStorage } from './services/storage';
import { ToastProvider } from './components/ui/ToastProvider';
import { LanguageProvider } from './src/contexts/LanguageContext';

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean; error: Error | null }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("ErrorBoundary caught an uncaught exception:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md w-full bg-white rounded-3xl p-8 shadow-xl border border-rose-100 flex flex-col items-center">
            <div className="w-16 h-16 rounded-full bg-rose-50 flex items-center justify-center text-rose-600 text-3xl mb-4">
              ❤️
            </div>
            <h1 className="text-2xl font-black text-rose-600 mb-2">Pendo Recovery</h1>
            <p className="text-slate-600 text-sm mb-6 leading-relaxed">
              Something unexpected interrupted Pendo. Reload the screen or reset local session cache to continue safely.
            </p>
            <div className="w-full bg-slate-50 rounded-2xl p-4 text-left border border-slate-100 mb-6 max-h-32 overflow-y-auto">
              <p className="font-mono text-xs text-rose-700 break-words font-semibold">
                {this.state.error?.message || "Unexpected application error"}
              </p>
            </div>
            <div className="w-full flex flex-col gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="w-full min-h-[44px] bg-slate-900 hover:bg-slate-800 text-white rounded-2xl py-3 px-4 font-bold transition-all shadow-md cursor-pointer"
              >
                Reload Pendo
              </button>
              <button
                type="button"
                onClick={() => {
                  safeStorage.clear();
                  window.location.href = '/';
                }}
                className="w-full min-h-[44px] bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-2xl py-3 px-4 font-bold transition-all cursor-pointer"
              >
                Reset Local Cache &amp; Go Home
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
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
      <LanguageProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </LanguageProvider>
    </ErrorBoundary>
  </React.StrictMode>
);

