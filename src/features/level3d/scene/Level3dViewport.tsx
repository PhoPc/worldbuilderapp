import { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import type * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useAppStore } from '../../../shared/store/useAppStore';
import { useTranslation } from '../../../shared/i18n';
import { useLevel3dStore } from '../store/useLevel3dStore';
import type { LightKind, PrimitiveKind } from '../types';
import { CamRotationGizmo, type CamRotationGizmoHandle } from './CamRotationGizmo';
import { FreeCameraController } from './FreeCameraController';
import { SceneLightNode } from './SceneLightNode';
import { SceneObjectMesh } from './SceneObjectMesh';
import { SceneRig, type GroundRaycastHandle, type ScenePalette } from './SceneRig';
import { SceneTextNode } from './SceneTextNode';
import { TerrainSculptController } from './TerrainSculptController';
import { TransformGizmoController } from './TransformGizmoController';
import { WalkHudOverlay } from './WalkHudOverlay';
import { WalkModeController } from './WalkModeController';

export const LEVEL3D_DND_MIME = 'application/x-wb-level3d-item';

type DragItemPayload =
  | { type: 'primitive'; kind: PrimitiveKind; label: string }
  | { type: 'light'; kind: LightKind; label: string }
  | { type: 'text'; label: string };

function readScenePalette(): ScenePalette {
  const styles = getComputedStyle(document.documentElement);
  return {
    canvasBg: styles.getPropertyValue('--wb-bg-canvas').trim() || '#0d0e10',
    gridCell: styles.getPropertyValue('--wb-border-subtle').trim() || '#2b2e35',
    gridSection: styles.getPropertyValue('--wb-border-strong').trim() || '#3c4049',
    accent: styles.getPropertyValue('--wb-accent').trim() || '#dfa224',
  };
}

export function Level3dViewport() {
  const { t } = useTranslation();
  const theme = useAppStore((state) => state.preferences.theme);

  const objects = useLevel3dStore((state) => state.objects);
  const lights = useLevel3dStore((state) => state.lights);
  const texts = useLevel3dStore((state) => state.texts);
  const selectedObjectId = useLevel3dStore((state) => state.selectedObjectId);
  const selectedLightId = useLevel3dStore((state) => state.selectedLightId);
  const selectedTextId = useLevel3dStore((state) => state.selectedTextId);
  const cameraMode = useLevel3dStore((state) => state.cameraMode);
  const snapEnabled = useLevel3dStore((state) => state.snapEnabled);
  const stepScale = useLevel3dStore((state) => state.stepScale);
  const selectObject = useLevel3dStore((state) => state.selectObject);
  const selectLight = useLevel3dStore((state) => state.selectLight);
  const selectText = useLevel3dStore((state) => state.selectText);
  const addPrimitive = useLevel3dStore((state) => state.addPrimitive);
  const addLight = useLevel3dStore((state) => state.addLight);
  const addTextLabel = useLevel3dStore((state) => state.addTextLabel);
  const addCustomObjectInstance = useLevel3dStore((state) => state.addCustomObjectInstance);
  const requestCameraPreset = useLevel3dStore((state) => state.requestCameraPreset);
  const enterWalkMode = useLevel3dStore((state) => state.enterWalkMode);
  const exitWalkMode = useLevel3dStore((state) => state.exitWalkMode);

  const [palette, setPalette] = useState<ScenePalette>(readScenePalette);
  const [sceneRefRevision, setSceneRefRevision] = useState(0);
  const [isDraggingPegman, setIsDraggingPegman] = useState(false);
  const [pegmanHoverPoint, setPegmanHoverPoint] = useState<THREE.Vector3 | null>(null);
  const [webglLost, setWebglLost] = useState(false);

  const objectMapRef = useRef<Map<string, THREE.Object3D>>(new Map());
  const orbitRef = useRef<OrbitControlsImpl | null>(null);
  const raycastRef = useRef<GroundRaycastHandle | null>(null);
  const gizmoRef = useRef<CamRotationGizmoHandle | null>(null);
  const isTransformingRef = useRef(false);
  const lastTransformEndRef = useRef(0);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const wasOrbitDragRef = useRef(false);
  const pegmanDragMovedRef = useRef(false);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => { setPalette(readScenePalette()); }, [theme]);

  const registerSceneNode = useCallback((id: string, node: THREE.Object3D | null) => {
    const map = objectMapRef.current;
    const prev = map.get(id) ?? null;
    if (prev === node) return;
    if (node) map.set(id, node);
    else map.delete(id);
    setSceneRefRevision((v) => v + 1);
  }, []);

  const handleContextLost = useCallback((e: Event) => {
    e.preventDefault();
    setWebglLost(true);
  }, []);

  const handleContextRestored = useCallback(() => {
    setWebglLost(false);
  }, []);

  useEffect(() => {
    return () => {
      const canvas = glCanvasRef.current;
      if (!canvas) return;
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
    };
  }, [handleContextLost, handleContextRestored]);

  const handleCameraBasisChange = useCallback((quat: THREE.Quaternion) => {
    gizmoRef.current?.updateQuaternion(quat);
  }, []);

  const canSelectFromClick = useCallback(() => {
    if (cameraMode === 'walk') return false;
    if (isTransformingRef.current) return false;
    if (wasOrbitDragRef.current) return false;
    if (performance.now() - lastTransformEndRef.current < 180) return false;
    return true;
  }, [cameraMode]);

  const handleSelectObject = useCallback((id: string) => {
    if (!canSelectFromClick()) return;
    selectObject(id);
  }, [canSelectFromClick, selectObject]);

  const handleSelectLight = useCallback((id: string) => {
    if (!canSelectFromClick()) return;
    selectLight(id);
  }, [canSelectFromClick, selectLight]);

  const handleSelectText = useCallback((id: string) => {
    if (!canSelectFromClick()) return;
    selectText(id);
  }, [canSelectFromClick, selectText]);

  const handlePointerMissed = useCallback(() => {
    if (!canSelectFromClick()) return;
    selectObject(null);
  }, [canSelectFromClick, selectObject]);

  useEffect(() => {
    if (!isDraggingPegman) return;
    const onMove = (event: PointerEvent) => {
      pegmanDragMovedRef.current = true;
      const hit = raycastRef.current?.raycastSurface(event.clientX, event.clientY) ?? null;
      setPegmanHoverPoint(hit);
    };
    const onUp = (event: PointerEvent) => {
      setIsDraggingPegman(false);
      const hit = raycastRef.current?.raycastSurface(event.clientX, event.clientY);
      setPegmanHoverPoint(null);
      if (pegmanDragMovedRef.current && hit) {
        enterWalkMode({ x: hit.x, y: Math.max(0, hit.y), z: hit.z });
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [enterWalkMode, isDraggingPegman]);

  const handleDropItem = (event: React.DragEvent<HTMLElement>) => {
    const snap = (v: number) => (snapEnabled ? Math.round(v / stepScale) * stepScale : v);
    const computePos = () => {
      const hit =
        raycastRef.current?.raycastSurface(event.clientX, event.clientY) ??
        raycastRef.current?.projectToGround(event.clientX, event.clientY) ??
        null;
      return hit ? { x: snap(hit.x), y: Math.max(0, hit.y), z: snap(hit.z) } : undefined;
    };

    const plain = event.dataTransfer.getData('text/plain');
    const assetId = event.dataTransfer.getData('application/x-wb-custom-asset-id') || (plain.startsWith('wb3d-asset:') ? plain.slice(11) : '');
    if (assetId) {
      event.preventDefault();
      addCustomObjectInstance(assetId, computePos());
      return;
    }

    const rawItem = event.dataTransfer.getData(LEVEL3D_DND_MIME) || (plain.startsWith('wb3d-item:') ? plain.slice(10) : '');
    if (!rawItem) return;
    event.preventDefault();
    try {
      const payload = JSON.parse(rawItem) as DragItemPayload;
      const pos = computePos();
      if (payload.type === 'primitive') addPrimitive(payload.kind, payload.label, pos);
      else if (payload.type === 'light') addLight(payload.kind, payload.label, pos);
      else if (payload.type === 'text') addTextLabel(payload.label, pos);
    } catch {
      // Ignore malformed drag payload
    }
  };

  const isWalk = cameraMode === 'walk';
  const activeName =
    objects.find((i) => i.id === selectedObjectId)?.name ??
    lights.find((i) => i.id === selectedLightId)?.name ??
    texts.find((i) => i.id === selectedTextId)?.name ?? null;
  const camLabel =
    cameraMode === 'perspective' ? t('level3d.camPerspective')
      : cameraMode === 'orthographic' ? t('level3d.camOrthographic')
        : cameraMode === 'free' ? t('level3d.camFree')
          : t('level3d.walkModeActive');

  return (
    <main
      className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden bg-canvas"
      onDragOver={(event) => {
        const types = event.dataTransfer.types;
        if (types.includes('application/x-wb-custom-asset-id') || types.includes(LEVEL3D_DND_MIME) || types.includes('text/plain')) {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={handleDropItem}
      onPointerDown={(event) => {
        pointerDownPosRef.current = { x: event.clientX, y: event.clientY };
        wasOrbitDragRef.current = false;
      }}
      onPointerUp={(event) => {
        const start = pointerDownPosRef.current; pointerDownPosRef.current = null;
        if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5) {
          wasOrbitDragRef.current = true;
        }
      }}
    >
      <Canvas
        shadows="soft"
        dpr={[1, 1.5]}
        gl={{ antialias: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' }}
        onPointerMissed={handlePointerMissed}
        onCreated={({ gl }) => {
          const canvas = gl.domElement;
          glCanvasRef.current = canvas;
          canvas.addEventListener('webglcontextlost', handleContextLost);
          canvas.addEventListener('webglcontextrestored', handleContextRestored);
        }}
        className="h-full w-full"
      >
        <SceneRig palette={palette} orbitRef={orbitRef} raycastRef={raycastRef} objectMapRef={objectMapRef} pegmanHoverPoint={pegmanHoverPoint} onCameraBasisChange={handleCameraBasisChange} />
        <FreeCameraController enabled={cameraMode === 'free'} onCameraBasisChange={handleCameraBasisChange} />
        <WalkModeController enabled={isWalk} objectMapRef={objectMapRef} />

        {objects.map((obj) => (
          <SceneObjectMesh key={obj.id} object={obj} isSelected={!isWalk && obj.id === selectedObjectId} accentColor={palette.accent} registerSceneNode={registerSceneNode} onSelect={handleSelectObject} />
        ))}
        {lights.map((light) => (
          <SceneLightNode key={light.id} light={light} isSelected={!isWalk && light.id === selectedLightId} hideHelpers={isWalk} accentColor={palette.accent} registerSceneNode={registerSceneNode} onSelect={handleSelectLight} />
        ))}
        {texts.map((item) => (
          <SceneTextNode key={item.id} item={item} isSelected={!isWalk && item.id === selectedTextId} isWalkMode={isWalk} accentColor={palette.accent} registerSceneNode={registerSceneNode} onSelect={handleSelectText} />
        ))}
        <TerrainSculptController objectMapRef={objectMapRef} orbitRef={orbitRef} isTransformingRef={isTransformingRef} lastTransformEndRef={lastTransformEndRef} />
        <TransformGizmoController objectMapRef={objectMapRef} sceneRefRevision={sceneRefRevision} orbitRef={orbitRef} isTransformingRef={isTransformingRef} lastTransformEndRef={lastTransformEndRef} />
      </Canvas>

      {webglLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-canvas/90 p-6 backdrop-blur-sm">
          <div className="max-w-sm space-y-2 rounded-[6px] border border-danger/40 bg-panel p-5 text-center">
            <h3 className="text-sm font-semibold text-foreground">{t('level3d.webglLostTitle')}</h3>
            <p className="text-xs text-muted">{t('level3d.webglLostBody')}</p>
            <button type="button" onClick={() => window.location.reload()} className="mt-2 h-8 rounded-[4px] bg-accent px-4 text-xs font-semibold text-accent-foreground hover:bg-accent-hover">
              {t('common.reload')}
            </button>
          </div>
        </div>
      )}

      <WalkHudOverlay
        cameraMode={cameraMode}
        isDraggingPegman={isDraggingPegman}
        onStartPegmanDrag={(event) => {
          event.preventDefault();
          pegmanDragMovedRef.current = false;
          setIsDraggingPegman(true);
        }}
        onClickWalk={() => {
          if (pegmanDragMovedRef.current) return;
          const target = raycastRef.current?.getOrbitTarget();
          enterWalkMode(target ? { x: target.x, y: 0, z: target.z + 3 } : { x: 0, y: 0, z: 4 });
        }}
        onExitWalk={exitWalkMode}
      />

      {!isWalk && <CamRotationGizmo ref={gizmoRef} onSelectPreset={requestCameraPreset} />}

      <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-[4px] border border-border-strong bg-panel/92 px-2.5 py-1 font-mono text-[11px] text-muted backdrop-blur-md">
        <span>{t('level3d.worldScale')}</span>
        <span className="text-subtle">•</span>
        <span>{t('level3d.objectCount', { count: objects.length })}</span>
        <span className="text-subtle">•</span>
        <span>{camLabel}</span>
        {cameraMode === 'free' && (<><span className="text-subtle">•</span><span>{t('level3d.freeFlyHint')}</span></>)}
        {snapEnabled && !isWalk && (<><span className="text-subtle">•</span><span>{t('level3d.snap')}: {stepScale}{t('common.meters')}</span></>)}
        {activeName && !isWalk && (<><span className="text-subtle">•</span><span className="font-sans text-foreground">{activeName}</span></>)}
      </div>
    </main>
  );
}
