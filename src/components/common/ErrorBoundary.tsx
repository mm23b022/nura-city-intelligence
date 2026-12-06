import { Component, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

/** Keeps one broken page from blanking the whole app. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="rounded-2xl border border-err/30 bg-err/[0.05] p-8 text-center">
        <AlertTriangle className="mx-auto h-6 w-6 text-err" />
        <p className="mt-3 text-sm font-semibold text-ink">This section could not be displayed</p>
        <p className="mx-auto mt-1 max-w-md text-xs text-ink-2">{this.state.error.message}</p>
        <button onClick={() => this.setState({ error: null })} className="mt-4 rounded-lg border border-line px-3 py-1.5 text-xs text-ink hover:border-em/40">
          Try again
        </button>
      </div>
    );
  }
}
