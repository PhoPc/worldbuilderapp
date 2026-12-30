import {
  Box,
  Circle,
  Copy,
  Crosshair,
  Cylinder,
  Flashlight,
  Grid3x3,
  Layers,
  Lightbulb,
  Maximize2,
  Mountain,
  MousePointer2,
  Move,
  RotateCw,
  Trash2,
  Triangle,
  Type,
  Wand2,
} from 'lucide-react';
import { useTranslation } from '../../../shared/i18n';
import { LEVEL3D_DND_MIME } from '../scene/Level3dViewport';
import { useLevel3dStore } from '../store/useLevel3dStore';
import type { EditorCameraMode, PrimitiveKind, TransformTool } from '../types';

function startLevel3dDrag(event: React.DragEvent<HTMLButtonElement>, payload: Record<string, string>) {
  event.dataTransfer.setData(LEVEL3D_DND_MIME, JSON.stringify(payload));
  event.dataTransfer.effectAllowed = 'copy';
}

export function Level3dLeftTools() {
  const { t } = useTranslation();

  const activeTool = useLevel3dStore((state) => state.activeTool);
  const cameraMode = useLevel3dStore((state) => state.cameraMode);
  const gridVisible = useLevel3dStore((state) => state.gridVisible);
  const hasSelection = useLevel3dStore(
    (state) =>
      state.selectedObjectId !== null ||
      state.selectedLightId !== null ||
      state.selectedTextId !== null,
  );

  const setActiveTool = useLevel3dStore((state) => state.setActiveTool);
  const addPrimitive = useLevel3dStore((state) => state.addPrimitive);
  const addLight = useLevel3dStore((state) => state.addLight);
  const addTextLabel = useLevel3dStore((state) => state.addTextLabel);
  const duplicateSelected = useLevel3dStore((state) => state.duplicateSelected);
  const deleteSelected = useLevel3dStore((state) => state.deleteSelected);
  const focusSelected = useLevel3dStore((state) => state.focusSelected);
  const setCameraMode = useLevel3dStore((state) => state.setCameraMode);
  const toggleGrid = useLevel3dStore((state) => state.toggleGrid);

  const transformTools: ReadonlyArray<{ id: TransformTool; label: string; shortcut: string; icon: typeof Move }> = [
    { id: 'select', label: t('level3d.toolSelect'), shortcut: 'Q', icon: MousePointer2 },
    { id: 'move', label: t('level3d.toolMove'), shortcut: 'W', icon: Move },
    { id: 'rotate', label: t('level3d.toolRotate'), shortcut: 'E', icon: RotateCw },
    { id: 'scale', label: t('level3d.toolScale'), shortcut: 'R', icon: Maximize2 },
    { id: 'morph', label: t('level3d.toolMorph'), shortcut: 'M', icon: Wand2 },
  ];

  const primitives: ReadonlyArray<{ id: PrimitiveKind; label: string; icon: typeof Box }> = [
    { id: 'cube', label: t('level3d.primCube'), icon: Box },
    { id: 'cylinder', label: t('level3d.primCylinder'), icon: Cylinder },
    { id: 'sphere', label: t('level3d.primSphere'), icon: Circle },
    { id: 'prism', label: t('level3d.primPrism'), icon: Triangle },
    { id: 'floor', label: t('level3d.primFloor'), icon: Layers },
    { id: 'terrain', label: t('level3d.primTerrain'), icon: Mountain },
  ];

  const cameraModes: ReadonlyArray<{ id: EditorCameraMode; label: string }> = [
    { id: 'perspective', label: t('level3d.camPerspective') },
    { id: 'orthographic', label: t('level3d.camOrthographic') },
    { id: 'free', label: t('level3d.camFree') },
  ];

  return (
    <aside className="wb-scroll h-full w-56 shrink-0 space-y-3 overflow-x-hidden overflow-y-auto border-r border-border bg-panel p-2.5 text-xs">
      <section className="space-y-1.5">
        <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
          {t('level3d.transformTools')}
        </h3>
        <div className="grid grid-cols-2 gap-1.5">
          {transformTools.map(({ id, label, shortcut, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTool(id)}
              className={`flex flex-col items-center justify-center gap-1 rounded-md border px-2 py-2 text-[11px] font-medium ${
                id === 'morph' ? 'col-span-2 flex-row gap-2 py-1.5' : ''
              } ${
                activeTool === id
                  ? 'border-accent bg-accent-soft text-foreground'
                  : 'border-border bg-surface text-muted hover:border-border-strong hover:bg-hover hover:text-foreground'
              }`}
            >
              <Icon className={`h-4 w-4 ${activeTool === id ? 'text-accent' : ''}`} />
              <div className="flex items-center gap-1">
                <span>{label}</span>
                <span className="font-mono text-[9px] text-subtle">{shortcut}</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-1.5 border-t border-border pt-2.5">
        <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
          {t('level3d.objects3d')}
        </h3>
        <div className="grid grid-cols-2 gap-1.5">
          {primitives.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              draggable
              onDragStart={(event) => startLevel3dDrag(event, { type: 'primitive', kind: id, label })}
              onClick={() => addPrimitive(id, label)}
              title={t('level3d.dragCustomObjectHint')}
              className="flex flex-col items-center justify-center gap-1.5 rounded-md border border-border bg-surface px-1.5 py-2 text-center text-[10px] font-medium leading-tight text-muted hover:border-accent hover:bg-accent-soft hover:text-foreground"
            >
              <Icon className="h-4 w-4 text-foreground" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-1.5 border-t border-border pt-2.5">
        <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
          {t('level3d.lights')}
        </h3>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            draggable
            onDragStart={(event) =>
              startLevel3dDrag(event, { type: 'light', kind: 'point', label: t('level3d.pointLight') })
            }
            onClick={() => addLight('point', t('level3d.pointLight'))}
            title={t('level3d.dragCustomObjectHint')}
            className="flex flex-col items-center justify-center gap-1 rounded-md border border-border bg-surface px-1.5 py-2 text-[10px] font-medium text-muted hover:border-accent hover:bg-accent-soft hover:text-foreground"
          >
            <Lightbulb className="h-4 w-4 text-amber-500" />
            <span>{t('level3d.pointLight')}</span>
          </button>
          <button
            type="button"
            draggable
            onDragStart={(event) =>
              startLevel3dDrag(event, { type: 'light', kind: 'spot', label: t('level3d.spotLight') })
            }
            onClick={() => addLight('spot', t('level3d.spotLight'))}
            title={t('level3d.dragCustomObjectHint')}
            className="flex flex-col items-center justify-center gap-1 rounded-md border border-border bg-surface px-1.5 py-2 text-[10px] font-medium text-muted hover:border-accent hover:bg-accent-soft hover:text-foreground"
          >
            <Flashlight className="h-4 w-4 text-amber-500" />
            <span>{t('level3d.spotLight')}</span>
          </button>
          <button
            type="button"
            draggable
            onDragStart={(event) =>
              startLevel3dDrag(event, { type: 'text', label: t('level3d.addText') })
            }
            onClick={() => addTextLabel(t('level3d.addText'))}
            title={t('level3d.dragCustomObjectHint')}
            className="col-span-2 flex flex-row items-center justify-center gap-2 rounded-md border border-border bg-surface px-2 py-1.5 text-[10px] font-medium text-muted hover:border-accent hover:bg-accent-soft hover:text-foreground"
          >
            <Type className="h-3.5 w-3.5 text-accent" />
            <span>{t('level3d.addText')}</span>
          </button>
        </div>
      </section>

      <section className="space-y-1.5 border-t border-border pt-2.5">
        <h3 className="text-[11px] font-semibold tracking-wider text-muted uppercase">
          {t('level3d.utilities')}
        </h3>

        <div className="space-y-1">
          <button
            type="button"
            disabled={!hasSelection}
            onClick={duplicateSelected}
            className="flex h-7 w-full items-center gap-2 rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-foreground hover:bg-hover disabled:opacity-45 disabled:hover:bg-surface"
          >
            <Copy className="h-3.5 w-3.5 text-muted" />
            <span>{t('level3d.duplicate')}</span>
            <span className="ml-auto font-mono text-[10px] text-subtle">Ctrl+D</span>
          </button>

          <button
            type="button"
            disabled={!hasSelection}
            onClick={deleteSelected}
            className="flex h-7 w-full items-center gap-2 rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-foreground hover:bg-danger-soft hover:text-danger disabled:opacity-45 disabled:hover:bg-surface disabled:hover:text-foreground"
          >
            <Trash2 className="h-3.5 w-3.5 text-muted" />
            <span>{t('common.delete')}</span>
            <span className="ml-auto font-mono text-[10px] text-subtle">Del</span>
          </button>

          <button
            type="button"
            onClick={focusSelected}
            className="flex h-7 w-full items-center gap-2 rounded-md border border-border bg-surface px-2.5 text-xs font-medium text-foreground hover:bg-hover"
          >
            <Crosshair className="h-3.5 w-3.5 text-muted" />
            <span>{t('level3d.focusSelected')}</span>
            <span className="ml-auto font-mono text-[10px] text-subtle">F</span>
          </button>

          <div className="space-y-1 pt-1">
            <span className="block text-[10px] font-medium text-muted">{t('level3d.cameraMode')}</span>
            <div className="grid grid-cols-3 gap-1">
              {cameraModes.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setCameraMode(mode.id)}
                  className={`h-7 rounded border px-1 text-[10px] font-medium ${
                    cameraMode === mode.id
                      ? 'border-accent bg-accent-soft text-foreground'
                      : 'border-border bg-surface text-muted hover:bg-hover hover:text-foreground'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={toggleGrid}
            className={`flex h-7 w-full items-center gap-2 rounded-md border px-2.5 text-xs font-medium ${
              gridVisible
                ? 'border-accent bg-accent-soft text-foreground'
                : 'border-border bg-surface text-muted hover:bg-hover'
            }`}
          >
            <Grid3x3 className={`h-3.5 w-3.5 ${gridVisible ? 'text-accent' : 'text-muted'}`} />
            <span>{gridVisible ? t('level3d.gridOn') : t('level3d.gridOff')}</span>
          </button>
        </div>
      </section>
    </aside>
  );
}
