import { Minus, Square, X } from 'lucide-react';
import { getElectronApi } from '../storage/electronBridge';

export function WindowControls() {
  const api = getElectronApi();
  if (!api) return null;

  return (
    <div className="ml-1 flex shrink-0 items-center gap-0.5 border-l border-border pl-1.5">
      <button
        type="button"
        onClick={() => void api.minimizeWindow()}
        aria-label="Minimize"
        className="flex h-6 w-7 items-center justify-center rounded text-muted hover:bg-hover hover:text-foreground"
      >
        <Minus className="h-3 w-3" />
      </button>
      <button
        type="button"
        onClick={() => void api.toggleMaximizeWindow()}
        aria-label="Maximize"
        className="flex h-6 w-7 items-center justify-center rounded text-muted hover:bg-hover hover:text-foreground"
      >
        <Square className="h-2.5 w-2.5" />
      </button>
      <button
        type="button"
        onClick={() => {
          window.dispatchEvent(new CustomEvent('wb:request-close'));
        }}
        aria-label="Close"
        className="flex h-6 w-7 items-center justify-center rounded text-muted hover:bg-danger hover:text-white"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}
