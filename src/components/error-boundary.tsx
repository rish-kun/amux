import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

/**
 * Global React error boundary.
 * Catches unhandled rendering errors and displays a recovery UI
 * instead of crashing the entire app.
 */
export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.setState({ errorInfo });
    // Log to console for debugging
    console.error('[ErrorBoundary] Uncaught error:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="flex h-screen w-screen items-center justify-center bg-background p-8">
          <div className="max-w-lg w-full space-y-6 text-center">
            <div className="space-y-2">
              <h1 className="text-2xl font-bold text-foreground">
                Something went wrong
              </h1>
              <p className="text-sm text-muted-foreground">
                An unexpected error occurred. You can try recovering or reload the application.
              </p>
            </div>

            {/* Error details (collapsed by default) */}
            <details className="text-left rounded-lg border bg-muted/50 p-4">
              <summary className="cursor-pointer text-sm font-medium text-foreground">
                Error details
              </summary>
              <div className="mt-3 space-y-2">
                <p className="text-sm font-mono text-destructive break-words">
                  {this.state.error?.message}
                </p>
                {this.state.error?.stack && (
                  <pre className="max-h-48 overflow-auto rounded border bg-muted p-2 text-xs text-muted-foreground">
                    {this.state.error.stack}
                  </pre>
                )}
                {this.state.errorInfo?.componentStack && (
                  <pre className="max-h-32 overflow-auto rounded border bg-muted p-2 text-xs text-muted-foreground">
                    {this.state.errorInfo.componentStack}
                  </pre>
                )}
              </div>
            </details>

            {/* Actions */}
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={this.handleReset}
                className="rounded-lg border bg-background px-4 py-2 text-sm font-medium text-foreground shadow-sm transition-colors hover:bg-muted"
              >
                Try Again
              </button>
              <button
                onClick={this.handleReload}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
              >
                Reload App
              </button>
            </div>

            {/* Copy error button */}
            <button
              onClick={() => {
                const text = [
                  `Error: ${this.state.error?.message}`,
                  '',
                  'Stack:',
                  this.state.error?.stack || 'N/A',
                  '',
                  'Component Stack:',
                  this.state.errorInfo?.componentStack || 'N/A',
                ].join('\n');
                navigator.clipboard.writeText(text);
              }}
              className="text-xs text-muted-foreground underline hover:text-foreground transition-colors"
            >
              Copy error to clipboard
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
