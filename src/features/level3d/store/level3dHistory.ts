import { useAppStore } from '../../../shared/store/useAppStore';
import type {
  EnvironmentLightingState,
  Level3dGroup,
  SceneLight3d,
  SceneMarker3d,
  SceneObject3d,
  SceneScatter3d,
  SceneSpline3d,
  SceneText3d,
} from '../types';

export type BatchItemPatch =
  | { kind: 'object'; id: string; before: Partial<SceneObject3d>; after: Partial<SceneObject3d> }
  | { kind: 'light'; id: string; before: Partial<SceneLight3d>; after: Partial<SceneLight3d> }
  | { kind: 'text'; id: string; before: Partial<SceneText3d>; after: Partial<SceneText3d> }
  | { kind: 'spline'; id: string; before: Partial<SceneSpline3d>; after: Partial<SceneSpline3d> }
  | { kind: 'scatter'; id: string; before: Partial<SceneScatter3d>; after: Partial<SceneScatter3d> }
  | { kind: 'marker'; id: string; before: Partial<SceneMarker3d>; after: Partial<SceneMarker3d> };

export type Level3dCommand =
  | { type: 'add-object'; object: SceneObject3d; prevSelectedId: string | null }
  | { type: 'remove-object'; object: SceneObject3d; index: number; prevSelectedId: string | null }
  | { type: 'update-object'; objectId: string; before: Partial<SceneObject3d>; after: Partial<SceneObject3d> }
  | { type: 'add-light'; light: SceneLight3d; prevSelectedLightId: string | null }
  | { type: 'remove-light'; light: SceneLight3d; index: number; prevSelectedLightId: string | null }
  | { type: 'update-light'; lightId: string; before: Partial<SceneLight3d>; after: Partial<SceneLight3d> }
  | { type: 'add-text'; text: SceneText3d; prevSelectedTextId: string | null }
  | { type: 'remove-text'; text: SceneText3d; index: number; prevSelectedTextId: string | null }
  | { type: 'update-text'; textId: string; before: Partial<SceneText3d>; after: Partial<SceneText3d> }
  | { type: 'add-spline'; spline: SceneSpline3d; prevSelectedId: string | null }
  | { type: 'remove-spline'; spline: SceneSpline3d; index: number; prevSelectedId: string | null }
  | { type: 'update-spline'; splineId: string; before: Partial<SceneSpline3d>; after: Partial<SceneSpline3d> }
  | { type: 'add-scatter'; scatter: SceneScatter3d; prevSelectedId: string | null }
  | { type: 'remove-scatter'; scatter: SceneScatter3d; index: number; prevSelectedId: string | null }
  | { type: 'update-scatter'; scatterId: string; before: Partial<SceneScatter3d>; after: Partial<SceneScatter3d> }
  | { type: 'add-marker'; marker: SceneMarker3d; prevSelectedId: string | null }
  | { type: 'remove-marker'; marker: SceneMarker3d; index: number; prevSelectedId: string | null }
  | { type: 'update-marker'; markerId: string; before: Partial<SceneMarker3d>; after: Partial<SceneMarker3d> }
  | { type: 'update-environment'; before: EnvironmentLightingState; after: EnvironmentLightingState }
  | { type: 'update-groups'; before: Level3dGroup[]; after: Level3dGroup[] }
  | {
      type: 'batch-update';
      patches: BatchItemPatch[];
      groupsBefore?: Level3dGroup[];
      groupsAfter?: Level3dGroup[];
      prevSelectedIds?: string[];
      nextSelectedIds?: string[];
    }
  | {
      type: 'batch-add';
      objects: SceneObject3d[];
      lights: SceneLight3d[];
      texts: SceneText3d[];
      splines?: SceneSpline3d[];
      scatters?: SceneScatter3d[];
      markers?: SceneMarker3d[];
      groupsBefore: Level3dGroup[];
      groupsAfter: Level3dGroup[];
      prevSelectedIds: string[];
      nextSelectedIds: string[];
    }
  | {
      type: 'batch-remove';
      objects: Array<{ item: SceneObject3d; index: number }>;
      lights: Array<{ item: SceneLight3d; index: number }>;
      texts: Array<{ item: SceneText3d; index: number }>;
      splines?: Array<{ item: SceneSpline3d; index: number }>;
      scatters?: Array<{ item: SceneScatter3d; index: number }>;
      markers?: Array<{ item: SceneMarker3d; index: number }>;
      groupsBefore: Level3dGroup[];
      groupsAfter: Level3dGroup[];
      prevSelectedIds: string[];
      nextSelectedIds: string[];
    };

let undoStack: Level3dCommand[] = [];
let redoStack: Level3dCommand[] = [];

function getMaxLimit(): number {
  const configured = useAppStore.getState().preferences.undoLimit;
  return Math.max(50, Number.isFinite(configured) ? Math.round(configured) : 100);
}

export function pushLevel3dCommand(command: Level3dCommand): void {
  undoStack.push(command);
  const limit = getMaxLimit();
  if (undoStack.length > limit) {
    undoStack = undoStack.slice(undoStack.length - limit);
  }
  redoStack = [];
}

export function popLevel3dUndo(): Level3dCommand | null {
  const cmd = undoStack.pop() ?? null;
  if (cmd) redoStack.push(cmd);
  return cmd;
}

export function popLevel3dRedo(): Level3dCommand | null {
  const cmd = redoStack.pop() ?? null;
  if (cmd) undoStack.push(cmd);
  return cmd;
}

export function clearLevel3dHistory(): void {
  undoStack = [];
  redoStack = [];
}

export function getLevel3dHistoryFlags(): { canUndo: boolean; canRedo: boolean } {
  return {
    canUndo: undoStack.length > 0,
    canRedo: redoStack.length > 0,
  };
}
