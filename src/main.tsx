import { Component, StrictMode } from 'react';
import type { ReactNode } from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  declare readonly props: { children: ReactNode };
  state = { failed: false };

  constructor(props: { children: ReactNode }) {
    super(props);
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.error('RepCheck UI error:', error);
  }

  render() {
    if (this.state.failed) {
      return <main className="page-background"><div className="app-width"><section className="panel auth-card form-panel connection-error" role="alert"><p className="eyebrow">REPCHECK</p><h1>Something went wrong.</h1><p className="muted">The app hit an unexpected error. Reload to get back to your community.</p><button className="button-primary mt-5" onClick={() => window.location.reload()}>Reload RepCheck</button></section></div></main>;
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary><App /></AppErrorBoundary>
  </StrictMode>,
);
