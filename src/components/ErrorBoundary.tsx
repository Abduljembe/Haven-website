import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Haven UI ErrorBoundary caught error:', error, info);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      let friendlyMessage = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string };
        if (parsed?.error) {
          friendlyMessage = parsed.error;
        }
      } catch {
        // Not JSON, keep raw message
      }

      return (
        <div className="min-h-screen bg-[#07090F] text-slate-100 flex items-center justify-center px-6">
          <div className="max-w-lg w-full bg-[#111726] border border-white/10 rounded-xl p-8">
            <h2 className="text-xl font-semibold text-white">Something went wrong</h2>
            <p className="mt-3 text-sm text-slate-400 leading-relaxed">{friendlyMessage}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 px-4 py-2 text-sm font-medium bg-sky-400 text-slate-950 rounded-lg hover:bg-sky-300 transition-colors cursor-pointer"
            >
              Reload Haven
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
