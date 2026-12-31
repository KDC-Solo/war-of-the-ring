// If the app breaks, say so and keep the game safe, instead of a blank page.

import { Component, type ReactNode } from 'react';

const KEY = 'wotr.game.v1';
export class Safety extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    const saveFile = () => {
      const url = URL.createObjectURL(new Blob([localStorage.getItem(KEY) ?? '{}'], { type: 'application/json' })), a = document.createElement('a');
      a.href = url; a.download = 'war-of-the-ring-rescued.json'; a.click();
    };
    return (
      <div className="broken" role="alert">
        <h1>Something went wrong</h1>
        <p>Your game is still saved. Loading the app again usually helps.</p>
        <button type="button" className="btn primary" onClick={() => location.reload()}>Load it again</button>
        <p>If this keeps happening, keep the game as a file, then start fresh. The file helps to find the fault.</p>
        <div className="choices">
          <button type="button" className="btn" onClick={saveFile}>Keep the game as a file</button>
          <button type="button" className="btn danger" onClick={() => { if (window.confirm('Remove the current game from this device?')) { localStorage.removeItem(KEY); location.reload(); } }}>Remove it and start fresh</button>
        </div>
        <pre>{String(error.message || error)}</pre>
      </div>
    );
  }
}
