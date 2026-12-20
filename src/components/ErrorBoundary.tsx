import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error): void {
    console.error('Application ErrorBoundary caught:', error);
  }

  public render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#101319] p-6 text-[#f3efe6]">
          <div className="arcade-panel max-w-md w-full p-6 rounded-lg space-y-4">
            <h1 className="font-display text-2xl font-bold text-[#e8453c]">
              Cabinet Recovery Required
            </h1>
            <p className="text-sm text-[#9aa3b5] leading-relaxed">
              The arcade session hit an unexpected error. You can reload to resume playing.
            </p>
            <div className="font-mono-num text-xs bg-[#0c0f15] border border-[#2e3546] rounded p-3 text-[#9aa3b5] break-words max-h-32 overflow-auto">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="arcade-bevel w-full py-2.5 px-4 rounded bg-[#e8453c] text-[#f3efe6] font-display font-bold tracking-wide hover:bg-[#f1564d] transition-colors cursor-pointer"
            >
              Reload Arcade
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
