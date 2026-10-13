import { Component, type ReactNode, Suspense } from 'react';

/**
 * Renders a lazily-loaded enhancement, falling back to `fallback` while it
 * loads and forever if it fails (e.g. a stale chunk after a deploy, or no
 * WebGL). Decorative extras must never take the landing page down with them.
 */
export class Optional extends Component<{ fallback?: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn('Optional landing enhancement skipped:', error);
  }

  render() {
    const fallback = this.props.fallback ?? null;
    if (this.state.failed) return fallback;
    return <Suspense fallback={fallback}>{this.props.children}</Suspense>;
  }
}
