import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { getTranslation, resolveInitialLanguage } from '../../src/lib/i18n';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  sectionName?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected render interruption',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(`[ErrorBoundary:${this.props.sectionName || 'app'}]`, error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      const lang = resolveInitialLanguage();
      const t = getTranslation(lang);
      return (
        <div
          role="alert"
          aria-live="assertive"
          className="min-h-[280px] flex items-center justify-center p-6 bg-gray-50 rounded-2xl border border-gray-200 m-4"
        >
          <div className="max-w-md w-full bg-white rounded-2xl p-6 shadow-sm border border-gray-200 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
              <ShieldAlert className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-gray-900">{t.errorBoundaryTitle}</h2>
              <p className="text-sm text-gray-600">{t.errorBoundaryBody}</p>
            </div>
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 transition cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              {t.errorBoundaryRetry}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
