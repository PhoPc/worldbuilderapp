import { ColorRingPanel } from './ColorRingPanel';
import { BrushTexturePanel } from './BrushTexturePanel';
import { StampLibPanel } from './StampLibPanel';
import { LayersPanel } from './LayersPanel';

export function Map2dRightPanel() {
  return (
    <aside className="wb-scroll h-full w-64 shrink-0 space-y-3 overflow-x-hidden overflow-y-auto border-l border-border bg-panel p-2.5 text-xs">
      <ColorRingPanel />
      <BrushTexturePanel />
      <StampLibPanel />
      <LayersPanel />
    </aside>
  );
}
