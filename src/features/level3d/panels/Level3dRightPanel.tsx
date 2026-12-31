import { Level3dCustomObjectsPanel } from './Level3dCustomObjectsPanel';
import { Level3dEnvironmentPanel } from './Level3dEnvironmentPanel';
import { Level3dInspectorPanel } from './Level3dInspectorPanel';
import { Level3dOutlinerPanel } from './Level3dOutlinerPanel';
import { Level3dPrefabsPanel } from './Level3dPrefabsPanel';
import { Level3dTexturesPanel } from './Level3dTexturesPanel';

export function Level3dRightPanel() {
  return (
    <aside className="wb-scroll h-full w-[272px] shrink-0 space-y-3 overflow-x-hidden overflow-y-auto border-l border-border bg-panel p-2.5 text-xs">
      <Level3dOutlinerPanel />
      <Level3dInspectorPanel />
      <Level3dPrefabsPanel />
      <Level3dEnvironmentPanel />
      <Level3dTexturesPanel />
      <Level3dCustomObjectsPanel />
    </aside>
  );
}
